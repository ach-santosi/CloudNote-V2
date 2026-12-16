import React from 'react';

interface ImportConfirmModalProps {
  open: boolean;
  fileName: string;
  onConfirm: () => void;
  onCancel: () => void;
}

export const ImportConfirmModal: React.FC<ImportConfirmModalProps> = ({
  open,
  fileName,
  onConfirm,
  onCancel,
}) => {
  if (!open) return null;

  return (
    <div className="fixed inset-0 z-[60] flex items-center justify-center bg-black/60 p-4">
      <div className="w-full max-w-sm rounded-xl border border-slate-700 bg-slate-900 p-4 text-slate-100 shadow-2xl">
        <h2 className="text-base font-semibold mb-2">Tab sudah terbuka</h2>
        <p className="text-sm text-slate-300 mb-4 break-all">
          Tab dengan nama <span className="font-mono text-emerald-400">{fileName}</span>{' '}
          sudah ada dan isinya berbeda. Ganti isi tab yang ada dengan file yang diimpor?
        </p>
        <div className="flex gap-2 justify-end">
          <button
            type="button"
            onClick={onCancel}
            className="px-3 py-1.5 rounded bg-slate-700 hover:bg-slate-600 text-sm"
          >
            Batal
          </button>
          <button
            type="button"
            onClick={onConfirm}
            className="px-3 py-1.5 rounded bg-blue-600 hover:bg-blue-500 text-white text-sm"
          >
            Ganti Isi
          </button>
        </div>
      </div>
    </div>
  );
};
