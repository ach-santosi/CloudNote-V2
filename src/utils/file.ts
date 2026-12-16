import { MAX_FILE_SIZE } from '../lib/constants';

export interface LocalFileWritable {
  write: (data: BlobPart | string | Uint8Array) => Promise<void>;
  close: () => Promise<void>;
}

export interface LocalFileHandle {
  name: string;
  getFile: () => Promise<File>;
  createWritable: () => Promise<LocalFileWritable>;
  queryPermission?: (descriptor: {
    mode: 'read' | 'readwrite';
  }) => Promise<'granted' | 'denied' | 'prompt'>;
  requestPermission?: (descriptor: {
    mode: 'read' | 'readwrite';
  }) => Promise<'granted' | 'denied' | 'prompt'>;
}

interface OpenPickerOptions {
  multiple?: boolean;
  excludeAcceptAllOption?: boolean;
  types?: Array<{
    description?: string;
    accept: Record<string, string[]>;
  }>;
}

interface SavePickerOptions {
  suggestedName?: string;
  excludeAcceptAllOption?: boolean;
  types?: Array<{
    description?: string;
    accept: Record<string, string[]>;
  }>;
}

type WindowWithFilePicker = Window & {
  showOpenFilePicker?: (options?: OpenPickerOptions) => Promise<LocalFileHandle[]>;
  showSaveFilePicker?: (options?: SavePickerOptions) => Promise<LocalFileHandle>;
};

export const isLikelyBinary = (bytes: Uint8Array): boolean => {
  if (bytes.length >= 2) {
    const b0 = bytes[0];
    const b1 = bytes[1];
    if ((b0 === 0xff && b1 === 0xfe) || (b0 === 0xfe && b1 === 0xff)) {
      return false;
    }
  }

  const scan = Math.min(bytes.length, 8000);
  for (let i = 0; i < scan; i++) {
    if (bytes[i] === 0) return true;
  }
  return false;
};

export const decodeFileBytes = (bytes: Uint8Array): string => {
  if (bytes.length >= 2 && bytes[0] === 0xff && bytes[1] === 0xfe) {
    return new TextDecoder('utf-16le').decode(bytes);
  }
  if (bytes.length >= 2 && bytes[0] === 0xfe && bytes[1] === 0xff) {
    return new TextDecoder('utf-16be').decode(bytes);
  }
  return new TextDecoder('utf-8').decode(bytes);
};

export const isFileTooLarge = (file: File): boolean => {
  if (file.size > MAX_FILE_SIZE) {
    alert(`File terlalu besar (maksimal ${MAX_FILE_SIZE / 1024 / 1024} MB): ${file.name}`);
    return true;
  }
  return false;
};

export const isFileSystemAccessSupported = (): boolean => {
  if (typeof window === 'undefined') return false;
  const w = window as WindowWithFilePicker;
  return (
    typeof w.showOpenFilePicker === 'function' &&
    typeof w.showSaveFilePicker === 'function'
  );
};

export const pickOpenFileHandle = async (): Promise<LocalFileHandle | null> => {
  const w = window as WindowWithFilePicker;
  if (!w.showOpenFilePicker) return null;
  try {
    const handles = await w.showOpenFilePicker({ multiple: false });
    return handles[0] ?? null;
  } catch (err) {
    if (err instanceof DOMException && err.name === 'AbortError') return null;
    throw err;
  }
};

export const pickSaveFileHandle = async (
  suggestedName: string
): Promise<LocalFileHandle | null> => {
  const w = window as WindowWithFilePicker;
  if (!w.showSaveFilePicker) return null;
  try {
    return await w.showSaveFilePicker({ suggestedName });
  } catch (err) {
    if (err instanceof DOMException && err.name === 'AbortError') return null;
    throw err;
  }
};

export const writeTextToHandle = async (
  handle: LocalFileHandle,
  content: string
): Promise<void> => {
  if (handle.queryPermission) {
    let perm = await handle.queryPermission({ mode: 'readwrite' });
    if (perm !== 'granted' && handle.requestPermission) {
      perm = await handle.requestPermission({ mode: 'readwrite' });
    }
    if (perm !== 'granted') {
      throw new Error('Izin tulis ke file ditolak oleh browser.');
    }
  }

  const writable = await handle.createWritable();
  await writable.write(content);
  await writable.close();
};

export const isWebShareSupported = (): boolean => {
  if (typeof navigator === 'undefined') return false;
  return typeof navigator.share === 'function';
};

const getMimeTypeForFileName = (filename: string): string => {
  const lower = filename.toLowerCase();
  if (lower.endsWith('.md')) return 'text/markdown;charset=utf-8';
  if (lower.endsWith('.json')) return 'application/json;charset=utf-8';
  if (lower.endsWith('.html') || lower.endsWith('.htm')) return 'text/html;charset=utf-8';
  if (lower.endsWith('.css')) return 'text/css;charset=utf-8';
  if (lower.endsWith('.js') || lower.endsWith('.mjs')) return 'text/javascript;charset=utf-8';
  if (lower.endsWith('.ts') || lower.endsWith('.tsx')) return 'text/plain;charset=utf-8';
  if (lower.endsWith('.xml')) return 'application/xml;charset=utf-8';
  if (lower.endsWith('.sql')) return 'text/plain;charset=utf-8';
  if (lower.endsWith('.py')) return 'text/x-python;charset=utf-8';
  if (lower.endsWith('.csv')) return 'text/csv;charset=utf-8';
  return 'text/plain;charset=utf-8';
};

export type ShareFileResult = 'shared' | 'cancelled' | 'unsupported' | 'error';

export const shareTextFile = async (
  filename: string,
  content: string
): Promise<ShareFileResult> => {
  if (typeof navigator === 'undefined' || typeof navigator.share !== 'function') {
    return 'unsupported';
  }

  const safeName = filename.trim() || 'note.txt';
  const mime = getMimeTypeForFileName(safeName);
  const file = new File([content], safeName, { type: mime });

  try {
    if (
      typeof navigator.canShare === 'function' &&
      !navigator.canShare({ files: [file] })
    ) {
      return 'unsupported';
    }

    await navigator.share({
      files: [file],
      title: safeName,
    });
    return 'shared';
  } catch (err) {
    if (err instanceof DOMException && err.name === 'AbortError') {
      return 'cancelled';
    }
    return 'error';
  }
};
