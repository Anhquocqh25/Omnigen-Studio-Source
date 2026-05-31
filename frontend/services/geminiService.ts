import { GoogleGenAI, Modality } from '@google/genai';
import { FileData } from '../types.ts';
import { getClientApiKey, getVideoOutputGcsUri } from './appSettings.ts';

const createAi = () => new GoogleGenAI({ apiKey: getClientApiKey(), vertexai: true });

export type ModelOption = {
  value: string;
  label: string;
  supportsImageInput?: boolean;
  supportsAudio?: boolean;
  supportsReferenceImages?: boolean;
  aspectRatios?: string[];
  durationOptions?: number[];
  supportsResolution?: boolean;
  supportsLastFrame?: boolean;
  supportsExtension?: boolean;
};

export type VideoGenerationSettings = {
  aspectRatio?: string;
  includeAudio?: boolean;
  resolution?: '720p' | '1080p';
  durationSeconds?: number;
  feature?: 'generation' | 'extension';
  outputGcsUri?: string;
};

export type GeneratedVideoResult = {
  previewUrl: string;
  videoUri?: string;
  videoBytes?: string;
  mimeType: string;
};

export const TEXT_MODELS: ModelOption[] = [
  { value: 'gemini-3-pro-preview', label: 'Gemini 3 Pro Preview' },
  { value: 'gemini-3-flash-preview', label: 'Gemini 3 Flash Preview' },
  { value: 'gemini-2.5-flash', label: 'Gemini 2.5 Flash' },
  { value: 'gemini-2.5-pro', label: 'Gemini 2.5 Pro' },
  { value: 'gemini-2.5-flash-lite', label: 'Gemini 2.5 Flash-Lite' },
];

export const IMAGE_MODELS: ModelOption[] = [
  { value: 'gemini-3-pro-image-preview', label: 'Nano Banana Pro (Gemini 3 Pro Image)', supportsReferenceImages: true },
  { value: 'gemini-2.5-flash-image', label: 'Nano Banana (Gemini 2.5 Flash Image)', supportsReferenceImages: true },
  { value: 'imagen-4.0-generate-001', label: 'Imagen 4.0 Generate' },
  { value: 'imagen-4.0-fast-generate-001', label: 'Imagen 4.0 Fast' },
  { value: 'imagen-4.0-ultra-generate-001', label: 'Imagen 4.0 Ultra' },
  { value: 'imagen-3.0-generate-002', label: 'Imagen 3.0 Generate 002' },
  { value: 'imagen-3.0-generate-001', label: 'Imagen 3.0 Generate 001' },
  { value: 'imagen-3.0-fast-generate-001', label: 'Imagen 3.0 Fast Generate' },
];

export const VIDEO_MODELS: ModelOption[] = [
  { value: 'veo-3.1-generate-001', label: 'Veo 3.1 Generate', supportsImageInput: true, supportsAudio: true, supportsResolution: true, supportsLastFrame: true, supportsExtension: true, aspectRatios: ['16:9', '9:16'], durationOptions: [4, 6, 8] },
  { value: 'veo-3.1-fast-generate-001', label: 'Veo 3.1 Fast Generate', supportsImageInput: true, supportsAudio: true, supportsResolution: true, supportsLastFrame: true, supportsExtension: true, aspectRatios: ['16:9', '9:16'], durationOptions: [4, 6, 8] },
  { value: 'veo-3.1-generate-preview', label: 'Veo 3.1 Generate Preview', supportsImageInput: true, supportsAudio: true, supportsResolution: true, supportsLastFrame: true, supportsExtension: true, aspectRatios: ['16:9', '9:16'], durationOptions: [4, 6, 8] },
  { value: 'veo-3.1-fast-generate-preview', label: 'Veo 3.1 Fast Generate Preview', supportsImageInput: true, supportsAudio: true, supportsResolution: true, supportsLastFrame: true, supportsExtension: true, aspectRatios: ['16:9', '9:16'], durationOptions: [4, 6, 8] },
  { value: 'veo-3.0-generate-001', label: 'Veo 3.0 Generate', supportsImageInput: true, supportsAudio: true, supportsResolution: true, supportsLastFrame: true, aspectRatios: ['16:9', '9:16'], durationOptions: [4, 6, 8] },
  { value: 'veo-3.0-fast-generate-001', label: 'Veo 3.0 Fast Generate', supportsImageInput: true, supportsAudio: true, supportsResolution: true, supportsLastFrame: true, aspectRatios: ['16:9', '9:16'], durationOptions: [4, 6, 8] },
  { value: 'veo-2.0-generate-001', label: 'Veo 2.0 Generate', supportsImageInput: true, supportsLastFrame: true, aspectRatios: ['16:9', '9:16'], durationOptions: [5, 6, 7, 8] },
];

