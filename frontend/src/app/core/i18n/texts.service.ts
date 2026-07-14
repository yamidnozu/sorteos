import { Injectable, signal } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { firstValueFrom } from 'rxjs';

type Dict = Record<string, unknown>;

@Injectable({ providedIn: 'root' })
export class TextsService {
  private dict = signal<Dict>({});
  readonly ready = signal(false);

  constructor(private http: HttpClient) {}

  async load(url = 'assets/i18n/es.json'): Promise<void> {
    const data = (await firstValueFrom(this.http.get<Dict>(url))) as Dict;
    this.dict.set(data);
    this.ready.set(true);
  }

  t(path: string, params?: Record<string, string | number>): string {
    const parts = path.split('.');
    let cur: unknown = this.dict();
    for (const p of parts) {
      if (cur && typeof cur === 'object' && p in (cur as Dict)) {
        cur = (cur as Dict)[p];
      } else {
        return path;
      }
    }
    if (typeof cur !== 'string') return path;
    if (!params) return cur;
    return cur.replace(/\{(\w+)\}/g, (_, k: string) =>
      params[k] !== undefined ? String(params[k]) : `{${k}}`,
    );
  }
}
