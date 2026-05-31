const { app, BrowserWindow, dialog, ipcMain, shell } = require('electron');
const { autoUpdater } = require('electron-updater');
const { spawn } = require('node:child_process');
const fs = require('node:fs/promises');
const path = require('node:path');
const { pathToFileURL } = require('node:url');

autoUpdater.autoDownload = false;
autoUpdater.autoInstallOnAppQuit = false;

let updateStatus = {
  state: 'idle',
  currentVersion: app.getVersion(),
  message: 'Updater is idle.',
};
let updateReady = false;

function sendUpdateStatus(patch = {}) {
  updateStatus = {
    ...updateStatus,
    currentVersion: app.getVersion(),
    ...patch,
  };
  for (const window of BrowserWindow.getAllWindows()) {
    window.webContents.send('updates:status', updateStatus);
  }
  return updateStatus;
}

autoUpdater.on('checking-for-update', () => {
  updateReady = false;
  sendUpdateStatus({ state: 'checking', message: 'Checking for updates...' });
});

autoUpdater.on('update-available', (info) => {
  sendUpdateStatus({
    state: 'available',
    latestVersion: info.version,
    releaseName: info.releaseName,
    releaseDate: info.releaseDate,
    message: `Version ${info.version} is available.`,
  });
});

autoUpdater.on('update-not-available', (info) => {
  updateReady = false;
  sendUpdateStatus({
    state: 'not-available',
    latestVersion: info.version,
    message: 'You are already on the latest version.',
  });
});

autoUpdater.on('download-progress', (progress) => {
  sendUpdateStatus({
    state: 'downloading',
    progress: Math.round(progress.percent || 0),
    bytesPerSecond: progress.bytesPerSecond,
    transferred: progress.transferred,
    total: progress.total,
    message: `Downloading update ${Math.round(progress.percent || 0)}%...`,
  });
});

autoUpdater.on('update-downloaded', (info) => {
  updateReady = true;
  sendUpdateStatus({
    state: 'ready',
    latestVersion: info.version,
    progress: 100,
    message: 'Update downloaded. Restart to install.',
  });
});

autoUpdater.on('error', (error) => {
  sendUpdateStatus({
    state: 'error',
    message: error instanceof Error ? error.message : String(error),
  });
});

async function startPackagedBackend() {
  if (!app.isPackaged) return;

  const backendEntry = path.join(app.getAppPath(), 'backend', 'server.js');
  await import(pathToFileURL(backendEntry).href);
}

function createWindow() {
  const mainWindow = new BrowserWindow({
    width: 1280,
    height: 820,
    minWidth: 1024,
    minHeight: 680,
    backgroundColor: '#020617',
    title: 'OmniGen Studio',
    webPreferences: {
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      preload: path.join(__dirname, 'preload.cjs'),
    },
  });

  mainWindow.webContents.setWindowOpenHandler(({ url }) => {
    shell.openExternal(url);
    return { action: 'deny' };
  });

  if (app.isPackaged) {
    mainWindow.loadFile(path.join(app.getAppPath(), 'frontend', 'dist', 'index.html'));
  } else {
    mainWindow.loadURL('http://localhost:5173');
  }
}

app.whenReady().then(async () => {
  try {
    await startPackagedBackend();
    createWindow();
  } catch (error) {
    dialog.showErrorBox('OmniGen Studio', `Could not start the local backend.\n\n${error.message}`);
    app.quit();
  }
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit();
});

app.on('activate', () => {
  if (BrowserWindow.getAllWindows().length === 0) createWindow();
});

ipcMain.handle('workflow:saveFile', async (_event, payload) => {
  const result = await dialog.showSaveDialog({
    title: 'Save Workflow',
    defaultPath: path.join(app.getPath('documents'), payload?.fileName || 'workflow.json'),
    filters: [{ name: 'Workflow JSON', extensions: ['json'] }],
  });

  if (result.canceled || !result.filePath) return { canceled: true };
  await fs.writeFile(result.filePath, payload?.content || '{}', 'utf8');
  return { canceled: false, filePath: result.filePath };
});

ipcMain.handle('updates:getStatus', async () => {
  return updateStatus;
});

ipcMain.handle('updates:check', async () => {
  if (!app.isPackaged) {
    return sendUpdateStatus({
      state: 'not-available',
      message: 'Auto-update is available only in the installed app.',
    });
  }
  await autoUpdater.checkForUpdates();
  return updateStatus;
});