const DEFAULT_VIDEO_CAPABILITIES: Required<Pick<ModelOption, 'aspectRatios' | 'durationOptions'>> &
  Pick<ModelOption, 'supportsAudio' | 'supportsImageInput' | 'supportsResolution' | 'supportsLastFrame' | 'supportsExtension'> = {
  aspectRatios: ['16:9', '9:16'],
  durationOptions: [8],
  supportsAudio: false,
  supportsImageInput: true,
  supportsResolution: false,
  supportsLastFrame: false,
  supportsExtension: false,
};

export function splitBatchPrompts(prompt: string): string[] {
  return prompt
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean);
}

export function supportsImageReferences(model: string): boolean {
  return Boolean(IMAGE_MODELS.find((option) => option.value === model)?.supportsReferenceImages || model.startsWith('gemini-'));
}

export function getVideoModelCapabilities(model: string) {
  const option = VIDEO_MODELS.find((item) => item.value === model);
  return {
    ...DEFAULT_VIDEO_CAPABILITIES,
    ...(option || {}),
    aspectRatios: option?.aspectRatios || DEFAULT_VIDEO_CAPABILITIES.aspectRatios,
    durationOptions: option?.durationOptions || DEFAULT_VIDEO_CAPABILITIES.durationOptions,
  };
}

export function normalizeVideoSettings(settings: VideoGenerationSettings | undefined, model: string): VideoGenerationSettings {
  const capabilities = getVideoModelCapabilities(model);
  const feature = settings?.feature || 'generation';
  const aspectRatio = capabilities.aspectRatios.includes(settings?.aspectRatio || '')
    ? settings?.aspectRatio
    : capabilities.aspectRatios[0];
  const durationOptions = feature === 'extension' ? [7] : capabilities.durationOptions;
  const durationSeconds = durationOptions.includes(settings?.durationSeconds || 0)
    ? settings?.durationSeconds
    : durationOptions[durationOptions.length - 1];
  const resolution = feature === 'extension'
    ? '720p'
    : capabilities.supportsResolution
      ? settings?.resolution || '720p'
      : undefined;
  return {
    aspectRatio,
    durationSeconds,
    resolution,
    includeAudio: Boolean(settings?.includeAudio && capabilities.supportsAudio),
    feature,
  };
}

export function validateVideoSettings(
  settings: VideoGenerationSettings | undefined,
  model: string,
  options: { mode?: 'TEXT' | 'FRAME' | 'EXTEND'; hasImage?: boolean; hasLastFrame?: boolean } = {}
): string[] {
  const capabilities = getVideoModelCapabilities(model);
  const errors: string[] = [];
  const mode = options.mode || 'TEXT';
  if (mode === 'FRAME' && !options.hasImage) errors.push('FRAME mode requires a Start Frame image.');
  if (mode === 'EXTEND' && !capabilities.supportsExtension) errors.push(`${capabilities.label || model} does not support video extension.`);
  if (settings?.aspectRatio && !capabilities.aspectRatios.includes(settings.aspectRatio)) {
    errors.push(`${settings.aspectRatio} is not supported by ${capabilities.label || model}.`);
  }
  const durationOptions = mode === 'EXTEND' ? [7] : capabilities.durationOptions;
  if (settings?.durationSeconds && !durationOptions.includes(settings.durationSeconds)) {
    errors.push(`${settings.durationSeconds}s is not supported by ${capabilities.label || model}.`);
  }
  if (settings?.includeAudio && !capabilities.supportsAudio) errors.push(`${capabilities.label || model} does not support audio generation.`);
  if (options.hasLastFrame && !capabilities.supportsLastFrame) errors.push(`${capabilities.label || model} does not support End Frame.`);
  return errors;
}

export const generateText = async (prompt: string, model: string = TEXT_MODELS[0].value): Promise<string> => {
  const ai = createAi();
  const response = await ai.models.generateContent({
    model,
    contents: prompt,
  });
  return response.text || '';
};

