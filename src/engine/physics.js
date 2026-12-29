// LEGO Strikers 5v5 — physics (ball charge, body checks, electric walls, dekes, Hyper Strikes).
// World units are metres. Pitch centre (0,0). x = length (goals at ±HALF_L), y = width, z = up.

export const HALF_L = 20;        // half pitch length
export const HALF_W = 12;        // half pitch width
export const GOAL_HW = 2.55;     // half goal width (slightly generous for arcade fun)
export const GOAL_H = 2.05;      // crossbar height
export const GOAL_D = 1.35;      // goal depth behind line
export const BALL_R = 0.22;
export const PLAYER_R = 0.42;
export const POST_R = 0.09;
export const G = 9.8;
const CURVE_K = 0.58;

const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const hyp = Math.hypot;

export function createBall() {
  return {
    x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, spin: 0, rot: 0, rotAxis: 0,
    owner: null, lastTouch: null, lastKick: null, inGoal: false, prevOwner: null,
    charge: 0, hyper: null, trail: [],
  };
}

export function createPlayer(slot, data, idx) {
  const isGK = data.role === 'GK';
  return {
    id: `${slot}_${data.id}`, rawId: data.id, team: slot, idx, data, role: data.role, isGK,
    x: 0, y: 0, vx: 0, vy: 0, dir: 0,
    px: 0, py: 0,
    wantX: 0, wantY: 0, wantSprint: false,
    maxSpeed: (isGK ? 5.1 : 5.45) + (data.speed / 100) * 3.55,
    accel: 19 + data.speed / 7,
    stamina: 1, sprinting: false,
    state: 'normal', stateT: 0, diveX: 0, diveY: 0, diveH: 0,
    kickCooldown: 0, tackleCooldown: 0, stun: 0,
    invulnT: 0, frozenT: 0, megaT: 0, turboT: 0, shockT: 0, dekeSpin: 0,
    anim: 0, speedNow: 0, celebrate: 0, face: data.face,
    controlled: false, speedMul: 1,
  };
}

export function createWorld(strikers = true) {
  return {
    players: [], ball: createBall(), events: [], time: 0,
    sides: { home: 1, away: -1 }, goal: null, frozen: false, strikers,
  };
}

export function teamOf(world, slot) { return world.players.filter(p => p.team === slot); }

// ---------- Ball ----------
// Pure-ish integrator used for simulation AND prediction (evts = null when predicting).
export function stepBall(b, dt, evts = null) {
  const sp0 = hyp(b.vx, b.vy);
  const chargeBoost = 1 + (b.charge || 0) * 0.14;
  if (Math.abs(b.spin) > 0.001 && sp0 > 1) {
    const ax = -b.vy * b.spin * CURVE_K * chargeBoost, ay = b.vx * b.spin * CURVE_K * chargeBoost;
    b.vx += ax * dt; b.vy += ay * dt;
    b.spin *= Math.exp(-(b.z > 0.05 ? 0.85 : 3.8) * dt);
  }
  const airborne = b.z > 0.001 || b.vz > 0;
  if (airborne) {
    b.vz -= (b.hyper ? G * 0.62 : G) * dt;
    const drag = Math.exp(-(b.hyper ? 0.04 : 0.09) * dt);
    b.vx *= drag; b.vy *= drag;
  } else {
    const sp = hyp(b.vx, b.vy);
    if (sp > 0) {
      const ns = Math.max(0, sp * Math.exp(-0.72 * dt) - 0.95 * dt);
      b.vx *= ns / sp; b.vy *= ns / sp;
    }
    if (sp < 2) b.hyper = null;
  }
  b.x += b.vx * dt; b.y += b.vy * dt; b.z += b.vz * dt;
  if (b.z < 0) {
    b.z = 0;
    if (b.vz < -1.5) { b.vz = -b.vz * 0.56; if (evts) evts.push({ type: 'bounce', v: b.vz }); }
    else b.vz = 0;
  }
  collideBallArena(b, evts);
  const sp = hyp(b.vx, b.vy);
  b.rot += (sp * dt) / BALL_R;
  if (sp > 0.2) b.rotAxis = Math.atan2(b.vy, b.vx);
}

