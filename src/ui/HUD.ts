import { ALL_ITEM_IDS, ITEMS } from '../data/items';
import { getCharacter } from '../data/roster';
import { HUDState } from '../game/RaceEngine';
import { formatTime } from '../storage/LeaderboardStore';

export interface HUDActions {
  onResume: () => void;
  onRestart: () => void;
  onQuit: () => void;
  onToggleMute: () => void;
}

function ordinalSuffix(rank: number): string {
  if (rank === 1) return 'st';
  if (rank === 2) return 'nd';
  if (rank === 3) return 'rd';
  return 'th';
}

export class HUD {
  public readonly el: HTMLDivElement;
  private posEl: HTMLDivElement;
  private itemBoxEl: HTMLDivElement;
  private lapEl: HTMLDivElement;
  private coinEl: HTMLDivElement;
  private timerEl: HTMLDivElement;
  private netPillEl: HTMLDivElement;
  private speedEl: HTMLDivElement;
  private minimapCanvas: HTMLCanvasElement;
  private minimapCtx: CanvasRenderingContext2D;
  private countdownEl: HTMLDivElement;
  private bannerEl: HTMLDivElement;
  private warnEl: HTMLDivElement;
  private inkEl: HTMLDivElement;
  private flashEl: HTMLDivElement;
  private boostLinesEl: HTMLDivElement;
  private predatorEl: HTMLDivElement;
  private tipEl: HTMLDivElement;
  private photoPillEl: HTMLDivElement;
  private mirrorFrameEl: HTMLDivElement;
  private splitDividerEl: HTMLDivElement;
  private p2El: HTMLDivElement;
  private pauseModal: HTMLDivElement;
  private actions: HUDActions;
  private rouletteIdx = 0;
  private lastRank = -1;

  constructor(actions: HUDActions) {
    this.actions = actions;
    this.el = document.createElement('div');
    this.el.className = 'hud-root';

    this.el.innerHTML = `
      <div class="hud-boost-lines" style="display:none"></div>
      <div class="hud-predator" style="display:none"></div>
      <div class="hud-mirror-frame" style="display:none">REAR VIEW · M</div>
      <div class="hud-tip-pill" style="display:none"></div>
      <div class="photo-mode-pill" style="display:none">📸 PHOTO MODE — Enter: Save PNG · F9: Exit</div>
      <div class="hud-split-divider" style="display:none"></div>
      <div class="hud-p2-overlay" style="display:none"></div>
      <div class="hud-ink" style="opacity:0"></div>
      <div class="hud-flash" style="opacity:0"></div>
      <div class="hud-item-box" data-ref="item"></div>
      <div class="hud-top-right">
        <div class="hud-net-pill" data-ref="net" style="display:none"></div>
        <div class="hud-pill" data-ref="lap">LAP 1/3</div>
        <div class="hud-pill" data-ref="coins">🪙 0</div>
        <div class="hud-pill" data-ref="timer">0:00.000</div>
      </div>
      <div class="hud-pos" data-ref="pos">1<sup>st</sup></div>
      <div class="hud-bottom-right">
        <canvas class="hud-minimap" width="158" height="158"></canvas>
        <div class="hud-speed" data-ref="speed">0<span>KM/H</span></div>
      </div>
      <div class="hud-countdown" style="display:none"></div>
      <div class="hud-banner" style="display:none"></div>
      <div class="hud-warning" style="display:none">⚠ INCOMING!</div>
      <div class="pause-modal" style="display:none">
        <div class="card pause-card">
          <div class="screen-title" style="font-size:32px">PAUSED</div>
          <button class="btn btn-primary" data-act="resume">Resume</button>
          <button class="btn btn-cyan" data-act="restart">Restart Race</button>
          <button class="btn" data-act="mute">Toggle Audio</button>
          <button class="btn btn-ghost" data-act="quit">Quit to Menu</button>
        </div>
      </div>
    `;

    this.posEl = this.el.querySelector('[data-ref="pos"]')!;
    this.itemBoxEl = this.el.querySelector('[data-ref="item"]')!;
    this.lapEl = this.el.querySelector('[data-ref="lap"]')!;
    this.coinEl = this.el.querySelector('[data-ref="coins"]')!;
    this.timerEl = this.el.querySelector('[data-ref="timer"]')!;
    this.netPillEl = this.el.querySelector('[data-ref="net"]')!;
    this.speedEl = this.el.querySelector('[data-ref="speed"]')!;
    this.minimapCanvas = this.el.querySelector('.hud-minimap')!;
    this.minimapCtx = this.minimapCanvas.getContext('2d')!;
    this.countdownEl = this.el.querySelector('.hud-countdown')!;
    this.bannerEl = this.el.querySelector('.hud-banner')!;
    this.warnEl = this.el.querySelector('.hud-warning')!;
    this.inkEl = this.el.querySelector('.hud-ink')!;
    this.flashEl = this.el.querySelector('.hud-flash')!;
    this.boostLinesEl = this.el.querySelector('.hud-boost-lines')!;
    this.predatorEl = this.el.querySelector('.hud-predator')!;
    this.tipEl = this.el.querySelector('.hud-tip-pill')!;
    this.photoPillEl = this.el.querySelector('.photo-mode-pill')!;
    this.mirrorFrameEl = this.el.querySelector('.hud-mirror-frame')!;
    this.splitDividerEl = this.el.querySelector('.hud-split-divider')!;
    this.p2El = this.el.querySelector('.hud-p2-overlay')!;
    this.pauseModal = this.el.querySelector('.pause-modal')!;

    this.pauseModal.querySelector('[data-act="resume"]')!.addEventListener('click', () => this.actions.onResume());
    this.pauseModal.querySelector('[data-act="restart"]')!.addEventListener('click', () => this.actions.onRestart());
    this.pauseModal.querySelector('[data-act="mute"]')!.addEventListener('click', () => this.actions.onToggleMute());
    this.pauseModal.querySelector('[data-act="quit"]')!.addEventListener('click', () => this.actions.onQuit());
  }

