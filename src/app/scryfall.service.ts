import { Injectable, inject } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable, of } from 'rxjs';
import { debounceTime, distinctUntilChanged, switchMap, catchError, map } from 'rxjs/operators';
import { Subject } from 'rxjs';

@Injectable({ providedIn: 'root' })
export class ScryfallService {
  private http = inject(HttpClient);

  autocomplete(query: string): Observable<string[]> {
    if (query.length < 2) return of([]);
    return this.http
      .get<{ data: string[] }>(`https://api.scryfall.com/cards/autocomplete?q=${encodeURIComponent(query)}&include_extras=false`)
      .pipe(
        map(res => res.data.slice(0, 8)),
        catchError(() => of([]))
      );
  }

  searchStream(input$: Observable<string>): Observable<string[]> {
    return input$.pipe(
      debounceTime(250),
      distinctUntilChanged(),
      switchMap(q => this.autocomplete(q))
    );
  }
}
