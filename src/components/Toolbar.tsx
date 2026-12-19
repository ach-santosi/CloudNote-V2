import { useEffect, useRef, useState, type ChangeEvent } from 'react';
import {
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
  WrapText,
  ZoomIn,
  ZoomOut,
  MoreHorizontal,
  Trash2,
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
  trashCount?: number;
  onOpenTrash?: () => void;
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
  trashCount = 0,
  onOpenTrash = () => {},
}: ToolbarProps) {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const moreRef = useRef<HTMLDivElement>(null);
  const [moreOpen, setMoreOpen] = useState(false);

  useEffect(() => {
    if (!moreOpen) return;
    const onPointer = (event: MouseEvent) => {
      if (!moreRef.current?.contains(event.target as Node)) setMoreOpen(false);
    };
    window.addEventListener('mousedown', onPointer);
    return () => window.removeEventListener('mousedown', onPointer);
  }, [moreOpen]);

  const handleOpenClick = () => {
    if (canUseDirectFile) onOpenFileDirect();
    else fileInputRef.current?.click();
  };

  const handleFileChange = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) onImportFile(file);
    e.target.value = '';
  };

  const closeMore = () => setMoreOpen(false);

  return (
    <header className="relative z-50 flex min-h-14 items-center gap-1 border-b border-slate-200/80 bg-white/90 px-2.5 backdrop-blur dark:border-white/[0.07] dark:bg-[#0d1117]/90 sm:px-4">
      <input ref={fileInputRef} type="file" onChange={handleFileChange} className="hidden" />

      <span className="px-2 text-[13px] font-medium tracking-tight">CloudNote</span>

      <button type="button" onClick={onNewTab} className="icon-btn" title="Tab baru">
        <FilePlus2 className="h-4 w-4" strokeWidth={1.5} />
      </button>
      <button type="button" onClick={handleOpenClick} className="icon-btn" title="Buka file">
        <FolderOpen className="h-4 w-4" strokeWidth={1.5} />
      </button>
      {canUseDirectFile && (
        <button
          type="button"
          onClick={onSaveDirect}
          data-on={activeTabIsDirectFile ? 'true' : 'false'}
          className="icon-btn"
          title="Simpan"
        >
          <Save className="h-4 w-4" strokeWidth={1.5} />
        </button>
      )}

      <div className="mx-1 hidden h-4 w-px bg-black/10 dark:bg-white/10 md:block" />

      <button type="button" onClick={onUndo} className="icon-btn hidden md:inline-flex" title="Undo">
        <Undo2 className="h-4 w-4" strokeWidth={1.5} />
      </button>
      <button type="button" onClick={onRedo} className="icon-btn hidden md:inline-flex" title="Redo">
        <Redo2 className="h-4 w-4" strokeWidth={1.5} />
      </button>
      <button type="button" onClick={onOpenSearch} className="icon-btn" title="Cari">
        <Search className="h-4 w-4" strokeWidth={1.5} />
      </button>

      <div className="mx-1 hidden h-4 w-px bg-black/10 dark:bg-white/10 lg:block" />

      <button
        type="button"
        onClick={onToggleWordWrap}
        data-on={wordWrap ? 'true' : 'false'}
        className="icon-btn hidden lg:inline-flex"
        title="Word wrap"
      >
        <WrapText className="h-4 w-4" strokeWidth={1.5} />
      </button>
      <div className="hidden items-center lg:flex">
        <button type="button" onClick={onZoomOut} className="icon-btn" title="Perkecil">
          <ZoomOut className="h-4 w-4" strokeWidth={1.5} />
        </button>
        <span className="w-8 text-center text-[11px] text-[#8a8a82]">{fontSize}</span>
        <button type="button" onClick={onZoomIn} className="icon-btn" title="Perbesar">
          <ZoomIn className="h-4 w-4" strokeWidth={1.5} />
        </button>
      </div>

      <div className="relative md:hidden" ref={moreRef}>
        <button
          type="button"
          className="icon-btn"
          title="Lainnya"
          onClick={() => setMoreOpen((open) => !open)}
        >
          <MoreHorizontal className="h-4 w-4" strokeWidth={1.5} />
        </button>
        {moreOpen && (
          <div className="absolute left-0 top-10 z-40 w-48 rounded-xl border border-black/10 bg-[#fbfbfa] p-1 text-sm shadow-xl dark:border-white/10 dark:bg-[#1b1b19]">
            <button type="button" className="btn-quiet w-full text-left" onClick={() => { onUndo(); closeMore(); }}>Undo</button>
            <button type="button" className="btn-quiet w-full text-left" onClick={() => { onRedo(); closeMore(); }}>Redo</button>
            <button type="button" className="btn-quiet w-full text-left" onClick={() => { onExportFile(); closeMore(); }}>Unduh</button>
            {canShareFile && (
              <button type="button" className="btn-quiet w-full text-left" onClick={() => { onShareFile(); closeMore(); }}>Bagikan</button>
            )}
            <button type="button" className="btn-quiet w-full text-left" onClick={() => { onToggleWordWrap(); closeMore(); }}>
              Wrap {wordWrap ? 'nyala' : 'mati'}
            </button>
            <button type="button" className="btn-quiet w-full text-left" onClick={() => { onTransformCase('lower'); closeMore(); }}>huruf kecil</button>
            <button type="button" className="btn-quiet w-full text-left" onClick={() => { onTransformCase('upper'); closeMore(); }}>HURUF BESAR</button>
            {userEmail && (
              <button type="button" className="btn-quiet w-full text-left" onClick={() => { onLogout(); closeMore(); }}>Keluar</button>
            )}
          </div>
        )}
      </div>

      <button type="button" onClick={onExportFile} className="icon-btn hidden md:inline-flex" title="Unduh">
        <Download className="h-4 w-4" strokeWidth={1.5} />
      </button>
      {canShareFile && (
        <button type="button" onClick={onShareFile} className="icon-btn hidden md:inline-flex" title="Bagikan">
          <Share2 className="h-4 w-4" strokeWidth={1.5} />
        </button>
      )}

      <div className="ml-auto flex items-center">\n        <button type="button" onClick={onOpenTrash} className="icon-btn relative" title="Tempat sampah" aria-label="Tempat sampah">\n          <Trash2 className="h-4 w-4" strokeWidth={1.7} />\n          {trashCount > 0 && <span className="absolute right-2 top-2 h-1.5 w-1.5 rounded-full bg-blue-500" />}\n        </button>
        <button type="button" onClick={onOpenTrash} className="icon-btn relative" title="Sampah">
          <Trash2 className="h-4 w-4" strokeWidth={1.5} />
          {trashCount > 0 && (
            <span className="absolute right-1 top-1 h-1.5 w-1.5 rounded-full bg-[#1c1c1a] dark:bg-[#f3f3ef]" />
          )}
        </button>
        <button type="button" onClick={onToggleTheme} className="icon-btn" title="Ganti tema">
          {theme === 'dark' ? (
            <Sun className="h-4 w-4" strokeWidth={1.5} />
          ) : (
            <Moon className="h-4 w-4" strokeWidth={1.5} />
          )}
        </button>
        <button
          type="button"
          onClick={onOpenAuth}
          className="ml-1 min-h-10 max-w-[9rem] truncate rounded-xl px-3 text-[12px] text-[#5f5f58] hover:bg-black/[0.05] dark:text-[#d4d4cc] dark:hover:bg-white/[0.06]"
          title={userEmail || 'Masuk'}
        >
          {userEmail ? userEmail.split('@')[0] : 'Masuk'}
        </button>
      </div>
    </header>
  );
}
