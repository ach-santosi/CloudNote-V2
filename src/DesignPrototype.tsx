import { useMemo, useRef, useState } from 'react';
import {
  AlertCircle, AlignLeft, Check, CheckCircle2, ChevronDown, Cloud,
  Code2, Copy, Download, FilePlus2, FileText, FolderOpen, Keyboard,
  LogOut, MoreHorizontal, Moon, Plus, Redo2, Search, Settings2,
  Sun, Trash2, Undo2, WifiOff, WrapText, X, ZoomIn, ZoomOut,
} from 'lucide-react';
import './design-prototype.css';

type Note = { id: number; title: string; language: string; content: string; dirty?: boolean };
const initialNotes: Note[] = [
  { id: 1, title: 'Welcome.md', language: 'Markdown', content: '# Welcome to CloudNote\n\nA calm space for your thoughts, notes, and code.\n\n## Today\n- Capture a new idea\n- Keep your work in sync\n- Pick up where you left off\n\n> Your workspace, wherever you are.' },
  { id: 2, title: 'Project-notes.txt', language: 'Plain Text', content: 'Project notes\n\nKeep the important details close.\n\nNext steps:\n1. Review the outline\n2. Share the update\n3. Refine the next iteration' },
  { id: 3, title: 'snippet.ts', language: 'TypeScript', content: 'type Note = {\n  id: string;\n  title: string;\n  content: string;\n  updatedAt: Date;\n};\n\nfunction createNote(title: string): Note {\n  return {\n    id: crypto.randomUUID(),\n    title,\n    content: "",\n    updatedAt: new Date(),\n  };\n}' },
];

