import {AndroidCapabilities, PhotoItem, ScanResult} from '../types/photo';

const SUPPORTED_EXT = /\.(jpe?g|png|webp|gif|bmp|avif|svg|jfif|pjpeg|pjp)$/i;
const UNSUPPORTED_CAMERA_EXT = /\.(heic|heif|raw|cr2|cr3|nef|nrw|arw|srf|sr2|dng|orf|rw2|pef)$/i;

const IDB_NAME = 'cardframe-handles-db';
const IDB_STORE = 'handles';
const LAST_DIR_KEY = 'last-sd-folder';

type DirectoryPickerWindow = Window & {
  showDirectoryPicker?: (options?: {mode?: 'read'}) => Promise<FileSystemDirectoryHandle>;
};

export function detectAndroidCapabilities(): AndroidCapabilities {
  if (typeof window === 'undefined' || typeof navigator === 'undefined') {
    return {
      hasDirectoryPicker: false,
      hasWebkitDirectory: false,
      hasWakeLock: false,
      hasFullscreen: false,
      hasTouch: false,
      androidVersion: null,
      isAndroid: false,
      isLegacyAndroid: false,
    };
  }

  const ua = navigator.userAgent || '';
  const androidMatch = ua.match(/Android\s+(\d+(?:\.\d+)?)/i);
  const androidVersion = androidMatch ? androidMatch[1] : null;
  const isAndroid = Boolean(androidMatch);
  const majorVer = androidVersion ? parseFloat(androidVersion) : null;
  const isLegacyAndroid = isAndroid && majorVer !== null && majorVer < 10;

  const testInput = document.createElement('input');
  const hasWebkitDirectory = 'webkitdirectory' in testInput;
  const hasDirectoryPicker = typeof (window as DirectoryPickerWindow).showDirectoryPicker === 'function';
  const hasWakeLock = 'wakeLock' in navigator;
  const hasFullscreen = Boolean(
    document.documentElement.requestFullscreen ||
      (document.documentElement as HTMLElement & {webkitRequestFullscreen?: () => Promise<void>})
        .webkitRequestFullscreen,
  );
  const hasTouch = 'ontouchstart' in window || navigator.maxTouchPoints > 0;

  return {
    hasDirectoryPicker,
    hasWebkitDirectory,
    hasWakeLock,
    hasFullscreen,
    hasTouch,
    androidVersion,
    isAndroid,
    isLegacyAndroid,
  };
}

export function isSupportedImageFile(file: File): boolean {
  if (file.type && /^image\/(jpeg|jpg|png|webp|gif|bmp|avif|svg\+xml)$/i.test(file.type)) {
    return true;
  }
  return SUPPORTED_EXT.test(file.name);
}

export function isUnsupportedCameraFile(file: File): boolean {
  if (file.type && /^image\/(heic|heif|x-raw|dng)/i.test(file.type)) {
    return true;
  }
  return UNSUPPORTED_CAMERA_EXT.test(file.name);
}

function getFolderFromPath(relativePath: string, fallback: string): string {
  const cleaned = relativePath.replace(/\\/g, '/').replace(/^\/+/, '');
  const parts = cleaned.split('/').filter(Boolean);
  if (parts.length <= 1) return fallback;
  return parts[parts.length - 2] || fallback;
}

function makeFileId(file: File, relPath: string): string {
  return `file-${relPath}-${file.size}-${file.lastModified}`;
}

export function processFileList(
  fileList: FileList | File[],
  source: 'sdcard-folder' | 'sdcard-files',
  fallbackFolder = 'SD Card',
): ScanResult {
  const files = Array.from(fileList);
  const photos: PhotoItem[] = [];
  const skippedUnsupported: string[] = [];
  let rootLabel = fallbackFolder;

  for (const file of files) {
    // Ignore hidden system thumbnail caches / macOS metadata files
    if (file.name.startsWith('.') || file.name.startsWith('._')) {
      continue;
    }

    const relPath =
      (file as File & {webkitRelativePath?: string}).webkitRelativePath || file.name;

    if (source === 'sdcard-folder' && relPath.includes('/')) {
      const top = relPath.split('/')[0];
      if (top) rootLabel = top;
    }

    if (isSupportedImageFile(file)) {
      photos.push({
        id: makeFileId(file, relPath),
        name: file.name,
        folder: getFolderFromPath(relPath, fallbackFolder),
        path: relPath,
        size: file.size,
        lastModified: file.lastModified,
        type: file.type || 'image/jpeg',
        source,
        file,
        rotation: 0,
        favorite: false,
        hidden: false,
      });
    } else if (isUnsupportedCameraFile(file)) {
      skippedUnsupported.push(file.name);
    }
  }

  return {
    photos,
    skippedUnsupported,
    folderLabel: rootLabel,
  };
}

