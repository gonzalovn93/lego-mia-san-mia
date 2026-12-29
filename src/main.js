// LEGO Strikers 5v5 — game bootstrap, multi-team setup, Strikers mechanics, Hyper Strike, Golden Goal.
import { TEAMS, TEAM_ORDER, DIFFICULTY, FORMATION, HALF_SECONDS, resolveMatchKits } from './data/teams.js';
import {
  HALF_L, HALF_W, GOAL_HW, GOAL_H, createWorld, createPlayer, stepWorld, kick, startSlide,
  startCheck, startDeke, predictBall, predictGoalLineCrossing, shotXg,
} from './engine/physics.js';
import { createItemSystem, resetArenaItems, grantItem, useItem, stepItems, ITEM_DEFS } from './engine/items.js';
import { TeamAI, interceptPoint } from './engine/ai.js';
import { Renderer } from './engine/renderer.js';
import { GameAudio } from './engine/audio.js';
import { Input } from './engine/input.js';
import { HUD } from './ui/hud.js';

const DT = 1 / 60;
const DEBUG = new URLSearchParams(location.search).has('debug');
const $ = (s) => document.querySelector(s);
const hyp = Math.hypot;
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);

const canvas = $('#game');
const renderer = new Renderer(canvas);
const audio = new GameAudio();
const input = new Input();
const hud = new HUD(TEAMS);

const game = {
  state: 'MENU', stateT: 0, difficulty: 'bundesliga', diff: DIFFICULTY.bundesliga,
  mode: 'strikers', homeKey: 'FCB', awayKey: 'BVB', matchKits: resolveMatchKits('FCB', 'BVB'),
  world: null, ais: null, items: createItemSystem(), controlled: null,
  score: { home: 0, away: 0 }, hyper: { home: 0, away: 0 },
  half: 1, clock: 0, goldenGoal: false,
  charge: null, aim: null, hyperWindup: null, volleyBuf: 0, hitStop: 0,
  stats: null, pstats: null, replayBuf: [], replay: null,
  kickoffSlot: 'home', timeScale: 1, pausedFrom: null, scorers: [], pendingPass: null,
  lastPass: null, attract: true, goalInfo: null, netCooldown: 0, boardCooldown: 0,
};

// ---------------------------------------------------------------- setup
function newStats() {
  const t = () => ({ poss: 0, shots: 0, onTarget: 0, xg: 0, passAtt: 0, passComp: 0, tackles: 0, bigHits: 0, saves: 0, goals: 0 });
  return { home: t(), away: t() };
}

function refreshMatchKits() {
  game.matchKits = resolveMatchKits(game.homeKey, game.awayKey);
  renderer.setTheme(game.matchKits.home, game.matchKits.away);
  hud.updateMenuPreview(game.matchKits);
}

function buildWorld() {
  const w = createWorld(game.mode === 'strikers');
  for (const slot of ['home', 'away']) {
    game.matchKits[slot].players.forEach((d, i) => w.players.push(createPlayer(slot, d, i)));
  }
  game.pstats = new Map(w.players.map(p => [p, { goals: 0, assists: 0, shots: 0, onTarget: 0, passAtt: 0, passComp: 0, tackles: 0, saves: 0, turnovers: 0 }]));
  return w;
}

function applyDifficulty() {
  game.diff = DIFFICULTY[game.difficulty];
  for (const p of game.world.players) p.speedMul = p.team === 'away' ? game.diff.aiSpeedMul : 1;
  game.ais = { home: new TeamAI(game.world, 'home', game.diff, true), away: new TeamAI(game.world, 'away', game.diff, false) };
}

function placeKickoff(kicking) {
  const w = game.world;
  w.ball = {
    ...w.ball, x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, spin: 0, owner: null, inGoal: false,
    lastKick: null, lastTouch: null, charge: 0, hyper: null, trail: [],
  };
  for (const p of w.players) {
    const s = w.sides[p.team];
    const f = FORMATION[p.role] || FORMATION.CM;
    let x = f.def[0] * HALF_L * s * 0.85, y = f.def[1] * HALF_W;
    if (p.isGK) x = -s * (HALF_L - 0.8);
    if (p.team === kicking) {
      if (p.role === 'ST') { x = -s * 0.7; y = 0; }
      else if (p.role === 'CAM' || p.role === 'W') { x = -s * 1.8; y = p.role === 'W' ? -4 : 3; }
    } else if (!p.isGK) {
      x = Math.min(-4, x * s) * s;
    }
    if (!p.isGK && x * s > -0.5) x = -s * 0.5;
    Object.assign(p, {
      x, y, px: x, py: y, vx: 0, vy: 0, wantX: 0, wantY: 0, state: 'normal', stateT: 0, stun: 0,
      invulnT: 0, frozenT: 0, megaT: 0, turboT: 0, shockT: 0, dekeSpin: 0,
      dir: s > 0 ? 0 : Math.PI, kickCooldown: 0, celebrate: 0, holdT: undefined, reactUntil: undefined, runTarget: null,
    });
  }
  game.kickoffSlot = kicking;
  game.charge = null; game.aim = null; game.hyperWindup = null; game.volleyBuf = 0;
  resetArenaItems(game.items);
}

function startMatch() {
  audio.unlock();
  game.attract = false;
  refreshMatchKits();
  document.body.classList.toggle('classic-mode', game.mode === 'classic');
  game.world = buildWorld();
  applyDifficulty();
  game.items = createItemSystem();
  game.score = { home: 0, away: 0 };
  game.hyper = { home: 0, away: 0 };
  game.half = 1; game.clock = 0; game.goldenGoal = false; game.hitStop = 0;
  game.stats = newStats();
  game.scorers = []; game.replayBuf = []; game.pendingPass = null; game.lastPass = null;
  renderer.bricks = []; renderer.arcs = []; renderer.popups = [];
  hud.applyMatchTeams(game.matchKits);
  hud.setScore(game.score);
  hud.setHyper(0, game.matchKits.home);
  hud.setItems(game.items.inv.home);
  hud.screen(null);
  $('#hud').classList.remove('hidden');
  document.body.classList.add('in-match');
  placeKickoff('home');
  setControlled(game.world.players.find(p => p.team === 'home' && p.role === 'ST'));
  setState('KICKOFF');
}

