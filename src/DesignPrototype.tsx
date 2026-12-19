import { useMemo, useRef, useState } from 'react';
import {
  AlignLeft, Archive, ArrowDownToLine, ArrowUpRight, Check,
  ChevronDown, CircleHelp, Command, FileCode2, FilePlus2, FileText,
  Folder, Inbox, Layers3, MoreHorizontal, Moon, Code2,
  PanelLeftClose, Plus, Search, Settings2, Sparkles, Sun, Trash2, X,
} from 'lucide-react';
import './design-prototype.css';

type Note = { id: number; title: string; language: string; content: string; dirty?: boolean };
const initialNotes: Note[] = [
  { id: 1, title: 'A quieter way to work', language: 'Markdown', content: '# A quieter way to work\n\nGood ideas rarely arrive in a straight line. Give them a little room.\n\n## A place for everything\n\nKeep the useful details close, without letting the workspace get in the way.\n\n- Collect thoughts as they come\n- Shape them when the time is right\n- Return to the work without starting over\n\n> Make space for what matters.' },
  { id: 2, title: 'Product direction', language: 'Plain Text', content: 'Product direction\n\nA focused workspace for notes, drafts, and small pieces of code.\n\nPrinciples\n\n01 — Calm by default\n02 — Fast when it matters\n03 — Your work stays yours' },
  { id: 3, title: 'note-model.ts', language: 'TypeScript', content: 'type Note = {\n  id: string;\n  title: string;\n  content: string;\n  updatedAt: Date;\n};\n\nfunction createNote(title: string): Note {\n  return {\n    id: crypto.randomUUID(),\n    title,\n    content: "",\n    updatedAt: new Date(),\n  };\n}' },
];
const collections = ['Personal', 'Product ideas', 'Reading list'];
const nextNoteId = (notes: Note[], trash: Note[]) => Math.max(0, ...notes.map((note) => note.id), ...trash.map((note) => note.id)) + 1;