async function scanDirectoryHandleRecursive(
  handle: FileSystemDirectoryHandle,
  prefix: string,
  photos: PhotoItem[],
  skipped: string[],
  maxFiles = 5000,
): Promise<void> {
  if (photos.length >= maxFiles) return;

  const entries = (handle as unknown as {values: () => AsyncIterable<FileSystemHandle>}).values();
  for await (const entry of entries) {
    if (photos.length >= maxFiles) break;
    if (entry.name.startsWith('.') || entry.name.toLowerCase() === 'lost.dir') continue;

    const entryPath = prefix ? `${prefix}/${entry.name}` : entry.name;
    if (entry.kind === 'directory') {
      await scanDirectoryHandleRecursive(
        entry as FileSystemDirectoryHandle,
        entryPath,
        photos,
        skipped,
        maxFiles,
      );
    } else if (entry.kind === 'file') {
      try {
        const file = await (entry as FileSystemFileHandle).getFile();
        if (isSupportedImageFile(file)) {
          photos.push({
            id: makeFileId(file, entryPath),
            name: file.name,
            folder: getFolderFromPath(entryPath, handle.name || 'SD Card'),
            path: entryPath,
            size: file.size,
            lastModified: file.lastModified,
            type: file.type || 'image/jpeg',
            source: 'sdcard-folder',
            file,
            rotation: 0,
            favorite: false,
            hidden: false,
          });
        } else if (isUnsupportedCameraFile(file)) {
          skipped.push(file.name);
        }
      } catch {
        // Skip unreadable entries gracefully
      }
    }
  }
}

export async function pickSDCardFolderNative(): Promise<{
  result: ScanResult;
  handle: FileSystemDirectoryHandle;
} | null> {
  const picker = (window as DirectoryPickerWindow).showDirectoryPicker;
  if (!picker) return null;

  const handle = await picker({mode: 'read'});
  const photos: PhotoItem[] = [];
  const skippedUnsupported: string[] = [];

  await scanDirectoryHandleRecursive(handle, handle.name || 'SD Card', photos, skippedUnsupported);

  await saveLastDirectoryHandle(handle);

  return {
    result: {
      photos,
      skippedUnsupported,
      folderLabel: handle.name || 'SD Card',
    },
    handle,
  };
}

export async function reopenDirectoryHandle(
  handle: FileSystemDirectoryHandle,
): Promise<ScanResult | null> {
  const handleWithPerm = handle as FileSystemDirectoryHandle & {
    queryPermission?: (opts: {mode: 'read'}) => Promise<PermissionState>;
    requestPermission?: (opts: {mode: 'read'}) => Promise<PermissionState>;
  };

  if (handleWithPerm.queryPermission && handleWithPerm.requestPermission) {
    let perm = await handleWithPerm.queryPermission({mode: 'read'});
    if (perm !== 'granted') {
      perm = await handleWithPerm.requestPermission({mode: 'read'});
    }
    if (perm !== 'granted') return null;
  }

  const photos: PhotoItem[] = [];
  const skippedUnsupported: string[] = [];
  await scanDirectoryHandleRecursive(handle, handle.name || 'SD Card', photos, skippedUnsupported);

  return {
    photos,
    skippedUnsupported,
    folderLabel: handle.name || 'SD Card',
  };
}

function openHandleDB(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(IDB_NAME, 1);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(IDB_STORE)) {
        db.createObjectStore(IDB_STORE);
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

export async function saveLastDirectoryHandle(handle: FileSystemDirectoryHandle): Promise<void> {
  if (typeof indexedDB === 'undefined') return;
  try {
    const db = await openHandleDB();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(IDB_STORE, 'readwrite');
      tx.objectStore(IDB_STORE).put(handle, LAST_DIR_KEY);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
    db.close();
  } catch {
    // IndexedDB unavailable on private mode or legacy Android WebView
  }
}

export async function loadLastDirectoryHandle(): Promise<FileSystemDirectoryHandle | null> {
  if (typeof indexedDB === 'undefined') return null;
  try {
    const db = await openHandleDB();
    const handle = await new Promise<FileSystemDirectoryHandle | null>((resolve, reject) => {
      const tx = db.transaction(IDB_STORE, 'readonly');
      const req = tx.objectStore(IDB_STORE).get(LAST_DIR_KEY);
      req.onsuccess = () => resolve((req.result as FileSystemDirectoryHandle) || null);
      req.onerror = () => reject(req.error);
    });
    db.close();
    return handle;
  } catch {
    return null;
  }
}

export async function clearLastDirectoryHandle(): Promise<void> {
  if (typeof indexedDB === 'undefined') return;
  try {
    const db = await openHandleDB();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(IDB_STORE, 'readwrite');
      tx.objectStore(IDB_STORE).delete(LAST_DIR_KEY);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
    db.close();
  } catch {
    // Ignore cleanup errors
  }
}

export function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  const kb = bytes / 1024;
  if (kb < 1024) return `${kb.toFixed(0)} KB`;
  const mb = kb / 1024;
  if (mb < 1024) return `${mb.toFixed(1)} MB`;
  return `${(mb / 1024).toFixed(2)} GB`;
}

export function formatPhotoDate(timestamp: number): string {
  if (!timestamp) return 'Unknown date';
  try {
    return new Intl.DateTimeFormat(undefined, {
      year: 'numeric',
      month: 'short',
      day: 'numeric',
    }).format(new Date(timestamp));
  } catch {
    return new Date(timestamp).toDateString();
  }
}