function startAttract() {
  game.attract = true;
  refreshMatchKits();
  document.body.classList.toggle('classic-mode', game.mode === 'classic');
  game.world = buildWorld();
  applyDifficulty();
  game.items = createItemSystem();
  game.hyper = { home: 0, away: 0 };
  game.stats = newStats();
  placeKickoff('home');
  setControlled(null);
  setState('MENU');
  $('#hud').classList.add('hidden');
  document.body.classList.remove('in-match');
  hud.screen('#menu');
}

function setState(s) { game.state = s; game.stateT = 0; }

function setControlled(p) {
  if (game.autoplay) p = null;
  if (game.controlled) game.controlled.controlled = false;
  game.controlled = p;
  if (p) p.controlled = true;
  game.charge = null; game.aim = null;
}

function addHyper(slot, amt) {
  if (game.mode !== 'strikers') return;
  game.hyper[slot] = clamp(game.hyper[slot] + amt, 0, 1);
}

// ---------------------------------------------------------------- Hyper Strike
function startHyperWindup(p, isHuman) {
  const s = game.world.sides[p.team];
  const gx = s * HALF_L;
  const ax = gx - p.x, ay = -p.y * 0.65;
  const l = hyp(ax, ay) || 1;
  const team = game.matchKits[p.team];
  game.hyperWindup = {
    player: p, team: p.team, isHuman, hyper: team.hyper,
    t: 0, maxT: isHuman ? 1.35 : 0.95,
    cursor: 0, dir: 1, ax: ax / l, ay: ay / l,
    aiReleaseT: isHuman ? 99 : (0.58 + Math.random() * 0.25),
  };
  game.charge = null; game.aim = null;
  audio.hyperCharge();
}

function fireHyperStrike(hw) {
  const w = game.world, p = hw.player, s = w.sides[p.team];
  // Sweet spot quality: gold 0.72..0.86 => 1.0, green 0.55..0.92 => 0.78, else 0.55
  const c = hw.cursor;
  let quality = 0.55;
  if (c >= 0.72 && c <= 0.86) quality = 1.0;
  else if (c >= 0.55 && c <= 0.92) quality = 0.78;
  else if (!hw.isHuman) quality = game.difficulty === 'ucl' ? 0.85 : game.difficulty === 'bundesliga' ? 0.74 : 0.55;

  const gx = s * HALF_L;
  const gk = w.players.find(o => o.isGK && o.team !== p.team);
  const corner = gk ? (gk.y > 0 ? -1 : 1) : (Math.random() < 0.5 ? -1 : 1);
  const ty = corner * (GOAL_HW - 0.55);
  const dx = gx - p.x, dy = ty - p.y;
  const power = 30 + quality * 9;
  const lift = 1.4 + quality * 1.1;
  const spin = corner * -0.45;
  kick(w, p, dx, dy, power, lift, spin, 'hyper', {
    xg: shotXg(p.x, p.y, s, 0), quality, color: hw.hyper.color, color2: hw.hyper.color2,
  });
  game.hyper[p.team] = 0;
  game.hyperWindup = null;
  game.hitStop = 0.085;
  renderer.shake = 0.95;
  renderer.spawnBricks(p.x, p.y, 45, [hw.hyper.color, hw.hyper.color2, '#FFFFFF'], 0.85);
  renderer.spawnPopup(p.x, p.y, quality >= 0.95 ? '★ PERFECT HYPER! ★' : '⚡ HYPER SHOT!', hw.hyper.color2, 2.4);
  audio.hyperBoom();
}

function stepHyperWindup(inp, dt) {
  const hw = game.hyperWindup;
  if (!hw) return;
  const p = hw.player;
  // Interruptible if body-checked / frozen / stripped!
  if (game.world.ball.owner !== p || p.frozenT > 0 || p.state === 'knocked' || p.state === 'down') {
    game.hyper[p.team] = Math.max(0.4, game.hyper[p.team] * 0.4);
    game.hyperWindup = null;
    renderer.spawnPopup(p.x, p.y, 'INTERRUPTED!', '#FF4D4D');
    return;
  }
  hw.t += dt;
  hw.cursor += hw.dir * dt * 1.45;
  if (hw.cursor >= 1) { hw.cursor = 1; hw.dir = -1; }
  if (hw.cursor <= 0) { hw.cursor = 0; hw.dir = 1; }
  p.wantX = 0; p.wantY = 0; p.wantSprint = false;
  if (hw.isHuman) {
    if ((inp.shootReleased || !inp.shootHeld) && hw.t > 0.14) fireHyperStrike(hw);
    else if (hw.t >= hw.maxT) fireHyperStrike(hw);
  } else if (hw.t >= hw.aiReleaseT) {
    fireHyperStrike(hw);
  }
}

