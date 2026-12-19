import React from 'react';
import { CheckCircle2, RefreshCw, WifiOff, HardDrive, AlertCircle } from 'lucide-react';
import { LanguageId, SyncStatus } from '../types';
import { LANGUAGE_OPTIONS } from '../utils/languages';

interface StatusBarProps {
  line: number;
  col: number;
  selectedChars: number;
  totalLines: number;
  totalChars: number;
  language: LanguageId;
  onChangeLanguage: (lang: LanguageId) => void;
  syncStatus: SyncStatus;
}

export const StatusBar: React.FC<StatusBarProps> = ({
  line, col, selectedChars, totalLines, totalChars, language, onChangeLanguage, syncStatus,
}) => {
  const sync = (() => {
    switch (syncStatus) {
      case 'synced': return { icon: <CheckCircle2 className="h-3.5 w-3.5" />, label: 'Tersimpan', tone: 'text-emerald-600 dark:text-emerald-400' };
      case 'syncing': return { icon: <RefreshCw className="h-3.5 w-3.5 animate-spin" />, label: 'Menyinkronkan', tone: 'text-blue-600 dark:text-blue-400' };
      case 'offline': return { icon: <WifiOff className="h-3.5 w-3.5" />, label: 'Offline', tone: 'text-amber-600 dark:text-amber-400' };
      case 'error': return { icon: <AlertCircle className="h-3.5 w-3.5" />, label: 'Gagal sinkron', tone: 'text-rose-600 dark:text-rose-400' };
      default: return { icon: <HardDrive className="h-3.5 w-3.5" />, label: 'Lokal', tone: 'text-slate-500 dark:text-slate-400' };
    }
  })();

  return (
    <footer className="flex min-h-9 items-center justify-between gap-3 border-t border-slate-200/80 bg-white/80 px-3 text-[11px] text-slate-500 select-none dark:border-white/[0.07] dark:bg-[#111820] dark:text-slate-400 sm:px-4">
      <div className="flex min-w-0 items-center gap-3 overflow-x-auto no-scrollbar">
        <span className="shrink-0 tabular-nums">Ln {line}, Col {col}</span>
        {selectedChars > 0 && <span className="shrink-0 text-blue-600 dark:text-blue-400">{selectedChars} dipilih</span>}
        <span className="hidden shrink-0 md:inline">{totalLines} baris · {totalChars.toLocaleString('id-ID')} karakter</span>
      </div>
      <div className="flex shrink-0 items-center gap-3">
        <select value={language} onChange={(e) => onChangeLanguage(e.target.value as LanguageId)} aria-label="Bahasa dokumen" className="max-w-[125px] cursor-pointer rounded-lg bg-transparent py-1 text-[11px] text-slate-600 outline-none dark:text-slate-300">
          {LANGUAGE_OPTIONS.map((opt) => <option key={opt.id} value={opt.id} className="bg-white text-slate-900 dark:bg-[#171B22] dark:text-slate-100">{opt.label}</option>)}
        </select>
        <span className="hidden md:inline">UTF-8</span>
        <span className={`flex items-center gap-1.5 whitespace-nowrap ${sync.tone}`}>{sync.icon}<span className="hidden sm:inline">{sync.label}</span></span>
      </div>
    </footer>
  );
};
