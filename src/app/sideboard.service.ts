import { Injectable, signal, computed } from '@angular/core';
import { SideCard, Matchup, Plans, GameMode } from './models';

const STORAGE_KEY = 'mtg-sideboard';

export const MATCHUP_COLORS = [
  '#9e9e9e', // gris (défaut)
  '#4caf50', // vert
  '#2196f3', // bleu
  '#ff9800', // orange
  '#f44336', // rouge
  '#e91e63', // rose
  '#00bcd4', // cyan
  '#9c27b0', // violet
];

@Injectable({ providedIn: 'root' })
export class SideboardService {

  // Cartes du sideboard (IN)
  sideCards = signal<SideCard[]>([
    { name: 'Leyline of the Void', quantity: 4 },
    { name: 'Surgical Extraction', quantity: 2 },
    { name: 'Damping Sphere', quantity: 2 },
    { name: 'Alpine Moon', quantity: 1 },
    { name: 'Torpor Orb', quantity: 2 },
    { name: 'Dress Down', quantity: 2 },
    { name: 'Force of Negation', quantity: 2 },
  ]);

  // Cartes du deck principal (OUT)
  mainCards = signal<SideCard[]>([]);

  matchups = signal<Matchup[]>([
    { id: '1', name: 'Burn', colorIndex: 1 },
    { id: '2', name: 'Tron', colorIndex: 4 },
    { id: '3', name: 'Murktide', colorIndex: 2 },
    { id: '4', name: 'Living End', colorIndex: 1 },
    { id: '5', name: 'Hammer Time', colorIndex: 0 },
  ]);

  mode = signal<GameMode>('play');
  plans = signal<Plans>(this.loadPlans());

  totalSideCards = computed(() =>
    this.sideCards().reduce((sum, c) => sum + c.quantity, 0)
  );

  toggleMode() {
    this.mode.update(m => (m === 'play' ? 'draw' : 'play'));
  }

  clearAll() {
    this.sideCards.set([]);
    this.mainCards.set([]);
    this.plans.set({ play: {}, draw: {} });
    this.savePlans();
  }

  // ── Couleur matchup ──────────────────────────────────────────
  getColor(colorIndex: number): string {
    return MATCHUP_COLORS[colorIndex % MATCHUP_COLORS.length];
  }

  cycleColor(id: string) {
    this.matchups.update(ms => ms.map(m =>
      m.id === id ? { ...m, colorIndex: (m.colorIndex + 1) % MATCHUP_COLORS.length } : m
    ));
  }

  // ── Side cards ──────────────────────────────────────────────
  addSideCard(name: string, quantity: number) {
    if (!name.trim() || this.sideCards().some(c => c.name === name)) return;
    this.sideCards.update(cards => [...cards, { name: name.trim(), quantity }]);
  }

  removeSideCard(name: string) {
    this.sideCards.update(cards => cards.filter(c => c.name !== name));
    this.plans.update(plans => {
      const clean = (plan: any) => {
        const next = { ...plan };
        Object.keys(next).forEach(mid => {
          next[mid] = { ...next[mid], in: { ...next[mid].in } };
          delete next[mid].in[name];
        });
        return next;
      };
      return { play: clean(plans.play), draw: clean(plans.draw) };
    });
    this.savePlans();
  }

  // ── Main deck cards ──────────────────────────────────────────
  addMainCard(name: string, quantity: number) {
    if (!name.trim() || this.mainCards().some(c => c.name === name)) return;
    this.mainCards.update(cards => [...cards, { name: name.trim(), quantity }]);
  }

  removeMainCard(name: string) {
    this.mainCards.update(cards => cards.filter(c => c.name !== name));
    this.plans.update(plans => {
      const clean = (plan: any) => {
        const next = { ...plan };
        Object.keys(next).forEach(mid => {
          next[mid] = { ...next[mid], out: { ...next[mid].out } };
          delete next[mid].out[name];
        });
        return next;
      };
      return { play: clean(plans.play), draw: clean(plans.draw) };
    });
    this.savePlans();
  }

  // ── Matchups ─────────────────────────────────────────────────
  addMatchup(name: string) {
    if (!name.trim()) return;
    const id = Date.now().toString();
    this.matchups.update(m => [...m, { id, name: name.trim(), colorIndex: 0 }]);
  }

  removeMatchup(id: string) {
    this.matchups.update(m => m.filter(x => x.id !== id));
    this.plans.update(plans => {
      const remove = (plan: any) => { const next = { ...plan }; delete next[id]; return next; };
      return { play: remove(plans.play), draw: remove(plans.draw) };
    });
    this.savePlans();
  }

  // ── Plan IN/OUT ──────────────────────────────────────────────
  private getEntry(matchupId: string) {
    const m = this.mode();
    return this.plans()[m][matchupId] ?? { in: {}, out: {} };
  }

  setIn(matchupId: string, cardName: string, value: number) {
    const m = this.mode();
    this.plans.update(plans => ({
      ...plans,
      [m]: {
        ...plans[m],
        [matchupId]: {
          ...this.getEntry(matchupId),
          in: { ...this.getEntry(matchupId).in, [cardName]: value },
        },
      },
    }));
    this.savePlans();
  }

  setOut(matchupId: string, cardName: string, value: number) {
    const m = this.mode();
    this.plans.update(plans => ({
      ...plans,
      [m]: {
        ...plans[m],
        [matchupId]: {
          ...this.getEntry(matchupId),
          out: { ...this.getEntry(matchupId).out, [cardName]: value },
        },
      },
    }));
    this.savePlans();
  }

  getIn(matchupId: string, cardName: string): number {
    return this.plans()[this.mode()][matchupId]?.in?.[cardName] ?? 0;
  }

  getOut(matchupId: string, cardName: string): number {
    return this.plans()[this.mode()][matchupId]?.out?.[cardName] ?? 0;
  }

  totalIn(matchupId: string): number {
    const ins = this.plans()[this.mode()][matchupId]?.in ?? {};
    return Object.values(ins).reduce((s, v) => s + v, 0);
  }

  totalOut(matchupId: string): number {
    const outs = this.plans()[this.mode()][matchupId]?.out ?? {};
    return Object.values(outs).reduce((s, v) => s + v, 0);
  }

  private savePlans() {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(this.plans()));
  }

  private loadPlans(): Plans {
    try {
      return JSON.parse(localStorage.getItem(STORAGE_KEY) ?? '{}') as Plans;
    } catch {
      return { play: {}, draw: {} };
    }
  }
}