// ---------------------------------------------------------------- human control
function humanControl(inp, dt) {
  const w = game.world, p = game.controlled;
  if (!p) return;
  game.volleyBuf = Math.max(0, game.volleyBuf - dt);

  if (game.hyperWindup && game.hyperWindup.player === p) {
    stepHyperWindup(inp, dt);
    return;
  }

  const hasBall = w.ball.owner === p;
  p.wantX = inp.mx; p.wantY = inp.my; p.wantSprint = inp.sprintHeld;
  const s = w.sides.home;

  // Auto-intercept incoming pass when stick is neutral
  const lk = w.ball.lastKick;
  if (!inp.mx && !inp.my && !w.ball.owner && lk && lk.kind === 'pass' && lk.target === p && w.time - lk.time < 3) {
    const q = interceptPoint(w.ball, p);
    const dx = q.x - p.x, dy = q.y - p.y, d = hyp(dx, dy);
    if (d > 0.3) { p.wantX = dx / d * Math.min(1, d / 0.6); p.wantY = dy / d * Math.min(1, d / 0.6); }
  }

  // Use held LEGO Power-Up Item (Q / E / I / ITEM button)
  if (inp.item && w.strikers && game.items.inv.home.length) {
    useItem(game.items, w, p);
    hud.setItems(game.items.inv.home);
  }

  // Pass / Switch player
  if (inp.pass) {
    if (hasBall) doPass(p, inp);
    else if (!game.charge) switchPlayer();
  }

  // Deke (with ball: tap K or L) OR Big-Hit Body Check / Slide (off-ball: tap K)
  if ((inp.actionTap && hasBall) || (inp.deke && hasBall)) {
    if (w.strikers) startDeke(w, p, inp.mx, inp.my);
  } else if (inp.actionTap && !hasBall) {
    const opps = w.players.filter(o => o.team !== p.team && !o.isGK && o.state !== 'down' && o.state !== 'knocked');
    const carrier = w.ball.owner && w.ball.owner.team !== p.team ? w.ball.owner : null;
    if (w.strikers) {
      // Find nearest target to smash (prioritize carrier if close, else any nearby opponent!)
      let tgt = carrier && hyp(carrier.x - p.x, carrier.y - p.y) < 4.2 ? carrier : null;
      if (!tgt) {
        let bd = 3.8;
        for (const o of opps) { const d = hyp(o.x - p.x, o.y - p.y); if (d < bd) { bd = d; tgt = o; } }
      }
      if (tgt) p.dir = Math.atan2(tgt.y - p.y, tgt.x - p.x);
      else if (inp.mx || inp.my) p.dir = Math.atan2(inp.my, inp.mx);
      startCheck(w, p);
    } else {
      const tgt = carrier || (!w.ball.owner ? w.ball : null);
      if (tgt && hyp(tgt.x - p.x, tgt.y - p.y) < 3.2) {
        p.dir = Math.atan2(tgt.y - p.y, tgt.x - p.x);
        startSlide(w, p);
      }
    }
  }

  // Buffer one-touch volley if player taps Shoot right before a pass arrives!
  if (inp.shootPressed && !hasBall && w.strikers && lk && lk.kind === 'pass' && lk.team === 'home') {
    game.volleyBuf = 0.35;
  }

  // Shoot / Hyper Strike charge
  if (inp.shootPressed && hasBall && !game.charge) {
    if (w.strikers && game.hyper.home >= 1 && (p.x * s) > -6) {
      startHyperWindup(p, true);
      return;
    }
    const gx = s * HALF_L;
    const ty = clamp(p.y * 0.25 + inp.my * 2.1, -GOAL_HW + 0.4, GOAL_HW - 0.4);
    let ax = gx - p.x, ay = ty - p.y;
    const facingGoal = Math.cos(p.dir) * s > -0.2;
    if (!facingGoal && (inp.mx || inp.my)) { ax = inp.mx; ay = inp.my; }
    const l = hyp(ax, ay) || 1;
    game.charge = { t: 0, ax: ax / l, ay: ay / l, spin: 0 };
  }
  if (game.charge) {
    if (!hasBall) { game.charge = null; game.aim = null; return; }
    const c = game.charge;
    c.t += dt;
    const perp = inp.mx * -c.ay + inp.my * c.ax;
    c.spin += (clamp(perp, -1, 1) * 0.45 - c.spin) * (1 - Math.exp(-6 * dt));
    p.wantX *= 0.35; p.wantY *= 0.35;
    const sh = shotParams(p, c);
    const ghost = {
      x: p.x + sh.dx * 0.7, y: p.y + sh.dy * 0.7, z: 0.05,
      vx: sh.dx * sh.power, vy: sh.dy * sh.power, vz: sh.lift, spin: sh.spin, inGoal: false, charge: w.ball.charge || 0,
    };
    game.aim = { pts: predictBall(ghost, 1.15, 1 / 40), power: sh.charge };
    if (inp.shootReleased || !inp.shootHeld) releaseShot(p, c);
  }
}

function shotParams(p, c) {
  const charge = clamp(c.t / 0.9, 0.1, 1);
  const power = 12 + charge * (12 + p.data.shoot * 0.088);
  const lift = 0.65 + charge * 2.4 + (c.t > 1.35 ? (c.t - 1.35) * 2.5 : 0);
  const ang = Math.atan2(c.ay, c.ax) - c.spin * 0.32;
  return { charge, power, lift, spin: c.spin, dx: Math.cos(ang), dy: Math.sin(ang) };
}

function releaseShot(p, c) {
  const w = game.world, s = w.sides[p.team];
  const sh = shotParams(p, c);
  const err = (Math.random() * 2 - 1) * (1 - p.data.shoot / 100) * 0.085 * (p.sprinting ? 1.4 : 1);
  const a = Math.atan2(sh.dy, sh.dx) + err;
  const towardGoal = Math.cos(a) * s > 0.25;
  const press = pressure(p);
  kick(w, p, Math.cos(a), Math.sin(a), sh.power, sh.lift, sh.spin, towardGoal ? 'shot' : 'clear', { xg: shotXg(p.x, p.y, s, press) });
  game.charge = null; game.aim = null;
}

function fireVolley(p) {
  const w = game.world, s = w.sides[p.team];
  const gx = s * HALF_L;
  const gk = w.players.find(o => o.isGK && o.team !== p.team);
  const ty = (gk && gk.y > 0 ? -1 : 1) * (GOAL_HW - 0.6);
  w.ball.charge = clamp((w.ball.charge || 0) + 1.0, 0, 3);
  kick(w, p, gx - p.x, ty - p.y, 24 + p.data.shoot * 0.06, 1.5, (Math.random() - 0.5) * 0.4, 'shot', { xg: shotXg(p.x, p.y, s, 0), volley: true });
  renderer.spawnPopup(p.x, p.y, '🔥 VOLLEY!', '#FF9E2C');
  game.volleyBuf = 0;
}

function pressure(p) {
  let nd = 9;
  for (const o of game.world.players) if (o.team !== p.team) nd = Math.min(nd, hyp(o.x - p.x, o.y - p.y));
  return clamp(1 - (nd - 0.8) / 2.6, 0, 1);
}

function doPass(p, inp) {
  const w = game.world;
  let dx = inp.mx, dy = inp.my;
  if (!dx && !dy) { dx = Math.cos(p.dir); dy = Math.sin(p.dir); }
  const dl = hyp(dx, dy) || 1; dx /= dl; dy /= dl;
  let best = null, bs = -1e9;
  for (const t of w.players) {
    if (t.team !== p.team || t === p || t.frozenT > 0) continue;
    const vx = t.x - p.x, vy = t.y - p.y, d = hyp(vx, vy);
    const cos = (vx * dx + vy * dy) / (d || 1);
    const sc = cos * 2.2 - d / 22 - (t.isGK ? 0.8 : 0);
    if (sc > bs) { bs = sc; best = t; }
  }
  if (!best) return;
  const d = hyp(best.x - p.x, best.y - p.y);
  const v = clamp(7 + d * 0.95, 9, 22);
  const lead = (d / v) * 0.9;
  const tx = best.x + best.vx * lead, ty = best.y + best.vy * lead;
  const err = (Math.random() * 2 - 1) * (1 - p.data.pass / 100) * 0.1;
  const a = Math.atan2(ty - p.y, tx - p.x) + err;
  let lane = 9;
  for (const o of w.players) if (o.team !== p.team) {
    const l2 = (tx - p.x) ** 2 + (ty - p.y) ** 2 || 1;
    const tt = clamp(((o.x - p.x) * (tx - p.x) + (o.y - p.y) * (ty - p.y)) / l2, 0, 1);
    lane = Math.min(lane, hyp(o.x - (p.x + (tx - p.x) * tt), o.y - (p.y + (ty - p.y) * tt)));
  }
  const lob = lane < 0.9 && d > 6;
  kick(w, p, Math.cos(a), Math.sin(a), lob ? v * 0.78 : v, lob ? 4.4 + d * 0.12 : 0.3, 0, 'pass', { target: best, lob });
  if (!best.isGK) setControlled(best);
}

