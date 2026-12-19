import React, { useEffect, useState } from 'react';
import type { NoteTab } from '../types';

interface TrashModalProps {
  open: boolean;
  onClose: () => void;
  trashedTabs: NoteTab[];
  isOnline: boolean;
  isLoggedIn: boolean;
  onRefresh: () => void;
  onRestore: (tab: NoteTab) => void;
  onDeletePermanently: (id: string) => void;
  onEmptyTrash: () => void;
}

const RETENTION_DAYS = 30;

const getDaysRemaining = (deletedAt?: string | null): number | null => {
  if (!deletedAt) return null;
  const deletedTime = new Date(deletedAt).getTime();
  if (Number.isNaN(deletedTime)) return null;
  const expireTime = deletedTime + RETENTION_DAYS * 24 * 60 * 60 * 1000;
  const diff = expireTime - Date.now();
  if (diff <= 0) return 0;
  return Math.ceil(diff / (24 * 60 * 60 * 1000));
};

const formatDeletedAt = (deletedAt?: string | null): string => {
  if (!deletedAt) return '-';
  const d = new Date(deletedAt);
  if (Number.isNaN(d.getTime())) return '-';
  try {
    return d.toLocaleString('id-ID', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });
  } catch {
    return d.toISOString();
  }
};

export const TrashModal: React.FC<TrashModalProps> = ({
  open,
  onClose,
  trashedTabs,
  isOnline,
  isLoggedIn,
  onRefresh,
  onRestore,
  onDeletePermanently,
  onEmptyTrash,
}) => {
  const [confirmEmpty, setConfirmEmpty] = useState(false);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [notice, setNotice] = useState('');

  useEffect(() => {
    if (!open) return;
    setConfirmEmpty(false);
    setConfirmDeleteId(null);
    setNotice('');
    onRefresh();
  }, [open, onRefresh]);

  if (!open) return null;

  const handleRestore = (tab: NoteTab) => {
    onRestore(tab);
    setNotice(`Tab "${tab.title}" dipulihkan.`);
    setConfirmDeleteId(null);
  };

  const handleDeleteOne = (tab: NoteTab) => {
    onDeletePermanently(tab.id);
    setNotice(`Tab "${tab.title}" dihapus permanen.`);
    setConfirmDeleteId(null);
  };

  const handleEmpty = () => {
    const count = trashedTabs.length;
    onEmptyTrash();
    setConfirmEmpty(false);
    setNotice(`${count} tab dihapus permanen.`);
  };

  return (
    <div data-testid="trash-modal" className="fixed inset-0 z-[75] flex items-end sm:items-center justify-center bg-slate-950/55 p-3 backdrop-blur-[3px] sm:p-6">
      <div className="w-full max-w-lg rounded-2xl border border-slate-200 bg-white text-slate-900 shadow-2xl dark:border-white/[0.09] dark:bg-[#171B22] dark:text-slate-900 dark:text-slate-100 max-h-[90dvh] flex flex-col overflow-hidden">
        <div className="flex items-center justify-between px-4 py-3 border-b border-slate-200/80 dark:border-white/[0.07]">
          <div>
            <h2 className="text-base font-semibold">
              Tempat Sampah ({trashedTabs.length})
            </h2>
            <p className="text-[11px] text-slate-500 dark:text-slate-400">
              Tab terhapus disimpan otomatis 30 hari sebelum dibersihkan permanen.
            </p>
          </div>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={onRefresh}
              className="px-2 py-1 rounded bg-slate-800 hover:bg-slate-700 text-xs"
              title="Muat ulang daftar"
            >
              Muat Ulang
            </button>
            <button
              type="button"
              data-testid="trash-modal-close"
              onClick={onClose}
              className="px-2 py-1 rounded bg-slate-800 hover:bg-slate-700 text-sm"
            >
              ×
            </button>
          </div>
        </div>

        <div className="flex-1 overflow-y-auto p-4 space-y-3">
          {!isLoggedIn && (
            <div className="rounded-xl border border-slate-200 bg-slate-50 dark:border-white/[0.09] dark:bg-[#10141B] p-3 text-xs text-slate-500 dark:text-slate-400">
              Tempat Sampah menyimpan tab yang dihapus saat Anda login / tersinkron ke cloud.
            </div>
          )}

          {!isOnline && isLoggedIn && (
            <div className="rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs text-amber-800 dark:border-amber-400/20 dark:bg-amber-400/[0.07] dark:text-amber-200">
              Anda sedang offline. Pemulihan dan hapus permanen akan disinkronkan otomatis saat online.
            </div>
          )}

          {notice && (
            <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-xs text-emerald-700 dark:border-emerald-400/20 dark:bg-emerald-400/[0.07] dark:text-emerald-300 flex items-center justify-between gap-2">
              <span className="break-all">{notice}</span>
              <button
                type="button"
                onClick={() => setNotice('')}
                className="px-1.5 py-0.5 rounded bg-emerald-800 hover:bg-emerald-700"
              >
                ×
              </button>
            </div>
          )}

          {trashedTabs.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-slate-300 dark:border-white/[0.12] p-6 text-center text-xs text-slate-500">
              Tempat sampah kosong.
            </div>
          ) : (
            <div className="space-y-2.5">
              {trashedTabs.map((tab) => {
                const daysLeft = getDaysRemaining(tab.deleted_at);
                const isConfirming = confirmDeleteId === tab.id;

                return (
                  <div
                    key={tab.id}
                    data-testid={`trash-item-${tab.id}`}
                    className="rounded-xl border border-slate-200 bg-slate-50 p-4 space-y-3 dark:border-white/[0.08] dark:bg-[#10141B]"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <div className="text-sm font-medium break-all text-slate-900 dark:text-slate-100">
                          {tab.title || 'Tanpa judul'}
                        </div>
                        <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                          Dihapus: {formatDeletedAt(tab.deleted_at)}
                          {daysLeft !== null && (
                            <span className="ml-1 text-amber-400">
                              • sisa {daysLeft} hari
                            </span>
                          )}
                        </div>
                        <div className="text-[11px] text-slate-500 mt-0.5">
                          {tab.language} • {tab.content.length} karakter
                        </div>
                      </div>
                    </div>

                    {!isConfirming ? (
                      <div className="flex gap-2">
                        <button
                          type="button"
                          onClick={() => handleRestore(tab)}
                          className="flex-1 px-3 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-500 text-xs font-medium text-white"
                        >
                          Pulihkan
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteId(tab.id)}
                          className="flex-1 px-3 py-1.5 rounded-lg bg-red-600/80 hover:bg-red-600 text-xs font-medium text-white"
                        >
                          Hapus Permanen
                        </button>
                      </div>
                    ) : (
                      <div className="rounded-lg border border-red-600/70 bg-red-950/70 p-2.5 text-xs space-y-2">
                        <div className="text-red-100">
                          Hapus permanen <b>{tab.title}</b>? Tindakan ini tidak bisa dibatalkan.
                        </div>
                        <div className="flex gap-2 justify-end">
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteId(null)}
                            className="px-2.5 py-1 rounded bg-slate-700 hover:bg-slate-600"
                          >
                            Batal
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDeleteOne(tab)}
                            className="px-2.5 py-1 rounded bg-red-600 hover:bg-red-500 text-white font-semibold"
                          >
                            Ya, Hapus
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {trashedTabs.length > 0 && (
          <div className="border-t border-slate-200/80 p-4 dark:border-white/[0.07] space-y-2">
            {!confirmEmpty ? (
              <button
                type="button"
                onClick={() => setConfirmEmpty(true)}
                className="w-full px-3 py-2 rounded-lg bg-red-600/70 hover:bg-red-600 text-xs font-medium text-white"
              >
                Kosongkan Sampah ({trashedTabs.length})
              </button>
            ) : (
              <div className="rounded-lg border border-red-600/70 bg-red-950/70 p-3 text-xs space-y-2">
                <div className="text-red-100 font-semibold">
                  Yakin menghapus permanen semua {trashedTabs.length} tab di Tempat Sampah?
                </div>
                <div className="flex gap-2 justify-end">
                  <button
                    type="button"
                    onClick={() => setConfirmEmpty(false)}
                    className="px-3 py-1.5 rounded bg-slate-700 hover:bg-slate-600"
                  >
                    Batal
                  </button>
                  <button
                    type="button"
                    onClick={handleEmpty}
                    className="px-3 py-1.5 rounded bg-red-600 hover:bg-red-500 text-white font-semibold"
                  >
                    Ya, Kosongkan
                  </button>
                </div>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
};
