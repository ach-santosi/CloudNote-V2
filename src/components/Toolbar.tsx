import { useRef, type ChangeEvent } from 'react';
import {
  FileCode2,
  FilePlus2,
  FolderOpen,
  Save,
  Download,
  Share2,
  Undo2,
  Redo2,
  Search,
  Sun,
  Moon,
  LogIn,
  LogOut,
  WrapText,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import type { ThemeMode } from '../types';

interface ToolbarProps {
  theme: ThemeMode;
  onToggleTheme: () => void;
  wordWrap: boolean;
  onToggleWordWrap: () => void;
  fontSize: number;
  onZoomIn: () => void;
  onZoomOut: () => void;
  onNewTab: () => void;
  onImportFile: (file: File) => void;
  onExportFile: () => void;
  onOpenSearch: () => void;
  onUndo: () => void;
  onRedo: () => void;
  onTransformCase: (type: 'upper' | 'lower' | 'title') => void;
  userEmail: string | null;
  onOpenAuth: () => void;
  onLogout: () => void;
  canUseDirectFile?: boolean;
  activeTabIsDirectFile?: boolean;
  onOpenFileDirect?: () => void;
  onSaveDirect?: () => void;
  canShareFile?: boolean;
  onShareFile?: () => void;
}

export function Toolbar({
  theme,
  onToggleTheme,
  wordWrap,
  onToggleWordWrap,
  fontSize,
  onZoomIn,
  onZoomOut,
  onNewTab,
  onImportFile,
  onExportFile,
  onOpenSearch,
  onUndo,
  onRedo,
  onTransformCase,
  userEmail,
  onOpenAuth,
  onLogout,
  canUseDirectFile = false,
  activeTabIsDirectFile = false,
  onOpenFileDirect = () => {},
  onSaveDirect = () => {},
  canShareFile = false,
  onShareFile = () => {},
}: ToolbarProps) {
  const fileInputRef = useRef<HTMLInputElement>(null);

  const handleOpenClick = () => {
    if (canUseDirectFile) {
      onOpenFileDirect();
    } else {
      fileInputRef.current?.click();
    }
  };

  const handleFileChange = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      onImportFile(file);
    }
    e.target.value = '';
  };

  return (
    <header className="flex items-center gap-1 sm:gap-1.5 px-2 py-1.5 border-b border-slate-200 dark:border-slate-800 bg-slate-50/90 dark:bg-[#161B22] text-slate-700 dark:text-slate-200 overflow-x-auto">
      <input
        ref={fileInputRef}
        type="file"
        onChange={handleFileChange}
        className="hidden"
      />

      <div
        className="flex items-center justify-center w-8 h-8 rounded-lg bg-blue-600 text-white shrink-0"
        title="CloudPad++"
      >
        <FileCode2 className="w-4 h-4" />
      </div>

      <button
        type="button"
        onClick={onNewTab}
        className="p-2 rounded-lg hover:bg-slate-200 dark:hover:bg-slate-800 shrink-0"
        title="Tab Baru"
      >
        <FilePlus2 className="w-4 h-4" />
      </button>

      <button
        type="button"
        onClick={handleOpenClick}
        className="p-2 rounded-lg hover:bg-slate-200 dark:hover:bg-slate-800 shrink-0"
        title={
          canUseDirectFile
            ? 'Buka File Lokal Langsung (bisa disimpan balik)'
            : 'Import File'
        }
      >
        <FolderOpen className="w-4 h-4" />
      </button>

      {canUseDirectFile && (
        <button
          type="button"
          onClick={onSaveDirect}
          className={`p-2 rounded-lg shrink-0 transition-colors ${
            activeTabIsDirectFile
              ? 'bg-emerald-600 text-white hover:bg-emerald-500'
              : 'hover:bg-slate-200 dark:hover:bg-slate-800'
          }`}
          title={
            activeTabIsDirectFile
              ? 'Simpan Langsung ke File (Ctrl+S / Cmd+S)'
              : 'Simpan ke File (Ctrl+S / Cmd+S)'
          }
        >
          <Save className="w-4 h-4" />
        </button>
      )}

      {canShareFile && (
        <button
          type="button"
          onClick={onShareFile}
          className="p-2 rounded-lg hover:bg-slate-200 dark:hover:bg-slate-800 shrink-0"
          title="Bagikan / Simpan ke Files"
        >
          <Share2 className="w-4 h-4" />
        </button>
      )}

      <button
        type="button"
        onClick={onExportFile}
        className="p-2 rounded-lg hover:bg-slate-200 dark:hover:bg-slate-800 shrink-0"
        title="Download / Export File"
      >
        <Download className="w-4 h-4" />
      </button>

      <div className="w-px h-5 bg-slate-300 dark:bg-slate-700 mx-0.5 shrink-0" />

      <button
        type="button"
        onClick={onUndo}
        className="p-2 rounded-lg hover:bg-slate-200 dark:hover:bg-slate-800 shrink-0"
        title="Undo"
      >
        <Undo2 className="w-4 h-4" />
      </button>

      <button
        type="button"
        onClick={onRedo}
        className="p-2 rounded-lg hover:bg-slate-200 dark:hover:bg-slate-800 shrink-0"
        title="Redo"
      >
        <Redo2 className="w-4 h-4" />
      </button>

      <button
        type="button"
        onClick={onOpenSearch}
        className="p-2 rounded-lg hover:bg-slate-200 dark:hover:bg-slate-800 shrink-0"
        title="Cari & Ganti"
      >
        <Search className="w-4 h-4" />
      </button>

      <div className="hidden sm:flex items-center gap-0.5 shrink-0">
        <button
          type="button"
          onClick={() => onTransformCase('upper')}
          className="px-1.5 py-1 text-[11px] font-mono rounded hover:bg-slate-200 dark:hover:bg-slate-800"
          title="UPPERCASE"
        >
          AA
        </button>
        <button
          type="button"
          onClick={() => onTransformCase('lower')}
          className="px-1.5 py-1 text-[11px] font-mono rounded hover:bg-slate-200 dark:hover:bg-slate-800"
          title="lowercase"
        >
          aa
        </button>
        <button
          type="button"
          onClick={() => onTransformCase('title')}
          className="px-1.5 py-1 text-[11px] font-mono rounded hover:bg-slate-200 dark:hover:bg-slate-800"
          title="Title Case"
        >
          Aa
        </button>
      </div>

      <button
        type="button"
        onClick={onToggleWordWrap}
        className={`hidden md:inline-flex p-2 rounded-lg shrink-0 ${
          wordWrap
            ? 'bg-blue-600/20 text-blue-500 dark:text-blue-400'
            : 'hover:bg-slate-200 dark:hover:bg-slate-800'
        }`}
        title="Word Wrap"
      >
        <WrapText className="w-4 h-4" />
      </button>

      <div className="hidden md:flex items-center gap-0.5 shrink-0">
        <button
          type="button"
          onClick={onZoomOut}
          className="p-1.5 rounded hover:bg-slate-200 dark:hover:bg-slate-800"
          title="Perkecil teks"
        >
          <ZoomOut className="w-3.5 h-3.5" />
        </button>
        <span className="text-[11px] w-9 text-center select-none opacity-80">
          {fontSize}px
        </span>
        <button
          type="button"
          onClick={onZoomIn}
          className="p-1.5 rounded hover:bg-slate-200 dark:hover:bg-slate-800"
          title="Perbesar teks"
        >
          <ZoomIn className="w-3.5 h-3.5" />
        </button>
      </div>

      <button
        type="button"
        onClick={onToggleTheme}
        className="p-2 rounded-lg hover:bg-slate-200 dark:hover:bg-slate-800 shrink-0"
        title={theme === 'dark' ? 'Mode Terang' : 'Mode Gelap'}
      >
        {theme === 'dark' ? (
          <Sun className="w-4 h-4" />
        ) : (
          <Moon className="w-4 h-4" />
        )}
      </button>

      <div className="ml-auto shrink-0">
        {userEmail ? (
          <button
            type="button"
            onClick={onLogout}
            className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-slate-200 dark:bg-slate-800 hover:bg-red-600/80 hover:text-white text-xs"
            title={`Logout (${userEmail})`}
          >
            <LogOut className="w-4 h-4" />
            <span className="max-w-[100px] truncate hidden sm:inline">
              {userEmail}
            </span>
          </button>
        ) : (
          <button
            type="button"
            onClick={onOpenAuth}
            className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-500 text-white text-xs font-medium"
            title="Login untuk sinkronisasi cloud"
          >
            <LogIn className="w-4 h-4" />
            <span>Sync Login</span>
          </button>
        )}
      </div>
    </header>
  );
}