export default function DesignPrototype() {
  const [notes, setNotes] = useState(initialNotes);
  const [activeId, setActiveId] = useState(1);
  const [dark, setDark] = useState(true);
  const [searchOpen, setSearchOpen] = useState(false);
  const [trashOpen, setTrashOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [notice, setNotice] = useState('');
  const [sidebarOpen, setSidebarOpen] = useState(true);
  const [trash, setTrash] = useState<Note[]>([]);
  const [editorMode, setEditorMode] = useState<'auto' | 'writing' | 'code' | 'plain'>('auto');
  const editorRef = useRef<HTMLTextAreaElement>(null);
  const active = notes.find((note) => note.id === activeId) ?? notes[0];
  const detectedMode = /^(typescript|javascript|tsx|jsx|python|java|c\+\+|c#|go|rust|sql|html|css|json|bash|shell)$/i.test(active.language) ? 'code' : active.language.toLowerCase() === 'markdown' ? 'writing' : 'plain';
  const effectiveMode = editorMode === 'auto' ? detectedMode : editorMode;
  const modeLabel = effectiveMode === 'code' ? 'Code editor' : effectiveMode === 'writing' ? 'Writing' : 'Plain text';
  const matches = useMemo(() => notes.filter((note) => (note.title + note.content).toLowerCase().includes(query.toLowerCase())), [notes, query]);
  const announce = (message: string) => { setNotice(message); window.setTimeout(() => setNotice(''), 2200); };
  const updateContent = (content: string) => setNotes((current) => current.map((note) => note.id === activeId ? { ...note, content, dirty: true } : note));
  const addNote = () => {
    const id = nextNoteId(notes, trash);
    const next = { id, title: 'Untitled ' + id, language: 'Plain Text', content: '', dirty: true };
    setNotes((current) => [...current, next]); setActiveId(id); announce('New note created');
  };
  const renameNote = (note: Note) => {
    const title = window.prompt('Rename note', note.title);
    if (title?.trim()) setNotes((current) => current.map((item) => item.id === note.id ? { ...item, title: title.trim(), dirty: true } : item));
  };
  const duplicateNote = (note: Note) => {
    const id = nextNoteId(notes, trash);
    setNotes((current) => [...current, { ...note, id, title: note.title + ' copy', dirty: true }]);
    setActiveId(id); announce('Note duplicated');
  };
  const removeNote = (note: Note) => {
    if (notes.length === 1) { announce('Keep at least one note in your workspace'); return; }
    setTrash((current) => [...current, note]);
    const next = notes.filter((item) => item.id !== note.id);
    setNotes(next);
    if (activeId === note.id) setActiveId(next[0].id);
    announce('Moved to trash');
  };
  const exportText = () => {
    const blob = new Blob([active.content], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob); const anchor = document.createElement('a');
    anchor.href = url; anchor.download = active.title + '.txt'; anchor.click(); URL.revokeObjectURL(url);
  };
  const savePreview = () => { setNotes((current) => current.map((note) => ({ ...note, dirty: false }))); announce('Preview changes marked as saved'); };
  const openSearch = () => { setSearchOpen(true); setQuery(''); };

  return (
    <div className={'cn-app ' + (dark ? 'theme-dark' : 'theme-light')}>
      <aside className={'cn-sidebar ' + (sidebarOpen ? '' : 'collapsed')}>
        <div className="cn-side-brand">
          <span className="cn-brand-glyph"><AlignLeft size={17}/></span>
          <span className="cn-brand-name">cloudnote</span>
          <span className="cn-brand-edition">V2</span>
          <button className="cn-side-collapse" onClick={() => setSidebarOpen(false)} aria-label="Collapse sidebar"><PanelLeftClose size={15}/></button>
        </div>
        <button className="cn-workspace-switch">
          <span className="cn-workspace-avatar">C</span>
          <span><b>CloudNote Studio</b><small>Personal workspace</small></span>
          <ChevronDown size={14}/>
        </button>
        <button className="cn-search-trigger" onClick={openSearch}><Search size={15}/><span>Quick search</span><kbd>⌘ K</kbd></button>
        <div className="cn-side-section">
          <span className="cn-side-label">LIBRARY</span>
          <button className="cn-side-link selected"><Inbox size={15}/>All notes<span className="cn-side-count">{notes.length}</span></button>
          <button className="cn-side-link" onClick={() => announce('Favorites view')}><Sparkles size={15}/>Favorites</button>
          <button className="cn-side-link" onClick={() => setTrashOpen(true)}><Trash2 size={15}/>Recently deleted<span className="cn-side-count">{trash.length || ''}</span></button>
        </div>
        <div className="cn-side-section cn-collection-section">
          <div className="cn-side-label-row"><span className="cn-side-label">COLLECTIONS</span><button onClick={() => announce('Collection creation is a prototype interaction')} aria-label="Add collection"><Plus size={14}/></button></div>
          {collections.map((item, index) => <button className="cn-side-link" key={item} onClick={() => announce(item + ' collection')}><Folder size={15}/>{item}<span className={'cn-collection-dot dot-' + index}/></button>)}
        </div>
        <div className="cn-side-section cn-files-section">
          <div className="cn-side-label-row"><span className="cn-side-label">RECENT DOCUMENTS</span><button onClick={addNote} title="New document" aria-label="New document"><Plus size={14}/></button></div>
          <div className="cn-side-files">{notes.map((note) => <button key={note.id} className={'cn-side-file ' + (activeId === note.id ? 'active' : '')} onClick={() => setActiveId(note.id)}><span className="cn-side-file-icon">{note.language === 'TypeScript' ? <FileCode2 size={14}/> : <FileText size={14}/>}</span><span>{note.title}</span>{note.dirty && <i/>}</button>)}</div>
        </div>
        <div className="cn-sidebar-bottom">
          <button className="cn-side-link" onClick={() => announce('Settings are available in the main app')}><Settings2 size={15}/>Preferences</button>
          <div className="cn-profile-row"><span className="cn-profile-avatar">C</span><span><b>CloudNote preview</b><small>Local demo workspace</small></span><MoreHorizontal size={17}/></div>
        </div>
      </aside>

      {sidebarOpen && <button className="cn-sidebar-backdrop" aria-label="Close sidebar" onClick={() => setSidebarOpen(false)}/>}
      <section className="cn-main">
        <header className="cn-header">
          <div className="cn-header-left">
            <button className="cn-rail-toggle" onClick={() => setSidebarOpen(!sidebarOpen)} title="Toggle sidebar" aria-label="Toggle sidebar"><PanelLeftClose size={16}/></button>
            <span className="cn-header-divider"/>
            <span className="cn-header-context">Personal</span><span className="cn-header-slash">/</span><span className="cn-header-current">{active.title}</span>
          </div>
          <div className="cn-header-actions">
            <span className={'cn-save-state ' + (active.dirty ? 'is-dirty' : '')}><i/>{active.dirty ? 'Not saved' : 'Saved'}</span>
            <button className="cn-header-icon" onClick={() => setDark(!dark)} title="Toggle appearance">{dark ? <Sun size={16}/> : <Moon size={16}/>}</button>
            <button className="cn-header-icon" onClick={() => announce('Help center')} title="Help"><CircleHelp size={16}/></button>
            <button className="cn-new-button" onClick={addNote}><Plus size={15}/><span>New document</span></button>
          </div>
        </header>
        <nav className="cn-tabbar" aria-label="Open documents">
          <div className="cn-tabbar-leading"><span className="cn-tabbar-mark"/></div>
          {notes.map((note) => <button key={note.id} className={'cn-tab ' + (activeId === note.id ? 'active' : '')} onClick={() => setActiveId(note.id)}><span className="cn-tab-icon">{note.language === 'TypeScript' ? <FileCode2 size={14}/> : <FileText size={14}/>}</span><span>{note.title}</span>{note.dirty && <i/>}</button>)}
          <button className="cn-tab-add" onClick={addNote} title="New tab"><Plus size={15}/></button>
        </nav>
        <main className="cn-workspace">
          <div className="cn-editor-column">
            <div className="cn-document-toolbar">
              <div className="cn-document-path"><span>COLLECTIONS</span><span className="cn-path-chevron">/</span><span>PERSONAL</span><span className="cn-path-chevron">/</span><b>{active.title}</b></div>
              <div className="cn-document-menu"><button onClick={() => duplicateNote(active)} title="Duplicate"><FilePlus2 size={15}/></button><button onClick={exportText} title="Export"><ArrowDownToLine size={15}/></button><button onClick={() => renameNote(active)} title="More actions"><MoreHorizontal size={16}/></button></div>
            </div>
            <div className="cn-paper">
              <div className="cn-paper-meta">
                <span className="cn-note-type">{effectiveMode === 'code' ? <Code2 size={13}/> : <FileText size={13}/>} {active.language}</span>
                <span className="cn-meta-separator">/</span><span>{modeLabel}</span><span className="cn-meta-spacer"/>
                <div className="cn-mode-switch" role="group" aria-label="Editor mode">{(['auto','writing','code','plain'] as const).map((mode) => <button key={mode} type="button" className={editorMode === mode ? 'active' : ''} onClick={() => setEditorMode(mode)} aria-pressed={editorMode === mode}>{mode === 'auto' ? 'Auto' : mode === 'writing' ? 'Write' : mode === 'code' ? 'Code' : 'Text'}</button>)}</div>
              </div>
              <input className="cn-title-input" aria-label="Document title" value={active.title} onChange={(event) => setNotes((current) => current.map((note) => note.id === activeId ? { ...note, title: event.target.value, dirty: true } : note))}/>
              <div className="cn-document-subtitle">A quiet space to collect thoughts and make things.</div>
              <textarea ref={editorRef} aria-label={modeLabel + ' editor prototype'} spellCheck={effectiveMode !== 'code'} value={active.content} onChange={(event) => updateContent(event.target.value)} onKeyDown={(event) => { if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 's') { event.preventDefault(); savePreview(); } if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'f') { event.preventDefault(); openSearch(); } }} className={'cn-editor-text ' + (effectiveMode === 'code' ? 'mode-code' : effectiveMode === 'plain' ? 'mode-plain' : 'mode-writing')} placeholder={effectiveMode === 'code' ? 'Write your code...' : 'Start with a thought...'}/>
              <div className="cn-paper-footer"><span><Command size={12}/> <b>S</b> Save</span><span>{effectiveMode === 'code' ? 'UTF-8 · 2 spaces' : effectiveMode === 'writing' ? 'Focused writing' : 'Plain text'}<i className="cn-footer-separator">·</i>{active.dirty ? 'Unsaved' : 'Saved locally'}</span></div>
            </div>
          </div>
          <aside className="cn-inspector">
            <div className="cn-inspector-head"><span>DOCUMENT</span><button onClick={() => announce('Document details')} aria-label="Document options"><MoreHorizontal size={16}/></button></div>
            <div className="cn-inspector-section">
              <div className="cn-inspector-label">INFORMATION</div>
              <div className="cn-detail-row"><span>Type</span><b>{active.language}</b></div>
              <div className="cn-detail-row"><span>Location</span><b>Personal</b></div>
              <div className="cn-detail-row"><span>Status</span><b className={active.dirty ? 'cn-status-unsaved' : 'cn-status-saved'}><i/>{active.dirty ? 'Edited' : 'Saved'}</b></div>
            </div>
            <div className="cn-inspector-section">
              <div className="cn-inspector-label">EDITOR MODE</div>
              <div className="cn-inspector-mode"><span>{effectiveMode === 'code' ? <Code2 size={15}/> : <FileText size={15}/>}</span><div><b>{modeLabel}</b><small>{editorMode === 'auto' ? 'Automatically detected' : 'Selected manually'}</small></div></div>
              <div className="cn-inspector-hint">Choose Auto to let CloudNote adapt the editing experience to your document.</div>
            </div>
            <div className="cn-inspector-section cn-inspector-stats">
              <div className="cn-inspector-label">DOCUMENT STATS</div>
              <div><b>{active.content.trim() ? active.content.trim().split(/\s+/).length : 0}</b><span>Words</span></div>
              <div><b>{active.content.length}</b><span>Characters</span></div>
              <div><b>{active.content.split('\n').length}</b><span>Lines</span></div>
            </div>
            <div className="cn-inspector-bottom"><span className="cn-inspector-lock"><Check size={12}/> Private preview</span><span>Details stay out of your way.</span></div>
          </aside>
        </main>
        <footer className="cn-footer"><div><span className="cn-footer-dot"/>LOCAL PREVIEW<span className="cn-footer-divider">·</span>NOT CONNECTED TO CLOUD</div><div><span>{active.language}</span><span>UTF-8</span><span>{active.content.split('\n').length} lines</span></div></footer>
      </section>

      {notice && <div className="cn-toast"><Check size={14}/>{notice}</div>}
      {searchOpen && <div className="cn-overlay" onMouseDown={(event) => event.target === event.currentTarget && setSearchOpen(false)}><section className="cn-search-dialog"><div className="cn-search-input"><Search size={18}/><input autoFocus placeholder="Search documents..." value={query} onChange={(event) => setQuery(event.target.value)} onKeyDown={(event) => event.key === 'Escape' && setSearchOpen(false)}/><kbd>ESC</kbd><button onClick={() => setSearchOpen(false)}><X size={17}/></button></div><div className="cn-search-results">{matches.map((note) => <button key={note.id} onClick={() => { setActiveId(note.id); setSearchOpen(false); }}><FileText size={16}/><span><strong>{note.title}</strong><small>{note.language}</small></span></button>)}{matches.length === 0 && <p>No matching documents found.</p>}</div></section></div>}
      {trashOpen && <div className="cn-overlay" onMouseDown={(event) => event.target === event.currentTarget && setTrashOpen(false)}><section className="cn-modal"><div className="cn-modal-head"><div><h2>Recently deleted</h2><p>Deleted documents in this local preview.</p></div><button onClick={() => setTrashOpen(false)}><X size={18}/></button></div><div className="cn-trash-list">{trash.length ? trash.map((note) => <div key={note.id}><FileText size={16}/><span>{note.title}</span><button onClick={() => { setNotes((current) => [...current, note]); setTrash((current) => current.filter((item) => item.id !== note.id)); }}>Restore</button><button onClick={() => setTrash((current) => current.filter((item) => item.id !== note.id))}>Delete</button></div>) : <div className="cn-empty-trash"><Archive size={25}/><strong>Nothing here</strong><span>Deleted documents will appear here.</span></div>}</div><div className="cn-modal-foot"><button className="cn-btn-quiet" onClick={() => setTrashOpen(false)}>Close</button>{trash.length > 0 && <button className="cn-btn-danger" onClick={() => setTrash([])}>Empty trash</button>}</div></section></div>}
    </div>
  );
}
