import { useMemo, useState } from 'react';
import {
  AlignLeft, Archive, ArrowDownToLine, Check, ChevronDown, ChevronRight, Clock3, Cloud, Code2,
  Command, FilePlus2, FileText, Folder, FolderOpen, HardDrive, Laptop, Layers, Menu, Moon,
  MoreHorizontal, Plus, Search, Settings2, Star, Sun, Trash2, X,
} from 'lucide-react';
import './design-prototype.css';

type Note = { id: number; title: string; language: string; content: string; dirty?: boolean };
const initialNotes: Note[] = [
  { id: 1, title: 'A quieter way to work', language: 'Markdown', content: '# A quieter way to work\n\nGood ideas rarely arrive in a straight line. Give them a little room.\n\n## A place for everything\n\nKeep the useful details close, without letting the workspace get in the way.\n\n- Collect thoughts as they come\n- Shape them when the time is right\n- Return to the work without starting over\n\n> Make space for what matters.' },
  { id: 2, title: 'Product direction', language: 'Plain Text', content: 'Product direction\n\nA focused workspace for notes, drafts, and small pieces of code.\n\nPrinciples\n\n01 — Calm by default\n02 — Fast when it matters\n03 — Your work stays yours' },
  { id: 3, title: 'note-model.ts', language: 'TypeScript', content: 'type Note = {\n  id: string;\n  title: string;\n  content: string;\n  updatedAt: Date;\n};\n\nfunction createNote(title: string): Note {\n  return {\n    id: crypto.randomUUID(),\n    title,\n    content: "",\n    updatedAt: new Date(),\n  };\n}' },
];
const collections = ['Personal', 'Product ideas', 'Reading list'];
const nextId = (notes: Note[], trash: Note[]) => Math.max(0, ...notes.map(n => n.id), ...trash.map(n => n.id)) + 1;

