import { describe, it, expect } from 'vitest';
import { validateEmail, validatePassword, translateAuthError } from './auth';

describe('auth utils', () => {
  it('validateEmail menerima email valid', () => {
    expect(validateEmail('user@example.com')).toBe(true);
    expect(validateEmail('  user@example.com  ')).toBe(true);
  });

  it('validateEmail menolak email tidak valid', () => {
    expect(validateEmail('')).toBe(false);
    expect(validateEmail('bukan-email')).toBe(false);
    expect(validateEmail('a@b')).toBe(false);
    expect(validateEmail('a b@c.com')).toBe(false);
  });

  it('validatePassword memeriksa kosong dan panjang minimal', () => {
    expect(validatePassword('')).toBe('Password tidak boleh kosong.');
    expect(validatePassword('12345')).toBe('Password minimal 6 karakter.');
    expect(validatePassword('123456')).toBeNull();
  });

  it('translateAuthError menerjemahkan error umum ke Bahasa Indonesia', () => {
    expect(translateAuthError('Invalid login credentials')).toContain(
      'Email atau password salah'
    );
    expect(translateAuthError('Email not confirmed')).toContain(
      'belum diverifikasi'
    );
    expect(translateAuthError('User already registered')).toContain(
      'sudah terdaftar'
    );
    expect(translateAuthError('rate limit exceeded')).toContain(
      'Terlalu banyak percobaan'
    );
  });

  it('translateAuthError punya pesan default', () => {
    expect(translateAuthError(undefined)).toBe(
      'Terjadi kesalahan autentikasi. Silakan coba lagi.'
    );
    expect(translateAuthError('')).toBe(
      'Terjadi kesalahan autentikasi. Silakan coba lagi.'
    );
  });
});