function collideBallArena(b, evts) {
  const R = BALL_R;
  const wallBounce = b.hyper ? 0.85 : 0.74;
  if (b.y > HALF_W - R) { b.y = HALF_W - R; if (b.vy > 0) { b.vy = -b.vy * wallBounce; b.spin *= -0.5; evts && evts.push({ type: 'board', v: Math.abs(b.vy) }); } }
  if (b.y < -HALF_W + R) { b.y = -HALF_W + R; if (b.vy < 0) { b.vy = -b.vy * wallBounce; b.spin *= -0.5; evts && evts.push({ type: 'board', v: Math.abs(b.vy) }); } }

  for (const s of [1, -1]) {
    const lineX = s * HALF_L;
    const inMouth = Math.abs(b.y) < GOAL_HW - R * 0.5 && b.z < GOAL_H - R * 0.3;
    const beyond = s * b.x > HALF_L - R;
    if (beyond && !inMouth && !b.inGoal) {
      b.x = lineX - s * R;
      if (s * b.vx > 0) { b.vx = -b.vx * wallBounce; b.spin *= -0.5; evts && evts.push({ type: 'board', v: Math.abs(b.vx) }); }
    }
    for (const py of [GOAL_HW, -GOAL_HW]) {
      if (b.z < GOAL_H + R) {
        const dx = b.x - lineX, dy = b.y - py, d = hyp(dx, dy);
        if (d < R + POST_R && d > 0.0001) {
          const nx = dx / d, ny = dy / d;
          b.x = lineX + nx * (R + POST_R); b.y = py + ny * (R + POST_R);
          const vn = b.vx * nx + b.vy * ny;
          if (vn < 0) { b.vx -= 1.72 * vn * nx; b.vy -= 1.72 * vn * ny; b.hyper = null; evts && evts.push({ type: 'post', v: -vn }); }
        }
      }
    }
    if (Math.abs(b.y) < GOAL_HW) {
      const dx = b.x - lineX, dz = b.z - GOAL_H, d = hyp(dx, dz);
      if (d < R + POST_R && d > 0.0001) {
        const nx = dx / d, nz = dz / d;
        b.x = lineX + nx * (R + POST_R); b.z = GOAL_H + nz * (R + POST_R);
        const vn = b.vx * nx + b.vz * nz;
        if (vn < 0) { b.vx -= 1.72 * vn * nx; b.vz -= 1.72 * vn * nz; b.hyper = null; evts && evts.push({ type: 'post', v: -vn, bar: true }); }
      }
    }
    if (s * b.x > HALF_L && Math.abs(b.y) < GOAL_HW + 0.3) {
      if (!b.inGoal && b.z < GOAL_H) {
        b.inGoal = s;
        evts && evts.push({ type: 'goalline', side: s });
      }
    }
    if (b.inGoal === s) {
      let hit = false;
      if (s * b.x > HALF_L + GOAL_D - R) { b.x = lineX + s * (GOAL_D - R); b.vx *= -0.15; b.vy *= 0.4; hit = true; }
      if (Math.abs(b.y) > GOAL_HW - R) { b.y = Math.sign(b.y) * (GOAL_HW - R); b.vy *= -0.2; hit = true; }
      if (b.z > GOAL_H - R) { b.z = GOAL_H - R; b.vz *= -0.2; hit = true; }
      if (s * b.x < HALF_L + R * 0.2) { b.x = lineX + s * R * 0.2; b.vx = Math.abs(b.vx) * s * 0.2; }
      if (hit && evts) evts.push({ type: 'net', x: b.x, y: b.y, z: b.z, side: s, v: hyp(b.vx, b.vy, b.vz) });
    }
  }
}

export function predictBall(ball, tMax = 2, step = 1 / 60) {
  const s = {
    x: ball.x, y: ball.y, z: ball.z, vx: ball.vx, vy: ball.vy, vz: ball.vz,
    spin: ball.spin, rot: 0, rotAxis: 0, inGoal: ball.inGoal, charge: ball.charge || 0, hyper: ball.hyper || null,
  };
  const pts = [];
  for (let t = 0; t < tMax; t += step) { stepBall(s, step, null); pts.push({ x: s.x, y: s.y, z: s.z, t: t + step }); }
  return pts;
}

