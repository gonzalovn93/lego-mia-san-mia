// LEGO Strikers 5v5 — Canvas 2D broadcast-isometric renderer with dynamic club themes,
// electric walls, ball energy trails, power-up items, Hyper Strike FX, and floating callouts.
import { HALF_L, HALF_W, GOAL_HW, GOAL_H, GOAL_D, BALL_R } from './physics.js';
import { drawMinifig, shade } from './minifig.js';
import { TEAMS } from '../data/teams.js';

export const SKEW = 0.18, SQ = 0.52, ZK = 0.95;
const NET_COLS = 11, NET_ROWS = 6;
const rand = (a, b) => a + Math.random() * (b - a);

function makeNet() {
  return { d: new Float32Array(NET_COLS * NET_ROWS), v: new Float32Array(NET_COLS * NET_ROWS) };
}

export class Renderer {
  constructor(canvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.cam = { x: 0, y: 0 };
    this.baseS = 40; this.S = 40; this.zoomMul = 1; this.zoomTarget = 1;
    this.W = 0; this.H = 0; this.dpr = 1; this.sx = 0; this.sy = 0;
    this.nets = { 1: makeNet(), '-1': makeNet() };
    this.bricks = [];
    this.arcs = [];    // electric wall shock arcs { x, y, nx, ny, life, maxLife }
    this.popups = [];  // arcade floating callouts { x, y, z, text, color, life, maxLife }
    this.shake = 0;
    this.flash = { slot: null, rgb: [230, 20, 48], t: 10 };
    this.excite = 0.2;
    this.t = 0;
    this.theme = { home: TEAMS.FCB, away: TEAMS.BVB };
    this.fans = this.makeFans();
    this.panels = this.makePanels();
    this.resize();
  }

  setTheme(homeTeam, awayTeam) {
    this.theme = { home: homeTeam, away: awayTeam };
    this.fans = this.makeFans();
    this.buildPitch();
  }

  resize() {
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const cw = Math.max(320, window.innerWidth), ch = Math.max(240, window.innerHeight);
    this.canvas.width = Math.round(cw * dpr); this.canvas.height = Math.round(ch * dpr);
    this.canvas.style.width = cw + 'px'; this.canvas.style.height = ch + 'px';
    this.W = this.canvas.width; this.H = this.canvas.height; this.dpr = dpr;
    let css = Math.max(17, Math.min(cw / 25, ch / 13.5, 78));
    if (ch > cw * 1.2) css = Math.max(css, Math.min(cw / 15, 40));
    this.baseS = Math.min(css * dpr, 96);
    this.S = this.baseS;
    this.buildPitch();
  }

  proj(x, y, z = 0) {
    const S = this.S, c = this.cam;
    return [this.W / 2 + (x - c.x) * S + (y - c.y) * S * SKEW + this.sx, this.H / 2 + (y - c.y) * S * SQ - z * S * ZK + this.sy];
  }

  updateCamera(tx, ty, dt, snap = false, zoom = 1) {
    this.zoomTarget = zoom;
    const zk = snap ? 1 : 1 - Math.exp(-6 * dt);
    this.zoomMul += (this.zoomTarget - this.zoomMul) * zk;
    this.S = this.baseS * this.zoomMul;
    const S = this.S;
    const halfW = this.W / (2 * S), halfH = this.H / (2 * S * SQ);
    const clampAxis = (v, min, max) => (min > max ? (min + max) / 2 : Math.max(min, Math.min(max, v)));
    const cx = clampAxis(tx, -HALF_L - 3 + halfW, HALF_L + 3 - halfW);
    const cy = clampAxis(ty, -HALF_W - 3.2 + halfH, HALF_W + 1.8 - halfH);
    if (snap) { this.cam.x = cx; this.cam.y = cy; return; }
    const k = 1 - Math.exp(-4.5 * dt);
    this.cam.x += (cx - this.cam.x) * k; this.cam.y += (cy - this.cam.y) * k;
  }

  // ---------- static pitch (offscreen at baseS) ----------
  buildPitch() {
    const S = this.baseS;
    const corners = [];
    for (const x of [-27, 27]) for (const y of [-17, 14]) for (const z of [0, 3]) corners.push([x * S + y * S * SKEW, y * S * SQ - z * S * ZK]);
    const minX = Math.min(...corners.map(c => c[0])), maxX = Math.max(...corners.map(c => c[0]));
    const minY = Math.min(...corners.map(c => c[1])), maxY = Math.max(...corners.map(c => c[1]));
    const oc = this.pitchCanvas || (this.pitchCanvas = document.createElement('canvas'));
    oc.width = Math.ceil(maxX - minX); oc.height = Math.ceil(maxY - minY);
    this.pox = -minX; this.poy = -minY;
    const g = oc.getContext('2d');
    const P = (x, y, z = 0) => [this.pox + x * S + y * S * SKEW, this.poy + y * S * SQ - z * S * ZK];
    const ground = () => g.setTransform(S, 0, S * SKEW, S * SQ, this.pox, this.poy);
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.fillStyle = '#0d1016'; g.fillRect(0, 0, oc.width, oc.height);

    const tier = (pts, col) => { g.beginPath(); pts.forEach((p, i) => (i ? g.lineTo(...p) : g.moveTo(...p))); g.closePath(); g.fillStyle = col; g.fill(); g.strokeStyle = 'rgba(0,0,0,0.35)'; g.lineWidth = 1; g.stroke(); };
    for (let k = 4; k >= 0; k--) {
      const y0 = -12.6 - k * 0.8, z0 = 0.35 + k * 0.55;
      tier([P(-27, y0 - 0.8, z0 + 0.55), P(27, y0 - 0.8, z0 + 0.55), P(27, y0, z0 + 0.55), P(-27, y0, z0 + 0.55)], k % 2 ? '#3a3f48' : '#444a54');
      tier([P(-27, y0, z0 + 0.55), P(27, y0, z0 + 0.55), P(27, y0, 0), P(-27, y0, 0)], '#2a2e35');
    }
    for (const s of [-1, 1]) for (let k = 4; k >= 0; k--) {
      const x0 = s * (21.6 + k * 0.8), z0 = 0.35 + k * 0.55;
      tier([P(x0, -13, z0 + 0.55), P(x0 + s * 0.8, -13, z0 + 0.55), P(x0 + s * 0.8, 14, z0 + 0.55), P(x0, 14, z0 + 0.55)], k % 2 ? '#3a3f48' : '#444a54');
      tier([P(x0, -13, z0 + 0.55), P(x0, 14, z0 + 0.55), P(x0, 14, 0), P(x0, -13, 0)], '#30343c');
    }

    ground();
    g.fillStyle = '#5b616b'; g.fillRect(-21.6, -12.6, 43.2, 26.6);
    for (let i = 0; i < 10; i++) {
      g.fillStyle = i % 2 ? '#2f9a3a' : '#2a8c34';
      g.fillRect(-HALF_L + i * 4, -HALF_W, 4, HALF_W * 2);
    }
    this.studs(g, -HALF_L + 0.25, -HALF_W + 0.25, HALF_L, HALF_W, null, false);

    const tileLine = (draw) => {
      g.save();
      g.lineCap = 'butt';
      g.strokeStyle = 'rgba(0,0,0,0.28)'; g.lineWidth = 0.3; g.translate(0.03, 0.06); g.beginPath(); draw(); g.stroke();
      g.translate(-0.03, -0.06);
      g.strokeStyle = '#f4f6f8'; g.lineWidth = 0.24; g.beginPath(); draw(); g.stroke();
      g.strokeStyle = 'rgba(255,255,255,0.9)'; g.lineWidth = 0.06; g.beginPath(); draw(); g.stroke();
      g.restore();
    };
    tileLine(() => g.rect(-HALF_L + 0.25, -HALF_W + 0.25, HALF_L * 2 - 0.5, HALF_W * 2 - 0.5));
    tileLine(() => { g.moveTo(0, -HALF_W + 0.25); g.lineTo(0, HALF_W - 0.25); });
    tileLine(() => g.arc(0, 0, 3.2, 0, Math.PI * 2));
    for (const s of [-1, 1]) {
      const x0 = s * (HALF_L - 0.25);
      tileLine(() => { g.moveTo(x0, -6); g.lineTo(x0 - s * 5.5, -6); g.lineTo(x0 - s * 5.5, 6); g.lineTo(x0, 6); });
      tileLine(() => { g.moveTo(x0, -3.6); g.lineTo(x0 - s * 2, -3.6); g.lineTo(x0 - s * 2, 3.6); g.lineTo(x0, 3.6); });
      tileLine(() => g.arc(x0 - s * 5.5, 0, 2.2, s > 0 ? Math.PI / 2 : -Math.PI / 2, s > 0 ? Math.PI * 1.5 : Math.PI / 2));
      for (const cy of [-1, 1]) tileLine(() => g.arc(x0, cy * (HALF_W - 0.25), 0.9, 0, Math.PI * 2));
      g.fillStyle = '#f4f6f8'; g.beginPath(); g.arc(x0 - s * 4.5, 0, 0.22, 0, Math.PI * 2); g.fill();
    }
    g.fillStyle = '#f4f6f8'; g.beginPath(); g.arc(0, 0, 0.25, 0, Math.PI * 2); g.fill();
    g.fillStyle = '#5b616b';
    g.fillRect(-21.6, -12.6, 43.2, 0.6); g.fillRect(-21.6, 12, 43.2, 2);
    g.fillRect(-21.6, -12.6, 1.6, 26.6); g.fillRect(20, -12.6, 1.6, 26.6);
    this.studs(g, -21.35, -12.35, 21.5, 13.9, '#5b616b', true, true);

    g.setTransform(1, 0, 0, 1, 0, 0);
    const homeCol = this.theme.home.color || '#c8102e';
    for (const s of [-1, 1]) for (const [ya, yb] of [[-HALF_W, -GOAL_HW - 0.1], [GOAL_HW + 0.1, HALF_W]]) this.board(g, P, s * (HALF_L + 0.1), ya, yb, s, homeCol);
  }

