import { describe, expect, it, vi } from 'vitest';
import { uuidV4 } from '../lib/uuid';

describe('uuidV4', () => {
  it('uses randomUUID when available', () => {
    const randomUUID = vi.fn(() => '00000000-0000-4000-8000-000000000001');
    vi.stubGlobal('crypto', { randomUUID, getRandomValues: vi.fn() });
    expect(uuidV4()).toBe('00000000-0000-4000-8000-000000000001');
    expect(randomUUID).toHaveBeenCalledOnce();
    vi.unstubAllGlobals();
  });

  it('uses secure getRandomValues fallback when randomUUID is unavailable', () => {
    vi.stubGlobal('crypto', {
      getRandomValues(bytes: Uint8Array) {
        bytes.set([0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15]);
        return bytes;
      },
    });
    expect(uuidV4()).toBe('00010203-0405-4607-8809-0a0b0c0d0e0f');
    vi.unstubAllGlobals();
  });

  it('fails instead of using an insecure fallback when Web Crypto is unavailable', () => {
    vi.stubGlobal('crypto', undefined);
    expect(() => uuidV4()).toThrow('Secure UUID generation is unavailable');
    vi.unstubAllGlobals();
  });
});