export const generateImage = async (
  prompt: string,
  aspectRatio: string = '1:1',
  model: string = IMAGE_MODELS[0].value,
  referenceImages: FileData[] = []
): Promise<string> => {
  const ai = createAi();
  if (model.startsWith('gemini-')) {
    const requestParts: any[] = [
      { text: prompt },
      ...referenceImages.map((image) => ({
        inlineData: {
          mimeType: image.mimeType,
          data: image.data,
        },
      })),
    ];

    const response = await ai.models.generateContent({
      model,
      contents: [{ role: 'user', parts: requestParts }],
      config: {
        responseModalities: [Modality.TEXT, Modality.IMAGE],
        imageConfig: {
          aspectRatio,
        },
      } as any,
    });

    const parts = response.candidates?.[0]?.content?.parts || [];
    const imagePart = parts.find((part) => part.inlineData);
    if (imagePart?.inlineData) {
      return `data:${imagePart.inlineData.mimeType};base64,${imagePart.inlineData.data}`;
    }
    throw new Error("No image generated");
  }

  if (referenceImages.length > 0) {
    throw new Error("Reference images require a Nano Banana/Gemini image model.");
  }

  const response = await ai.models.generateImages({
    model,
    prompt,
    config: {
      numberOfImages: 1,
      outputMimeType: 'image/jpeg',
      aspectRatio,
    },
  });
  
  if (response.generatedImages && response.generatedImages.length > 0) {
    const base64ImageBytes = response.generatedImages[0].image.imageBytes;
    return `data:image/jpeg;base64,${base64ImageBytes}`;
  }
  throw new Error("No image generated");
};

export const generateVideo = async (
  prompt: string, 
  image?: FileData, 
  onProgress?: (msg: string) => void,
  settings?: VideoGenerationSettings,
  model: string = VIDEO_MODELS[0].value
): Promise<string> => {
  const result = await generateVideoWithMetadata(prompt, image, onProgress, settings, model);
  return result.previewUrl;
};

export const generateVideoWithMetadata = async (
  prompt: string,
  image?: FileData,
  onProgress?: (msg: string) => void,
  settings?: VideoGenerationSettings,
  model: string = VIDEO_MODELS[0].value,
  lastFrame?: FileData,
  signal?: AbortSignal
): Promise<GeneratedVideoResult> => {
  const ai = createAi();
  throwIfAborted(signal);
  const validationErrors = validateVideoSettings(settings, model, { mode: image ? 'FRAME' : 'TEXT', hasImage: Boolean(image), hasLastFrame: Boolean(lastFrame) });
  if (validationErrors.length) throw new Error(validationErrors.join(' '));

  const request: any = {
    model,
    prompt,
    config: buildVideoConfig(settings, model),
  };

  if (image) {
    request.image = {
      imageBytes: image.data,
      mimeType: image.mimeType,
    };
  }
  if (lastFrame) {
    request.lastFrame = {
      imageBytes: lastFrame.data,
      mimeType: lastFrame.mimeType,
    };
  }

  if (onProgress) onProgress("Initiating video generation...");
  const operation = await pollVideoOperation(ai, await ai.models.generateVideos(request), onProgress, signal);
  return extractVideoResult(operation, onProgress, signal);
};

export const extendVideo = async (
  prompt: string,
  sourceVideo: FileData,
  onProgress?: (msg: string) => void,
  settings?: VideoGenerationSettings,
  model: string = VIDEO_MODELS[0].value,
  signal?: AbortSignal
): Promise<GeneratedVideoResult> => {
  const ai = createAi();
  throwIfAborted(signal);
  const normalizedSettings = normalizeVideoSettings({ ...settings, feature: 'extension', durationSeconds: 7 }, model);
  const validationErrors = validateVideoSettings(normalizedSettings, model, { mode: 'EXTEND' });
  if (validationErrors.length) throw new Error(validationErrors.join(' '));
  const request: any = {
    model,
    prompt,
    video: videoBytesToFileData(sourceVideo),
    config: buildVideoConfig(normalizedSettings, model),
  };

  if (onProgress) onProgress("Initiating video extension...");
  const operation = await pollVideoOperation(ai, await ai.models.generateVideos(request), onProgress, signal);
  return extractVideoResult(operation, onProgress, signal);
};

export function videoBytesToFileData(video: FileData) {
  if (video.uri) {
    return {
      uri: video.uri,
      mimeType: video.mimeType || 'video/mp4',
    };
  }
  return {
    videoBytes: video.data,
    mimeType: video.mimeType || 'video/mp4',
  };
}

