// DOM HUD: dynamic team picker, broadcast scoreboard, Hyper meter, item tray, stamina, radar, results.
import { HALF_L, HALF_W, GOAL_HW } from '../engine/physics.js';
import { drawMinifigPortrait } from '../engine/minifig.js';
import { ITEM_DEFS } from '../engine/items.js';
import { teamRatings } from '../data/teams.js';

const $ = (s) => document.querySelector(s);
const fmt = (sec) => { sec = Math.max(0, Math.floor(sec)); return `${String(Math.floor(sec / 60)).padStart(2, '0')}:${String(sec % 60).padStart(2, '0')}`; };

function styleCrest(el, crest) {
  if (!el || !crest) return;
  el.style.borderColor = crest.ring || '#fff';
  el.style.boxShadow = `0 0 0 2px ${crest.ring || '#fff'}`;
  if (crest.type === 'lozenge') {
    el.style.background = `conic-gradient(${crest.c1} 0 25%, ${crest.c2} 0 50%, ${crest.c1} 0 75%, ${crest.c2} 0)`;
  } else if (crest.type === 'stripes') {
    el.style.background = `repeating-linear-gradient(90deg, ${crest.c1} 0 4px, ${crest.c2} 4px 8px)`;
  } else if (crest.type === 'crown') {
    el.style.background = `radial-gradient(circle at 50% 35%, ${crest.c2} 0 38%, ${crest.c1} 40%)`;
  } else if (crest.type === 'shield') {
    el.style.background = `linear-gradient(135deg, ${crest.c1} 55%, ${crest.c2} 55%)`;
  } else {
    el.style.background = crest.c1;
    el.style.boxShadow = `inset 0 0 0 3px ${crest.c2}`;
  }
}

export class HUD {
  constructor(teams) {
    this.teams = teams;
    this.radar = $('#radar');
    this.rctx = this.radar.getContext('2d');
    this.radarT = 0;
    this.bannerTimer = null;
    this.toastTimer = null;
    this.teamBars = [];
    this.matchKits = null;
  }

  applyMatchTeams(matchKits) {
    this.matchKits = matchKits;
    const h = matchKits.home, a = matchKits.away;
    const r = document.documentElement.style;
    r.setProperty('--home-bg', h.uiColor);
    r.setProperty('--home-fg', h.uiText);
    r.setProperty('--away-bg', a.uiColor);
    r.setProperty('--away-fg', a.uiText);
    $('#name-home').textContent = h.short;
    $('#name-away').textContent = a.short;
    $('#ht-home-lbl').textContent = h.short;
    $('#ht-away-lbl').textContent = a.short;
    $('#res-home-lbl').textContent = h.short;
    $('#res-away-lbl').textContent = a.short;
    styleCrest($('#crest-home'), h.crest);
    styleCrest($('#crest-away'), a.crest);

    // Rebuild stamina bars for the home team's 5 players
    const wrap = $('#st-team');
    wrap.innerHTML = '';
    this.teamBars = [];
    for (const p of h.players) {
      const el = document.createElement('div');
      el.className = 'st-mini';
      el.innerHTML = `<span>${p.num}</span><div class="st-mini-bar"><div></div></div>`;
      wrap.appendChild(el);
      this.teamBars.push({ el, fill: el.querySelector('.st-mini-bar > div'), rawId: p.id });
    }
  }

  updateMenuPreview(matchKits) {
    const h = matchKits.home, a = matchKits.away;
    const r = document.documentElement.style;
    r.setProperty('--home-bg', h.uiColor);
    r.setProperty('--home-fg', h.uiText);
    r.setProperty('--away-bg', a.uiColor);
    r.setProperty('--away-fg', a.uiText);
    $('#menu-tagline').textContent = `${h.stadium.name} · ${h.short} vs ${a.short} · Arcade Brick Soccer`;
    $('#clash-badge').classList.toggle('hidden', !matchKits.clash);

    for (const [slot, team] of [['home', h], ['away', a]]) {
      const cap = team.players.find(p => p.role === 'ST') || team.players[4];
      drawMinifigPortrait($(`#preview-${slot}`), cap, team.activeKit, false);
      styleCrest($(`#pick-crest-${slot}`), team.crest);
      $(`#pick-name-${slot}`).textContent = team.name;
      $(`#pick-hyper-${slot}`).textContent = `⚡ ${team.hyper.name}`;
      const rt = teamRatings(team);
      $(`#pick-stats-${slot}`).innerHTML = [['SPD', rt.spd], ['SHT', rt.sht], ['PAS', rt.pas], ['PHY', rt.phy]]
        .map(([k, v]) => `<div class="ps-item"><span>${k}</span><div class="ps-bar"><i style="width:${v}%"></i></div></div>`).join('');
    }
  }

  show(id) { $(id).classList.remove('hidden'); }
  hide(id) { $(id).classList.add('hidden'); }
  screen(id) {
    for (const s of ['#menu', '#pause', '#halftime', '#results']) s === id ? this.show(s) : this.hide(s);
  }