function switchPlayer() {
  const w = game.world, b = w.ball;
  const s = w.sides.home;
  let best = null, bs = 1e9;
  for (const p of w.players) {
    if (p.team !== 'home' || p.isGK || p === game.controlled || p.frozenT > 0) continue;
    const d = hyp(p.x - b.x, p.y - b.y) - ((b.x - p.x) * s > 0 ? 1.5 : 0);
    if (d < bs) { bs = d; best = p; }
  }
  if (best) setControlled(best);
}

// ---------------------------------------------------------------- events & stats
function handleEvents() {
  const w = game.world, st = game.stats, live = !game.attract;
  for (const e of w.events) {
    switch (e.type) {
      case 'kick': {
        const slot = e.p.team;
        if (e.kind === 'pass') {
          if (live) { st[slot].passAtt++; game.pstats.get(e.p).passAtt++; }
          addHyper(slot, 0.06);
          game.pendingPass = { team: slot, passer: e.p, time: w.time };
          audio.brickClick(0.95, e.charge || 0); audio.kickThud(0.28);
          if (w.strikers && (e.charge || 0) >= 2.3) renderer.spawnPopup(e.p.x, e.p.y, '⚡ MAX CHARGE!', '#FFE066');
        } else if (e.kind === 'shot' || e.kind === 'hyper') {
          const cross = predictGoalLineCrossing(w.ball, w.sides[slot], 2.5);
          const onT = !!cross && Math.abs(cross.y) < GOAL_HW && cross.z < GOAL_H;
          if (live) {
            st[slot].shots++; st[slot].xg += e.xg || 0; if (onT) st[slot].onTarget++;
            const ps = game.pstats.get(e.p); ps.shots++; if (onT) ps.onTarget++;
          }
          if (e.kind === 'shot') addHyper(slot, onT ? 0.14 : 0.08);
          game.pendingPass = null;
          if (e.kind === 'shot') { audio.kickThud(1); audio.brickClick(0.7, e.charge || 0); }
          audio.crowdSwell(onT ? 0.4 : 0.28);
          renderer.excite = Math.max(renderer.excite, onT ? 0.85 : 0.55);
        } else { audio.kickThud(0.7); game.pendingPass = null; }
        break;
      }
      case 'control': {
        const pp = game.pendingPass;
        if (pp && live) {
          if (e.p.team === pp.team && e.p !== pp.passer) {
            st[pp.team].passComp++; game.pstats.get(pp.passer).passComp++;
            game.lastPass = { passer: pp.passer, receiver: e.p, time: w.time };
            addHyper(pp.team, 0.05);
          } else if (e.p.team !== pp.team) game.pstats.get(pp.passer).turnovers++;
        }
        if (e.steal && live && e.prev) game.pstats.get(e.prev).turnovers++;
        game.pendingPass = null;
        if (e.p.team === 'home' && !e.p.isGK && !game.attract) setControlled(e.p);
        audio.brickClick(0.45, w.ball.charge || 0);
        // Trigger buffered one-touch volley!
        if (e.p === game.controlled && game.volleyBuf > 0 && w.strikers && !e.p.isGK) {
          fireVolley(e.p);
        }
        break;
      }
      case 'save':
        if (live) { st[e.team].saves++; game.pstats.get(e.p).saves++; }
        addHyper(e.team, 0.12);
        audio.saveOoh(); audio.brickClick(1);
        if (live) hud.toast(`${e.p.data.name.toUpperCase()} SAVE!`);
        break;
      case 'gkBlast':
        game.hitStop = 0.075;
        renderer.shake = 1.0;
        renderer.spawnBricks(e.x, e.y, 40, ['#FFFFFF', '#FFE066', game.matchKits[e.p.team].uiColor], 0.8);
        renderer.spawnPopup(e.x, e.y, '💥 KEEPER BLASTED!', '#FFE066');
        audio.bigHit();
        break;
      case 'bigHit': {
        if (live) st[e.p.team].bigHits++;
        addHyper(e.p.team, 0.14);
        game.hitStop = 0.055;
        renderer.shake = Math.max(renderer.shake, 0.55);
        const vCol = game.matchKits[e.victim.team].uiColor;
        renderer.spawnBricks(e.x, e.y, 22, [vCol, '#F6CE2F', '#FFFFFF'], 0.6);
        renderer.spawnPopup(e.x, e.y, e.megaHit ? '⭐ SMASH!' : '💥 BOOM!', '#FFE066');
        audio.bigHit();
        // Classic Mario Strikers rule: hitting an OFF-BALL opponent grants the victim's team an Item!
        if (w.strikers && !e.hadBall && !e.megaHit) {
          const opp = e.victim.team === 'home' ? 'away' : 'home';
          grantItem(game.items, w, e.victim.team, null, game.score[e.victim.team] < game.score[opp]);
        }
        break;
      }
      case 'wallShock':
        game.hitStop = 0.065;
        renderer.spawnElectricArc(e.x, e.y, e.nx, e.ny);
        renderer.spawnBricks(e.x, e.y, 18, ['#5CE1FF', '#FFE066', '#FFFFFF'], 0.65);
        renderer.spawnPopup(e.x, e.y, '⚡ ZAPPED!', '#5CE1FF');
        audio.electricZap();
        break;
      case 'deke':
        audio.dekeWhoosh(false);
        break;
      case 'perfectDodge':
        addHyper(e.p.team, 0.18);
        renderer.spawnPopup(e.p.x, e.p.y, '✨ ANKLE BREAKER!', '#5CE1FF');
        audio.dekeWhoosh(true);
        break;
      case 'itemGrant':
        if (e.slot === 'home' && live) {
          hud.setItems(game.items.inv.home);
          hud.toast(`${ITEM_DEFS[e.item].icon} ${ITEM_DEFS[e.item].name.toUpperCase()}!`);
        }
        audio.itemPickup(false);
        break;
      case 'hyperOrb':
        if (e.team === 'home' && live) hud.toast('⚡ HYPER ORB! HOLD J/SHIFT!');
        renderer.spawnPopup(e.p.x, e.p.y, '⚡ HYPER READY!', '#FFE066');
        audio.itemPickup(true);
        break;
      case 'itemUse':
        if (e.p.team === 'home' && live) hud.setItems(game.items.inv.home);
        renderer.spawnPopup(e.p.x, e.p.y, `${ITEM_DEFS[e.item].icon} ${ITEM_DEFS[e.item].name.toUpperCase()}!`, ITEM_DEFS[e.item].color);
        audio.itemUse(e.item);
        break;
      case 'shellHit':
        game.hitStop = 0.05;
        renderer.shake = Math.max(renderer.shake, 0.55);
        renderer.spawnBricks(e.x, e.y, 26, ['#FF2A4B', '#FFFFFF', '#FFE066'], 0.65);
        renderer.spawnPopup(e.x, e.y, '🧱 BRICKED!', '#FF4D6D');
        audio.bigHit();
        break;
      case 'shellBounce': audio.brickClick(0.8, 1); break;
      case 'legoStep':
        renderer.spawnPopup(e.x, e.y, '🔺 STEPPED ON A LEGO!', '#FB923C');
        renderer.spawnBricks(e.x, e.y, 12, ['#FB923C', '#FACC15', '#FF2A4B'], 0.45);
        audio.legoStep();
        break;
      case 'frozen':
        renderer.spawnPopup(e.p.x, e.p.y, '❄️ FROZEN!', '#BAE6FD');
        break;
      case 'tackle':
        if (live) { st[e.p.team].tackles++; game.pstats.get(e.p).tackles++; }
        if (!e.check) audio.tackleThud();
        break;
      case 'slide': case 'check': audio.kickThud(0.35); break;
      case 'dive': audio.crowdSwell(0.32); break;
      case 'post': game.hitStop = 0.04; audio.postTonk(); if (live) hud.toast(e.bar ? 'OFF THE BAR!' : 'OFF THE POST!'); break;
      case 'net':
        renderer.netImpact(e.side, e.y, e.z, e.v * 2.2);
        if (game.netCooldown <= 0) { audio.netSwish(e.v / 10); game.netCooldown = 0.3; }
        break;
      case 'board':
        if (game.boardCooldown <= 0 && e.v > 3) { audio.kickThud(Math.min(0.5, e.v / 30)); game.boardCooldown = 0.15; }
        break;
      case 'goalline': onGoal(e.side); break;
    }
  }
  w.events.length = 0;
}