export function predictGoalLineCrossing(ball, side, tMax = 1.6) {
  const s = {
    x: ball.x, y: ball.y, z: ball.z, vx: ball.vx, vy: ball.vy, vz: ball.vz,
    spin: ball.spin, rot: 0, rotAxis: 0, inGoal: false, charge: ball.charge || 0, hyper: ball.hyper || null,
  };
  const lineX = side * (HALF_L - 0.25);
  const dt = 1 / 120;
  for (let t = 0; t < tMax; t += dt) {
    const before = side * (s.x - lineX);
    stepBall(s, dt, null);
    if (before < 0 && side * (s.x - lineX) >= 0) return { y: s.y, z: s.z, t };
    if (hyp(s.vx, s.vy) < 2) return null;
  }
  return null;
}

// ---------- Actions ----------
export function kick(world, p, dx, dy, power, lift = 0, spin = 0, kind = 'pass', extra = {}) {
  const b = world.ball;
  const d = hyp(dx, dy) || 1;
  dx /= d; dy /= d;
  if (world.strikers) {
    if (kind === 'pass') {
      b.charge = clamp((b.charge || 0) + (extra.lob ? 1.25 : 0.85), 0, 3);
    } else if (kind === 'shot' || kind === 'hyper') {
      const mul = 1 + (b.charge || 0) * 0.11;
      power *= mul;
      spin *= 1 + (b.charge || 0) * 0.22;
    }
  } else {
    b.charge = 0;
  }
  b.hyper = kind === 'hyper' ? { team: p.team, quality: extra.quality ?? 0.85, color: extra.color || '#FF2A4B', color2: extra.color2 || '#FFF2A6' } : null;
  if (kind === 'hyper') b.charge = 3;
  b.owner = null;
  b.prevOwner = p;
  b.vx = dx * power + p.vx * 0.15;
  b.vy = dy * power + p.vy * 0.15;
  b.vz = lift;
  b.spin = spin;
  b.z = Math.max(b.z, 0.02);
  b.x = p.x + dx * (PLAYER_R + BALL_R + 0.05);
  b.y = p.y + dy * (PLAYER_R + BALL_R + 0.05);
  p.kickCooldown = 0.24;
  p.dir = Math.atan2(dy, dx);
  b.lastTouch = p;
  b.lastKick = { kind, player: p, team: p.team, time: world.time, x: p.x, y: p.y, power, charge: b.charge, ...extra };
  world.events.push({ type: 'kick', kind, p, power, charge: b.charge, ...extra });
}

export function startSlide(world, p) {
  if (p.state !== 'normal' || p.stun > 0 || p.frozenT > 0 || p.isGK) return false;
  p.state = 'slide'; p.stateT = 0.45;
  const sp = Math.max(9.0, hyp(p.vx, p.vy) + 2.8);
  p.vx = Math.cos(p.dir) * sp; p.vy = Math.sin(p.dir) * sp;
  p.stamina = Math.max(0, p.stamina - 0.07);
  world.events.push({ type: 'slide', p });
  return true;
}

// Mario Strikers Big-Hit Body Check (off-ball charge tackle against any opponent!)
export function startCheck(world, p) {
  if (p.state !== 'normal' || p.stun > 0 || p.frozenT > 0 || p.isGK) return false;
  p.state = 'check'; p.stateT = 0.36;
  const sp = Math.max(11.2, hyp(p.vx, p.vy) + 4.2) * (p.turboT > 0 ? 1.18 : 1);
  p.vx = Math.cos(p.dir) * sp; p.vy = Math.sin(p.dir) * sp;
  p.stamina = Math.max(0, p.stamina - 0.08);
  world.events.push({ type: 'check', p });
  return true;
}

// Mario Strikers Spin-Deke / Dodge Roll (on-ball evade with i-frames!)
export function startDeke(world, p, dx, dy) {
  if (p.state !== 'normal' || p.stun > 0 || p.frozenT > 0 || p.isGK) return false;
  p.state = 'deke'; p.stateT = 0.28; p.invulnT = 0.3; p.dekeSpin = Math.PI * 2;
  const l = hyp(dx, dy);
  if (l > 0.15) p.dir = Math.atan2(dy, dx);
  const sp = p.maxSpeed * 1.65;
  p.vx = Math.cos(p.dir) * sp; p.vy = Math.sin(p.dir) * sp;
  p.stamina = Math.max(0, p.stamina - 0.06);
  world.events.push({ type: 'deke', p });
  return true;
}

