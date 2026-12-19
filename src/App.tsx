import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import CodeMirror, { type ReactCodeMirrorRef } from '@uiw/react-codemirror';
import { githubDark, githubLight } from '@uiw/codemirror-theme-github';
import { EditorView, keymap, type ViewUpdate } from '@codemirror/view';
import { search, findNext, findPrevious } from '@codemirror/search';
import { Trash2 } from 'lucide-react';

import { getLanguageExtension } from './utils/languages';
import {
  isFileSystemAccessSupported,
  isWebShareSupported,
} from './utils/file';
import { useAuth } from './hooks/useAuth';
import { useEditorSettings } from './hooks/useEditorSettings';
import { useEditorActions } from './hooks/useEditorActions';
import { useTabsState } from './hooks/useTabsState';
import { useSyncEngine } from './hooks/useSyncEngine';
import { useTabActions } from './hooks/useTabActions';
import { Toolbar } from './components/Toolbar';
import { TabBar } from './components/TabBar';
import { MobileAccessoryBar } from './components/MobileAccessoryBar';
import { StatusBar } from './components/StatusBar';
import { AuthModal } from './components/AuthModal';
import { DebugPanel } from './components/DebugPanel';
import { ImportConfirmModal } from './components/ImportConfirmModal';
import { SearchReplaceModal } from './components/SearchReplaceModal';
import { TrashModal } from './components/TrashModal';

const BASIC_SETUP = {
  lineNumbers: true,
  highlightActiveLine: true,
  highlightActiveLineGutter: true,
  bracketMatching: true,
  closeBrackets: true,
  foldGutter: true,
  autocompletion: true,
  searchKeymap: false,
};

