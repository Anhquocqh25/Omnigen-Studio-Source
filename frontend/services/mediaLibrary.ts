export type MediaAssetKind = 'image' | 'video';

export type MediaAsset = {
  id: string;
  kind: MediaAssetKind;
  name: string;
  mimeType: string;
  createdAt: number;
  source: string;
  prompt?: string;
  model?: string;
  workflowName?: string;
  workflowNodeId?: string;
  workflowNodeName?: string;
  ratio?: string;
  duration?: number;
  resolution?: string;
  outputSize?: string;
  width?: number;
  height?: number;
  size?: number;
};

export type AddMediaAssetInput = Omit<MediaAsset, 'id' | 'createdAt' | 'size'> & {
  id?: string;
  createdAt?: number;
  dataUrl?: string;
  blob?: Blob;
};

const DB_NAME = 'omnigen.mediaLibrary.v1';
const DB_VERSION = 1;
const ASSET_STORE = 'assets';
const BLOB_STORE = 'blobs';
export const MEDIA_LIBRARY_UPDATED_EVENT = 'omnigen:media-library-updated';

export async function addMediaAsset(input: AddMediaAssetInput): Promise<MediaAsset> {
  const blob = input.blob || dataUrlToBlob(input.dataUrl || '');
  const asset: MediaAsset = {
    id: input.id || `asset_${Date.now()}_${Math.random().toString(36).slice(2)}`,
    kind: input.kind,
    name: input.name,
    mimeType: input.mimeType || blob.type || (input.kind === 'video' ? 'video/mp4' : 'image/png'),
    createdAt: input.createdAt || Date.now(),
    source: input.source,
    prompt: input.prompt,
    model: input.model,
    workflowName: input.workflowName,
    workflowNodeId: input.workflowNodeId,
    workflowNodeName: input.workflowNodeName,
    ratio: input.ratio,
    duration: input.duration,
    resolution: input.resolution,
    outputSize: input.outputSize,
    width: input.width,
    height: input.height,
    size: blob.size,
  };
  const db = await openLibraryDb();
  await runTransaction(db, [ASSET_STORE, BLOB_STORE], 'readwrite', (transaction) => {
    transaction.objectStore(ASSET_STORE).put(asset);
    transaction.objectStore(BLOB_STORE).put(blob, asset.id);
  });
  window.dispatchEvent(new CustomEvent(MEDIA_LIBRARY_UPDATED_EVENT));
  return asset;
}

export async function listMediaAssets(): Promise<MediaAsset[]> {
  const db = await openLibraryDb();
  const assets = await requestToPromise<MediaAsset[]>(db.transaction(ASSET_STORE, 'readonly').objectStore(ASSET_STORE).getAll());
  return assets.sort((a, b) => b.createdAt - a.createdAt);
}

export async function getMediaBlob(id: string): Promise<Blob | undefined> {
  const db = await openLibraryDb();
  return requestToPromise<Blob | undefined>(db.transaction(BLOB_STORE, 'readonly').objectStore(BLOB_STORE).get(id));
}

export async function deleteMediaAsset(id: string): Promise<void> {
  const db = await openLibraryDb();
  await runTransaction(db, [ASSET_STORE, BLOB_STORE], 'readwrite', (transaction) => {
    transaction.objectStore(ASSET_STORE).delete(id);
    transaction.objectStore(BLOB_STORE).delete(id);
  });
  window.dispatchEvent(new CustomEvent(MEDIA_LIBRARY_UPDATED_EVENT));
}

export async function downloadMediaAsset(asset: MediaAsset): Promise<void> {
  const blob = await getMediaBlob(asset.id);
  if (!blob) throw new Error('Library file data is missing.');
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = asset.name;
  document.body.appendChild(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
}

export async function previewMediaAsset(asset: MediaAsset): Promise<string> {
  const blob = await getMediaBlob(asset.id);
  if (!blob) throw new Error('Library file data is missing.');
  return URL.createObjectURL(blob);
}

export function addDataUrlToLibrary(input: Omit<AddMediaAssetInput, 'blob'> & { dataUrl: string }) {
  return addMediaAsset(input);
}

export function addVideoBytesToLibrary(input: Omit<AddMediaAssetInput, 'blob' | 'dataUrl' | 'mimeType'> & { videoBytes: string; mimeType?: string }) {
  return addMediaAsset({
    ...input,
    mimeType: input.mimeType || 'video/mp4',
    dataUrl: `data:${input.mimeType || 'video/mp4'};base64,${input.videoBytes}`,
  });
}

function openLibraryDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, DB_VERSION);
    request.onerror = () => reject(request.error);
    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(ASSET_STORE)) {
        db.createObjectStore(ASSET_STORE, { keyPath: 'id' });
      }
      if (!db.objectStoreNames.contains(BLOB_STORE)) {
        db.createObjectStore(BLOB_STORE);
      }
    };
    request.onsuccess = () => resolve(request.result);
  });
}

function runTransaction(
  db: IDBDatabase,
  stores: string[],
  mode: IDBTransactionMode,
  work: (transaction: IDBTransaction) => void
): Promise<void> {
  return new Promise((resolve, reject) => {
    const transaction = db.transaction(stores, mode);
    transaction.oncomplete = () => resolve();
    transaction.onerror = () => reject(transaction.error);
    work(transaction);
  });
}

function requestToPromise<T>(request: IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    request.onerror = () => reject(request.error);
    request.onsuccess = () => resolve(request.result);
  });
}

function dataUrlToBlob(dataUrl: string): Blob {
  const match = dataUrl.match(/^data:(.+);base64,(.*)$/);
  if (!match) throw new Error('Invalid media data URL.');
  const byteCharacters = atob(match[2]);
  const byteArrays = [];
  for (let offset = 0; offset < byteCharacters.length; offset += 1024) {
    const slice = byteCharacters.slice(offset, offset + 1024);
    const byteNumbers = new Array(slice.length);
    for (let index = 0; index < slice.length; index++) {
      byteNumbers[index] = slice.charCodeAt(index);
    }
    byteArrays.push(new Uint8Array(byteNumbers));
  }
  return new Blob(byteArrays, { type: match[1] });
}