  setScore(score) {
    $('#score-home').textContent = score.home; $('#score-away').textContent = score.away;
  }

  setClock(half, sec) {
    const hl = $('#half-label');
    if (half === 3) { hl.textContent = 'GOLDEN GOAL'; hl.classList.add('ot'); }
    else { hl.textContent = half === 1 ? '1ST' : '2ND'; hl.classList.remove('ot'); }
    $('#clock').textContent = fmt(sec);
  }

  setHyper(pct, team) {
    const val = Math.min(100, Math.round(pct * 100));
    const panel = $('#hyper-panel');
    $('#hp-fill').style.width = `${val}%`;
    $('#hp-pct').textContent = val >= 100 ? 'READY!' : `${val}%`;
    $('#hp-label').textContent = val >= 100 ? `⚡ ${team.hyper.name.toUpperCase()}!` : '⚡ HYPER STRIKE';
    panel.classList.toggle('ready', val >= 100);
  }

  setItems(inv) {
    const s0 = $('#item-slot-0'), s1 = $('#item-slot-1');
    const tb = $('#btn-item'), ti = $('#touch-item-icon');
    const first = inv[0] ? ITEM_DEFS[inv[0]] : null;
    const second = inv[1] ? ITEM_DEFS[inv[1]] : null;
    if (first) {
      s0.classList.add('has-item');
      s0.querySelector('.it-icon').textContent = first.icon;
      s0.querySelector('.it-name').textContent = first.name;
      tb.classList.add('has-item');
      ti.textContent = first.icon;
    } else {
      s0.classList.remove('has-item');
      s0.querySelector('.it-icon').textContent = '—';
      s0.querySelector('.it-name').textContent = 'Empty';
      tb.classList.remove('has-item');
      ti.textContent = '—';
    }
    s1.querySelector('.it-icon').textContent = second ? second.icon : '—';
  }

  setStamina(controlled, players) {
    if (controlled) {
      $('#st-name').textContent = `${controlled.data.num} ${controlled.data.name.toUpperCase()}`;
      const f = $('#st-fill');
      f.style.width = `${Math.round(controlled.stamina * 100)}%`;
      f.classList.toggle('low', controlled.stamina < 0.25);
    }
    for (const bar of this.teamBars) {
      const p = players.find(q => q.rawId === bar.rawId);
      if (!p) continue;
      bar.fill.style.width = `${Math.round(p.stamina * 100)}%`;
      bar.el.classList.toggle('active', p === controlled);
    }
  }

  drawRadar(world, controlled, dt) {
    this.radarT -= dt;
    if (this.radarT > 0) return;
    this.radarT = 1 / 30;
    const c = this.rctx, W = this.radar.width, H = this.radar.height, pad = 6;
    const sx = (x) => pad + ((x + HALF_L) / (HALF_L * 2)) * (W - pad * 2);
    const sy = (y) => pad + ((y + HALF_W) / (HALF_W * 2)) * (H - pad * 2);
    c.clearRect(0, 0, W, H);
    c.fillStyle = 'rgba(20,90,35,0.85)'; c.fillRect(pad, pad, W - pad * 2, H - pad * 2);
    c.strokeStyle = 'rgba(255,255,255,0.6)'; c.lineWidth = 1;
    c.strokeRect(pad, pad, W - pad * 2, H - pad * 2);
    c.beginPath(); c.moveTo(W / 2, pad); c.lineTo(W / 2, H - pad); c.stroke();
    c.beginPath(); c.arc(W / 2, H / 2, (3.2 / (HALF_W * 2)) * (H - pad * 2), 0, Math.PI * 2); c.stroke();
    for (const s of [-1, 1]) {
      c.strokeRect(s < 0 ? pad : sx(HALF_L - 5.5), sy(-6), sx(-HALF_L + 5.5) - pad, sy(6) - sy(-6));
      c.fillStyle = '#fff'; c.fillRect(s < 0 ? pad - 3 : W - pad, sy(-GOAL_HW), 3, sy(GOAL_HW) - sy(-GOAL_HW));
    }
    const hc = this.matchKits ? this.matchKits.home.uiColor : '#ff2d4f';
    const ac = this.matchKits ? this.matchKits.away.uiColor : '#FDE100';
    for (const p of world.players) {
      c.fillStyle = p.team === 'home' ? hc : ac;
      c.beginPath(); c.arc(sx(p.x), sy(p.y), p === controlled ? 4.5 : 3.2, 0, Math.PI * 2); c.fill();
      if (p === controlled) { c.strokeStyle = '#fff'; c.lineWidth = 1.5; c.stroke(); }
      else { c.strokeStyle = 'rgba(0,0,0,0.6)'; c.lineWidth = 1; c.stroke(); }
    }
    const b = world.ball;
    c.fillStyle = b.hyper ? '#FFE066' : '#fff'; c.beginPath(); c.arc(sx(b.x), sy(b.y), 2.8, 0, Math.PI * 2); c.fill();
    c.strokeStyle = '#000'; c.lineWidth = 1; c.stroke();
  }

