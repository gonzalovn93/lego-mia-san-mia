// Zero-dependency headless test harness for LEGO Strikers 5v5 (CDP over pipe).
//   node tools/headless-test.mjs            -> syntax check + full browser test
//   node tools/headless-test.mjs --syntax-only
import { spawn, execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const SHOTS = path.join(ROOT, 'tools', 'screenshots');
const PORT = 5199;
const sleep = (ms) => new Promise(r => setTimeout(r, ms));
const results = [];
const check = (name, ok, detail = '') => { results.push({ name, ok: !!ok, detail }); console.log(`${ok ? '  ✔' : '  ✘'} ${name}${detail ? '  — ' + detail : ''}`); };

function syntaxCheck() {
  console.log('\n[1] Syntax check');
  const files = ['server.js'];
  const walk = (d) => { for (const f of fs.readdirSync(d)) { const p = path.join(d, f); fs.statSync(p).isDirectory() ? walk(p) : p.endsWith('.js') && files.push(path.relative(ROOT, p)); } };
  walk(path.join(ROOT, 'src'));
  let ok = true;
  for (const f of files) {
    try { execFileSync(process.execPath, ['--check', path.join(ROOT, f)], { stdio: 'pipe' }); check(`node --check ${f}`, true); }
    catch (e) { ok = false; check(`node --check ${f}`, false, String(e.stderr || e.message).split('\n').slice(0, 4).join(' ')); }
  }
  return ok;
}

class PipeCDP {
  constructor(proc) {
    this.out = proc.stdio[3]; this.id = 0; this.pending = new Map(); this.handlers = new Map(); this.buf = '';
    proc.stdio[4].on('data', (d) => {
      this.buf += d.toString();
      let i;
      while ((i = this.buf.indexOf('\0')) >= 0) {
        const raw = this.buf.slice(0, i); this.buf = this.buf.slice(i + 1);
        const msg = JSON.parse(raw);
        if (msg.id && this.pending.has(msg.id)) {
          const { resolve, reject } = this.pending.get(msg.id); this.pending.delete(msg.id);
          msg.error ? reject(new Error(msg.error.message)) : resolve(msg.result);
        } else if (msg.method) (this.handlers.get((msg.sessionId || '') + '|' + msg.method) || []).forEach(h => h(msg.params));
      }
    });
  }
  send(method, params = {}, sessionId) {
    const id = ++this.id;
    const m = { id, method, params }; if (sessionId) m.sessionId = sessionId;
    this.out.write(JSON.stringify(m) + '\0');
    return new Promise((resolve, reject) => this.pending.set(id, { resolve, reject }));
  }
  on(key, h) { if (!this.handlers.has(key)) this.handlers.set(key, []); this.handlers.get(key).push(h); }
  session(sessionId, targetId) {
    const self = this;
    return { targetId, send: (m, p) => self.send(m, p, sessionId), on: (m, h) => self.on(sessionId + '|' + m, h),
      close: () => self.send('Target.closeTarget', { targetId }).catch(() => {}) };
  }
}

let browser = null, BASE = '', INTERCEPT = false;
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.png': 'image/png', '.json': 'application/json' };

async function evaluate(c, expr) {
  const r = await c.send('Runtime.evaluate', { expression: expr, returnByValue: true, awaitPromise: true });
  if (r.exceptionDetails) throw new Error('eval failed: ' + (r.exceptionDetails.exception?.description || r.exceptionDetails.text));
  return r.result.value;
}
async function waitFor(c, expr, timeout = 6000) {
  const t0 = Date.now();
  while (Date.now() - t0 < timeout) { try { if (await evaluate(c, expr)) return true; } catch {} await sleep(70); }
  return false;
}
const KEYS = {
  KeyD: ['d', 68], KeyA: ['a', 65], KeyW: ['w', 87], KeyS: ['s', 83], KeyJ: ['j', 74], KeyK: ['k', 75], KeyM: ['m', 77],
  KeyQ: ['q', 81], KeyL: ['l', 76], Space: [' ', 32], Escape: ['Escape', 27], ShiftLeft: ['Shift', 16], ArrowRight: ['ArrowRight', 39],
};
async function key(c, code, type) {
  const [k, vk] = KEYS[code];
  await c.send('Input.dispatchKeyEvent', { type, code, key: k, windowsVirtualKeyCode: vk, nativeVirtualKeyCode: vk });
}
async function press(c, code, holdMs = 55) { await key(c, code, 'keyDown'); await sleep(holdMs); await key(c, code, 'keyUp'); }
async function center(c, sel) {
  return evaluate(c, `(() => { const r = document.querySelector(${JSON.stringify(sel)}).getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2, w: r.width, h: r.height }; })()`);
}
async function click(c, sel) {
  const p = await center(c, sel);
  await c.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: p.x, y: p.y });
  await c.send('Input.dispatchMouseEvent', { type: 'mousePressed', x: p.x, y: p.y, button: 'left', clickCount: 1 });
  await c.send('Input.dispatchMouseEvent', { type: 'mouseReleased', x: p.x, y: p.y, button: 'left', clickCount: 1 });
}
async function shot(c, name) {
  const r = await c.send('Page.captureScreenshot', { format: 'png' });
  fs.writeFileSync(path.join(SHOTS, name + '.png'), Buffer.from(r.data, 'base64'));
}
const S = (c) => evaluate(c, '__game.summary()');
const CTRL = (c) => evaluate(c, '__game.controlled()');

