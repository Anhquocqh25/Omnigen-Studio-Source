import { runExtendVideoNode, runImageNode, runUpscaleNode, runVideoNode } from '../adapters/generationAdapter';
import { addDataUrlToLibrary, addVideoBytesToLibrary } from '../../../services/mediaLibrary';
import type {
  ExtendVideoData,
  GenerateImageData,
  GenerateVideoData,
  PromptData,
  PromptTemplateData,
  UploadImageData,
  UploadVideoData,
  UpscaleImageData,
  UpscaleVideoData,
  WorkflowEdge,
  WorkflowNode,
  WorkflowNodeData,
  WorkflowRunCallbacks,
} from '../types';
import { topologicalSort } from './graph';

export async function runWorkflow(nodes: WorkflowNode[], edges: WorkflowEdge[], callbacks: WorkflowRunCallbacks) {
  let workingNodes = nodes;
  const mirroredCallbacks: WorkflowRunCallbacks = {
    ...callbacks,
    updateNodeData: (nodeId, data) => {
      workingNodes = workingNodes.map((node) =>
        node.id === nodeId ? { ...node, data: { ...node.data, ...data } as WorkflowNodeData } : node
      );
      callbacks.updateNodeData(nodeId, data);
    },
  };

  callbacks.onEvent?.({ level: 'info', message: 'Workflow run started' });
  const ordered = topologicalSort(workingNodes, edges);
  for (const node of ordered) {
    throwIfAborted(callbacks.signal);
    const currentNode = workingNodes.find((item) => item.id === node.id) || node;
    if (currentNode.type === 'generate_image' || currentNode.type === 'generate_video' || currentNode.type === 'extend_video' || currentNode.type === 'upscale_image' || currentNode.type === 'upscale_video') {
      if (hasReusableOutput(currentNode)) {
        const nodeName = String((currentNode.data as { customName?: string }).customName || currentNode.type);
        callbacks.onEvent?.({ level: 'info', nodeId: currentNode.id, nodeName, message: 'Skipped success node with existing output' });
        continue;
      }
      await runSingleNode(currentNode.id, workingNodes, edges, mirroredCallbacks);
    }
  }
  throwIfAborted(callbacks.signal);
  callbacks.onEvent?.({ level: 'success', message: 'Workflow run completed' });
}

