export enum ToolType {
  TEXT = 'TEXT',
  IMAGE_GEN = 'IMAGE_GEN',
  VIDEO_GEN = 'VIDEO_GEN',
  LIBRARY = 'LIBRARY',
  WORKFLOW = 'WORKFLOW',
  SETTINGS = 'SETTINGS'
}

export interface Message {
  role: 'user' | 'model';
  text: string;
}

export interface FileData {
  mimeType: string;
  data: string; // base64 encoded string without data URI prefix
  uri?: string; // full data URI for display
}

export interface AppTab {
  id: string;
  type: ToolType;
  title: string;
}