function watchErrors(c, label, errors) {
  c.on('Runtime.exceptionThrown', (p) => errors.push(`[${label}] exception: ${p.exceptionDetails.exception?.description || p.exceptionDetails.text}`));
  c.on('Runtime.consoleAPICalled', (p) => { if (p.type === 'error' || p.type === 'warning') errors.push(`[${label}] console.${p.type}: ${p.args.map(a => a.value ?? a.description).join(' ')}`); });
  c.on('Log.entryAdded', (p) => { if (p.entry.level === 'error' && !/favicon/.test(p.entry.url || '')) errors.push(`[${label}] log: ${p.entry.text} ${p.entry.url || ''}`); });
  c.on('Network.loadingFailed', (p) => { if (!p.canceled) errors.push(`[${label}] network failed: ${p.errorText}`); });
  c.on('Network.responseReceived', (p) => { if (p.response.status >= 400) errors.push(`[${label}] HTTP ${p.response.status} ${p.response.url}`); });
}

async function openPage(label, errors) {
  const { targetId } = await browser.send('Target.createTarget', { url: 'about:blank' });
  const { sessionId } = await browser.send('Target.attachToTarget', { targetId, flatten: true });
  const c = browser.session(sessionId, targetId);
  watchErrors(c, label, errors);
  await Promise.all([c.send('Runtime.enable'), c.send('Log.enable'), c.send('Page.enable'), c.send('Network.enable')]);
  if (INTERCEPT) {
    await c.send('Fetch.enable', { patterns: [{ urlPattern: `${BASE}*` }] });
    c.on('Fetch.requestPaused', async (p) => {
      let rel = decodeURIComponent(new URL(p.request.url).pathname); if (rel === '/') rel = '/index.html';
      const file = path.normalize(path.join(ROOT, rel));
      if (file.startsWith(ROOT) && fs.existsSync(file) && fs.statSync(file).isFile()) {
        await c.send('Fetch.fulfillRequest', { requestId: p.requestId, responseCode: 200,
          responseHeaders: [{ name: 'Content-Type', value: MIME[path.extname(file)] || 'application/octet-stream' }],
          body: fs.readFileSync(file).toString('base64') }).catch(() => {});
      } else {
        await c.send('Fetch.fulfillRequest', { requestId: p.requestId, responseCode: 404, responseHeaders: [], body: '' }).catch(() => {});
      }
    });
  }
  return c;
}

