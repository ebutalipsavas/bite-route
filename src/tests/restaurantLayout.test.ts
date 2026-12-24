/// <reference types="node" />
import { describe, expect, it } from 'vitest';
import sharp from 'sharp';
import { COUNTRY, CUSTOMERS, HOST, INSIDE, LANTERNS, OUTSIDE, Spot, spotOf, VIEW } from '../data/restaurantLayout';
import COUNTRY_PROPS from '../data/countryProps.json';
import { COURIER_IDS, CUSTOMER_IDS } from '../systems/assets';

/** a picture at its place in the art, at half size (540 x 810): what counts is its real outline, not its box */
type Shape = { id: string; x0: number; y0: number; w: number; h: number; a: Uint8Array };
const PX = 540, PY = 810, SOLID = 100, TOUCH = 12; // a dozen soft edge pixels are not an overlap
const shape = async (id: string, file: string, s: Spot, half?: 0 | 1): Promise<Shape> => {
  const img = sharp(`public/assets/${file}.webp`), m = await img.metadata(), r = m.width! / m.height!;
  const hh = s.h ?? s.w! / r / 1.5, w = Math.round(hh * r * 1.5 * PX), h = Math.round(hh * PY);
  const a = await img.resize(w, h, { fit: 'fill' }).ensureAlpha().extractChannel(3).raw().toBuffer();
  const out = { id, x0: Math.round(s.x * PX - w / 2), y0: Math.round(s.y * PY - h * (s.origin ?? 1)), w, h, a: new Uint8Array(a) };
  if (half !== undefined) for (let i = 0; i < out.a.length; i++) if ((i % w < w / 2) !== (half === 0)) out.a[i] = 0; // one half of a picture that holds two pieces
  return out;
};
const rect = (id: string, x0: number, x1: number, y0: number, y1: number): Shape => { const w = Math.round((x1 - x0) * PX), h = Math.round((y1 - y0) * PY); return { id, x0: Math.round(x0 * PX), y0: Math.round(y0 * PY), w, h, a: new Uint8Array(w * h).fill(255) }; };
/** pixels that both pictures really cover */
const shared = (p: Shape, q: Shape) => {
  let n = 0;
  for (let y = Math.max(p.y0, q.y0); y < Math.min(p.y0 + p.h, q.y0 + q.h); y++) for (let x = Math.max(p.x0, q.x0); x < Math.min(p.x0 + p.w, q.x0 + q.w); x++)
    if (p.a[(y - p.y0) * p.w + x - p.x0] > SOLID && q.a[(y - q.y0) * q.w + x - q.x0] > SOLID) n++;
  return n;
};
const clashes = (list: Shape[], others = list, skip: (a: string, b: string) => boolean = () => false) =>
  list.flatMap((a, i) => (others === list ? list.slice(i + 1) : others).filter((b) => !skip(a.id, b.id) && shared(a, b) > TOUCH).map((b) => `${a.id} x ${b.id}: ${shared(a, b)}`));
const outOfView = (list: Shape[]) => list.filter((p) => {
  let x0 = Infinity, x1 = -1, y1 = -1;
  p.a.forEach((v, i) => { if (v > SOLID) { x0 = Math.min(x0, i % p.w); x1 = Math.max(x1, i % p.w); y1 = Math.max(y1, (i / p.w) | 0); } });
  return p.x0 + x0 < VIEW.x0 * PX - 2 || p.x0 + x1 > VIEW.x1 * PX + 2 || p.y0 + y1 > VIEW.bottom * PY;
}).map((p) => p.id);

/** every customer at both places in front of the door, with the order bubble over the head */
const lane = async () => [
  ...(await Promise.all(CUSTOMERS.spots.flatMap((s, i) => CUSTOMER_IDS.map((k) => shape(`customer${i}_${k}`, `customers/${k}`, { ...s, h: CUSTOMERS.h }))))),
  ...CUSTOMERS.spots.map((s, i) => rect(`order${i}`, s.x - 0.055, s.x + 0.055, s.y - CUSTOMERS.h - 0.08, s.y - CUSTOMERS.h)),
];
const DOOR = rect('door', 0.66, 0.86, 0.4, 0.64);
const kind = (id: string) => id.replace(/_\d$/, '');

describe('restaurant layout', () => {
  it('Italy outside: whatever options are bought, no piece covers another one, the door or a customer', async () => {
    const pieces = (await Promise.all(['oven', 'tables', 'garden', 'kitchen', 'counter', 'plants', 'fountain'].flatMap((id) => [0, 1, 2].map((o) => shape(`${id}_${o}`, `props/${id}_${o}`, spotOf(OUTSIDE[id], o))))));
    const lights = OUTSIDE.lights as Spot[], grand = OUTSIDE.grand as Spot[], w = pieces.length;
    const m = await sharp('public/assets/props/lights_1.webp').metadata(), quarter = (lights[1].h! * (m.width! / m.height!) * 1.5) / 4;
    pieces.push(await shape('lights_2', 'props/lights_2', lights[2]), await shape('lights_1', 'props/lights_1', { ...lights[1], x: LANTERNS[0] + quarter }, 0), await shape('lights_1', 'props/lights_1', { ...lights[1], x: LANTERNS[1] - quarter }, 1), await shape('grand_1', 'props/grand_1', grand[1]));
    expect(pieces.length).toBe(w + 4);
    // two options of one piece never show together; the bench stands under the flower arch, the foot of the street lamp behind a chair
    const pair = (a: string, b: string) => [a, b].sort().map((x) => (x === 'lights_2' ? 'lamp' : kind(x))).join();
    expect(clashes(pieces, pieces, (a, b) => kind(a) === kind(b) || ['garden,kitchen', 'lamp,tables'].includes(pair(a, b)))).toEqual([]);
    expect(clashes(pieces, [...await lane(), DOOR])).toEqual([]);
    expect(outOfView(pieces)).toEqual([]);
  });

  it('Italy inside: the eight pieces and the host, whichever courier it is, keep clear of each other', async () => {
    const pieces = await Promise.all(Object.entries(INSIDE).map(([id, s]) => shape(id, `interior/${id}`, s)));
    const hosts = await Promise.all(COURIER_IDS.flatMap((c) => ['stand', 'happy'].map((p) => shape(`${c}_${p}`, `characters/${c}/${c}_${p}`, HOST))));
    expect(clashes(pieces)).toEqual([]);
    expect(clashes(pieces, hosts)).toEqual([]);
    expect(outOfView(pieces)).toEqual([]);
  });

  it.each(Object.entries(COUNTRY_PROPS as Record<string, string[]>))('%s: six pieces, the door and the customers side by side', async (c, props) => {
    expect(Object.keys(COUNTRY[c]).sort()).toEqual([...props].sort());
    const pieces = await Promise.all(props.map((k) => shape(k, `cprops/${c}/${k}`, COUNTRY[c][k])));
    expect(clashes(pieces)).toEqual([]);
    expect(clashes(pieces, await lane())).toEqual([]);
    expect(outOfView(pieces)).toEqual([]);
  });

  it('pieces grow towards the viewer: nothing in front looks like a toy next to the customers', () => {
    for (const [c, plan] of Object.entries(COUNTRY)) for (const [k, s] of Object.entries(plan)) expect(s.h!, `${c} ${k}`).toBeGreaterThan(s.y > 0.85 ? 0.098 : 0.09);
  });
});
