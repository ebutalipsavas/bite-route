import { COUNTRIES } from '../data/gameData';
import type { SaveManager } from './SaveManager';

export interface Restore { level: number; coins: number; gems: number; stars: number }

/**
 * Progress lost by moving to another web address comes back through a private link: <game>/?kod=<code>.
 * Only the SHA-256 of a code is kept here, so the public source does not give the code away.
 * Delete an entry to switch its link off.
 */
const RESTORES: Record<string, Restore> = {
  'e610de5027bdb1d5ce72135668e80d48ce2c9f932e875434c3f01dda1bff55f6': { level: 102, coins: 1000001, gems: 1000000, stars: 100000 },
};

const sha256 = async (s: string) => [...new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s)))].map((b) => b.toString(16).padStart(2, '0')).join('');

/** Applies the code's progress. A save already at that level or further is left alone, so opening the link again never sets anyone back. */
export async function restoreByCode(code: string, sm: SaveManager, table = RESTORES): Promise<boolean> {
  const r = table[await sha256(code.trim())], d = sm.data;
  if (!r || d.currentLevel >= r.level) return false;
  d.currentLevel = r.level;
  for (let i = 1; i < r.level; i++) d.completed[i] = 3;
  d.coins = Math.max(d.coins, r.coins); d.gems = Math.max(d.gems, r.gems); d.stars = Math.max(d.stars, r.stars);
  for (const c of COUNTRIES) if (r.level >= c.levels[0] && !d.countries.includes(c.id)) d.countries.push(c.id);
  d.stats.levelsWon = Math.max(d.stats.levelsWon, r.level - 1);
  sm.save();
  return true;
}

/** Reads ?kod= once and takes it out of the address bar, so sharing the open page never shares the code. */
export async function restoreFromLink(sm: () => SaveManager) {
  const url = new URL(location.href), code = url.searchParams.get('kod');
  if (!code) return;
  url.searchParams.delete('kod');
  history.replaceState(null, '', url.href);
  await restoreByCode(code, sm());
}
