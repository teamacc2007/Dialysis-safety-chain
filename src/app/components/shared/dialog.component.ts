import { Component, HostListener, input, output } from '@angular/core';
import { BTN_CLS } from '../../models/dialysis.models';
import { DecorativeWavesComponent } from './decorative-waves.component';
import { IconComponent } from './icon.component';

@Component({
  selector: 'app-dialog',
  standalone: true,
  imports: [IconComponent, DecorativeWavesComponent],
  template: `
    <div
      class="fixed inset-0 z-50 flex bg-[#24101b]/45 backdrop-blur-sm"
      [class.justify-end]="slideOver()"
      [class.items-center]="!slideOver() && !drawer()"
      [class.justify-center]="!slideOver() && !drawer()"
      [class.p-4]="!slideOver() && !drawer()"
      (click)="close.emit()"
    >
      <div
        role="dialog"
        aria-modal="true"
        (click)="$event.stopPropagation()"
        [class]="panelClass()"
      >
        @if (drawer()) {
          <app-decorative-waves [sidebar]="true" />
        }
        <div class="mb-6 flex items-center justify-between gap-3 border-b border-slate-100 pb-4">
          <h2 class="text-lg font-semibold">{{ title() }}</h2>
          <button
            type="button"
            aria-label="Close dialog"
            [class]="btnCls + ' px-3 text-slate-800'"
            (click)="close.emit()"
          >
            <app-icon name="close" />
          </button>
        </div>
        <ng-content />
      </div>
    </div>
  `,
})
export class DialogComponent {
  readonly title = input.required<string>();
  readonly drawer = input<boolean>(false);
  readonly wide = input<boolean>(false);
  readonly slideOver = input<boolean>(false);
  readonly close = output<void>();
  readonly btnCls = BTN_CLS;

  @HostListener('document:keydown.escape')
  onEscape(): void {
    this.close.emit();
  }

  panelClass(): string {
    if (this.slideOver()) {
      return `h-full w-full overflow-y-auto bg-white p-5 shadow-xl ${this.wide() ? 'max-w-2xl' : 'max-w-md'}`;
    }
    if (this.drawer()) {
      return 'relative isolate flex h-full w-[280px] flex-col overflow-hidden bg-[#6B1D2F] bg-linear-to-b from-[#74243a] to-[#471423] p-4 text-white shadow-elevated';
    }
    return `max-h-[92vh] w-full overflow-y-auto rounded-3xl border border-white/80 bg-[#fffefe] p-5 shadow-elevated md:p-7 ${this.wide() ? 'max-w-6xl' : 'max-w-xl'}`;
  }
}