  public update(h: HUDState): void {
    const local = h.local;
    this.posEl.innerHTML = `${local.rank}<sup>${ordinalSuffix(local.rank)}</sup>`;
    if (local.rank !== this.lastRank) {
      this.lastRank = local.rank;
      this.posEl.classList.remove('rank-pulse');
      void this.posEl.offsetWidth;
      this.posEl.classList.add('rank-pulse');
    }

    this.mirrorFrameEl.style.display = h.mirrorEnabled ? 'flex' : 'none';
    if (h.tipText && !h.predator?.active && !h.photoMode) {
      this.tipEl.style.display = 'block';
      this.tipEl.textContent = h.tipText;
    } else {
      this.tipEl.style.display = 'none';
    }
    this.photoPillEl.style.display = h.photoMode ? 'block' : 'none';
    if (h.splitScreen && h.local2) {
      this.splitDividerEl.style.display = 'block';
      this.p2El.style.display = 'block';
      this.posEl.style.bottom = 'calc(50% + 14px)';
      this.posEl.style.fontSize = '54px';
      const l2 = h.local2;
      const p2Lap = Math.min(h.track.laps, l2.lap + 1);
      const p2Item = l2.heldItem ? ITEMS[l2.heldItem].icon : '';
      this.p2El.innerHTML = `
        <div class="p2-badge">P2 · ${l2.rank}<sup>${ordinalSuffix(l2.rank)}</sup></div>
        <div class="p2-stats">LAP ${p2Lap}/${h.track.laps} · 🪙 ${l2.coins} · ${h.speedKmh2 ?? 0} KM/H ${p2Item ? `· ${p2Item}` : ''}</div>
      `;
    } else {
      this.splitDividerEl.style.display = 'none';
      this.p2El.style.display = 'none';
      this.posEl.style.bottom = '';
      this.posEl.style.fontSize = '';
    }

    // Item box
    if (local.rouletteTimer > 0) {
      this.rouletteIdx = (this.rouletteIdx + 1) % ALL_ITEM_IDS.length;
      const preview = ITEMS[ALL_ITEM_IDS[this.rouletteIdx]];
      this.itemBoxEl.innerHTML = `<span style="opacity:0.85">${preview.icon}</span>`;
    } else if (local.heldItem) {
      const def = ITEMS[local.heldItem];
      const badge = local.itemCharges > 1 ? `<div class="hud-item-count">x${local.itemCharges}</div>` : '';
      this.itemBoxEl.innerHTML = `<span>${def.icon}</span>${badge}`;
    } else {
      this.itemBoxEl.innerHTML = '';
    }

    const displayLap = Math.min(h.track.laps, local.lap + 1);
    this.lapEl.textContent = `LAP ${displayLap}/${h.track.laps}`;
    this.coinEl.textContent = `🪙 ${local.coins}`;
    this.timerEl.textContent = formatTime(h.raceTimeMs);

    if (h.netHealth?.connected) {
      const nh = h.netHealth;
      this.netPillEl.style.display = 'inline-flex';
      this.netPillEl.className = `hud-net-pill is-${nh.linkState}`;
      this.netPillEl.textContent = nh.linkState === 'frozen'
        ? '✖ LINK LOST'
        : nh.linkState === 'degraded'
          ? `⚠ ${nh.pingMs || '—'}ms`
          : `● ${nh.pingMs || '—'}ms`;
    } else {
      this.netPillEl.style.display = 'none';
    }

    this.speedEl.style.display = h.showSpeedometer ? 'block' : 'none';
    this.speedEl.innerHTML = `${h.speedKmh}<span>KM/H</span>`;

    // Countdown
    if (h.countdownLabel) {
      this.countdownEl.style.display = 'flex';
      this.countdownEl.textContent = h.countdownLabel;
      this.countdownEl.style.color = h.countdownLabel === 'GO!' ? '#22c55e' : '#ffd13b';
    } else {
      this.countdownEl.style.display = 'none';
    }

    // Banner / Wrong way (keep central Predator targeting reticle completely unobstructed!)
    if (h.predator?.active) {
      this.bannerEl.style.display = 'none';
    } else if (h.bannerText) {
      this.bannerEl.style.display = 'block';
      this.bannerEl.textContent = h.bannerText;
      this.bannerEl.style.color = h.bannerColor;
      if (h.bannerCompact) {
        this.bannerEl.style.top = '10%';
        this.bannerEl.style.fontSize = '22px';
        this.bannerEl.style.padding = '8px 20px';
        this.bannerEl.style.borderRadius = '999px';
        this.bannerEl.style.background = 'rgba(8, 13, 30, 0.8)';
        this.bannerEl.style.border = `2px solid ${h.bannerColor}`;
        this.bannerEl.style.textShadow = '0 2px 6px rgba(0, 0, 0, 0.75)';
        this.bannerEl.style.maxWidth = '90vw';
        this.bannerEl.style.whiteSpace = 'normal';
        this.bannerEl.style.textAlign = 'center';
      } else {
        this.bannerEl.style.top = '';
        this.bannerEl.style.fontSize = '';
        this.bannerEl.style.padding = '';
        this.bannerEl.style.borderRadius = '';
        this.bannerEl.style.background = '';
        this.bannerEl.style.border = '';
        this.bannerEl.style.textShadow = '';
        this.bannerEl.style.maxWidth = '';
        this.bannerEl.style.whiteSpace = '';
        this.bannerEl.style.textAlign = '';
      }
    } else if (local.wrongWay) {
      this.bannerEl.style.display = 'block';
      this.bannerEl.textContent = '↩ WRONG WAY!';
      this.bannerEl.style.color = '#ff4438';
      this.bannerEl.style.top = '';
      this.bannerEl.style.fontSize = '';
      this.bannerEl.style.padding = '';
      this.bannerEl.style.borderRadius = '';
      this.bannerEl.style.background = '';
      this.bannerEl.style.border = '';
      this.bannerEl.style.textShadow = '';
      this.bannerEl.style.maxWidth = '';
      this.bannerEl.style.whiteSpace = '';
      this.bannerEl.style.textAlign = '';
    } else {
      this.bannerEl.style.display = 'none';
    }

    this.warnEl.style.display = h.incomingShell ? 'block' : 'none';
    this.inkEl.style.opacity = String(h.inkAlpha);
    const maxFlash = h.reduceFlashes ? 0.30 : 0.78;
    this.flashEl.style.opacity = String(Math.min(maxFlash, h.lightningFlash * maxFlash));
    this.boostLinesEl.style.display = h.boosting ? 'block' : 'none';
    this.pauseModal.style.display = h.paused ? 'flex' : 'none';

    // MW2 Predator Missile Aerial Thermal Targeting HUD!
    if (h.predator?.active) {
      this.predatorEl.style.display = 'block';
      const boxes = h.predator.targets
        .map(
          (t) => `
          <div class="pred-target" style="left:${t.xPct}%;top:${t.yPct}%">
            <div class="pred-diamond"></div>
            <div class="pred-label">${t.name}</div>
          </div>`
        )
        .join('');
      this.predatorEl.innerHTML = `
        <div class="pred-reticle"></div>
        <div class="pred-top">🛰 PREDATOR DRONE · ALT ${h.predator.altitudeM}m · ${h.predator.afterburner ? '⚡ AFTERBURNER' : 'HOLD SPACE/W TO DIVE'}</div>
        <div class="pred-auto">AUTOPILOT ACTIVE — A/D STEER MISSILE</div>
        ${boxes}
      `;
    } else {
      this.predatorEl.style.display = 'none';
    }

    // Minimap
    this.minimapCanvas.style.display = h.showMinimap ? 'block' : 'none';
    if (h.showMinimap) {
      this.drawMinimap(h);
    }
  }

