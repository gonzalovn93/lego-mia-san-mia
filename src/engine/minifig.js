// Procedural LEGO minifigure drawing (Canvas 2D, no images) with Strikers status FX.
export const SKIN = '#F6CE2F', SKIN_D = '#C99A0C', SKIN_L = '#FFE57A';
const SQ = 0.52;

function shade(hex, f) {
  if (!hex || hex[0] !== '#') return hex || '#888';
  const n = parseInt(hex.slice(1), 16);
  let r = (n >> 16) & 255, g = (n >> 8) & 255, b = n & 255;
  if (f < 0) { r *= 1 + f; g *= 1 + f; b *= 1 + f; }
  else { r += (255 - r) * f; g += (255 - g) * f; b += (255 - b) * f; }
  return `rgb(${r | 0},${g | 0},${b | 0})`;
}
export { shade };

function quad(ctx, pts, fill, stroke) {
  ctx.beginPath();
  ctx.moveTo(pts[0], pts[1]);
  for (let i = 2; i < pts.length; i += 2) ctx.lineTo(pts[i], pts[i + 1]);
  ctx.closePath();
  ctx.fillStyle = fill; ctx.fill();
  if (stroke) { ctx.strokeStyle = stroke; ctx.stroke(); }
}

export function drawMinifig(ctx, p, sx, sy, u, t, kit, opts = {}) {
  const dir = (p.dir || 0) + (p.dekeSpin || 0);
  const back = Math.sin(dir) < -0.3 && !opts.front;
  const side = Math.cos(dir);
  const celebrating = (p.celebrate || 0) > 0 || opts.cheer;
  const mega = (p.megaT || 0) > 0;
  const turbo = (p.turboT || 0) > 0;
  const frozen = (p.frozenT || 0) > 0;
  const shocked = (p.shockT || 0) > 0;
  const scale = mega ? (p.megaT < 0.8 ? 1 + 0.45 * (p.megaT / 0.8) : 1.45) : 1;

  ctx.save();
  ctx.translate(sx + (shocked ? (Math.random() - 0.5) * u * 0.14 : 0), sy);
  ctx.scale(scale, scale);
  ctx.lineJoin = 'round';

  // Mega / Turbo ground aura
  if (mega || turbo) {
    const pulse = 0.5 + 0.5 * Math.sin(t * 14);
    ctx.save();
    ctx.strokeStyle = mega ? '#FFE066' : '#FF8C00';
    ctx.lineWidth = Math.max(2, u * 0.08);
    ctx.globalAlpha = 0.55 + 0.35 * pulse;
    ctx.beginPath();
    ctx.ellipse(0, 0, (0.55 + pulse * 0.12) * u, (0.55 + pulse * 0.12) * u * SQ, 0, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }

  // Spin-deke motion rings
  if (p.state === 'deke') {
    ctx.save();
    ctx.strokeStyle = 'rgba(255,255,255,0.75)';
    ctx.lineWidth = Math.max(2, u * 0.05);
    ctx.beginPath();
    ctx.ellipse(0, -0.75 * u, 0.48 * u, 0.18 * u, 0, 0, Math.PI * 1.5);
    ctx.stroke();
    ctx.restore();
  }

  // ----- pose transforms -----
  let jump = 0;
  if (p.state === 'slide') {
    const sdx = Math.cos(dir) + Math.sin(dir) * 0.18;
    ctx.rotate((sdx >= 0 ? -1 : 1) * 1.15);
  } else if (p.state === 'check') {
    const sdx = Math.cos(dir) + Math.sin(dir) * 0.18;
    ctx.translate(0, -0.15 * u);
    ctx.rotate((sdx >= 0 ? 1 : -1) * 0.42);
  } else if (p.state === 'knocked') {
    const prog = Math.max(0, Math.min(1, (p.stateT || 0) / 0.6));
    ctx.translate(0, -Math.sin(prog * Math.PI) * 0.75 * u);
    ctx.rotate((side >= 0 ? 1 : -1) * (1.8 + (1 - prog) * 4.5));
  } else if (p.state === 'dive') {
    const prog = Math.min(1, (0.85 - p.stateT) / 0.3);
    const dvx = p.diveX - p.x, dvy = p.diveY - p.y;
    let sdx = dvx + dvy * 0.18, sdy = dvy * SQ - (p.diveH || 0) * 0.6;
    if (Math.hypot(sdx, sdy) < 0.01) sdx = 1;
    const th = Math.atan2(sdx, -sdy);
    const lift = Math.sin(Math.min(1, (0.85 - p.stateT) / 0.6) * Math.PI) * (0.25 + (p.diveH || 0) * 0.9);
    ctx.translate(0, -lift * u);
    ctx.rotate(th * prog);
  } else if (p.state === 'down') {
    ctx.rotate((side >= 0 ? 1 : -1) * 1.45);
  } else if (celebrating) {
    jump = Math.abs(Math.sin(t * 9 + (p.idx || 0))) * 0.35;
    ctx.translate(0, -jump * u);
  }

  const U = u;
  const moving = Math.min(1, (p.speedNow || 0) / 7);
  const amp = (p.sprinting || turbo ? 0.36 : 0.24) * moving;
  const swing = (p.state === 'normal' || !p.state) && !frozen ? Math.sin(p.anim || 0) * amp : 0;
  const legCol = kit.shorts, sockCol = kit.socks;

  // ----- legs -----
  const legs = [{ ox: -0.11, s: swing }, { ox: 0.11, s: -swing }];
  legs.sort((a, b) => a.s * Math.sin(dir) - b.s * Math.sin(dir));
  for (const L of legs) {
    const fdx = Math.cos(dir) * L.s * U, fdy = Math.sin(dir) * L.s * U * SQ;
    const lift = Math.max(0, L.s) * 0.12 * U;
    const hx = L.ox * U, hy = -0.58 * U;
    const fx = hx + fdx, fy = -lift + fdy;
    const w = 0.1 * U;
    const mx = hx + (fx - hx) * 0.55, my = hy + (fy - hy) * 0.55;
    quad(ctx, [hx - w, hy, hx + w, hy, mx + w, my, mx - w, my], legCol, 'rgba(0,0,0,0.25)');
    quad(ctx, [mx - w, my, mx + w, my, fx + w, fy, fx - w, fy], sockCol, 'rgba(0,0,0,0.25)');
    const bx = Math.cos(dir) * 0.08 * U;
    quad(ctx, [fx - w, fy - 0.07 * U, fx + w, fy - 0.07 * U, fx + w + bx, fy, fx - w + bx, fy], '#1b1b1b');
  }

  // ----- hips -----
  quad(ctx, [-0.22 * U, -0.68 * U, 0.22 * U, -0.68 * U, 0.22 * U, -0.57 * U, -0.22 * U, -0.57 * U], shade(legCol, -0.12), 'rgba(0,0,0,0.3)');

  // ----- arms -----
  const armSwing = -swing * 0.9;
  const drawArm = (sideSign, layerBack) => {
    const shx = sideSign * 0.2 * U, shy = -1.1 * U;
    let hx, hy;
    if (celebrating) { hx = shx + sideSign * 0.16 * U; hy = shy - 0.42 * U; }
    else if (p.state === 'dive') { hx = shx + sideSign * 0.05 * U; hy = shy - 0.45 * U; }
    else if (p.state === 'check') { hx = shx + sideSign * 0.22 * U; hy = shy + 0.12 * U; }
    else {
      const a = armSwing * sideSign;
      hx = shx + sideSign * 0.06 * U + Math.cos(dir) * a * 0.9 * U;
      hy = shy + 0.4 * U + Math.sin(dir) * a * 0.5 * U - Math.abs(a) * 0.1 * U;
    }
    ctx.lineCap = 'round';
    ctx.strokeStyle = 'rgba(0,0,0,0.35)'; ctx.lineWidth = 0.14 * U;
    ctx.beginPath(); ctx.moveTo(shx, shy); ctx.lineTo(hx, hy); ctx.stroke();
    ctx.strokeStyle = layerBack ? shade(kit.sleeve, -0.2) : kit.sleeve; ctx.lineWidth = 0.11 * U;
    ctx.beginPath(); ctx.moveTo(shx, shy); ctx.lineTo(hx, hy); ctx.stroke();
    ctx.fillStyle = p.isGK ? (kit.glove || '#39FF14') : SKIN;
    ctx.beginPath(); ctx.arc(hx, hy, 0.065 * U, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = 'rgba(0,0,0,0.35)';
    ctx.beginPath(); ctx.arc(hx, hy, 0.028 * U, 0, Math.PI * 2); ctx.fill();
  };
  const leftBack = side > 0;
  drawArm(leftBack ? -1 : 1, true);

  // ----- torso -----
  const tb = 0.24 * U, tt = 0.17 * U, ty0 = -0.68 * U, ty1 = -1.18 * U;
  quad(ctx, [-tb - 0.05 * U, ty0 + 0.02 * U, -tb, ty0, -tt, ty1, -tt - 0.04 * U, ty1 + 0.02 * U], kit.shirtDark);
  const g = ctx.createLinearGradient(-tb, 0, tb, 0);
  g.addColorStop(0, kit.shirtDark); g.addColorStop(0.35, kit.shirt); g.addColorStop(0.8, shade(kit.shirt, 0.12)); g.addColorStop(1, kit.shirt);
  quad(ctx, [-tb, ty0, tb, ty0, tt, ty1, -tt, ty1], g, 'rgba(0,0,0,0.35)');
  ctx.strokeStyle = kit.stripe; ctx.lineWidth = 0.028 * U;
  ctx.beginPath(); ctx.moveTo(-tb + 0.035 * U, ty0); ctx.lineTo(-tt + 0.03 * U, ty1 + 0.02 * U); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(tb - 0.035 * U, ty0); ctx.lineTo(tt - 0.03 * U, ty1 + 0.02 * U); ctx.stroke();
  const num = String(p.data?.num ?? '');
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillStyle = kit.number;
  if (back) {
    ctx.font = `900 ${0.27 * U}px Arial Black, Arial, sans-serif`;
    ctx.fillText(num, 0, -0.9 * U);
  } else {
    ctx.beginPath(); ctx.moveTo(-0.07 * U, ty1); ctx.lineTo(0, ty1 + 0.08 * U); ctx.lineTo(0.07 * U, ty1); ctx.stroke();
    ctx.font = `900 ${0.13 * U}px Arial Black, Arial, sans-serif`;
    ctx.fillText(num, 0.09 * U, -0.98 * U);
    ctx.fillStyle = kit.stripe; ctx.beginPath(); ctx.arc(-0.09 * U, -1.02 * U, 0.035 * U, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = kit.shirt; ctx.beginPath(); ctx.arc(-0.09 * U, -1.02 * U, 0.018 * U, 0, Math.PI * 2); ctx.fill();
  }
  drawArm(leftBack ? 1 : -1, false);

  // ----- neck + head -----
  ctx.fillStyle = SKIN_D; ctx.fillRect(-0.06 * U, -1.23 * U, 0.12 * U, 0.06 * U);
  const hw = 0.165 * U, hy0 = -1.21 * U, hy1 = -1.5 * U, er = 0.045 * U;
  const hg = ctx.createLinearGradient(-hw, 0, hw, 0);
  hg.addColorStop(0, SKIN_D); hg.addColorStop(0.55, SKIN_L); hg.addColorStop(1, SKIN);
  ctx.fillStyle = hg;
  ctx.beginPath();
  ctx.moveTo(-hw, hy1); ctx.lineTo(-hw, hy0);
  ctx.ellipse(0, hy0, hw, er, 0, Math.PI, 0, true);
  ctx.lineTo(hw, hy1);
  ctx.ellipse(0, hy1, hw, er, 0, 0, Math.PI, true);
  ctx.closePath(); ctx.fill();
  ctx.strokeStyle = 'rgba(120,80,0,0.45)'; ctx.lineWidth = Math.max(1, 0.012 * U); ctx.stroke();
  ctx.fillStyle = SKIN_L; ctx.beginPath(); ctx.ellipse(0, hy1, hw, er, 0, 0, Math.PI * 2); ctx.fill();

  const style = p.data?.hair?.style || 'short';
  const hc = p.data?.hair?.color || '#333';
  if (style === 'bald') {
    ctx.fillStyle = SKIN_D; ctx.fillRect(-0.075 * U, hy1 - 0.06 * U, 0.15 * U, 0.06 * U);
    ctx.fillStyle = SKIN_L; ctx.beginPath(); ctx.ellipse(0, hy1 - 0.06 * U, 0.075 * U, 0.025 * U, 0, 0, Math.PI * 2); ctx.fill();
  }

  if (!back) {
    const fx = side * 0.05 * U, ey = -1.375 * U;
    ctx.fillStyle = '#111';
    for (const s of [-1, 1]) { ctx.beginPath(); ctx.ellipse(fx + s * 0.055 * U, ey, 0.02 * U, 0.026 * U, 0, 0, Math.PI * 2); ctx.fill(); }
    ctx.fillStyle = '#fff';
    for (const s of [-1, 1]) { ctx.beginPath(); ctx.arc(fx + s * 0.055 * U + 0.006 * U, ey - 0.008 * U, 0.006 * U, 0, Math.PI * 2); ctx.fill(); }
    ctx.strokeStyle = '#111'; ctx.lineWidth = Math.max(1, 0.016 * U); ctx.lineCap = 'round';
    const face = (p.stun > 0 || p.state === 'down' || p.state === 'knocked' || shocked || frozen) ? 'ouch' : celebrating ? 'cheer' : (p.face || p.data?.face || 'smile');
    const browTilt = face === 'determined' || face === 'focused' ? 0.02 : face === 'ouch' ? -0.02 : 0;
    for (const s of [-1, 1]) {
      ctx.beginPath();
      ctx.moveTo(fx + s * 0.03 * U, ey - 0.05 * U + browTilt * U);
      ctx.lineTo(fx + s * 0.085 * U, ey - 0.055 * U - browTilt * U * 0.5);
      ctx.stroke();
    }
    const my = -1.29 * U;
    ctx.beginPath();
    if (face === 'cheer') {
      ctx.fillStyle = '#5a0b0b'; ctx.ellipse(fx, my, 0.06 * U, 0.045 * U, 0, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#e44'; ctx.beginPath(); ctx.ellipse(fx, my + 0.022 * U, 0.035 * U, 0.016 * U, 0, 0, Math.PI * 2); ctx.fill();
    } else if (face === 'ouch') {
      ctx.fillStyle = '#5a0b0b'; ctx.ellipse(fx, my, 0.028 * U, 0.034 * U, 0, 0, Math.PI * 2); ctx.fill();
    } else if (face === 'grin') {
      ctx.fillStyle = '#fff'; ctx.moveTo(fx - 0.07 * U, my - 0.01 * U); ctx.quadraticCurveTo(fx, my + 0.08 * U, fx + 0.07 * U, my - 0.01 * U); ctx.closePath(); ctx.fill(); ctx.stroke();
    } else if (face === 'smile') {
      ctx.arc(fx, my - 0.03 * U, 0.055 * U, 0.2 * Math.PI, 0.8 * Math.PI); ctx.stroke();
    } else if (face === 'serious' || face === 'focused') {
      ctx.moveTo(fx - 0.045 * U, my); ctx.lineTo(fx + 0.045 * U, my); ctx.stroke();
    } else {
      ctx.moveTo(fx - 0.05 * U, my + 0.008 * U); ctx.quadraticCurveTo(fx, my - 0.012 * U, fx + 0.05 * U, my + 0.01 * U); ctx.stroke();
    }
  }

  if (style !== 'bald') drawHair(ctx, style, hc, U, hw, hy1, back, side);

  // Translucent LEGO Ice Block overlay when frozen!
  if (frozen) {
    ctx.fillStyle = 'rgba(90, 210, 255, 0.42)';
    ctx.strokeStyle = 'rgba(210, 245, 255, 0.9)';
    ctx.lineWidth = Math.max(1.5, U * 0.04);
    ctx.fillRect(-0.38 * U, -1.72 * U, 0.76 * U, 1.74 * U);
    ctx.strokeRect(-0.38 * U, -1.72 * U, 0.76 * U, 1.74 * U);
    ctx.fillStyle = 'rgba(255,255,255,0.35)';
    ctx.fillRect(-0.32 * U, -1.66 * U, 0.14 * U, 1.55 * U);
    // ice studs on top
    for (const sx2 of [-0.17, 0.17]) {
      ctx.fillStyle = 'rgba(180,240,255,0.75)';
      ctx.beginPath(); ctx.ellipse(sx2 * U, -1.76 * U, 0.11 * U, 0.04 * U, 0, 0, Math.PI * 2); ctx.fill();
    }
  }

  // Electric shock crackle overlay!
  if (shocked) {
    ctx.strokeStyle = Math.floor(t * 24) % 2 ? '#5CE1E6' : '#FFF066';
    ctx.lineWidth = Math.max(2, U * 0.05);
    for (let k = 0; k < 2; k++) {
      ctx.beginPath();
      let ex = (Math.random() - 0.5) * 0.6 * U, ey = -1.6 * U;
      ctx.moveTo(ex, ey);
      for (let s2 = 0; s2 < 4; s2++) { ex += (Math.random() - 0.5) * 0.4 * U; ey += 0.38 * U; ctx.lineTo(ex, ey); }
      ctx.stroke();
    }
  }

  ctx.restore();

  // Dizzy orbiting stars (drawn un-rotated above the figure)
  if ((p.stun > 0 || p.state === 'down') && !frozen) {
    ctx.save();
    ctx.translate(sx, sy - 1.65 * u * scale);
    for (let k = 0; k < 3; k++) {
      const a = t * 7 + (k * Math.PI * 2) / 3;
      const x = Math.cos(a) * 0.34 * u, y = Math.sin(a) * 0.12 * u;
      ctx.fillStyle = '#FFE047';
      ctx.beginPath(); ctx.arc(x, y, Math.max(2.2, 0.065 * u), 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = '#996600'; ctx.lineWidth = 1; ctx.stroke();
    }
    ctx.restore();
  }
}

function drawHair(ctx, style, hc, U, hw, hy1, back, side) {
  const dark = shade(hc, -0.3), light = shade(hc, 0.25);
  const g = ctx.createLinearGradient(-hw, 0, hw, 0);
  g.addColorStop(0, dark); g.addColorStop(0.6, light); g.addColorStop(1, hc);
  ctx.fillStyle = g;
  ctx.strokeStyle = 'rgba(0,0,0,0.35)'; ctx.lineWidth = Math.max(1, 0.012 * U);
  const top = hy1 - (style === 'buzz' ? 0.03 : 0.07) * U;
  const low = back ? -1.33 * U : (style === 'buzz' ? -1.43 * U : -1.41 * U);
  const w = hw + (style === 'buzz' ? 0.008 : 0.02) * U;
  ctx.beginPath();
  ctx.moveTo(-w, low);
  ctx.lineTo(-w, hy1);
  ctx.quadraticCurveTo(-w, top - 0.03 * U, 0, top - 0.03 * U);
  ctx.quadraticCurveTo(w, top - 0.03 * U, w, hy1);
  ctx.lineTo(w, low);
  if (!back) {
    if (style === 'side') {
      ctx.lineTo(w * 0.7, low);
      ctx.quadraticCurveTo(side * 0.05 * U, -1.41 * U, -w * 0.9, -1.43 * U + 0.02 * U);
    } else {
      ctx.lineTo(w * 0.75, low);
      ctx.quadraticCurveTo(0, -1.45 * U, -w * 0.75, low);
    }
  }
  ctx.closePath(); ctx.fill(); ctx.stroke();
  if (style === 'curly') {
    ctx.fillStyle = hc;
    for (let i = -3; i <= 3; i++) {
      ctx.beginPath(); ctx.arc(i * 0.047 * U, top + 0.005 * U + Math.abs(i) * 0.014 * U, 0.038 * U, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = dark; ctx.stroke();
    }
  }
  ctx.fillStyle = 'rgba(255,255,255,0.18)';
  ctx.beginPath(); ctx.ellipse(0.04 * U, top + 0.01 * U, 0.06 * U, 0.02 * U, -0.3, 0, Math.PI * 2); ctx.fill();
}

export function drawMinifigPortrait(canvas, data, kit, cheer = true) {
  const ctx = canvas.getContext('2d');
  const W = canvas.width, H = canvas.height;
  ctx.clearRect(0, 0, W, H);
  const g = ctx.createRadialGradient(W / 2, H * 0.45, 10, W / 2, H / 2, W * 0.7);
  g.addColorStop(0, 'rgba(255,255,255,0.28)'); g.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
  const u = H / 2.0;
  const p = { dir: Math.PI / 2, anim: 0, speedNow: 0, state: 'normal', celebrate: cheer ? 1 : 0, data, isGK: data.role === 'GK', face: data.face, idx: 0 };
  ctx.fillStyle = 'rgba(0,0,0,0.3)';
  ctx.beginPath(); ctx.ellipse(W / 2, H * 0.92, u * 0.35, u * 0.08, 0, 0, Math.PI * 2); ctx.fill();
  drawMinifig(ctx, p, W / 2, H * 0.92, u, 0.12, kit, { front: true });
}
