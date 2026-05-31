import { FileData } from '../../../types';
import { extendVideo, generateImage, generateVideoWithMetadata } from '../../../services/geminiService';
import type { DownloadOutputSize, ExtendVideoConfig, GenerateImageConfig, GenerateVideoConfig } from '../types';

const imageModelMap: Record<string, string> = {
  nanobanana_pro: 'gemini-3-pro-image-preview',
  nanobanana: 'gemini-2.5-flash-image',
  imagen4: 'imagen-4.0-generate-001',
  imagen4_fast: 'imagen-4.0-fast-generate-001',
  imagen4_ultra: 'imagen-4.0-ultra-generate-001',
};

const videoModelMap: Record<string, string> = {
  veo31_fast: 'veo-3.1-fast-generate-001',
  veo31: 'veo-3.1-generate-001',
  veo30_fast: 'veo-3.0-fast-generate-001',
  veo20: 'veo-2.0-generate-001',
};

export type RunImageNodeInput = {
  prompt?: string;
  referenceImages: string[];
  config: GenerateImageConfig;
  signal?: AbortSignal;
  onProgress?: (message: string) => void;
};

export type RunVideoNodeInput = {
  prompt?: string;
  startFrame?: string;
  endFrame?: string;
  config: GenerateVideoConfig;
  signal?: AbortSignal;
  onProgress?: (message: string) => void;
};

export type RunExtendVideoNodeInput = {
  prompt?: string;
  sourceVideo?: string;
  config: ExtendVideoConfig;
  signal?: AbortSignal;
  onProgress?: (message: string) => void;
};

export type RunUpscaleNodeInput = {
  source: string;
  mediaType: 'image' | 'video';
  outputSize: Exclude<DownloadOutputSize, 'original'>;
  fileName: string;
  signal?: AbortSignal;
  onProgress?: (message: string) => void;
};

export async function runImageNode(input: RunImageNodeInput) {
  const model = imageModelMap[input.config.imageModel] || input.config.imageModel;
  const prompt = input.prompt || '';
  const quantity = Math.max(1, Math.min(input.config.quantity || 1, 4));
  const referenceImages = input.referenceImages
    .map((imageUrl) => dataUrlToFileData(imageUrl))
    .filter((image): image is FileData => Boolean(image));

  const images: string[] = [];
  for (let index = 0; index < quantity; index++) {
    throwIfAborted(input.signal);
    input.onProgress?.(`Generating image ${index + 1}/${quantity}`);
    images.push(await generateImage(prompt, input.config.ratio, model, referenceImages));
  }
  throwIfAborted(input.signal);
  return images;
}

export async function runVideoNode(input: RunVideoNodeInput) {
  const model = videoModelMap[input.config.videoModel] || input.config.videoModel;
  const startFrame = input.startFrame ? dataUrlToFileData(input.startFrame) : undefined;
  const endFrame = input.endFrame ? dataUrlToFileData(input.endFrame) : undefined;

  return generateVideoWithMetadata(
    input.prompt || '',
    startFrame,
    input.onProgress,
    {
      aspectRatio: input.config.ratio,
      durationSeconds: input.config.duration,
      resolution: input.config.resolution,
      includeAudio: input.config.includeAudio,
    },
    model,
    endFrame,
    input.signal
  );
}

export async function runExtendVideoNode(input: RunExtendVideoNodeInput) {
  const model = videoModelMap[input.config.videoModel] || input.config.videoModel;
  const sourceVideo = input.sourceVideo ? await videoSourceToFileData(input.sourceVideo) : undefined;
  if (!sourceVideo) {
    throw new Error('Extend Video node requires a connected source video with a GCS URI, inline MP4 bytes, or an active video preview from this session.');
  }
  return extendVideo(
    input.prompt || '',
    sourceVideo,
    input.onProgress,
    {
      aspectRatio: input.config.ratio,
      durationSeconds: 7,
      resolution: '720p',
      includeAudio: input.config.includeAudio,
    },
    model,
    input.signal
  );
}

