import React, { useEffect, useMemo, useState } from 'react';
import { useUpdateNodeInternals, type NodeProps } from '@xyflow/react';
import { Download, FolderDown, Loader2 } from 'lucide-react';
import type {
  DownloadData,
  DownloadOutputSize,
  ExtendVideoData,
  GenerateImageData,
  GenerateVideoData,
  UploadImageData,
  UploadVideoData,
  UpscaleImageData,
  UpscaleVideoData,
  WorkflowEdge,
  WorkflowNode,
} from '../types';
import { useWorkflowStore } from '../store/workflowStore';
import { getDownloadDirectory, hydrateDownloadDirectoryFromElectron, loadCachedSettings, setDownloadDirectory, SETTINGS_CHANGED_EVENT } from '../../../services/appSettings';
import { BaseNode } from './BaseNode';
import { PortHandle } from './PortHandle';

type DownloadAsset = {
  type: 'image' | 'video';
  url: string;
  name: string;
};

type BundleFile = {
  fileName: string;
  dataBase64: string;
  mimeType?: string;
  mediaType: 'image' | 'video';
};

const MEDIA_PORT_PATTERN = /^media (\d+)$/;
const FIRST_PORT_TOP = 124;
const PORT_GAP = 28;

export const DownloadNode: React.FC<NodeProps<WorkflowNode>> = ({ id, data, selected }) => {
  const updateNodeInternals = useUpdateNodeInternals();
  const nodes = useWorkflowStore((state) => state.nodes);
  const edges = useWorkflowStore((state) => state.edges);
  const updateNodeData = useWorkflowStore((state) => state.updateNodeData);
  const nodeData = data as DownloadData;
  const [downloadDirectory, setDownloadDirectoryState] = useState(() => getDownloadDirectory());
  const outputSize = nodeData.outputSize || 'original';

  const incomingMediaEdges = useMemo(
    () => edges.filter((edge) => edge.target === id && isMediaPort(edge.targetHandle)),
    [edges, id]
  );
  const portCount = useMemo(() => getVisiblePortCount(incomingMediaEdges), [incomingMediaEdges]);
  const mediaPorts = useMemo(
    () => Array.from({ length: portCount }, (_item, index) => `media ${index + 1}`),
    [portCount]
  );
  const assets = useMemo(() => collectAssets(id, nodes, edges), [id, nodes, edges]);
  const imageCount = assets.filter((asset) => asset.type === 'image').length;
  const videoCount = assets.filter((asset) => asset.type === 'video').length;
  const portSpacerHeight = Math.max(72, portCount * PORT_GAP + 12);

  useEffect(() => {
    updateNodeInternals(id);
  }, [id, portCount, updateNodeInternals]);

  useEffect(() => {
    const handleSettingsChanged = () => setDownloadDirectoryState(loadCachedSettings().downloadDirectory);
    window.addEventListener(SETTINGS_CHANGED_EVENT, handleSettingsChanged);
    void hydrateDownloadDirectoryFromElectron()
      .then((nextSettings) => setDownloadDirectoryState(nextSettings.downloadDirectory))
      .catch(() => undefined);
    return () => window.removeEventListener(SETTINGS_CHANGED_EVENT, handleSettingsChanged);
  }, []);

  const chooseDownloadFolder = async () => {
    if (!window.workflowApi?.selectDownloadDirectory) {
      updateNodeData(id, { status: 'error', error: 'Download folder picker is only available in the Electron app.' } as Partial<DownloadData>);
      return;
    }
    try {
      const result = await window.workflowApi.selectDownloadDirectory();
      if (!result.canceled && result.folderPath) {
        await setDownloadDirectory(result.folderPath);
        setDownloadDirectoryState(result.folderPath);
        updateNodeData(id, { status: 'idle', error: undefined } as Partial<DownloadData>);
      }
    } catch (error) {
      updateNodeData(id, { status: 'error', error: error instanceof Error ? error.message : String(error) } as Partial<DownloadData>);
    }
  };

  const downloadAll = async () => {
    if (nodeData.status === 'running') return;
    const inputValidation = validateDownloadInputs(id, nodes, edges);
    if (!inputValidation.ok) {
      updateNodeData(id, { status: 'error', error: inputValidation.error } as Partial<DownloadData>);
      return;
    }
    if (!downloadDirectory.trim()) {
      updateNodeData(id, { status: 'error', error: 'Please set a download folder first.' } as Partial<DownloadData>);
      return;
    }
    updateNodeData(id, { status: 'running', error: undefined, downloadPhase: 'Preparing files...' } as Partial<DownloadData>);
    try {
      const files: BundleFile[] = [];
      for (const [index, asset] of inputValidation.assets.entries()) {
        files.push(await assetToBundleFile(asset, index));
      }

      if (window.workflowApi?.saveMediaBundle) {
        updateNodeData(id, { downloadPhase: outputSize === 'original' ? 'Saving originals...' : `Upscaling to ${outputSize.toUpperCase()}...` } as Partial<DownloadData>);
        const result = await window.workflowApi.saveMediaBundle({
          targetDirectory: downloadDirectory.trim(),
          folderName: `${sanitizeFileName(nodeData.customName || 'omnigen-download')}-${formatTimestamp(new Date())}`,
          outputSize,
          files,
        });
        if (result.canceled) {
          updateNodeData(id, { status: 'idle', error: undefined } as Partial<DownloadData>);
          return;
        }
        updateNodeData(id, {
          status: 'success',
          error: undefined,
          downloadPhase: undefined,
          lastDownloadedCount: result.count || files.length,
          lastDownloadedFolder: result.folderPath,
        } as Partial<DownloadData>);
        return;
      }

      for (const [index, asset] of assets.entries()) {
        await downloadAsset(asset, index);
        await delay(180);
      }
      updateNodeData(id, { status: 'success', error: undefined, downloadPhase: undefined, lastDownloadedCount: assets.length } as Partial<DownloadData>);
    } catch (error) {
      updateNodeData(id, { status: 'error', downloadPhase: undefined, error: error instanceof Error ? error.message : String(error) } as Partial<DownloadData>);
    }
  };

  return (
    <BaseNode id={id} selected={selected} title={nodeData.customName} icon={<FolderDown size={16} className="text-emerald-300" />} minWidth={310}>
      {mediaPorts.map((port, index) => (
        <PortHandle key={port} id={port} label={`media ${index + 1}`} type="media" position="left" top={FIRST_PORT_TOP + index * PORT_GAP} />
      ))}

      <div className="rounded-md border border-slate-800 bg-slate-900/60 p-3">
        <div className="flex items-center justify-between gap-2">
          <div>
            <p className="text-sm font-semibold text-slate-100">Download folder</p>
            <p className="mt-1 text-xs text-slate-500">
              {imageCount} image(s), {videoCount} video(s)
            </p>
          </div>
          {nodeData.status === 'running' && <Loader2 size={16} className="animate-spin text-emerald-300" />}
        </div>

        <div className="mt-3 grid gap-2">
          <button
            type="button"
            onClick={chooseDownloadFolder}
            className="nodrag overflow-hidden rounded-md border border-slate-700 bg-slate-950 px-2 py-1.5 text-left text-[11px] text-slate-300 hover:border-emerald-400"
            title={downloadDirectory || 'Set download folder'}
          >
            {downloadDirectory || 'Set download folder'}
          </button>
          <select
            value={outputSize}
            onChange={(event) => updateNodeData(id, { outputSize: event.target.value as DownloadOutputSize } as Partial<DownloadData>)}
            className="nodrag rounded-md border border-slate-700 bg-slate-950 px-2 py-1.5 text-xs text-slate-100 outline-none focus:border-emerald-400"
          >
            <option value="original">Original</option>
            <option value="2k">2K FFmpeg soft upscale</option>
            <option value="4k">4K FFmpeg soft upscale</option>
          </select>
        </div>

        <button
          type="button"
          onClick={downloadAll}
          disabled={nodeData.status === 'running'}
          className="nodrag mt-3 flex w-full items-center justify-center gap-2 rounded-md bg-emerald-600 px-3 py-2 text-sm font-semibold text-white hover:bg-emerald-500 disabled:cursor-not-allowed disabled:bg-slate-800 disabled:text-slate-500"
        >
          <Download size={15} />
          Download all to folder
        </button>
      </div>

      <div className="mt-3 rounded-md border border-slate-800 bg-slate-950/70 px-3 py-2 text-xs leading-5 text-slate-500">
        Original writes the exact source bytes. 2K/4K uses FFmpeg Lanczos resize without heavy sharpening.
      </div>

      <div className="mt-2 text-xs">
        {nodeData.status === 'running' && <span className="text-emerald-300">{nodeData.downloadPhase || 'Downloading...'}</span>}
        {nodeData.status === 'success' && (
          <span className="text-emerald-300">Saved {nodeData.lastDownloadedCount || assets.length} file(s)</span>
        )}
        {nodeData.status === 'error' && <span className="text-red-300">{nodeData.error}</span>}
        {nodeData.status === 'idle' && <span className="text-slate-500">idle</span>}
      </div>

      <div className="mt-2 rounded-md border border-dashed border-slate-800 bg-slate-950/40 px-3 py-2 text-[11px] text-slate-500">
        {incomingMediaEdges.length ? `${incomingMediaEdges.length} connected input(s)` : 'Connect any generated image or video output'}
      </div>

      <div style={{ height: portSpacerHeight }} aria-hidden />
    </BaseNode>
  );
};

