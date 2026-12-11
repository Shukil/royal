import { describe, expect, it, vi } from 'vitest';
import { API_BASE, serverReachable } from './api';

// תשובה מדומה של fetch
const reply = (status, body) => async () => ({
  ok: status >= 200 && status < 300,
  status,
  json: async () => {
    if (typeof body === 'string') throw new SyntaxError('not json');
    return body;
  },
});

describe('serverReachable: האם השרת באמת עונה', () => {
  it('השרת עונה עם בדיקת החיים שלו', async () => {
    const fetchImpl = vi.fn(reply(200, { ok: true, db: true }));
    expect(await serverReachable(fetchImpl)).toBe(true);
    expect(fetchImpl).toHaveBeenCalledWith(`${API_BASE}/health`, expect.objectContaining({ cache: 'no-store' }));
  });

  it('Wi-Fi של ספינה בלי אינטרנט: הבקשה נכשלת', async () => {
    expect(await serverReachable(async () => {
      throw new TypeError('Failed to fetch');
    })).toBe(false);
  });

  it('דף ההתחברות של ה-Wi-Fi עונה במקום השרת (HTML)', async () => {
    expect(await serverReachable(reply(200, '<html>Welcome aboard</html>'))).toBe(false);
  });

  it('תשובה אחרת שאינה מהשרת שלנו, או שרת בלי מסד', async () => {
    expect(await serverReachable(reply(200, { hello: 'world' }))).toBe(false);
    expect(await serverReachable(reply(503, { ok: false, db: false }))).toBe(false);
    expect(await serverReachable(reply(302, {}))).toBe(false);
  });

  it('שרת שלא עונה בזמן נחשב לא זמין', async () => {
    vi.useFakeTimers();
    const hanging = (url, { signal }) => new Promise((_, reject) => {
      signal.addEventListener('abort', () => reject(new DOMException('aborted', 'AbortError')));
    });
    const result = serverReachable(hanging);
    await vi.advanceTimersByTimeAsync(10 * 1000);
    expect(await result).toBe(false);
    vi.useRealTimers();
  });
});