ipcMain.handle('updates:download', async () => {
  if (!app.isPackaged) {
    return sendUpdateStatus({
      state: 'error',
      message: 'Auto-update is available only in the installed app.',
    });
  }
  sendUpdateStatus({ state: 'downloading', progress: 0, message: 'Starting update download...' });
  await autoUpdater.downloadUpdate();
  return updateStatus;
});

ipcMain.handle('updates:install', async () => {
  if (!updateReady) {
    return sendUpdateStatus({
      state: 'error',
      message: 'No downloaded update is ready to install.',
    });
  }
  autoUpdater.quitAndInstall(false, true);
  return updateStatus;
});

ipcMain.handle('workflow:openFile', async () => {
  const result = await dialog.showOpenDialog({
    title: 'Open Workflow',
    properties: ['openFile'],
    filters: [{ name: 'Workflow JSON', extensions: ['json'] }],
  });

  if (result.canceled || !result.filePaths[0]) return { canceled: true };
  const content = await fs.readFile(result.filePaths[0], 'utf8');
  return { canceled: false, filePath: result.filePaths[0], content };
});

ipcMain.handle('workflow:selectImage', async () => {
  const result = await dialog.showOpenDialog({
    title: 'Select Reference Image',
    properties: ['openFile'],
    filters: [{ name: 'Images', extensions: ['png', 'jpg', 'jpeg', 'webp'] }],
  });

  if (result.canceled || !result.filePaths[0]) return { canceled: true };
  const imagePath = result.filePaths[0];
  const bytes = await fs.readFile(imagePath);
  const ext = path.extname(imagePath).toLowerCase().replace('.', '');
  const mimeType = ext === 'jpg' ? 'image/jpeg' : `image/${ext || 'png'}`;
  return {
    canceled: false,
    imagePath,
    imageUrl: `data:${mimeType};base64,${bytes.toString('base64')}`,
    name: path.basename(imagePath),
  };
});

