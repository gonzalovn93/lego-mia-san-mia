// LEGO Strikers 5v5 — team AI (arcade aggression, dekes, item use, Hyper Strikes) + goalkeeper AI.
import { HALF_L, HALF_W, GOAL_HW, kick, startSlide, startCheck, startDeke, startDive, predictGoalLineCrossing, predictBall, shotXg } from './physics.js';
import { FORMATION } from '../data/teams.js';

const hyp = Math.hypot;
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const rnd = (a = 1) => (Math.random() * 2 - 1) * a;

export function segDist(px, py, ax, ay, bx, by) {
  const dx = bx - ax, dy = by - ay, l2 = dx * dx + dy * dy || 1;
  const t = clamp(((px - ax) * dx + (py - ay) * dy) / l2, 0, 1);
  return hyp(px - (ax + dx * t), py - (ay + dy * t));
}

export function interceptPoint(ball, p) {
  const pts = predictBall(ball, 2.2, 1 / 30);
  for (const q of pts) {
    if (q.z > 1.2) continue;
    if (Math.hypot(q.x - p.x, q.y - p.y) / (p.maxSpeed * 0.95) <= q.t + 0.05) return q;
  }
  return pts[pts.length - 1] || { x: ball.x, y: ball.y };
}

const TEAMMATE_PROFILE = {
  aiReaction: 0.2, aiPassAcc: 0.9, aiShootAcc: 0.82, pressAggro: 0.78,
  gkError: 0.44, gkReactMul: 1.0, shootRange: 1.0, itemChance: 0.5, hyperChance: 0.4, dekeChance: 0.25,
};

export class TeamAI {
  constructor(world, slot, diff, isHuman) {
    this.world = world; this.team = slot; this.isHuman = isHuman;
    this.prof = isHuman ? TEAMMATE_PROFILE : diff;
    this.runT = 0;
    this.itemCd = 1.5;
  }

  get side() { return this.world.sides[this.team]; }
  mates() { return this.world.players.filter(p => p.team === this.team); }
  opps() { return this.world.players.filter(p => p.team !== this.team); }

