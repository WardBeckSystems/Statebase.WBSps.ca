/*! Copyright (c) 2016 Tony Kuzub, contributor and maintainer (i@like.audio). Licensed under the Apache License, Version 2.0 (http://www.apache.org/licenses/LICENSE-2.0). Ward-Beck Systems is a trademark (Ward-Beck.com - Ward-Beck.ca). */
/**
 * STATE-A-BASE, the face of the statebase (user, 2026-12-09: "i would like a modules that just handles the state the
 * pipe growing thing... this is the statebase", "STATE-A-BASE"): one module in SCIENCE. Its red screen the revision,
 * the keys it holds under it, then the pipe growing: each change as it came down (its revision, its key, its value),
 * newest on top. A window without the TAP: NO TAP, its own copy.
 */

import { setDotName } from '../../src/views/xtm/lib/dot-name';
import { shownFrames } from '../../src/modules/visible-loop';
import { statebase } from './statebase';

const ROWS = 10;
const COLS = 28;

const short = (v: unknown): string => {
  const t = v === null ? '— gone' : typeof v === 'string' ? v : JSON.stringify(v);
  return t.length > 40 ? `${t.slice(0, 39)}…` : t;
};

export class StatebaseView {
  private seen = -1;
  constructor(private el: HTMLElement) {}

  build(): this {
    this.el.innerHTML = `<div class="wbs-bay sb-bay">
      <section class="wbs-mod sb-mod" aria-label="STATE-A-BASE: the console's one copy of names and picks">
        <div class="wbs-mod-top"><span>WBS</span><i class="wbs-screw"></i><span>STATE-A-BASE</span></div>
        <div class="sb-head"><span class="sb-lbl">REV</span><span class="sb-rev" data-sb="rev"></span><span class="sb-lbl">KEYS</span><span class="sb-rev" data-sb="keys"></span></div>
        <div class="sb-pipe">${Array.from({ length: ROWS }, (_, i) => `<div class="sb-row" data-sb-row="${i}"><span class="sb-n"></span><span class="sb-k"></span></div>`).join('')}</div>
        <div class="wbs-mod-does">STATEBASE</div>
      </section></div>`;
    shownFrames(this.el, () => this.paint());
    return this;
  }

  /** lazy: drawn only while it shows, and only when the pipe moved */
  private paint(): void {
    const key = statebase.online ? statebase.rev : -2;
    if (key === this.seen) return;
    this.seen = key;
    setDotName(this.el.querySelector('[data-sb="rev"]'), statebase.online ? String(statebase.rev) : 'NO TAP', 8, statebase.online ? 'red' : 'yellow');
    setDotName(this.el.querySelector('[data-sb="keys"]'), String(statebase.keys().length), 4);
    this.el.querySelectorAll<HTMLElement>('[data-sb-row]').forEach((r) => {
      const p = statebase.pipe[+r.dataset.sbRow!];
      setDotName(r.querySelector('.sb-n'), p ? String(p.rev) : '', 5, 'yellow');
      setDotName(r.querySelector('.sb-k'), p ? `${p.key} ${short(p.value)}` : '', COLS);
      r.title = p ? `${p.key} = ${p.value === null ? '(gone)' : JSON.stringify(p.value)} · rev ${p.rev} · ${new Date(p.at).toLocaleTimeString()}` : '';
    });
  }
}
