export type RuntimeSettings = {
  apiKey: string;
  projectId: string;
  location: string;
  serviceAccountPath: string;
  videoOutputGcsUri: string;
  downloadDirectory: string;
  ffmpegPath: string;
  hasApiKey?: boolean;
  apiKeyLast4?: string;
  authStatus?: 'unknown' | 'ready' | 'missing' | 'error';
  authMessage?: string;
};

const API_KEY_STORAGE = 'omnigen.apiKey';
const SETTINGS_STORAGE = 'omnigen.runtimeSettings';
export const SETTINGS_CHANGED_EVENT = 'omnigen:settings-changed';
const DEFAULT_SETTINGS: RuntimeSettings = {
  apiKey: '',
  projectId: '',
  location: 'us-central1',
  serviceAccountPath: '',
  videoOutputGcsUri: '',
  downloadDirectory: '',
  ffmpegPath: '',
  authStatus: 'unknown',
};

export function getStoredApiKey() {
  return localStorage.getItem(API_KEY_STORAGE) || '';
}

export function getClientApiKey() {
  return getStoredApiKey() || 'api-key-this-is-not-used-can-be-ignored!';
}

export function getVideoOutputGcsUri() {
  return loadCachedSettings().videoOutputGcsUri.trim();
}

export function getDownloadDirectory() {
  return loadCachedSettings().downloadDirectory.trim();
}

export function saveStoredApiKey(apiKey: string) {
  const trimmed = apiKey.trim();
  if (trimmed) {
    localStorage.setItem(API_KEY_STORAGE, trimmed);
  } else {
    localStorage.removeItem(API_KEY_STORAGE);
  }
}

export function loadCachedSettings(): RuntimeSettings {
  const raw = localStorage.getItem(SETTINGS_STORAGE);
  if (!raw) return { ...DEFAULT_SETTINGS, apiKey: getStoredApiKey() };
  try {
    return { ...DEFAULT_SETTINGS, ...JSON.parse(raw), apiKey: getStoredApiKey() };
  } catch {
    return { ...DEFAULT_SETTINGS, apiKey: getStoredApiKey() };
  }
}

export function cacheSettings(settings: RuntimeSettings) {
  localStorage.setItem(SETTINGS_STORAGE, JSON.stringify({ ...settings, apiKey: undefined }));
  saveStoredApiKey(settings.apiKey);
  window.dispatchEvent(new CustomEvent(SETTINGS_CHANGED_EVENT, { detail: loadCachedSettings() }));
}

export async function setDownloadDirectory(downloadDirectory: string): Promise<RuntimeSettings> {
  const nextSettings = { ...loadCachedSettings(), downloadDirectory };
  cacheSettings(nextSettings);
  if (window.workflowApi?.setDownloadDirectory) {
    await window.workflowApi.setDownloadDirectory(downloadDirectory);
  }
  return nextSettings;
}

export async function setFfmpegPath(ffmpegPath: string): Promise<RuntimeSettings> {
  const nextSettings = { ...loadCachedSettings(), ffmpegPath };
  cacheSettings(nextSettings);
  if (window.workflowApi?.setFfmpegPath) {
    await window.workflowApi.setFfmpegPath(ffmpegPath);
  }
  return nextSettings;
}

export async function hydrateDownloadDirectoryFromElectron(): Promise<RuntimeSettings> {
  if (!window.workflowApi?.getDownloadDirectory && !window.workflowApi?.getFfmpegPath) return loadCachedSettings();
  const cachedSettings = loadCachedSettings();
  const [downloadResult, ffmpegResult] = await Promise.all([
    window.workflowApi?.getDownloadDirectory ? window.workflowApi.getDownloadDirectory() : Promise.resolve({ downloadDirectory: '' }),
    window.workflowApi?.getFfmpegPath ? window.workflowApi.getFfmpegPath() : Promise.resolve({ ffmpegPath: '' }),
  ]);
  const nextSettings = {
    ...cachedSettings,
    downloadDirectory: cachedSettings.downloadDirectory || downloadResult.downloadDirectory,
    ffmpegPath: cachedSettings.ffmpegPath || ffmpegResult.ffmpegPath,
  };
  if (nextSettings.downloadDirectory !== cachedSettings.downloadDirectory || nextSettings.ffmpegPath !== cachedSettings.ffmpegPath) {
    cacheSettings(nextSettings);
    return nextSettings;
  }
  return cachedSettings;
}

function proxyBase() {
  return window.location.protocol === 'file:' ? 'http://127.0.0.1:5000' : '';
}

export async function fetchRuntimeSettings(): Promise<RuntimeSettings> {
  const response = await fetch(`${proxyBase()}/settings`, {
    headers: { 'X-App-Proxy': '9zzFmC4kpzw5hlwbyC2KduPyQku8lB5u' },
  });
  if (!response.ok) throw new Error(`Could not load settings: ${response.statusText}`);
  const serverSettings = await response.json();
  const cachedSettings = loadCachedSettings();
  const settings = {
    ...DEFAULT_SETTINGS,
    ...cachedSettings,
    ...serverSettings,
    apiKey: getStoredApiKey(),
  };
  cacheSettings(settings);
  return settings;
}

export async function saveRuntimeSettings(settings: RuntimeSettings): Promise<RuntimeSettings> {
  saveStoredApiKey(settings.apiKey);
  const response = await fetch(`${proxyBase()}/settings`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'X-App-Proxy': '9zzFmC4kpzw5hlwbyC2KduPyQku8lB5u',
    },
    body: JSON.stringify({
      apiKey: settings.apiKey,
      projectId: settings.projectId,
      location: settings.location,
      serviceAccountPath: settings.serviceAccountPath,
      videoOutputGcsUri: settings.videoOutputGcsUri,
    }),
  });
  if (!response.ok) {
    const detail = await response.text();
    throw new Error(detail || `Could not save settings: ${response.statusText}`);
  }
  const serverSettings = await response.json();
  const nextSettings = { ...DEFAULT_SETTINGS, ...loadCachedSettings(), ...serverSettings, downloadDirectory: settings.downloadDirectory, ffmpegPath: settings.ffmpegPath, apiKey: settings.apiKey };
  cacheSettings(nextSettings);
  if (window.workflowApi?.setDownloadDirectory) {
    await window.workflowApi.setDownloadDirectory(nextSettings.downloadDirectory);
  }
  if (window.workflowApi?.setFfmpegPath) {
    await window.workflowApi.setFfmpegPath(nextSettings.ffmpegPath);
  }
  return nextSettings;
}

export async function checkAuthStatus(): Promise<RuntimeSettings> {
  const response = await fetch(`${proxyBase()}/auth/status`, {
    headers: { 'X-App-Proxy': '9zzFmC4kpzw5hlwbyC2KduPyQku8lB5u' },
  });
  const payload = await response.json();
  return {
    ...loadCachedSettings(),
    authStatus: response.ok ? 'ready' : 'error',
    authMessage: payload.message || payload.error || (response.ok ? 'OAuth credentials are ready.' : 'Authentication failed.'),
  };
}