  update(dt, controlled, ctx = {}) {
    const w = this.world, b = w.ball, s = this.side;
    const mates = this.mates(), opps = this.opps();
    const owner = b.owner;
    const phase = owner ? (owner.team === this.team ? 1 : 0) : (b.lastTouch && b.lastTouch.team === this.team ? 0.65 : 0.35);
    const bfx = (b.x * s) / HALF_L, bfy = b.y / HALF_W;
    this.runT -= dt;
    this.itemCd = Math.max(0, this.itemCd - dt);

    // Smart CPU item usage (never steals the human's item inventory unless attract/autoplay)
    if (w.strikers && (!this.isHuman || !controlled) && ctx.items && this.itemCd <= 0) {
      this.maybeUseItem(mates, opps, owner, ctx);
    }

    const outfield = mates.filter(p => !p.isGK);
    const pool = this.isHuman && controlled ? outfield.filter(p => p !== controlled) : outfield;
    const tball = (p) => hyp(b.x + b.vx * 0.3 - p.x, b.y + b.vy * 0.3 - p.y) / p.maxSpeed;
    pool.sort((a, c) => tball(a) - tball(c));
    let chaser = pool[0] || null;
    let second = pool[1] || null;
    if (this.isHuman && controlled && !controlled.isGK) {
      const dc = hyp(controlled.x - b.x, controlled.y - b.y);
      if (dc < 7 && owner && owner.team !== this.team) chaser = null;
      second = null;
    }

    // Pick a nearby crate or Hyper Orb for an off-ball teammate to grab
    let pickupClaim = null;
    if (w.strikers && ctx.items && ctx.items.pickups.length) {
      const pk = ctx.items.pickups.find(k => k.z <= 0.9 && (k.kind === 'orb' || ctx.items.inv[this.team].length < 2));
      if (pk) {
        let best = null, bd = 7.5;
        for (const p of pool) {
          if (p === chaser || p === owner || p.frozenT > 0) continue;
          const d = hyp(p.x - pk.x, p.y - pk.y);
          if (d < bd) { bd = d; best = p; }
        }
        if (best) pickupClaim = { p: best, pk };
      }
    }

    const marks = new Map();
    if (phase < 0.5) {
      const targets = opps.filter(o => !o.isGK && o !== owner);
      const free = outfield.filter(p => p !== chaser && p !== controlled);
      for (const t of targets.sort((a, c) => (a.x * s) - (c.x * s))) {
        let best = null, bd = 1e9;
        for (const p of free) { if (marks.has(p)) continue; const d = hyp(p.x - t.x, p.y - t.y); if (d < bd) { bd = d; best = p; } }
        if (best) marks.set(best, t);
      }
    }

    const oppLine = Math.max(...opps.filter(o => !o.isGK).map(o => o.x * s));

    for (const p of mates) {
      if (p === controlled) continue;
      if (p.frozenT > 0) continue;
      if (p.isGK) { this.goalkeeper(p, dt); continue; }
      if (owner === p) { this.carrier(p, dt, mates, opps, ctx); continue; }
      if (!owner && b.lastKick && b.lastKick.kind === 'pass' && b.lastKick.target === p && w.time - b.lastKick.time < 3) {
        const q = interceptPoint(b, p);
        this.steer(p, q.x, q.y, 0.6);
        p.wantSprint = hyp(q.x - p.x, q.y - p.y) > 3;
        continue;
      }
      if (pickupClaim && pickupClaim.p === p) {
        this.steer(p, pickupClaim.pk.x, pickupClaim.pk.y, 0.5);
        p.wantSprint = true;
        continue;
      }
      p.wantSprint = false;
      const f = FORMATION[p.role] || FORMATION.CM;
      let fx = f.def[0] + (f.att[0] - f.def[0]) * phase + bfx * 0.3;
      let fy = f.def[1] + (f.att[1] - f.def[1]) * phase;
      fy = fy * 0.8 + bfy * 0.25;
      let tx = clamp(fx, -0.95, 0.92) * HALF_L * s, ty = clamp(fy, -0.9, 0.9) * HALF_W;

      if (!owner && p === chaser) {
        tx = b.x + b.vx * 0.35; ty = b.y + b.vy * 0.35; p.wantSprint = true;
      } else if (owner && owner.team !== this.team) {
        if (p === chaser) {
          tx = owner.x - s * 0.55; ty = owner.y; p.wantSprint = hyp(p.x - owner.x, p.y - owner.y) > 2.2;
          this.maybeTackle(p, owner, dt);
        } else if (p === second && this.prof.pressAggro > 0.6) {
          const ang = Math.atan2(owner.y - p.y, owner.x - p.x);
          tx = owner.x - Math.cos(ang) * 2.1 - s * 0.8; ty = owner.y - Math.sin(ang) * 2.1;
        } else if (marks.has(p)) {
          const m = marks.get(p);
          const gx = -s * HALF_L;
          const k = 1.4 / (hyp(gx - m.x, -m.y) || 1);
          const mx = m.x + (gx - m.x) * k, my = m.y + (0 - m.y) * k;
          tx = mx * 0.75 + tx * 0.25; ty = my * 0.75 + ty * 0.25;
          p.wantSprint = hyp(p.x - mx, p.y - my) > 4;
        }
      } else if (owner && owner.team === this.team) {
        if (!p.runTarget || p.runUntil < w.time) {
          const forward = ['ST', 'CAM', 'W', 'LB'].includes(p.role);
          const depth = forward ? Math.min(oppLine + 1.8, HALF_L - 2.3) : (owner.x * s) - 2.8;
          p.runTarget = { x: depth * s, y: clamp(ty + rnd(3.5), -HALF_W + 1.5, HALF_W - 1.5) };
          p.runUntil = w.time + 1.1 + Math.random() * 1.4;
        }
        const press = this.pressureOn(owner, opps);
        if (press > 0.5 && hyp(p.x - owner.x, p.y - owner.y) < 9 && p.role !== 'ST') {
          tx = owner.x - s * 2.5 + rnd(0.5); ty = owner.y + (p.y > owner.y ? 4 : -4);
        } else {
          tx = tx * 0.35 + p.runTarget.x * 0.65; ty = ty * 0.35 + p.runTarget.y * 0.65;
        }
        p.wantSprint = (tx - p.x) * s > 3.5;
      }

      for (const q of mates) {
        if (q === p) continue;
        const dx = tx - q.x, dy = ty - q.y, d = hyp(dx, dy);
        if (d < 3.4 && d > 0.01) { tx += (dx / d) * (3.4 - d) * 0.6; ty += (dy / d) * (3.4 - d) * 0.6; }
      }
      tx = clamp(tx, -HALF_L + 0.6, HALF_L - 0.6); ty = clamp(ty, -HALF_W + 0.6, HALF_W - 0.6);
      this.steer(p, tx, ty);
    }
  }

