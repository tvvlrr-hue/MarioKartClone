import {
  CHARACTERS,
  GLIDERS,
  KARTS,
  Loadout,
  WHEELS,
  computeComboStats,
  getCharacter,
  getGlider,
  getKart,
  getWheel,
  randomLoadout,
} from '../data/roster';

type GarageTab = 'characters' | 'karts' | 'wheels' | 'gliders';

export interface GarageCallbacks {
  onChange: (loadout: Loadout) => void;
  onGliderPreview: (open: boolean) => void;
  onBack: () => void;
  onSound: (kind: 'click' | 'select' | 'back') => void;
}

export class GarageUI {
  public readonly el: HTMLDivElement;
  private tab: GarageTab = 'characters';
  private loadout: Loadout;
  private gliderOpen = false;
  private cb: GarageCallbacks;

  constructor(initial: Loadout, cb: GarageCallbacks) {
    this.loadout = { ...initial };
    this.cb = cb;
    this.el = document.createElement('div');
    this.el.className = 'garage-layout';
    this.render();
  }

  public setLoadout(loadout: Loadout): void {
    this.loadout = { ...loadout };
    this.render();
  }

  private render(): void {
    const ch = getCharacter(this.loadout.characterId);
    const kart = getKart(this.loadout.kartId);
    const wheel = getWheel(this.loadout.wheelId);
    const glider = getGlider(this.loadout.gliderId);
    const stats = computeComboStats(this.loadout);

    let gridHtml = '';
    if (this.tab === 'characters') {
      gridHtml = CHARACTERS.map((c) => {
        const sel = c.id === this.loadout.characterId ? 'selected' : '';
        return `
          <button class="item-card ${sel}" data-kind="char" data-id="${c.id}">
            <div style="display:flex;align-items:center;gap:8px">
              <span style="width:14px;height:14px;border-radius:50%;background:${c.skins[0].primary};border:1px solid #fff;flex-shrink:0"></span>
              <span class="item-card-title">${c.name}</span>
            </div>
            <div class="item-card-sub">${c.weightClass} · ${c.title}</div>
          </button>
        `;
      }).join('');
    } else if (this.tab === 'karts') {
      gridHtml = KARTS.map((k) => {
        const sel = k.id === this.loadout.kartId ? 'selected' : '';
        return `
          <button class="item-card ${sel}" data-kind="kart" data-id="${k.id}">
            <div style="display:flex;align-items:center;gap:8px">
              <span style="width:14px;height:14px;border-radius:4px;background:${k.primary};border:1px solid #fff;flex-shrink:0"></span>
              <span class="item-card-title">${k.name}</span>
            </div>
            <div class="item-card-sub">${k.tagline}</div>
          </button>
        `;
      }).join('');
    } else if (this.tab === 'wheels') {
      gridHtml = WHEELS.map((w) => {
        const sel = w.id === this.loadout.wheelId ? 'selected' : '';
        return `
          <button class="item-card ${sel}" data-kind="wheel" data-id="${w.id}">
            <div style="display:flex;align-items:center;gap:8px">
              <span style="width:14px;height:14px;border-radius:50%;background:${w.rimColor};border:3px solid ${w.tireColor};flex-shrink:0"></span>
              <span class="item-card-title">${w.name}</span>
            </div>
            <div class="item-card-sub">${w.tagline}</div>
          </button>
        `;
      }).join('');
    } else {
      gridHtml = GLIDERS.map((g) => {
        const sel = g.id === this.loadout.gliderId ? 'selected' : '';
        return `
          <button class="item-card ${sel}" data-kind="glider" data-id="${g.id}">
            <div style="display:flex;align-items:center;gap:8px">
              <span style="width:16px;height:10px;border-radius:3px;background:linear-gradient(90deg,${g.primary},${g.secondary});border:1px solid #fff;flex-shrink:0"></span>
              <span class="item-card-title">${g.name}</span>
            </div>
            <div class="item-card-sub">${g.tagline}</div>
          </button>
        `;
      }).join('');
    }

    const skinRowHtml =
      this.tab === 'characters'
        ? `<div style="margin-top:12px">
             <div style="font-size:11px;font-weight:800;color:var(--accent-cyan);text-transform:uppercase;letter-spacing:0.08em">
               ${ch.name} Skins (3 Unique)
             </div>
             <div class="skin-row">
               ${ch.skins
                 .map(
                   (sk, i) => `
                   <button class="skin-btn ${this.loadout.skinIndex === i ? 'selected' : ''}" data-kind="skin" data-idx="${i}">
                     <span class="skin-dot" style="background:linear-gradient(135deg,${sk.primary} 0%,${sk.secondary} 55%,${sk.accent} 100%)"></span>
                     <span>${sk.name.split(' ')[0]}</span>
                   </button>`
                 )
                 .join('')}
             </div>
           </div>`
        : '';

    const statBar = (label: string, val: number) => `
      <div class="stat-row">
        <div class="stat-label"><span>${label}</span><span style="color:var(--accent-gold)">${val.toFixed(1)}</span></div>
        <div class="stat-track"><div class="stat-fill" style="width:${val * 10}%"></div></div>
      </div>
    `;

    this.el.innerHTML = `
      <div class="card" style="display:flex;flex-direction:column;max-height:calc(100vh - 40px)">
        <div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:10px">
          <div class="screen-title" style="font-size:22px">GARAGE</div>
          <button class="btn btn-sm" data-act="random">🎲 Random</button>
        </div>
        <div class="garage-tabs">
          <button class="tab-btn ${this.tab === 'characters' ? 'active' : ''}" data-tab="characters">Leader</button>
          <button class="tab-btn ${this.tab === 'karts' ? 'active' : ''}" data-tab="karts">Vehicle</button>
          <button class="tab-btn ${this.tab === 'wheels' ? 'active' : ''}" data-tab="wheels">Wheels</button>
          <button class="tab-btn ${this.tab === 'gliders' ? 'active' : ''}" data-tab="gliders">Glider</button>
        </div>
        <div class="garage-grid">${gridHtml}</div>
        ${skinRowHtml}
      </div>

      <div class="garage-center">
        <div class="card garage-badge" style="padding:10px 22px;text-align:center">
          <div style="font-family:var(--font-display);font-size:20px;color:var(--accent-gold)">${ch.name} — ${ch.skins[this.loadout.skinIndex].name}</div>
          <div style="font-size:12px;color:var(--text-muted)">${kart.name} · ${wheel.name} · ${glider.name}</div>
        </div>
        <div style="display:flex;gap:10px">
          <button class="btn ${this.gliderOpen ? 'btn-cyan' : ''}" data-act="glider-toggle">
            ${this.gliderOpen ? 'Fold Glider' : 'Preview Glider'}
          </button>
          <button class="btn btn-primary" data-act="back">Done</button>
        </div>
      </div>

      <div class="card" style="align-self:start;margin-top:48px">
        <div style="font-family:var(--font-display);font-size:18px;margin-bottom:12px;color:var(--accent-cyan)">BUILD STATS</div>
        ${statBar('Top Speed', stats.speed)}
        ${statBar('Acceleration', stats.acceleration)}
        ${statBar('Weight', stats.weight)}
        ${statBar('Handling', stats.handling)}
        ${statBar('Traction', stats.traction)}
        ${statBar('Mini-Turbo', stats.miniTurbo)}
        <div style="margin-top:14px;font-size:11px;color:var(--text-muted);line-height:1.45">
          Drag the 3D ride to rotate. Mix &amp; match <strong>10 Historical Leaders × 3 Skins</strong>, <strong>10 Vehicles &amp; Superbike</strong>, <strong>10 Wheels</strong>, and <strong>10 Gliders</strong>!
        </div>
      </div>
    `;

    // Bind events
    this.el.querySelectorAll('[data-tab]').forEach((b) => {
      b.addEventListener('click', () => {
        this.tab = (b as HTMLElement).dataset.tab as GarageTab;
        if (this.tab === 'gliders') {
          this.gliderOpen = true;
          this.cb.onGliderPreview(true);
        }
        this.cb.onSound('click');
        this.render();
      });
    });

    this.el.querySelectorAll('[data-kind="char"]').forEach((b) => {
      b.addEventListener('click', () => {
        this.loadout.characterId = (b as HTMLElement).dataset.id!;
        this.cb.onSound('select');
        this.cb.onChange({ ...this.loadout });
        this.render();
      });
    });

    this.el.querySelectorAll('[data-kind="skin"]').forEach((b) => {
      b.addEventListener('click', () => {
        this.loadout.skinIndex = Number((b as HTMLElement).dataset.idx) as 0 | 1 | 2;
        this.cb.onSound('select');
        this.cb.onChange({ ...this.loadout });
        this.render();
      });
    });

    this.el.querySelectorAll('[data-kind="kart"]').forEach((b) => {
      b.addEventListener('click', () => {
        this.loadout.kartId = (b as HTMLElement).dataset.id!;
        this.cb.onSound('select');
        this.cb.onChange({ ...this.loadout });
        this.render();
      });
    });

    this.el.querySelectorAll('[data-kind="wheel"]').forEach((b) => {
      b.addEventListener('click', () => {
        this.loadout.wheelId = (b as HTMLElement).dataset.id!;
        this.cb.onSound('select');
        this.cb.onChange({ ...this.loadout });
        this.render();
      });
    });

    this.el.querySelectorAll('[data-kind="glider"]').forEach((b) => {
      b.addEventListener('click', () => {
        this.loadout.gliderId = (b as HTMLElement).dataset.id!;
        this.gliderOpen = true;
        this.cb.onGliderPreview(true);
        this.cb.onSound('select');
        this.cb.onChange({ ...this.loadout });
        this.render();
      });
    });

    this.el.querySelector('[data-act="glider-toggle"]')?.addEventListener('click', () => {
      this.gliderOpen = !this.gliderOpen;
      this.cb.onGliderPreview(this.gliderOpen);
      this.cb.onSound('click');
      this.render();
    });

    this.el.querySelector('[data-act="random"]')?.addEventListener('click', () => {
      this.loadout = randomLoadout();
      this.cb.onSound('select');
      this.cb.onChange({ ...this.loadout });
      this.render();
    });

    this.el.querySelector('[data-act="back"]')?.addEventListener('click', () => {
      this.gliderOpen = false;
      this.cb.onGliderPreview(false);
      this.cb.onSound('back');
      this.cb.onBack();
    });
  }
}