function getVisiblePortCount(edges: WorkflowEdge[]) {
  const indexes = edges.map((edge) => mediaPortIndex(edge.targetHandle)).filter((index): index is number => Number.isFinite(index));
  if (!indexes.length) return 1;
  return Math.max(...indexes) + 1;
}

function collectAssets(nodeId: string, nodes: WorkflowNode[], edges: WorkflowEdge[]): DownloadAsset[] {
  return edges
    .filter((edge) => edge.target === nodeId && (isMediaPort(edge.targetHandle) || isLegacyDownloadPort(edge.targetHandle)))
    .sort((a, b) => mediaPortIndex(a.targetHandle) - mediaPortIndex(b.targetHandle))
    .map((edge) => {
      const source = nodes.find((node) => node.id === edge.source);
      if (!source || !edge.sourceHandle) return undefined;
      return resolveAsset(source, edge.sourceHandle);
    })
    .filter((asset): asset is DownloadAsset => Boolean(asset?.url));
}

function validateDownloadInputs(
  nodeId: string,
  nodes: WorkflowNode[],
  edges: WorkflowEdge[]
): { ok: true; assets: DownloadAsset[] } | { ok: false; error: string } {
  const incomingEdges = edges
    .filter((edge) => edge.target === nodeId && (isMediaPort(edge.targetHandle) || isLegacyDownloadPort(edge.targetHandle)))
    .sort((a, b) => mediaPortIndex(a.targetHandle) - mediaPortIndex(b.targetHandle));

  if (!incomingEdges.length) {
    return { ok: false, error: 'No input connected.' };
  }

  const assets: DownloadAsset[] = [];
  for (const [index, edge] of incomingEdges.entries()) {
    const inputLabel = `Input ${index + 1}`;
    const source = nodes.find((node) => node.id === edge.source);
    if (!source || !edge.sourceHandle) {
      return { ok: false, error: `${inputLabel} has no source node.` };
    }
    const asset = resolveAsset(source, edge.sourceHandle);
    if (!asset?.url) {
      return { ok: false, error: `${inputLabel} has no downloadable media. Run the source node first.` };
    }
    assets.push(asset);
  }

  return { ok: true, assets };
}

