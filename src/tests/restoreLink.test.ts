import { createHash } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import { restoreByCode } from '../systems/restoreLink';
import { SaveManager } from '../systems/SaveManager';

const fresh = () => { const m = new Map<string, string>(); return new SaveManager({ getItem: (k) => m.get(k) ?? null, setItem: (k, v) => void m.set(k, v) }); };
const table = { [createHash('sha256').update('secret').digest('hex')]: { level: 102, coins: 500, gems: 40, stars: 30 } };

describe('restore link', () => {
  it('brings level, currencies and countries back', async () => {
    const s = fresh();
    expect(await restoreByCode('secret', s, table)).toBe(true);
    expect(s.data).toMatchObject({ currentLevel: 102, coins: 500, gems: 40, stars: 30, countries: ['italy', 'usa', 'japan'] });
    expect(Object.keys(s.data.completed)).toHaveLength(101);
    expect(s.load()).toEqual(s.data);
  });
  it('ignores a wrong code', async () => {
    const s = fresh(), before = structuredClone(s.data);
    for (const c of ['nope', '', 'constructor']) expect(await restoreByCode(c, s, table)).toBe(false);
    expect(s.data).toEqual(before);
  });
  it('does not set a further save back when opened again', async () => {
    const s = fresh();
    await restoreByCode('secret', s, table);
    s.data.currentLevel = 110; s.data.coins = 3;
    expect(await restoreByCode('secret', s, table)).toBe(false);
    expect(s.data).toMatchObject({ currentLevel: 110, coins: 3 });
  });
});