  studs(g, x0, y0, x1, y1, base, dark, skipPitch = false) {
    const h = 0.11 * ZK / SQ;
    for (let y = y0; y < y1; y += 0.5) for (let x = x0; x < x1; x += 0.5) {
      if (skipPitch && Math.abs(x) < HALF_L && Math.abs(y) < HALF_W) continue;
      const stripe = Math.floor((x + HALF_L) / 4) % 2;
      const col = base || (stripe ? '#2f9a3a' : '#2a8c34');
      g.fillStyle = dark ? 'rgba(0,0,0,0.28)' : 'rgba(0,40,0,0.35)';
      g.beginPath(); g.arc(x + 0.02, y + 0.05, 0.16, 0, Math.PI * 2); g.fill();
      g.fillStyle = shade(col, -0.18);
      g.beginPath(); g.arc(x, y, 0.15, 0, Math.PI * 2); g.fill();
      g.fillRect(x - 0.15, y - h, 0.3, h);
      g.fillStyle = shade(col, 0.1);
      g.beginPath(); g.arc(x, y - h, 0.15, 0, Math.PI * 2); g.fill();
      g.fillStyle = 'rgba(255,255,255,0.22)';
      g.beginPath(); g.arc(x - 0.04, y - h - 0.03, 0.06, 0, Math.PI * 2); g.fill();
    }
  }

  board(g, P, x, ya, yb, s, col) {
    const H = 0.52;
    const face = [P(x, ya, 0), P(x, yb, 0), P(x, yb, H), P(x, ya, H)];
    g.beginPath(); face.forEach((p, i) => (i ? g.lineTo(...p) : g.moveTo(...p))); g.closePath();
    g.fillStyle = s > 0 ? shade(col, -0.05) : shade(col, -0.22); g.fill();
    g.strokeStyle = 'rgba(0,0,0,0.4)'; g.lineWidth = 1; g.stroke();
    g.strokeStyle = 'rgba(255,255,255,0.18)';
    for (let y = ya; y < yb; y += 1) { const a = P(x, y, 0), b = P(x, y, H); g.beginPath(); g.moveTo(...a); g.lineTo(...b); g.stroke(); }
    const top = [P(x, ya, H), P(x, yb, H), P(x + s * 0.3, yb, H), P(x + s * 0.3, ya, H)];
    g.beginPath(); top.forEach((p, i) => (i ? g.lineTo(...p) : g.moveTo(...p))); g.closePath(); g.fillStyle = '#e8e8e8'; g.fill();
  }

  makeFans() {
    const fans = [];
    const hCols = this.theme.home.stadium.fanCols;
    const aCols = this.theme.away.stadium.fanCols;
    for (let k = 0; k < 5; k++) for (let x = -26.5; x < 26.5; x += 0.42)
      fans.push({ x: x + rand(-0.08, 0.08), y: -12.9 - k * 0.8 - rand(0, 0.2), z: 0.9 + k * 0.55, c: hCols[(Math.random() * hCols.length) | 0], ph: rand(0, 6.28), away: false });
    for (const s of [-1, 1]) for (let k = 0; k < 5; k++) for (let y = -12.8; y < 13.8; y += 0.45) {
      const away = s < 0 && Math.abs(y) < 6;
      const src = away ? aCols : hCols;
      fans.push({ x: s * (21.95 + k * 0.8 + rand(0, 0.2)), y: y + rand(-0.08, 0.08), z: 0.9 + k * 0.55, c: src[(Math.random() * src.length) | 0], ph: rand(0, 6.28), away });
    }
    fans.sort((a, b) => (a.c < b.c ? -1 : 1));
    return fans;
  }

  makePanels() {
    const panels = [];
    const w = 1.7, h = 1.2;
    let i = 0;
    for (let r = 0; r < 3; r++) for (let x = -28; x <= 28; x += w) {
      const off = r % 2 ? w / 2 : 0;
      panels.push({ kind: 'far', cx: x + off, cy: -17, cz: 3.4 + r * h * 0.5 + 0.6, w, h, i: i++ });
    }
    for (const s of [-1, 1]) for (let r = 0; r < 3; r++) for (let y = -16.5; y <= 14; y += w) {
      const off = r % 2 ? w / 2 : 0;
      panels.push({ kind: 'end', s, cx: s * 26.2, cy: y + off, cz: 3.4 + r * h * 0.5 + 0.6, w, h, i: i++ });
    }
    return panels;
  }

