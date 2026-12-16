export const validateEmail = (email: string): boolean => {
  const trimmed = email.trim();
  if (!trimmed) return false;
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmed);
};

export const validatePassword = (password: string): string | null => {
  if (!password) return 'Password tidak boleh kosong.';
  if (password.length < 6) return 'Password minimal 6 karakter.';
  return null;
};

export const translateAuthError = (raw: string | undefined | null): string => {
  const msg = (raw || '').toLowerCase();

  if (msg.includes('invalid login credentials')) {
    return 'Email atau password salah. Periksa kembali lalu coba lagi.';
  }
  if (msg.includes('email not confirmed')) {
    return 'Email belum diverifikasi. Silakan cek kotak masuk atau kirim ulang email verifikasi.';
  }
  if (msg.includes('user already registered')) {
    return 'Email sudah terdaftar. Silakan gunakan tab Masuk.';
  }
  if (msg.includes('password should be at least')) {
    return 'Password minimal 6 karakter.';
  }
  if (msg.includes('new password should be different')) {
    return 'Password baru harus berbeda dari password lama.';
  }
  if (msg.includes('unable to validate email address')) {
    return 'Format email tidak valid.';
  }
  if (msg.includes('for security purposes, you can only request this after')) {
    return 'Terlalu sering mencoba. Tunggu beberapa detik lalu coba lagi.';
  }
  if (msg.includes('rate limit') || msg.includes('too many requests')) {
    return 'Terlalu banyak percobaan. Tunggu sebentar lalu coba lagi.';
  }
  if (msg.includes('auth session missing') || msg.includes('session expired')) {
    return 'Sesi login sudah berakhir. Silakan login ulang.';
  }
  if (msg.includes('network') || msg.includes('failed to fetch')) {
    return 'Tidak dapat terhubung ke server. Periksa koneksi internet Anda.';
  }
  if (msg.includes('token has expired') || msg.includes('invalid token')) {
    return 'Link reset password sudah kedaluwarsa atau tidak valid. Minta link baru.';
  }

  return raw || 'Terjadi kesalahan autentikasi. Silakan coba lagi.';
};
