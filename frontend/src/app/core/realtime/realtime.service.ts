import { Injectable, signal, OnDestroy } from '@angular/core';
import { environment } from '../../../environments/environment';

export type SseStatus = 'idle' | 'connecting' | 'open' | 'error' | 'closed';

@Injectable({ providedIn: 'root' })
export class RealtimeService implements OnDestroy {
  readonly status = signal<SseStatus>('idle');
  readonly lastEvent = signal<string>('');
  private es: EventSource | null = null;

  connect(url = environment.sseUrl): void {
    this.disconnect();
    this.status.set('connecting');
    this.es = new EventSource(url);

    this.es.onopen = () => this.status.set('open');
    this.es.onerror = () => {
      this.status.set('error');
    };

    // event: connected | ping | ...
    const handle = (type: string) => (ev: MessageEvent) => {
      this.lastEvent.set(`${type} · ${ev.data}`);
      if (this.status() !== 'open') this.status.set('open');
    };

    this.es.addEventListener('connected', handle('connected'));
    this.es.addEventListener('ping', handle('ping'));
    this.es.onmessage = handle('message');
  }

  disconnect(): void {
    this.es?.close();
    this.es = null;
    if (this.status() !== 'idle') this.status.set('closed');
  }

  ngOnDestroy(): void {
    this.disconnect();
  }
}