// ---------------------------------------------------------------- desktop test
async function desktopTest(errors) {
  console.log('\n[3] Desktop + Strikers Arcade + Multi-Team');
  const c = await openPage('desktop', errors);
  await c.send('Emulation.setDeviceMetricsOverride', { width: 1366, height: 768, deviceScaleFactor: 1, mobile: false });
  await c.send('Page.navigate', { url: `${BASE}?debug=1` });
  check('game boots (window.__game)', await waitFor(c, '!!window.__game', 10000));
  await sleep(1200);
  await shot(c, '01-menu');
  check('menu visible with Strikers mode default', await evaluate(c, `!document.querySelector('#menu').classList.contains('hidden') && __game.summary().mode === 'strikers'`));

  // Team picker + kit clash test
  await click(c, '[data-pick="away"][data-dir="1"]'); // BVB -> RMA
  await sleep(120);
  check('team picker arrow cycles away club', (await S(c)).awayKey === 'RMA', (await S(c)).awayKey);
  await evaluate(c, `__game.selectTeams('FCB', 'LIV')`);
  await sleep(100);
  check('kit-clash auto-swaps away kit (FCB vs LIV)', (await S(c)).clash === true);
  // Select Real Madrid vs Barcelona for multi-team visual check, then kick off!
  await evaluate(c, `__game.selectTeams('RMA', 'BAR')`);
  await sleep(200);
  await shot(c, '01b-menu-rma-bar');
  check('RMA vs BAR selected (no clash)', (await S(c)).homeKey === 'RMA' && (await S(c)).awayKey === 'BAR' && !(await S(c)).clash);

  await click(c, '[data-diff="ucl"]');
  await click(c, '#btn-kickoff');
  check('kick-off → PLAYING', await waitFor(c, `__game.summary().state === 'PLAYING'`, 4000));
  check('scoreboard shows RMA vs BAR', await evaluate(c, `document.querySelector('#name-home').textContent === 'RMA' && document.querySelector('#name-away').textContent === 'BAR'`));
  let s = await S(c);
  check('audio context running', s.audio === 'running', s.audio);

  const clearOpps = `(() => { const g = __game.game; Object.assign(g.controlled, { state: 'normal', stun: 0, frozenT: 0 }); for (const p of g.world.players) if (p.team==='away' && !p.isGK) { p.x = -12; p.y = (p.idx - 2.5) * 3; } })()`;
  await evaluate(c, clearOpps);
  let p0 = await CTRL(c);
  await key(c, 'KeyD', 'keyDown'); await sleep(600); await key(c, 'KeyD', 'keyUp');
  let p1 = await CTRL(c);
  check('D moves controlled player right', p1.x - p0.x > 1.5, `dx=${(p1.x - p0.x).toFixed(2)} (${p0.id})`);
  await evaluate(c, clearOpps);
  p1 = await CTRL(c);
  await key(c, 'ArrowRight', 'keyDown'); await sleep(300); await key(c, 'ArrowRight', 'keyUp');
  const p2 = await CTRL(c);
  check('Arrow keys move too', p2.x > p1.x + 0.4 && p2.id === p1.id, `dx=${(p2.x - p1.x).toFixed(2)}`);
  await shot(c, '02-gameplay');

  // Spin-Deke with ball (tap K)
  await evaluate(c, `(() => { const g = __game.game; Object.assign(g.controlled, { x: 0, y: 0, state: 'normal', stun: 0, kickCooldown: 0 }); g.world.ball.owner = g.controlled; })()`);
  await press(c, 'KeyK', 40);
  await sleep(60);
  check('tap K with ball = Spin-Deke', (await CTRL(c)).state === 'deke', (await CTRL(c)).state);
  await sleep(350);

  // Pass builds Strikers ball charge! (clear away interceptors so the pass flies cleanly)
  await evaluate(c, `(() => { const g = __game.game; Object.assign(g.controlled, { x: -2, y: 0, dir: 0, state: 'normal', stun: 0, kickCooldown: 0 }); g.world.ball.owner = g.controlled; g.world.ball.charge = 0; for (const p of g.world.players) if (p.team==='away' && !p.isGK) { p.x = -15; p.y = 8; } })()`);
  const pa0 = (await S(c)).stats.home.passAtt;
  await press(c, 'Space');
  await sleep(70);
  s = await S(c);
  check('Space with ball = pass + charges ball', s.stats.home.passAtt === pa0 + 1 && s.ball.charge > 0.5, `passAtt=${s.stats.home.passAtt} charge=${s.ball.charge.toFixed(2)}`);
  await sleep(450);

  // Big-Hit Body Check into Electric Wall!
  await evaluate(c, `(() => { const g = __game.game; const v = g.world.players.find(p => p.team==='away' && !p.isGK); Object.assign(g.controlled, { x: 0, y: 9.8, dir: Math.PI/2, state: 'normal', stun: 0, tackleCooldown: 0 }); Object.assign(v, { x: 0, y: 10.6, vx: 0, vy: 0, state: 'normal', stun: 0, shockT: 0 }); g.world.ball.owner = null; g.world.ball.x = -12; g.world.ball.y = -8; })()`);
  await press(c, 'KeyK', 40);
  await sleep(320);
  const wallRes = await evaluate(c, `(() => { const v = __game.game.world.players.find(p => p.team==='away' && !p.isGK); return { bigHits: __game.game.stats.home.bigHits, shockT: v.shockT, arcs: __game.renderer.arcs.length }; })()`);
  check('tap K off-ball = Big-Hit Body Check', wallRes.bigHits >= 1, `bigHits=${wallRes.bigHits}`);
  check('slamming opponent into fence triggers Electric Wall Shock', wallRes.shockT > 0 || wallRes.arcs > 0, `shockT=${wallRes.shockT.toFixed(2)} arcs=${wallRes.arcs}`);
  await shot(c, '03-electric-shock');
  await sleep(250);

  // All 5 LEGO Power-Up Items via KeyQ
  for (const [id, verifyExpr] of [
    ['shell', '__game.summary().shells >= 1 || __game.summary().inv.home.length === 0'],
    ['turbo', '__game.game.world.players.some(p => p.team === "home" && p.turboT > 1)'],
    ['trap', '__game.summary().traps >= 3'],
    ['mega', '__game.game.world.players.some(p => p.team === "home" && p.megaT > 1)'],
    ['freeze', '__game.summary().frosts >= 1'],
  ]) {
    await evaluate(c, `(() => { const g = __game.game; g.items.inv.home.length = 0; __game.giveItem('home', '${id}'); Object.assign(g.controlled, { x: 0, y: 0, state: 'normal', stun: 0, frozenT: 0 }); if ('${id}' === 'shell') { for (const p of g.world.players) if (p.team==='away' && !p.isGK) { p.x = 12; p.y = 0; } } })()`);
    await press(c, 'KeyQ');
    await sleep(90);
    check(`item [${id}] activates via Q`, await evaluate(c, verifyExpr));
  }
  await shot(c, '03b-mega-items');
  await evaluate(c, `(() => { const p = __game.game.controlled; p.megaT = 0; p.turboT = 0; })()`);

  // Hyper Strike wind-up + shot (and verify ALWAYS 1 goal!)
  await evaluate(c, `(() => { const g = __game.game; __game.fillHyper('home'); Object.assign(g.controlled, { x: 6, y: 0, dir: 0, state: 'normal', stun: 0, kickCooldown: 0 }); g.world.ball.owner = g.controlled; for (const p of g.world.players) if (p.team==='away' && !p.isGK) p.x = -12; })()`);
  await key(c, 'KeyJ', 'keyDown');
  await sleep(420);
  check('Hyper Strike wind-up activates when Hyper Ready', (await S(c)).hyperWindup === true);
  await shot(c, '04-hyper-windup');
  await key(c, 'KeyJ', 'keyUp');
  await sleep(140);
  s = await S(c);
  check('Hyper Strike launches blazing shot & drains Hyper meter', s.hyper.home < 0.05 && (s.ball.hyper || s.state === 'GOAL'), `hyper=${s.hyper.home.toFixed(4)} ballHyper=${s.ball.hyper}`);
  await waitFor(c, `__game.summary().state === 'PLAYING'`, 9000);
  if ((await S(c)).state !== 'PLAYING') { await press(c, 'Space'); await waitFor(c, `__game.summary().state === 'PLAYING'`, 4000); }

  // Force a Hyper Goal -> verify score increments by EXACTLY +1 (user preference!)
  const sc0 = (await S(c)).score.home;
  await evaluate(c, `__game.forceGoal('home', true)`);
  check('Hyper Goal detected → GOAL state', await waitFor(c, `__game.summary().state === 'GOAL'`, 2000));
  s = await S(c);
  check('Hyper Goal awards exactly 1 goal (always 1 goal rule)', s.score.home === sc0 + 1, `${sc0}→${s.score.home}`);
  check('LEGO brick explosion spawned (240 bricks)', s.bricks > 150, `bricks=${s.bricks}`);
  await sleep(400);
  await shot(c, '05-goal-celebration');
  check('slow-motion replay starts', await waitFor(c, `__game.summary().state === 'REPLAY'`, 5000));
  await sleep(900);
  await shot(c, '06-replay');
  await press(c, 'Space');
  check('Space skips replay → kick-off', await waitFor(c, `['KICKOFF','PLAYING'].includes(__game.summary().state)`, 2000));
  await waitFor(c, `__game.summary().state === 'PLAYING'`, 3000);

  // Mute & Pause check
  await press(c, 'KeyM'); await sleep(300);
  check('M mutes audio', (await S(c)).muted && (await S(c)).masterGain < 0.01);
  await press(c, 'KeyM'); await sleep(300);
  await press(c, 'Escape'); await sleep(80);
  check('Esc pauses', (await S(c)).state === 'PAUSED');
  await press(c, 'Escape'); await sleep(80);
  check('Esc resumes', (await S(c)).state === 'PLAYING');

  // Halftime → 2nd half (tie score) → Sudden Death Golden Goal → FULLTIME!
  await evaluate(c, `__game.setClock(119.7)`);
  check('half time reached', await waitFor(c, `__game.summary().state === 'HALFTIME'`, 3000));
  await sleep(250);
  await shot(c, '07-halftime');
  await click(c, '#btn-second-half');
  check('second half swaps ends', await waitFor(c, `__game.summary().half === 2 && __game.game.world.sides.home === -1`, 3000));
  await waitFor(c, `__game.summary().state === 'PLAYING'`, 3000);

  // Force tie at end of 2nd half -> must enter Sudden Death Golden Goal (half === 3)!
  await evaluate(c, `(() => { __game.game.score.away = __game.game.score.home; __game.setClock(119.7); })()`);
  check('tied 2nd half enters Sudden Death Golden Goal (half 3)', await waitFor(c, `__game.summary().half === 3`, 3500));
  await waitFor(c, `__game.summary().state === 'PLAYING'`, 3000);
  await evaluate(c, `__game.forceGoal('home', false)`);
  check('Golden Goal triggers GOAL', await waitFor(c, `__game.summary().state === 'GOAL'`, 2000));
  await waitFor(c, `__game.summary().state === 'REPLAY'`, 5000);
  await press(c, 'Space');
  check('Golden Goal ends match immediately → FULLTIME', await waitFor(c, `__game.summary().state === 'FULLTIME' && __game.summary().goldenGoal === true`, 3000));
  await sleep(300);
  await shot(c, '08-results');
  const perf = await evaluate(c, `__game.perf.avgMs`);
  check('frame time (informational)', true, `${perf.toFixed(1)} ms avg (${(1000 / perf).toFixed(0)} fps, headless)`);

  // Classic 5v5 toggle check
  await click(c, '#btn-menu');
  await waitFor(c, `__game.summary().state === 'MENU'`, 2000);
  await click(c, '[data-mode="classic"]');
  check('Classic 5v5 mode toggle works', await evaluate(c, `__game.summary().mode === 'classic' && document.body.classList.contains('classic-mode')`));
  c.close();
}