  // ---------- effects ----------
  netImpact(side, y, z, v) {
    const net = this.nets[side];
    if (!net) return;
    for (let r = 0; r < NET_ROWS; r++) for (let c = 0; c < NET_COLS; c++) {
      const ny = -GOAL_HW + (c / (NET_COLS - 1)) * GOAL_HW * 2, nz = (r / (NET_ROWS - 1)) * GOAL_H;
      const d = Math.hypot(ny - y, nz - z);
      if (d < 1.6) net.v[r * NET_COLS + c] += (1 - d / 1.6) * Math.min(v, 28) * 0.2;
    }
  }

  spawnBricks(x, y, n, colors, speedMul = 1) {
    for (let i = 0; i < n; i++) {
      const a = rand(0, Math.PI * 2), sp = rand(2, 10) * speedMul;
      this.bricks.push({ x, y, z: rand(0.3, 1.5), vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, vz: rand(4, 12) * speedMul,
        rot: rand(0, 6.28), vr: rand(-12, 12), tumble: rand(0, 6.28), vt: rand(-10, 10),
        c: colors[(Math.random() * colors.length) | 0], len: Math.random() < 0.5 ? 2 : 1, life: rand(2.5, 4.2) });
    }
    if (this.bricks.length > 420) this.bricks.splice(0, this.bricks.length - 420);
  }

  spawnElectricArc(x, y, nx, ny) {
    this.arcs.push({ x, y, nx, ny, life: 0.75, maxLife: 0.75 });
    this.shake = Math.max(this.shake, 0.65);
  }

  spawnPopup(x, y, text, color = '#FFE066', z = 2.1) {
    this.popups.push({ x, y, z, text, color, life: 1.05, maxLife: 1.05 });
    if (this.popups.length > 12) this.popups.shift();
  }

  goalFlash(slot, teamObj) {
    this.flash = { slot, rgb: teamObj.stadium.panelRgb || [230, 20, 48], t: 0 };
    this.shake = 1.1; this.excite = 1;
  }

  update(dt) {
    this.t += dt;
    this.flash.t += dt;
    this.shake = Math.max(0, this.shake - dt * 1.9);
    this.excite += (0.18 - this.excite) * (1 - Math.exp(-0.5 * dt));
    for (const key of [1, -1]) {
      const n = this.nets[key];
      for (let r = 0; r < NET_ROWS; r++) for (let c = 0; c < NET_COLS; c++) {
        const i = r * NET_COLS + c;
        let nb = 0, cnt = 0;
        if (c > 0) { nb += n.d[i - 1]; cnt++; } if (c < NET_COLS - 1) { nb += n.d[i + 1]; cnt++; }
        if (r > 0) { nb += n.d[i - NET_COLS]; cnt++; } if (r < NET_ROWS - 1) { nb += n.d[i + NET_COLS]; cnt++; }
        const a = -70 * n.d[i] - 5 * n.v[i] + 140 * (nb / cnt - n.d[i]);
        n.v[i] += a * dt;
      }
      for (let i = 0; i < n.d.length; i++) n.d[i] = Math.max(-0.2, Math.min(0.95, n.d[i] + n.v[i] * dt));
    }
    for (const b of this.bricks) {
      b.life -= dt; b.vz -= 9.8 * dt;
      b.x += b.vx * dt; b.y += b.vy * dt; b.z += b.vz * dt;
      b.rot += b.vr * dt; b.tumble += b.vt * dt;
      if (b.z < 0) { b.z = 0; b.vz = -b.vz * 0.4; b.vx *= 0.7; b.vy *= 0.7; b.vr *= 0.6; b.vt *= 0.6; }
    }
    this.bricks = this.bricks.filter(b => b.life > 0);
    for (const a of this.arcs) a.life -= dt;
    this.arcs = this.arcs.filter(a => a.life > 0);
    for (const p of this.popups) { p.life -= dt; p.z += dt * 1.25; }
    this.popups = this.popups.filter(p => p.life > 0);
  }

  // ---------- frame ----------
  draw(view) {
    const ctx = this.ctx, S = this.S;
    this.sx = this.shake > 0 ? rand(-1, 1) * this.shake * S * 0.13 : 0;
    this.sy = this.shake > 0 ? rand(-1, 1) * this.shake * S * 0.13 : 0;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.fillStyle = '#07090d'; ctx.fillRect(0, 0, this.W, this.H);

    // Draw scaled offscreen pitch canvas (supports dynamic camera zoom!)
    const o = this.proj(0, 0, 0);
    const zm = this.zoomMul;
    ctx.drawImage(this.pitchCanvas, Math.round(o[0] - this.pox * zm), Math.round(o[1] - this.poy * zm),
      Math.round(this.pitchCanvas.width * zm), Math.round(this.pitchCanvas.height * zm));

    this.drawPanels(ctx);
    this.drawFans(ctx);
    this.drawFarBoard(ctx, view.strikers);

    // Hyper Strike dramatic spotlight darken
    if (view.hyperWindup) {
      ctx.fillStyle = 'rgba(4, 6, 16, 0.42)';
      ctx.fillRect(0, 0, this.W, this.H);
    }

    // Ground layer: frost rings, traps, shadows, rings
    const kits = view.kits;
    if (view.items) {
      for (const fr of view.items.frosts) this.drawFrost(ctx, fr);
      for (const tr of view.items.traps) this.drawTrap(ctx, tr);
    }
    for (const p of view.players) {
      const [gx, gy] = this.proj(p.x, p.y, 0);
      const rM = p.megaT > 0 ? 1.4 : 1;
      ctx.fillStyle = 'rgba(0,0,0,0.28)';
      ctx.beginPath(); ctx.ellipse(gx, gy, 0.42 * S * rM, 0.42 * S * SQ * rM, 0, 0, Math.PI * 2); ctx.fill();
      if (p === view.controlled) {
        const pulse = 0.5 + 0.5 * Math.sin(this.t * 6);
        ctx.strokeStyle = kits[p.team].uiColor; ctx.lineWidth = Math.max(2, S * 0.07);
        ctx.beginPath(); ctx.ellipse(gx, gy, (0.62 + pulse * 0.08) * S, (0.62 + pulse * 0.08) * S * SQ, 0, 0, Math.PI * 2); ctx.stroke();
        ctx.strokeStyle = '#fff'; ctx.lineWidth = Math.max(1, S * 0.02); ctx.stroke();
      }
    }
    // Hyper wind-up energy ring on ground
    if (view.hyperWindup) this.drawHyperRing(ctx, view.hyperWindup);

    const b = view.ball;
    {
      const [gx, gy] = this.proj(b.x, b.y, 0);
      const k = Math.max(0.3, 1 - b.z / 6);
      ctx.fillStyle = `rgba(0,0,0,${0.35 * k})`;
      ctx.beginPath(); ctx.ellipse(gx, gy, 0.3 * S * k, 0.3 * S * SQ * k, 0, 0, Math.PI * 2); ctx.fill();
    }
    if (b.trail && b.trail.length > 1) this.drawBallTrail(ctx, b);
    if (view.aim) this.drawAim(ctx, view.aim, view.controlled);

    // Depth-sorted entities
    const items = [];
    for (const p of view.players) items.push({ y: p.y, p });
    items.push({ y: b.y, ball: true });
    for (const s of [1, -1]) { items.push({ y: -GOAL_HW - 0.01, goal: s, back: true }); items.push({ y: GOAL_HW + 0.01, goal: s, back: false }); }
    for (const br of this.bricks) items.push({ y: br.y, brick: br });
    if (view.items) {
      for (const pk of view.items.pickups) items.push({ y: pk.y, pickup: pk });
      for (const sh of view.items.shells) items.push({ y: sh.y, shell: sh });
    }
    items.sort((a, c) => a.y - c.y);
    for (const it of items) {
      if (it.p) {
        const p = it.p;
        const [gx, gy] = this.proj(p.x, p.y, 0);
        const team = kits[p.team];
        const kit = p.isGK ? team.gkKit : team.activeKit;
        drawMinifig(ctx, p, gx, gy, S, this.t, kit);
      } else if (it.ball) this.drawBall(ctx, b);
      else if (it.goal) this.drawGoal(ctx, it.goal, it.back);
      else if (it.brick) this.drawBrick(ctx, it.brick);
      else if (it.pickup) this.drawPickup(ctx, it.pickup);
      else if (it.shell) this.drawShell(ctx, it.shell);
    }

    this.drawElectricArcs(ctx);
    this.drawNearBoard(ctx, view.strikers);

    // Hyper Strike timing gauge above shooter
    if (view.hyperWindup && !view.replay) this.drawHyperBar(ctx, view.hyperWindup);

    // Controlled player name tag
    if (view.controlled && !view.replay && !view.hyperWindup) {
      const p = view.controlled;
      const [hx, hy] = this.proj(p.x, p.y, p.megaT > 0 ? 2.85 : 2.05);
      const label = `${p.data.name.toUpperCase()}  ${p.data.num}`;
      ctx.font = `800 ${Math.max(10, S * 0.24)}px Segoe UI, Arial, sans-serif`;
      const tw = ctx.measureText(label).width + S * 0.3;
      ctx.fillStyle = 'rgba(10,12,18,0.8)';
      this.roundRect(ctx, hx - tw / 2, hy - S * 0.34, tw, S * 0.36, S * 0.08); ctx.fill();
      ctx.fillStyle = kits[p.team].uiColor; ctx.fillRect(hx - tw / 2, hy - S * 0.34, S * 0.08, S * 0.36);
      ctx.fillStyle = '#fff'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillText(label, hx + S * 0.04, hy - S * 0.16);
      ctx.fillStyle = kits[p.team].uiColor;
      ctx.beginPath(); ctx.moveTo(hx - S * 0.1, hy + S * 0.04); ctx.lineTo(hx + S * 0.1, hy + S * 0.04); ctx.lineTo(hx, hy + S * 0.18); ctx.fill();
    }

    this.drawPopups(ctx);
    if (view.replay) this.drawReplayOverlay(ctx);
  }

