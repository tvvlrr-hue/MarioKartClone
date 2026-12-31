import { CCClass, CUPS, TRACKS, getCup, getTrack } from '../data/tracks';
import { getCharacter, getKart } from '../data/roster';
import { LeaderboardStore, formatTime } from '../storage/LeaderboardStore';
import { ControlBindings, SettingsStore, formatKeyCode } from '../storage/SettingsStore';
import { LobbyState, PublicRoomSummary } from '../net/MultiplayerManager';
import { RaceResultSummary } from '../game/RaceEngine';
import { ArenaDifficulty, ArenaMatchResult } from '../game/ArenaEngine';
import { renderTrackPreviewCanvas } from './TrackPreview';

function escHtml(raw: string): string {
  return String(raw ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function buildMainMenuEl(opts: {
  playerName: string;
  charName: string;
  skinName: string;
  kartName: string;
  onChangePlayerName: (name: string) => void;
  onMode: (mode: 'GP' | 'VS' | 'TT' | 'SPLIT' | 'ARENA' | 'ONLINE' | 'GARAGE' | 'LEADERBOARD' | 'SETTINGS') => void;
}): HTMLDivElement {
  const el = document.createElement('div');
  el.className = 'menu-screen';
  el.innerHTML = `
    <div class="menu-brand-float">
      <div class="logo-title">SHELLSHOCK<br/>GP</div>
      <div class="logo-sub">World Leaders · Real Cars &amp; Bikes · Combat Karting</div>
    </div>

    <div class="menu-loadout-pill">
      <div>
        <div style="font-size:10px;text-transform:uppercase;letter-spacing:0.1em;color:var(--accent-cyan);display:flex;align-items:center;gap:6px;margin-bottom:3px">
          <span>Racer</span>
          <input type="text" class="menu-name-input" maxlength="18" data-ref="menuPlayerName" value="${escHtml(opts.playerName)}" title="Change your racer name" aria-label="Racer name" />
          <span style="opacity:0.75;font-size:11px">✏️</span>
        </div>
        <strong>${escHtml(opts.charName)} (${escHtml(opts.skinName)})</strong>
        <span style="color:var(--text-muted)"> · ${escHtml(opts.kartName)}</span>
      </div>
    </div>

    <div class="menu-panel">
      <button class="btn btn-primary menu-item" data-nav="GP"><span>🏆 Grand Prix</span><span>4 Races →</span></button>
      <button class="btn btn-cyan menu-item" data-nav="VS"><span>🏁 VS Race</span><span>Pick Map →</span></button>
      <div class="menu-row">
        <button class="btn" data-nav="SPLIT" style="background:linear-gradient(135deg,#7c3aed,#ec4899);border-color:rgba(255,255,255,0.45)">🎮 2P Split</button>
        <button class="btn" data-nav="ARENA" style="background:linear-gradient(135deg,#0369a1 0%,#ea580c 100%);border-color:rgba(255,255,255,0.5)">⚽ Turbo Strike</button>
      </div>
      <button class="btn menu-item" data-nav="TT"><span>⏱ Time Trial</span><span>Ghost Run →</span></button>
      <button class="btn btn-gold menu-item" data-nav="ONLINE"><span>🌐 Online</span><span>Servers &amp; Codes →</span></button>
      <div class="menu-row">
        <button class="btn" data-nav="GARAGE">🎨 Garage</button>
        <button class="btn" data-nav="LEADERBOARD">🏆 Leaderboards</button>
      </div>
      <button class="btn btn-ghost" data-nav="SETTINGS">⚙ Settings & Controls</button>
      <div style="text-align:center;font-size:11px;color:var(--text-muted);margin-top:4px">
        WASD drive · SPACE drift · Hold E shield · M mirror · C look back
      </div>
    </div>
  `;

  const menuNameInput = el.querySelector('[data-ref="menuPlayerName"]') as HTMLInputElement | null;
  menuNameInput?.addEventListener('input', () => {
    opts.onChangePlayerName(menuNameInput.value);
  });
  menuNameInput?.addEventListener('blur', () => {
    const cleaned = menuNameInput.value.trim().slice(0, 18) || 'Racer';
    menuNameInput.value = cleaned;
    opts.onChangePlayerName(cleaned);
  });

  el.querySelectorAll('[data-nav]').forEach((btn) => {
    btn.addEventListener('click', () => {
      opts.onMode((btn as HTMLElement).dataset.nav as Parameters<typeof opts.onMode>[0]);
    });
  });

  return el;
}

export function buildTrackSelectEl(opts: {
  mode: 'GP' | 'VS' | 'TT' | 'SPLIT';
  selectedCupId: string;
  selectedTrackId: string;
  selectedCC: CCClass;
  leaderboards: LeaderboardStore;
  onSelectCup: (cupId: string) => void;
  onSelectTrack: (trackId: string) => void;
  onSelectCC: (cc: CCClass) => void;
  onStart: () => void;
  onBack: () => void;
}): HTMLDivElement {
  const el = document.createElement('div');
  el.className = 'screen-overlay';

  const modeLabel =
    opts.mode === 'GP'
      ? 'Grand Prix (4-Track Cup)'
      : opts.mode === 'TT'
        ? 'Time Trial (Ghost Mode)'
        : opts.mode === 'SPLIT'
          ? '2-Player Split-Screen (P1: WASD · P2: Arrows)'
          : 'VS Race';
  const ccs: CCClass[] = [50, 100, 150, 200];
  const cup = getCup(opts.selectedCupId);
  const visibleTracks = opts.mode === 'GP' ? cup.tracks.map((id) => getTrack(id)) : TRACKS;

  el.innerHTML = `
    <div class="screen-header">
      <div>
        <div class="screen-title">${modeLabel}</div>
        <div style="font-size:12px;color:var(--text-muted)">${opts.mode === 'GP' ? 'Pick a Cup & speed class (4 tracks back-to-back)' : 'Select speed class & any of 8 circuits'}</div>
      </div>
      <div class="cc-bar">
        ${ccs.map((cc) => `<button class="btn btn-sm ${opts.selectedCC === cc ? 'btn-gold' : ''}" data-cc="${cc}">${cc}cc</button>`).join('')}
        <button class="btn btn-sm btn-ghost" data-act="back">← Back</button>
      </div>
    </div>

    ${
      opts.mode === 'GP'
        ? `<div class="cup-bar">
             ${CUPS.map(
               (c) => `<button class="cup-pill ${c.id === opts.selectedCupId ? 'selected' : ''}" data-cup="${c.id}">
                 <span>${c.icon}</span><span>${c.name}</span>
               </button>`
             ).join('')}
           </div>`
        : ''
    }

    <div class="track-grid" data-ref="grid"></div>

    <div style="margin-top:auto;padding-top:18px;display:flex;justify-content:flex-end;gap:12px">
      <button class="btn btn-primary" style="font-size:19px;padding:14px 36px" data-act="start">
        ${opts.mode === 'GP' ? `Start ${cup.name}!` : 'Race Now!'}
      </button>
    </div>
  `;

  const grid = el.querySelector('[data-ref="grid"]')!;
  for (const t of visibleTracks) {
    const best = opts.leaderboards.getBestPlayerTime(t.id, opts.selectedCC);
    const card = document.createElement('div');
    card.className = `card track-card ${t.id === opts.selectedTrackId ? 'selected' : ''}`;
    const diffClass = `badge-${t.difficulty.toLowerCase()}`;
    card.innerHTML = `
      <div class="track-canvas-wrap"></div>
      <div style="display:flex;align-items:center;justify-content:space-between">
        <div style="font-family:var(--font-display);font-size:18px">${t.name}</div>
        <span class="badge ${diffClass}">${t.difficulty}</span>
      </div>
      <div style="font-size:12px;color:var(--text-muted)">${t.subtitle}</div>
      <div style="font-size:12px;color:var(--accent-gold);font-weight:700">
        Best (${opts.selectedCC}cc): ${best ? formatTime(best.timeMs) : '—'}
      </div>
    `;
    card.querySelector('.track-canvas-wrap')!.appendChild(renderTrackPreviewCanvas(t, 280, 140));
    if (opts.mode !== 'GP') {
      card.addEventListener('click', () => opts.onSelectTrack(t.id));
    }
    grid.appendChild(card);
  }

  el.querySelectorAll('[data-cup]').forEach((b) =>
    b.addEventListener('click', () => opts.onSelectCup((b as HTMLElement).dataset.cup!))
  );
  el.querySelectorAll('[data-cc]').forEach((b) =>
    b.addEventListener('click', () => opts.onSelectCC(Number((b as HTMLElement).dataset.cc) as CCClass))
  );
  el.querySelector('[data-act="start"]')!.addEventListener('click', opts.onStart);
  el.querySelector('[data-act="back"]')!.addEventListener('click', opts.onBack);

  return el;
}

export function buildLeaderboardEl(opts: {
  selectedTrackId: string;
  selectedCC: CCClass;
  leaderboards: LeaderboardStore;
  onSelectTrack: (trackId: string) => void;
  onSelectCC: (cc: CCClass) => void;
  onRaceTrack: (trackId: string) => void;
  onClearRecords: () => void;
  onBack: () => void;
}): HTMLDivElement {
  const el = document.createElement('div');
  el.className = 'screen-overlay';
  const entries = opts.leaderboards.getEntries(opts.selectedTrackId, opts.selectedCC);
  const track = getTrack(opts.selectedTrackId);
  const ccs: CCClass[] = [50, 100, 150, 200];

  el.innerHTML = `
    <div class="screen-header">
      <div>
        <div class="screen-title">LEADERBOARDS</div>
        <div style="font-size:12px;color:var(--text-muted)">Top records on each map — beat the Staff Ghosts!</div>
      </div>
      <button class="btn btn-sm btn-ghost" data-act="back">← Back</button>
    </div>

    <div style="display:flex;gap:8px;flex-wrap:wrap;margin-bottom:14px;align-items:center;justify-content:space-between">
      <div style="display:flex;gap:8px;flex-wrap:wrap">
        ${TRACKS.map((t) => `<button class="btn btn-sm ${t.id === opts.selectedTrackId ? 'btn-cyan' : ''}" data-track="${t.id}">${t.name}</button>`).join('')}
      </div>
      <div style="display:flex;gap:6px">
        ${ccs.map((cc) => `<button class="btn btn-sm ${cc === opts.selectedCC ? 'btn-gold' : ''}" data-cc="${cc}">${cc}cc</button>`).join('')}
      </div>
    </div>

    <div class="card" style="overflow-x:auto">
      <div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:12px">
        <div>
          <strong style="font-family:var(--font-display);font-size:20px">${track.name}</strong>
          <span class="badge" style="margin-left:8px">${opts.selectedCC}cc</span>
        </div>
        <button class="btn btn-sm btn-primary" data-act="race">Race This Track →</button>
      </div>
      <table class="data-table">
        <thead>
          <tr>
            <th>Rank</th>
            <th>Driver</th>
            <th>Combo</th>
            <th>Total Time</th>
            <th>Best Lap</th>
            <th>Badge / Mode</th>
          </tr>
        </thead>
        <tbody>
          ${entries
            .map((e, i) => {
              const ch = getCharacter(e.characterId);
              const kt = getKart(e.kartId);
              const rankStr = i === 0 ? '🥇 1' : i === 1 ? '🥈 2' : i === 2 ? '🥉 3' : `#${i + 1}`;
              return `
                <tr class="${e.isPlayer ? 'is-player' : ''}">
                  <td><strong>${rankStr}</strong></td>
                  <td>${e.playerName}</td>
                  <td style="color:var(--text-muted)">${ch.name} / ${kt.name}</td>
                  <td style="font-family:monospace;font-size:15px;color:var(--accent-gold)">${formatTime(e.timeMs)}</td>
                  <td style="font-family:monospace">${formatTime(e.bestLapMs)}</td>
                  <td><span class="badge">${e.badge ?? e.mode}</span></td>
                </tr>
              `;
            })
            .join('')}
        </tbody>
      </table>
      <div style="margin-top:14px;display:flex;justify-content:flex-end">
        <button class="btn btn-sm btn-ghost" data-act="clear">Reset My Local Records</button>
      </div>
    </div>
  `;

  el.querySelectorAll('[data-track]').forEach((b) =>
    b.addEventListener('click', () => opts.onSelectTrack((b as HTMLElement).dataset.track!))
  );
  el.querySelectorAll('[data-cc]').forEach((b) =>
    b.addEventListener('click', () => opts.onSelectCC(Number((b as HTMLElement).dataset.cc) as CCClass))
  );
  el.querySelector('[data-act="race"]')!.addEventListener('click', () => opts.onRaceTrack(opts.selectedTrackId));
  el.querySelector('[data-act="clear"]')!.addEventListener('click', opts.onClearRecords);
  el.querySelector('[data-act="back"]')!.addEventListener('click', opts.onBack);

  return el;
}

export function buildSettingsEl(opts: {
  settings: SettingsStore;
  onApply: () => void;
  onBack: () => void;
}): HTMLDivElement {
  const s = opts.settings.get();
  const el = document.createElement('div');
  el.className = 'screen-overlay';

  const keyLabels: Array<{ key: keyof ControlBindings; label: string }> = [
    { key: 'accelerate', label: 'Accelerate' },
    { key: 'brake', label: 'Brake / Reverse' },
    { key: 'left', label: 'Steer Left' },
    { key: 'right', label: 'Steer Right' },
    { key: 'drift', label: 'Hop / Drift / Trick' },
    { key: 'item', label: 'Use Item' },
    { key: 'lookBack', label: 'Look Back' },
    { key: 'pause', label: 'Pause' },
  ];

  el.innerHTML = `
    <div class="screen-header">
      <div>
        <div class="screen-title">SETTINGS & CONTROLS</div>
        <div style="font-size:12px;color:var(--text-muted)">Audio, visuals, player profile & keybindings</div>
      </div>
      <button class="btn btn-sm btn-primary" data-act="back">Done</button>
    </div>

    <div class="settings-grid">
      <div class="card">
        <div style="font-family:var(--font-display);font-size:18px;color:var(--accent-cyan);margin-bottom:12px">PROFILE & AUDIO</div>
        <div class="field-row">
          <label>Driver Name</label>
          <input type="text" maxlength="16" data-field="playerName" value="${s.playerName}" />
        </div>
        <div class="field-row">
          <label>Master Volume (${Math.round(s.masterVolume * 100)}%)</label>
          <input type="range" min="0" max="1" step="0.05" data-field="masterVolume" value="${s.masterVolume}" />
        </div>
        <div class="field-row">
          <label>Music Volume (${Math.round(s.musicVolume * 100)}%)</label>
          <input type="range" min="0" max="1" step="0.05" data-field="musicVolume" value="${s.musicVolume}" />
        </div>
        <div class="field-row">
          <label>SFX Volume (${Math.round(s.sfxVolume * 100)}%)</label>
          <input type="range" min="0" max="1" step="0.05" data-field="sfxVolume" value="${s.sfxVolume}" />
        </div>
        <div class="field-row">
          <label>Mute All Audio</label>
          <input type="checkbox" data-field="muted" ${s.muted ? 'checked' : ''} />
        </div>
      </div>

      <div class="card">
        <div style="font-family:var(--font-display);font-size:18px;color:var(--accent-gold);margin-bottom:12px">GRAPHICS & HUD</div>
        <div class="field-row">
          <label>Graphics Quality</label>
          <select data-field="graphicsQuality">
            <option value="low" ${s.graphicsQuality === 'low' ? 'selected' : ''}>Low (Fastest)</option>
            <option value="medium" ${s.graphicsQuality === 'medium' ? 'selected' : ''}>Medium</option>
            <option value="high" ${s.graphicsQuality === 'high' ? 'selected' : ''}>High (Best)</option>
          </select>
        </div>
        <div class="field-row"><label>Shadows</label><input type="checkbox" data-field="shadows" ${s.shadows ? 'checked' : ''} /></div>
        <div class="field-row"><label>Particles &amp; Sparks</label><input type="checkbox" data-field="particles" ${s.particles ? 'checked' : ''} /></div>
        <div class="field-row"><label>Weather Effects</label><input type="checkbox" data-field="weatherEffects" ${s.weatherEffects ? 'checked' : ''} /></div>
        <div class="field-row"><label>Racing Hints</label><input type="checkbox" data-field="showHints" ${s.showHints ? 'checked' : ''} /></div>
        <div class="field-row"><label>Dynamic FOV Camera</label><input type="checkbox" data-field="dynamicCamera" ${s.dynamicCamera ? 'checked' : ''} /></div>
        <div class="field-row">
          <label>Camera Shake (${Math.round(s.cameraShakeScale * 100)}%)</label>
          <input type="range" min="0" max="1.5" step="0.1" data-field="cameraShakeScale" value="${s.cameraShakeScale}" />
        </div>
        <div class="field-row"><label>Gamepad Haptics</label><input type="checkbox" data-field="haptics" ${s.haptics ? 'checked' : ''} /></div>
        <div class="field-row"><label>Show Minimap</label><input type="checkbox" data-field="showMinimap" ${s.showMinimap ? 'checked' : ''} /></div>
        <div class="field-row"><label>Show Speedometer</label><input type="checkbox" data-field="showSpeedometer" ${s.showSpeedometer ? 'checked' : ''} /></div>
      </div>

      <div class="card">
        <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:12px">
          <div style="font-family:var(--font-display);font-size:18px;color:var(--accent-pink)">CONTROLS</div>
          <button class="btn btn-sm btn-ghost" data-act="reset-keys">Reset</button>
        </div>
        <div style="font-size:11px;color:var(--text-muted);margin-bottom:8px">Click a key to rebind. Arrow keys & Gamepad also work automatically!</div>
        ${keyLabels
          .map(
            (k) => `
            <div class="field-row" style="margin-bottom:8px">
              <span>${k.label}</span>
              <button class="btn btn-sm" data-bind="${k.key}">${formatKeyCode(s.controls[k.key])}</button>
            </div>`
          )
          .join('')}
      </div>
    </div>
  `;

  el.querySelector('[data-field="playerName"]')?.addEventListener('input', (e) => {
    opts.settings.update({ playerName: (e.target as HTMLInputElement).value.trim() || 'Racer' });
  });

  (['masterVolume', 'musicVolume', 'sfxVolume', 'cameraShakeScale'] as const).forEach((field) => {
    el.querySelector(`[data-field="${field}"]`)?.addEventListener('input', (e) => {
      opts.settings.update({ [field]: Number((e.target as HTMLInputElement).value) });
      opts.onApply();
    });
  });

  (['muted', 'shadows', 'particles', 'weatherEffects', 'showHints', 'dynamicCamera', 'haptics', 'showMinimap', 'showSpeedometer'] as const).forEach((field) => {
    el.querySelector(`[data-field="${field}"]`)?.addEventListener('change', (e) => {
      opts.settings.update({ [field]: (e.target as HTMLInputElement).checked });
      opts.onApply();
    });
  });

  el.querySelector('[data-field="graphicsQuality"]')?.addEventListener('change', (e) => {
    opts.settings.update({ graphicsQuality: (e.target as HTMLSelectElement).value as 'low' | 'medium' | 'high' });
  });

  el.querySelectorAll('[data-bind]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const action = (btn as HTMLElement).dataset.bind as keyof ControlBindings;
      btn.textContent = 'Press key...';
      const handler = (ke: KeyboardEvent) => {
        ke.preventDefault();
        window.removeEventListener('keydown', handler, true);
        opts.settings.updateControls({ [action]: ke.code });
        btn.textContent = formatKeyCode(ke.code);
      };
      window.addEventListener('keydown', handler, true);
    });
  });

  el.querySelector('[data-act="reset-keys"]')?.addEventListener('click', () => {
    opts.settings.resetControls();
    opts.onApply();
  });

  el.querySelector('[data-act="back"]')!.addEventListener('click', opts.onBack);
  return el;
}

export function buildOnlineLobbyEl(opts: {
  lobby: LobbyState | null;
  playerName: string;
  status: string;
  isError: boolean;
  isHost: boolean;
  createPublic: boolean;
  draftRoomName: string;
  draftDescription: string;
  draftMaxPlayers: number;
  draftTrackId: string;
  draftCC: CCClass;
  publicRooms: PublicRoomSummary[];
  publicRoomsLoading: boolean;
  inviteUrl: string;
  onChangePlayerName: (name: string) => void;
  onChangeDraft: (patch: { roomName?: string; description?: string; maxPlayers?: number; trackId?: string; cc?: CCClass; isPublic?: boolean }) => void;
  onRefreshRooms: () => void;
  onHost: (config: { roomName: string; description: string; maxPlayers: number; trackId: string; cc: CCClass; isPublic: boolean }) => void;
  onJoin: (code: string) => void;
  onUpdateTrack: (trackId: string) => void;
  onUpdateCC: (cc: CCClass) => void;
  onToggleFillAI: (fill: boolean) => void;
  onTogglePublic: (isPublic: boolean) => void;
  onUpdateServerInfo: (patch: { roomName?: string; description?: string; maxPlayers?: number }) => void;
  onStartRace: () => void;
  onLeave: () => void;
  onBack: () => void;
}): HTMLDivElement {
  const el = document.createElement('div');
  el.className = 'screen-overlay';

  if (!opts.lobby) {
    const roomsHtml = opts.publicRoomsLoading
      ? `<div style="color:var(--text-muted);font-size:13px;padding:10px 0">Loading live public rooms from Cloudflare Edge...</div>`
      : opts.publicRooms.length === 0
        ? `<div style="color:var(--text-muted);font-size:13px;padding:10px 0">No open public rooms right now — host one and it will appear here instantly!</div>`
        : `<div style="display:grid;grid-template-columns:repeat(auto-fill,minmax(290px,1fr));gap:10px">
             ${opts.publicRooms
               .map((r) => {
                 const tr = getTrack(r.trackId);
                 const title = escHtml(r.roomName || `${r.hostName}'s Room`);
                 const desc = r.description ? `<div class="online-room-desc">${escHtml(r.description)}</div>` : '';
                 const isFull = r.playerCount >= r.maxPlayers;
                 const action = r.inRace
                   ? `<span class="badge badge-hard">Racing</span>`
                   : isFull
                     ? `<span class="badge badge-expert">Full</span>`
                     : `<button class="btn btn-sm btn-cyan" data-join-room="${escHtml(r.roomCode)}">Join →</button>`;
                 return `
                   <div class="item-card" style="display:flex;align-items:center;justify-content:space-between;gap:12px;padding:10px 12px">
                     <div style="min-width:0">
                       <div class="item-card-title" style="white-space:nowrap;overflow:hidden;text-overflow:ellipsis">${title} <span style="color:var(--accent-gold);font-family:monospace">#${escHtml(r.roomCode)}</span></div>
                       ${desc}
                       <div class="item-card-sub">Host: ${escHtml(r.hostName)} · ${escHtml(tr.name)} · ${r.cc}cc · ${r.playerCount}/${r.maxPlayers}</div>
                     </div>
                     ${action}
                   </div>`;
               })
               .join('')}
           </div>`;

    el.innerHTML = `
      <div class="screen-header" style="margin-bottom:12px">
        <div>
          <div class="screen-title">ONLINE MULTIPLAYER</div>
          <div style="font-size:12px;color:var(--text-muted)">Cloudflare Edge WebSockets — works across all networks &amp; standalone downloads!</div>
        </div>
        <button class="btn btn-sm btn-ghost" data-act="back">← Back</button>
      </div>

      <div class="card online-profile-bar">
        <label class="online-label" style="margin:0;white-space:nowrap">Your Racer Name</label>
        <input type="text" class="online-input" style="max-width:260px" maxlength="18" data-ref="playerName" value="${escHtml(opts.playerName)}" placeholder="Racer" />
        <span style="font-size:12px;color:var(--text-muted)">Shown above your kart, in lobbies &amp; on leaderboards.</span>
      </div>

      <div class="online-split-grid">
        <div class="card" style="display:flex;flex-direction:column;gap:9px">
          <div style="font-family:var(--font-display);font-size:21px;color:var(--accent-gold)">HOST A SERVER</div>
          <div>
            <label class="online-label">Server Name</label>
            <input type="text" class="online-input" maxlength="36" data-ref="roomName" value="${escHtml(opts.draftRoomName)}" placeholder="e.g. Friday Night Chaos GP" />
          </div>
          <div>
            <label class="online-label">Server Description</label>
            <input type="text" class="online-input" maxlength="96" data-ref="roomDesc" value="${escHtml(opts.draftDescription)}" placeholder="e.g. 200cc Predator chaos, all welcome!" />
          </div>
          <div class="online-mini-row">
            <div>
              <label class="online-label">Track</label>
              <select class="online-input" data-ref="draftTrack">
                ${TRACKS.map((t) => `<option value="${t.id}" ${t.id === opts.draftTrackId ? 'selected' : ''}>${escHtml(t.name)}</option>`).join('')}
              </select>
            </div>
            <div>
              <label class="online-label">Class</label>
              <select class="online-input" data-ref="draftCC">
                ${([50, 100, 150, 200] as CCClass[]).map((c) => `<option value="${c}" ${c === opts.draftCC ? 'selected' : ''}>${c}cc</option>`).join('')}
              </select>
            </div>
            <div>
              <label class="online-label">Max Players</label>
              <select class="online-input" data-ref="draftMax">
                ${[2, 3, 4, 5, 6, 7, 8].map((n) => `<option value="${n}" ${n === opts.draftMaxPlayers ? 'selected' : ''}>${n}</option>`).join('')}
              </select>
            </div>
          </div>
          <label style="display:inline-flex;align-items:center;gap:8px;font-size:12px;color:#e2e8f0;cursor:pointer;margin-top:2px">
            <input type="checkbox" data-ref="createPublic" ${opts.createPublic ? 'checked' : ''} />
            List in Public Room Browser
          </label>
          <button class="btn btn-primary" data-act="host">Create Online Server</button>
        </div>

        <div class="card" style="text-align:center;display:flex;flex-direction:column;justify-content:center;gap:12px">
          <div style="font-family:var(--font-display);font-size:21px;color:var(--accent-cyan)">JOIN BY CODE</div>
          <p style="font-size:13px;color:var(--text-muted);margin:0">Got a 4-character invite code from a friend? Enter it below or click a live public server.</p>
          <input type="text" maxlength="6" placeholder="CODE" data-ref="code"
            style="text-align:center;font-family:var(--font-display);font-size:28px;letter-spacing:0.2em;text-transform:uppercase;padding:10px;border-radius:12px;border:2px solid var(--border);background:rgba(0,0,0,0.45);color:#fff" />
          <button class="btn btn-cyan" data-act="join">Join Room</button>
        </div>
      </div>

      <div class="card" style="max-width:960px;margin:0 auto 10px;width:100%">
        <div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:8px">
          <div style="font-family:var(--font-display);font-size:17px;color:var(--accent-cyan)">PUBLIC SERVERS</div>
          <button class="btn btn-sm" data-act="refresh">🔄 Refresh</button>
        </div>
        ${roomsHtml}
      </div>

      <div style="text-align:center;font-size:13px;color:${opts.isError ? '#f87171' : 'var(--accent-cyan)'}">${escHtml(opts.status)}</div>
    `;

    const nameIn = el.querySelector('[data-ref="playerName"]') as HTMLInputElement;
    nameIn.addEventListener('input', () => opts.onChangePlayerName(nameIn.value));
    const rnIn = el.querySelector('[data-ref="roomName"]') as HTMLInputElement;
    const rdIn = el.querySelector('[data-ref="roomDesc"]') as HTMLInputElement;
    const dtSel = el.querySelector('[data-ref="draftTrack"]') as HTMLSelectElement;
    const dcSel = el.querySelector('[data-ref="draftCC"]') as HTMLSelectElement;
    const dmSel = el.querySelector('[data-ref="draftMax"]') as HTMLSelectElement;
    const pubChk = el.querySelector('[data-ref="createPublic"]') as HTMLInputElement;

    rnIn.addEventListener('input', () => opts.onChangeDraft({ roomName: rnIn.value }));
    rdIn.addEventListener('input', () => opts.onChangeDraft({ description: rdIn.value }));
    dtSel.addEventListener('change', () => opts.onChangeDraft({ trackId: dtSel.value }));
    dcSel.addEventListener('change', () => opts.onChangeDraft({ cc: Number(dcSel.value) as CCClass }));
    dmSel.addEventListener('change', () => opts.onChangeDraft({ maxPlayers: Number(dmSel.value) }));
    pubChk.addEventListener('change', () => opts.onChangeDraft({ isPublic: pubChk.checked }));

    el.querySelector('[data-act="host"]')!.addEventListener('click', () => {
      const cleanPlayer = nameIn.value.trim().slice(0, 18) || 'Racer';
      opts.onChangePlayerName(cleanPlayer);
      opts.onHost({
        roomName: rnIn.value.trim(),
        description: rdIn.value.trim(),
        maxPlayers: Number(dmSel.value) || 8,
        trackId: dtSel.value,
        cc: Number(dcSel.value) as CCClass,
        isPublic: pubChk.checked,
      });
    });

    const codeInput = el.querySelector('[data-ref="code"]') as HTMLInputElement;
    el.querySelector('[data-act="join"]')!.addEventListener('click', () => {
      const cleanPlayer = nameIn.value.trim().slice(0, 18) || 'Racer';
      opts.onChangePlayerName(cleanPlayer);
      opts.onJoin(codeInput.value);
    });
    codeInput.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') {
        const cleanPlayer = nameIn.value.trim().slice(0, 18) || 'Racer';
        opts.onChangePlayerName(cleanPlayer);
        opts.onJoin(codeInput.value);
      }
    });
    el.querySelector('[data-act="refresh"]')?.addEventListener('click', opts.onRefreshRooms);
    el.querySelectorAll('[data-join-room]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const cleanPlayer = nameIn.value.trim().slice(0, 18) || 'Racer';
        opts.onChangePlayerName(cleanPlayer);
        opts.onJoin((btn as HTMLElement).dataset.joinRoom!);
      });
    });
    el.querySelector('[data-act="back"]')!.addEventListener('click', opts.onBack);
    return el;
  }

  const l = opts.lobby;
  const maxP = l.maxPlayers || 8;
  el.innerHTML = `
    <div class="screen-header">
      <div style="min-width:0">
        <div class="screen-title">${escHtml(l.roomName || 'ONLINE LOBBY')}</div>
        ${l.description ? `<div style="font-size:13px;color:#e2e8f0;margin-top:2px">${escHtml(l.description)}</div>` : ''}
        <div style="font-size:12px;color:${opts.isError ? '#f87171' : 'var(--accent-cyan)'}">${escHtml(opts.status)}</div>
      </div>
      <button class="btn btn-sm btn-ghost" data-act="leave">Leave Room</button>
    </div>

    <div style="display:grid;grid-template-columns:340px 1fr;gap:18px">
      <div class="card" style="display:flex;flex-direction:column;gap:10px">
        <div style="font-size:11px;text-transform:uppercase;color:var(--text-muted);text-align:center">Online Edge Server · Room Code</div>
        <div class="room-code-box">${escHtml(l.roomCode)}</div>
        <div style="display:flex;gap:8px">
          <button class="btn btn-sm" style="flex:1" data-act="copy">📋 Copy Code</button>
          <button class="btn btn-sm btn-cyan" style="flex:1" data-act="copy-link">🔗 Copy Link</button>
        </div>
        <div>
          <label class="online-label">Server Name</label>
          <input type="text" class="online-input" maxlength="36" data-ref="lobbyRoomName" value="${escHtml(l.roomName || '')}" ${opts.isHost ? '' : 'disabled'} />
        </div>
        <div>
          <label class="online-label">Server Description</label>
          <input type="text" class="online-input" maxlength="96" data-ref="lobbyDesc" value="${escHtml(l.description || '')}" ${opts.isHost ? '' : 'disabled'} />
        </div>
        ${
          opts.isHost
            ? `<button class="btn btn-sm" data-act="save-server">Save Server Info</button>`
            : ''
        }
        <div class="field-row" style="margin-bottom:4px">
          <label>Track</label>
          <select data-ref="track" ${opts.isHost ? '' : 'disabled'}>
            ${TRACKS.map((t) => `<option value="${t.id}" ${t.id === l.trackId ? 'selected' : ''}>${escHtml(t.name)}</option>`).join('')}
          </select>
        </div>
        <div class="field-row" style="margin-bottom:4px">
          <label>Class</label>
          <select data-ref="cc" ${opts.isHost ? '' : 'disabled'}>
            ${([50, 100, 150, 200] as CCClass[]).map((c) => `<option value="${c}" ${c === l.cc ? 'selected' : ''}>${c}cc</option>`).join('')}
          </select>
        </div>
        <div class="field-row" style="margin-bottom:4px">
          <label>Max Players</label>
          <select data-ref="maxPlayers" ${opts.isHost ? '' : 'disabled'}>
            ${[2, 3, 4, 5, 6, 7, 8].map((n) => `<option value="${n}" ${n === maxP ? 'selected' : ''}>${n}</option>`).join('')}
          </select>
        </div>
        <div class="field-row" style="margin-bottom:4px">
          <label>Fill Empty Slots with AI</label>
          <input type="checkbox" data-ref="ai" ${l.fillAI ? 'checked' : ''} ${opts.isHost ? '' : 'disabled'} />
        </div>
        <div class="field-row" style="margin-bottom:4px">
          <label>List in Public Browser</label>
          <input type="checkbox" data-ref="pub" ${l.isPublic ? 'checked' : ''} ${opts.isHost ? '' : 'disabled'} />
        </div>
        ${
          opts.isHost
            ? `<button class="btn btn-primary" data-act="start">Start Online Race!</button>`
            : `<div style="text-align:center;font-size:13px;color:var(--text-muted)">Waiting for host to start...</div>`
        }
      </div>

      <div class="card" style="display:flex;flex-direction:column;gap:12px">
        <div style="display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:10px">
          <div style="font-family:var(--font-display);font-size:18px">PLAYERS (${l.players.length}/${maxP})</div>
          <div style="display:flex;align-items:center;gap:8px">
            <input type="text" class="online-input" style="width:180px;padding:6px 10px" maxlength="18" data-ref="lobbyPlayerName" value="${escHtml(opts.playerName)}" placeholder="Your Racer Name" />
            <button class="btn btn-sm btn-cyan" data-act="update-name">Update Name</button>
          </div>
        </div>
        <div class="player-slot-list">
          ${l.players
            .map((p) => {
              const ch = getCharacter(p.loadout.characterId);
              const kt = getKart(p.loadout.kartId);
              return `
                <div class="item-card selected">
                  <div class="item-card-title">${escHtml(p.name)} ${p.isHost ? '👑' : ''}</div>
                  <div class="item-card-sub">${escHtml(ch.name)} · ${escHtml(kt.name)}</div>
                </div>
              `;
            })
            .join('')}
        </div>
      </div>
    </div>
  `;

  el.querySelector('[data-act="copy"]')?.addEventListener('click', (e) => {
    navigator.clipboard?.writeText(l.roomCode).catch(() => {});
    const b = e.currentTarget as HTMLButtonElement;
    b.textContent = '✓ Copied!';
    setTimeout(() => (b.textContent = '📋 Copy Code'), 1400);
  });
  el.querySelector('[data-act="copy-link"]')?.addEventListener('click', (e) => {
    navigator.clipboard?.writeText(opts.inviteUrl).catch(() => {});
    const b = e.currentTarget as HTMLButtonElement;
    b.textContent = '✓ Link Copied!';
    setTimeout(() => (b.textContent = '🔗 Copy Link'), 1400);
  });

  if (opts.isHost) {
    const lrn = el.querySelector('[data-ref="lobbyRoomName"]') as HTMLInputElement;
    const ldesc = el.querySelector('[data-ref="lobbyDesc"]') as HTMLInputElement;
    const saveServer = () => opts.onUpdateServerInfo({ roomName: lrn.value.trim(), description: ldesc.value.trim() });
    el.querySelector('[data-act="save-server"]')?.addEventListener('click', saveServer);
    lrn.addEventListener('keydown', (e) => { if (e.key === 'Enter') saveServer(); });
    ldesc.addEventListener('keydown', (e) => { if (e.key === 'Enter') saveServer(); });
  }

  const lpn = el.querySelector('[data-ref="lobbyPlayerName"]') as HTMLInputElement;
  const applyName = () => {
    const cleaned = lpn.value.trim().slice(0, 18) || 'Racer';
    lpn.value = cleaned;
    opts.onChangePlayerName(cleaned);
  };
  el.querySelector('[data-act="update-name"]')?.addEventListener('click', applyName);
  lpn.addEventListener('keydown', (e) => { if (e.key === 'Enter') applyName(); });

  el.querySelector('[data-ref="track"]')?.addEventListener('change', (e) => opts.onUpdateTrack((e.target as HTMLSelectElement).value));
  el.querySelector('[data-ref="cc"]')?.addEventListener('change', (e) => opts.onUpdateCC(Number((e.target as HTMLSelectElement).value) as CCClass));
  el.querySelector('[data-ref="maxPlayers"]')?.addEventListener('change', (e) => opts.onUpdateServerInfo({ maxPlayers: Number((e.target as HTMLSelectElement).value) }));
  el.querySelector('[data-ref="ai"]')?.addEventListener('change', (e) => opts.onToggleFillAI((e.target as HTMLInputElement).checked));
  el.querySelector('[data-ref="pub"]')?.addEventListener('change', (e) => opts.onTogglePublic((e.target as HTMLInputElement).checked));
  el.querySelector('[data-act="start"]')?.addEventListener('click', opts.onStartRace);
  el.querySelector('[data-act="leave"]')?.addEventListener('click', opts.onLeave);

  return el;
}

export function buildResultsEl(opts: {
  summary: RaceResultSummary;
  gpHasNext: boolean;
  gpStandings?: Array<{ name: string; points: number; isLocal: boolean }>;
  onNext: () => void;
  onRetry: () => void;
  onMenu: () => void;
}): HTMLDivElement {
  const el = document.createElement('div');
  el.className = 'screen-overlay';
  const track = getTrack(opts.summary.trackId);

  el.innerHTML = `
    <div class="screen-header">
      <div>
        <div class="screen-title">${track.name} — RESULTS</div>
        <div style="font-size:13px;color:var(--accent-gold);font-weight:700">
          ${opts.summary.isNewBest ? '🎉 NEW PERSONAL RECORD!' : ''} Leaderboard Rank: #${opts.summary.leaderboardRank}
        </div>
      </div>
      <div style="display:flex;gap:10px">
        ${opts.gpHasNext ? `<button class="btn btn-primary" data-act="next">Next GP Track →</button>` : `<button class="btn btn-cyan" data-act="retry">${opts.summary.mode === 'ONLINE' ? 'Return to Lobby' : 'Race Again'}</button>`}
        <button class="btn" data-act="menu">Main Menu</button>
      </div>
    </div>

    <div class="card" style="overflow-x:auto">
      <table class="data-table">
        <thead>
          <tr><th>Pos</th><th>Driver</th><th>Combo</th><th>Total Time</th><th>Best Lap</th></tr>
        </thead>
        <tbody>
          ${opts.summary.rows
            .map((r) => {
              const ch = getCharacter(r.loadout.characterId);
              const kt = getKart(r.loadout.kartId);
              const medal = r.rank === 1 ? '🥇' : r.rank === 2 ? '🥈' : r.rank === 3 ? '🥉' : '';
              const dnfBadge = r.dnf
                ? `<span class="badge badge-hard" style="margin-left:8px;vertical-align:middle">DNF</span>`
                : '';
              const bestLapLabel = r.dnf && r.bestLapMs === 0 ? '—' : formatTime(r.bestLapMs);
              return `
                <tr class="${r.isLocal ? 'is-player' : ''}">
                  <td><strong>${medal} #${r.rank}</strong></td>
                  <td>${r.name}</td>
                  <td style="color:var(--text-muted)">${ch.name} / ${kt.name}</td>
                  <td style="font-family:monospace;color:var(--accent-gold)">${formatTime(r.timeMs)}${dnfBadge}</td>
                  <td style="font-family:monospace">${bestLapLabel}</td>
                </tr>
              `;
            })
            .join('')}
        </tbody>
      </table>
    </div>

    ${
      opts.gpStandings
        ? `<div class="card" style="margin-top:16px">
             <div style="font-family:var(--font-display);font-size:18px;color:var(--accent-gold);margin-bottom:10px">🏆 GRAND PRIX CUP STANDINGS</div>
             <div style="display:grid;grid-template-columns:repeat(auto-fill,minmax(190px,1fr));gap:8px">
               ${opts.gpStandings
                 .map(
                   (g, i) => `
                   <div class="item-card ${g.isLocal ? 'selected' : ''}">
                     <div class="item-card-title">#${i + 1} ${g.name}</div>
                     <div class="item-card-sub" style="color:var(--accent-gold);font-weight:800">${g.points} pts</div>
                   </div>`
                 )
                 .join('')}
             </div>
           </div>`
        : ''
    }
  `;

  el.querySelector('[data-act="next"]')?.addEventListener('click', opts.onNext);
  el.querySelector('[data-act="retry"]')?.addEventListener('click', opts.onRetry);
  el.querySelector('[data-act="menu"]')?.addEventListener('click', opts.onMenu);

  return el;
}

export function buildArenaSetupEl(opts: {
  teamSize: 0 | 1 | 2 | 3;
  matchSeconds: number;
  difficulty: ArenaDifficulty;
  onSelectSize: (sz: 0 | 1 | 2 | 3) => void;
  onSelectLength: (sec: number) => void;
  onSelectDifficulty: (d: ArenaDifficulty) => void;
  onStart: () => void;
  onBack: () => void;
}): HTMLDivElement {
  const el = document.createElement('div');
  el.className = 'screen-overlay';

  const formats: Array<{ sz: 0 | 1 | 2 | 3; title: string; sub: string }> = [
    { sz: 1, title: '1v1 Duel', sub: 'Pure mechanical showdown' },
    { sz: 2, title: '2v2 Doubles', sub: 'Striker + Defender teamwork' },
    { sz: 3, title: '3v3 Chaos', sub: 'Full stadium action!' },
    { sz: 0, title: 'Free Play', sub: 'Infinite boost training' },
  ];

  el.innerHTML = `
    <div class="screen-header">
      <div>
        <div class="screen-title">TURBO STRIKE — SOCCAR ARENA</div>
        <div style="font-size:12px;color:var(--text-muted)">Rocket-powered kart soccer using your custom Garage ride!</div>
      </div>
      <button class="btn btn-sm btn-ghost" data-act="back">← Back</button>
    </div>

    <div class="track-grid" style="max-width:980px">
      ${formats
        .map(
          (f) => `
          <div class="card track-card ${opts.teamSize === f.sz ? 'selected' : ''}" data-sz="${f.sz}">
            <div style="font-family:var(--font-display);font-size:24px;color:var(--accent-gold)">${f.title}</div>
            <div style="font-size:13px;color:var(--text-muted)">${f.sub}</div>
          </div>`
        )
        .join('')}
    </div>

    <div class="card" style="margin-top:18px;max-width:980px;display:flex;flex-wrap:wrap;gap:20px;align-items:center;justify-content:space-between">
      <div style="display:flex;gap:8px;align-items:center">
        <strong style="font-size:12px;color:var(--accent-cyan);text-transform:uppercase">Length:</strong>
        ${[120, 180, 300]
          .map((sec) => `<button class="btn btn-sm ${opts.matchSeconds === sec ? 'btn-gold' : ''}" data-len="${sec}">${sec / 60}:00</button>`)
          .join('')}
      </div>
      <div style="display:flex;gap:8px;align-items:center">
        <strong style="font-size:12px;color:var(--accent-cyan);text-transform:uppercase">AI:</strong>
        ${(['rookie', 'pro', 'allstar'] as ArenaDifficulty[])
          .map((d) => `<button class="btn btn-sm ${opts.difficulty === d ? 'btn-cyan' : ''}" data-diff="${d}">${d.toUpperCase()}</button>`)
          .join('')}
      </div>
    </div>

    <div class="card" style="margin-top:14px;max-width:980px;font-size:13px;color:#cbd5e1">
      <strong>Controls:</strong> <code>WASD / Arrows</code> Drive &amp; Air Pitch · <code>SPACE</code> Jump / Double-Jump / Directional Flip · <code>E / Right-Click</code> Rocket Boost · <code>SHIFT</code> Powerslide · <code>C / Tab</code> Toggle Ball Cam
    </div>

    <div style="margin-top:auto;padding-top:18px;display:flex;justify-content:flex-end">
      <button class="btn btn-primary" style="font-size:20px;padding:14px 42px" data-act="start">Kick Off! ⚽</button>
    </div>
  `;

  el.querySelectorAll('[data-sz]').forEach((c) =>
    c.addEventListener('click', () => opts.onSelectSize(Number((c as HTMLElement).dataset.sz) as 0 | 1 | 2 | 3))
  );
  el.querySelectorAll('[data-len]').forEach((b) =>
    b.addEventListener('click', () => opts.onSelectLength(Number((b as HTMLElement).dataset.len)))
  );
  el.querySelectorAll('[data-diff]').forEach((b) =>
    b.addEventListener('click', () => opts.onSelectDifficulty((b as HTMLElement).dataset.diff as ArenaDifficulty))
  );
  el.querySelector('[data-act="start"]')!.addEventListener('click', opts.onStart);
  el.querySelector('[data-act="back"]')!.addEventListener('click', opts.onBack);

  return el;
}

export function buildArenaResultsEl(opts: {
  result: ArenaMatchResult;
  onRematch: () => void;
  onMenu: () => void;
}): HTMLDivElement {
  const el = document.createElement('div');
  el.className = 'screen-overlay';
  const r = opts.result;
  el.innerHTML = `
    <div style="max-width:560px;margin:auto;text-align:center" class="card">
      <div class="screen-title" style="font-size:44px;margin-bottom:8px">${r.won ? '🏆 VICTORY!' : 'MATCH OVER'}</div>
      <div style="font-size:14px;color:var(--text-muted);margin-bottom:18px">${r.overtime ? 'Decided in Golden Goal Overtime!' : 'Final Score'}</div>
      <div style="display:flex;justify-content:center;gap:28px;align-items:center;margin-bottom:22px">
        <div><div style="font-size:12px;color:#38bdf8;font-weight:800">BLUE</div><div style="font-family:var(--font-display);font-size:64px;color:#38bdf8">${r.blueScore}</div></div>
        <div style="font-size:32px;color:var(--text-muted)">—</div>
        <div><div style="font-size:12px;color:#fb923c;font-weight:800">ORANGE</div><div style="font-family:var(--font-display);font-size:64px;color:#fb923c">${r.orangeScore}</div></div>
      </div>
      <div style="display:flex;justify-content:center;gap:20px;margin-bottom:24px;font-size:14px">
        <span>Goals: <strong style="color:var(--accent-gold)">${r.playerGoals}</strong></span>
        <span>Shots: <strong style="color:var(--accent-gold)">${r.playerShots}</strong></span>
      </div>
      <div style="display:flex;justify-content:center;gap:12px">
        <button class="btn btn-primary" data-act="rematch">Rematch ⚽</button>
        <button class="btn" data-act="menu">Main Menu</button>
      </div>
    </div>
  `;
  el.querySelector('[data-act="rematch"]')!.addEventListener('click', opts.onRematch);
  el.querySelector('[data-act="menu"]')!.addEventListener('click', opts.onMenu);
  return el;
}