export default function App() {
  const [authModalOpen, setAuthModalOpen] = useState(false);
  const [searchModalOpen, setSearchModalOpen] = useState(false);
  const [trashModalOpen, setTrashModalOpen] = useState(false);

  const isDebugMode = useMemo(() => {
    try {
      return new URLSearchParams(window.location.search).get('debug') === '1';
    } catch {
      return false;
    }
  }, []);

  const { user, setUser, isRecoveryMode, clearRecoveryMode } = useAuth();
  const settings = useEditorSettings();

  const editorRef = useRef<ReactCodeMirrorRef>(null);
  const editorActions = useEditorActions(editorRef);

  const storageScope = user?.id ?? 'guest';
  const tabsState = useTabsState(storageScope);

  const sync = useSyncEngine({
    user,
    setUser,
    tabs: tabsState.tabs,
    setTabs: tabsState.setTabs,
    setActiveTabId: tabsState.setActiveTabId,
    tabsRef: tabsState.tabsRef,
    dirtyIdsRef: tabsState.dirtyIdsRef,
    mutateDirty: tabsState.mutateDirty,
    clearDirty: tabsState.clearDirty,
    pendingDeletesRef: tabsState.pendingDeletesRef,
    mutatePendingDeletes: tabsState.mutatePendingDeletes,
    storageScope,
  });

  const tabActions = useTabActions({
    activeTab: tabsState.activeTab,
    activeTabId: tabsState.activeTabId,
    setActiveTabId: tabsState.setActiveTabId,
    setTabs: tabsState.setTabs,
    tabsRef: tabsState.tabsRef,
    mutateDirty: tabsState.mutateDirty,
    mutatePendingDeletes: tabsState.mutatePendingDeletes,
    manualLangRef: tabsState.manualLangRef,
    markManualLanguage: tabsState.markManualLanguage,
    userRef: sync.userRef,
    scheduleCloudSave: sync.scheduleCloudSave,
    flushSync: sync.flushSync,
    clearSaveTimer: sync.clearSaveTimer,
    setSyncStatus: sync.setSyncStatus,
    onTabClosed: sync.handleTabClosedLocally,
  });

  const activeTab = tabsState.activeTab;

  const openSearchModal = useCallback(() => {
    setSearchModalOpen(true);
  }, []);

  const saveDirectRef = useRef(tabActions.handleSaveDirect);
  saveDirectRef.current = tabActions.handleSaveDirect;

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 's') {
        e.preventDefault();
        void saveDirectRef.current();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  const extensions = useMemo(() => {
    const base = [
      search({ top: true }),
      keymap.of([
        {
          key: 'Mod-f',
          run: () => {
            openSearchModal();
            return true;
          },
        },
        {
          key: 'Mod-s',
          run: () => {
            void tabActions.handleSaveDirect();
            return true;
          },
        },
        {
          key: 'F3',
          run: (view) => findNext(view),
        },
        {
          key: 'Shift-F3',
          run: (view) => findPrevious(view),
        },
      ]),
      ...getLanguageExtension(activeTab?.language || 'plaintext'),
      EditorView.theme({
        '&': { fontSize: `${settings.fontSize}px` },
        '.cm-gutters': { fontSize: `${settings.fontSize}px` },
      }),
    ];
    if (settings.wordWrap) {
      base.push(EditorView.lineWrapping);
    }
    return base;
  }, [
    activeTab?.language,
    settings.wordWrap,
    settings.fontSize,
    openSearchModal,
    tabActions.handleSaveDirect,
  ]);

  const handleViewUpdate = useCallback(
    (viewUpdate: ViewUpdate) => {
      if (viewUpdate.selectionSet || viewUpdate.docChanged) {
        const state = viewUpdate.state;
        const sel = state.selection.main;
        const lineObj = state.doc.lineAt(sel.head);
        settings.setCursorStats({
          line: lineObj.number,
          col: sel.head - lineObj.from + 1,
          selected: Math.abs(sel.to - sel.from),
        });
      }
    },
    [settings.setCursorStats]
  );

  const totalLines = useMemo(() => {
    return (activeTab?.content || '').split('\n').length;
  }, [activeTab?.content]);

  const canUseDirectFile = useMemo(() => isFileSystemAccessSupported(), []);
  const canShareFile = useMemo(() => isWebShareSupported(), []);
  const activeTabIsDirectFile = Boolean(
    activeTab && tabActions.directFileTabIds.includes(activeTab.id)
  );

  return (
    <div className="flex flex-col h-[100dvh] w-full bg-white dark:bg-[#0D1117] text-slate-900 dark:text-slate-100 overflow-hidden">
      <Toolbar
        theme={settings.theme}
        onToggleTheme={settings.toggleTheme}
        wordWrap={settings.wordWrap}
        onToggleWordWrap={settings.toggleWordWrap}
        fontSize={settings.fontSize}
        onZoomIn={settings.zoomIn}
        onZoomOut={settings.zoomOut}
        onNewTab={tabActions.handleNewTab}
        onImportFile={tabActions.handleImportFile}
        onExportFile={() => editorActions.handleExportFile(activeTab)}
        onOpenSearch={openSearchModal}
        onUndo={editorActions.handleUndo}
        onRedo={editorActions.handleRedo}
        onTransformCase={editorActions.handleTransformCase}
        userEmail={user?.email ?? null}
        onOpenAuth={() => setAuthModalOpen(true)}
        onLogout={sync.handleLogout}
        canUseDirectFile={canUseDirectFile}
        activeTabIsDirectFile={activeTabIsDirectFile}
        onOpenFileDirect={tabActions.handleOpenFileDirect}
        onSaveDirect={tabActions.handleSaveDirect}
        canShareFile={canShareFile}
        onShareFile={tabActions.handleShareFile}
      />

      <TabBar
        tabs={tabsState.tabs}
        activeTabId={activeTab?.id || ''}
        dirtyIds={tabsState.dirtyIds}
        onSelectTab={tabsState.setActiveTabId}
        onNewTab={tabActions.handleNewTab}
        onCloseTab={tabActions.handleCloseTab}
        onRenameTab={tabActions.handleRenameTab}
        onDuplicateTab={tabActions.handleDuplicateTab}
      />

      <main className="flex-1 min-h-0 relative overflow-hidden select-text">
        <CodeMirror
          key={activeTab?.id || 'none'}
          ref={editorRef}
          value={activeTab?.content || ''}
          height="100%"
          className="h-full"
          theme={settings.theme === 'dark' ? githubDark : githubLight}
          extensions={extensions}
          onChange={tabActions.handleContentChange}
          onUpdate={handleViewUpdate}
          basicSetup={BASIC_SETUP}
        />

        <button
          type="button"
          onClick={() => setTrashModalOpen(true)}
          className="fixed bottom-24 left-2 z-40 flex items-center gap-1.5 rounded-full border border-slate-600 bg-slate-900/90 px-2.5 py-1.5 text-xs text-slate-100 shadow-lg hover:bg-slate-800"
          title="Tempat Sampah"
        >
          <Trash2 className="w-4 h-4" />
          <span>Sampah</span>
          {sync.trashedTabs.length > 0 && (
            <span className="ml-0.5 rounded-full bg-amber-600 px-1.5 py-0.5 text-[10px] font-bold text-white">
              {sync.trashedTabs.length}
            </span>
          )}
        </button>
      </main>

      <MobileAccessoryBar
        onInsertText={editorActions.handleInsertText}
        onUndo={editorActions.handleUndo}
        onRedo={editorActions.handleRedo}
        onOpenSearch={openSearchModal}
      />

      <StatusBar
        line={settings.cursorStats.line}
        col={settings.cursorStats.col}
        selectedChars={settings.cursorStats.selected}
        totalLines={totalLines}
        totalChars={(activeTab?.content || '').length}
        language={activeTab?.language || 'plaintext'}
        onChangeLanguage={tabActions.handleChangeLanguage}
        syncStatus={sync.isOnline ? sync.syncStatus : user ? 'offline' : 'guest'}
      />

      {tabActions.importNotice && (
        <div className="fixed top-3 left-1/2 -translate-x-1/2 z-[55] max-w-[92vw] rounded-lg border border-emerald-700 bg-emerald-950/95 px-3 py-2 text-xs text-emerald-100 shadow-xl flex items-center gap-2">
          <span className="break-all">{tabActions.importNotice}</span>
          <button
            type="button"
            onClick={tabActions.clearImportNotice}
            className="ml-2 px-1.5 py-0.5 rounded bg-emerald-800 hover:bg-emerald-700"
          >
            ×
          </button>
        </div>
      )}

      {isDebugMode && (
        <DebugPanel
          online={sync.isOnline}
          userEmail={user?.email ?? null}
          userId={user?.id ?? null}
          syncStatus={sync.syncStatus}
          tabsCount={tabsState.tabs.length}
          activeTabTitle={activeTab?.title ?? null}
          dirtyIds={tabsState.dirtyIds}
          pendingDeletes={tabsState.pendingDeletesList}
          cloudMetaCount={sync.cloudMetaCount}
          lastEvent={sync.lastDebugEvent}
          onResync={() => sync.resyncRef.current?.()}
          onFlush={() => void sync.flushSync()}
        />
      )}

      <ImportConfirmModal
        open={Boolean(tabActions.pendingImportReplace)}
        fileName={tabActions.pendingImportReplace?.title || ''}
        onConfirm={tabActions.confirmImportReplace}
        onCancel={tabActions.cancelImportReplace}
      />

      <SearchReplaceModal
        open={searchModalOpen}
        getView={() => editorRef.current?.view}
        onClose={() => setSearchModalOpen(false)}
      />

      <TrashModal
        open={trashModalOpen}
        onClose={() => setTrashModalOpen(false)}
        trashedTabs={sync.trashedTabs}
        isOnline={sync.isOnline}
        isLoggedIn={Boolean(user)}
        onRefresh={sync.refreshTrashedTabs}
        onRestore={sync.restoreTrashedTab}
        onDeletePermanently={sync.permanentDeleteTrashedTab}
        onEmptyTrash={sync.emptyTrash}
      />

      <AuthModal
        isOpen={authModalOpen || isRecoveryMode}
        onClose={() => {
          setAuthModalOpen(false);
          if (isRecoveryMode) clearRecoveryMode();
        }}
        user={user}
        isRecoveryMode={isRecoveryMode}
        onRecoveryDone={clearRecoveryMode}
        onLogout={sync.handleLogout}
      />
    </div>
  );
}
