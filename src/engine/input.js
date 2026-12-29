// Unified keyboard + touch input (movement, pass/switch, shoot/hyper, sprint/deke/check, item).
const KEYMAP = {
  up: ['KeyW', 'ArrowUp'], down: ['KeyS', 'ArrowDown'], left: ['KeyA', 'ArrowLeft'], right: ['KeyD', 'ArrowRight'],
  pass: ['Space'], shoot: ['ShiftLeft', 'ShiftRight', 'KeyJ'], sprint: ['KeyK'],
  deke: ['KeyL'], item: ['KeyQ', 'KeyI', 'KeyE'],
  pause: ['Escape', 'KeyP'], mute: ['KeyM'],
};
const GAME_KEYS = new Set(Object.values(KEYMAP).flat());

export class Input {
  constructor() {
    this.down = new Set();
    this.edges = new Set();
    this.releases = new Set();
    this.touch = { mx: 0, my: 0, active: false };
    this.touchEnabled = false;
    this.onAnyInput = null;
    window.addEventListener('keydown', (e) => {
      if (GAME_KEYS.has(e.code)) e.preventDefault();
      if (!this.down.has(e.code)) this.edges.add(e.code);
      this.down.add(e.code);
      this.onAnyInput && this.onAnyInput(e);
    }, { passive: false });
    window.addEventListener('keyup', (e) => {
      if (GAME_KEYS.has(e.code)) e.preventDefault();
      if (this.down.has(e.code)) this.releases.add(e.code);
      this.down.delete(e.code);
    });
    window.addEventListener('blur', () => { for (const c of this.down) this.releases.add(c); this.down.clear(); });
  }

  any(name, set) { return KEYMAP[name].some(c => set.has(c)); }

  bindTouch(root) {
    const zone = root.querySelector('#joy-zone');
    const base = root.querySelector('#joy-base');
    const knob = root.querySelector('#joy-knob');
    const R = 56;
    let joyId = null, ox = 0, oy = 0;
    const setKnob = (dx, dy) => { knob.style.transform = `translate(${dx}px, ${dy}px)`; };
    zone.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      if (joyId !== null) return;
      joyId = e.pointerId; ox = e.clientX; oy = e.clientY;
      zone.setPointerCapture?.(e.pointerId);
      base.style.left = ox + 'px'; base.style.top = oy + 'px'; base.classList.add('active');
      setKnob(0, 0);
      this.touch.active = true;
      this.onAnyInput && this.onAnyInput(e);
    });
    const move = (e) => {
      if (e.pointerId !== joyId) return;
      e.preventDefault();
      let dx = e.clientX - ox, dy = e.clientY - oy;
      const d = Math.hypot(dx, dy);
      if (d > R) { dx = dx / d * R; dy = dy / d * R; }
      setKnob(dx, dy);
      const m = Math.min(1, d / R);
      this.touch.mx = d > 6 ? (dx / (Math.hypot(dx, dy) || 1)) * m : 0;
      this.touch.my = d > 6 ? (dy / (Math.hypot(dx, dy) || 1)) * m : 0;
    };
    const end = (e) => {
      if (e.pointerId !== joyId) return;
      joyId = null; this.touch.mx = 0; this.touch.my = 0; this.touch.active = false;
      base.classList.remove('active'); setKnob(0, 0);
    };
    zone.addEventListener('pointermove', move);
    zone.addEventListener('pointerup', end);
    zone.addEventListener('pointercancel', end);

    const btn = (id, code) => {
      const el = root.querySelector(id);
      if (!el) return;
      const press = (e) => {
        e.preventDefault();
        el.setPointerCapture?.(e.pointerId);
        if (!this.down.has(code)) this.edges.add(code);
        this.down.add(code); el.classList.add('pressed');
        this.onAnyInput && this.onAnyInput(e);
      };
      const release = (e) => {
        e.preventDefault();
        if (this.down.has(code)) this.releases.add(code);
        this.down.delete(code); el.classList.remove('pressed');
      };
      el.addEventListener('pointerdown', press);
      el.addEventListener('pointerup', release);
      el.addEventListener('pointercancel', release);
      el.addEventListener('lostpointercapture', release);
      el.addEventListener('contextmenu', (e) => e.preventDefault());
    };
    btn('#btn-pass', 'Space');
    btn('#btn-shoot', 'KeyJ');
    btn('#btn-sprint', 'KeyK');
    btn('#btn-item', 'KeyQ');
  }

  setTouchEnabled(on) {
    this.touchEnabled = on;
    document.body.classList.toggle('touch-on', on);
  }

  consume() {
    let mx = 0, my = 0;
    if (this.any('left', this.down)) mx -= 1;
    if (this.any('right', this.down)) mx += 1;
    if (this.any('up', this.down)) my -= 1;
    if (this.any('down', this.down)) my += 1;
    if (mx && my) { mx *= Math.SQRT1_2; my *= Math.SQRT1_2; }
    if (this.touch.active && (this.touch.mx || this.touch.my)) { mx = this.touch.mx; my = this.touch.my; }
    const s = {
      mx, my,
      pass: this.any('pass', this.edges),
      shootHeld: this.any('shoot', this.down),
      shootPressed: this.any('shoot', this.edges),
      shootReleased: this.any('shoot', this.releases) && !this.any('shoot', this.down),
      sprintHeld: this.any('sprint', this.down),
      actionTap: this.any('sprint', this.edges), // tap K = deke (with ball) or big-hit check (off-ball)
      deke: this.any('deke', this.edges),
      item: this.any('item', this.edges),
      pause: this.any('pause', this.edges),
      mute: this.any('mute', this.edges),
    };
    this.edges.clear(); this.releases.clear();
    return s;
  }

  peekEdges() { return new Set(this.edges); }
  clear() { this.edges.clear(); this.releases.clear(); }
}
