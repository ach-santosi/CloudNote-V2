export const LOCAL_STORAGE_KEY = 'cloudpad_tabs_v1';
export const ACTIVE_TAB_KEY = 'cloudpad_active_tab_v1';
export const THEME_KEY = 'cloudpad_theme_v1';
export const MANUAL_LANG_KEY = 'cloudpad_manual_lang_v1';
export const PENDING_DELETES_KEY = 'cloudpad_pending_deletes_v1';
export const MAX_FILE_SIZE = 5 * 1024 * 1024; // 5 MB

/** Keep guest data in its legacy namespace and isolate each signed-in account. */
export const getScopedStorageKey = (key: string, scope: string): string =>
  scope === 'guest' ? key : `${key}:${encodeURIComponent(scope)}`;