export async function runSingleNode(nodeId: string, nodes: WorkflowNode[], edges: WorkflowEdge[], callbacks: WorkflowRunCallbacks) {
  const node = nodes.find((item) => item.id === nodeId);
  if (!node) return;
  const nodeName = String((node.data as { customName?: string }).customName || node.type);

  if (node.type === 'generate_image') {
    callbacks.onEvent?.({ level: 'running', nodeId: node.id, nodeName, message: 'Generating image' });
    callbacks.updateNodeData(node.id, { status: 'running', error: undefined } as Partial<GenerateImageData>);
    try {
      throwIfAborted(callbacks.signal);
      const inputs = resolveInputs(node, nodes, edges);
      const data = node.data as GenerateImageData;
      const prompt = inputs.prompt || '';
      if (!prompt.trim()) throw new Error('Generate Image node requires a prompt connection or prompt text.');
      callbacks.onEvent?.({
        level: 'info',
        nodeId: node.id,
        nodeName,
        message: `Resolved ${[inputs['ref img 1'], inputs['ref img 2'], inputs['ref img 3']].filter(Boolean).length} reference image(s)`,
      });
      const generatedImages = await runWithQuotaRetry(
        () => runImageNode({
          prompt,
          referenceImages: [inputs['ref img 1'], inputs['ref img 2'], inputs['ref img 3']].filter(Boolean),
          config: data.config,
          signal: callbacks.signal,
          onProgress: (message) => {
            callbacks.updateNodeData(node.id, { error: message } as Partial<GenerateImageData>);
            callbacks.onEvent?.({ level: 'running', nodeId: node.id, nodeName, message });
          },
        }),
        callbacks,
        node.id,
        nodeName
      );
      throwIfAborted(callbacks.signal);
      await Promise.all(generatedImages.map((imageUrl, index) => addDataUrlToLibrary({
        kind: 'image',
        name: `${nodeName.replace(/\s+/g, '-')}-${index + 1}-${Date.now()}.png`,
        mimeType: imageUrl.match(/^data:(.+);base64,/)?.[1] || 'image/png',
        dataUrl: imageUrl,
        source: 'Workflow Editor',
        prompt,
        model: data.config.imageModel,
        workflowNodeId: node.id,
        workflowNodeName: nodeName,
        ratio: data.config.ratio,
        resolution: data.config.quality,
      })));
      callbacks.updateNodeData(node.id, { status: 'success', generatedImages } as Partial<GenerateImageData>);
      callbacks.onEvent?.({ level: 'success', nodeId: node.id, nodeName, message: `Generated ${generatedImages.length} image(s)` });
    } catch (error) {
      const message = isAbortError(error) ? 'Stopped by user' : error instanceof Error ? error.message : String(error);
      callbacks.updateNodeData(node.id, { status: 'error', error: message } as Partial<GenerateImageData>);
      callbacks.onEvent?.({ level: isAbortError(error) ? 'info' : 'error', nodeId: node.id, nodeName, message });
      throw error;
    }
  }

  if (node.type === 'generate_video') {
    callbacks.onEvent?.({ level: 'running', nodeId: node.id, nodeName, message: 'Generating video' });
    callbacks.updateNodeData(node.id, { status: 'running', error: undefined } as Partial<GenerateVideoData>);
    try {
      throwIfAborted(callbacks.signal);
      const inputs = resolveInputs(node, nodes, edges);
      const data = node.data as GenerateVideoData;
      if (data.config.videoMode === 'FRAME' && !inputs['Start Frame']) {
        throw new Error('Generate Video FRAME mode requires a connected Start Frame image.');
      }
      const result = await runWithQuotaRetry(
        () => runVideoNode({
          prompt: inputs.prompt,
          startFrame: inputs['Start Frame'],
          endFrame: inputs['End Frame'],
          config: data.config,
          signal: callbacks.signal,
          onProgress: (message) => {
            if (callbacks.signal?.aborted) return;
            callbacks.updateNodeData(node.id, { error: message } as Partial<GenerateVideoData>);
            callbacks.onEvent?.({ level: 'running', nodeId: node.id, nodeName, message });
          },
        }),
        callbacks,
        node.id,
        nodeName
      );
      throwIfAborted(callbacks.signal);
      callbacks.updateNodeData(node.id, {
        status: 'success',
        error: undefined,
        videoUrl: result.previewUrl,
        videoUri: result.videoUri,
        videoBytes: result.videoBytes,
        mimeType: result.mimeType,
      } as Partial<GenerateVideoData>);
      if (result.videoBytes) {
        await addVideoBytesToLibrary({
          kind: 'video',
          name: `${nodeName.replace(/\s+/g, '-')}-${Date.now()}.mp4`,
          videoBytes: result.videoBytes,
          mimeType: result.mimeType,
          source: 'Workflow Editor',
          prompt: inputs.prompt,
          model: data.config.videoModel,
          workflowNodeId: node.id,
          workflowNodeName: nodeName,
          ratio: data.config.ratio,
          duration: data.config.duration,
          resolution: data.config.resolution,
        });
      }
      callbacks.onEvent?.({ level: 'success', nodeId: node.id, nodeName, message: 'Video generated' });
    } catch (error) {
      const message = isAbortError(error) ? 'Stopped by user' : error instanceof Error ? error.message : String(error);
      callbacks.updateNodeData(node.id, { status: 'error', error: message } as Partial<GenerateVideoData>);
      callbacks.onEvent?.({ level: isAbortError(error) ? 'info' : 'error', nodeId: node.id, nodeName, message });
      throw error;
    }
  }

  if (node.type === 'extend_video') {
    callbacks.onEvent?.({ level: 'running', nodeId: node.id, nodeName, message: 'Extending video' });
    callbacks.updateNodeData(node.id, { status: 'running', error: undefined } as Partial<ExtendVideoData>);
    try {
      throwIfAborted(callbacks.signal);
      const inputs = resolveInputs(node, nodes, edges);
      const data = node.data as ExtendVideoData;
      const result = await runWithQuotaRetry(
        () => runExtendVideoNode({
          prompt: inputs.prompt,
          sourceVideo: inputs.sourceVideo,
          config: data.config,
          signal: callbacks.signal,
          onProgress: (message) => {
            if (callbacks.signal?.aborted) return;
            callbacks.updateNodeData(node.id, { error: message } as Partial<ExtendVideoData>);
            callbacks.onEvent?.({ level: 'running', nodeId: node.id, nodeName, message });
          },
        }),
        callbacks,
        node.id,
        nodeName
      );
      throwIfAborted(callbacks.signal);
      callbacks.updateNodeData(node.id, {
        status: 'success',
        error: undefined,
        videoUrl: result.previewUrl,
        videoUri: result.videoUri,
        videoBytes: result.videoBytes,
        mimeType: result.mimeType,
      } as Partial<ExtendVideoData>);
      if (result.videoBytes) {
        await addVideoBytesToLibrary({
          kind: 'video',
          name: `${nodeName.replace(/\s+/g, '-')}-${Date.now()}.mp4`,
          videoBytes: result.videoBytes,
          mimeType: result.mimeType,
          source: 'Workflow Editor',
          prompt: inputs.prompt,
          model: data.config.videoModel,
          workflowNodeId: node.id,
          workflowNodeName: nodeName,
          ratio: data.config.ratio,
          duration: data.config.duration,
          resolution: data.config.resolution,
        });
      }
      callbacks.onEvent?.({ level: 'success', nodeId: node.id, nodeName, message: 'Video extended' });
    } catch (error) {
      const message = isAbortError(error) ? 'Stopped by user' : error instanceof Error ? error.message : String(error);
      callbacks.updateNodeData(node.id, { status: 'error', error: message } as Partial<ExtendVideoData>);
      callbacks.onEvent?.({ level: isAbortError(error) ? 'info' : 'error', nodeId: node.id, nodeName, message });
      throw error;
    }
  }

  if (node.type === 'upscale_image') {
    callbacks.onEvent?.({ level: 'running', nodeId: node.id, nodeName, message: 'Upscaling image' });
    callbacks.updateNodeData(node.id, { status: 'running', error: undefined, progress: 'Preparing image...' } as Partial<UpscaleImageData>);
    try {
      throwIfAborted(callbacks.signal);
      const inputs = resolveInputs(node, nodes, edges);
      const data = node.data as UpscaleImageData;
      if (!inputs.image) throw new Error('Upscale Image node requires a connected image input.');
      const result = await runUpscaleNode({
        source: inputs.image,
        mediaType: 'image',
        fileName: `${nodeName.replace(/\s+/g, '-')}.png`,
        outputSize: data.config.outputSize,
        signal: callbacks.signal,
        onProgress: (message) => {
          callbacks.updateNodeData(node.id, { progress: message } as Partial<UpscaleImageData>);
          callbacks.onEvent?.({ level: 'running', nodeId: node.id, nodeName, message });
        },
      });
      const imageUrl = `data:${result.mimeType};base64,${result.dataBase64}`;
      await addDataUrlToLibrary({
        kind: 'image',
        name: result.fileName,
        mimeType: result.mimeType,
        dataUrl: imageUrl,
        source: 'Workflow Editor',
        model: `ffmpeg-${data.config.outputSize}`,
        workflowNodeId: node.id,
        workflowNodeName: nodeName,
        outputSize: data.config.outputSize,
      });
      callbacks.updateNodeData(node.id, { status: 'success', error: undefined, progress: undefined, imageUrl, mimeType: result.mimeType } as Partial<UpscaleImageData>);
      callbacks.onEvent?.({ level: 'success', nodeId: node.id, nodeName, message: 'Image upscaled' });
    } catch (error) {
      const message = isAbortError(error) ? 'Stopped by user' : error instanceof Error ? error.message : String(error);
      callbacks.updateNodeData(node.id, { status: 'error', error: message, progress: undefined } as Partial<UpscaleImageData>);
      callbacks.onEvent?.({ level: isAbortError(error) ? 'info' : 'error', nodeId: node.id, nodeName, message });
      throw error;
    }
  }

  if (node.type === 'upscale_video') {
    callbacks.onEvent?.({ level: 'running', nodeId: node.id, nodeName, message: 'Upscaling video' });
    callbacks.updateNodeData(node.id, { status: 'running', error: undefined, progress: 'Preparing video...' } as Partial<UpscaleVideoData>);
    try {
      throwIfAborted(callbacks.signal);
      const inputs = resolveInputs(node, nodes, edges);
      const data = node.data as UpscaleVideoData;
      if (!inputs.sourceVideo) throw new Error('Upscale Video node requires a connected source video input.');
      const result = await runUpscaleNode({
        source: inputs.sourceVideo,
        mediaType: 'video',
        fileName: `${nodeName.replace(/\s+/g, '-')}.mp4`,
        outputSize: data.config.outputSize,
        signal: callbacks.signal,
        onProgress: (message) => {
          callbacks.updateNodeData(node.id, { progress: message } as Partial<UpscaleVideoData>);
          callbacks.onEvent?.({ level: 'running', nodeId: node.id, nodeName, message });
        },
      });
      const blob = base64ToBlob(result.dataBase64, result.mimeType);
      const videoUrl = URL.createObjectURL(blob);
      await addVideoBytesToLibrary({
        kind: 'video',
        name: result.fileName,
        videoBytes: result.dataBase64,
        mimeType: result.mimeType,
        source: 'Workflow Editor',
        model: `ffmpeg-${data.config.outputSize}`,
        workflowNodeId: node.id,
        workflowNodeName: nodeName,
        outputSize: data.config.outputSize,
      });
      callbacks.updateNodeData(node.id, { status: 'success', error: undefined, progress: undefined, videoUrl, videoBytes: result.dataBase64, mimeType: result.mimeType } as Partial<UpscaleVideoData>);
      callbacks.onEvent?.({ level: 'success', nodeId: node.id, nodeName, message: 'Video upscaled' });
    } catch (error) {
      const message = isAbortError(error) ? 'Stopped by user' : error instanceof Error ? error.message : String(error);
      callbacks.updateNodeData(node.id, { status: 'error', error: message, progress: undefined } as Partial<UpscaleVideoData>);
      callbacks.onEvent?.({ level: isAbortError(error) ? 'info' : 'error', nodeId: node.id, nodeName, message });
      throw error;
    }
  }
}

