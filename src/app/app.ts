import { Component, inject, signal, OnInit, OnDestroy } from '@angular/core';
import { Subject, Subscription } from 'rxjs';
import { SideboardService } from './sideboard.service';
import { ScryfallService } from './scryfall.service';

@Component({
  selector: 'app-root',
  imports: [],
  templateUrl: './app.html',
  styleUrl: './app.scss',
  host: { '[class.dark]': 'darkMode()' },
})
export class App implements OnInit, OnDestroy {
  svc = inject(SideboardService);
  private scryfall = inject(ScryfallService);

  // Dark mode
  darkMode = signal(false);
  toggleDark() {
    this.darkMode.update(v => !v);
    document.body.classList.toggle('dark', this.darkMode());
  }

  exportPdf() {
    window.print();
  }

  // Modal import liste
  showImportModal = signal(false);
  importText = signal('');
  importError = signal('');

  // Modal import matchups
  showMatchupImportModal = signal(false);
  matchupImportText = signal('');
  matchupImportError = signal('');

  // Autocomplétion side
  sideInput$ = new Subject<string>();
  sideSuggestions = signal<string[]>([]);
  showSideSuggestions = signal(false);

  // Autocomplétion main
  mainInput$ = new Subject<string>();
  mainSuggestions = signal<string[]>([]);
  showMainSuggestions = signal(false);

  private sub = new Subscription();

  ngOnInit() {
    this.sub.add(
      this.scryfall.searchStream(this.sideInput$).subscribe(r => {
        this.sideSuggestions.set(r);
        this.showSideSuggestions.set(r.length > 0);
      })
    );
    this.sub.add(
      this.scryfall.searchStream(this.mainInput$).subscribe(r => {
        this.mainSuggestions.set(r);
        this.showMainSuggestions.set(r.length > 0);
      })
    );
  }

  ngOnDestroy() { this.sub.unsubscribe(); }

  // ── Side card ─────────────────────────────────────────────
  onSideInput(event: Event) {
    this.sideInput$.next((event.target as HTMLInputElement).value);
  }
  selectSideSuggestion(name: string, el: HTMLInputElement) {
    el.value = name; this.sideSuggestions.set([]); this.showSideSuggestions.set(false);
  }
  hideSideSuggestions() { setTimeout(() => this.showSideSuggestions.set(false), 150); }

  addSideCard(nameEl: HTMLInputElement, qtyEl: HTMLInputElement) {
    this.svc.addSideCard(nameEl.value, Number(qtyEl.value) || 1);
    nameEl.value = ''; this.sideSuggestions.set([]); this.showSideSuggestions.set(false);
  }

  // ── Main card ─────────────────────────────────────────────
  onMainInput(event: Event) {
    this.mainInput$.next((event.target as HTMLInputElement).value);
  }
  selectMainSuggestion(name: string, el: HTMLInputElement) {
    el.value = name; this.mainSuggestions.set([]); this.showMainSuggestions.set(false);
  }
  hideMainSuggestions() { setTimeout(() => this.showMainSuggestions.set(false), 150); }

  addMainCard(nameEl: HTMLInputElement, qtyEl: HTMLInputElement) {
    this.svc.addMainCard(nameEl.value, Number(qtyEl.value) || 1);
    nameEl.value = ''; this.mainSuggestions.set([]); this.showMainSuggestions.set(false);
  }

  // ── Matchup ───────────────────────────────────────────────
  addMatchup(nameEl: HTMLInputElement) {
    this.svc.addMatchup(nameEl.value);
    nameEl.value = '';
  }

  // ── Cellules ──────────────────────────────────────────────
  onInChange(matchupId: string, cardName: string, event: Event) {
    this.svc.setIn(matchupId, cardName, Number((event.target as HTMLInputElement).value));
  }
  onOutChange(matchupId: string, cardName: string, event: Event) {
    this.svc.setOut(matchupId, cardName, Number((event.target as HTMLInputElement).value));
  }
  inOutDiff(matchupId: string): number {
    return this.svc.totalIn(matchupId) - this.svc.totalOut(matchupId);
  }

  // ── Import de liste ───────────────────────────────────────
  openImport() { this.importText.set(''); this.importError.set(''); this.showImportModal.set(true); }
  closeImport() { this.showImportModal.set(false); }

  // ── Import de matchups ─────────────────────────────────────
  openMatchupImport() { this.matchupImportText.set(''); this.matchupImportError.set(''); this.showMatchupImportModal.set(true); }
  closeMatchupImport() { this.showMatchupImportModal.set(false); }

  onMatchupImportInput(event: Event) {
    this.matchupImportText.set((event.target as HTMLTextAreaElement).value);
  }

  importMatchups() {
    const text = this.matchupImportText();
    const lines = text.split('\n').map(l => l.trim()).filter(l => l.length > 0);
    let parsed = 0;

    for (const line of lines) {
      if (!line) continue;
      this.svc.addMatchup(line);
      parsed++;
    }

    if (parsed === 0) {
      this.matchupImportError.set('Aucun matchup reconnu.');
      return;
    }
    this.showMatchupImportModal.set(false);
  }

  onImportInput(event: Event) {
    this.importText.set((event.target as HTMLTextAreaElement).value);
  }

  importList() {
    const text = this.importText();
    const lines = text.split('\n').map(l => l.trim()).filter(l => l.length > 0);

    // Format 1 (MTGA/MTGO complet) : "4 Card Name (SET) 123" ou "4 Card Name (SET) 123 *F*"
    const mtgaRe = /^(\d+)\s+(.+?)\s+\([A-Z0-9]+\)\s+\d+.*$/i;
    // Format 2 (simple) : "4 Card Name" ou "4x Card Name"
    const simpleRe = /^(\d+)x?\s+(.+?)(?:\s+\*F\*)?$/i;

    const mainCards: { name: string; qty: number }[] = [];
    const sideCards: { name: string; qty: number }[] = [];
    let inSide = false;
    let parsed = 0;

    for (const line of lines) {
      if (/^sideboard[:\s]*/i.test(line)) { inSide = true; continue; }

      let qty = 0;
      let name = '';

      const m1 = line.match(mtgaRe);
      if (m1) {
        qty = parseInt(m1[1]);
        name = m1[2].trim();
      } else {
        const m2 = line.match(simpleRe);
        if (m2) {
          qty = parseInt(m2[1]);
          name = m2[2].trim();
        }
      }

      if (!name || qty < 1) continue;
      if (inSide) sideCards.push({ name, qty });
      else mainCards.push({ name, qty });
      parsed++;
    }

    if (parsed === 0) {
      this.importError.set('Aucune carte reconnue. Formats acceptés : "4 Lightning Bolt" ou "4 Lightning Bolt (M21) 150"');
      return;
    }

    // Réinitialise et charge
    this.svc.clearAll();
    mainCards.forEach(c => this.svc.addMainCard(c.name, c.qty));
    sideCards.forEach(c => this.svc.addSideCard(c.name, c.qty));

    this.showImportModal.set(false);
  }
}
