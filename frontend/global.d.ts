export {};

declare global {
  interface Window {
    workflowApi?: {
      saveFile: (payload: { fileName?: string; content: string }) => Promise<{ canceled: boolean; filePath?: string }>;
      openFile: () => Promise<{ canceled: boolean; filePath?: string; content?: string }>;
      selectImage: () => Promise<{ canceled: boolean; imagePath?: string; imageUrl?: string; name?: string }>;
      saveImage: (payload: { imageUrl: string; fileName?: string }) => Promise<{ canceled: boolean; filePath?: string }>;
      saveMediaBundle: (payload: {
        targetDirectory: string;
        folderName?: string;
        outputSize?: 'original' | '2k' | '4k';
        files: Array<{ fileName: string; dataBase64: string; mimeType?: string; mediaType: 'image' | 'video' }>;
      }) => Promise<{ canceled: boolean; folderPath?: string; count?: number }>;
      upscaleMedia: (payload: {
        fileName: string;
        dataBase64: string;
        mimeType?: string;
        mediaType: 'image' | 'video';
        outputSize: '2k' | '4k';
      }) => Promise<{ fileName: string; dataBase64: string; mimeType: string }>;
      selectDownloadDirectory: () => Promise<{ canceled: boolean; folderPath?: string }>;
      getDownloadDirectory: () => Promise<{ downloadDirectory: string }>;
      setDownloadDirectory: (downloadDirectory: string) => Promise<{ downloadDirectory: string }>;
      getFfmpegPath: () => Promise<{ ffmpegPath: string }>;
      setFfmpegPath: (ffmpegPath: string) => Promise<{ ffmpegPath: string }>;
      checkFfmpeg: () => Promise<{ ok: boolean; message: string; ffmpegPath?: string; ffprobePath?: string }>;
      selectCredentialFile: () => Promise<{ canceled: boolean; filePath?: string }>;
      loginGoogleCloud: () => Promise<{ ok: boolean; message?: string }>;
      getUpdateStatus: () => Promise<AppUpdateStatus>;
      checkForUpdates: () => Promise<AppUpdateStatus>;
      downloadUpdate: () => Promise<AppUpdateStatus>;
      installUpdate: () => Promise<AppUpdateStatus>;
      onUpdateStatus: (callback: (status: AppUpdateStatus) => void) => () => void;
    };
  }

  type AppUpdateStatus = {
    state: 'idle' | 'checking' | 'available' | 'not-available' | 'downloading' | 'ready' | 'error';
    currentVersion: string;
    latestVersion?: string;
    releaseName?: string;
    releaseDate?: string;
    progress?: number;
    bytesPerSecond?: number;
    transferred?: number;
    total?: number;
    message: string;
  };
}
