import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { NoteTab } from '../types';
import {
  LOCAL_STORAGE_KEY,
  ACTIVE_TAB_KEY,
  MANUAL_LANG_KEY,
  PENDING_DELETES_KEY,
} from '../lib/constants';
import { createDefaultTab } from '../utils/tabs';

export function useTabsState() {
  const [tabs, setTabs] = useState<NoteTab[]>(() => {
    try {
      const saved = localStorage.getItem(LOCAL_STORAGE_KEY);
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed) && parsed.length > 0) {
          const active = parsed.filter((t: NoteTab) => !t.deleted_at);
          if (active.length > 0) return active;
        }
      }
    } catch {}
    return [createDefaultTab(1)];
  });

  const [activeTabId, setActiveTabId] = useState<string>(() => {
    return localStorage.getItem(ACTIVE_TAB_KEY) || '';
  });

  const [dirtyIds, setDirtyIds] = useState<string[]>([]);
  const dirtyIdsRef = useRef<Set<string>>(new Set());

  const [pendingDeletesList, setPendingDeletesList] = useState<string[]>(() => {
    try {
      const raw = localStorage.getItem(PENDING_DELETES_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) return parsed;
      }
    } catch {}
    return [];
  });

  const pendingDeletesRef = useRef<Set<string>>(new Set(pendingDeletesList));

  const manualLangRef = useRef<Record<string, boolean>>(
    (() => {
      try {
        return JSON.parse(localStorage.getItem(MANUAL_LANG_KEY) || '{}');
      } catch {
        return {};
      }
    })()
  );

  const tabsRef = useRef<NoteTab[]>(tabs);

  const activeTab = useMemo(() => {
    return tabs.find((t) => t.id === activeTabId) || tabs[0];
  }, [tabs, activeTabId]);

  useEffect(() => {
    tabsRef.current = tabs;
  }, [tabs]);

  useEffect(() => {
    if (activeTab && activeTab.id !== activeTabId) {
      setActiveTabId(activeTab.id);
    }
  }, [activeTab, activeTabId]);

  useEffect(() => {
    const write = () => {
      try {
        const activeTabs = tabsRef.current.filter((t) => !t.deleted_at);
        localStorage.setItem(LOCAL_STORAGE_KEY, JSON.stringify(activeTabs));
      } catch {}
    };
    const timer = setTimeout(write, 400);
    window.addEventListener('pagehide', write);
    return () => {
      clearTimeout(timer);
      window.removeEventListener('pagehide', write);
    };
  }, [tabs]);

  useEffect(() => {
    if (activeTabId) localStorage.setItem(ACTIVE_TAB_KEY, activeTabId);
  }, [activeTabId]);

  const mutateDirty = useCallback((fn: (s: Set<string>) => void) => {
    fn(dirtyIdsRef.current);
    setDirtyIds(Array.from(dirtyIdsRef.current));
  }, []);

  const mutatePendingDeletes = useCallback((fn: (s: Set<string>) => void) => {
    fn(pendingDeletesRef.current);
    const arr = Array.from(pendingDeletesRef.current);
    setPendingDeletesList(arr);
    try {
      localStorage.setItem(PENDING_DELETES_KEY, JSON.stringify(arr));
    } catch {}
  }, []);

  const markManualLanguage = useCallback((id: string) => {
    manualLangRef.current[id] = true;
    try {
      localStorage.setItem(MANUAL_LANG_KEY, JSON.stringify(manualLangRef.current));
    } catch {}
  }, []);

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
