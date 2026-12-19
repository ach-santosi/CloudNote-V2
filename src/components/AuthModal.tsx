import React, { useEffect, useState } from 'react';
import type { User } from '@supabase/supabase-js';
import { supabase, isSupabaseConfigured } from '../lib/supabase';
import { translateAuthError, validateEmail, validatePassword } from '../utils/auth';

interface AuthModalProps {
  isOpen: boolean;
  onClose: () => void;
  user: User | null;
  isRecoveryMode: boolean;
  onRecoveryDone: () => void;
  onLogout: () => Promise<boolean>;
}

type AuthView = 'login' | 'signup' | 'forgot' | 'update-password' | 'account';

export const AuthModal: React.FC<AuthModalProps> = ({
  isOpen,
  onClose,
  user,
  isRecoveryMode,
  onRecoveryDone,
  onLogout,
}) => {
  const [view, setView] = useState<AuthView>('login');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  useEffect(() => {
    if (!isOpen) return;

    setError('');
    setSuccess('');
    setPassword('');
    setConfirmPassword('');
    setShowPassword(false);

    if (isRecoveryMode) {
      setView('update-password');
    } else if (user) {
      setView('account');
      setEmail(user.email || '');
    } else {
      setView('login');
      setEmail('');
    }
  }, [isOpen, isRecoveryMode, user]);

  if (!isOpen) return null;

  const resetMessages = () => {
    setError('');
    setSuccess('');
  };

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    resetMessages();

    if (!supabase) {
      setError('Supabase belum dikonfigurasi.');
      return;
    }
    if (!validateEmail(email)) {
      setError('Format email tidak valid.');
      return;
    }
    if (!password) {
      setError('Password tidak boleh kosong.');
      return;
    }

    setLoading(true);
    try {
      const { error: err } = await supabase.auth.signInWithPassword({
        email: email.trim(),
        password,
      });
      if (err) throw err;
      onClose();
    } catch (e: unknown) {
      setError(translateAuthError(e instanceof Error ? e.message : String(e)));
    } finally {
      setLoading(false);
    }
  };

  const handleSignup = async (e: React.FormEvent) => {
    e.preventDefault();
    resetMessages();

    if (!supabase) {
      setError('Supabase belum dikonfigurasi.');
      return;
    }
    if (!validateEmail(email)) {
      setError('Format email tidak valid.');
      return;
    }
    const passErr = validatePassword(password);
    if (passErr) {
      setError(passErr);
      return;
    }
    if (password !== confirmPassword) {
      setError('Konfirmasi password tidak cocok.');
      return;
    }

    setLoading(true);
    try {
      const { data, error: err } = await supabase.auth.signUp({
        email: email.trim(),
        password,
        options: {
          emailRedirectTo: `${window.location.origin}${window.location.pathname}`,
        },
      });
      if (err) throw err;

      if (data.session) {
        onClose();
      } else {
        setSuccess(
          'Pendaftaran berhasil. Silakan cek email Anda untuk memverifikasi akun, lalu login.'
        );
        setView('login');
        setPassword('');
        setConfirmPassword('');
      }
    } catch (e: unknown) {
      setError(translateAuthError(e instanceof Error ? e.message : String(e)));
    } finally {
      setLoading(false);
    }
  };

  const handleForgot = async (e: React.FormEvent) => {
    e.preventDefault();
    resetMessages();

    if (!supabase) {
      setError('Supabase belum dikonfigurasi.');
      return;
    }
    if (!validateEmail(email)) {
      setError('Format email tidak valid.');
      return;
    }

    setLoading(true);
    try {
      const redirectUrl = `${window.location.origin}${window.location.pathname}?recovery=1`;
      const { error: err } = await supabase.auth.resetPasswordForEmail(
        email.trim(),
        { redirectTo: redirectUrl }
      );
      if (err) throw err;
      setSuccess(
        'Link reset password sudah dikirim ke email Anda. Buka link tersebut untuk membuat password baru.'
      );
    } catch (e: unknown) {
      setError(translateAuthError(e instanceof Error ? e.message : String(e)));
    } finally {
      setLoading(false);
    }
  };

  const handleUpdatePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    resetMessages();

    if (!supabase) {
      setError('Supabase belum dikonfigurasi.');
      return;
    }
    const passErr = validatePassword(password);
    if (passErr) {
      setError(passErr);
      return;
    }
    if (password !== confirmPassword) {
      setError('Konfirmasi password baru tidak cocok.');
      return;
    }

    setLoading(true);
    try {
      const { error: err } = await supabase.auth.updateUser({ password });
      if (err) throw err;

      setPassword('');
      setConfirmPassword('');
      setSuccess('Password berhasil diperbarui.');

      if (isRecoveryMode) {
        onRecoveryDone();
        onClose();
      } else {
        setView('account');
      }
    } catch (e: unknown) {
      setError(translateAuthError(e instanceof Error ? e.message : String(e)));
    } finally {
      setLoading(false);
    }
  };

  const handleResendVerification = async () => {
    resetMessages();
    if (!supabase || !user?.email) return;

    setLoading(true);
    try {
      const { error: err } = await supabase.auth.resend({
        type: 'signup',
        email: user.email,
        options: {
          emailRedirectTo: `${window.location.origin}${window.location.pathname}`,
        },
      });
      if (err) throw err;
      setSuccess('Email verifikasi telah dikirim ulang. Cek kotak masuk Anda.');
    } catch (e: unknown) {
      setError(translateAuthError(e instanceof Error ? e.message : String(e)));
    } finally {
      setLoading(false);
    }
  };

  const handleLogoutFromModal = async () => {
    resetMessages();
    setLoading(true);
    try {
      const loggedOut = await onLogout();
      if (loggedOut) onClose();
    } catch (e: unknown) {
      setError(translateAuthError(e instanceof Error ? e.message : String(e)));
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="fixed inset-0 z-[70] flex items-center justify-center bg-slate-950/55 p-3 backdrop-blur-[3px]">
      <div className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-5 text-slate-900 shadow-2xl dark:border-white/[0.09] dark:bg-[#171B22] dark:text-slate-100 sm:p-6 max-h-[92dvh] overflow-y-auto">
        <div className="flex items-center justify-between mb-3">
          <h2 className="text-base font-semibold">
            {view === 'login' && 'Masuk ke CloudNote'}
            {view === 'signup' && 'Daftar Akun'}
            {view === 'forgot' && 'Lupa Password'}
            {view === 'update-password' && 'Atur Password Baru'}
            {view === 'account' && 'Akun Saya'}
          </h2>
          <button
            type="button"
            onClick={onClose}
            className="flex h-9 w-9 items-center justify-center rounded-xl text-slate-500 hover:bg-slate-100 dark:text-slate-400 dark:hover:bg-white/[0.07]"
          >
            ×
          </button>
        </div>

        {!isSupabaseConfigured && (
          <div className="mb-3 rounded-lg border border-amber-600/60 bg-amber-950/60 p-2.5 text-xs text-amber-200">
            Supabase belum dikonfigurasi. Mode tamu tetap bisa digunakan.
          </div>
        )}

        {error && (
          <div className="mb-3 rounded-lg border border-red-600/60 bg-red-950/70 p-2.5 text-xs text-red-200">
            {error}
          </div>
        )}

        {success && (
          <div className="mb-3 rounded-lg border border-emerald-600/60 bg-emerald-950/70 p-2.5 text-xs text-emerald-200">
            {success}
          </div>
        )}

        {view === 'login' && (
          <form onSubmit={handleLogin} className="space-y-3">
            <div>
              <label className="block text-xs text-slate-400 mb-1">Email</label>
              <input
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                autoComplete="email"
                placeholder="nama@email.com"
                className="w-full rounded-lg border border-slate-200 bg-slate-50 dark:border-white/[0.09] dark:bg-[#10141B] px-3 py-2 text-sm outline-none focus:border-blue-500"
              />
            </div>

            <div>
              <label className="block text-xs text-slate-400 mb-1">Password</label>
              <div className="relative">
                <input
                  type={showPassword ? 'text' : 'password'}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  autoComplete="current-password"
                  placeholder="Password"
                  className="w-full rounded-lg border border-slate-200 bg-slate-50 dark:border-white/[0.09] dark:bg-[#10141B] px-3 py-2 pr-16 text-sm outline-none focus:border-blue-500"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((s) => !s)}
                  className="absolute right-2 top-1/2 -translate-y-1/2 text-xs text-slate-400 hover:text-slate-200"
                >
                  {showPassword ? 'Sembunyi' : 'Lihat'}
                </button>
              </div>
            </div>

            <button
              type="submit"
              disabled={loading || !isSupabaseConfigured}
              className="w-full rounded-xl bg-blue-600 hover:bg-blue-500 disabled:opacity-50 py-2 text-sm font-medium text-white"
            >
              {loading ? 'Memproses...' : 'Masuk'}
            </button>

            <div className="flex items-center justify-between text-xs pt-1">
              <button
                type="button"
                onClick={() => {
                  resetMessages();
                  setView('forgot');
                }}
                className="text-slate-400 hover:text-slate-200"
              >
                Lupa password?
              </button>
              <button
                type="button"
                onClick={() => {
                  resetMessages();
                  setView('signup');
                }}
                className="text-blue-400 hover:text-blue-300 font-medium"
              >
                Buat akun baru
              </button>
            </div>
          </form>
        )}

        {view === 'signup' && (
          <form onSubmit={handleSignup} className="space-y-3">
            <div>
              <label className="block text-xs text-slate-400 mb-1">Email</label>
              <input
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                autoComplete="email"
                placeholder="nama@email.com"
                className="w-full rounded-lg border border-slate-200 bg-slate-50 dark:border-white/[0.09] dark:bg-[#10141B] px-3 py-2 text-sm outline-none focus:border-blue-500"
              />
            </div>

            <div>
              <label className="block text-xs text-slate-400 mb-1">Password (min. 6)</label>
              <input
                type={showPassword ? 'text' : 'password'}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                autoComplete="new-password"
                placeholder="Password"
                className="w-full rounded-lg border border-slate-200 bg-slate-50 dark:border-white/[0.09] dark:bg-[#10141B] px-3 py-2 text-sm outline-none focus:border-blue-500"
              />
            </div>

            <div>
              <label className="block text-xs text-slate-400 mb-1">Konfirmasi Password</label>
              <input
                type={showPassword ? 'text' : 'password'}
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                autoComplete="new-password"
                placeholder="Ulangi password"
                className="w-full rounded-lg border border-slate-200 bg-slate-50 dark:border-white/[0.09] dark:bg-[#10141B] px-3 py-2 text-sm outline-none focus:border-blue-500"
              />
            </div>

            <button
              type="submit"
              disabled={loading || !isSupabaseConfigured}
              className="w-full rounded-xl bg-blue-600 hover:bg-blue-500 disabled:opacity-50 py-2 text-sm font-medium text-white"
            >
              {loading ? 'Memproses...' : 'Daftar'}
            </button>

            <div className="text-center text-xs pt-1">
              <button
                type="button"
                onClick={() => {
                  resetMessages();
                  setView('login');
                }}
                className="text-slate-400 hover:text-slate-200"
              >
                Sudah punya akun? Masuk
              </button>
            </div>
          </form>
        )}

        {view === 'forgot' && (
          <form onSubmit={handleForgot} className="space-y-3">
            <p className="text-xs text-slate-400">
              Masukkan email akun Anda. Kami akan mengirim link untuk mengatur ulang password.
            </p>

            <div>
              <label className="block text-xs text-slate-400 mb-1">Email</label>
              <input
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                autoComplete="email"
                placeholder="nama@email.com"
                className="w-full rounded-lg border border-slate-200 bg-slate-50 dark:border-white/[0.09] dark:bg-[#10141B] px-3 py-2 text-sm outline-none focus:border-blue-500"
              />
            </div>

            <button
              type="submit"
              disabled={loading || !isSupabaseConfigured}
              className="w-full rounded-xl bg-blue-600 hover:bg-blue-500 disabled:opacity-50 py-2 text-sm font-medium text-white"
            >
              {loading ? 'Mengirim...' : 'Kirim Link Reset'}
            </button>

            <div className="text-center text-xs pt-1">
              <button
                type="button"
                onClick={() => {
                  resetMessages();
                  setView('login');
                }}
                className="text-slate-400 hover:text-slate-200"
              >
                Kembali ke Login
              </button>
            </div>
          </form>
        )}

        {view === 'update-password' && (
          <form onSubmit={handleUpdatePassword} className="space-y-3">
            <p className="text-xs text-slate-400">
              Masukkan password baru untuk akun Anda.
            </p>

            <div>
              <label className="block text-xs text-slate-400 mb-1">Password Baru (min. 6)</label>
              <input
                type={showPassword ? 'text' : 'password'}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                autoComplete="new-password"
                placeholder="Password baru"
                className="w-full rounded-lg border border-slate-200 bg-slate-50 dark:border-white/[0.09] dark:bg-[#10141B] px-3 py-2 text-sm outline-none focus:border-blue-500"
              />
            </div>

            <div>
              <label className="block text-xs text-slate-400 mb-1">Konfirmasi Password Baru</label>
              <input
                type={showPassword ? 'text' : 'password'}
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                autoComplete="new-password"
                placeholder="Ulangi password baru"
                className="w-full rounded-lg border border-slate-200 bg-slate-50 dark:border-white/[0.09] dark:bg-[#10141B] px-3 py-2 text-sm outline-none focus:border-blue-500"
              />
            </div>

            <button
              type="submit"
              disabled={loading || !isSupabaseConfigured}
              className="w-full rounded-xl bg-blue-600 hover:bg-blue-500 disabled:opacity-50 py-2 text-sm font-medium text-white"
            >
              {loading ? 'Menyimpan...' : 'Simpan Password Baru'}
            </button>

            {!isRecoveryMode && (
              <div className="text-center text-xs pt-1">
                <button
                  type="button"
                  onClick={() => {
                    resetMessages();
                    setView('account');
                  }}
                  className="text-slate-400 hover:text-slate-200"
                >
                  Batal
                </button>
              </div>
            )}
          </form>
        )}

        {view === 'account' && user && (
          <div className="space-y-3">
            <div className="rounded-lg border border-slate-200 bg-slate-50 dark:border-white/[0.09] dark:bg-[#10141B] p-3 text-xs space-y-1">
              <div>
                <span className="text-slate-400">Email:</span>{' '}
                <span className="font-mono break-all">{user.email}</span>
              </div>
              <div>
                <span className="text-slate-400">Status email:</span>{' '}
                <span
                  className={
                    user.email_confirmed_at ? 'text-emerald-400' : 'text-amber-400'
                  }
                >
                  {user.email_confirmed_at ? 'Terverifikasi' : 'Belum diverifikasi'}
                </span>
              </div>
            </div>

            {!user.email_confirmed_at && (
              <button
                type="button"
                onClick={handleResendVerification}
                disabled={loading}
                className="w-full rounded-lg bg-amber-600 hover:bg-amber-500 disabled:opacity-50 py-2 text-sm font-medium text-white"
              >
                {loading ? 'Mengirim...' : 'Kirim Ulang Email Verifikasi'}
              </button>
            )}

            <button
              type="button"
              onClick={() => {
                resetMessages();
                setView('update-password');
              }}
              className="w-full rounded-lg bg-slate-800 hover:bg-slate-700 py-2 text-sm"
            >
              Ubah Password
            </button>

            <button
              type="button"
              onClick={handleLogoutFromModal}
              disabled={loading}
              className="w-full rounded-lg bg-red-600/80 hover:bg-red-600 disabled:opacity-50 py-2 text-sm font-medium text-white"
            >
              {loading ? 'Keluar...' : 'Logout'}
            </button>
          </div>
        )}
      </div>
    </div>
  );
};