function resolveAsset(node: WorkflowNode, sourcePort: string): DownloadAsset | undefined {
  const sourceName = sanitizeFileName(String((node.data as { customName?: string }).customName || node.type));
  if (node.type === 'upload_image') {
    const data = node.data as UploadImageData;
    return data.imageUrl ? { type: 'image', url: data.imageUrl, name: `${sourceName}.png` } : undefined;
  }
  if (node.type === 'generate_image') {
    const data = node.data as GenerateImageData;
    const index = sourcePort === 'image 2' ? 1 : 0;
    const url = data.generatedImages[index];
    return url ? { type: 'image', url, name: `${sourceName}-${index + 1}.png` } : undefined;
  }
  if (node.type === 'upload_video') {
    const data = node.data as UploadVideoData;
    const url = data.videoUri || data.videoUrl;
    return url ? { type: 'video', url, name: `${sourceName}.mp4` } : undefined;
  }
  if (node.type === 'generate_video') {
    const data = node.data as GenerateVideoData;
    const url = data.videoUri || data.videoUrl;
    return url ? { type: 'video', url, name: `${sourceName}.mp4` } : undefined;
  }
  if (node.type === 'extend_video') {
    const data = node.data as ExtendVideoData;
    const url = data.videoUri || data.videoUrl;
    return url ? { type: 'video', url, name: `${sourceName}.mp4` } : undefined;
  }
  if (node.type === 'upscale_image') {
    const data = node.data as UpscaleImageData;
    return data.imageUrl ? { type: 'image', url: data.imageUrl, name: `${sourceName}.png` } : undefined;
  }
  if (node.type === 'upscale_video') {
    const data = node.data as UpscaleVideoData;
    const url = data.videoUrl || (data.videoBytes ? `data:${data.mimeType || 'video/mp4'};base64,${data.videoBytes}` : '');
    return url ? { type: 'video', url, name: `${sourceName}.mp4` } : undefined;
  }
  return undefined;
}

