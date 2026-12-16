import {
  useCallback,
  useRef,
  useState,
  type Dispatch,
  type SetStateAction,
} from 'react';
import type { User } from '@supabase/supabase-js';
import type { NoteTab, LanguageId, SyncStatus } from '../types';
import { generateId } from '../utils/id';
import { detectLanguageFromFilename } from '../utils/languages';
import { createNewTab, nextTabPosition } from '../utils/tabs';
import {
  isLikelyBinary,
  decodeFileBytes,
  isFileTooLarge,
  isFileSystemAccessSupported,
  pickOpenFileHandle,
  pickSaveFileHandle,
  writeTextToHandle,
  shareTextFile,
  isWebShareSupported,
  type LocalFileHandle,
} from '../utils/file';

interface PendingImportReplace {
  existingId: string;
  title: string;
  content: string;
  language: LanguageId;
  handle?: LocalFileHandle;
}

interface UseTabActionsParams {
  activeTab: NoteTab | undefined;
  activeTabId: string;
  setActiveTabId: Dispatch<SetStateAction<string>>;
  setTabs: Dispatch<SetStateAction<NoteTab[]>>;
  tabsRef: { current: NoteTab[] };
  mutateDirty: (fn: (s: Set<string>) => void) => void;
  mutatePendingDeletes: (fn: (s: Set<string>) => void) => void;
  manualLangRef: { current: Record<string, boolean> };
  markManualLanguage: (id: string) => void;
  userRef: { current: User | null };
  scheduleCloudSave: (tab: NoteTab) => void;
  flushSync: () => Promise<void>;
  clearSaveTimer: (id: string) => void;
  setSyncStatus: Dispatch<SetStateAction<SyncStatus>>;
  onTabClosed?: (tab: NoteTab) => void;
}