  roundRect(ctx, x, y, w, h, r) {
    ctx.beginPath(); ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath();
  }

  panelColor(pn) {
    const t = this.t, f = this.flash;
    const baseRgb = this.theme.home.stadium.panelRgb || [230, 20, 48];
    let r = 235, g = 238, b = 245, glow = 0.15;
    const idle = 0.5 + 0.5 * Math.sin(t * 1.3 + pn.i * 0.45);
    if (pn.i % 3 === 0) {
      r = baseRgb[0] * (0.65 + 0.35 * idle) + 40 * (1 - idle);
      g = baseRgb[1] * (0.65 + 0.35 * idle) + 40 * (1 - idle);
      b = baseRgb[2] * (0.65 + 0.35 * idle) + 40 * (1 - idle);
      glow = 0.25 * idle;
    }
    if (f.slot === 'home' && f.t < 6) {
      const k = Math.max(0, 1 - f.t / 6);
      const wave = 0.5 + 0.5 * Math.sin(t * 12 - pn.i * 0.55);
      const strobe = f.t < 1.2 && Math.floor(t * 8) % 2 === 0;
      const tr = strobe ? 255 : Math.min(255, f.rgb[0] + 40 * wave);
      const tg = strobe ? 255 : Math.min(255, f.rgb[1] + 40 * wave);
      const tb = strobe ? 255 : Math.min(255, f.rgb[2] + 40 * wave);
      r += (tr - r) * k; g += (tg - g) * k; b += (tb - b) * k; glow = Math.max(glow, k * (0.65 + 0.35 * wave));
    } else if (f.slot === 'away' && f.t < 4) {
      const k = Math.max(0, 1 - f.t / 4) * 0.8;
      r *= 1 - k * 0.7; g *= 1 - k * 0.7; b *= 1 - k * 0.7; glow *= 1 - k;
    }
    return [`rgb(${r | 0},${g | 0},${b | 0})`, glow, r, g, b];
  }

  drawPanels(ctx) {
    const S = this.S;
    let a = this.proj(-30, -17, 2.9), c = this.proj(30, -17, 6.4);
    ctx.fillStyle = '#1b1f27'; ctx.fillRect(a[0], c[1], c[0] - a[0], a[1] - c[1]);
    let glowSum = 0, gr = 0, gg = 0, gb = 0;
    for (const pn of this.panels) {
      let pts;
      if (pn.kind === 'far') pts = [this.proj(pn.cx, pn.cy, pn.cz + pn.h / 2), this.proj(pn.cx + pn.w / 2, pn.cy, pn.cz), this.proj(pn.cx, pn.cy, pn.cz - pn.h / 2), this.proj(pn.cx - pn.w / 2, pn.cy, pn.cz)];
      else pts = [this.proj(pn.cx, pn.cy, pn.cz + pn.h / 2), this.proj(pn.cx, pn.cy + pn.w / 2, pn.cz), this.proj(pn.cx, pn.cy, pn.cz - pn.h / 2), this.proj(pn.cx, pn.cy - pn.w / 2, pn.cz)];
      const minX = Math.min(pts[1][0], pts[3][0]), maxX = Math.max(pts[1][0], pts[3][0]);
      if (maxX < -50 || minX > this.W + 50 || pts[0][1] > this.H + 50 || pts[2][1] < -50) continue;
      const [col, glow, r, g, b] = this.panelColor(pn);
      glowSum += glow; gr += r * glow; gg += g * glow; gb += b * glow;
      ctx.beginPath(); ctx.moveTo(...pts[0]); ctx.lineTo(...pts[1]); ctx.lineTo(...pts[2]); ctx.lineTo(...pts[3]); ctx.closePath();
      ctx.fillStyle = col; ctx.fill();
      ctx.strokeStyle = 'rgba(30,34,42,0.9)'; ctx.lineWidth = Math.max(1, S * 0.05); ctx.stroke();
      ctx.fillStyle = 'rgba(255,255,255,0.25)';
      ctx.beginPath(); ctx.moveTo(...pts[0]); ctx.lineTo((pts[0][0] + pts[1][0]) / 2, (pts[0][1] + pts[1][1]) / 2);
      ctx.lineTo((pts[0][0] + pts[2][0]) / 2, (pts[0][1] + pts[2][1]) / 2); ctx.lineTo((pts[0][0] + pts[3][0]) / 2, (pts[0][1] + pts[3][1]) / 2); ctx.closePath(); ctx.fill();
    }
    const n = this.panels.length / 3;
    const intensity = Math.min(1, glowSum / n);
    if (intensity > 0.05) {
      const top = this.proj(0, -17, 5)[1], bot = this.proj(0, -12, 0)[1];
      const grd = ctx.createLinearGradient(0, top, 0, bot + S * 2);
      const cr = gr / (glowSum || 1) | 0, cg = gg / (glowSum || 1) | 0, cb = gb / (glowSum || 1) | 0;
      grd.addColorStop(0, `rgba(${cr},${cg},${cb},${0.45 * intensity})`);
      grd.addColorStop(1, `rgba(${cr},${cg},${cb},0)`);
      ctx.save(); ctx.globalCompositeOperation = 'lighter';
      ctx.fillStyle = grd; ctx.fillRect(0, top, this.W, bot - top + S * 2);
      ctx.restore();
    }
  }