  maybeUseItem(mates, opps, owner, ctx) {
    const q = ctx.items.inv[this.team];
    if (!q || !q.length) return;
    if (Math.random() > (this.prof.itemChance || 0.5) * 0.04) return;
    const id = q[0];
    const myCarrier = owner && owner.team === this.team && !owner.isGK ? owner : null;
    const oppCarrier = owner && owner.team !== this.team && !owner.isGK ? owner : null;
    let user = null;
    if (id === 'shell' && oppCarrier) {
      user = mates.filter(m => !m.isGK && m.frozenT <= 0).sort((a, c) => hyp(a.x - oppCarrier.x, a.y - oppCarrier.y) - hyp(c.x - oppCarrier.x, c.y - oppCarrier.y))[0];
    } else if ((id === 'turbo' || id === 'mega') && myCarrier) {
      user = myCarrier;
    } else if (id === 'trap' && myCarrier && this.pressureOn(myCarrier, opps) > 0.45) {
      user = myCarrier;
    } else if (id === 'freeze') {
      user = myCarrier || mates.find(m => !m.isGK && opps.some(o => !o.isGK && hyp(o.x - m.x, o.y - m.y) < 3.5));
    }
    if (user && ctx.useItem) {
      ctx.useItem(user);
      this.itemCd = 2.2;
    }
  }

  steer(p, tx, ty, arrive = 1.3) {
    const dx = tx - p.x, dy = ty - p.y, d = hyp(dx, dy);
    if (d < 0.25) { p.wantX = 0; p.wantY = 0; return; }
    const m = Math.min(1, d / arrive);
    p.wantX = (dx / d) * m; p.wantY = (dy / d) * m;
  }

  pressureOn(p, opps) {
    let nd = 1e9;
    for (const o of opps) if (o.frozenT <= 0 && o.state !== 'down' && o.state !== 'knocked') nd = Math.min(nd, hyp(o.x - p.x, o.y - p.y));
    return clamp(1 - (nd - 0.8) / 2.6, 0, 1);
  }

  maybeTackle(p, owner, dt) {
    const w = this.world;
    if (w.time - (w.kickoffAt || 0) < 2.0) return;
    if (owner.megaT > 0) return;
    const d = hyp(p.x - owner.x, p.y - owner.y);
    if (d < 2.2 && d > 0.85 && p.state === 'normal' && Math.random() < dt * 0.55 * this.prof.pressAggro && !this.isHuman) {
      p.dir = Math.atan2(owner.y - p.y, owner.x - p.x);
      if (w.strikers && Math.random() < 0.72) startCheck(w, p);
      else startSlide(w, p);
    }
  }