function buildVideoConfig(settings: VideoGenerationSettings | undefined, model: string) {
  const normalizedSettings = normalizeVideoSettings(settings, model);
  const config: Record<string, unknown> = {
    numberOfVideos: 1,
    ...(normalizedSettings.aspectRatio ? { aspectRatio: normalizedSettings.aspectRatio } : {}),
    ...(normalizedSettings.durationSeconds ? { durationSeconds: normalizedSettings.durationSeconds } : {}),
  };
  if (normalizedSettings.resolution && getVideoModelCapabilities(model).supportsResolution) {
    config.resolution = normalizedSettings.resolution;
  }
  if (normalizedSettings.includeAudio) {
    config.generateAudio = true;
  }
  const outputGcsUri = normalizedSettings.outputGcsUri || getVideoOutputGcsUri();
  if (outputGcsUri) {
    config.outputGcsUri = outputGcsUri;
  }
  return config;
}

async function pollVideoOperation(ai: GoogleGenAI, operation: any, onProgress?: (msg: string) => void, signal?: AbortSignal) {
  let attempts = 0;
  while (!operation.done) {
    throwIfAborted(signal);
    attempts++;
    if (onProgress) onProgress(`Generating video... (Attempt ${attempts}, this may take a few minutes)`);
    await abortableDelay(10000, signal);
    throwIfAborted(signal);
    operation = await ai.operations.getVideosOperation({ operation });
  }
  return operation;
}

async function extractVideoResult(operation: any, onProgress?: (msg: string) => void, signal?: AbortSignal): Promise<GeneratedVideoResult> {
  throwIfAborted(signal);
  if ((operation as any).error) {
    throw new Error(formatGoogleError((operation as any).error));
  }

  const videoResult =
    operation.response?.generatedVideos?.[0]?.video ||
    (operation as any).response?.videos?.[0] ||
    (operation as any).response?.generatedSamples?.[0]?.video;

  const downloadLink = videoResult?.uri || videoResult?.gcsUri;
  if (downloadLink) {
    if (onProgress) onProgress("Fetching video data...");
    const mediaProxyBase = window.location.protocol === 'file:' ? 'http://127.0.0.1:5000' : '';
    const videoResponse = await fetch(`${mediaProxyBase}/media-proxy`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-App-Proxy': '9zzFmC4kpzw5hlwbyC2KduPyQku8lB5u',
      },
      body: JSON.stringify({ originalUrl: downloadLink }),
      signal,
    });
    if (!videoResponse.ok) {
        throw new Error(`Failed to fetch video: ${videoResponse.statusText}`);
    }
    const videoBlob = await videoResponse.blob();
    throwIfAborted(signal);
    const mimeType = videoBlob.type || videoResult?.mimeType || 'video/mp4';
    const fetchedVideoBytes = await blobToBase64(videoBlob);
    return {
      previewUrl: URL.createObjectURL(videoBlob),
      videoUri: downloadLink,
      videoBytes: fetchedVideoBytes,
      mimeType,
    };
  }

  const videoBytes = videoResult?.videoBytes || videoResult?.bytesBase64Encoded || videoResult?.encodedVideo;
  if (videoBytes) {
    const mimeType = videoResult?.mimeType || videoResult?.encoding || 'video/mp4';
    if (onProgress) onProgress("Preparing video preview...");
    return {
      previewUrl: base64ToObjectUrl(videoBytes, mimeType),
      videoBytes,
      mimeType,
    };
  }

  if (!downloadLink) {
    const detail = JSON.stringify({
      operationName: operation.name,
      responseKeys: Object.keys((operation as any).response || {}),
      raiMediaFilteredCount: (operation as any).response?.raiMediaFilteredCount,
      raiMediaFilteredReasons: (operation as any).response?.raiMediaFilteredReasons,
    });
    throw new Error(`Video generation completed but no video output was returned. ${detail}`);
  }
}

function throwIfAborted(signal?: AbortSignal) {
  if (!signal?.aborted) return;
  throw new DOMException('Stopped by user', 'AbortError');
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

function base64ToObjectUrl(base64: string, mimeType: string) {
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
  return URL.createObjectURL(new Blob(byteArrays, { type: mimeType }));
}

function blobToBase64(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(reader.error);
    reader.onload = () => {
      const result = String(reader.result || '');
      resolve(result.split(',')[1] || '');
    };
    reader.readAsDataURL(blob);
  });
}

function formatGoogleError(error: any) {
  if (!error) return 'Video generation failed.';
  if (typeof error === 'string') return error;
  return error.message || error.status || JSON.stringify(error);
}