export function startDive(world, p, tx, ty, h) {
  if (p.state === 'dive' || p.frozenT > 0) return;
  p.state = 'dive'; p.stateT = 0.82;
  p.diveX = tx; p.diveY = ty; p.diveH = h;
  const dx = tx - p.x, dy = ty - p.y, d = hyp(dx, dy) || 1;
  const reach = Math.min(d, 1.25 + (p.data.reflex || 70) / 100 * 1.35);
  const sp = reach / 0.27;
  p.vx = (dx / d) * sp; p.vy = (dy / d) * sp;
  world.events.push({ type: 'dive', p });
}

// ---------- World step ----------
export function stepWorld(world, dt, params = {}) {
  world.time += dt;
  const b = world.ball;
  for (const p of world.players) stepPlayer(world, p, dt);
  separatePlayers(world);

  if (b.owner) {
    dribble(world, b.owner, dt);
  } else {
    stepBall(b, dt, world.events);
    if (!b.inGoal) checkPossession(world, params);
  }
  if (!b.inGoal) checkTackles(world, dt, params);

  // Record ball trail for visual comet FX
  const bsp = hyp(b.vx, b.vy);
  if (bsp > 4 || b.charge > 0.4 || b.hyper) {
    b.trail.push({ x: b.x, y: b.y, z: b.z, charge: b.charge || 0, hyper: b.hyper });
    if (b.trail.length > 18) b.trail.shift();
  } else if (b.trail.length) {
    b.trail.shift();
  }
}

