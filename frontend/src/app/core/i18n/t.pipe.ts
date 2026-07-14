import { Pipe, PipeTransform, inject } from '@angular/core';
import { TextsService } from './texts.service';

@Pipe({ name: 't', pure: false })
export class TPipe implements PipeTransform {
  private texts = inject(TextsService);

  transform(key: string, params?: Record<string, string | number>): string {
    return this.texts.t(key, params);
  }
}