export function throwIfAborted(signal?: AbortSignal) {
  if (!signal?.aborted) return;
  throw new DOMException('Stopped by user', 'AbortError');
}

export function isAbortError(error: unknown) {
  return error instanceof DOMException && error.name === 'AbortError';
}

async function runWithQuotaRetry<T>(
  action: () => Promise<T>,
  callbacks: WorkflowRunCallbacks,
  nodeId: string,
  nodeName: string
): Promise<T> {
  const maxRetries = 2;
  for (let attempt = 0; attempt <= maxRetries; attempt++) {
    try {
      return await action();
    } catch (error) {
      if (!isQuotaError(error) || attempt >= maxRetries) throw error;
      const retryNumber = attempt + 1;
      const message = `Quota exhausted. Waiting 30s before retry ${retryNumber}/${maxRetries}.`;
      callbacks.updateNodeData(nodeId, { error: message } as Partial<WorkflowNodeData>);
      callbacks.onEvent?.({ level: 'running', nodeId, nodeName, message });
      await abortableDelay(30000, callbacks.signal);
      throwIfAborted(callbacks.signal);
    }
  }
  throw new Error('Retry loop ended unexpectedly.');
}

function isQuotaError(error: unknown) {
  const message = error instanceof Error ? error.message : String(error);
  return /429|RESOURCE_EXHAUSTED|Resource has been exhausted|quota/i.test(message);
}