function stepPlayer(world, p, dt) {
  p.px = p.x; p.py = p.y;
  p.kickCooldown = Math.max(0, p.kickCooldown - dt);
  p.tackleCooldown = Math.max(0, p.tackleCooldown - dt);
  p.stun = Math.max(0, p.stun - dt);
  p.invulnT = Math.max(0, p.invulnT - dt);
  p.megaT = Math.max(0, p.megaT - dt);
  p.turboT = Math.max(0, p.turboT - dt);
  p.shockT = Math.max(0, p.shockT - dt);
  if (p.dekeSpin > 0) p.dekeSpin = Math.max(0, p.dekeSpin - dt * Math.PI * 7.2);
  if (p.celebrate > 0) p.celebrate = Math.max(0, p.celebrate - dt);

  if (p.frozenT > 0) {
    p.frozenT = Math.max(0, p.frozenT - dt);
    p.vx *= Math.exp(-12 * dt); p.vy *= Math.exp(-12 * dt);
    p.sprinting = false; p.speedNow = 0;
    return;
  }

  if (p.state === 'slide' || p.state === 'check' || p.state === 'deke' || p.state === 'dive' || p.state === 'down' || p.state === 'knocked' || p.state === 'recover') {
    p.stateT -= dt;
    const fr = p.state === 'check' ? 2.4 : p.state === 'deke' ? 2.0 : p.state === 'knocked' ? 2.6 : p.state === 'slide' ? 3.2 : p.state === 'dive' ? 3.5 : 8;
    const k = Math.exp(-fr * dt);
    p.vx *= k; p.vy *= k;
    if (p.stateT <= 0) {
      if (p.state === 'slide' || p.state === 'check') { p.state = 'recover'; p.stateT = 0.24; }
      else if (p.state === 'dive' || p.state === 'knocked') { p.state = 'down'; p.stateT = 0.34; }
      else { p.state = 'normal'; }
    }
  } else {
    let wx = p.wantX, wy = p.wantY;
    const wl = hyp(wx, wy);
    if (wl > 1) { wx /= wl; wy /= wl; }
    const hasTurbo = p.turboT > 0;
    const canSprint = (p.wantSprint || hasTurbo) && (p.stamina > 0.05 || hasTurbo) && wl > 0.2;
    p.sprinting = canSprint;
    const stamF = hasTurbo ? 1 : (0.75 + 0.25 * Math.min(1, p.stamina * 1.6));
    const carrying = world.ball.owner === p;
    const boost = (hasTurbo ? 1.34 : 1) * (p.megaT > 0 ? 1.15 : 1);
    let top = p.maxSpeed * (canSprint ? 1.32 : 1) * stamF * p.speedMul * boost * (carrying ? 0.94 : 1);
    if (p.stun > 0) top *= 0.35;
    const tvx = wx * top, tvy = wy * top;
    const dvx = tvx - p.vx, dvy = tvy - p.vy, dl = hyp(dvx, dvy);
    const acc = p.accel * (wl < 0.1 ? 1.5 : 1.1) * dt;
    if (dl <= acc) { p.vx = tvx; p.vy = tvy; } else { p.vx += (dvx / dl) * acc; p.vy += (dvy / dl) * acc; }
    if (hasTurbo) p.stamina = 1;
    else if (canSprint) p.stamina = Math.max(0, p.stamina - dt * 0.15);
    else p.stamina = Math.min(1, p.stamina + dt * (wl < 0.2 ? 0.14 : 0.08));
  }

  const sp = hyp(p.vx, p.vy);
  p.speedNow = sp;
  if (sp > 0.4 && p.state !== 'dive' && p.state !== 'knocked') {
    const target = Math.atan2(p.vy, p.vx);
    let da = target - p.dir;
    while (da > Math.PI) da -= Math.PI * 2;
    while (da < -Math.PI) da += Math.PI * 2;
    const carrying = world.ball.owner === p;
    const rate = (carrying ? 9 + p.data.dribble / 12 : 15) * dt;
    p.dir += clamp(da, -rate, rate);
  }
  p.x += p.vx * dt; p.y += p.vy * dt;
  p.anim += sp * dt * 2.3;

  // Arena bounds & Mario Strikers ELECTRIFIED WALL SHOCK!
  const maxX = p.isGK ? HALF_L - 0.25 : HALF_L - 0.5;
  const maxY = HALF_W - 0.45;
  let hitWall = null;
  if (p.x > maxX) { p.x = maxX; hitWall = { nx: -1, ny: 0, v: Math.abs(p.vx) }; p.vx = Math.min(0, p.vx); }
  if (p.x < -maxX) { p.x = -maxX; hitWall = { nx: 1, ny: 0, v: Math.abs(p.vx) }; p.vx = Math.max(0, p.vx); }
  if (p.y > maxY) { p.y = maxY; hitWall = { nx: 0, ny: -1, v: Math.abs(p.vy) }; p.vy = Math.min(0, p.vy); }
  if (p.y < -maxY) { p.y = -maxY; hitWall = { nx: 0, ny: 1, v: Math.abs(p.vy) }; p.vy = Math.max(0, p.vy); }

  if (hitWall && world.strikers && p.state === 'knocked' && hitWall.v > 3.2 && p.shockT <= 0 && !p.isGK) {
    // SLAMMED INTO THE ELECTRIC FENCE!
    p.vx = hitWall.nx * 7.5;
    p.vy = hitWall.ny * 7.5;
    p.shockT = 1.15;
    p.stun = 1.25;
    p.state = 'down'; p.stateT = 0.9;
    world.events.push({ type: 'wallShock', p, x: p.x, y: p.y, nx: hitWall.nx, ny: hitWall.ny });
  }
}

function separatePlayers(world) {
  const ps = world.players;
  for (let i = 0; i < ps.length; i++) for (let j = i + 1; j < ps.length; j++) {
    const a = ps[i], c = ps[j];
    const rA = a.megaT > 0 ? PLAYER_R * 1.4 : PLAYER_R;
    const rC = c.megaT > 0 ? PLAYER_R * 1.4 : PLAYER_R;
    const dx = c.x - a.x, dy = c.y - a.y, d = hyp(dx, dy), min = rA + rC;
    if (d < min && d > 0.0001) {
      const push = (min - d) / 2, nx = dx / d, ny = dy / d;
      a.x -= nx * push; a.y -= ny * push; c.x += nx * push; c.y += ny * push;
      // Mega Minifig bowls over opponents on contact!
      if (world.strikers && a.team !== c.team) {
        if (a.megaT > 0 && c.megaT <= 0 && c.invulnT <= 0 && c.state !== 'knocked' && !c.isGK) {
          knockPlayer(world, a, c, nx, ny, 13.5, true);
        } else if (c.megaT > 0 && a.megaT <= 0 && a.invulnT <= 0 && a.state !== 'knocked' && !a.isGK) {
          knockPlayer(world, c, a, -nx, -ny, 13.5, true);
        }
      }
    }
  }
}

