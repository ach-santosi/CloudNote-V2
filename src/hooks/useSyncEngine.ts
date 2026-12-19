import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type Dispatch,
  type SetStateAction,
} from 'react';
import type { User } from '@supabase/supabase-js';
import type { NoteTab, SyncStatus, LanguageId, CloudMeta, CloudNoteRow } from '../types';
import { supabase } from '../lib/supabase';
import { generateId } from '../utils/id';
import { createDefaultTab, isSameContent, nextTabPosition } from '../utils/tabs';
import { getScopedStorageKey } from '../lib/constants';

const TRASH_STORAGE_KEY = 'cloudpad_trash_v1';
const PENDING_HARD_DELETES_KEY = 'cloudpad_pending_hard_deletes_v1';

interface UseSyncEngineParams {
  user: User | null;
  setUser: Dispatch<SetStateAction<User | null>>;
  tabs: NoteTab[];
  setTabs: Dispatch<SetStateAction<NoteTab[]>>;
  setActiveTabId: (id: string) => void;
  tabsRef: { current: NoteTab[] };
  dirtyIdsRef: { current: Set<string> };
  mutateDirty: (fn: (s: Set<string>) => void) => void;
  clearDirty: () => void;
  pendingDeletesRef: { current: Set<string> };
  mutatePendingDeletes: (fn: (s: Set<string>) => void) => void;
  storageScope: string;
}