function abortableDelay(ms: number, signal?: AbortSignal) {
  return new Promise<void>((resolve, reject) => {
    if (signal?.aborted) {
      reject(new DOMException('Stopped by user', 'AbortError'));
      return;
    }
    const timer = window.setTimeout(resolve, ms);
    signal?.addEventListener(
      'abort',
      () => {
        window.clearTimeout(timer);
        reject(new DOMException('Stopped by user', 'AbortError'));
      },
      { once: true }
    );
  });
}

function hasReusableOutput(node: WorkflowNode) {
  if (node.type === 'generate_image') {
    const data = node.data as GenerateImageData;
    return data.status === 'success' && Array.isArray(data.generatedImages) && data.generatedImages.length > 0;
  }
  if (node.type === 'generate_video') {
    const data = node.data as GenerateVideoData;
    return data.status === 'success' && Boolean(data.videoUri || data.videoBytes || data.videoUrl);
  }
  if (node.type === 'extend_video') {
    const data = node.data as ExtendVideoData;
    return data.status === 'success' && Boolean(data.videoUri || data.videoBytes || data.videoUrl);
  }
  if (node.type === 'upscale_image') {
    const data = node.data as UpscaleImageData;
    return data.status === 'success' && Boolean(data.imageUrl);
  }
  if (node.type === 'upscale_video') {
    const data = node.data as UpscaleVideoData;
    return data.status === 'success' && Boolean(data.videoBytes || data.videoUrl);
  }
  return false;
}

