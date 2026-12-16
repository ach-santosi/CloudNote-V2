import type { NoteTab } from '../types';
import { generateId } from './id';

export const createDefaultTab = (index = 1): NoteTab => ({
  id: generateId(),
  title: index === 1 ? 'welcome.md' : `untitled-${index}.txt`,
  content:
    index === 1
      ? `# Selamat Datang di CloudPad++\n\nEditor teks & kode modern bergaya Notepad++ dengan sinkronisasi lintas perangkat.\n\n- Klik **Sync Login** di pojok kanan atas untuk menyinkronkan catatan ke Laptop, iPad, dan HP.\n- Klik dua kali pada judul tab untuk mengganti nama (ekstensi seperti \`.js\`, \`.py\`, \`.json\` otomatis mengaktifkan syntax highlighting).\n`
      : '',
  language: index === 1 ? 'markdown' : 'plaintext',
  position: index - 1,
  updated_at: new Date().toISOString(),
  deleted_at: null,
});

export const nextTabPosition = (tabs: NoteTab[]): number =>
  Math.max(0, ...tabs.map((t) => t.position)) + 1;

export const createNewTab = (tabs: NoteTab[]): NoteTab => {
  const base = createDefaultTab(tabs.length + 1);
  return {
    ...base,
    position: nextTabPosition(tabs),
  };
};

export const isSameContent = (a: NoteTab, b: NoteTab): boolean =>
  a.title === b.title &&
  a.content === b.content &&
  a.language === b.language &&
  a.position === b.position;
