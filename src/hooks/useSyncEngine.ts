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
import { createDefaultTab, isSameContent } from '../utils/tabs';

interface UseSyncEngineParams {
  user: User | null;
  setUser: Dispatch<SetStateAction<User | null>>;
  tabs: NoteTab[];
  setTabs: Dispatch<SetStateAction<NoteTab[]>>;
  tabsRef: { current: NoteTab[] };
  dirtyIdsRef: { current: Set<string> };
  mutateDirty: (fn: (s: Set<string>) => void) => void;
  clearDirty: () => void;
  pendingDeletesRef: { current: Set<string> };
  mutatePendingDeletes: (fn: (s: Set<string>) => void) => void;
}

export function useSyncEngine({
  user,
  setUser,
  setTabs,
  tabsRef,
  dirtyIdsRef,
  mutateDirty,
  clearDirty,
  pendingDeletesRef,
  mutatePendingDeletes,
}: UseSyncEngineParams) {
  const [syncStatus, setSyncStatus] = useState<SyncStatus>('guest');
  const [isOnline, setIsOnline] = useState<boolean>(navigator.onLine);
  const [cloudMetaCount, setCloudMetaCount] = useState<number>(0);
  const [lastDebugEvent, setLastDebugEvent] = useState<string>('');

  const saveTimersRef = useRef<Record<string, ReturnType<typeof setTimeout>>>({});
  const cloudMetaRef = useRef<Record<string, CloudMeta>>({});
  const isFlushingRef = useRef(false);
  const flushAgainRef = useRef(false);
  const userRef = useRef<User | null>(null);
  const resyncRef = useRef<(() => void) | null>(null);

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
  }, []);

  const clearSaveTimer = useCallback((id: string) => {
    if (saveTimersRef.current[id]) {
      clearTimeout(saveTimersRef.current[id]);
      delete saveTimersRef.current[id];
    }
  }, []);

  const performOptimisticSave = useCallback(
    async (
      tabToSave: NoteTab,
      currentUser: User
    ): Promise<'saved' | 'deleted-remote' | 'error'> => {
      const client = supabase;
      if (!client) return 'error';

      const prevMeta = cloudMetaRef.current[tabToSave.id];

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

        // Tombstone-wins: UUID yang sudah dihapus tidak dihidupkan lagi.
        // Jika ada editan offline setelah penghapusan, selamatkan sebagai conflict copy.
        if (cloudDeletedAt) {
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

      cloudMetaRef.current[tabToSave.id] = {
        updated_at: tabToSave.updated_at,
        deleted_at: null,
      };
      setCloudMetaCount(Object.keys(cloudMetaRef.current).length);
      mutateDirty((s) => s.delete(tabToSave.id));
      return 'saved';
    },
    [mutateDirty, mutatePendingDeletes, setTabs, tabsRef]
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

        if (dirtyIdsRef.current.size > 0 || pendingDeletesRef.current.size > 0) {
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
    pendingDeletesRef,
    performOptimisticSave,
    tabsRef,
  ]);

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

              cloudMetaRef.current[incoming.id] = {
                updated_at: incoming.updated_at,
                deleted_at: incoming.deleted_at ?? null,
              };
              setCloudMetaCount(Object.keys(cloudMetaRef.current).length);

              if (incoming.deleted_at) {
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
                      position: Math.max(0, ...tabsRef.current.map((x) => x.position)) + 1,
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

      const existingCloud = (cloudNotes || []) as NoteTab[];
      const cloudById = new Map(existingCloud.map((n) => [n.id, n]));

      const nextMeta: Record<string, CloudMeta> = {};
      for (const n of existingCloud) {
        nextMeta[n.id] = {
          updated_at: n.updated_at,
          deleted_at: n.deleted_at ?? null,
        };
      }
      cloudMetaRef.current = nextMeta;
      setCloudMetaCount(Object.keys(nextMeta).length);

      for (const id of pendingDeletesRef.current) {
        cloudById.delete(id);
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

        const cloud = cloudById.get(t.id);
        if (cloud) {
          cloudById.delete(t.id);

          // Tombstone-wins: jangan hidupkan UUID yang sama.
          if (cloud.deleted_at) {
            const deletedTime = new Date(cloud.deleted_at).getTime();
            const localTime = new Date(t.updated_at).getTime();

            if (localTime > deletedTime) {
              pushConflictCopy(t, t.title, maxInitialPos + 1);
            }
            mutateDirty((s) => s.delete(t.id));
            mutatePendingDeletes((s) => s.delete(t.id));
            continue;
          }

          if (isSameContent(t, cloud)) {
            merged.push({ ...cloud, deleted_at: null });
            mutateDirty((s) => s.delete(t.id));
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

      for (const cloud of cloudById.values()) {
        if (!cloud.deleted_at) {
          merged.push({ ...cloud, deleted_at: null });
        }
      }

      merged.sort((a, b) => a.position - b.position);
      const finalTabs = merged.length > 0 ? merged : [createDefaultTab(1)];

      tabsRef.current = finalTabs;
      setTabs(finalTabs);

      setupRealtime();

      if (dirtyIdsRef.current.size > 0 || pendingDeletesRef.current.size > 0) {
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

  const handleLogout = useCallback(async () => {
    Object.values(saveTimersRef.current).forEach((t) => clearTimeout(t));
    saveTimersRef.current = {};
    clearDirty();
    mutatePendingDeletes((s) => s.clear());
    cloudMetaRef.current = {};
    setCloudMetaCount(0);
    if (supabase) await supabase.auth.signOut();
    setUser(null);
    setSyncStatus('guest');
  }, [clearDirty, mutatePendingDeletes, setUser]);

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
  };
}