async function assetToBundleFile(asset: DownloadAsset, index: number): Promise<BundleFile> {
  const blob = await fetchAssetBlob(asset.url);
  const extension = extensionFor(asset, blob.type);
  const fileName = ensureExtension(`${String(index + 1).padStart(2, '0')}-${asset.name}`, extension);
  return {
    fileName,
    dataBase64: await blobToBase64(blob),
    mimeType: blob.type,
    mediaType: asset.type,
  };
}

async function downloadAsset(asset: DownloadAsset, index: number) {
  const href = await getDownloadHref(asset.url);
  const link = document.createElement('a');
  link.href = href;
  link.download = `${String(index + 1).padStart(2, '0')}-${asset.name}`;
  document.body.appendChild(link);
  link.click();
  link.remove();
  if (href.startsWith('blob:') && href !== asset.url) {
    window.setTimeout(() => URL.revokeObjectURL(href), 5000);
  }
}

async function fetchAssetBlob(url: string) {
  if (url.startsWith('gs://') || isProtectedVertexMediaUrl(url)) {
    const mediaProxyBase = window.location.protocol === 'file:' ? 'http://127.0.0.1:5000' : '';
    const response = await fetch(`${mediaProxyBase}/media-proxy`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-App-Proxy': '9zzFmC4kpzw5hlwbyC2KduPyQku8lB5u',
      },
      body: JSON.stringify({ originalUrl: url }),
    });
    if (!response.ok) throw new Error(`Could not download media: ${response.statusText}`);
    return await response.blob();
  }

  const response = await fetch(url);
  if (!response.ok) throw new Error(`Could not download media: ${response.statusText}`);
  return await response.blob();
}

async function getDownloadHref(url: string) {
  if (url.startsWith('gs://') || isProtectedVertexMediaUrl(url)) {
    return URL.createObjectURL(await fetchAssetBlob(url));
  }
  return url;
}

function blobToBase64(blob: Blob) {
  return new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const value = String(reader.result || '');
      resolve(value.includes(',') ? value.split(',')[1] : value);
    };
    reader.onerror = () => reject(reader.error || new Error('Could not read media file.'));
    reader.readAsDataURL(blob);
  });
}

function isProtectedVertexMediaUrl(url: string) {
  try {
    const parsed = new URL(url);
    return parsed.hostname === 'aiplatform.googleapis.com' || parsed.hostname.endsWith('-aiplatform.googleapis.com') || parsed.hostname.includes('aiplatform.clients6.google.com');
  } catch {
    return false;
  }
}

function isMediaPort(handleId: string | null | undefined) {
  return Boolean(handleId && MEDIA_PORT_PATTERN.test(handleId));
}

function isLegacyDownloadPort(handleId: string | null | undefined) {
  return Boolean(handleId && (/^image \d+$/.test(handleId) || /^video \d+$/.test(handleId)));
}

function mediaPortIndex(handleId: string | null | undefined) {
  const mediaMatch = String(handleId || '').match(MEDIA_PORT_PATTERN);
  if (mediaMatch) return Number(mediaMatch[1]);
  const legacyMatch = String(handleId || '').match(/^(?:image|video) (\d+)$/);
  return legacyMatch ? Number(legacyMatch[1]) : Number.MAX_SAFE_INTEGER;
}

function extensionFor(asset: DownloadAsset, mimeType?: string) {
  if (mimeType?.includes('png')) return 'png';
  if (mimeType?.includes('jpeg') || mimeType?.includes('jpg')) return 'jpg';
  if (mimeType?.includes('webp')) return 'webp';
  if (mimeType?.includes('gif')) return 'gif';
  if (mimeType?.includes('webm')) return 'webm';
  if (mimeType?.includes('quicktime')) return 'mov';
  if (mimeType?.includes('mp4')) return 'mp4';
  return asset.type === 'video' ? 'mp4' : 'png';
}

function ensureExtension(fileName: string, extension: string) {
  const cleanName = sanitizeFileName(fileName);
  if (new RegExp(`\\.${extension}$`, 'i').test(cleanName)) return cleanName;
  return `${cleanName.replace(/\.[a-z0-9]+$/i, '')}.${extension}`;
}

function sanitizeFileName(value: string) {
  return value.trim().replace(/[<>:"/\\|?*\x00-\x1F]+/g, '-').replace(/\s+/g, '-') || 'omnigen-media';
}

function formatTimestamp(date: Date) {
  const pad = (value: number) => String(value).padStart(2, '0');
  return `${date.getFullYear()}${pad(date.getMonth() + 1)}${pad(date.getDate())}-${pad(date.getHours())}${pad(date.getMinutes())}${pad(date.getSeconds())}`;
}

function delay(ms: number) {
  return new Promise((resolve) => window.setTimeout(resolve, ms));
}