function onGoal(side) {
  const w = game.world;
  const slot = w.sides.home === side ? 'home' : 'away';
  const teamObj = game.matchKits[slot];
  const isHyper = !!w.ball.hyper || (w.ball.lastKick && w.ball.lastKick.kind === 'hyper');
  renderer.netImpact(side, w.ball.y, w.ball.z, isHyper ? 42 : 30);
  if (game.attract) {
    renderer.spawnBricks(side * HALF_L, w.ball.y, 70, [teamObj.uiColor, '#FFFFFF', teamObj.color2]);
    game.stateT = 0; game.goalInfo = { slot, attract: true };
    return;
  }
  // Always 1 goal per user preference (even on Hyper Strikes!)
  game.score[slot] += 1;
  game.stats[slot].goals += 1;
  // Conceding team gets a little Hyper meter comeback charge
  addHyper(slot === 'home' ? 'away' : 'home', 0.25);

  const lk = w.ball.lastKick, lt = w.ball.lastTouch;
  let scorer = lk && lk.team === slot ? lk.player : lt;
  const og = !scorer || scorer.team !== slot;
  if (!scorer) scorer = w.players.find(p => p.team === slot && p.role === 'ST');
  if (!og) game.pstats.get(scorer).goals++;
  if (!og && (!lk || (lk.kind !== 'shot' && lk.kind !== 'hyper') || lk.team !== slot)) {
    const st = game.stats[slot], ps = game.pstats.get(scorer);
    st.shots++; st.onTarget++; st.xg += shotXg(scorer.x, scorer.y, side, 0);
    ps.shots++; ps.onTarget++;
  }
  const lp = game.lastPass;
  let assist = null;
  if (!og && lp && lp.passer.team === slot && lp.receiver === scorer && w.time - lp.time < 8 && lp.passer !== scorer) {
    assist = lp.passer; game.pstats.get(assist).assists++;
  }
  const minute = game.half === 3
    ? `90+${Math.max(1, Math.ceil(game.clock / 6))}`
    : String(Math.min(game.half === 1 ? 45 : 90, Math.floor(((game.half - 1) * HALF_SECONDS + game.clock) / (HALF_SECONDS * 2) * 90) + 1));
  game.scorers.push({ slot, name: scorer.data.name, minute, og, hyper: isHyper });
  hud.setScore(game.score);

  const colors = isHyper
    ? [teamObj.hyper.color, teamObj.hyper.color2, teamObj.uiColor, '#FFFFFF']
    : [teamObj.uiColor, teamObj.uiColor, '#FFFFFF', teamObj.color2];
  renderer.spawnBricks(side * (HALF_L - 0.3), w.ball.y, isHyper ? 240 : 180, colors, isHyper ? 1.2 : 1);
  renderer.goalFlash(slot, teamObj);
  audio.goalCelebration(teamObj, slot === 'home', isHyper);

  const mainBanner = game.half === 3 ? 'GOLDEN GOAL!' : (isHyper ? '⚡ HYPER GOAL! ⚡' : teamObj.stadium.goalText);
  const sub = `${scorer.data.name.toUpperCase()}${og ? ' (OG)' : ''} ${minute}'${isHyper ? ` · ${teamObj.hyper.name}` : ''}${assist ? ` · assist ${assist.data.name}` : ''}`;
  hud.banner(mainBanner, sub, game.half === 3 ? 'gold' : slot, 3200);
  for (const p of w.players) if (p.team === slot) p.celebrate = 3.2;
  game.goalInfo = { slot, scorer, side, golden: game.half === 3 };
  game.charge = null; game.aim = null; game.hyperWindup = null;
  setState('GOAL');
}