export function useSyncEngine({
  user,
  setUser,
  setTabs,
  setActiveTabId,
  tabsRef,
  dirtyIdsRef,
  mutateDirty,
  clearDirty,
  pendingDeletesRef,
  mutatePendingDeletes,
  storageScope,
}: UseSyncEngineParams) {
  const [syncStatus, setSyncStatus] = useState<SyncStatus>('guest');
  const [isOnline, setIsOnline] = useState<boolean>(navigator.onLine);
  const [cloudMetaCount, setCloudMetaCount] = useState<number>(0);
  const [lastDebugEvent, setLastDebugEvent] = useState<string>('');

  const readTrashedTabs = useCallback((): NoteTab[] => {
    try {
      const raw = localStorage.getItem(
        getScopedStorageKey(TRASH_STORAGE_KEY, storageScope)
      );
      const parsed = raw ? JSON.parse(raw) : [];
      return Array.isArray(parsed) ? (parsed as NoteTab[]) : [];
    } catch {
      return [];
    }
  }, [storageScope]);
  const [trashedTabs, setTrashedTabs] = useState<NoteTab[]>(() => readTrashedTabs());
  const storageScopeRef = useRef(storageScope);

  const trashedTabsRef = useRef<NoteTab[]>(trashedTabs);
  const pendingHardDeletesRef = useRef<Set<string>>(new Set());
  const restoringIdsRef = useRef<Set<string>>(new Set());

  const saveTimersRef = useRef<Record<string, ReturnType<typeof setTimeout>>>({});
  const cloudMetaRef = useRef<Record<string, CloudMeta>>({});
  const isFlushingRef = useRef(false);
  const flushAgainRef = useRef(false);
  const userRef = useRef<User | null>(null);
  const resyncRef = useRef<(() => void) | null>(null);
  const flushSyncRef = useRef<() => Promise<void>>(async () => {});

  useEffect(() => {
    if (storageScopeRef.current !== storageScope) return;
    trashedTabsRef.current = trashedTabs;
    try {
      localStorage.setItem(
        getScopedStorageKey(TRASH_STORAGE_KEY, storageScope),
        JSON.stringify(trashedTabs)
      );
    } catch {}
  }, [trashedTabs, storageScope]);

  useEffect(() => {
    if (storageScopeRef.current === storageScope) return;
    storageScopeRef.current = storageScope;
    const nextTrash = readTrashedTabs();
    trashedTabsRef.current = nextTrash;
    pendingHardDeletesRef.current.clear();
    restoringIdsRef.current.clear();
    try {
      const raw = localStorage.getItem(
        getScopedStorageKey(PENDING_HARD_DELETES_KEY, storageScope)
      );
      const parsed = raw ? JSON.parse(raw) : [];
      if (Array.isArray(parsed)) {
        pendingHardDeletesRef.current = new Set(
          parsed.filter((id): id is string => typeof id === 'string')
        );
      }
    } catch {}
    cloudMetaRef.current = {};
    setCloudMetaCount(0);
    setTrashedTabs(nextTrash);
  }, [storageScope, readTrashedTabs]);

  useEffect(() => {
    try {
      const raw = localStorage.getItem(
        getScopedStorageKey(PENDING_HARD_DELETES_KEY, storageScope)
      );
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) {
          pendingHardDeletesRef.current = new Set(parsed);
        }
      }
    } catch {}
  }, [storageScope]);

  useEffect(() => {
    userRef.current = user;
    if (!user) {
      clearDirty();
    }
  }, [user, clearDirty]);

  useEffect(() => {
    const timers = saveTimersRef.current;
    return () => {
      Object.values(timers).forEach((t) => clearTimeout(t));
    };
  }, [storageScope]);

  const mutatePendingHardDeletes = useCallback((fn: (s: Set<string>) => void) => {
    fn(pendingHardDeletesRef.current);
    try {
      localStorage.setItem(
        getScopedStorageKey(PENDING_HARD_DELETES_KEY, storageScope),
        JSON.stringify(Array.from(pendingHardDeletesRef.current))
      );
    } catch {}
  }, [storageScope]);

  const clearSaveTimer = useCallback((id: string) => {
    if (saveTimersRef.current[id]) {
      clearTimeout(saveTimersRef.current[id]);
      delete saveTimersRef.current[id];
    }
  }, []);

  const upsertTrashedTab = useCallback((tab: NoteTab) => {
    if (!tab.deleted_at) return;
    if (pendingHardDeletesRef.current.has(tab.id)) return;
    setTrashedTabs((prev) => {
      const exists = prev.some((t) => t.id === tab.id);
      const next = exists
        ? prev.map((t) => (t.id === tab.id ? { ...t, ...tab } : t))
        : [...prev, tab];
      next.sort((a, b) => {
        const ta = a.deleted_at ? new Date(a.deleted_at).getTime() : 0;
        const tb = b.deleted_at ? new Date(b.deleted_at).getTime() : 0;
        return tb - ta;
      });
      return next;
    });
  }, []);

  const removeFromTrash = useCallback((id: string) => {
    setTrashedTabs((prev) => {
      const next = prev.filter((t) => t.id !== id);
      trashedTabsRef.current = next;
      return next;
    });
  }, []);

  const handleTabClosedLocally = useCallback(
    (tab: NoteTab) => {
      const now = new Date().toISOString();
      const trashed: NoteTab = {
        ...tab,
        deleted_at: now,
        updated_at: now,
      };
      upsertTrashedTab(trashed);
      setLastDebugEvent(`Dipindah ke Sampah: ${tab.title}`);
    },
    [upsertTrashedTab]
  );

  const performOptimisticSave = useCallback(
    async (
      tabToSave: NoteTab,
      currentUser: User
    ): Promise<'saved' | 'deleted-remote' | 'error'> => {
      const client = supabase;
      if (!client) return 'error';

      const prevMeta = cloudMetaRef.current[tabToSave.id];
      const isRestoring = restoringIdsRef.current.has(tabToSave.id);

      const { data: rawCloudRow, error: fetchErr } = await client
        .from('notes')
        .select('id, title, content, language, position, updated_at, deleted_at')
        .eq('id', tabToSave.id)
        .eq('user_id', currentUser.id)
        .maybeSingle();

      if (fetchErr) {
        setLastDebugEvent(`Fetch gagal: ${fetchErr.message}`);
        return 'error';
      }

      const cloudRow = rawCloudRow as CloudNoteRow | null;

      if (cloudRow) {
        const cloudUpdatedAt = cloudRow.updated_at;
        const cloudDeletedAt = cloudRow.deleted_at ?? null;

        if (cloudDeletedAt && !isRestoring) {
          const deletedTime = new Date(cloudDeletedAt).getTime();
          const localTime = new Date(tabToSave.updated_at).getTime();
          const shouldRescue = localTime > deletedTime;

          let conflictCopy: NoteTab | null = null;
          if (shouldRescue) {
            const conflictTitle = `conflict-${tabToSave.title}`;
            const exists = tabsRef.current.some(
              (x) => x.title === conflictTitle && x.content === tabToSave.content
            );
            if (!exists) {
              conflictCopy = {
                ...tabToSave,
                id: generateId(),
                title: conflictTitle,
                position: Math.max(0, ...tabsRef.current.map((x) => x.position)) + 1,
                updated_at: new Date().toISOString(),
                deleted_at: null,
              };
            }
          }

          mutateDirty((s) => {
            s.delete(tabToSave.id);
            if (conflictCopy) s.add(conflictCopy.id);
          });
          mutatePendingDeletes((s) => s.delete(tabToSave.id));

          setTabs((prev) => {
            const filtered = prev.filter((t) => t.id !== tabToSave.id);
            const nextBase = conflictCopy ? [...filtered, conflictCopy] : filtered;
            const next = nextBase.length > 0 ? nextBase : [createDefaultTab(1)];
            tabsRef.current = next;
            return next;
          });

          cloudMetaRef.current[tabToSave.id] = {
            updated_at: cloudUpdatedAt,
            deleted_at: cloudDeletedAt,
          };
          setCloudMetaCount(Object.keys(cloudMetaRef.current).length);

          if (conflictCopy) {
            flushAgainRef.current = true;
            setLastDebugEvent(`Tombstone menang, lokal -> ${conflictCopy.title}`);
          } else {
            setLastDebugEvent(`Tombstone menang: ${tabToSave.title}`);
          }
          return 'deleted-remote';
        }

        if (!isRestoring) {
          const remoteChangedSinceMeta =
            Boolean(prevMeta) && prevMeta.updated_at !== cloudUpdatedAt;

          const contentDiffers =
            cloudRow.title !== tabToSave.title ||
            cloudRow.content !== tabToSave.content ||
            cloudRow.language !== tabToSave.language ||
            cloudRow.position !== tabToSave.position;

          if (remoteChangedSinceMeta && contentDiffers) {
            const remoteTime = new Date(cloudUpdatedAt).getTime();
            const localTime = new Date(tabToSave.updated_at).getTime();

            if (remoteTime >= localTime) {
              const conflictTitle = `conflict-${tabToSave.title}`;
              const conflictCopy: NoteTab = {
                ...tabToSave,
                id: generateId(),
                title: conflictTitle,
                position: Math.max(0, ...tabsRef.current.map((x) => x.position)) + 1,
                updated_at: new Date().toISOString(),
                deleted_at: null,
              };

              setTabs((prev) => {
                const next = [
                  ...prev.map((t) =>
                    t.id === tabToSave.id
                      ? {
                          ...t,
                          title: cloudRow.title,
                          content: cloudRow.content,
                          language: cloudRow.language,
                          position: cloudRow.position,
                          updated_at: cloudUpdatedAt,
                          deleted_at: null,
                        }
                      : t
                  ),
                  conflictCopy,
                ];
                tabsRef.current = next;
                return next;
              });

              mutateDirty((s) => {
                s.delete(tabToSave.id);
                s.add(conflictCopy.id);
              });

              flushAgainRef.current = true;

              cloudMetaRef.current[tabToSave.id] = {
                updated_at: cloudUpdatedAt,
                deleted_at: cloudDeletedAt,
              };
              setCloudMetaCount(Object.keys(cloudMetaRef.current).length);
              setLastDebugEvent(`Konflik: remote menang, lokal -> ${conflictTitle}`);
              return 'saved';
            }
          }
        }
      }

      const { error: upsertErr } = await client.from('notes').upsert({
        id: tabToSave.id,
        user_id: currentUser.id,
        title: tabToSave.title,
        content: tabToSave.content,
        language: tabToSave.language,
        position: tabToSave.position,
        updated_at: tabToSave.updated_at,
        deleted_at: null,
      });

      if (upsertErr) {
        setLastDebugEvent(`Upsert gagal: ${upsertErr.message}`);
        return 'error';
      }

      if (isRestoring) {
        restoringIdsRef.current.delete(tabToSave.id);
        removeFromTrash(tabToSave.id);
      }

      cloudMetaRef.current[tabToSave.id] = {
        updated_at: tabToSave.updated_at,
        deleted_at: null,
      };
      setCloudMetaCount(Object.keys(cloudMetaRef.current).length);
      mutateDirty((s) => s.delete(tabToSave.id));
      return 'saved';
    },
    [mutateDirty, mutatePendingDeletes, removeFromTrash, setTabs, tabsRef]
  );

  const flushSync = useCallback(async () => {
    if (isFlushingRef.current) {
      flushAgainRef.current = true;
      return;
    }

    isFlushingRef.current = true;
    let pass = 0;
    try {
      do {
        flushAgainRef.current = false;
        pass += 1;
        if (pass > 5) break;

        const client = supabase;
        const currentUser = userRef.current;
        if (!client || !currentUser || !navigator.onLine) break;

        setSyncStatus('syncing');

        for (const id of Array.from(pendingHardDeletesRef.current)) {
          const { error } = await client
            .from('notes')
            .delete()
            .eq('id', id)
            .eq('user_id', currentUser.id);

          if (error) {
            setLastDebugEvent(`Hard-delete gagal: ${error.message}`);
            break;
          }
          mutatePendingHardDeletes((s) => s.delete(id));
        }

        for (const id of Array.from(pendingDeletesRef.current)) {
          const nowIso = new Date().toISOString();
          const { error } = await client
            .from('notes')
            .update({ deleted_at: nowIso, updated_at: nowIso })
            .eq('id', id)
            .eq('user_id', currentUser.id);

          if (error) {
            setLastDebugEvent(`Soft-delete gagal: ${error.message}`);
            break;
          }
          mutatePendingDeletes((s) => s.delete(id));
          cloudMetaRef.current[id] = { updated_at: nowIso, deleted_at: nowIso };
          setTrashedTabs((prev) =>
            prev.map((t) =>
              t.id === id ? { ...t, deleted_at: nowIso, updated_at: nowIso } : t
            )
          );
        }

        const dirtyTabs = tabsRef.current.filter((t) => dirtyIdsRef.current.has(t.id));
        for (const t of dirtyTabs) {
          if (pendingDeletesRef.current.has(t.id)) {
            mutateDirty((s) => s.delete(t.id));
            continue;
          }

          const result = await performOptimisticSave(t, currentUser);
          if (result === 'error') break;
        }

        setCloudMetaCount(Object.keys(cloudMetaRef.current).length);

        if (
          dirtyIdsRef.current.size > 0 ||
          pendingDeletesRef.current.size > 0 ||
          pendingHardDeletesRef.current.size > 0
        ) {
          setSyncStatus('error');
        } else {
          setSyncStatus('synced');
          setLastDebugEvent(`Synced ${new Date().toLocaleTimeString()}`);
        }
      } while (flushAgainRef.current);
    } finally {
      isFlushingRef.current = false;
    }
  }, [
    dirtyIdsRef,
    mutateDirty,
    mutatePendingDeletes,
    mutatePendingHardDeletes,
    pendingDeletesRef,
    performOptimisticSave,
    tabsRef,
  ]);

  useEffect(() => {
    flushSyncRef.current = flushSync;
  }, [flushSync]);

  useEffect(() => {
    const handler = () => {
      if (userRef.current) void flushSync();
    };
    window.addEventListener('pagehide', handler);
    return () => window.removeEventListener('pagehide', handler);
  }, [flushSync]);

  useEffect(() => {
    const handleOnline = () => {
      setIsOnline(true);
      setLastDebugEvent('Event: online');
      if (!userRef.current) return;
      if (resyncRef.current) {
        void resyncRef.current();
      } else {
        void flushSync();
      }
    };
    const handleOffline = () => {
      setIsOnline(false);
      setLastDebugEvent('Event: offline');
    };
    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);
    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, [flushSync]);

  useEffect(() => {
    const handleVisibility = () => {
      if (document.visibilityState === 'visible') {
        setIsOnline(navigator.onLine);
        if (!userRef.current) return;
        if (resyncRef.current) {
          void resyncRef.current();
        } else {
          void flushSync();
        }
      }
    };
    document.addEventListener('visibilitychange', handleVisibility);
    return () => document.removeEventListener('visibilitychange', handleVisibility);
  }, [flushSync]);

  const userId = user?.id ?? null;

  useEffect(() => {
    const client = supabase;
    if (!client || !userId) {
      setSyncStatus('guest');
      resyncRef.current = null;
      return;
    }

    let isMounted = true;
    let channel: ReturnType<typeof client.channel> | null = null;

    const setupRealtime = () => {
      if (channel || !isMounted) return;
      channel = client
        .channel(`notes-sync-${userId}`)
        .on(
          'postgres_changes',
          {
            event: '*',
            schema: 'public',
            table: 'notes',
            filter: `user_id=eq.${userId}`,
          },
          (payload) => {
            if (payload.eventType === 'INSERT' || payload.eventType === 'UPDATE') {
              const incoming = payload.new as NoteTab;

              if (pendingHardDeletesRef.current.has(incoming.id)) return;

              cloudMetaRef.current[incoming.id] = {
                updated_at: incoming.updated_at,
                deleted_at: incoming.deleted_at ?? null,
              };
              setCloudMetaCount(Object.keys(cloudMetaRef.current).length);

              if (incoming.deleted_at) {
                upsertTrashedTab(incoming);

                const local = tabsRef.current.find((t) => t.id === incoming.id);
                const deletedTime = new Date(incoming.deleted_at).getTime();
                let conflictCopy: NoteTab | null = null;

                if (local && new Date(local.updated_at).getTime() > deletedTime) {
                  const conflictTitle = `conflict-${local.title}`;
                  const exists = tabsRef.current.some(
                    (x) => x.title === conflictTitle && x.content === local.content
                  );
                  if (!exists) {
                    conflictCopy = {
                      id: generateId(),
                      title: conflictTitle,
                      content: local.content,
                      language: local.language as LanguageId,
                      position: nextTabPosition(tabsRef.current),
                      updated_at: new Date().toISOString(),
                      deleted_at: null,
                    };
                  }
                }

                mutateDirty((s) => {
                  s.delete(incoming.id);
                  if (conflictCopy) s.add(conflictCopy.id);
                });
                mutatePendingDeletes((s) => s.delete(incoming.id));

                setTabs((prev) => {
                  const filtered = prev.filter((t) => t.id !== incoming.id);
                  const nextBase = conflictCopy ? [...filtered, conflictCopy] : filtered;
                  const next = nextBase.length > 0 ? nextBase : [createDefaultTab(1)];
                  tabsRef.current = next;
                  return next;
                });

                if (conflictCopy) {
                  setLastDebugEvent(`Tombstone menang, lokal -> ${conflictCopy.title}`);
                  void flushSync();
                } else {
                  setLastDebugEvent(`Realtime tombstone: ${incoming.title}`);
                }
                return;
              }

              removeFromTrash(incoming.id);

              if (pendingDeletesRef.current.has(incoming.id)) return;

              const local = tabsRef.current.find((t) => t.id === incoming.id);
              if (local) {
                const incomingTime = new Date(incoming.updated_at).getTime();
                const localTime = new Date(local.updated_at).getTime();

                if (isSameContent(incoming, local)) {
                  mutateDirty((s) => s.delete(incoming.id));
                  return;
                }

                if (incomingTime <= localTime) return;

                mutateDirty((s) => s.delete(incoming.id));
                setTabs((prev) => {
                  const next = prev.map((t) =>
                    t.id === incoming.id ? { ...t, ...incoming, deleted_at: null } : t
                  );
                  tabsRef.current = next;
                  return next;
                });
                setLastDebugEvent(`Realtime update: ${incoming.title}`);
              } else {
                setTabs((prev) => {
                  const next = [...prev, { ...incoming, deleted_at: null }];
                  tabsRef.current = next;
                  return next;
                });
              }
            } else if (payload.eventType === 'DELETE') {
              const deletedId = payload.old?.id as string | undefined;
              if (!deletedId || pendingDeletesRef.current.has(deletedId)) return;
              delete cloudMetaRef.current[deletedId];
              setCloudMetaCount(Object.keys(cloudMetaRef.current).length);
              removeFromTrash(deletedId);
              setTabs((prev) => {
                const filtered = prev.filter((t) => t.id !== deletedId);
                const next = filtered.length > 0 ? filtered : [createDefaultTab(1)];
                tabsRef.current = next;
                return next;
              });
            }
          }
        )
        .subscribe();
    };

    const loadAndMergeNotes = async () => {
      if (!isMounted) return;

      if (!navigator.onLine) {
        setSyncStatus('offline');
        setupRealtime();
        return;
      }

      setSyncStatus('syncing');
      const { data: cloudNotes, error } = await client
        .from('notes')
        .select('*')
        .eq('user_id', userId)
        .order('position', { ascending: true });

      if (!isMounted) return;
      if (error) {
        console.error('Failed to fetch notes:', error);
        setSyncStatus('error');
        setLastDebugEvent(`Load gagal: ${error.message}`);
        setupRealtime();
        return;
      }

      const existingCloud = ((cloudNotes || []) as NoteTab[]).filter(
        (n) => !pendingHardDeletesRef.current.has(n.id)
      );

      const cloudActiveById = new Map<string, NoteTab>();
      const cloudTrashedById = new Map<string, NoteTab>();
      const nextMeta: Record<string, CloudMeta> = {};

      for (const n of existingCloud) {
        nextMeta[n.id] = {
          updated_at: n.updated_at,
          deleted_at: n.deleted_at ?? null,
        };
        if (n.deleted_at) {
          cloudTrashedById.set(n.id, n);
        } else {
          cloudActiveById.set(n.id, n);
        }
      }
      cloudMetaRef.current = nextMeta;
      setCloudMetaCount(Object.keys(nextMeta).length);

      for (const id of pendingDeletesRef.current) {
        cloudActiveById.delete(id);
      }

      const merged: NoteTab[] = [];
      const existingConflictKeys = new Set(
        tabsRef.current
          .filter((x) => x.title.startsWith('conflict-'))
          .map((x) => `${x.title}::${x.content}`)
      );

      const maxInitialPos = Math.max(
        0,
        ...tabsRef.current.map((t) => t.position),
        ...existingCloud.map((c) => c.position)
      );

      const pushConflictCopy = (
        loser: NoteTab,
        baseTitle: string,
        position: number
      ) => {
        const conflictTitle = `conflict-${baseTitle}`;
        const key = `${conflictTitle}::${loser.content}`;
        if (existingConflictKeys.has(key)) return;
        existingConflictKeys.add(key);

        const conflictCopy: NoteTab = {
          id: generateId(),
          title: conflictTitle,
          content: loser.content,
          language: loser.language as LanguageId,
          position,
          updated_at: new Date().toISOString(),
          deleted_at: null,
        };
        merged.push(conflictCopy);
        mutateDirty((s) => s.add(conflictCopy.id));
        setLastDebugEvent(`Konflik disimpan: ${conflictTitle}`);
      };

      for (const t of tabsRef.current) {
        if (pendingDeletesRef.current.has(t.id)) continue;

        const cloudTrashed = cloudTrashedById.get(t.id);
        if (cloudTrashed) {
          if (restoringIdsRef.current.has(t.id)) {
            merged.push({ ...t, deleted_at: null });
            mutateDirty((s) => s.add(t.id));
          } else {
            const deletedTime = new Date(cloudTrashed.deleted_at || '').getTime();
            const localTime = new Date(t.updated_at).getTime();
            if (localTime > deletedTime) {
              pushConflictCopy(t, t.title, maxInitialPos + 1);
            }
            mutateDirty((s) => s.delete(t.id));
            mutatePendingDeletes((s) => s.delete(t.id));
          }
          continue;
        }

        const cloud = cloudActiveById.get(t.id);
        if (cloud) {
          cloudActiveById.delete(t.id);

          if (isSameContent(t, cloud)) {
            merged.push({ ...cloud, deleted_at: null });
            mutateDirty((s) => s.delete(t.id));
            continue;
          }

          if (restoringIdsRef.current.has(t.id)) {
            merged.push({ ...t, deleted_at: null });
            mutateDirty((s) => s.add(t.id));
            continue;
          }

          const localTime = new Date(t.updated_at).getTime();
          const cloudTime = new Date(cloud.updated_at).getTime();

          if (cloudTime >= localTime) {
            merged.push({ ...cloud, deleted_at: null });
            mutateDirty((s) => s.delete(t.id));
            pushConflictCopy(t, t.title, maxInitialPos + 1);
          } else {
            merged.push({ ...t, deleted_at: null });
            mutateDirty((s) => s.add(t.id));
            pushConflictCopy(cloud, cloud.title, maxInitialPos + 1);
          }
          continue;
        }

        if (t.content.trim().length > 0 && t.title !== 'welcome.md') {
          merged.push({ ...t, deleted_at: null });
          mutateDirty((s) => s.add(t.id));
        } else {
          merged.push({ ...t, deleted_at: null });
        }
      }

      for (const cloud of cloudActiveById.values()) {
        if (!cloud.deleted_at) {
          merged.push({ ...cloud, deleted_at: null });
        }
      }

      merged.sort((a, b) => a.position - b.position);
      const finalTabs = merged.length > 0 ? merged : [createDefaultTab(1)];

      tabsRef.current = finalTabs;
      setTabs(finalTabs);

      const trashedMap = new Map<string, NoteTab>();

      for (const localTrash of trashedTabsRef.current) {
        if (pendingHardDeletesRef.current.has(localTrash.id)) continue;
        if (
          pendingDeletesRef.current.has(localTrash.id) ||
          cloudTrashedById.has(localTrash.id)
        ) {
          trashedMap.set(localTrash.id, localTrash);
        }
      }

      for (const cloudTrash of cloudTrashedById.values()) {
        trashedMap.set(cloudTrash.id, cloudTrash);
      }

      const finalTrashed = Array.from(trashedMap.values()).sort((a, b) => {
        const ta = a.deleted_at ? new Date(a.deleted_at).getTime() : 0;
        const tb = b.deleted_at ? new Date(b.deleted_at).getTime() : 0;
        return tb - ta;
      });

      trashedTabsRef.current = finalTrashed;
      setTrashedTabs(finalTrashed);

      setupRealtime();

      if (
        dirtyIdsRef.current.size > 0 ||
        pendingDeletesRef.current.size > 0 ||
        pendingHardDeletesRef.current.size > 0
      ) {
        await flushSync();
      } else {
        setSyncStatus(navigator.onLine ? 'synced' : 'offline');
        setLastDebugEvent(`Loaded ${new Date().toLocaleTimeString()}`);
      }
    };

    resyncRef.current = () => {
      void loadAndMergeNotes();
    };

    loadAndMergeNotes();

    return () => {
      isMounted = false;
      resyncRef.current = null;
      if (channel) client.removeChannel(channel);
    };
  }, [
    userId,
    flushSync,
    mutateDirty,
    mutatePendingDeletes,
    upsertTrashedTab,
    removeFromTrash,
    dirtyIdsRef,
    pendingDeletesRef,
    setTabs,
    tabsRef,
  ]);

  const scheduleCloudSave = useCallback(
    (tabToSave: NoteTab) => {
      const client = supabase;
      const currentUser = userRef.current;
      if (!client || !currentUser) return;

      if (pendingDeletesRef.current.has(tabToSave.id)) return;

      mutateDirty((s) => s.add(tabToSave.id));

      if (!navigator.onLine) {
        setSyncStatus('offline');
        return;
      }

      setSyncStatus('syncing');
      clearSaveTimer(tabToSave.id);

      saveTimersRef.current[tabToSave.id] = setTimeout(async () => {
        delete saveTimersRef.current[tabToSave.id];

        if (
          pendingDeletesRef.current.has(tabToSave.id) ||
          !tabsRef.current.some((t) => t.id === tabToSave.id)
        ) {
          mutateDirty((s) => s.delete(tabToSave.id));
          return;
        }

        const latest = tabsRef.current.find((t) => t.id === tabToSave.id);
        if (!latest) return;

        const result = await performOptimisticSave(latest, currentUser);
        if (result === 'error') {
          setSyncStatus(navigator.onLine ? 'error' : 'offline');
          return;
        }

        if (dirtyIdsRef.current.size > 0 || pendingDeletesRef.current.size > 0) {
          void flushSync();
        } else {
          setSyncStatus('synced');
          setLastDebugEvent(`Saved ${new Date().toLocaleTimeString()}`);
        }
      }, 800);
    },
    [
      clearSaveTimer,
      dirtyIdsRef,
      flushSync,
      mutateDirty,
      pendingDeletesRef,
      performOptimisticSave,
      tabsRef,
    ]
  );

  const restoreTrashedTab = useCallback(
    (tab: NoteTab) => {
      restoringIdsRef.current.add(tab.id);
      mutatePendingDeletes((s) => s.delete(tab.id));
      mutatePendingHardDeletes((s) => s.delete(tab.id));
      removeFromTrash(tab.id);

      const restored: NoteTab = {
        ...tab,
        deleted_at: null,
        updated_at: new Date().toISOString(),
        position: nextTabPosition(tabsRef.current),
      };

      // PENTING: update tabsRef secara sinkron SEBELUM flushSync dipanggil
      const filtered = tabsRef.current.filter((t) => t.id !== restored.id);
      const next = [...filtered, restored];
      tabsRef.current = next;
      setTabs(next);

      setActiveTabId(restored.id);
      mutateDirty((s) => s.add(restored.id));

      if (navigator.onLine && userRef.current) {
        void flushSyncRef.current();
      } else {
        setSyncStatus('offline');
      }
      setLastDebugEvent(`Dipulihkan: ${restored.title}`);
    },
    [
      mutateDirty,
      mutatePendingDeletes,
      mutatePendingHardDeletes,
      removeFromTrash,
      setActiveTabId,
      setTabs,
      tabsRef,
    ]
  );

  const permanentDeleteTrashedTab = useCallback(
    (id: string) => {
      removeFromTrash(id);
      mutatePendingDeletes((s) => s.delete(id));
      mutateDirty((s) => s.delete(id));
      delete cloudMetaRef.current[id];
      setCloudMetaCount(Object.keys(cloudMetaRef.current).length);
      mutatePendingHardDeletes((s) => s.add(id));
      setLastDebugEvent(`Hapus permanen antre: ${id.slice(0, 6)}`);

      if (navigator.onLine && userRef.current) {
        void flushSyncRef.current();
      }
    },
    [
      mutateDirty,
      mutatePendingDeletes,
      mutatePendingHardDeletes,
      removeFromTrash,
    ]
  );

  const emptyTrash = useCallback(() => {
    const ids = trashedTabsRef.current.map((t) => t.id);
    if (ids.length === 0) return;

    const nextTrash: NoteTab[] = [];
    trashedTabsRef.current = nextTrash;
    setTrashedTabs(nextTrash);

    mutatePendingDeletes((s) => {
      ids.forEach((id) => s.delete(id));
    });
    mutateDirty((s) => {
      ids.forEach((id) => s.delete(id));
    });
    mutatePendingHardDeletes((s) => {
      ids.forEach((id) => s.add(id));
    });
    ids.forEach((id) => {
      delete cloudMetaRef.current[id];
    });
    setCloudMetaCount(Object.keys(cloudMetaRef.current).length);
    setLastDebugEvent(`Kosongkan sampah: ${ids.length} tab`);

    if (navigator.onLine && userRef.current) {
      void flushSyncRef.current();
    }
  }, [
    mutateDirty,
    mutatePendingDeletes,
    mutatePendingHardDeletes,
  ]);

  const refreshTrashedTabs = useCallback(() => {
    if (resyncRef.current) {
      void resyncRef.current();
    }
  }, []);

  const handleLogout = useCallback(async () => {
    console.info('[CloudNote logout] started', { userId: userRef.current?.id ?? null });
    Object.values(saveTimersRef.current).forEach((timer) => clearTimeout(timer));
    saveTimersRef.current = {};

    // Never discard local work queues just to complete sign-out.
    if (userRef.current) {
      console.info('[CloudNote logout] flush started', {
        dirty: dirtyIdsRef.current.size,
        softDeletes: pendingDeletesRef.current.size,
        hardDeletes: pendingHardDeletesRef.current.size,
      });
      await flushSyncRef.current();
      console.info('[CloudNote logout] flush finished', {
        dirty: dirtyIdsRef.current.size,
        softDeletes: pendingDeletesRef.current.size,
        hardDeletes: pendingHardDeletesRef.current.size,
      });
      const hasPendingWork =
        dirtyIdsRef.current.size > 0 ||
        pendingDeletesRef.current.size > 0 ||
        pendingHardDeletesRef.current.size > 0;
      if (hasPendingWork) {
        console.warn('[CloudNote logout] aborted: pending work remains');
        window.alert(
          'Logout dibatalkan karena masih ada perubahan yang belum tersinkron. Periksa koneksi dan status sinkronisasi, lalu coba lagi.'
        );
        return;
      }
    }

    cloudMetaRef.current = {};
    setCloudMetaCount(0);
    if (supabase) {
      console.info('[CloudNote logout] Supabase signOut started');
      const { error } = await supabase.auth.signOut();
      if (error) {
        console.error('[CloudNote logout] Supabase signOut failed', error.message);
        window.alert(`Gagal logout: ${error.message}`);
        return;
      }
      console.info('[CloudNote logout] Supabase signOut succeeded');
    }
    clearDirty();
    setUser(null);
    setSyncStatus('guest');
    console.info('[CloudNote logout] completed');
  }, [
    clearDirty,
    dirtyIdsRef,
    pendingDeletesRef,
    setUser,
  ]);

  return {
    syncStatus,
    setSyncStatus,
    isOnline,
    cloudMetaCount,
    lastDebugEvent,
    setLastDebugEvent,
    flushSync,
    scheduleCloudSave,
    clearSaveTimer,
    resyncRef,
    handleLogout,
    userRef,
    trashedTabs,
    handleTabClosedLocally,
    restoreTrashedTab,
    permanentDeleteTrashedTab,
    emptyTrash,
    refreshTrashedTabs,
  };
}