  drawFans(ctx) {
    const S = this.S, t = this.t, ex = this.excite;
    const flashSlot = this.flash.t < 6 ? this.flash.slot : null;
    const w = 0.26 * S, h = 0.22 * S;
    let last = null;
    for (const f of this.fans) {
      const cheer = flashSlot && ((flashSlot === 'away') === !!f.away) ? 1 : 0;
      const bob = Math.max(0, Math.sin(t * (6 + cheer * 4) + f.ph)) * (0.06 + ex * 0.22 + cheer * 0.25);
      const [x, y] = this.proj(f.x, f.y, f.z + bob);
      if (x < -20 || x > this.W + 20 || y < -20 || y > this.H + 20) continue;
      if (f.c !== last) { ctx.fillStyle = f.c; last = f.c; }
      ctx.fillRect(x - w / 2, y - h * 0.2, w, h);
    }
    ctx.fillStyle = '#F6CE2F';
    for (const f of this.fans) {
      const cheer = flashSlot && ((flashSlot === 'away') === !!f.away) ? 1 : 0;
      const bob = Math.max(0, Math.sin(t * (6 + cheer * 4) + f.ph)) * (0.06 + ex * 0.22 + cheer * 0.25);
      const [x, y] = this.proj(f.x, f.y, f.z + bob);
      if (x < -20 || x > this.W + 20 || y < -20 || y > this.H + 20) continue;
      ctx.fillRect(x - w * 0.32, y - h * 0.95, w * 0.64, h * 0.75);
    }
  }

  drawLed(ctx, y, z0, z1, text, nearSide, strikers) {
    const a = this.proj(-HALF_L - 1.6, y, z1), b = this.proj(HALF_L + 1.6, y, z0);
    const bw = b[0] - a[0], bh = b[1] - a[1];
    if (a[1] > this.H || b[1] < 0) return;
    ctx.fillStyle = '#0b0d12'; ctx.fillRect(a[0], a[1], bw, bh);
    ctx.save();
    ctx.beginPath(); ctx.rect(a[0], a[1], bw, bh); ctx.clip();
    const f = this.flash;
    const goalMode = f.t < 5 && f.slot;
    const h = this.theme.home, aw = this.theme.away;
    const ledCol = goalMode
      ? (f.slot === 'home' ? (Math.floor(this.t * 6) % 2 ? h.color : '#ffffff') : aw.color)
      : (h.color === '#F4F6FA' ? '#FFE066' : h.color);
    ctx.fillStyle = ledCol;
    ctx.font = `900 ${bh * 0.72}px Arial Black, Arial, sans-serif`;
    ctx.textBaseline = 'middle'; ctx.textAlign = 'left';
    const msg = goalMode ? `  ${(f.slot === 'home' ? h : aw).stadium.goalText}  ${(f.slot === 'home' ? h : aw).name.toUpperCase()}!  ` : text;
    const tw = ctx.measureText(msg).width;
    const off = -((this.t * this.S * 2.3) % tw);
    for (let x = a[0] + off; x < a[0] + bw; x += tw) ctx.fillText(msg, x, a[1] + bh / 2);
    ctx.fillStyle = 'rgba(0,0,0,0.25)';
    for (let yy = a[1]; yy < a[1] + bh; yy += 3) ctx.fillRect(a[0], yy, bw, 1);
    ctx.restore();
    // Electrified fence neon rail along the top in Strikers mode!
    const railH = Math.max(2, this.S * 0.065);
    if (strikers) {
      const pulse = 0.65 + 0.35 * Math.sin(this.t * 9 + (nearSide ? 2 : 0));
      ctx.fillStyle = `rgba(92, 225, 255, ${pulse})`;
      ctx.fillRect(a[0], a[1] - railH, bw, railH);
    } else {
      ctx.fillStyle = nearSide ? '#d6d6d6' : '#9aa0a8';
      ctx.fillRect(a[0], a[1] - railH, bw, railH);
    }
  }

  drawFarBoard(ctx, strikers) { this.drawLed(ctx, -HALF_W - 0.15, 0, 0.55, this.theme.home.stadium.farLed, false, strikers); }
  drawNearBoard(ctx, strikers) { this.drawLed(ctx, HALF_W + 0.35, 0, 0.42, this.theme.home.stadium.nearLed, true, strikers); }

  drawElectricArcs(ctx) {
    const S = this.S;
    for (const a of this.arcs) {
      const k = a.life / a.maxLife;
      const [cx, cy] = this.proj(a.x, a.y, 0.7);
      ctx.save();
      ctx.globalAlpha = k;
      ctx.strokeStyle = Math.floor(this.t * 30) % 2 ? '#5CE1FF' : '#FFF066';
      ctx.lineWidth = Math.max(2, S * 0.07 * k);
      for (let b = 0; b < 4; b++) {
        ctx.beginPath();
        let px = cx + rand(-S * 1.4, S * 1.4), py = cy + rand(-S * 0.5, S * 0.5);
        ctx.moveTo(cx, cy);
        for (let s = 1; s <= 4; s++) {
          const lx = cx + (px - cx) * (s / 4) + rand(-S * 0.25, S * 0.25);
          const ly = cy + (py - cy) * (s / 4) + rand(-S * 0.25, S * 0.25);
          ctx.lineTo(lx, ly);
        }
        ctx.stroke();
      }
      ctx.restore();
    }
  }

  drawBallTrail(ctx, b) {
    const S = this.S, tr = b.trail;
    const ch = b.charge || 0;
    const col = b.hyper ? b.hyper.color
      : ch >= 2.4 ? '#FFF2A6' : ch >= 1.5 ? '#FF7A18' : ch >= 0.7 ? '#38BDF8' : 'rgba(255,255,255,0.6)';
    ctx.save();
    for (let i = 0; i < tr.length - 1; i++) {
      const f = (i + 1) / tr.length;
      const p0 = this.proj(tr[i].x, tr[i].y, tr[i].z + BALL_R);
      const p1 = this.proj(tr[i + 1].x, tr[i + 1].y, tr[i + 1].z + BALL_R);
      ctx.strokeStyle = col;
      ctx.globalAlpha = f * (b.hyper ? 0.9 : 0.35 + ch * 0.18);
      ctx.lineWidth = S * (b.hyper ? 0.56 : 0.22 + ch * 0.08) * f;
      ctx.lineCap = 'round';
      ctx.beginPath(); ctx.moveTo(...p0); ctx.lineTo(...p1); ctx.stroke();
    }
    ctx.restore();
  }