  carrier(p, dt, mates, opps, ctx) {
    const w = this.world, s = this.side, prof = this.prof;
    p.aiT = (p.aiT ?? 0) - dt;
    p.holdBall = (p.holdBall ?? 0) + dt;
    const gx = s * HALF_L;
    const press = this.pressureOn(p, opps);

    // Strikers reactive spin-deke against incoming tackler!
    if (w.strikers && p.state === 'normal' && Math.random() < dt * 5 * (prof.dekeChance || 0.2)) {
      const threat = opps.find(o => (o.state === 'check' || o.state === 'slide') && hyp(o.x - p.x, o.y - p.y) < 2.5);
      if (threat) {
        const perpX = -(threat.y - p.y), perpY = threat.x - p.x;
        startDeke(w, p, s * 0.6 + perpX * 0.5, perpY * 0.8);
        return;
      }
    }

    if (p.aiT > 0 && p.dribbleDir) {
      p.wantX = p.dribbleDir[0]; p.wantY = p.dribbleDir[1]; return;
    }
    p.aiT = prof.aiReaction * (0.7 + Math.random() * 0.6);
    if (p.holdBall < 0.2) { p.dribbleDir = [s, 0]; p.wantX = s; p.wantY = 0; return; }

    const distGoal = hyp(gx - p.x, p.y);
    const xg = shotXg(p.x, p.y, s, press);

    // CPU Hyper Strike when Hyper Meter is full & in attacking half with breathing room
    if (w.strikers && ctx.canHyper && ctx.canHyper(this.team) && distGoal < 16 && distGoal > 5 && press < 0.55 && (gx - p.x) * s > 0) {
      if (Math.random() < (prof.hyperChance || 0.4)) {
        ctx.startAiHyper && ctx.startAiHyper(p);
        p.holdBall = 0;
        return;
      }
    }

    let best = { score: -1, type: 'dribble' };
    if (distGoal < 16 * (prof.shootRange || 1) && (gx - p.x) * s > 0) {
      const chargeBonus = (w.ball.charge || 0) * 0.14;
      const sc = xg * 2.4 + chargeBonus + (distGoal < 8 ? 0.28 : 0) + (p.data.shoot - 70) / 200;
      if (sc > best.score) best = { score: sc, type: 'shoot' };
    }
    for (const t of mates) {
      if (t === p || t.frozenT > 0) continue;
      if (t.isGK && press < 0.7) continue;
      const d = hyp(t.x - p.x, t.y - p.y);
      if (d < 3 || d > 22) continue;
      let lane = 9;
      for (const o of opps) if (o.frozenT <= 0) lane = Math.min(lane, segDist(o.x, o.y, p.x, p.y, t.x, t.y));
      let space = 9;
      for (const o of opps) if (o.frozenT <= 0) space = Math.min(space, hyp(o.x - t.x, o.y - t.y));
      const progress = ((t.x - p.x) * s) / HALF_L;
      const sc = 0.22 + progress * 0.7 + Math.min(space, 5) * 0.06 + Math.min(lane, 3) * 0.14 - (lane < 0.9 ? 0.6 : 0)
        + shotXg(t.x, t.y, s, 0) * 0.95 - (d > 15 ? 0.2 : 0) + press * 0.25;
      if (sc > best.score) best = { score: sc, type: 'pass', t, d, lane };
    }
    {
      let nd = 9, no = null;
      for (const o of opps) if (o.frozenT <= 0) { const d = hyp(o.x - p.x, o.y - p.y); if (d < nd) { nd = d; no = o; } }
      const sc = 0.45 + (p.data.dribble - 70) / 120 - press * 0.5 + (nd > 4 ? 0.25 : 0) + (p.megaT > 0 ? 0.5 : 0);
      if (sc > best.score) {
        let dx = s, dy = (-p.y / HALF_W) * 0.4;
        if (no && nd < 4 && p.megaT <= 0) { const ax = p.x - no.x, ay = p.y - no.y, al = hyp(ax, ay) || 1; dx += (ax / al) * 0.7; dy += (ay / al) * 1.1; }
        if (Math.abs(p.y) > HALF_W - 2) dy -= Math.sign(p.y) * 0.8;
        const l = hyp(dx, dy) || 1;
        best = { score: sc, type: 'dribble', dir: [dx / l, dy / l], sprint: nd > 2.8 || p.turboT > 0 };
      }
    }

    if (best.type === 'shoot') {
      const gk = opps.find(o => o.isGK);
      const side = gk ? (gk.y > p.y * 0.15 ? -1 : 1) : (Math.random() < 0.5 ? -1 : 1);
      const ty = side * (GOAL_HW - 0.45) + rnd((1 - prof.aiShootAcc) * 2.1);
      const dx = gx - p.x, dy = ty - p.y;
      const err = rnd((1 - prof.aiShootAcc) * 0.11 + (1 - p.data.shoot / 100) * 0.08);
      const a = Math.atan2(dy, dx) + err;
      const power = 20 + p.data.shoot * 0.085 + Math.random() * 3;
      const lift = 1 + Math.random() * 2.5;
      const spin = rnd(0.4);
      kick(w, p, Math.cos(a), Math.sin(a), power, lift, spin, 'shot', { xg });
      p.holdBall = 0;
    } else if (best.type === 'pass') {
      const t = best.t, d = best.d;
      const v = clamp(7 + d * 0.95, 9, 22);
      const lead = (d / v) * 0.85;
      const tx = t.x + t.vx * lead, ty = t.y + t.vy * lead;
      const acc = prof.aiPassAcc * (0.6 + p.data.pass / 250);
      const a = Math.atan2(ty - p.y, tx - p.x) + rnd((1 - acc) * 0.32);
      const lob = best.lane < 1.1 && d > 7;
      kick(w, p, Math.cos(a), Math.sin(a), lob ? v * 0.78 : v, lob ? 4.5 + d * 0.12 : 0.3, 0, 'pass', { target: t, lob });
      p.holdBall = 0;
    } else {
      p.dribbleDir = best.dir;
      p.wantX = best.dir[0]; p.wantY = best.dir[1]; p.wantSprint = best.sprint && p.stamina > 0.25;
    }
  }