export async function runUpscaleNode(input: RunUpscaleNodeInput) {
  throwIfAborted(input.signal);
  if (!window.workflowApi?.upscaleMedia) {
    throw new Error('Upscale is only available in the Electron app.');
  }
  input.onProgress?.('Preparing media for FFmpeg...');
  const { dataBase64, mimeType } = await sourceToBase64(input.source);
  throwIfAborted(input.signal);
  input.onProgress?.(`Upscaling to ${input.outputSize.toUpperCase()} with FFmpeg...`);
  const result = await window.workflowApi.upscaleMedia({
    fileName: input.fileName,
    dataBase64,
    mimeType,
    mediaType: input.mediaType,
    outputSize: input.outputSize,
  });
  throwIfAborted(input.signal);
  input.onProgress?.('Upscale completed');
  return result;
}

function dataUrlToFileData(dataUrl: string): FileData | undefined {
  const match = dataUrl.match(/^data:(.+);base64,(.*)$/);
  if (!match) return undefined;
  return {
    mimeType: match[1],
    data: match[2],
    uri: dataUrl,
  };
}

async function sourceToBase64(source: string): Promise<{ dataBase64: string; mimeType: string }> {
  if (source.startsWith('data:')) {
    const match = source.match(/^data:(.+);base64,(.*)$/);
    if (!match) throw new Error('Invalid media data URL.');
    return { mimeType: match[1], dataBase64: match[2] };
  }

  const blob = await sourceToBlob(source);
  return { mimeType: blob.type || 'application/octet-stream', dataBase64: await blobToBase64(blob) };
}

async function sourceToBlob(source: string) {
  if (source.startsWith('gs://') || isProtectedVertexMediaUrl(source)) {
    const mediaProxyBase = window.location.protocol === 'file:' ? 'http://127.0.0.1:5000' : '';
    const response = await fetch(`${mediaProxyBase}/media-proxy`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-App-Proxy': '9zzFmC4kpzw5hlwbyC2KduPyQku8lB5u',
      },
      body: JSON.stringify({ originalUrl: source }),
    });
    if (!response.ok) throw new Error(`Could not fetch media for upscale: ${response.statusText}`);
    return response.blob();
  }
  const response = await fetch(source);
  if (!response.ok) throw new Error(`Could not fetch media for upscale: ${response.statusText}`);
  return response.blob();
}

function isProtectedVertexMediaUrl(url: string) {
  try {
    const parsed = new URL(url);
    return parsed.hostname === 'aiplatform.googleapis.com' || parsed.hostname.endsWith('-aiplatform.googleapis.com') || parsed.hostname.includes('aiplatform.clients6.google.com');
  } catch {
    return false;
  }
}

async function videoSourceToFileData(source: string): Promise<FileData | undefined> {
  if (source.startsWith('gs://')) {
    return { mimeType: 'video/mp4', data: '', uri: source };
  }
  if (source.startsWith('blob:')) {
    throw new Error('Extend Video cannot use a blob preview as input because it would send a large MP4 payload. Configure Video output GCS URI, then re-run the upstream Generate Video node so Extend Video can use its GCS URI.');
  }
  if (source.startsWith('http')) {
    return { mimeType: 'video/mp4', data: '', uri: source };
  }
  if (source.startsWith('data:video/')) {
    throw new Error('Extend Video cannot use inline MP4/base64 input because the request is too large. Configure Video output GCS URI, then re-run the upstream Generate Video node.');
  }
  return dataUrlToFileData(source);
}

function throwIfAborted(signal?: AbortSignal) {
  if (!signal?.aborted) return;
  throw new DOMException('Stopped by user', 'AbortError');
}

async function blobUrlToFileData(source: string): Promise<FileData | undefined> {
  const response = await fetch(source);
  if (!response.ok) return undefined;
  const blob = await response.blob();
  const data = await blobToBase64(blob);
  return {
    mimeType: blob.type || 'video/mp4',
    data,
    uri: source,
  };
}

async function remoteVideoUrlToFileData(source: string): Promise<FileData | undefined> {
  const mediaProxyBase = window.location.protocol === 'file:' ? 'http://127.0.0.1:5000' : '';
  const response = await fetch(`${mediaProxyBase}/media-proxy`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'X-App-Proxy': '9zzFmC4kpzw5hlwbyC2KduPyQku8lB5u',
    },
    body: JSON.stringify({ originalUrl: source }),
  });
  if (!response.ok) return undefined;
  const blob = await response.blob();
  const data = await blobToBase64(blob);
  return {
    mimeType: blob.type || 'video/mp4',
    data,
    uri: source,
  };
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
