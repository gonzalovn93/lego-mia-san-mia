// LEGO Strikers Power-Up Items, Mystery Crates, Hyper Orbs, Projectiles & Hazards.
import { HALF_L, HALF_W, looseBall } from './physics.js';

const hyp = Math.hypot;
const rand = (a, b) => a + Math.random() * (b - a);

export const ITEM_DEFS = {
  shell:  { id: 'shell',  name: 'Brick Shell',  icon: '🧱', color: '#FF2A4B', desc: 'Homing 2x2 red brick rocket' },
  turbo:  { id: 'turbo',  name: 'Turbo Stud',   icon: '⚡', color: '#FACC15', desc: '4.5s blazing speed + stamina' },
  trap:   { id: 'trap',   name: 'LEGO Trap',    icon: '🔺', color: '#FB923C', desc: 'Drop spiky bricks behind you' },
  mega:   { id: 'mega',   name: 'Mega Minifig', icon: '⭐', color: '#FFE066', desc: '5s giant unstoppable mode' },
  freeze: { id: 'freeze', name: 'Cryo Bomb',    icon: '❄️', color: '#38BDF8', desc: 'Freeze nearby foes in ice' },
};
export const ITEM_IDS = Object.keys(ITEM_DEFS);

export function createItemSystem() {
  return {
    inv: { home: [], away: [] },       // up to 2 queued item IDs per side
    pickups: [],                        // { kind: 'crate'|'orb', x, y, z, age, ttl }
    shells: [],                         // { team, x, y, vx, vy, bounces, ttl, rot }
    traps: [],                          // { team, x, y, color, ttl, armT }
    frosts: [],                         // { team, x, y, r, age, maxAge }
    crateTimer: 9,
    orbTimer: 18,
  };
}

export function resetArenaItems(sys) {
  sys.pickups.length = 0;
  sys.shells.length = 0;
  sys.traps.length = 0;
  sys.frosts.length = 0;
}

export function rollItem(trailing = false) {
  // Mario Strikers rubber-banding: trailing team gets Mega/Freeze/Shell slightly more often.
  const weights = trailing
    ? [['shell', 26], ['mega', 24], ['freeze', 22], ['turbo', 18], ['trap', 10]]
    : [['shell', 24], ['turbo', 24], ['trap', 22], ['freeze', 16], ['mega', 14]];
  let r = Math.random() * 100;
  for (const [id, w] of weights) { r -= w; if (r <= 0) return id; }
  return 'shell';
}

export function grantItem(sys, world, slot, id = null, trailing = false) {
  const q = sys.inv[slot];
  if (!q || q.length >= 2) return null;
  const item = id || rollItem(trailing);
  q.push(item);
  world.events.push({ type: 'itemGrant', slot, item });
  return item;
}