ipcMain.handle('workflow:saveImage', async (_event, payload) => {
  const imageUrl = typeof payload?.imageUrl === 'string' ? payload.imageUrl : '';
  const match = imageUrl.match(/^data:(image\/(?:png|jpeg|jpg|webp));base64,(.+)$/);
  if (!match) {
    throw new Error('Unsupported image payload.');
  }

  const mimeType = match[1] === 'image/jpg' ? 'image/jpeg' : match[1];
  const extension = mimeType === 'image/png' ? 'png' : mimeType === 'image/webp' ? 'webp' : 'jpg';
  const defaultName = typeof payload?.fileName === 'string' && payload.fileName.trim()
    ? payload.fileName.trim().replace(/[<>:"/\\|?*\x00-\x1F]/g, '-')
    : `omnigen-image.${extension}`;

  const result = await dialog.showSaveDialog({
    title: 'Save Generated Image',
    defaultPath: path.join(app.getPath('pictures'), defaultName.endsWith(`.${extension}`) ? defaultName : `${defaultName}.${extension}`),
    filters: [{ name: 'Image', extensions: [extension] }],
  });

  if (result.canceled || !result.filePath) return { canceled: true };
  await fs.writeFile(result.filePath, Buffer.from(match[2], 'base64'));
  return { canceled: false, filePath: result.filePath };
});

ipcMain.handle('workflow:selectDownloadDirectory', async () => {
  const result = await dialog.showOpenDialog({
    title: 'Choose Download Folder',
    defaultPath: app.getPath('downloads'),
    properties: ['openDirectory', 'createDirectory'],
  });

  if (result.canceled || !result.filePaths[0]) return { canceled: true };
  await writeDesktopSettings({ downloadDirectory: result.filePaths[0] });
  return { canceled: false, folderPath: result.filePaths[0] };
});

ipcMain.handle('settings:getDownloadDirectory', async () => {
  return { downloadDirectory: (await readDesktopSettings()).downloadDirectory };
});

ipcMain.handle('settings:setDownloadDirectory', async (_event, downloadDirectory) => {
  const nextDirectory = typeof downloadDirectory === 'string' ? downloadDirectory : '';
  await writeDesktopSettings({ downloadDirectory: nextDirectory });
  return { downloadDirectory: nextDirectory };
});

ipcMain.handle('settings:getFfmpegPath', async () => {
  return { ffmpegPath: (await readDesktopSettings()).ffmpegPath };
});

ipcMain.handle('settings:setFfmpegPath', async (_event, ffmpegPath) => {
  const nextPath = typeof ffmpegPath === 'string' ? ffmpegPath : '';
  await writeDesktopSettings({ ffmpegPath: nextPath });
  return { ffmpegPath: nextPath };
});

ipcMain.handle('settings:checkFfmpeg', async () => {
  try {
    const ffmpegPath = await resolveToolPath('ffmpeg');
    const ffprobePath = await resolveToolPath('ffprobe');
    const result = await runProcess('ffmpeg', ['-version'], 'FFmpeg was not found.');
    await runProcess('ffprobe', ['-version'], 'FFprobe was not found.');
    const firstLine = result.stdout.split(/\r?\n/)[0] || 'FFmpeg is available.';
    return { ok: true, message: firstLine, ffmpegPath, ffprobePath };
  } catch (error) {
    return {
      ok: false,
      message: error instanceof Error ? error.message : String(error),
    };
  }
});

ipcMain.handle('workflow:saveMediaBundle', async (_event, payload) => {
  const files = Array.isArray(payload?.files) ? payload.files : [];
  if (!files.length) {
    throw new Error('No media files were provided.');
  }

  const targetDirectory = typeof payload?.targetDirectory === 'string' ? payload.targetDirectory.trim() : '';
  if (!targetDirectory) {
    throw new Error('Please set a download folder first.');
  }

  const bundleName = sanitizeFileName(payload?.folderName || `omnigen-download-${formatTimestamp(new Date())}`);
  const outputSize = ['original', '2k', '4k'].includes(payload?.outputSize) ? payload.outputSize : 'original';
  await fs.mkdir(targetDirectory, { recursive: true });
  const folderPath = path.join(targetDirectory, bundleName);
  await fs.mkdir(folderPath, { recursive: true });
  const tempDir = outputSize === 'original' ? '' : await fs.mkdtemp(path.join(app.getPath('temp'), 'omnigen-download-'));

  try {
    for (const [index, file] of files.entries()) {
      const fileName = sanitizeFileName(file?.fileName || `media-${index + 1}`);
      const dataBase64 = typeof file?.dataBase64 === 'string' ? file.dataBase64 : '';
      if (!dataBase64) continue;
      const mediaType = file?.mediaType === 'video' ? 'video' : 'image';
      const outputFileName = outputSize === 'original' ? fileName : upscaledFileName(fileName, outputSize, mediaType);
      const outputPath = uniquePath(path.join(folderPath, outputFileName), index);

      if (outputSize === 'original') {
        await fs.writeFile(outputPath, Buffer.from(dataBase64, 'base64'));
      } else {
        const inputPath = path.join(tempDir, `${index}-${fileName}`);
        await fs.writeFile(inputPath, Buffer.from(dataBase64, 'base64'));
        await upscaleWithFfmpeg(inputPath, outputPath, mediaType, outputSize);
      }
    }
  } finally {
    if (tempDir) {
      await fs.rm(tempDir, { recursive: true, force: true }).catch(() => undefined);
    }
  }

  shell.showItemInFolder(folderPath);
  return { canceled: false, folderPath, count: files.length };
});

ipcMain.handle('workflow:upscaleMedia', async (_event, payload) => {
  const dataBase64 = typeof payload?.dataBase64 === 'string' ? payload.dataBase64 : '';
  const mediaType = payload?.mediaType === 'video' ? 'video' : 'image';
  const outputSize = payload?.outputSize === '4k' ? '4k' : '2k';
  if (!dataBase64) throw new Error('No media file was provided for upscale.');

  const fileName = sanitizeFileName(payload?.fileName || (mediaType === 'video' ? 'video.mp4' : 'image.png'));
  const tempDir = await fs.mkdtemp(path.join(app.getPath('temp'), 'omnigen-upscale-'));
  try {
    const inputPath = path.join(tempDir, fileName);
    const outputName = upscaledFileName(fileName, outputSize, mediaType);
    const outputPath = path.join(tempDir, outputName);
    await fs.writeFile(inputPath, Buffer.from(dataBase64, 'base64'));
    await upscaleWithFfmpeg(inputPath, outputPath, mediaType, outputSize);
    const outputBytes = await fs.readFile(outputPath);
    return {
      fileName: outputName,
      dataBase64: outputBytes.toString('base64'),
      mimeType: mimeFromFileName(outputName, mediaType),
    };
  } finally {
    await fs.rm(tempDir, { recursive: true, force: true }).catch(() => undefined);
  }
});

ipcMain.handle('settings:selectCredentialFile', async () => {
  const result = await dialog.showOpenDialog({
    title: 'Select Google Service Account JSON',
    properties: ['openFile'],
    filters: [{ name: 'Google Credentials', extensions: ['json'] }],
  });

  if (result.canceled || !result.filePaths[0]) return { canceled: true };
  return { canceled: false, filePath: result.filePaths[0] };
});

ipcMain.handle('settings:loginGoogleCloud', async () => {
  return await new Promise((resolve) => {
    let child;
    try {
      if (process.platform === 'win32') {
        child = spawn('cmd.exe', ['/d', '/s', '/c', 'start', '""', 'gcloud.cmd', 'auth', 'application-default', 'login'], {
          stdio: 'ignore',
          windowsHide: true,
        });
      } else {
        child = spawn('gcloud', ['auth', 'application-default', 'login'], {
          detached: true,
          stdio: 'ignore',
        });
      }
    } catch (error) {
      shell.openExternal('https://cloud.google.com/sdk/docs/install');
      resolve({
        ok: false,
        message: `Google Cloud CLI could not be started. Install Google Cloud SDK, then reopen the app. Details: ${error.message}`,
      });
      return;
    }

    child.once('spawn', () => {
      if (typeof child.unref === 'function') child.unref();
      resolve({ ok: true, message: 'Google Cloud login was opened in the default browser. After approval, return to the app and press Check Auth.' });
    });

    child.once('error', (error) => {
      shell.openExternal('https://cloud.google.com/sdk/docs/install');
      resolve({
        ok: false,
        message: `Google Cloud CLI was not found. I opened the Google Cloud SDK install page. Details: ${error.message}`,
      });
    });
  });
});

function sanitizeFileName(value) {
  return String(value || 'omnigen-media')
    .trim()
    .replace(/[<>:"/\\|?*\x00-\x1F]+/g, '-')
    .replace(/\s+/g, '-')
    .slice(0, 120) || 'omnigen-media';
}

function uniquePath(filePath, index) {
  const parsed = path.parse(filePath);
  if (/^\d{2}-/.test(parsed.base)) return filePath;
  return path.join(parsed.dir, `${String(index + 1).padStart(2, '0')}-${parsed.base}`);
}

function upscaledFileName(fileName, outputSize, mediaType) {
  const parsed = path.parse(sanitizeFileName(fileName));
  const suffix = outputSize === '4k' ? '4k' : '2k';
  const extension = mediaType === 'video' ? '.mp4' : parsed.ext || '.png';
  return `${parsed.name}-${suffix}${extension}`;
}

function mimeFromFileName(fileName, mediaType) {
  const ext = path.extname(fileName).toLowerCase();
  if (mediaType === 'video') {
    if (ext === '.webm') return 'video/webm';
    if (ext === '.mov') return 'video/quicktime';
    return 'video/mp4';
  }
  if (ext === '.jpg' || ext === '.jpeg') return 'image/jpeg';
  if (ext === '.webp') return 'image/webp';
  return 'image/png';
}

function desktopSettingsPath() {
  return path.join(app.getPath('userData'), 'desktop-settings.json');
}

async function readDesktopSettings() {
  try {
    const raw = await fs.readFile(desktopSettingsPath(), 'utf8');
    const parsed = JSON.parse(raw);
    return {
      downloadDirectory: typeof parsed.downloadDirectory === 'string' ? parsed.downloadDirectory : '',
      ffmpegPath: typeof parsed.ffmpegPath === 'string' ? parsed.ffmpegPath : '',
    };
  } catch {
    return { downloadDirectory: '', ffmpegPath: '' };
  }
}

async function writeDesktopSettings(patch) {
  const current = await readDesktopSettings();
  const filePath = desktopSettingsPath();
  await fs.mkdir(path.dirname(filePath), { recursive: true });
  await fs.writeFile(filePath, JSON.stringify({ ...current, ...patch }, null, 2), 'utf8');
}

async function upscaleWithFfmpeg(inputPath, outputPath, mediaType, outputSize) {
  const dimensions = await probeMediaDimensions(inputPath);
  const target = getUpscaleDimensions(dimensions.width, dimensions.height, outputSize);
  if (!target.shouldUpscale) {
    await fs.copyFile(inputPath, outputPath);
    return;
  }

  const scaleFilter = `scale=${target.width}:${target.height}:flags=lanczos`;
  const args = mediaType === 'video'
    ? [
        '-y',
        '-i',
        inputPath,
        '-vf',
        scaleFilter,
        '-map',
        '0:v:0',
        '-map',
        '0:a?',
        '-c:v',
        'libx264',
        '-crf',
        '18',
        '-preset',
        'slow',
        '-pix_fmt',
        'yuv420p',
        '-c:a',
        'copy',
        outputPath,
      ]
    : ['-y', '-i', inputPath, '-vf', scaleFilter, '-frames:v', '1', '-q:v', '2', outputPath];

  await runProcess('ffmpeg', args, 'FFmpeg is required for 2K/4K downloads. Install FFmpeg and add it to PATH, or choose Original.');
}

async function probeMediaDimensions(inputPath) {
  const result = await runProcess(
    'ffprobe',
    ['-v', 'error', '-select_streams', 'v:0', '-show_entries', 'stream=width,height', '-of', 'json', inputPath],
    'FFprobe is required for 2K/4K downloads. Install FFmpeg and add it to PATH, or choose Original.'
  );
  const payload = JSON.parse(result.stdout || '{}');
  const stream = Array.isArray(payload.streams) ? payload.streams[0] : undefined;
  const width = Number(stream?.width);
  const height = Number(stream?.height);
  if (!width || !height) {
    throw new Error('Could not read media dimensions for FFmpeg upscale.');
  }
  return { width, height };
}

function getUpscaleDimensions(width, height, outputSize) {
  const isSquare = Math.abs(width - height) <= 2;
  const targetLongSide = outputSize === '4k' ? 3840 : 2560;
  const targetSquareSide = outputSize === '4k' ? 4096 : 2048;
  const currentLongSide = Math.max(width, height);
  const targetSide = isSquare ? targetSquareSide : targetLongSide;

  if (currentLongSide >= targetSide) {
    return { width, height, shouldUpscale: false };
  }

  if (isSquare) {
    return { width: targetSquareSide, height: targetSquareSide, shouldUpscale: true };
  }

  if (width > height) {
    return {
      width: targetLongSide,
      height: roundEven((height / width) * targetLongSide),
      shouldUpscale: true,
    };
  }

  return {
    width: roundEven((width / height) * targetLongSide),
    height: targetLongSide,
    shouldUpscale: true,
  };
}

function roundEven(value) {
  const rounded = Math.max(2, Math.round(value));
  return rounded % 2 === 0 ? rounded : rounded + 1;
}

async function runProcess(command, args, missingMessage) {
  const commandPath = await resolveToolPath(command);
  return new Promise((resolve, reject) => {
    const child = spawn(commandPath, args, { windowsHide: true });
    let stdout = '';
    let stderr = '';

    child.stdout?.on('data', (chunk) => {
      stdout += chunk.toString();
    });
    child.stderr?.on('data', (chunk) => {
      stderr += chunk.toString();
    });
    child.once('error', (error) => {
      if (error.code === 'ENOENT') {
        reject(new Error(missingMessage));
        return;
      }
      reject(error);
    });
    child.once('close', (code) => {
      if (code === 0) {
        resolve({ stdout, stderr });
        return;
      }
      reject(new Error(stderr.trim() || `${command} exited with code ${code}`));
    });
  });
}

async function resolveToolPath(command) {
  if (command !== 'ffmpeg' && command !== 'ffprobe') return command;
  const settings = await readDesktopSettings();
  const configured = String(settings.ffmpegPath || '').trim();
  const exeName = process.platform === 'win32' ? `${command}.exe` : command;

  if (configured) {
    const stat = await fs.stat(configured).catch(() => undefined);
    if (stat?.isDirectory()) {
      return path.join(configured, exeName);
    }
    const parsed = path.parse(configured);
    if (command === 'ffprobe') {
      return path.join(parsed.dir, process.platform === 'win32' ? 'ffprobe.exe' : 'ffprobe');
    }
    return configured;
  }

  const bundledPath = bundledToolPath(exeName);
  if (bundledPath) return bundledPath;

  return command;
}

function bundledToolPath(exeName) {
  const candidates = app.isPackaged
    ? [path.join(process.resourcesPath, 'ffmpeg', 'win', exeName)]
    : [path.join(__dirname, '..', 'resources', 'ffmpeg', 'win', exeName)];
  for (const candidate of candidates) {
    try {
      require('node:fs').accessSync(candidate);
      return candidate;
    } catch {
      // Try the next candidate.
    }
  }
  return '';
}

function formatTimestamp(date) {
  const pad = (value) => String(value).padStart(2, '0');
  return `${date.getFullYear()}${pad(date.getMonth() + 1)}${pad(date.getDate())}-${pad(date.getHours())}${pad(date.getMinutes())}${pad(date.getSeconds())}`;
}
