import { MAX_FILE_SIZE } from '../lib/constants';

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