export default function DesignPrototype() {
  const [notes, setNotes] = useState(initialNotes);
  const [trash, setTrash] = useState<Note[]>([]);
  const [activeId, setActiveId] = useState(1);
  const [dark, setDark] = useState(true);
  const [drawerOpen, setDrawerOpen] = useState(true);
  const [sidebarView, setSidebarView] = useState<'all' | 'recent' | 'starred' | 'project' | 'local' | 'scratch'>('all');
  const [starredIds, setStarredIds] = useState<number[]>([]);
  const [searchOpen, setSearchOpen] = useState(false);
  const [trashOpen, setTrashOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [notice, setNotice] = useState('');
  const [mode, setMode] = useState<'note' | 'split' | 'code'>('split');
  const [codeDraft, setCodeDraft] = useState(initialNotes[2].content);
  const active = notes.find(n => n.id === activeId) ?? notes[0];
  const visibleNotes = sidebarView === 'starred' ? notes.filter(n => starredIds.includes(n.id)) : sidebarView === 'scratch' ? notes.filter(n => n.language === 'TypeScript') : notes;
  const matches = useMemo(() => notes.filter(n => (n.title + n.content).toLowerCase().includes(query.toLowerCase())), [notes, query]);
  const notify = (message: string) => { setNotice(message); window.setTimeout(() => setNotice(''), 2100); };
  const addNote = () => {
    const id = nextId(notes, trash);
    setNotes(current => [...current, { id, title: 'Untitled note', language: 'Plain Text', content: '', dirty: true }]);
    setActiveId(id);
    notify('Note created');
  };
  const update = (field: 'title' | 'content', value: string) => setNotes(current => current.map(n => n.id === activeId ? { ...n, [field]: value, dirty: true } : n));
  const exportText = () => {
    const blob = new Blob([active.content], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement('a');
    anchor.href = url; anchor.download = active.title + '.txt'; anchor.click();
    URL.revokeObjectURL(url);
  };
  const duplicate = () => {
    const id = nextId(notes, trash);
    setNotes(current => [...current, { ...active, id, title: active.title + ' copy', dirty: true }]);
    setActiveId(id); notify('Duplicate created');
  };
  const remove = () => {
    if (notes.length === 1) return notify('Keep at least one note');
    setTrash(current => [...current, active]);
    const next = notes.filter(n => n.id !== activeId);
    setNotes(next); setActiveId(next[0].id); notify('Moved to archive');
  };
  const save = () => { setNotes(current => current.map(n => ({ ...n, dirty: false }))); notify('Preview marked as saved'); };
  const openSearch = () => { setSearchOpen(true); setQuery(''); };

  return (
    <div className={'studio-root ' + (dark ? 'studio-dark' : 'studio-light')}>
      <header className="studio-top">
        <div className="studio-identity"><span className="studio-mark"><AlignLeft size={17}/></span><span>cloudnote</span><i>WORKSPACE</i></div>
        <div className="studio-top-center"><span className="studio-live-dot"/><span>Personal space</span><ChevronRight size={12}/><b>{active.title}</b></div>
        <div className="studio-top-actions">
          <span className={'studio-save ' + (active.dirty ? 'pending' : '')}><i/>{active.dirty ? 'Unsaved' : 'Up to date'}</span>
          <button className="studio-icon-button" onClick={() => setDark(!dark)} aria-label="Toggle theme">{dark ? <Sun size={16}/> : <Moon size={16}/>}</button>
          <button className="studio-icon-button" onClick={openSearch} aria-label="Search"><Search size={16}/></button>
          <button className="studio-create" onClick={addNote}><Plus size={15}/><span>New note</span></button>
        </div>
      </header>

      <div className="studio-body">
        {drawerOpen && <aside className="studio-library stitch-sidebar">
          <div className="stitch-brand">
            <div className="stitch-brand-mark"><Cloud size={17}/></div>
            <strong>Cloud Note</strong>
            <button aria-label="Workspace options" onClick={() => notify('Workspace options')}><ChevronDown size={15}/></button>
          </div>
          <div className="stitch-quick-nav" aria-label="Quick navigation">
            <button className={sidebarView === 'all' ? 'active' : ''} onClick={() => setSidebarView('all')}><FolderOpen size={16}/><span>All Files</span></button>
            <button className={sidebarView === 'recent' ? 'active' : ''} onClick={() => setSidebarView('recent')}><Clock3 size={16}/><span>Recent</span></button>
            <button className={sidebarView === 'starred' ? 'active' : ''} onClick={() => setSidebarView('starred')}><Star size={16}/><span>Starred</span></button>
            <button onClick={() => setTrashOpen(true)}><Trash2 size={16}/><span>Trash</span></button>
          </div>
          <div className="stitch-sidebar-scroll">
            <section className="stitch-nav-group">
              <div className="stitch-nav-heading">CLOUD NOTE SYNC</div>
              <button onClick={() => setSidebarView('all')}><Cloud size={15}/><span>Personal Workspace</span></button>
              <button onClick={() => { setSidebarView('project'); notify('Project Docs workspace'); }}><FileText size={15}/><span>Project Docs</span></button>
            </section>
            <section className="stitch-nav-group">
              <div className="stitch-nav-heading">CONNECTED DRIVES</div>
              <button onClick={() => notify('Google Drive integration is not connected yet.')}><HardDrive size={15}/><span>Google Drive</span><i className="stitch-drive-off"/></button>
              <button onClick={() => notify('OneDrive integration is not connected yet.')}><Cloud size={15}/><span>OneDrive</span><i className="stitch-drive-off"/></button>
              <button className="stitch-connect" onClick={() => notify('Cloud drive connection is planned for a future integration.')}><Plus size={14}/><span>Connect Drive</span></button>
            </section>
            <section className="stitch-nav-group">
              <div className="stitch-nav-heading">LOCAL DEVICE</div>
              <button onClick={() => { setSidebarView('local'); notify('Files opened in this preview are shown in the document list.'); }}><Laptop size={15}/><span>Opened Local Files</span></button>
              <button onClick={() => setSidebarView('scratch')}><Code2 size={15}/><span>Local Scratchpads</span></button>
              <button className="stitch-open-local" onClick={() => notify('Open Local File is available in the main CloudNote app.')}><FolderOpen size={14}/><span>Open File from Device...</span></button>
            </section>
            <section className="stitch-nav-group stitch-documents">
              <div className="stitch-nav-heading">{sidebarView === 'starred' ? 'STARRED FILES' : sidebarView === 'recent' ? 'RECENT FILES' : sidebarView === 'scratch' ? 'LOCAL SCRATCHPADS' : sidebarView === 'local' ? 'OPENED LOCAL FILES' : sidebarView === 'project' ? 'PROJECT DOCS' : 'YOUR DOCUMENTS'} <span>{visibleNotes.length}</span></div>
              {visibleNotes.map(note => <div className={'stitch-document ' + (activeId === note.id ? 'chosen' : '')} key={note.id}>
                <button className="stitch-document-open" onClick={() => setActiveId(note.id)}>
                  {note.language === 'TypeScript' ? <Code2 size={14}/> : <FileText size={14}/>}
                  <span>{note.title}</span>{note.dirty && <i/>}
                </button>
                <button className={'stitch-star ' + (starredIds.includes(note.id) ? 'is-starred' : '')} aria-label={starredIds.includes(note.id) ? 'Remove from Starred' : 'Add to Starred'} onClick={() => setStarredIds(ids => ids.includes(note.id) ? ids.filter(id => id !== note.id) : [...ids, note.id])}><Star size={12} fill={starredIds.includes(note.id) ? 'currentColor' : 'none'}/></button>
              </div>)}
              {visibleNotes.length === 0 && <div className="stitch-empty">{sidebarView === 'starred' ? 'No starred files yet.' : 'No files in this view.'}</div>}
            </section>
          </div>
          <div className="stitch-storage">
            <div><span>PREVIEW WORKSPACE</span><b>Local prototype data</b></div>
            <div className="stitch-storage-track"><i/></div>
            <small><span/>Cloud sync status is managed by the main app</small>
          </div>
        </aside>}
        {!drawerOpen && <button className="studio-stage-menu stitch-sidebar-open" onClick={() => setDrawerOpen(true)} aria-label="Open navigation"><Menu size={16}/></button>}

        <main className="studio-stage">
          <div className="studio-stage-tools">
            <div className="studio-stage-left">
              {!drawerOpen && <button className="studio-stage-menu" onClick={() => setDrawerOpen(true)} aria-label="Open library"><Menu size={16}/></button>}
              <span className="studio-context-label">DOCUMENT <i>/</i> {active.language.toUpperCase()}</span>
            </div>
            <div className="studio-stage-right">
              <div className="studio-mode-control" aria-label="Editor mode">{(['note','split','code'] as const).map(value => <button key={value} className={mode === value ? 'selected' : ''} onClick={() => setMode(value)}>{value === 'note' ? 'Note' : value === 'split' ? 'Split' : 'Code'}</button>)}</div>
              <button className="studio-stage-menu" onClick={duplicate} title="Duplicate note"><FilePlus2 size={15}/></button>
              <button className="studio-stage-menu" onClick={exportText} title="Export note"><ArrowDownToLine size={15}/></button>
              <button className="studio-stage-menu" onClick={remove} title="Move to recently deleted"><Trash2 size={15}/></button>
            </div>
          </div>

          <section className={"studio-workspace " + (mode === "split" ? "is-split" : mode === "code" ? "is-code" : "is-note")}>
            {(mode === "note" || mode === "split") && <div className="studio-pane studio-note-pane">
              <div className="studio-pane-head"><div><span className="studio-pane-icon"><FileText size={14}/></span><b>Notepad</b><small>Rich Text · Markdown · Plain Text</small></div><span className="studio-pane-status">DOCUMENT</span></div>
              <div className="studio-editor-inner">
                <div className="studio-editor-kicker"><span className="studio-kicker-line"/><span>WORKING DOCUMENT</span><span className="studio-kicker-id">CN — {String(active.id).padStart(3, "0")}</span></div>
                <input className="studio-title" aria-label="Document title" value={active.title} onChange={e => update("title", e.target.value)} placeholder="Untitled note"/>
                <div className="studio-editor-rule"/>
                <textarea className="studio-content" aria-label="Notepad editor" spellCheck value={active.content} onChange={e => update("content", e.target.value)} onKeyDown={e => { if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "s") { e.preventDefault(); save(); } if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "f") { e.preventDefault(); openSearch(); } }} placeholder="Begin anywhere. Your thoughts can take shape here…"/>
                <div className="studio-editor-end"><span>END OF DOCUMENT</span><span>{active.content.split("\n").length} LINES</span></div>
              </div>
            </div>}
            {(mode === "code" || mode === "split") && <div className="studio-pane studio-code-pane">
              <div className="studio-pane-head"><div><span className="studio-pane-icon code"><Code2 size={14}/></span><b>Code Editor</b><small>TypeScript</small></div><span className="studio-pane-status">SOURCE</span></div>
              <div className="studio-code-toolbar"><span>TS</span><span>TypeScript</span><button onClick={() => setCodeDraft(value => value.split("\n").map(line => line.trimEnd()).join("\n"))}>Format</button></div>
              <textarea className="studio-content content-code studio-code-input" aria-label="Code editor" spellCheck={false} value={codeDraft} onChange={e => setCodeDraft(e.target.value)} placeholder="Write code here…"/>
              <div className="studio-editor-end studio-code-end"><span>CODE WORKSPACE</span><span>{codeDraft.split("\n").length} LINES</span></div>
            </div>}
          </section>
          <footer className="studio-status">
            <div><span className="studio-status-led"/>LOCAL PREVIEW <span className="studio-status-divider">/</span> PRIVATE WORKSPACE</div>
            <div><span>{mode === 'code' ? 'CODE EDITING' : mode === 'split' ? 'SPLIT WORKSPACE' : 'FOCUSED EDITING'}</span><span>UTF—8</span><span>{active.content.length + (mode === 'note' ? 0 : codeDraft.length)} CHARS</span><span><Command size={11}/> S TO SAVE</span></div>
          </footer>
        </main>
      </div>

      {notice && <div className="studio-notice"><Check size={14}/>{notice}</div>}
      {searchOpen && <div className="studio-overlay" onMouseDown={e => e.target === e.currentTarget && setSearchOpen(false)}><section className="studio-search-panel">
        <div className="studio-search-line"><Search size={17}/><input autoFocus placeholder="Search your workspace" value={query} onChange={e => setQuery(e.target.value)} onKeyDown={e => e.key === 'Escape' && setSearchOpen(false)}/><kbd>ESC</kbd><button onClick={() => setSearchOpen(false)}><X size={16}/></button></div>
        <div className="studio-search-list">{matches.map(note => <button key={note.id} onClick={() => { setActiveId(note.id); setSearchOpen(false); }}><FileText size={15}/><span><b>{note.title}</b><small>{note.language}</small></span><ChevronRight size={14}/></button>)}{matches.length === 0 && <p>No matching documents.</p>}</div>
      </section></div>}
      {trashOpen && <div className="studio-overlay" onMouseDown={e => e.target === e.currentTarget && setTrashOpen(false)}><section className="studio-trash-panel">
        <div className="studio-trash-heading"><div><span>LIBRARY</span><h2>Recently deleted</h2><p>Items removed from this local preview.</p></div><button onClick={() => setTrashOpen(false)}><X size={17}/></button></div>
        <div className="studio-trash-list">{trash.length ? trash.map(note => <div key={note.id}><FileText size={15}/><span>{note.title}</span><button onClick={() => { setNotes(current => [...current, note]); setTrash(current => current.filter(n => n.id !== note.id)); }}>Restore</button><button onClick={() => setTrash(current => current.filter(n => n.id !== note.id))}>Delete</button></div>) : <div className="studio-empty"><Archive size={24}/><b>Nothing here</b><span>Deleted documents will appear here.</span></div>}</div>
        <div className="studio-trash-actions"><button onClick={() => setTrashOpen(false)}>Close</button>{trash.length > 0 && <button className="danger" onClick={() => setTrash([])}>Empty trash</button>}</div>
      </section></div>}
    </div>
  );
}