export function useItem(sys, world, p) {
  const q = sys.inv[p.team];
  if (!q || q.length === 0) return null;
  const id = q.shift();
  const s = world.sides[p.team];
  const opps = world.players.filter(o => o.team !== p.team && !o.isGK);

  if (id === 'shell') {
    const carrier = world.ball.owner && world.ball.owner.team !== p.team ? world.ball.owner : null;
    let tgt = carrier;
    if (!tgt) {
      let bd = 1e9;
      for (const o of opps) { const d = hyp(o.x - p.x, o.y - p.y); if (d < bd) { bd = d; tgt = o; } }
    }
    const dx = tgt ? tgt.x - p.x : Math.cos(p.dir);
    const dy = tgt ? tgt.y - p.y : Math.sin(p.dir);
    const d = hyp(dx, dy) || 1;
    sys.shells.push({
      team: p.team, x: p.x + (dx / d) * 0.9, y: p.y + (dy / d) * 0.9,
      vx: (dx / d) * 16.5, vy: (dy / d) * 16.5, bounces: 2, ttl: 4.5, rot: 0,
    });
  } else if (id === 'turbo') {
    p.turboT = 4.5;
    p.stamina = 1;
  } else if (id === 'trap') {
    const bx = Math.cos(p.dir), by = Math.sin(p.dir);
    const cols = ['#FF2A4B', '#FACC15', '#38BDF8'];
    for (let i = -1; i <= 1; i++) {
      const ox = -bx * 1.15 - by * i * 0.75;
      const oy = -by * 1.15 + bx * i * 0.75;
      sys.traps.push({
        team: p.team,
        x: Math.max(-HALF_L + 1, Math.min(HALF_L - 1, p.x + ox)),
        y: Math.max(-HALF_W + 1, Math.min(HALF_W - 1, p.y + oy)),
        color: cols[i + 1], ttl: 14, armT: 0.25,
      });
    }
  } else if (id === 'mega') {
    p.megaT = 5.0;
    p.stamina = 1;
    p.frozenT = 0; p.stun = 0;
  } else if (id === 'freeze') {
    const fx = Math.max(-HALF_L + 1.5, Math.min(HALF_L - 1.5, p.x + Math.cos(p.dir) * 2.2));
    const fy = Math.max(-HALF_W + 1.5, Math.min(HALF_W - 1.5, p.y + Math.sin(p.dir) * 2.2));
    const rad = 3.8;
    sys.frosts.push({ team: p.team, x: fx, y: fy, r: rad, age: 0, maxAge: 0.85 });
    for (const o of world.players) {
      if (o.team === p.team || o.megaT > 0) continue;
      if (hyp(o.x - fx, o.y - fy) < rad) {
        o.frozenT = o.isGK ? 1.5 : 2.5;
        o.vx = 0; o.vy = 0;
        if (world.ball.owner === o) looseBall(world, o, 3);
        world.events.push({ type: 'frozen', p: o });
      }
    }
  }
  world.events.push({ type: 'itemUse', p, item: id, side: s });
  return id;
}