function knockPlayer(world, hitter, victim, nx, ny, impulse, megaHit = false) {
  const hadBall = world.ball.owner === victim;
  if (hadBall) looseBall(world, victim, 5.5);
  victim.state = 'knocked'; victim.stateT = 0.58; victim.stun = 0.72;
  victim.vx = nx * impulse; victim.vy = ny * impulse;
  world.events.push({ type: 'bigHit', p: hitter, victim, hadBall, megaHit, x: victim.x, y: victim.y });
}

function dribble(world, p, dt) {
  const b = world.ball;
  if (p.state === 'down' || p.state === 'knocked' || p.frozenT > 0 || (p.state === 'dive' && !p.isGK)) { looseBall(world, p, 2.5); return; }
  if (p.isGK && p.state !== 'normal') {
    b.x = p.x + Math.cos(p.dir) * 0.3; b.y = p.y + Math.sin(p.dir) * 0.3; b.z = 0.7;
    b.vx = p.vx; b.vy = p.vy; b.vz = 0; return;
  }
  if (b.charge > 0) b.charge = Math.max(0, b.charge - dt * 0.24);
  b.hyper = null;
  const loose = 0.1 + (100 - p.data.dribble) / 100 * 0.22 + (p.sprinting ? 0.14 : 0);
  const touch = (Math.sin(p.anim * 1.6) * 0.5 + 0.5) * loose * Math.min(1, p.speedNow / 4);
  const reach = (p.megaT > 0 ? PLAYER_R * 1.35 : PLAYER_R) + BALL_R + 0.06 + touch;
  const tx = p.x + Math.cos(p.dir) * reach, ty = p.y + Math.sin(p.dir) * reach;
  const k = 1 - Math.exp(-(20 + p.data.dribble / 6) * dt);
  const nx = b.x + (tx - b.x) * k, ny = b.y + (ty - b.y) * k;
  b.vx = (nx - b.x) / dt; b.vy = (ny - b.y) / dt;
  b.x = nx; b.y = ny; b.z = Math.max(0, b.z - dt * 4); b.vz = 0; b.spin = 0;
  const sp = hyp(b.vx, b.vy);
  b.rot += (sp * dt) / BALL_R;
  if (sp > 0.2) b.rotAxis = Math.atan2(b.vy, b.vx);
  b.lastTouch = p;
}

export function looseBall(world, p, speed = 4) {
  const b = world.ball;
  const a = p.dir + (Math.random() - 0.5) * 2.2;
  b.owner = null; b.prevOwner = p;
  b.vx = Math.cos(a) * speed; b.vy = Math.sin(a) * speed; b.vz = 1.3;
  b.charge = Math.max(0, (b.charge || 0) * 0.5);
  b.hyper = null;
}