export default function DesignPrototype() {
  const [notes, setNotes] = useState(initialNotes);
  const [activeId, setActiveId] = useState(1);
  const [dark, setDark] = useState(true);
  const [searchOpen, setSearchOpen] = useState(false);
  const [trashOpen, setTrashOpen] = useState(false);
  const [moreOpen, setMoreOpen] = useState(false);
  const [accountOpen, setAccountOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [fontSize, setFontSize] = useState(14);
  const [wordWrap, setWordWrap] = useState(true);
  const [online, setOnline] = useState(true);
  const [notice, setNotice] = useState('');
  const [mobileTabsOpen, setMobileTabsOpen] = useState(false);
  const [trash, setTrash] = useState<Note[]>([]);
  const editorRef = useRef<HTMLTextAreaElement>(null);
  const active = notes.find((note) => note.id === activeId) ?? notes[0];
  const lines = active.content.split('\n').length;
  const matches = useMemo(() => notes.filter((note) => (note.title + note.content).toLowerCase().includes(query.toLowerCase())), [notes, query]);

  const announce = (message: string) => { setNotice(message); window.setTimeout(() => setNotice(''), 2400); };
  const updateContent = (content: string) => setNotes((current) => current.map((note) => note.id === activeId ? { ...note, content, dirty: true } : note));
  const insertAtCursor = (value: string) => {
    const editor = editorRef.current;
    if (!editor) return;
    const start = editor.selectionStart;
    const end = editor.selectionEnd;
    updateContent(active.content.slice(0, start) + value + active.content.slice(end));
    requestAnimationFrame(() => {
      editor.focus();
      editor.setSelectionRange(start + value.length, start + value.length);
    });
  };
  const addNote = () => {
    const id = Math.max(0, ...notes.map((note) => note.id), ...trash.map((note) => note.id)) + 1;
    const next = { id, title: `Untitled-${id}.txt`, language: 'Plain Text', content: '', dirty: true };
    setNotes((current) => [...current, next]); setActiveId(id); announce('Tab baru dibuat');
  };
  const closeNote = (id: number) => {
    if (notes.length === 1) { announce('Minimal satu tab harus tetap terbuka'); return; }
    const index = notes.findIndex((note) => note.id === id);
    const next = notes.filter((note) => note.id !== id);
    setNotes(next);
    if (activeId === id) setActiveId(next[Math.max(0, index - 1)].id);
  };
  const renameNote = (note: Note) => {
    const title = window.prompt('Nama dokumen', note.title);
    if (title?.trim()) setNotes((current) => current.map((item) => item.id === note.id ? { ...item, title: title.trim(), dirty: true } : item));
  };
  const duplicateNote = (note: Note) => {
    const id = Math.max(0, ...notes.map((item) => item.id)) + 1;
    setNotes((current) => [...current, { ...note, id, title: note.title.replace(/(\.[^.]+)?$/, ' copy$1'), dirty: true }]);
    setActiveId(id); announce('Dokumen diduplikasi');
  };
  const removeNote = (note: Note) => {
    if (notes.length === 1) { announce('Minimal satu tab harus tetap terbuka'); return; }
    setTrash((current) => [...current, note]); closeNote(note.id); announce('Dipindahkan ke Sampah');
  };
  const savePreview = () => { setNotes((current) => current.map((note) => ({ ...note, dirty: false }))); announce('Pratinjau: semua perubahan ditandai tersimpan'); };
  const openSearch = () => { setSearchOpen(true); setQuery(''); };
  const exportText = () => {
    const blob = new Blob([active.content], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob); const anchor = document.createElement('a');
    anchor.href = url; anchor.download = active.title; anchor.click(); URL.revokeObjectURL(url);
  };

  return (
    <div className={`cn-app ${dark ? 'theme-dark' : 'theme-light'}`}>
      <header className="cn-topbar">
        <div className="cn-brand"><span className="cn-brand-mark"><AlignLeft size={17}/></span><span>CloudNote</span><span className="cn-version">V2</span></div>
        <div className="cn-menu"><button onClick={() => announce('Menu File — aksi pratinjau')}>File</button><button onClick={() => announce('Menu Edit — aksi pratinjau')}>Edit</button><button onClick={() => announce('Menu View — aksi pratinjau')}>View</button></div>
        <div className="cn-toolbar">
          <span className="cn-tool-separator"/>
          <button className="cn-icon-btn" title="New note" onClick={addNote}><FilePlus2/></button>
          <button className="cn-icon-btn" title="Open file" onClick={() => announce('Pemilih file tersedia pada aplikasi utama')}><FolderOpen/></button>
          <button className="cn-icon-btn" title="Save" onClick={savePreview}><Check/></button>
          <span className="cn-tool-separator"/>
          <button className="cn-icon-btn" title="Undo" onClick={() => announce('Undo tersedia di editor utama')}><Undo2/></button>
          <button className="cn-icon-btn" title="Redo" onClick={() => announce('Redo tersedia di editor utama')}><Redo2/></button>
          <button className="cn-icon-btn" title="Find" onClick={openSearch}><Search/></button>
          <span className="cn-tool-separator cn-hide-sm"/>
          <button className={`cn-icon-btn cn-hide-sm ${wordWrap ? 'is-active' : ''}`} title="Word wrap" onClick={() => setWordWrap(!wordWrap)}><WrapText/></button>
          <button className="cn-icon-btn cn-hide-sm" title="Decrease font size" onClick={() => setFontSize((size) => Math.max(10, size - 1))}><ZoomOut/></button>
          <span className="cn-font-size cn-hide-sm">{fontSize}</span>
          <button className="cn-icon-btn cn-hide-sm" title="Increase font size" onClick={() => setFontSize((size) => Math.min(28, size + 1))}><ZoomIn/></button>
        </div>
        <div className="cn-top-actions">
          <button className="cn-sync-pill" onClick={() => setOnline(!online)} title="Toggle preview connection">
            {online ? <Cloud size={14}/> : <WifiOff size={14}/>}<span>{online ? 'All changes saved' : 'Offline'}</span><i className={online ? 'cn-dot online' : 'cn-dot offline'}/>
          </button>
          <button className="cn-icon-btn cn-theme-btn" title="Toggle theme" onClick={() => setDark(!dark)}>{dark ? <Sun/> : <Moon/>}</button>
          <div className="cn-popover-anchor">
            <button className="cn-avatar" onClick={() => setAccountOpen(!accountOpen)}>A</button>
            {accountOpen && <div className="cn-popover cn-account-menu"><strong>Workspace</strong><span className="cn-muted">Guest preview</span><button onClick={() => announce('Pengaturan akun tetap di aplikasi utama')}><Settings2/> Account settings</button><button onClick={() => announce('Mode demo — tidak ada sesi akun')}><LogOut/> Sign out</button></div>}
          </div>
          <button className="cn-icon-btn cn-more-mobile" title="More actions" onClick={() => setMoreOpen(!moreOpen)}><MoreHorizontal/></button>
        </div>
      </header>

      {moreOpen && <div className="cn-mobile-menu"><button onClick={openSearch}><Search/> Find</button><button onClick={exportText}><Download/> Export</button><button onClick={() => setTrashOpen(true)}><Trash2/> Trash</button><button onClick={() => setDark(!dark)}>{dark ? <Sun/> : <Moon/>} Toggle theme</button><button onClick={() => setWordWrap(!wordWrap)}><WrapText/> Word wrap</button></div>}

      <div className="cn-tabbar">
        <div className="cn-tab-scroll">
          {notes.map((note) => <div key={note.id} role="button" tabIndex={0} onClick={() => setActiveId(note.id)} onKeyDown={(event) => event.key === 'Enter' && setActiveId(note.id)} onDoubleClick={() => renameNote(note)} className={`cn-tab ${activeId === note.id ? 'active' : ''}`}>
            <span className="cn-file-icon">{note.language === 'TypeScript' ? <Code2/> : <FileText/>}</span><span className="cn-tab-title">{note.title}</span>{note.dirty && <i className="cn-dirty-dot"/>}
            <button className="cn-tab-close" aria-label={`Close ${note.title}`} onClick={(event) => { event.stopPropagation(); closeNote(note.id); }}><X size={13}/></button>
          </div>)}
        </div>
        <button className="cn-add-tab" title="New tab" onClick={addNote}><Plus size={16}/></button>
        <button className="cn-tab-menu" onClick={() => setMobileTabsOpen(!mobileTabsOpen)}><ChevronDown size={15}/></button>
      </div>
      {mobileTabsOpen && <div className="cn-mobile-tabs">{notes.map((note) => <button key={note.id} onClick={() => { setActiveId(note.id); setMobileTabsOpen(false); }}><FileText size={15}/>{note.title}{note.dirty && <i className="cn-dirty-dot"/>}</button>)}</div>}

      <main className="cn-editor-shell">
        <div className="cn-editor-heading"><div className="cn-breadcrumb"><span>My workspace</span><span className="cn-crumb-slash">/</span><strong>{active.title}</strong></div><div className="cn-doc-actions"><button className="cn-small-action" onClick={() => duplicateNote(active)}><Copy size={14}/><span>Duplicate</span></button><button className="cn-small-action" onClick={exportText}><Download size={14}/><span>Export</span></button><button className="cn-small-action" onClick={() => removeNote(active)} title="Move to trash"><Trash2 size={14}/></button><button className="cn-small-action" onClick={() => renameNote(active)} title="Rename"><MoreHorizontal size={16}/></button></div></div>
        <div className="cn-writing-area">
          <div className="cn-document-meta"><span className="cn-doc-type"><FileText size={13}/>{active.language}</span><span>Edited just now</span></div>
          <textarea ref={editorRef} aria-label="Document editor prototype" spellCheck={false} value={active.content} onChange={(event) => updateContent(event.target.value)} onKeyDown={(event) => { if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 's') { event.preventDefault(); savePreview(); } if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'f') { event.preventDefault(); openSearch(); } }} style={{ fontSize }} className={wordWrap ? 'cn-editor-text wrap' : 'cn-editor-text'} placeholder="Start writing something wonderful..." />
          <div className="cn-editor-hint"><Keyboard size={13}/><span>Tip: Double-click a tab to rename it</span><span className="cn-hint-divider">·</span><span>⌘ S to save</span></div>
        </div>
      </main>

      <div className="cn-mobile-accessory"><button onClick={() => announce('Indent')}>TAB</button><button onClick={() => announce('Undo')}><Undo2/></button><button onClick={() => announce('Redo')}><Redo2/></button><button onClick={openSearch}><Search/></button><button onClick={() => insertAtCursor('{}')} aria-label="Insert braces"><Code2/></button></div>
      <footer className="cn-statusbar"><div className="cn-status-left"><span>Ln {active.content.slice(0, editorRef.current?.selectionStart ?? 0).split('\n').length}, Col {(active.content.slice(0, editorRef.current?.selectionStart ?? 0).split('\n').pop()?.length ?? 0) + 1}</span><span className="cn-status-detail">{lines} lines <b>·</b> {active.content.length.toLocaleString()} characters</span></div><div className="cn-status-right"><span className="cn-status-language">{active.language}</span><span className="cn-encoding">UTF-8</span><span className={`cn-status-sync ${online ? 'good' : 'warn'}`}>{online ? <CheckCircle2 size={13}/> : <AlertCircle size={13}/>}<span>{online ? 'Synced' : 'Offline'}</span></span></div></footer>

      {notice && <div className="cn-toast"><CheckCircle2 size={15}/>{notice}</div>}
      {searchOpen && <div className="cn-overlay" onMouseDown={(event) => event.target === event.currentTarget && setSearchOpen(false)}><section className="cn-search-dialog"><div className="cn-search-input"><Search size={18}/><input autoFocus placeholder="Search notes and content..." value={query} onChange={(event) => setQuery(event.target.value)} onKeyDown={(event) => event.key === 'Escape' && setSearchOpen(false)}/><kbd>ESC</kbd><button onClick={() => setSearchOpen(false)}><X size={17}/></button></div><div className="cn-search-results"><span className="cn-result-label">{query ? `${matches.length} RESULTS` : 'RECENT DOCUMENTS'}</span>{matches.map((note) => <button key={note.id} onClick={() => { setActiveId(note.id); setSearchOpen(false); }}><FileText size={16}/><span><strong>{note.title}</strong><small>{note.language}</small></span><span className="cn-result-enter">↵</span></button>)}{matches.length === 0 && <p>No matching notes found.</p>}</div><div className="cn-search-footer"><span><kbd>↑</kbd><kbd>↓</kbd> to navigate</span><span><kbd>↵</kbd> to open</span></div></section></div>}
      {trashOpen && <div className="cn-overlay" onMouseDown={(event) => event.target === event.currentTarget && setTrashOpen(false)}><section className="cn-modal"><div className="cn-modal-head"><div><h2>Trash</h2><p>Deleted notes in this preview.</p></div><button onClick={() => setTrashOpen(false)}><X size={18}/></button></div><div className="cn-trash-list">{trash.length ? trash.map((note) => <div key={note.id}><FileText size={16}/><span>{note.title}</span><button onClick={() => { setNotes((current) => [...current, note]); setTrash((current) => current.filter((item) => item.id !== note.id)); }}>Restore</button><button onClick={() => setTrash((current) => current.filter((item) => item.id !== note.id))}>Delete</button></div>) : <div className="cn-empty-trash"><Trash2 size={25}/><strong>Trash is empty</strong><span>Deleted notes will appear here.</span></div>}</div><div className="cn-modal-foot"><button className="cn-btn-quiet" onClick={() => setTrashOpen(false)}>Close</button>{trash.length > 0 && <button className="cn-btn-danger" onClick={() => setTrash([])}>Empty trash</button>}</div></section></div>}
      <div className="cn-prototype-label"><span/> INTERACTIVE DESIGN PREVIEW <span className="cn-preview-separator">·</span> No account or cloud data connected</div>
    </div>
  );
}