// ---------------------------------------------------------------- replay buffer
function snapshot() {
  const w = game.world, b = w.ball;
  const frame = {
    b: { x: b.x, y: b.y, z: b.z, rot: b.rot, rotAxis: b.rotAxis, charge: b.charge, hyper: b.hyper, trail: b.trail.slice(-10) },
    p: w.players.map(p => ({
      x: p.x, y: p.y, dir: p.dir, anim: p.anim, speedNow: p.speedNow, sprinting: p.sprinting, state: p.state,
      stateT: p.stateT, diveX: p.diveX, diveY: p.diveY, diveH: p.diveH, celebrate: p.celebrate, stun: p.stun,
      megaT: p.megaT, turboT: p.turboT, frozenT: p.frozenT, shockT: p.shockT, dekeSpin: p.dekeSpin,
    })),
  };
  game.replayBuf.push(frame);
  if (game.replayBuf.length > 360) game.replayBuf.shift();
}

function startReplay() {
  const buf = game.replayBuf;
  const end = buf.length;
  const start = Math.max(0, end - 60 * 3.5);
  game.replay = { frames: buf.slice(start, end), idx: 0 };
  renderer.bricks = [];
  setState('REPLAY');
}

function replayView() {
  const r = game.replay, w = game.world;
  const i = Math.min(r.frames.length - 1, Math.floor(r.idx));
  const f = r.frames[i];
  const players = w.players.map((p, k) => ({ ...f.p[k], data: p.data, team: p.team, isGK: p.isGK, idx: p.idx, role: p.role }));
  return { players, ball: f.b };
}

// ---------------------------------------------------------------- update
function update(dt) {
  const inp = input.consume();
  if (inp.mute) toggleMute();
  game.netCooldown -= dt; game.boardCooldown -= dt;

  // Hit-stop impact freeze: pause world physics briefly while shake & particles feel crunchy!
  if (game.hitStop > 0) {
    game.hitStop = Math.max(0, game.hitStop - dt);
    renderer.update(dt * 0.25);
    audio.update(dt);
    return;
  }

  game.stateT += dt;
  const w = game.world;
  const params = {
    gkErrorFor: (p) => (p.team === 'away' ? game.diff.gkError : 0.42),
    tackleSkillFor: (p) => (p.team === 'away' ? game.diff.tackleSkill : 1.0),
  };
  const aiCtx = {
    items: w.strikers ? game.items : null,
    useItem: (p) => { useItem(game.items, w, p); if (p.team === 'home' && !game.attract) hud.setItems(game.items.inv.home); },
    canHyper: (slot) => w.strikers && !game.hyperWindup && game.hyper[slot] >= 1,
    startAiHyper: (p) => startHyperWindup(p, false),
  };

  switch (game.state) {
    case 'MENU': {
      if (game.goalInfo?.attract) {
        if (game.stateT > 2) { game.goalInfo = null; placeKickoff(Math.random() < 0.5 ? 'home' : 'away'); }
        else { stepWorld(w, dt, params); w.events.length = 0; break; }
      }
      if (game.hyperWindup) stepHyperWindup(inp, dt);
      game.ais.home.update(dt, null, aiCtx); game.ais.away.update(dt, null, aiCtx);
      stepWorld(w, dt, params);
      if (w.strikers) stepItems(game.items, w, dt, game.hyper, game.score);
      handleEvents();
      break;
    }
    case 'KICKOFF': {
      for (const p of w.players) { p.wantX = 0; p.wantY = 0; }
      stepWorld(w, dt, params); w.events.length = 0;
      if (game.stateT > 0.72) {
        const st = w.players.find(p => p.team === game.kickoffSlot && p.role === 'ST');
        w.ball.owner = st; w.ball.lastTouch = st; st.holdBall = 0;
        w.kickoffAt = w.time;
        if (st.team === 'home') setControlled(st);
        audio.whistle('short');
        setState('PLAYING');
      }
      break;
    }
    case 'PLAYING': {
      if (inp.pause) { pause(); break; }
      humanControl(inp, dt);
      if (game.hyperWindup && !game.hyperWindup.isHuman) stepHyperWindup(inp, dt);
      game.ais.home.update(dt, game.controlled, aiCtx);
      game.ais.away.update(dt, null, aiCtx);
      stepWorld(w, dt, params);
      if (w.strikers) {
        addHyper('home', dt * 0.018);
        addHyper('away', dt * 0.018);
        stepItems(game.items, w, dt, game.hyper, game.score);
      }
      if (w.ball.owner) game.stats[w.ball.owner.team].poss += dt;
      handleEvents();
      if (game.state !== 'PLAYING') break;
      snapshot();
      game.clock += dt;
      if (game.half < 3 && game.clock >= HALF_SECONDS) {
        game.clock = HALF_SECONDS;
        if (game.half === 1) {
          audio.whistle('double'); hud.clearBanner(); setState('HALFTIME'); hud.showHalftime(game.score, game.stats);
        } else if (game.score.home === game.score.away) {
          // SUDDEN DEATH GOLDEN GOAL OVERTIME!
          startGoldenGoal();
        } else {
          audio.whistle('triple'); endMatch();
        }
      }
      break;
    }
    case 'GOAL': {
      for (const p of w.players) {
        if (p.celebrate > 0 && game.goalInfo?.scorer) {
          const sc = game.goalInfo.scorer;
          const tx = p === sc ? sc.x + (sc.x > 0 ? -0.5 : 0.5) : sc.x;
          const ty = p === sc ? Math.min(HALF_W - 2, sc.y + 0.5) : sc.y;
          const dx = tx - p.x, dy = ty - p.y, d = hyp(dx, dy);
          p.wantX = d > 1.5 ? dx / d : 0; p.wantY = d > 1.5 ? dy / d : 0;
        } else { p.wantX = 0; p.wantY = 0; }
        p.wantSprint = false;
      }
      stepWorld(w, dt, params); handleEvents();
      if (game.stateT < 0.6) snapshot();
      if (game.stateT > 2.6 || (inp.pass && game.stateT > 0.7)) startReplay();
      break;
    }
    case 'REPLAY': {
      game.replay.idx += dt * 60 * 0.38;
      if (inp.pass || inp.shootPressed || game.replay.idx >= game.replay.frames.length - 1) {
        if (game.goalInfo?.golden) {
          audio.whistle('triple');
          game.goldenGoal = true;
          endMatch();
          break;
        }
        const conceded = game.goalInfo.slot === 'home' ? 'away' : 'home';
        game.replayBuf = [];
        placeKickoff(conceded);
        setControlled(w.players.find(p => p.team === 'home' && p.role === 'ST'));
        setState('KICKOFF');
      }
      break;
    }
    case 'HALFTIME': {
      if (game.stateT > 6 || inp.pass) continueSecondHalf();
      break;
    }
    case 'PAUSED': if (inp.pause) resume(); break;
    case 'FULLTIME': break;
  }

  // Camera tracking + dynamic arcade zoom
  let tx = w.ball.x, ty = w.ball.y, zoom = 1;
  if (game.state === 'REPLAY') {
    const f = game.replay.frames[Math.min(game.replay.frames.length - 1, Math.floor(game.replay.idx))];
    tx = f.b.x; ty = f.b.y; zoom = 1.1;
  } else if (game.hyperWindup) {
    tx = game.hyperWindup.player.x; ty = game.hyperWindup.player.y; zoom = 1.22;
  } else if (game.state === 'GOAL') {
    tx = w.ball.x * 0.85; ty = w.ball.y * 0.85; zoom = 1.1;
  } else {
    tx += w.ball.vx * 0.25; ty += w.ball.vy * 0.15;
  }
  renderer.updateCamera(tx, ty, dt * (game.state === 'REPLAY' ? 0.6 : 1), false, zoom);
  renderer.update(game.state === 'REPLAY' ? dt * 0.38 : dt);
  audio.update(dt);
}

