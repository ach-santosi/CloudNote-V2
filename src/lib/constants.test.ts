import { describe, expect, it } from 'vitest';
import { getScopedStorageKey } from './constants';

describe('getScopedStorageKey', () => {
  it('keeps the legacy guest namespace for existing local notes', () => {
    expect(getScopedStorageKey('cloudpad_tabs_v1', 'guest')).toBe(
      'cloudpad_tabs_v1'
    );
  });

  it('isolates storage for each authenticated account', () => {
    expect(getScopedStorageKey('cloudpad_tabs_v1', 'user-a')).toBe(
      'cloudpad_tabs_v1:user-a'
    );
    expect(getScopedStorageKey('cloudpad_tabs_v1', 'user-b')).toBe(
      'cloudpad_tabs_v1:user-b'
    );
  });

  it('encodes account identifiers before using them in storage keys', () => {
    expect(getScopedStorageKey('cloudpad_tabs_v1', 'user/a')).toBe(
      'cloudpad_tabs_v1:user%2Fa'
    );
  });
});
