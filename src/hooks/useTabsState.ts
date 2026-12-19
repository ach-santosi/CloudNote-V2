import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { NoteTab } from '../types';
import {
  LOCAL_STORAGE_KEY,
  ACTIVE_TAB_KEY,
  MANUAL_LANG_KEY,
  PENDING_DELETES_KEY,
  getScopedStorageKey,
} from '../lib/constants';
import { createDefaultTab } from '../utils/tabs';

const readTabs = (key: string): NoteTab[] => {
  try {
    const saved = localStorage.getItem(key);
    if (saved) {
      const parsed = JSON.parse(saved);
      if (Array.isArray(parsed) && parsed.length > 0) {
        const active = parsed.filter((tab: NoteTab) => !tab.deleted_at);
        if (active.length > 0) return active;
      }
    }
  } catch {}
  return [createDefaultTab(1)];
};

const readStringArray = (key: string): string[] => {
  try {
    const parsed = JSON.parse(localStorage.getItem(key) || '[]');
    return Array.isArray(parsed) && parsed.every((item) => typeof item === 'string')
      ? parsed
      : [];
  } catch {
    return [];
  }
};

const readManualLanguages = (key: string): Record<string, boolean> => {
  try {
    const parsed = JSON.parse(localStorage.getItem(key) || '{}');
    return parsed && typeof parsed === 'object' && !Array.isArray(parsed)
      ? parsed
      : {};
  } catch {
    return {};
  }
};

export function useTabsState(storageScope = 'guest') {
  const scopedKey = useCallback(
    (key: string) => getScopedStorageKey(key, storageScope),
    [storageScope]
  );
  const [tabs, setTabs] = useState<NoteTab[]>(() =>
    readTabs(scopedKey(LOCAL_STORAGE_KEY))
  );
  const [activeTabId, setActiveTabId] = useState<string>(() =>
    localStorage.getItem(scopedKey(ACTIVE_TAB_KEY)) || ''
  );
  const [dirtyIds, setDirtyIds] = useState<string[]>([]);
  const dirtyIdsRef = useRef<Set<string>>(new Set());
  const initialPendingDeletes = readStringArray(scopedKey(PENDING_DELETES_KEY));
  const [pendingDeletesList, setPendingDeletesList] = useState<string[]>(
    initialPendingDeletes
  );
  const pendingDeletesRef = useRef<Set<string>>(new Set(initialPendingDeletes));
  const manualLangRef = useRef<Record<string, boolean>>(
    readManualLanguages(scopedKey(MANUAL_LANG_KEY))
  );
  const tabsRef = useRef<NoteTab[]>(tabs);
  const storageScopeRef = useRef(storageScope);
  const skipNextPersistRef = useRef(false);
  const skipNextTabsSyncRef = useRef(false);
  const skipNextActiveSyncRef = useRef(false);
  const skipNextActivePersistRef = useRef(false);

  const activeTab = useMemo(
    () => tabs.find((tab) => tab.id === activeTabId) || tabs[0],
    [tabs, activeTabId]
  );

  // Switch the in-memory workspace and every local queue as one account-scoped unit.
  useEffect(() => {
    if (storageScopeRef.current === storageScope) return;

    const previousScope = storageScopeRef.current;
    try {
      localStorage.setItem(
        getScopedStorageKey(LOCAL_STORAGE_KEY, previousScope),
        JSON.stringify(tabsRef.current.filter((tab) => !tab.deleted_at))
      );
    } catch {}

    const nextTabs = readTabs(scopedKey(LOCAL_STORAGE_KEY));
    const storedActiveId = localStorage.getItem(scopedKey(ACTIVE_TAB_KEY)) || '';
    const nextActiveId = nextTabs.some((tab) => tab.id === storedActiveId)
      ? storedActiveId
      : nextTabs[0]?.id || '';
    const nextPendingDeletes = readStringArray(scopedKey(PENDING_DELETES_KEY));

    storageScopeRef.current = storageScope;
    tabsRef.current = nextTabs;
    dirtyIdsRef.current.clear();
    pendingDeletesRef.current = new Set(nextPendingDeletes);
    manualLangRef.current = readManualLanguages(scopedKey(MANUAL_LANG_KEY));
    skipNextPersistRef.current = true;
    skipNextTabsSyncRef.current = true;
    skipNextActiveSyncRef.current = true;
    skipNextActivePersistRef.current = true;

    setTabs(nextTabs);
    setActiveTabId(nextActiveId);
    setDirtyIds([]);
    setPendingDeletesList(nextPendingDeletes);
  }, [scopedKey, storageScope]);

  useEffect(() => {
    if (skipNextTabsSyncRef.current) {
      skipNextTabsSyncRef.current = false;
      return;
    }
    tabsRef.current = tabs;
  }, [tabs]);

  useEffect(() => {
    if (skipNextActiveSyncRef.current) {
      skipNextActiveSyncRef.current = false;
      return;
    }
    if (activeTab && activeTab.id !== activeTabId) {
      setActiveTabId(activeTab.id);
    }
  }, [activeTab, activeTabId]);

  useEffect(() => {
    if (skipNextPersistRef.current) {
      skipNextPersistRef.current = false;
      return;
    }
    const write = () => {
      try {
        const activeTabs = tabsRef.current.filter((tab) => !tab.deleted_at);
        localStorage.setItem(
          scopedKey(LOCAL_STORAGE_KEY),
          JSON.stringify(activeTabs)
        );
      } catch {}
    };
    const timer = setTimeout(write, 400);
    window.addEventListener('pagehide', write);
    return () => {
      clearTimeout(timer);
      window.removeEventListener('pagehide', write);
    };
  }, [tabs, scopedKey]);

  useEffect(() => {
    if (skipNextActivePersistRef.current) {
      skipNextActivePersistRef.current = false;
      return;
    }
    if (activeTabId) {
      localStorage.setItem(scopedKey(ACTIVE_TAB_KEY), activeTabId);
    }
  }, [activeTabId, scopedKey]);

  const mutateDirty = useCallback((fn: (set: Set<string>) => void) => {
    fn(dirtyIdsRef.current);
    setDirtyIds(Array.from(dirtyIdsRef.current));
  }, []);

  const mutatePendingDeletes = useCallback(
    (fn: (set: Set<string>) => void) => {
      fn(pendingDeletesRef.current);
      const values = Array.from(pendingDeletesRef.current);
      setPendingDeletesList(values);
      try {
        localStorage.setItem(
          scopedKey(PENDING_DELETES_KEY),
          JSON.stringify(values)
        );
      } catch {}
    },
    [scopedKey]
  );

  const markManualLanguage = useCallback(
    (id: string) => {
      manualLangRef.current[id] = true;
      try {
        localStorage.setItem(
          scopedKey(MANUAL_LANG_KEY),
          JSON.stringify(manualLangRef.current)
        );
      } catch {}
    },
    [scopedKey]
  );

  const clearDirty = useCallback(() => {
    dirtyIdsRef.current.clear();
    setDirtyIds([]);
  }, []);

  return {
    tabs,
    setTabs,
    tabsRef,
    activeTabId,
    setActiveTabId,
    activeTab,
    dirtyIds,
    dirtyIdsRef,
    setDirtyIds,
    mutateDirty,
    clearDirty,
    pendingDeletesList,
    pendingDeletesRef,
    mutatePendingDeletes,
    manualLangRef,
    markManualLanguage,
  };
}