  banner(text, sub = '', theme = 'home', ms = 2600) {
    const el = $('#banner');
    el.querySelector('.banner-text').textContent = text;
    $('#banner-sub').textContent = sub;
    el.className = `show ${theme}`;
    clearTimeout(this.bannerTimer);
    this.bannerTimer = setTimeout(() => { el.className = ''; }, ms);
  }

  clearBanner() { clearTimeout(this.bannerTimer); $('#banner').className = ''; }

  toast(msg, ms = 1400) {
    const el = $('#toast');
    el.textContent = msg; el.classList.add('show');
    clearTimeout(this.toastTimer);
    this.toastTimer = setTimeout(() => el.classList.remove('show'), ms);
  }

  setMuted(m) { $('#btn-mute').textContent = m ? '🔇' : '🔊'; $('#btn-mute').setAttribute('aria-pressed', String(m)); }

  statsRows(stats) {
    const pct = (a, b) => (a + b ? Math.round((a / (a + b)) * 100) : 50);
    const pp = pct(stats.home.poss, stats.away.poss);
    const passStr = (t) => `${t.passComp}/${t.passAtt}${t.passAtt ? ` (${Math.round((t.passComp / t.passAtt) * 100)}%)` : ''}`;
    return [
      ['Possession', `${pp}%`, `${100 - pp}%`, pp / 100],
      ['Shots (on target)', `${stats.home.shots} (${stats.home.onTarget})`, `${stats.away.shots} (${stats.away.onTarget})`, stats.home.shots / Math.max(1, stats.home.shots + stats.away.shots)],
      ['xG', stats.home.xg.toFixed(2), stats.away.xg.toFixed(2), stats.home.xg / Math.max(0.01, stats.home.xg + stats.away.xg)],
      ['Passes', passStr(stats.home), passStr(stats.away), stats.home.passComp / Math.max(1, stats.home.passComp + stats.away.passComp)],
      ['Big Hits / Tackles', `${stats.home.bigHits}/${stats.home.tackles}`, `${stats.away.bigHits}/${stats.away.tackles}`, stats.home.tackles / Math.max(1, stats.home.tackles + stats.away.tackles)],
      ['Saves', stats.home.saves, stats.away.saves, stats.home.saves / Math.max(1, stats.home.saves + stats.away.saves)],
    ];
  }

  renderStatsTable(el, stats) {
    el.innerHTML = this.statsRows(stats).map(([label, a, b, f]) => `
      <div class="stat-row">
        <span class="stat-a">${a}</span>
        <span class="stat-label">${label}<span class="stat-bar"><i style="width:${Math.round((isFinite(f) ? f : 0.5) * 100)}%"></i></span></span>
        <span class="stat-b">${b}</span>
      </div>`).join('');
  }

  showHalftime(score, stats) {
    $('#ht-score').textContent = `${score.home} – ${score.away}`;
    this.renderStatsTable($('#ht-stats'), stats);
    this.screen('#halftime');
  }

  showResults(score, stats, mvp, scorers, goldenGoal = false) {
    const h = this.matchKits.home, a = this.matchKits.away;
    $('#res-title').textContent = goldenGoal ? 'GOLDEN GOAL — FULL TIME' : 'FULL TIME';
    $('#res-score').textContent = `${score.home} – ${score.away}`;
    const outcome = score.home > score.away ? `🏆 ${h.name} WIN!` : score.home < score.away ? `${a.name} win` : 'Draw';
    $('#res-outcome').textContent = outcome;
    $('#res-scorers').innerHTML = scorers.length
      ? scorers.map(s => `<span class="${s.slot}">${s.hyper ? '⚡' : '⚽'} ${s.name} ${s.minute}'${s.og ? ' (OG)' : ''}</span>`).join('')
      : '<span>No goals</span>';
    this.renderStatsTable($('#res-stats'), stats);
    if (mvp) {
      const team = this.matchKits[mvp.player.team];
      const kit = mvp.player.isGK ? team.gkKit : team.activeKit;
      drawMinifigPortrait($('#mvp-canvas'), mvp.player.data, kit, true);
      $('#mvp-name').textContent = `${mvp.player.data.name} #${mvp.player.data.num}`;
      $('#mvp-team').textContent = `${team.short} · ${mvp.player.role}`;
      $('#mvp-rating').textContent = mvp.rating.toFixed(1);
      const ps = mvp.ps;
      $('#mvp-line').textContent = `${ps.goals} G · ${ps.assists} A · ${ps.shots} shots · ${ps.passComp}/${ps.passAtt} passes · ${ps.tackles} hits${ps.saves ? ` · ${ps.saves} saves` : ''}`;
    }
    this.screen('#results');
  }
}