// ---------------------------------------------------------------- mobile touch test
async function touch(c, type, points) {
  await c.send('Input.dispatchTouchEvent', { type, touchPoints: points.map((p, i) => ({ x: p.x, y: p.y, id: p.id ?? i, radiusX: 8, radiusY: 8, force: 1 })) });
}
async function mobileTest(errors) {
  console.log('\n[4] Mobile + touch (+ ITEM button)');
  const c = await openPage('mobile', errors);
  await c.send('Emulation.setDeviceMetricsOverride', { width: 844, height: 390, deviceScaleFactor: 2, mobile: true, screenOrientation: { type: 'landscapePrimary', angle: 90 } });
  await c.send('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 5 });
  await c.send('Emulation.setEmitTouchEventsForMouse', { enabled: true, configuration: 'mobile' });
  await c.send('Page.navigate', { url: `${BASE}?debug=1` });
  check('mobile boots', await waitFor(c, '!!window.__game', 10000));
  await sleep(1000);
  check('touch controls auto-enabled', await evaluate(c, `document.body.classList.contains('touch-on')`));
  await shot(c, '09-mobile-menu');
  const kb = await center(c, '#btn-kickoff');
  await touch(c, 'touchStart', [{ x: kb.x, y: kb.y, id: 9 }]); await sleep(40); await touch(c, 'touchEnd', []);
  check('tap KICK OFF starts match', await waitFor(c, `__game.summary().state === 'PLAYING'`, 5000));

  // Joystick drag
  await evaluate(c, `(() => { const g = __game.game; Object.assign(g.controlled, { state: 'normal', stun: 0 }); for (const p of g.world.players) if (p.team==='away' && !p.isGK) { p.x = -12; p.y = (p.idx - 2.5) * 3; } })()`);
  const p0 = await CTRL(c);
  const jx = 120, jy = 290;
  await touch(c, 'touchStart', [{ x: jx, y: jy, id: 1 }]);
  for (let i = 1; i <= 6; i++) { await touch(c, 'touchMove', [{ x: jx + i * 10, y: jy, id: 1 }]); await sleep(16); }
  await sleep(600);
  const p1 = await CTRL(c);
  check('virtual joystick moves player', p1.x - p0.x > 1.2, `dx=${(p1.x - p0.x).toFixed(2)}`);
  await touch(c, 'touchEnd', []);

  // Touch ITEM button
  await evaluate(c, `__game.giveItem('home', 'turbo')`);
  await sleep(80);
  const ib = await center(c, '#btn-item');
  await touch(c, 'touchStart', [{ x: ib.x, y: ib.y, id: 5 }]); await sleep(50); await touch(c, 'touchEnd', []);
  await sleep(90);
  check('touch ITEM button fires held item', (await CTRL(c)).turboT > 1);
  await shot(c, '10-mobile-strikers');

  // Touch PASS & SHOOT
  await evaluate(c, `(() => { const g = __game.game; Object.assign(g.controlled, { x: -3, y: 0, state: 'normal', stun: 0, kickCooldown: 0 }); g.world.ball.owner = g.controlled; })()`);
  const pa0 = (await S(c)).stats.home.passAtt;
  const pb = await center(c, '#btn-pass');
  await touch(c, 'touchStart', [{ x: pb.x, y: pb.y, id: 3 }]); await sleep(50); await touch(c, 'touchEnd', []);
  await sleep(90);
  check('PASS button passes', (await S(c)).stats.home.passAtt === pa0 + 1);

  await evaluate(c, `(() => { const g = __game.game; g.hyper.home = 0; Object.assign(g.controlled, { x: 9, y: 1, dir: 0, state: 'normal', stun: 0, kickCooldown: 0 }); g.world.ball.owner = g.controlled; for (const p of g.world.players) if (p.team==='away' && !p.isGK) p.x = -12; })()`);
  const sh0 = (await S(c)).stats.home.shots;
  const shb = await center(c, '#btn-shoot');
  await touch(c, 'touchStart', [{ x: shb.x, y: shb.y, id: 4 }]); await sleep(420);
  const charging = (await S(c)).charging;
  await touch(c, 'touchEnd', []); await sleep(100);
  check('SHOOT button charges & shoots', charging && (await S(c)).stats.home.shots === sh0 + 1);

  await c.send('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 2, mobile: true, screenOrientation: { type: 'portraitPrimary', angle: 0 } });
  await sleep(500);
  await shot(c, '12-mobile-portrait');
  check('portrait resize keeps running', (await S(c)).state !== undefined);
  c.close();
}

async function main() {
  const ok = syntaxCheck();
  if (process.argv.includes('--syntax-only')) process.exit(ok ? 0 : 1);
  if (!ok) { console.log('\nSyntax errors — aborting browser tests.'); process.exit(1); }
  fs.mkdirSync(SHOTS, { recursive: true });

  console.log('\n[2] Starting server + headless Chrome');
  const server = spawn(process.execPath, [path.join(ROOT, 'server.js'), '--no-open', `--port=${PORT}`], { stdio: 'pipe' });
  let serverOk = false;
  for (let i = 0; i < 15 && !serverOk; i++) {
    await sleep(200);
    try { const r = await fetch(`http://127.0.0.1:${PORT}/index.html`); serverOk = r.ok && (await r.text()).includes('LEGO'); } catch {}
  }
  INTERCEPT = !serverOk || process.argv.includes('--intercept');
  BASE = INTERCEPT ? 'http://msm.test/' : `http://127.0.0.1:${PORT}/`;
  check('local server responds', serverOk || process.argv.includes('--intercept'), serverOk ? BASE : 'using CDP interception fallback');

  const chromeCandidates = [
    process.env.CHROME_PATH,
    'C:/Program Files/Google/Chrome/Application/chrome.exe',
    'C:/Program Files (x86)/Google/Chrome/Application/chrome.exe',
    'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
  ].filter(Boolean);
  const chromePath = chromeCandidates.find(p => fs.existsSync(p));
  if (!chromePath) { console.log('No Chrome/Edge found'); server.kill(); process.exit(1); }
  const profile = fs.mkdtempSync(path.join(os.tmpdir(), 'msm-chrome-'));
  const chrome = spawn(chromePath, [
    '--headless=new', '--no-sandbox', '--remote-debugging-pipe', `--user-data-dir=${profile}`, '--no-first-run', '--no-default-browser-check',
    '--autoplay-policy=no-user-gesture-required', '--window-size=1366,768', '--mute-audio', 'about:blank',
  ], { stdio: ['ignore', 'pipe', 'pipe', 'pipe', 'pipe'] });
  browser = new PipeCDP(chrome);
  let up = false, ver = '';
  try { ver = (await Promise.race([browser.send('Browser.getVersion'), sleep(8000).then(() => { throw new Error('timeout'); })])).product; up = true; } catch {}
  check('headless Chrome started', up, `${path.basename(chromePath)} ${ver}`);
  const errors = [];
  try {
    if (up) { await desktopTest(errors); await mobileTest(errors); }
  } catch (e) {
    check('test run completed without harness error', false, e.stack || e.message);
  } finally {
    console.log('\n[5] Console / runtime errors');
    check('no console errors, exceptions or failed requests', errors.length === 0, errors.slice(0, 12).join('\n      '));
    chrome.kill(); server.kill();
    await sleep(300);
    try { fs.rmSync(profile, { recursive: true, force: true }); } catch {}
  }
  const failed = results.filter(r => !r.ok);
  console.log(`\n${results.length - failed.length}/${results.length} checks passed. Screenshots: ${path.relative(ROOT, SHOTS)}`);
  process.exit(failed.length ? 1 : 0);
}
main();