  drawBall(ctx, b) {
    const S = this.S;
    const r = (b.hyper ? 0.35 : 0.3) * S;
    const [x, y] = this.proj(b.x, b.y, b.z + BALL_R);
    // Charged ball glow halo!
    const ch = b.charge || 0;
    if (ch > 0.5 || b.hyper) {
      const gc = b.hyper ? b.hyper.color : ch >= 2.4 ? '#FFE066' : ch >= 1.5 ? '#FF7A18' : '#38BDF8';
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      const grd = ctx.createRadialGradient(x, y, r * 0.4, x, y, r * (b.hyper ? 2.6 : 1.7 + ch * 0.2));
      grd.addColorStop(0, gc); grd.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = grd;
      ctx.beginPath(); ctx.arc(x, y, r * (b.hyper ? 2.6 : 1.9), 0, Math.PI * 2); ctx.fill();
      ctx.restore();
    }
    const g = ctx.createRadialGradient(x - r * 0.35, y - r * 0.4, r * 0.1, x, y, r);
    if (b.hyper) { g.addColorStop(0, '#ffffff'); g.addColorStop(0.5, b.hyper.color2 || '#FFF2A6'); g.addColorStop(1, b.hyper.color); }
    else if (ch >= 2.4) { g.addColorStop(0, '#ffffff'); g.addColorStop(0.6, '#FFE066'); g.addColorStop(1, '#FF6B00'); }
    else { g.addColorStop(0, '#ffffff'); g.addColorStop(0.7, '#e8e8e8'); g.addColorStop(1, '#9aa0a6'); }
    ctx.fillStyle = g; ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = 'rgba(0,0,0,0.5)'; ctx.lineWidth = Math.max(1, S * 0.02); ctx.stroke();
    ctx.save(); ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.clip();
    const ax = Math.cos(b.rotAxis) + Math.sin(b.rotAxis) * SKEW, ay = Math.sin(b.rotAxis) * SQ;
    const al = Math.hypot(ax, ay) || 1;
    ctx.fillStyle = b.hyper ? '#220008' : '#1b1b1b';
    for (let k = 0; k < 4; k++) {
      const ph = b.rot + k * Math.PI / 2;
      const c = Math.cos(ph);
      if (c < -0.1) continue;
      const lat = (k % 2 ? 0.35 : -0.3) * r;
      const px = x + (ax / al) * Math.sin(ph) * r * 0.75 - (ay / al) * lat;
      const py = y + (ay / al) * Math.sin(ph) * r * 0.75 + (ax / al) * lat;
      ctx.beginPath(); ctx.arc(px, py, r * 0.28 * (0.5 + 0.5 * c), 0, Math.PI * 2); ctx.fill();
    }
    ctx.restore();
  }