function continueSecondHalf() {
  const w = game.world;
  game.half = 2; game.clock = 0; game.replayBuf = [];
  w.sides = { home: -w.sides.home, away: -w.sides.away };
  for (const p of w.players) p.stamina = Math.min(1, p.stamina + 0.5);
  hud.screen(null);
  placeKickoff('away');
  setControlled(w.players.find(p => p.team === 'home' && p.role === 'ST'));
  setState('KICKOFF');
}

function startGoldenGoal() {
  const w = game.world;
  game.half = 3; game.clock = 0; game.replayBuf = [];
  for (const p of w.players) p.stamina = 1;
  audio.whistle('double');
  hud.banner('SUDDEN DEATH!', 'NEXT GOAL WINS · GOLDEN GOAL', 'gold', 2800);
  placeKickoff('home');
  setControlled(w.players.find(p => p.team === 'home' && p.role === 'ST'));
  setState('KICKOFF');
}

function computeMvp() {
  let best = null;
  for (const [p, s] of game.pstats) {
    const opp = p.team === 'home' ? 'away' : 'home';
    const r = clamp(6.0 + 1.2 * s.goals + 0.7 * s.assists + 0.15 * s.onTarget + 0.04 * s.passComp + 0.3 * s.tackles + 0.5 * s.saves - 0.12 * s.turnovers
      + (p.team === 'home' ? 0.05 : 0) + (game.score[p.team] > game.score[opp] ? 0.3 : 0), 3, 10);
    if (!best || r > best.rating) best = { player: p, rating: r, ps: s };
  }
  return best;
}

function endMatch() {
  setState('FULLTIME');
  hud.clearBanner();
  document.body.classList.remove('in-match');
  game.mvp = computeMvp();
  hud.showResults(game.score, game.stats, game.mvp, game.scorers, game.goldenGoal);
}

function pause() { if (game.state !== 'PLAYING') return; game.pausedFrom = 'PLAYING'; setState('PAUSED'); hud.screen('#pause'); }
function resume() { if (game.state !== 'PAUSED') return; hud.screen(null); game.state = game.pausedFrom || 'PLAYING'; input.clear(); }
function toggleMute() { audio.unlock(); hud.setMuted(audio.toggleMute()); }

// ---------------------------------------------------------------- render
function render() {
  let view;
  if (game.state === 'REPLAY') {
    const rv = replayView();
    view = { players: rv.players, ball: rv.ball, kits: game.matchKits, controlled: null, aim: null, replay: true, strikers: game.mode === 'strikers', items: null, hyperWindup: null };
  } else {
    view = {
      players: game.world.players, ball: game.world.ball, kits: game.matchKits,
      controlled: game.attract ? null : game.controlled, aim: game.aim, replay: false,
      strikers: game.mode === 'strikers', items: game.mode === 'strikers' ? game.items : null,
      hyperWindup: game.hyperWindup,
    };
  }
  renderer.draw(view);
  if (!game.attract) {
    hud.setClock(game.half, game.clock);
    hud.setStamina(game.controlled, game.world.players.filter(p => p.team === 'home'));
    if (game.mode === 'strikers') hud.setHyper(game.hyper.home, game.matchKits.home);
    hud.drawRadar(game.world, game.controlled, 1 / 60);
  }
}

// ---------------------------------------------------------------- loop
let acc = 0, last = performance.now();
const perf = { frames: 0, time: 0, avgMs: 16.7 };
function frame(now) {
  const elapsed = Math.min(0.1, (now - last) / 1000);
  last = now;
  perf.frames++; perf.time += elapsed; perf.avgMs = perf.avgMs * 0.95 + elapsed * 1000 * 0.05;
  acc += elapsed * game.timeScale;
  let steps = 0;
  while (acc >= DT && steps < 8) {
    try { update(DT); } catch (err) { console.error(err); }
    acc -= DT; steps++;
  }
  if (steps >= 8) acc = 0;
  try { render(); } catch (err) { console.error(err); }
  requestAnimationFrame(frame);
}

// ---------------------------------------------------------------- UI wiring
function cycleTeam(slot, dir) {
  const cur = slot === 'home' ? game.homeKey : game.awayKey;
  const idx = (TEAM_ORDER.indexOf(cur) + dir + TEAM_ORDER.length) % TEAM_ORDER.length;
  if (slot === 'home') game.homeKey = TEAM_ORDER[idx];
  else game.awayKey = TEAM_ORDER[idx];
  audio.unlock(); audio.brickClick(0.8);
  startAttract();
}

