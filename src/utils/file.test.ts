import { describe, it, expect } from 'vitest';
import { isLikelyBinary, decodeFileBytes } from './file';

const utf8 = (text: string): Uint8Array => new TextEncoder().encode(text);

describe('file utils', () => {
  it('isLikelyBinary mengenali teks biasa sebagai bukan biner', () => {
    expect(isLikelyBinary(utf8('hello world'))).toBe(false);
  });

  it('isLikelyBinary mengenali byte NUL sebagai biner', () => {
    expect(isLikelyBinary(new Uint8Array([0x41, 0x00, 0x42]))).toBe(true);
  });

  it('isLikelyBinary tidak menganggap BOM UTF-16 sebagai biner', () => {
    expect(isLikelyBinary(new Uint8Array([0xff, 0xfe, 0x41, 0x00]))).toBe(false);
    expect(isLikelyBinary(new Uint8Array([0xfe, 0xff, 0x00, 0x41]))).toBe(false);
  });

  it('decodeFileBytes membaca UTF-8', () => {
    expect(decodeFileBytes(utf8('halo dunia'))).toBe('halo dunia');
  });

  it('decodeFileBytes membaca UTF-16 LE dengan BOM', () => {
    const bytes = new Uint8Array([0xff, 0xfe, 0x68, 0x00, 0x69, 0x00]);
    expect(decodeFileBytes(bytes)).toBe('hi');
  });

  it('decodeFileBytes membaca UTF-16 BE dengan BOM', () => {
    const bytes = new Uint8Array([0xfe, 0xff, 0x00, 0x68, 0x00, 0x69]);
    expect(decodeFileBytes(bytes)).toBe('hi');
  });
});
