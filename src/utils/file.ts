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
