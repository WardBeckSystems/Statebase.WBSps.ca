/*! Copyright (c) 2016 Tony Kuzub, contributor and maintainer (i@like.audio). Licensed under the Apache License, Version 2.0 (http://www.apache.org/licenses/LICENSE-2.0). Ward-Beck Systems is a trademark (Ward-Beck.com - Ward-Beck.ca). */
/**
 * The STATEBASE's client (this repo's rust/, in the TAP as modules/Statebase.WBSps.ca, /api/statebase; user, 2026-12-09: "the channel names and selected
 * placement should be only 1 copy on the state a base", "the want and get", "a modules that just handles the state the
 * pipe growing thing... this is the statebase").
 *
 * What the user names and picks lives once, in the TAP: every window, every machine the same. The shared keys (SHARED)
 * are still read from this browser's storage, but a write is a WANT sent to the statebase, and the statebase's pipe
 * (GET ?since=1 on the page's flow, sent by the TAP only when it changes) GETS every change back into each window's storage, then says so (STATE_EVENT, the
 * key in its detail) for the views to draw again. Without the TAP: this browser's own, as before; when the TAP comes,
 * its copy wins, and a key only this browser has is given to it.
 */

const DAEMON = 'http://localhost:8467';
/** the keys the statebase holds: the placement on the map, its inputs, every name and tape, the router's picks */
const SHARED = [/^xtm\.placement\.(v1|inputs)$/, /\.names$/, /\.(tapes|tapecols|tapeink)$/, /^wr\.(fallback|rowRx)$/];
export const STATE_EVENT = 'xtm-state';
export const isShared = (k: string) => SHARED.some((r) => r.test(k));

let rev = 0;
let online = false;
/** the pipe as this window has read it: the latest changes, newest first (the STATE-A-BASE face shows it growing) */
export interface PipeRow { rev: number; key: string; value: unknown; at: number }
const pipe: PipeRow[] = [];
const PIPE_MAX = 64;
/** what the face shows */
export const statebase = {
  get rev() { return rev; },
  get online() { return online; },
  get pipe(): readonly PipeRow[] { return pipe; },
  /** the keys this window holds shared */
  keys(): string[] { const k: string[] = []; for (let i = 0; i < localStorage.length; i++) { const x = localStorage.key(i)!; if (isShared(x)) k.push(x); } return k.sort(); },
};
/** a change from the statebase being written in: not sent back */
let applying = false;
const setRaw = Storage.prototype.setItem, removeRaw = Storage.prototype.removeItem;

const parse = (v: string): unknown => { try { return JSON.parse(v); } catch { return v; } };
const raw = (v: unknown): string => (typeof v === 'string' ? v : JSON.stringify(v));

function want(body: Record<string, unknown>): void {
  if (!online) return;
  void fetch(`${DAEMON}/api/statebase`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) })
    .then((r) => r.json()).catch(() => {});
}

/** the statebase's values into this window's storage; the views told */
function apply(values: Record<string, unknown>): void {
  const keys = Object.keys(values).filter(isShared);
  if (!keys.length) return;
  applying = true;
  try {
    for (const k of keys) {
      const v = values[k];
      if (v === null) removeRaw.call(localStorage, k);
      else if (localStorage.getItem(k) !== raw(v)) setRaw.call(localStorage, k, raw(v));
    }
  } catch { /* private window */ } finally { applying = false; }
  window.dispatchEvent(new CustomEvent(STATE_EVENT, { detail: { keys } }));
}

function log(values: Record<string, unknown>, at: number): void {
  for (const [key, value] of Object.entries(values)) if (isShared(key)) pipe.unshift({ rev: at, key, value, at: Date.now() });
  pipe.length = Math.min(pipe.length, PIPE_MAX);
}

async function pull(): Promise<void> {
  try {
    const first = !online;
    // one steady target on the page's flow (the TAP sends it only when it changes; since=1 carries the removed keys
    // as null): no connection of its own (user, 2026-12-09: "no tap for a few seconds": a held long poll took one of
    // the browser's six connections to the TAP)
    const d = await (await fetch(`${DAEMON}/api/statebase${first ? '' : '?since=1'}`)).json() as { rev: number; values: Record<string, unknown> };
    if (!first && d.rev === rev) { online = true; return; }
    online = true;
    if (first) {
      // the TAP's copy wins; what only this browser has is given to it
      const mine: Record<string, unknown> = {};
      for (let i = 0; i < localStorage.length; i++) {
        const k = localStorage.key(i)!;
        if (isShared(k) && !(k in d.values)) mine[k] = parse(localStorage.getItem(k)!);
      }
      if (Object.keys(mine).length) want(mine);
    }
    // only what differs from this window's copy (the flow carries the whole list each time it changes)
    const changed = Object.fromEntries(Object.entries(d.values).filter(([k, v]) => isShared(k) && localStorage.getItem(k) !== (v === null ? null : raw(v))));
    if (d.rev !== rev) log(changed, d.rev);
    rev = d.rev;
    apply(changed);
  } catch {
    online = false;
  }
}

/** A shared key written here: every other view of this window told at once, as a fader's move shows on every copy of
 *  its rack (user, 2026-12-10: "colour changes needs to be pushed like fader changes": a tape coloured on one
 *  monitor's rack stayed the old colour on the others until the TAP's next word). Batched: one event a turn. */
let local: Set<string> | null = null;
function tell(k: string): void {
  if (!local) {
    local = new Set();
    queueMicrotask(() => { const keys = [...local!]; local = null; window.dispatchEvent(new CustomEvent(STATE_EVENT, { detail: { keys } })); });
  }
  local.add(k);
}

/** Start: writes of the shared keys become wants, the pipe read twice a second. */
export function startStatebase(): void {
  Storage.prototype.setItem = function (this: Storage, k: string, v: string) {
    setRaw.call(this, k, v);
    if (this === localStorage && !applying && isShared(k)) { want({ [k]: parse(v) }); tell(k); }
  };
  Storage.prototype.removeItem = function (this: Storage, k: string) {
    removeRaw.call(this, k);
    if (this === localStorage && !applying && isShared(k)) { want({ [k]: null }); tell(k); }
  };
  // once a second, read from the page's flow (no request of its own while the flow carries it); hidden: every 10 s
  void pull();
  window.setInterval(() => { if (!document.hidden || Date.now() % 10_000 < 1000) void pull(); }, 1000);
}

/** `cb` on a change to a key `test` picks (from the statebase, another window or machine) */
export function onState(test: (k: string) => boolean, cb: () => void): true {
  window.addEventListener(STATE_EVENT, (e) => { if ((e as CustomEvent).detail.keys.some(test)) cb(); });
  return true;
}
