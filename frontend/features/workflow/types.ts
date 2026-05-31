import type { Edge, Node, Viewport } from '@xyflow/react';

export type WorkflowNodeType =
  | 'upload_image'
  | 'upload_video'
  | 'prompt'
  | 'prompt_template'
  | 'generate_image'
  | 'generate_video'
  | 'extend_video'
  | 'upscale_image'
  | 'upscale_video'
  | 'download';
export type WorkflowPortType = 'string' | 'image' | 'video' | 'media';
export type WorkflowStatus = 'idle' | 'running' | 'success' | 'error';
export type MediaRatio = '9:16' | '16:9' | '1:1';
export type ImageQuality = 'native' | '2K' | '4K';
export type VideoMode = 'FRAME' | 'TEXT';
export type VideoDuration = 4 | 5 | 6 | 7 | 8;
export type ExtendVideoDuration = 7;
export type VideoResolution = '720p' | '1080p';
export type DownloadOutputSize = 'original' | '2k' | '4k';

export type UploadImageData = {
  customName: string;
  imageUrl?: string;
  imagePath?: string;
  mediaId?: string;
};

export type UploadVideoData = {
  customName: string;
  videoUrl?: string;
  videoUri?: string;
  videoPath?: string;
  mediaId?: string;
};

export type PromptData = {
  customName: string;
  text: string;
};

export type PromptTemplateData = {
  customName: string;
  template: string;
};

export type GenerateImageConfig = {
  ratio: MediaRatio;
  quantity: number;
  quality: ImageQuality;
  imageModel: string;
};

export type GenerateImageData = {
  customName: string;
  status: WorkflowStatus;
  error?: string;
  config: GenerateImageConfig;
  generatedImages: string[];
};

export type GenerateVideoConfig = {
  ratio: MediaRatio;
  quantity: 1;
  quality: 'native';
  videoModel: string;
  videoMode: VideoMode;
  duration: VideoDuration;
  resolution: VideoResolution;
  includeAudio: boolean;
};

export type GenerateVideoData = {
  customName: string;
  status: WorkflowStatus;
  error?: string;
  config: GenerateVideoConfig;
  videoUrl?: string;
  videoUri?: string;
  videoBytes?: string;
  mimeType?: string;
};

export type ExtendVideoConfig = {
  ratio: Exclude<MediaRatio, '1:1'>;
  quantity: 1;
  quality: 'native';
  videoModel: string;
  duration: ExtendVideoDuration;
  resolution: VideoResolution;
  includeAudio: boolean;
};

export type ExtendVideoData = {
  customName: string;
  status: WorkflowStatus;
  error?: string;
  config: ExtendVideoConfig;
  videoUrl?: string;
  videoUri?: string;
  videoBytes?: string;
  mimeType?: string;
};

export type DownloadData = {
  customName: string;
  status: WorkflowStatus;
  error?: string;
  lastDownloadedCount?: number;
  lastDownloadedFolder?: string;
  outputSize?: DownloadOutputSize;
  downloadPhase?: string;
};

export type UpscaleConfig = {
  outputSize: Exclude<DownloadOutputSize, 'original'>;
};

export type UpscaleImageData = {
  customName: string;
  status: WorkflowStatus;
  error?: string;
  progress?: string;
  config: UpscaleConfig;
  imageUrl?: string;
  mimeType?: string;
};

export type UpscaleVideoData = {
  customName: string;
  status: WorkflowStatus;
  error?: string;
  progress?: string;
  config: UpscaleConfig;
  videoUrl?: string;
  videoBytes?: string;
  mimeType?: string;
};

export type WorkflowNodeData =
  | UploadImageData
  | UploadVideoData
  | PromptData
  | PromptTemplateData
  | GenerateImageData
  | GenerateVideoData
  | ExtendVideoData
  | UpscaleImageData
  | UpscaleVideoData
  | DownloadData;

export type WorkflowNode = Node<WorkflowNodeData, WorkflowNodeType>;
export type WorkflowEdge = Edge<{ dataType: WorkflowPortType; sourcePort: string; targetPort: string }>;

export type WorkflowJsonNode = {
  id: string;
  type: WorkflowNodeType;
  position: { x: number; y: number };
  data: Record<string, unknown>;
  config: Record<string, unknown>;
};

export type WorkflowJsonConnection = {
  id: string;
  fromNode: string;
  fromPort: string;
  toNode: string;
  toPort: string;
};

export type WorkflowJson = {
  id: string;
  name: string;
  version: 1;
  nodes: WorkflowJsonNode[];
  connections: WorkflowJsonConnection[];
  viewport: Viewport;
};

export type SavedWorkflowVersion = {
  id: string;
  name: string;
  createdAt: number;
  updatedAt: number;
  workflow: WorkflowJson;
};

export type WorkflowRunCallbacks = {
  updateNodeData: (nodeId: string, data: Partial<WorkflowNodeData>) => void;
  onEvent?: (event: Omit<WorkflowRunEvent, 'id' | 'time'>) => void;
  signal?: AbortSignal;
};

export type WorkflowRunEventLevel = 'info' | 'running' | 'success' | 'error';

export type WorkflowRunEvent = {
  id: string;
  time: number;
  level: WorkflowRunEventLevel;
  message: string;
  nodeId?: string;
  nodeName?: string;
};