  private drawMinimap(h: HUDState): void {
    const ctx = this.minimapCtx;
    const w = this.minimapCanvas.width;
    const ht = this.minimapCanvas.height;
    ctx.clearRect(0, 0, w, ht);

    const { minX, maxX, minZ, maxZ } = h.spline.bounds;
    const spanX = Math.max(1, maxX - minX);
    const spanZ = Math.max(1, maxZ - minZ);
    const pad = 16;
    const scale = Math.min((w - pad * 2) / spanX, (ht - pad * 2) / spanZ);
    const cx = (minX + maxX) * 0.5;
    const cz = (minZ + maxZ) * 0.5;

    const toX = (x: number) => w * 0.5 + (x - cx) * scale;
    const toY = (z: number) => ht * 0.5 - (z - cz) * scale;

    ctx.beginPath();
    for (let i = 0; i < h.spline.samples.length; i += 4) {
      const p = h.spline.samples[i].pos;
      if (i === 0) ctx.moveTo(toX(p.x), toY(p.z));
      else ctx.lineTo(toX(p.x), toY(p.z));
    }
    ctx.closePath();
    ctx.strokeStyle = 'rgba(255,255,255,0.68)';
    ctx.lineWidth = 6;
    ctx.lineJoin = 'round';
    ctx.stroke();

    // Racers
    for (const r of h.racers) {
      const ch = getCharacter(r.loadout.characterId);
      const skin = ch.skins[r.loadout.skinIndex] ?? ch.skins[0];
      ctx.fillStyle = r.isLocal ? '#ffd13b' : skin.primary;
      ctx.beginPath();
      ctx.arc(toX(r.pos.x), toY(r.pos.z), r.isLocal ? 6 : 4, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = r.isLocal ? '#000' : '#fff';
      ctx.lineWidth = r.isLocal ? 2 : 1;
      ctx.stroke();
    }
  }
}
