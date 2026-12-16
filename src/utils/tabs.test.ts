import { describe, it, expect, vi } from 'vitest';

vi.mock('./id', () => ({
  generateId: () => 'mock-id',
}));

import {
  createDefaultTab,
  nextTabPosition,
  createNewTab,
  isSameContent,
} from './tabs';
import type { NoteTab } from '../types';

const makeTab = (overrides: Partial<NoteTab> = {}): NoteTab => ({
  id: 'id-1',
  title: 'file.txt',
  content: 'hello',
  language: 'plaintext',
  position: 0,
  updated_at: '2026-01-01T00:00:00.000Z',
  deleted_at: null,
  ...overrides,
});

describe('tabs utils', () => {
  it('createDefaultTab(1) membuat welcome.md dengan bahasa markdown', () => {
    const tab = createDefaultTab(1);
    expect(tab.title).toBe('welcome.md');
    expect(tab.language).toBe('markdown');
    expect(tab.position).toBe(0);
    expect(tab.deleted_at).toBeNull();
    expect(tab.id).toBeTruthy();
  });

  it('createDefaultTab(index) membuat untitled-N.txt plaintext', () => {
    const tab = createDefaultTab(3);
    expect(tab.title).toBe('untitled-3.txt');
    expect(tab.language).toBe('plaintext');
    expect(tab.position).toBe(2);
  });

  it('nextTabPosition menghasilkan 1 untuk daftar kosong', () => {
    expect(nextTabPosition([])).toBe(1);
  });

  it('nextTabPosition memakai position tertinggi + 1', () => {
    expect(
      nextTabPosition([
        makeTab({ position: 0 }),
        makeTab({ id: 'id-2', position: 4 }),
      ])
    ).toBe(5);
  });

  it('createNewTab memberi position setelah tab terakhir', () => {
    const existing = [makeTab({ position: 2 })];
    const created = createNewTab(existing);
    expect(created.position).toBe(3);
    expect(created.title).toBe('untitled-2.txt');
  });

  it('isSameContent membandingkan title, content, language, position', () => {
    const a = makeTab();
    const b = makeTab();
    expect(isSameContent(a, b)).toBe(true);

    expect(isSameContent(a, makeTab({ content: 'beda' }))).toBe(false);
    expect(isSameContent(a, makeTab({ title: 'lain.txt' }))).toBe(false);
    expect(isSameContent(a, makeTab({ language: 'markdown' }))).toBe(false);
    expect(isSameContent(a, makeTab({ position: 9 }))).toBe(false);
  });
});