  goalkeeper(p, dt) {
    const w = this.world, b = w.ball, s = this.side, prof = this.prof;
    const own = -s;
    const gx = own * HALF_L;
    p.wantSprint = false;
    if (p.state !== 'normal' || p.frozenT > 0) return;

    if (b.owner === p) {
      p.holdT = (p.holdT || 0) + dt;
      p.wantX = 0; p.wantY = 0;
      p.dir = s > 0 ? 0 : Math.PI;
      if (p.holdT > 0.85) {
        const mates = this.mates().filter(m => m !== p && m.frozenT <= 0);
        const opps = this.opps();
        let best = null, bs = -1e9;
        for (const t of mates) {
          let space = 9; for (const o of opps) space = Math.min(space, hyp(o.x - t.x, o.y - t.y));
          const sc = space + ((t.x - p.x) * s) * 0.15 + rnd(0.5);
          if (sc > bs) { bs = sc; best = t; }
        }
        if (best) {
          const d = hyp(best.x - p.x, best.y - p.y);
          const v = clamp(7.5 + d * 0.9, 9.5, 22);
          const lob = d > 10;
          kick(w, p, best.x + best.vx * 0.5 - p.x, best.y + best.vy * 0.5 - p.y, lob ? v * 0.8 : v, lob ? 5 + d * 0.1 : 0.4, 0, 'pass', { target: best, lob });
        }
        p.holdT = undefined;
      }
      return;
    }
    p.holdT = undefined;

    const lk = b.lastKick;
    const sp = hyp(b.vx, b.vy);
    const incoming = !b.owner && sp > 7 && (b.vx * own) > 0;
    if (incoming) {
      const cross = predictGoalLineCrossing(b, own, 1.4);
      if (cross && Math.abs(cross.y) < GOAL_HW + 0.7 && cross.z < 2.6) {
        if (p.reactUntil === undefined) {
          const reflex = (p.data.reflex || 70) / 100;
          p.reactUntil = w.time + (0.28 - reflex * 0.19) * (prof.gkReactMul || 1);
          p.diveErr = rnd(0.5 * (prof.gkError ?? 0.5));
        }
        if (w.time >= p.reactUntil) {
          const ty = clamp(cross.y + p.diveErr, -GOAL_HW - 0.2, GOAL_HW + 0.2);
          const lateral = Math.abs(ty - p.y);
          if ((lateral > 0.72 || cross.z > 1.55) && cross.t < 0.78) {
            startDive(w, p, gx - own * 0.35, ty, clamp(cross.z / 2, 0, 1));
            p.reactUntil = undefined;
            return;
          }
          this.steer(p, gx - own * 0.4, ty, 0.5);
          p.wantSprint = true;
          return;
        }
      }
    } else if (!lk || w.time - (lk.time || 0) > 0.2) {
      p.reactUntil = undefined;
    }

    const bd = hyp(b.x - gx, b.y);
    if (!b.owner && bd < 5.5 && sp < 9) {
      const mates = this.mates();
      const mine = hyp(b.x - p.x, b.y - p.y);
      const nearestMate = Math.min(...mates.filter(m => m !== p).map(m => hyp(b.x - m.x, b.y - m.y)));
      if (mine < nearestMate) { this.steer(p, b.x, b.y, 0.4); p.wantSprint = true; return; }
    }
    const ang = Math.atan2(b.y, b.x - gx);
    const out = clamp(bd * 0.1, 0.35, 2.0);
    const tx = gx + Math.cos(ang) * out, ty = clamp(Math.sin(ang) * out + b.y * 0.12, -GOAL_HW + 0.3, GOAL_HW - 0.3);
    this.steer(p, tx, ty, 0.8);
    if (hyp(p.vx, p.vy) < 0.5) p.dir = Math.atan2(b.y - p.y, b.x - p.x);
  }
}