function checkPossession(world, params) {
  const b = world.ball;
  if (b.z > 2.4) return;
  const bs = hyp(b.vx, b.vy, b.vz);
  let best = null, bestD = 1e9;
  for (const p of world.players) {
    if (p.kickCooldown > 0 || p.state === 'down' || p.state === 'knocked' || p.frozenT > 0 || p.stun > 0.25) continue;
    const dx = b.x - p.x, dy = b.y - p.y, d = hyp(dx, dy);
    const gkReach = p.isGK ? (p.state === 'dive' ? 1.05 : 0.78) : 0;
    const megaBonus = p.megaT > 0 ? 0.25 : 0;
    const reach = PLAYER_R + BALL_R + 0.14 + gkReach + megaBonus;
    const zMax = p.isGK ? (p.state === 'dive' ? 1.25 + p.diveH * 1.4 : 2.25) : 1.0;
    if ((p.state === 'slide' || p.state === 'check') && d < reach + 0.35 && b.z < 0.7) {
      const sp = Math.max(6.5, hyp(p.vx, p.vy) * 0.9);
      b.vx = Math.cos(p.dir) * sp; b.vy = Math.sin(p.dir) * sp; b.vz = 0.8; b.hyper = null;
      b.lastTouch = p; p.kickCooldown = 0.24;
      world.events.push({ type: 'tackle', p, slide: true });
      return;
    }
    if (d < reach && b.z < zMax && d < bestD) { best = p; bestD = d; }
  }
  if (!best) return;
  const p = best;
  const lk = b.lastKick;
  const isShot = lk && (lk.kind === 'shot' || lk.kind === 'hyper') && !lk.saved && lk.team !== p.team && world.time - lk.time < 2.8;
  if (p.isGK && isShot) {
    // Hyper Strike blasts the keeper into the net if timed well!
    if (b.hyper && b.hyper.quality >= 0.72) {
      const s = Math.sign(b.vx) || 1;
      p.state = 'knocked'; p.stateT = 0.85; p.stun = 0.9;
      p.vx = s * 11; p.vy = (Math.random() - 0.5) * 3;
      b.vx *= 0.82; b.vy *= 0.8;
      p.kickCooldown = 0.6;
      world.events.push({ type: 'gkBlast', p, x: p.x, y: p.y });
      return;
    }
    const reflex = (p.data.reflex || 70) / 100;
    const chargePenalty = (b.charge || 0) * 0.1;
    const catchable = bs < 14 + reflex * 8 - (b.charge || 0) * 2.5 && b.z < 1.7;
    const err = params.gkErrorFor ? params.gkErrorFor(p) : 0.5;
    if (Math.random() < (err * 0.22 + chargePenalty) * (bs / 25)) return;
    if (catchable && !b.hyper && Math.random() < 0.52 + reflex * 0.35) {
      takeControl(world, p, true);
    } else {
      const s = Math.sign(b.x) || 1;
      b.vx = -s * Math.abs(b.vx) * 0.35 - s * 2.4; b.vy = (Math.random() - 0.5) * 11 + b.vy * 0.2; b.vz = 2.6 + Math.random() * 2.5;
      b.spin = 0; b.hyper = null; b.charge = Math.max(0, (b.charge || 0) * 0.4);
      b.lastTouch = p; p.kickCooldown = 0.3;
    }
    b.lastKick = { ...lk, saved: true };
    world.events.push({ type: 'save', p, team: p.team });
    return;
  }
  const intended = lk && lk.kind === 'pass' && lk.target === p ? 8 : 0;
  const ctrlMax = 14 + p.data.dribble / 10 + (p.isGK ? 6 : 0) + intended;
  if (bs < ctrlMax || Math.random() < 0.28) takeControl(world, p, false);
  else {
    const dx = b.x - p.x, dy = b.y - p.y, d = hyp(dx, dy) || 1;
    const vn = b.vx * dx / d + b.vy * dy / d;
    if (vn < 0) { b.vx -= 1.5 * vn * dx / d; b.vy -= 1.5 * vn * dy / d; }
    b.vx *= 0.6; b.vy *= 0.6; b.vz = Math.abs(b.vz) * 0.5 + 1; b.lastTouch = p; p.kickCooldown = 0.15;
    world.events.push({ type: 'deflect', p });
  }
}

function takeControl(world, p, gkCatch) {
  const b = world.ball;
  const prev = b.lastTouch;
  if (prev && prev.team !== p.team) b.charge = 0;
  b.owner = p; b.vz = 0; b.spin = 0; b.hyper = null;
  b.lastTouch = p;
  world.events.push({ type: 'control', p, prev, lastKick: b.lastKick, gkCatch });
  if (gkCatch) { p.holdT = 0; b.charge = 0; }
}