function wireUI() {
  document.querySelectorAll('.pick-arrow').forEach(btn => btn.addEventListener('click', () => {
    cycleTeam(btn.dataset.pick, Number(btn.dataset.dir));
  }));
  $('#btn-random-teams').addEventListener('click', () => {
    const h = TEAM_ORDER[(Math.random() * TEAM_ORDER.length) | 0];
    const pool = TEAM_ORDER.filter(k => k !== h);
    const a = pool[(Math.random() * pool.length) | 0];
    game.homeKey = h; game.awayKey = a;
    audio.unlock(); audio.brickClick(1, 2);
    startAttract();
  });
  document.querySelectorAll('[data-mode]').forEach(btn => btn.addEventListener('click', () => {
    game.mode = btn.dataset.mode;
    document.querySelectorAll('[data-mode]').forEach(b => b.classList.toggle('selected', b === btn));
    document.body.classList.toggle('classic-mode', game.mode === 'classic');
    audio.unlock(); audio.brickClick(0.8, 1);
    startAttract();
  }));
  document.querySelectorAll('[data-diff]').forEach(btn => btn.addEventListener('click', () => {
    game.difficulty = btn.dataset.diff;
    document.querySelectorAll('[data-diff]').forEach(b => b.classList.toggle('selected', b === btn));
    audio.unlock(); audio.brickClick(0.8);
  }));
  $('#btn-kickoff').addEventListener('click', () => startMatch());
  $('#btn-resume').addEventListener('click', () => resume());
  $('#btn-quit').addEventListener('click', () => startAttract());
  $('#btn-second-half').addEventListener('click', () => { if (game.state === 'HALFTIME') continueSecondHalf(); });
  $('#btn-rematch').addEventListener('click', () => startMatch());
  $('#btn-menu').addEventListener('click', () => startAttract());
  $('#btn-mute').addEventListener('click', (e) => { e.stopPropagation(); toggleMute(); });
  $('#btn-pause').addEventListener('click', (e) => { e.stopPropagation(); game.state === 'PAUSED' ? resume() : pause(); });
  const touchToggle = $('#touch-toggle');
  touchToggle.addEventListener('change', () => input.setTouchEnabled(touchToggle.checked));
  const coarse = window.matchMedia && window.matchMedia('(pointer: coarse)').matches;
  input.setTouchEnabled(coarse || ('ontouchstart' in window && navigator.maxTouchPoints > 0));
  touchToggle.checked = input.touchEnabled;
  window.addEventListener('touchstart', () => {
    if (!input.touchEnabled) { input.setTouchEnabled(true); touchToggle.checked = true; }
  }, { once: true, passive: true });
  input.bindTouch(document);
  input.onAnyInput = () => audio.unlock();
  canvas.addEventListener('pointerdown', () => { if (game.state === 'REPLAY') { input.edges.add('Space'); } audio.unlock(); });
  hud.setMuted(audio.muted);
  window.addEventListener('resize', () => renderer.resize());
  document.addEventListener('visibilitychange', () => { if (document.hidden) pause(); });
  window.addEventListener('keydown', (e) => {
    if (game.state === 'MENU' && e.code === 'Enter') startMatch();
    if (game.state === 'FULLTIME' && e.code === 'Enter') startMatch();
  });
}

wireUI();
startAttract();
renderer.updateCamera(0, 0, 0, true);
requestAnimationFrame(frame);

// ---------------------------------------------------------------- debug hooks (tests)
if (DEBUG) {
  const normSlot = (t) => (t === 'away' || t === game.awayKey ? 'away' : 'home');
  window.__game = {
    game, input, audio, renderer, hud, perf,
    startMatch,
    autoplay(on = true) { game.autoplay = on; if (on) setControlled(null); },
    selectTeams(homeKey, awayKey) {
      game.homeKey = homeKey; game.awayKey = awayKey;
      refreshMatchKits();
      if (game.state === 'MENU') startAttract();
    },
    setMode(m) {
      game.mode = m;
      document.querySelectorAll('[data-mode]').forEach(b => b.classList.toggle('selected', b.dataset.mode === m));
      document.body.classList.toggle('classic-mode', m === 'classic');
    },
    giveItem(slot = 'home', id = 'shell') {
      const sl = normSlot(slot);
      grantItem(game.items, game.world, sl, id, false);
      if (sl === 'home') hud.setItems(game.items.inv.home);
    },
    fillHyper(slot = 'home') { game.hyper[normSlot(slot)] = 1; },
    forceGoal(team = 'home', hyper = false) {
      const slot = normSlot(team);
      const w = game.world, s = w.sides[slot];
      const st = w.players.find(p => p.team === slot && p.role === 'ST');
      const teamObj = game.matchKits[slot];
      Object.assign(w.ball, {
        owner: null, x: s * (HALF_L - 0.6), y: 0.3, z: 0.6, vx: s * 18, vy: 0, vz: 0, spin: 0, inGoal: false,
        hyper: hyper ? { team: slot, quality: 1, color: teamObj.hyper.color, color2: teamObj.hyper.color2 } : null,
        lastTouch: st, lastKick: { kind: hyper ? 'hyper' : 'shot', player: st, team: slot, time: w.time, xg: 0.5 },
      });
      const gk = w.players.find(p => p.isGK && p.team !== slot);
      gk.y = -2.3; gk.state = 'down'; gk.stateT = 1;
    },
    setClock(sec) { game.clock = sec; },
    controlled() {
      const p = game.controlled;
      return p ? {
        id: p.rawId, slot: p.team, x: p.x, y: p.y, stamina: p.stamina, state: p.state,
        hasBall: game.world.ball.owner === p, megaT: p.megaT, turboT: p.turboT, frozenT: p.frozenT, shockT: p.shockT,
      } : null;
    },
    summary() {
      return {
        state: game.state, mode: game.mode, homeKey: game.homeKey, awayKey: game.awayKey, clash: game.matchKits.clash,
        half: game.half, clock: game.clock, goldenGoal: game.goldenGoal,
        score: { ...game.score }, hyper: { ...game.hyper },
        inv: { home: [...game.items.inv.home], away: [...game.items.inv.away] },
        shells: game.items.shells.length, traps: game.items.traps.length, frosts: game.items.frosts.length,
        stats: JSON.parse(JSON.stringify(game.stats)),
        ball: {
          x: game.world.ball.x, y: game.world.ball.y, vx: game.world.ball.vx, vy: game.world.ball.vy,
          owner: game.world.ball.owner?.rawId || null, charge: game.world.ball.charge || 0, hyper: !!game.world.ball.hyper,
        },
        bricks: renderer.bricks.length, arcs: renderer.arcs.length,
        charging: !!game.charge, hyperWindup: !!game.hyperWindup,
        audio: audio.ctx ? audio.ctx.state : 'none', muted: audio.muted,
        masterGain: audio.master ? audio.master.gain.value : null, touch: input.touchEnabled,
      };
    },
  };
  console.log('[debug] window.__game ready');
}