export function useTabActions({
  activeTab,
  activeTabId,
  setActiveTabId,
  setTabs,
  tabsRef,
  mutateDirty,
  mutatePendingDeletes,
  manualLangRef,
  markManualLanguage,
  userRef,
  scheduleCloudSave,
  flushSync,
  clearSaveTimer,
  setSyncStatus,
  onTabClosed,
}: UseTabActionsParams) {
  const [pendingImportReplace, setPendingImportReplace] =
    useState<PendingImportReplace | null>(null);
  const [importNotice, setImportNotice] = useState<string>('');

  const fileHandlesRef = useRef<Map<string, LocalFileHandle>>(new Map());
  const [directFileTabIds, setDirectFileTabIds] = useState<string[]>([]);

  const syncDirectFileIds = useCallback(() => {
    setDirectFileTabIds(Array.from(fileHandlesRef.current.keys()));
  }, []);

  const clearImportNotice = useCallback(() => setImportNotice(''), []);

  const handleContentChange = useCallback(
    (value: string) => {
      const current =
        tabsRef.current.find((t) => t.id === activeTabId) || tabsRef.current[0];
      if (!current) return;
      if (current.content === value) return;

      const updated: NoteTab = {
        ...current,
        content: value,
        updated_at: new Date().toISOString(),
        deleted_at: null,
      };
      setTabs((prev) => {
        const next = prev.map((t) => (t.id === updated.id ? updated : t));
        tabsRef.current = next;
        return next;
      });
      scheduleCloudSave(updated);
    },
    [activeTabId, scheduleCloudSave, setTabs, tabsRef]
  );

  const handleNewTab = useCallback(() => {
    const newTab: NoteTab = createNewTab(tabsRef.current);
    setTabs((prev) => {
      const next = [...prev, newTab];
      tabsRef.current = next;
      return next;
    });
    setActiveTabId(newTab.id);
    scheduleCloudSave(newTab);
  }, [scheduleCloudSave, setActiveTabId, setTabs, tabsRef]);

  const handleCloseTab = useCallback(
    async (id: string) => {
      if (tabsRef.current.length <= 1) return;

      clearSaveTimer(id);

      if (fileHandlesRef.current.has(id)) {
        fileHandlesRef.current.delete(id);
        syncDirectFileIds();
      }

      const target = tabsRef.current.find((t) => t.id === id);
      const idx = tabsRef.current.findIndex((t) => t.id === id);
      const nextTabs = tabsRef.current.filter((t) => t.id !== id);
      tabsRef.current = nextTabs;
      setTabs(nextTabs);

      if (activeTabId === id) {
        const nextActive = nextTabs[Math.max(0, idx - 1)];
        if (nextActive) setActiveTabId(nextActive.id);
      }

      mutateDirty((s) => s.delete(id));

      const currentUser = userRef.current;
      if (currentUser) {
        if (target && onTabClosed) {
          onTabClosed(target);
        }
        mutatePendingDeletes((s) => s.add(id));

        if (navigator.onLine) {
          void flushSync();
        } else {
          setSyncStatus('offline');
        }
      }
    },
    [
      activeTabId,
      clearSaveTimer,
      flushSync,
      mutateDirty,
      mutatePendingDeletes,
      onTabClosed,
      setActiveTabId,
      setSyncStatus,
      setTabs,
      syncDirectFileIds,
      tabsRef,
      userRef,
    ]
  );

  const handleRenameTab = useCallback(
    (id: string, newTitle: string) => {
      const target = tabsRef.current.find((t) => t.id === id);
      if (!target) return;

      const updated: NoteTab = {
        ...target,
        title: newTitle,
        language: manualLangRef.current[id]
          ? target.language
          : detectLanguageFromFilename(newTitle),
        updated_at: new Date().toISOString(),
        deleted_at: null,
      };

      setTabs((prev) => {
        const next = prev.map((t) => (t.id === id ? updated : t));
        tabsRef.current = next;
        return next;
      });
      scheduleCloudSave(updated);
    },
    [manualLangRef, scheduleCloudSave, setTabs, tabsRef]
  );

  const handleDuplicateTab = useCallback(
    (id: string) => {
      const target = tabsRef.current.find((t) => t.id === id);
      if (!target) return;

      const copy: NoteTab = {
        ...target,
        id: generateId(),
        title: `copy-${target.title}`,
        position: nextTabPosition(tabsRef.current),
        updated_at: new Date().toISOString(),
        deleted_at: null,
      };

      setTabs((prev) => {
        const next = [...prev, copy];
        tabsRef.current = next;
        return next;
      });
      setActiveTabId(copy.id);
      scheduleCloudSave(copy);
    },
    [scheduleCloudSave, setActiveTabId, setTabs, tabsRef]
  );

  const handleChangeLanguage = useCallback(
    (lang: LanguageId) => {
      if (!activeTab) return;
      markManualLanguage(activeTab.id);
      const updated: NoteTab = {
        ...activeTab,
        language: lang,
        updated_at: new Date().toISOString(),
        deleted_at: null,
      };
      setTabs((prev) => {
        const next = prev.map((t) => (t.id === updated.id ? updated : t));
        tabsRef.current = next;
        return next;
      });
      scheduleCloudSave(updated);
    },
    [activeTab, markManualLanguage, scheduleCloudSave, setTabs, tabsRef]
  );

  const handleImportFile = useCallback(
    (file: File) => {
      if (isFileTooLarge(file)) return;

      const reader = new FileReader();
      reader.onerror = () => setImportNotice(`Gagal membaca file: ${file.name}`);

      reader.onload = (e) => {
        const buffer = (e.target?.result as ArrayBuffer) || new ArrayBuffer(0);
        const bytes = new Uint8Array(buffer);

        if (isLikelyBinary(bytes)) {
          const ok = window.confirm(
            `"${file.name}" tampaknya berisi data biner. Membukanya sebagai teks dapat merusak isinya. Tetap buka?`
          );
          if (!ok) return;
        }

        const text = decodeFileBytes(bytes);
        const detectedLanguage = detectLanguageFromFilename(file.name);

        const existing = tabsRef.current.find(
          (t) => !t.deleted_at && t.title === file.name
        );

        if (existing) {
          if (existing.content === text) {
            setActiveTabId(existing.id);
            setImportNotice(`Tab "${file.name}" sudah terbuka.`);
            return;
          }

          setPendingImportReplace({
            existingId: existing.id,
            title: file.name,
            content: text,
            language: detectedLanguage,
          });
          return;
        }

        const importedTab: NoteTab = {
          id: generateId(),
          title: file.name,
          content: text,
          language: detectedLanguage,
          position: nextTabPosition(tabsRef.current),
          updated_at: new Date().toISOString(),
          deleted_at: null,
        };

        setTabs((prev) => {
          const next = [...prev, importedTab];
          tabsRef.current = next;
          return next;
        });
        setActiveTabId(importedTab.id);
        scheduleCloudSave(importedTab);
      };

      reader.readAsArrayBuffer(file);
    },
    [scheduleCloudSave, setActiveTabId, setTabs, tabsRef]
  );

  const handleOpenFileDirect = useCallback(async () => {
    if (!isFileSystemAccessSupported()) {
      setImportNotice(
        'Browser ini belum mendukung buka file langsung. Gunakan tombol Folder/Import.'
      );
      return;
    }

    try {
      const handle: LocalFileHandle | null = await pickOpenFileHandle();
      if (!handle) return;

      const file = await handle.getFile();
      if (isFileTooLarge(file)) return;

      const buffer = await file.arrayBuffer();
      const bytes = new Uint8Array(buffer);

      if (isLikelyBinary(bytes)) {
        const ok = window.confirm(
          `"${handle.name}" tampaknya berisi data biner. Membukanya sebagai teks dapat merusak isinya. Tetap buka?`
        );
        if (!ok) return;
      }

      const text = decodeFileBytes(bytes);
      const detectedLanguage = detectLanguageFromFilename(handle.name);

      const existing = tabsRef.current.find(
        (t) => !t.deleted_at && t.title === handle.name
      );

      if (existing) {
        if (existing.content === text) {
          fileHandlesRef.current.set(existing.id, handle);
          syncDirectFileIds();
          setActiveTabId(existing.id);
          setImportNotice(`Dibuka langsung: ${handle.name}`);
          return;
        }

        setPendingImportReplace({
          existingId: existing.id,
          title: handle.name,
          content: text,
          language: detectedLanguage,
          handle,
        });
        return;
      }

      const newTab: NoteTab = {
        id: generateId(),
        title: handle.name,
        content: text,
        language: detectedLanguage,
        position: nextTabPosition(tabsRef.current),
        updated_at: new Date().toISOString(),
        deleted_at: null,
      };

      fileHandlesRef.current.set(newTab.id, handle);
      syncDirectFileIds();

      setTabs((prev) => {
        const next = [...prev, newTab];
        tabsRef.current = next;
        return next;
      });
      setActiveTabId(newTab.id);
      scheduleCloudSave(newTab);
      setImportNotice(`Dibuka langsung: ${handle.name}`);
    } catch (err) {
      if (err instanceof DOMException && err.name === 'AbortError') return;
      setImportNotice(
        `Gagal membuka file: ${err instanceof Error ? err.message : String(err)}`
      );
    }
  }, [scheduleCloudSave, setActiveTabId, setTabs, syncDirectFileIds, tabsRef]);

  const handleSaveDirect = useCallback(async () => {
    const current =
      tabsRef.current.find((t) => t.id === activeTabId) || tabsRef.current[0];
    if (!current) return;

    try {
      let handle: LocalFileHandle | null | undefined = fileHandlesRef.current.get(
        current.id
      );

      if (!handle) {
        if (!isFileSystemAccessSupported()) {
          if (isWebShareSupported()) {
            const result = await shareTextFile(current.title || 'note.txt', current.content);
            if (result === 'shared') {
              setImportNotice('File dibagikan / siap disimpan ke Files.');
            } else if (result === 'unsupported') {
              setImportNotice('Browser tidak mendukung bagikan file.');
            } else if (result === 'error') {
              setImportNotice('Gagal membagikan file.');
            }
            return;
          }

          const blob = new Blob([current.content], {
            type: 'text/plain;charset=utf-8',
          });
          const url = URL.createObjectURL(blob);
          const a = document.createElement('a');
          a.href = url;
          a.download = current.title || 'note.txt';
          a.click();
          URL.revokeObjectURL(url);
          setImportNotice('Browser belum mendukung simpan langsung; file diunduh.');
          return;
        }

        handle = await pickSaveFileHandle(current.title || 'note.txt');
        if (!handle) return;
        fileHandlesRef.current.set(current.id, handle);
        syncDirectFileIds();
      }

      await writeTextToHandle(handle, current.content);
      setImportNotice(`Tersimpan langsung ke ${handle.name}`);
    } catch (err) {
      if (err instanceof DOMException && err.name === 'AbortError') return;
      setImportNotice(
        `Gagal menyimpan file: ${err instanceof Error ? err.message : String(err)}`
      );
    }
  }, [activeTabId, syncDirectFileIds, tabsRef]);

  const handleShareFile = useCallback(async () => {
    const current =
      tabsRef.current.find((t) => t.id === activeTabId) || tabsRef.current[0];
    if (!current) return;

    if (!isWebShareSupported()) {
      setImportNotice('Browser ini tidak mendukung fitur bagikan file.');
      return;
    }

    const result = await shareTextFile(current.title || 'note.txt', current.content);
    if (result === 'shared') {
      setImportNotice('File dibagikan / siap disimpan ke Files.');
    } else if (result === 'cancelled') {
      // pengguna membatalkan share sheet; jangan tampilkan error
    } else if (result === 'unsupported') {
      setImportNotice('Perangkat/browser tidak mendukung berbagi file.');
    } else {
      setImportNotice('Gagal membagikan file.');
    }
  }, [activeTabId, tabsRef]);

  const confirmImportReplace = useCallback(() => {
    if (!pendingImportReplace) return;

    const existing = tabsRef.current.find(
      (t) => t.id === pendingImportReplace.existingId
    );

    if (!existing) {
      const importedTab: NoteTab = {
        id: generateId(),
        title: pendingImportReplace.title,
        content: pendingImportReplace.content,
        language: pendingImportReplace.language,
        position: nextTabPosition(tabsRef.current),
        updated_at: new Date().toISOString(),
        deleted_at: null,
      };
      if (pendingImportReplace.handle) {
        fileHandlesRef.current.set(importedTab.id, pendingImportReplace.handle);
        syncDirectFileIds();
      }
      setTabs((prev) => {
        const next = [...prev, importedTab];
        tabsRef.current = next;
        return next;
      });
      setActiveTabId(importedTab.id);
      scheduleCloudSave(importedTab);
      setPendingImportReplace(null);
      return;
    }

    const updated: NoteTab = {
      ...existing,
      content: pendingImportReplace.content,
      language: manualLangRef.current[existing.id]
        ? existing.language
        : pendingImportReplace.language,
      updated_at: new Date().toISOString(),
      deleted_at: null,
    };

    if (pendingImportReplace.handle) {
      fileHandlesRef.current.set(existing.id, pendingImportReplace.handle);
      syncDirectFileIds();
    }

    setTabs((prev) => {
      const next = prev.map((t) => (t.id === existing.id ? updated : t));
      tabsRef.current = next;
      return next;
    });
    setActiveTabId(existing.id);
    scheduleCloudSave(updated);
    setPendingImportReplace(null);
    setImportNotice(`Isi tab "${existing.title}" diperbarui.`);
  }, [
    manualLangRef,
    pendingImportReplace,
    scheduleCloudSave,
    setActiveTabId,
    setTabs,
    syncDirectFileIds,
    tabsRef,
  ]);

  const cancelImportReplace = useCallback(() => {
    if (pendingImportReplace) {
      setActiveTabId(pendingImportReplace.existingId);
    }
    setPendingImportReplace(null);
  }, [pendingImportReplace, setActiveTabId]);

  return {
    handleContentChange,
    handleNewTab,
    handleCloseTab,
    handleRenameTab,
    handleDuplicateTab,
    handleChangeLanguage,
    handleImportFile,
    handleOpenFileDirect,
    handleSaveDirect,
    handleShareFile,
    directFileTabIds,
    pendingImportReplace,
    confirmImportReplace,
    cancelImportReplace,
    importNotice,
    clearImportNotice,
  };
}
