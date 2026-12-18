// Hanya untuk menjalankan tes di lingkungan tanpa internet: memetakan API Vitest ke node:test.
// Di proyek normal, jalankan `npm test` (Vitest sungguhan).
import { describe as d, it as i } from 'node:test';
import assert from 'node:assert/strict';
export const describe = d;
export const it = i;
export const test = i;
function mk(v, neg = false) {
  const chk = (c, msg) => { if (neg ? c : !c) throw new assert.AssertionError({ message: (neg ? 'NOT ' : '') + msg }); };
  const o = {
    toBe: (e) => chk(Object.is(v, e), `expected ${JSON.stringify(v)} toBe ${JSON.stringify(e)}`),
    toEqual: (e) => { let ok = true; try { assert.deepStrictEqual(v, e); } catch { ok = false; } chk(ok, `expected ${JSON.stringify(v)} toEqual ${JSON.stringify(e)}`); },
    toBeCloseTo: (e, p = 2) => chk(Math.abs(v - e) < 10 ** -p / 2, `expected ${v} close to ${e}`),
    toContain: (e) => chk(v.includes(e), `expected ${JSON.stringify(v)} toContain ${JSON.stringify(e)}`),
    toBeGreaterThan: (e) => chk(v > e, `${v} > ${e}`),
    toBeLessThan: (e) => chk(v < e, `${v} < ${e}`),
    toBeTruthy: () => chk(!!v, `${v} truthy`),
    toThrow: (e) => { let err = null; try { v(); } catch (x) { err = x; } const ok = err && (!e || (e instanceof RegExp ? e.test(err.message) : typeof e === 'function' ? err instanceof e : err.message.includes(e))); chk(ok, `expected throw ${e} got ${err && err.message}`); },
  };
  o.rejects = { toThrow: async (e) => { let err = null; try { await v; } catch (x) { err = x; } chk(err && (!e || (e instanceof RegExp ? e.test(err.message) : true)), `expected reject ${e} got ${err && err.message}`); } };
  return o;
}
export function expect(v) { const o = mk(v); o.not = mk(v, true); return o; }