function resolveInputs(targetNode: WorkflowNode, nodes: WorkflowNode[], edges: WorkflowEdge[]) {
  const inputs: Record<string, string> = {};
  edges
    .filter((edge) => edge.target === targetNode.id)
    .forEach((edge) => {
      const source = nodes.find((node) => node.id === edge.source);
      if (!source || !edge.targetHandle || !edge.sourceHandle) return;
      const value = source.type === 'prompt_template'
        ? resolvePromptTemplateWithInputs(source, nodes, edges)
        : resolveOutput(source, edge.sourceHandle);
      if (value) inputs[edge.targetHandle] = value;
    });
  return inputs;
}

function resolveOutput(node: WorkflowNode, sourcePort: string) {
  if (node.type === 'upload_image') {
    return (node.data as UploadImageData).imageUrl;
  }
  if (node.type === 'upload_video') {
    const data = node.data as UploadVideoData;
    return data.videoUri || data.videoUrl;
  }
  if (node.type === 'prompt') {
    return (node.data as PromptData).text;
  }
  if (node.type === 'prompt_template') {
    return resolvePromptTemplate(node.data as PromptTemplateData, sourcePort);
  }
  if (node.type === 'generate_image') {
    const data = node.data as GenerateImageData;
    if (sourcePort === 'image 1') return data.generatedImages[0];
    if (sourcePort === 'image 2') return data.generatedImages[1];
  }
  if (node.type === 'generate_video') {
    const data = node.data as GenerateVideoData;
    if (data.videoUri) return data.videoUri;
    return data.videoUrl;
  }
  if (node.type === 'extend_video') {
    const data = node.data as ExtendVideoData;
    if (data.videoUri) return data.videoUri;
    return data.videoUrl;
  }
  if (node.type === 'upscale_image') {
    return (node.data as UpscaleImageData).imageUrl;
  }
  if (node.type === 'upscale_video') {
    const data = node.data as UpscaleVideoData;
    return data.videoUrl;
  }
  return undefined;
}

function resolvePromptTemplate(data: PromptTemplateData, _sourcePort: string) {
  return data.template;
}

function resolvePromptTemplateWithInputs(node: WorkflowNode, nodes: WorkflowNode[], edges: WorkflowEdge[]) {
  const data = node.data as PromptTemplateData;
  const incomingText = edges
    .filter((edge) => edge.target === node.id && edge.targetHandle === 'text_in')
    .map((edge) => {
      const source = nodes.find((item) => item.id === edge.source);
      return source && edge.sourceHandle ? resolveOutput(source, edge.sourceHandle) : '';
    })
    .filter(Boolean)
    .join('\n');

  if (!incomingText) return data.template;
  if (data.template.includes('{input}')) return data.template.replaceAll('{input}', incomingText);
  return `${data.template}\n${incomingText}`.trim();
}

function base64ToBlob(base64: string, mimeType: string) {
  const byteCharacters = atob(base64);
  const byteArrays = [];
  for (let offset = 0; offset < byteCharacters.length; offset += 1024) {
    const slice = byteCharacters.slice(offset, offset + 1024);
    const byteNumbers = new Array(slice.length);
    for (let index = 0; index < slice.length; index++) {
      byteNumbers[index] = slice.charCodeAt(index);
    }
    byteArrays.push(new Uint8Array(byteNumbers));
  }
  return new Blob(byteArrays, { type: mimeType });
}
