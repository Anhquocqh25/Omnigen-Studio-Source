import React, { useEffect, useMemo, useState } from 'react';
import { CheckCircle2, DownloadCloud, ExternalLink, FolderDown, KeyRound, Loader2, Power, RefreshCw, ShieldCheck, TriangleAlert, Upload } from 'lucide-react';
import {
  checkAuthStatus,
  cacheSettings,
  fetchRuntimeSettings,
  hydrateDownloadDirectoryFromElectron,
  loadCachedSettings,
  saveRuntimeSettings,
  setDownloadDirectory,
  setFfmpegPath,
  SETTINGS_CHANGED_EVENT,
  type RuntimeSettings,
} from '../services/appSettings.ts';

type StatusState = 'idle' | 'loading' | 'success' | 'error';

export const SettingsPage: React.FC = () => {
  const [settings, setSettings] = useState<RuntimeSettings>(() => loadCachedSettings());
  const [status, setStatus] = useState<StatusState>('idle');
  const [message, setMessage] = useState('');
  const [checkingAuth, setCheckingAuth] = useState(false);
  const [loggingIn, setLoggingIn] = useState(false);
  const [checkingFfmpeg, setCheckingFfmpeg] = useState(false);
  const [ffmpegMessage, setFfmpegMessage] = useState('');
  const [updateStatus, setUpdateStatus] = useState<AppUpdateStatus>({
    state: 'idle',
    currentVersion: '0.1.0',
    message: 'Updater is idle.',
  });
  const [updateBusy, setUpdateBusy] = useState(false);

  useEffect(() => {
    let mounted = true;
    fetchRuntimeSettings()
      .then((nextSettings) => {
        if (mounted) setSettings(nextSettings);
        return hydrateDownloadDirectoryFromElectron();
      })
      .then((nextSettings) => {
        if (mounted) setSettings(nextSettings);
      })
      .catch((error) => {
        if (mounted) setMessage(error.message || String(error));
      });
    return () => {
      mounted = false;
    };
  }, []);

  useEffect(() => {
    const handleSettingsChanged = () => setSettings(loadCachedSettings());
    window.addEventListener(SETTINGS_CHANGED_EVENT, handleSettingsChanged);
    return () => window.removeEventListener(SETTINGS_CHANGED_EVENT, handleSettingsChanged);
  }, []);

  useEffect(() => {
    let dispose: (() => void) | undefined;
    if (window.workflowApi?.getUpdateStatus) {
      void window.workflowApi.getUpdateStatus().then(setUpdateStatus).catch(() => undefined);
    }
    if (window.workflowApi?.onUpdateStatus) {
      dispose = window.workflowApi.onUpdateStatus(setUpdateStatus);
    }
    return () => dispose?.();
  }, []);

  const authTone = useMemo(() => {
    if (settings.authStatus === 'ready') return 'border-emerald-500/30 bg-emerald-500/10 text-emerald-200';
    if (settings.authStatus === 'error') return 'border-red-500/30 bg-red-500/10 text-red-200';
    return 'border-slate-700 bg-slate-900/70 text-slate-300';
  }, [settings.authStatus]);

  const updateField = (field: keyof RuntimeSettings, value: string) => {
    setSettings((current) => {
      const nextSettings = { ...current, [field]: value };
      cacheSettings(nextSettings);
      return nextSettings;
    });
    if (field === 'downloadDirectory' && window.workflowApi?.setDownloadDirectory) {
      void window.workflowApi.setDownloadDirectory(value).catch(() => undefined);
    }
    if (field === 'ffmpegPath' && window.workflowApi?.setFfmpegPath) {
      void window.workflowApi.setFfmpegPath(value).catch(() => undefined);
    }
  };

  const save = async () => {
    setStatus('loading');
    setMessage('');
    try {
      const saved = await saveRuntimeSettings(settings);
      setSettings(saved);
      setStatus('success');
      setMessage('Đã lưu cấu hình. Các request mới sẽ dùng thông tin này.');
    } catch (error) {
      setStatus('error');
      setMessage(error instanceof Error ? error.message : String(error));
    }
  };

  const selectServiceAccount = async () => {
    if (!window.workflowApi?.selectCredentialFile) {
      setMessage('Credential file picker is only available in the Electron app.');
      return;
    }
    const result = await window.workflowApi.selectCredentialFile();
    if (!result.canceled && result.filePath) {
      setSettings((current) => ({ ...current, serviceAccountPath: result.filePath || '' }));
    }
  };

  const selectDownloadFolder = async () => {
    if (!window.workflowApi?.selectDownloadDirectory) {
      setMessage('Download folder picker is only available in the Electron app.');
      return;
    }
    try {
      const result = await window.workflowApi.selectDownloadDirectory();
      if (!result.canceled && result.folderPath) {
        const nextSettings = await setDownloadDirectory(result.folderPath);
        setSettings(nextSettings);
        setMessage('Download folder updated.');
      }
    } catch (error) {
      setMessage(error instanceof Error ? error.message : String(error));
    }
  };

  const saveFfmpegPath = async (value: string) => {
    const nextSettings = await setFfmpegPath(value);
    setSettings(nextSettings);
  };

  const checkFfmpeg = async () => {
    if (!window.workflowApi?.checkFfmpeg) {
      setFfmpegMessage('FFmpeg check is only available in the Electron app.');
      return;
    }
    setCheckingFfmpeg(true);
    setFfmpegMessage('');
    try {
      const result = await window.workflowApi.checkFfmpeg();
      setFfmpegMessage(result.message);
    } catch (error) {
      setFfmpegMessage(error instanceof Error ? error.message : String(error));
    } finally {
      setCheckingFfmpeg(false);
    }
  };

  const login = async () => {
    if (!window.workflowApi?.loginGoogleCloud) {
      setMessage('Google Cloud login is only available in the Electron app.');
      return;
    }
    setLoggingIn(true);
    setMessage('');
    try {
      const result = await window.workflowApi.loginGoogleCloud();
      if (!result.ok) throw new Error(result.message || 'Could not start Google Cloud login.');
      setMessage(result.message || 'Google Cloud login was opened in the default browser.');
    } catch (error) {
      setMessage(error instanceof Error ? error.message : String(error));
    } finally {
      setLoggingIn(false);
    }
  };

  const checkAuth = async () => {
    setCheckingAuth(true);
    setMessage('');
    try {
      const auth = await checkAuthStatus();
      setSettings((current) => ({ ...current, authStatus: auth.authStatus, authMessage: auth.authMessage }));
      setMessage(auth.authMessage || '');
    } catch (error) {
      setMessage(error instanceof Error ? error.message : String(error));
    } finally {
      setCheckingAuth(false);
    }
  };

  const checkUpdates = async () => {
    if (!window.workflowApi?.checkForUpdates) {
      setUpdateStatus((current) => ({ ...current, state: 'error', message: 'Update check is only available in the Electron app.' }));
      return;
    }
    setUpdateBusy(true);
    try {
      const status = await window.workflowApi.checkForUpdates();
      setUpdateStatus(status);
    } catch (error) {
      setUpdateStatus((current) => ({ ...current, state: 'error', message: error instanceof Error ? error.message : String(error) }));
    } finally {
      setUpdateBusy(false);
    }
  };

  const downloadUpdate = async () => {
    if (!window.workflowApi?.downloadUpdate) return;
    setUpdateBusy(true);
    try {
      const status = await window.workflowApi.downloadUpdate();
      setUpdateStatus(status);
    } catch (error) {
      setUpdateStatus((current) => ({ ...current, state: 'error', message: error instanceof Error ? error.message : String(error) }));
    } finally {
      setUpdateBusy(false);
    }
  };

  const installUpdate = async () => {
    if (!window.workflowApi?.installUpdate) return;
    await window.workflowApi.installUpdate();
  };

  return (
    <section className="flex h-full min-h-0 flex-col overflow-hidden rounded-xl border border-slate-800 bg-slate-950">
      <div className="shrink-0 border-b border-slate-800 px-6 py-5">
        <div className="flex items-center justify-between gap-4">
          <div>
            <h1 className="text-lg font-bold text-slate-100">Configuration</h1>
            <p className="mt-1 text-sm text-slate-500">Quản lý API key, project billing và OAuth credentials cho Vertex AI.</p>
          </div>
          <button
            onClick={save}
            disabled={status === 'loading'}
            className="inline-flex items-center gap-2 rounded-lg bg-purple-600 px-4 py-2 text-sm font-semibold text-white hover:bg-purple-500 disabled:cursor-not-allowed disabled:opacity-60"
          >
            {status === 'loading' ? <Loader2 className="animate-spin" size={16} /> : <CheckCircle2 size={16} />}
            Save Config
          </button>
        </div>
      </div>

      <div className="grid min-h-0 flex-1 grid-cols-[minmax(0,1fr)_22rem] overflow-hidden">
        <div className="min-h-0 overflow-y-auto px-6 py-5">
          <div className="grid gap-4 lg:grid-cols-2">
            <label className="block rounded-lg border border-slate-800 bg-slate-900/60 p-4">
              <span className="flex items-center gap-2 text-sm font-semibold text-slate-200">
                <KeyRound size={16} className="text-cyan-300" />
                API key mới
              </span>
              <input
                value={settings.apiKey}
                onChange={(event) => updateField('apiKey', event.target.value)}
                placeholder="AIza..."
                type="password"
                className="mt-3 w-full rounded-md border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-slate-100 outline-none focus:border-purple-400"
              />
              <p className="mt-2 text-xs leading-5 text-slate-500">Dùng để đổi key cho các endpoint hỗ trợ API key. Video Veo trên Vertex vẫn cần OAuth hoặc service account.</p>
              {settings.hasApiKey && !settings.apiKey && (
                <p className="mt-1 text-xs text-cyan-300">Đang có key đã lưu trên máy, kết thúc bằng {settings.apiKeyLast4}.</p>
              )}
            </label>

            <label className="block rounded-lg border border-slate-800 bg-slate-900/60 p-4">
              <span className="text-sm font-semibold text-slate-200">Google Cloud Project ID</span>
              <input
                value={settings.projectId}
                onChange={(event) => updateField('projectId', event.target.value)}
                placeholder="my-project-id"
                className="mt-3 w-full rounded-md border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-slate-100 outline-none focus:border-purple-400"
              />
              <p className="mt-2 text-xs leading-5 text-slate-500">Đổi project này khi project hiện tại hết credit/quota.</p>
            </label>

            <label className="block rounded-lg border border-slate-800 bg-slate-900/60 p-4">
              <span className="text-sm font-semibold text-slate-200">Vertex AI Location</span>
              <select
                value={settings.location}
                onChange={(event) => updateField('location', event.target.value)}
                className="mt-3 w-full rounded-md border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-slate-100 outline-none focus:border-purple-400"
              >
                <option value="us-central1">us-central1</option>
                <option value="us-east5">us-east5</option>
                <option value="europe-west4">europe-west4</option>
                <option value="asia-northeast1">asia-northeast1</option>
                <option value="global">global</option>
              </select>
              <p className="mt-2 text-xs leading-5 text-slate-500">Một số Gemini/Nano Banana dùng global; Veo thường dùng region cụ thể.</p>
            </label>

            <label className="block rounded-lg border border-slate-800 bg-slate-900/60 p-4">
              <span className="text-sm font-semibold text-slate-200">Video output GCS URI</span>
              <input
                value={settings.videoOutputGcsUri}
                onChange={(event) => updateField('videoOutputGcsUri', event.target.value)}
                placeholder="gs://your-bucket/omnigen-videos/"
                className="mt-3 w-full rounded-md border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-slate-100 outline-none focus:border-purple-400"
              />
              <p className="mt-2 text-xs leading-5 text-slate-500">Nen cau hinh de Generate Video luu ra GCS, giup Extend Video dung URI thay vi gui MP4 base64 qua lon.</p>
            </label>

            <div className="rounded-lg border border-slate-800 bg-slate-900/60 p-4">
              <span className="flex items-center gap-2 text-sm font-semibold text-slate-200">
                <FolderDown size={16} className="text-emerald-300" />
                Download folder
              </span>
              <div className="mt-3 flex gap-2">
                <input
                  value={settings.downloadDirectory}
                  onChange={(event) => updateField('downloadDirectory', event.target.value)}
                  placeholder="C:\\Users\\...\\Downloads\\OmniGen"
                  className="min-w-0 flex-1 rounded-md border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-slate-100 outline-none focus:border-purple-400"
                />
                <button
                  onClick={selectDownloadFolder}
                  className="inline-flex items-center justify-center rounded-md border border-slate-700 px-3 text-slate-300 hover:border-slate-500 hover:text-white"
                  title="Choose download folder"
                >
                  <FolderDown size={16} />
                </button>
              </div>
              <p className="mt-2 text-xs leading-5 text-slate-500">Download nodes use this same folder. After it is set, downloads save immediately without asking again.</p>
            </div>

            <div className="rounded-lg border border-slate-800 bg-slate-900/60 p-4">
              <span className="text-sm font-semibold text-slate-200">FFmpeg path</span>
              <div className="mt-3 flex gap-2">
                <input
                  value={settings.ffmpegPath}
                  onChange={(event) => updateField('ffmpegPath', event.target.value)}
                  onBlur={(event) => void saveFfmpegPath(event.target.value).catch((error) => setMessage(error.message))}
                  placeholder="ffmpeg.exe or folder path, empty means PATH"
                  className="min-w-0 flex-1 rounded-md border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-slate-100 outline-none focus:border-purple-400"
                />
                <button
                  onClick={checkFfmpeg}
                  disabled={checkingFfmpeg}
                  className="inline-flex items-center justify-center rounded-md border border-slate-700 px-3 text-slate-300 hover:border-slate-500 hover:text-white disabled:opacity-60"
                  title="Check FFmpeg"
                >
                  {checkingFfmpeg ? <Loader2 className="animate-spin" size={16} /> : <CheckCircle2 size={16} />}
                </button>
              </div>
              <p className="mt-2 text-xs leading-5 text-slate-500">Used by Download 2K/4K and Upscale nodes. Original downloads do not need FFmpeg.</p>
              {ffmpegMessage && <p className="mt-2 text-xs text-cyan-300">{ffmpegMessage}</p>}
            </div>

            <div className="rounded-lg border border-slate-800 bg-slate-900/60 p-4">
              <span className="flex items-center gap-2 text-sm font-semibold text-slate-200">
                <ShieldCheck size={16} className="text-emerald-300" />
                Service account JSON
              </span>
              <div className="mt-3 flex gap-2">
                <input
                  value={settings.serviceAccountPath}
                  onChange={(event) => updateField('serviceAccountPath', event.target.value)}
                  placeholder="C:\\path\\service-account.json"
                  className="min-w-0 flex-1 rounded-md border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-slate-100 outline-none focus:border-purple-400"
                />
                <button
                  onClick={selectServiceAccount}
                  className="inline-flex items-center justify-center rounded-md border border-slate-700 px-3 text-slate-300 hover:border-slate-500 hover:text-white"
                  title="Select service account JSON"
                >
                  <Upload size={16} />
                </button>
              </div>
              <p className="mt-2 text-xs leading-5 text-slate-500">Cách ổn định nhất cho app local nếu không muốn đăng nhập Google bằng trình duyệt.</p>
            </div>
          </div>

          <div className="mt-5 rounded-lg border border-slate-800 bg-slate-900/60 p-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="text-sm font-semibold text-slate-200">Google Cloud OAuth Login</h2>
                <p className="mt-1 text-xs text-slate-500">Nút đăng nhập sẽ mở trình duyệt mặc định qua Google Cloud CLI để tạo Application Default Credentials.</p>
              </div>
              <div className="flex gap-2">
                <button
                  onClick={login}
                  disabled={loggingIn}
                  className="inline-flex items-center gap-2 rounded-md border border-slate-700 px-3 py-2 text-sm font-semibold text-slate-200 hover:bg-slate-800 disabled:opacity-60"
                >
                  {loggingIn ? <Loader2 className="animate-spin" size={15} /> : <ExternalLink size={15} />}
                  Login Google
                </button>
                <button
                  onClick={checkAuth}
                  disabled={checkingAuth}
                  className="inline-flex items-center gap-2 rounded-md bg-slate-800 px-3 py-2 text-sm font-semibold text-slate-200 hover:bg-slate-700 disabled:opacity-60"
                >
                  {checkingAuth ? <Loader2 className="animate-spin" size={15} /> : <ShieldCheck size={15} />}
                  Check Auth
                </button>
              </div>
            </div>
          </div>

          <div className="mt-5 rounded-lg border border-slate-800 bg-slate-900/60 p-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="text-sm font-semibold text-slate-200">App updates</h2>
                <p className="mt-1 text-xs text-slate-500">
                  Current version v{updateStatus.currentVersion}. Updates are served from GitHub Releases.
                </p>
              </div>
              <div className="flex flex-wrap gap-2">
                <button
                  onClick={checkUpdates}
                  disabled={updateBusy || updateStatus.state === 'checking' || updateStatus.state === 'downloading'}
                  className="inline-flex items-center gap-2 rounded-md border border-slate-700 px-3 py-2 text-sm font-semibold text-slate-200 hover:bg-slate-800 disabled:opacity-60"
                >
                  {updateStatus.state === 'checking' ? <Loader2 className="animate-spin" size={15} /> : <RefreshCw size={15} />}
                  Check update
                </button>
                <button
                  onClick={downloadUpdate}
                  disabled={updateStatus.state !== 'available'}
                  className="inline-flex items-center gap-2 rounded-md bg-purple-600 px-3 py-2 text-sm font-semibold text-white hover:bg-purple-500 disabled:cursor-not-allowed disabled:bg-slate-800 disabled:text-slate-500"
                >
                  {updateStatus.state === 'downloading' ? <Loader2 className="animate-spin" size={15} /> : <DownloadCloud size={15} />}
                  Download update
                </button>
                <button
                  onClick={installUpdate}
                  disabled={updateStatus.state !== 'ready'}
                  className="inline-flex items-center gap-2 rounded-md bg-emerald-600 px-3 py-2 text-sm font-semibold text-white hover:bg-emerald-500 disabled:cursor-not-allowed disabled:bg-slate-800 disabled:text-slate-500"
                >
                  <Power size={15} />
                  Restart to install
                </button>
              </div>
            </div>
            <div className="mt-3 rounded-md border border-slate-800 bg-slate-950/60 px-3 py-2 text-xs text-slate-300">
              <div className="flex items-center justify-between gap-3">
                <span>{updateStatus.message}</span>
                {updateStatus.latestVersion && <span className="text-slate-500">Latest v{updateStatus.latestVersion}</span>}
              </div>
              {updateStatus.state === 'downloading' && (
                <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-slate-800">
                  <div className="h-full rounded-full bg-purple-500 transition-all" style={{ width: `${Math.max(0, Math.min(100, updateStatus.progress || 0))}%` }} />
                </div>
              )}
            </div>
          </div>

          {message && (
            <div className={`mt-5 rounded-lg border p-3 text-sm ${status === 'error' ? 'border-red-500/30 bg-red-500/10 text-red-200' : 'border-slate-700 bg-slate-900 text-slate-300'}`}>
              {message}
            </div>
          )}
        </div>

        <aside className="border-l border-slate-800 bg-slate-950/80 p-5">
          <div className={`rounded-lg border p-4 ${authTone}`}>
            <div className="flex items-center gap-2 text-sm font-bold">
              {settings.authStatus === 'error' ? <TriangleAlert size={16} /> : <ShieldCheck size={16} />}
              Auth status
            </div>
            <p className="mt-2 text-xs leading-5 opacity-90">{settings.authMessage || 'Chưa kiểm tra OAuth credentials.'}</p>
          </div>

          <div className="mt-4 rounded-lg border border-slate-800 bg-slate-900/60 p-4 text-xs leading-5 text-slate-400">
            <p className="font-semibold text-slate-200">Ghi chú nhanh</p>
            <p className="mt-2">Nếu lỗi 401 ghi API key không được hỗ trợ, hãy dùng Login Google hoặc service account JSON.</p>
            <p className="mt-2">Nếu hết credit, đổi sang Project ID/API key của project còn billing rồi bấm Save Config.</p>
          </div>
        </aside>
      </div>
    </section>
  );
};