function checkTackles(world, dt, params) {
  const b = world.ball, o = b.owner;

  // 1) Strikers Big-Hit Body Checks (can hit ANY opponent, on-ball or off-ball!)
  if (world.strikers) {
    for (const p of world.players) {
      if (p.state !== 'check' || p.tackleCooldown > 0) continue;
      for (const v of world.players) {
        if (v.team === p.team || v.isGK || v.state === 'knocked' || v.state === 'down') continue;
        const dx = v.x - p.x, dy = v.y - p.y, d = hyp(dx, dy);
        if (d < 1.12) {
          if (v.invulnT > 0) {
            // Perfect Deke Dodge!
            p.tackleCooldown = 0.55;
            if (b.owner === v) b.charge = clamp((b.charge || 0) + 1.0, 0, 3);
            v.turboT = Math.max(v.turboT, 1.0);
            world.events.push({ type: 'perfectDodge', p: v, attacker: p });
            continue;
          }
          if (v.megaT > 0) {
            // Bounced off Mega Minifig!
            p.tackleCooldown = 0.55;
            knockPlayer(world, v, p, -dx / (d || 1), -dy / (d || 1), 11, true);
            continue;
          }
          p.tackleCooldown = 0.45;
          const nx = dx / (d || 1), ny = dy / (d || 1);
          const imp = (11.5 + (p.data.tackle || 65) * 0.045) * (p.turboT > 0 ? 1.2 : 1);
          knockPlayer(world, p, v, nx, ny, imp, false);
          world.events.push({ type: 'tackle', p, victim: v, slide: true, check: true });
          break;
        }
      }
    }
  }

  // 2) Standard on-ball slides & standing tackles
  if (!o) return;
  for (const p of world.players) {
    if (p.team === o.team || p.stun > 0 || p.frozenT > 0 || p.state === 'down' || p.state === 'knocked') continue;
    const d = hyp(p.x - o.x, p.y - o.y), db = hyp(p.x - b.x, p.y - b.y);
    if (p.state === 'slide' && (db < 1.05 || d < 1.0)) {
      if (o.invulnT > 0) {
        p.tackleCooldown = 0.5;
        b.charge = clamp((b.charge || 0) + 1.0, 0, 3);
        o.turboT = Math.max(o.turboT, 1.0);
        world.events.push({ type: 'perfectDodge', p: o, attacker: p });
        continue;
      }
      if (o.megaT > 0) continue;
      const success = db < 1.05 || Math.random() < 0.35;
      if (success) {
        const sp = Math.max(5.5, hyp(p.vx, p.vy) * 0.82);
        b.owner = null; b.prevOwner = o; b.lastTouch = p; b.charge = 0;
        b.vx = Math.cos(p.dir) * sp; b.vy = Math.sin(p.dir) * sp; b.vz = 0.7;
        o.state = 'down'; o.stateT = 0.5; o.stun = 0.6;
        p.kickCooldown = 0.2;
        world.events.push({ type: 'tackle', p, victim: o, slide: true });
        return;
      }
    } else if (p.state === 'normal' && db < 0.85 && p.tackleCooldown <= 0 && o.megaT <= 0 && o.invulnT <= 0 && !(o.isGK && Math.abs(o.x) > HALF_L - 6)) {
      p.tackleCooldown = 0.72;
      if (world.time - (world.kickoffAt || 0) < 1.0) continue;
      const skill = params.tackleSkillFor ? params.tackleSkillFor(p) : 1;
      const chance = 0.30 * (p.data.tackle / Math.max(40, o.data.dribble)) * skill * (o.speedNow > 6 ? 0.8 : 1);
      if (Math.random() < chance) {
        b.owner = p; b.lastTouch = p; b.prevOwner = o; b.charge = 0;
        o.stun = 0.45; p.kickCooldown = 0;
        world.events.push({ type: 'tackle', p, victim: o, slide: false });
        world.events.push({ type: 'control', p, prev: o, lastKick: null, steal: true });
        return;
      }
    }
  }
}

export function shotXg(x, y, side, pressure = 0) {
  const gx = side * HALF_L;
  const dx = Math.abs(gx - x), dy = y;
  const dist = hyp(dx, dy);
  const a1 = Math.atan2(GOAL_HW - dy, dx), a2 = Math.atan2(-GOAL_HW - dy, dx);
  const angle = Math.abs(a1 - a2);
  const z = -1.5 + 3.2 * angle - 0.11 * dist - 0.65 * pressure;
  return clamp(1 / (1 + Math.exp(-z)), 0.01, 0.94);
}

export function dist(a, b) { return hyp(a.x - b.x, a.y - b.y); }
export { clamp };