export function stepItems(sys, world, dt, hyperMeter, score) {
  // Spawn crates & Hyper Orbs in open midfield area
  sys.crateTimer -= dt;
  sys.orbTimer -= dt;
  if (sys.crateTimer <= 0 && sys.pickups.filter(k => k.kind === 'crate').length < 2) {
    sys.crateTimer = rand(12, 16);
    sys.pickups.push({ kind: 'crate', x: rand(-11, 11), y: rand(-8.5, 8.5), z: 4.5, age: 0, ttl: 16 });
  }
  if (sys.orbTimer <= 0 && !sys.pickups.some(k => k.kind === 'orb')) {
    sys.orbTimer = rand(22, 28);
    sys.pickups.push({ kind: 'orb', x: rand(-9, 9), y: rand(-7.5, 7.5), z: 5.0, age: 0, ttl: 15 });
  }

  // Update pickups & check collection
  for (let i = sys.pickups.length - 1; i >= 0; i--) {
    const pk = sys.pickups[i];
    pk.age += dt; pk.ttl -= dt;
    if (pk.z > 0.35) pk.z = Math.max(0.35, pk.z - 6.5 * dt);
    if (pk.ttl <= 0) { sys.pickups.splice(i, 1); continue; }
    if (pk.z > 0.8) continue;
    for (const p of world.players) {
      if (p.isGK || p.state === 'down' || p.frozenT > 0) continue;
      if (hyp(p.x - pk.x, p.y - pk.y) < 1.15) {
        if (pk.kind === 'crate') {
          const opp = p.team === 'home' ? 'away' : 'home';
          const trailing = (score[p.team] || 0) < (score[opp] || 0);
          grantItem(sys, world, p.team, null, trailing);
        } else {
          hyperMeter[p.team] = 1;
          world.events.push({ type: 'hyperOrb', p, team: p.team });
        }
        sys.pickups.splice(i, 1);
        break;
      }
    }
  }

  // Update homing Brick Shells
  for (let i = sys.shells.length - 1; i >= 0; i--) {
    const sh = sys.shells[i];
    sh.ttl -= dt; sh.rot += dt * 16;
    if (sh.ttl <= 0) { sys.shells.splice(i, 1); continue; }
    // Gentle homing toward nearest non-GK opponent (prefer ball carrier)
    let tgt = world.ball.owner && world.ball.owner.team !== sh.team && !world.ball.owner.isGK ? world.ball.owner : null;
    if (!tgt) {
      let bd = 14;
      for (const o of world.players) {
        if (o.team === sh.team || o.isGK || o.state === 'down') continue;
        const d = hyp(o.x - sh.x, o.y - sh.y);
        if (d < bd) { bd = d; tgt = o; }
      }
    }
    if (tgt) {
      const dx = tgt.x - sh.x, dy = tgt.y - sh.y, d = hyp(dx, dy) || 1;
      const sp = hyp(sh.vx, sh.vy) || 16;
      const steer = 5.5 * dt;
      sh.vx += ((dx / d) * sp - sh.vx) * steer;
      sh.vy += ((dy / d) * sp - sh.vy) * steer;
      const ns = hyp(sh.vx, sh.vy) || 1;
      sh.vx = (sh.vx / ns) * 16.5; sh.vy = (sh.vy / ns) * 16.5;
    }
    sh.x += sh.vx * dt; sh.y += sh.vy * dt;
    let bounced = false;
    if (sh.x > HALF_L - 0.3 || sh.x < -HALF_L + 0.3) { sh.vx = -sh.vx; sh.x = Math.max(-HALF_L + 0.3, Math.min(HALF_L - 0.3, sh.x)); bounced = true; }
    if (sh.y > HALF_W - 0.3 || sh.y < -HALF_W + 0.3) { sh.vy = -sh.vy; sh.y = Math.max(-HALF_W + 0.3, Math.min(HALF_W - 0.3, sh.y)); bounced = true; }
    if (bounced) {
      sh.bounces--;
      world.events.push({ type: 'shellBounce', x: sh.x, y: sh.y });
      if (sh.bounces < 0) { sys.shells.splice(i, 1); continue; }
    }
    // Hit check
    let hit = false;
    for (const o of world.players) {
      if (o.team === sh.team || o.invulnT > 0) continue;
      if (hyp(o.x - sh.x, o.y - sh.y) < 0.85) {
        if (o.megaT <= 0) {
          o.state = 'knocked'; o.stateT = 0.7; o.stun = 0.85;
          o.vx = sh.vx * 0.75; o.vy = sh.vy * 0.75;
          if (world.ball.owner === o) looseBall(world, o, 6);
        }
        world.events.push({ type: 'shellHit', x: o.x, y: o.y, victim: o });
        hit = true; break;
      }
    }
    if (hit) sys.shells.splice(i, 1);
  }

  // Update Spiky LEGO Traps
  for (let i = sys.traps.length - 1; i >= 0; i--) {
    const tr = sys.traps[i];
    tr.ttl -= dt; tr.armT = Math.max(0, tr.armT - dt);
    if (tr.ttl <= 0) { sys.traps.splice(i, 1); continue; }
    if (tr.armT > 0) continue;
    for (const o of world.players) {
      if (o.team === tr.team || o.isGK || o.state === 'down' || o.megaT > 0 || o.invulnT > 0) continue;
      if (hyp(o.x - tr.x, o.y - tr.y) < 0.75) {
        o.state = 'down'; o.stateT = 0.95; o.stun = 1.25;
        o.vx *= 0.2; o.vy *= 0.2;
        if (world.ball.owner === o) looseBall(world, o, 5);
        world.events.push({ type: 'legoStep', x: o.x, y: o.y, victim: o });
        sys.traps.splice(i, 1);
        break;
      }
    }
  }

  // Update Cryo Frost rings
  for (let i = sys.frosts.length - 1; i >= 0; i--) {
    sys.frosts[i].age += dt;
    if (sys.frosts[i].age >= sys.frosts[i].maxAge) sys.frosts.splice(i, 1);
  }
}