  // ---------- Strikers Power-Up Entities ----------
  drawPickup(ctx, pk) {
    const S = this.S;
    const bob = Math.sin(this.t * 5 + pk.x) * 0.14;
    const [gx, gy] = this.proj(pk.x, pk.y, 0);
    const [x, y] = this.proj(pk.x, pk.y, pk.z + bob);
    // Landing beacon ring
    ctx.save();
    ctx.strokeStyle = pk.kind === 'orb' ? '#FFE066' : '#38BDF8';
    ctx.globalAlpha = 0.5 + 0.35 * Math.sin(this.t * 8);
    ctx.lineWidth = Math.max(1.5, S * 0.05);
    ctx.beginPath(); ctx.ellipse(gx, gy, 0.52 * S, 0.52 * S * SQ, 0, 0, Math.PI * 2); ctx.stroke();
    ctx.restore();

    if (pk.kind === 'orb') {
      // Glowing golden Hyper Orb!
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      const grd = ctx.createRadialGradient(x, y, S * 0.1, x, y, S * 0.85);
      grd.addColorStop(0, '#FFFFFF'); grd.addColorStop(0.4, '#FFE066'); grd.addColorStop(1, 'rgba(255,140,0,0)');
      ctx.fillStyle = grd; ctx.beginPath(); ctx.arc(x, y, S * 0.85, 0, Math.PI * 2); ctx.fill();
      ctx.restore();
      ctx.fillStyle = '#FFE066'; ctx.beginPath(); ctx.arc(x, y, 0.34 * S, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = '#FFFFFF'; ctx.lineWidth = Math.max(1.5, S * 0.05); ctx.stroke();
      ctx.fillStyle = '#111'; ctx.font = `900 ${0.34 * S}px Arial Black, sans-serif`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillText('⚡', x, y + 1);
    } else {
      // LEGO Mystery Brick Crate (?)
      const w = 0.62 * S, h = 0.54 * S;
      ctx.fillStyle = '#F59E0B'; ctx.fillRect(x - w / 2, y - h / 2, w, h);
      ctx.fillStyle = '#FDE047'; ctx.fillRect(x - w / 2, y - h / 2 - 0.14 * S, w, 0.16 * S);
      // 2 LEGO studs on top
      for (const sx2 of [-0.15, 0.15]) {
        ctx.fillStyle = '#FEF08A';
        ctx.beginPath(); ctx.ellipse(x + sx2 * S, y - h / 2 - 0.14 * S, 0.1 * S, 0.04 * S, 0, 0, Math.PI * 2); ctx.fill();
      }
      ctx.strokeStyle = '#78350F'; ctx.lineWidth = Math.max(1.5, S * 0.04); ctx.strokeRect(x - w / 2, y - h / 2, w, h);
      ctx.fillStyle = '#FFFFFF'; ctx.font = `900 ${0.42 * S}px Arial Black, sans-serif`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillText('?', x, y + 1);
    }
  }

  drawShell(ctx, sh) {
    const S = this.S;
    const [x, y] = this.proj(sh.x, sh.y, 0.25);
    ctx.save();
    ctx.translate(x, y); ctx.rotate(sh.rot);
    const sz = 0.44 * S;
    ctx.fillStyle = '#FF1E42'; ctx.fillRect(-sz / 2, -sz / 2, sz, sz);
    ctx.strokeStyle = '#FFFFFF'; ctx.lineWidth = Math.max(1.5, S * 0.04); ctx.strokeRect(-sz / 2, -sz / 2, sz, sz);
    ctx.fillStyle = '#FF7A92';
    for (const dx of [-0.11, 0.11]) for (const dy of [-0.11, 0.11]) {
      ctx.beginPath(); ctx.arc(dx * S, dy * S, 0.065 * S, 0, Math.PI * 2); ctx.fill();
    }
    ctx.restore();
  }

  drawTrap(ctx, tr) {
    const S = this.S;
    const [x, y] = this.proj(tr.x, tr.y, 0.05);
    ctx.save();
    ctx.fillStyle = tr.color;
    ctx.strokeStyle = '#111'; ctx.lineWidth = Math.max(1, S * 0.03);
    ctx.beginPath();
    ctx.moveTo(x, y - 0.26 * S); ctx.lineTo(x + 0.22 * S, y + 0.1 * S); ctx.lineTo(x - 0.22 * S, y + 0.1 * S);
    ctx.closePath(); ctx.fill(); ctx.stroke();
    ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(x, y - 0.14 * S, 0.04 * S, 0, Math.PI * 2); ctx.fill();
    ctx.restore();
  }

  drawFrost(ctx, fr) {
    const S = this.S;
    const k = fr.age / fr.maxAge;
    const r = fr.r * (0.25 + 0.75 * Math.min(1, k * 2.2));
    const [x, y] = this.proj(fr.x, fr.y, 0.05);
    ctx.save();
    ctx.globalAlpha = Math.max(0, 1 - k);
    ctx.fillStyle = 'rgba(56, 189, 248, 0.35)';
    ctx.strokeStyle = '#BAE6FD'; ctx.lineWidth = Math.max(2, S * 0.08);
    ctx.beginPath(); ctx.ellipse(x, y, r * S, r * S * SQ, 0, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    ctx.restore();
  }

  drawHyperRing(ctx, hw) {
    const S = this.S, p = hw.player;
    const [gx, gy] = this.proj(p.x, p.y, 0.05);
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    const r = (1.1 + 0.3 * Math.sin(this.t * 22)) * S;
    ctx.strokeStyle = hw.hyper.color; ctx.lineWidth = Math.max(3, S * 0.12);
    ctx.beginPath(); ctx.ellipse(gx, gy, r, r * SQ, 0, 0, Math.PI * 2); ctx.stroke();
    ctx.strokeStyle = hw.hyper.color2; ctx.lineWidth = Math.max(2, S * 0.06);
    ctx.beginPath(); ctx.ellipse(gx, gy, r * 0.7, r * 0.7 * SQ, 0, this.t * 8, this.t * 8 + Math.PI * 1.3); ctx.stroke();
    ctx.restore();
  }

  drawHyperBar(ctx, hw) {
    const S = this.S, p = hw.player;
    const [hx, hy] = this.proj(p.x, p.y, 2.35);
    const w = S * 2.4, h = S * 0.32;
    const x0 = hx - w / 2, y0 = hy - h / 2;
    ctx.save();
    // Title pill
    ctx.font = `900 ${Math.max(11, S * 0.28)}px Arial Black, sans-serif`;
    ctx.textAlign = 'center'; ctx.textBaseline = 'bottom';
    ctx.fillStyle = hw.hyper.color2;
    ctx.strokeStyle = '#000'; ctx.lineWidth = Math.max(2, S * 0.06);
    const title = `⚡ ${hw.hyper.name.toUpperCase()} ⚡`;
    ctx.strokeText(title, hx, y0 - S * 0.08);
    ctx.fillText(title, hx, y0 - S * 0.08);
    // Bar background
    ctx.fillStyle = 'rgba(10,12,20,0.92)';
    this.roundRect(ctx, x0, y0, w, h, h * 0.35); ctx.fill();
    // Green good zone (0.55..0.92) & Gold sweet spot (0.72..0.86)
    ctx.fillStyle = '#22C55E'; ctx.fillRect(x0 + w * 0.55, y0 + 2, w * 0.37, h - 4);
    ctx.fillStyle = '#FFE066'; ctx.fillRect(x0 + w * 0.72, y0 + 2, w * 0.14, h - 4);
    // Oscillating needle
    const nx = x0 + w * hw.cursor;
    ctx.fillStyle = '#FFFFFF'; ctx.fillRect(nx - S * 0.05, y0 - S * 0.08, S * 0.1, h + S * 0.16);
    ctx.strokeStyle = '#FFFFFF'; ctx.lineWidth = 2; this.roundRect(ctx, x0, y0, w, h, h * 0.35); ctx.stroke();
    ctx.restore();
  }

  drawPopups(ctx) {
    const S = this.S;
    ctx.save();
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    for (const pop of this.popups) {
      const k = Math.min(1, pop.life / (pop.maxLife * 0.4));
      const [x, y] = this.proj(pop.x, pop.y, pop.z);
      ctx.globalAlpha = k;
      ctx.font = `900 ${Math.max(14, S * 0.42)}px Arial Black, Impact, sans-serif`;
      ctx.strokeStyle = 'rgba(0,0,0,0.85)'; ctx.lineWidth = Math.max(3, S * 0.09);
      ctx.strokeText(pop.text, x, y);
      ctx.fillStyle = pop.color;
      ctx.fillText(pop.text, x, y);
    }
    ctx.restore();
  }

  drawGoal(ctx, s, backPart) {
    const S = this.S, net = this.nets[s];
    const x0 = s * HALF_L, x1 = s * (HALF_L + GOAL_D);
    const node = (r, c) => {
      const y = -GOAL_HW + (c / (NET_COLS - 1)) * GOAL_HW * 2, z = (r / (NET_ROWS - 1)) * GOAL_H;
      return this.proj(x1 + s * net.d[r * NET_COLS + c], y, z);
    };
    const post = (y, z0, z1) => {
      const a = this.proj(x0, y, z0), b = this.proj(x0, y, z1);
      ctx.lineCap = 'butt';
      ctx.strokeStyle = 'rgba(0,0,0,0.5)'; ctx.lineWidth = S * 0.2; ctx.beginPath(); ctx.moveTo(...a); ctx.lineTo(...b); ctx.stroke();
      ctx.strokeStyle = '#f2f2f2'; ctx.lineWidth = S * 0.15; ctx.beginPath(); ctx.moveTo(...a); ctx.lineTo(...b); ctx.stroke();
      ctx.strokeStyle = '#ffffff'; ctx.lineWidth = S * 0.05; ctx.beginPath(); ctx.moveTo(a[0] + S * 0.03, a[1]); ctx.lineTo(b[0] + S * 0.03, b[1]); ctx.stroke();
      ctx.strokeStyle = 'rgba(0,0,0,0.25)'; ctx.lineWidth = 1;
      for (let z = z0 + 0.4; z < z1; z += 0.4) { const m = this.proj(x0, y, z); ctx.beginPath(); ctx.moveTo(m[0] - S * 0.075, m[1]); ctx.lineTo(m[0] + S * 0.075, m[1]); ctx.stroke(); }
    };
    if (backPart) {
      ctx.strokeStyle = 'rgba(255,255,255,0.5)'; ctx.lineWidth = Math.max(1, S * 0.016);
      for (let r = 0; r < NET_ROWS; r++) { ctx.beginPath(); for (let c = 0; c < NET_COLS; c++) { const p = node(r, c); c ? ctx.lineTo(...p) : ctx.moveTo(...p); } ctx.stroke(); }
      for (let c = 0; c < NET_COLS; c++) { ctx.beginPath(); for (let r = 0; r < NET_ROWS; r++) { const p = node(r, c); r ? ctx.lineTo(...p) : ctx.moveTo(...p); } ctx.stroke(); }
      for (let c = 0; c < NET_COLS; c += 2) { const a = this.proj(x0, -GOAL_HW + c / (NET_COLS - 1) * GOAL_HW * 2, GOAL_H); ctx.beginPath(); ctx.moveTo(...a); ctx.lineTo(...node(NET_ROWS - 1, c)); ctx.stroke(); }
      for (let r = 0; r < NET_ROWS; r++) { const a = this.proj(x0, -GOAL_HW, (r / (NET_ROWS - 1)) * GOAL_H); ctx.beginPath(); ctx.moveTo(...a); ctx.lineTo(...node(r, 0)); ctx.stroke(); }
      post(-GOAL_HW, 0, GOAL_H);
      ctx.strokeStyle = 'rgba(220,220,220,0.8)'; ctx.lineWidth = S * 0.06;
      ctx.beginPath(); ctx.moveTo(...this.proj(x1, -GOAL_HW, 0)); ctx.lineTo(...this.proj(x1, -GOAL_HW, GOAL_H)); ctx.stroke();
    } else {
      ctx.strokeStyle = 'rgba(255,255,255,0.5)'; ctx.lineWidth = Math.max(1, S * 0.016);
      for (let r = 0; r < NET_ROWS; r++) { const a = this.proj(x0, GOAL_HW, (r / (NET_ROWS - 1)) * GOAL_H); ctx.beginPath(); ctx.moveTo(...a); ctx.lineTo(...node(r, NET_COLS - 1)); ctx.stroke(); }
      for (let k = 1; k < 4; k++) { const xx = x0 + s * GOAL_D * k / 4; ctx.beginPath(); ctx.moveTo(...this.proj(xx, GOAL_HW, 0)); ctx.lineTo(...this.proj(xx, GOAL_HW, GOAL_H)); ctx.stroke(); }
      ctx.strokeStyle = 'rgba(220,220,220,0.8)'; ctx.lineWidth = S * 0.06;
      ctx.beginPath(); ctx.moveTo(...this.proj(x1, GOAL_HW, 0)); ctx.lineTo(...this.proj(x1, GOAL_HW, GOAL_H)); ctx.lineTo(...this.proj(x1, -GOAL_HW, GOAL_H)); ctx.stroke();
      const a = this.proj(x0, -GOAL_HW, GOAL_H), b = this.proj(x0, GOAL_HW, GOAL_H);
      ctx.lineCap = 'round';
      ctx.strokeStyle = 'rgba(0,0,0,0.5)'; ctx.lineWidth = S * 0.2; ctx.beginPath(); ctx.moveTo(...a); ctx.lineTo(...b); ctx.stroke();
      ctx.strokeStyle = '#f2f2f2'; ctx.lineWidth = S * 0.15; ctx.beginPath(); ctx.moveTo(...a); ctx.lineTo(...b); ctx.stroke();
      ctx.strokeStyle = '#fff'; ctx.lineWidth = S * 0.05; ctx.beginPath(); ctx.moveTo(a[0], a[1] - S * 0.03); ctx.lineTo(b[0], b[1] - S * 0.03); ctx.stroke();
      post(GOAL_HW, 0, GOAL_H);
    }
  }

  drawBrick(ctx, br) {
    const S = this.S;
    const [x, y] = this.proj(br.x, br.y, br.z);
    const a = Math.min(1, br.life / 0.8);
    const L = (br.len === 2 ? 0.5 : 0.26) * S, H = 0.2 * S, D = 0.12 * S * Math.abs(Math.cos(br.tumble));
    ctx.save(); ctx.globalAlpha = a; ctx.translate(x, y); ctx.rotate(br.rot);
    ctx.fillStyle = shade(br.c, -0.3); ctx.fillRect(-L / 2, -H / 2, L, H);
    ctx.fillStyle = br.c; ctx.fillRect(-L / 2, -H / 2 - D, L, H * 0.75);
    ctx.fillStyle = shade(br.c, 0.25); ctx.fillRect(-L / 2, -H / 2 - D, L, Math.max(1, D));
    const n = br.len === 2 ? 2 : 1;
    for (let i = 0; i < n; i++) {
      const sx = -L / 2 + (i + 0.5) * L / n;
      ctx.fillStyle = shade(br.c, -0.15); ctx.fillRect(sx - S * 0.06, -H / 2 - D - S * 0.05, S * 0.12, S * 0.05);
      ctx.fillStyle = shade(br.c, 0.3); ctx.beginPath(); ctx.ellipse(sx, -H / 2 - D - S * 0.05, S * 0.06, S * 0.025, 0, 0, Math.PI * 2); ctx.fill();
    }
    ctx.strokeStyle = 'rgba(0,0,0,0.35)'; ctx.lineWidth = 1; ctx.strokeRect(-L / 2, -H / 2 - D, L, H + D);
    ctx.restore();
  }

  drawAim(ctx, aim, p) {
    const S = this.S;
    const col = (k) => { const t = Math.min(1, k); return `rgb(255,${(235 - t * 200) | 0},${(60 - t * 40) | 0})`; };
    ctx.save();
    for (let i = 2; i < aim.pts.length; i += 3) {
      const q = aim.pts[i];
      const fade = 1 - i / aim.pts.length;
      const [gx, gy] = this.proj(q.x, q.y, 0);
      ctx.fillStyle = `rgba(0,0,0,${0.25 * fade})`;
      ctx.beginPath(); ctx.ellipse(gx, gy, S * 0.07, S * 0.07 * SQ, 0, 0, Math.PI * 2); ctx.fill();
      const [ax, ay] = this.proj(q.x, q.y, q.z + 0.2);
      ctx.globalAlpha = 0.35 + 0.65 * fade;
      ctx.fillStyle = col(aim.power);
      ctx.beginPath(); ctx.arc(ax, ay, S * (0.09 + 0.05 * fade), 0, Math.PI * 2); ctx.fill();
      ctx.globalAlpha = 1;
    }
    if (p) {
      const [gx, gy] = this.proj(p.x, p.y, 0);
      ctx.lineWidth = S * 0.12; ctx.lineCap = 'round';
      ctx.strokeStyle = 'rgba(0,0,0,0.35)';
      ctx.beginPath(); ctx.ellipse(gx, gy, S * 0.85, S * 0.85 * SQ, 0, Math.PI * 0.8, Math.PI * 2.2); ctx.stroke();
      ctx.strokeStyle = col(aim.power);
      ctx.beginPath(); ctx.ellipse(gx, gy, S * 0.85, S * 0.85 * SQ, 0, Math.PI * 0.8, Math.PI * (0.8 + 1.4 * aim.power)); ctx.stroke();
    }
    ctx.restore();
  }

  drawReplayOverlay(ctx) {
    const W = this.W, H = this.H, bar = H * 0.08;
    ctx.fillStyle = 'rgba(0,0,0,0.85)'; ctx.fillRect(0, 0, W, bar); ctx.fillRect(0, H - bar, W, bar);
    const v = ctx.createRadialGradient(W / 2, H / 2, H * 0.3, W / 2, H / 2, H * 0.9);
    v.addColorStop(0, 'rgba(0,0,0,0)'); v.addColorStop(1, 'rgba(0,0,0,0.45)');
    ctx.fillStyle = v; ctx.fillRect(0, 0, W, H);
    const fs = bar * 0.45;
    ctx.font = `900 ${fs}px Arial Black, Arial, sans-serif`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    const cx = W / 2, tw = ctx.measureText('REPLAY').width;
    if (Math.floor(this.t * 2) % 2 === 0) { ctx.fillStyle = '#ff1744'; ctx.beginPath(); ctx.arc(cx - tw / 2 - fs * 0.6, bar / 2, fs * 0.3, 0, Math.PI * 2); ctx.fill(); }
    ctx.fillStyle = '#fff'; ctx.fillText('REPLAY', cx, bar / 2);
    ctx.textAlign = 'right'; ctx.font = `700 ${fs * 0.6}px Segoe UI, Arial, sans-serif`; ctx.fillStyle = 'rgba(255,255,255,0.7)';
    ctx.fillText('Space / tap to skip', W - bar * 0.5, H - bar / 2);
  }
}
