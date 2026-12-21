import { Component, input } from '@angular/core';
import { Status, TONES, machinePoolName, machineStatusLabel } from '../../models/dialysis.models';

@Component({
  selector: 'app-badge',
  standalone: true,
  template: `
    <span
      [class]="
        'inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-semibold shadow-[0_1px_2px_rgba(30,20,25,0.03)] ' +
        toneClass()
      "
    >
      <span class="h-1.5 w-1.5 shrink-0 rounded-full bg-current"></span>
      {{ label() }}
    </span>
  `,
})
export class BadgeComponent {
  readonly status = input.required<Status>();
  readonly machine = input<boolean>(true);
  toneClass = () => TONES[this.status()];
  label = () => (this.machine() ? machineStatusLabel(this.status()) : this.status());
}

@Component({
  selector: 'app-clinical-status',
  standalone: true,
  template: `
    <span
      [class]="
        'inline-flex max-w-full justify-center rounded-full border px-3 py-1.5 text-center text-xs font-semibold shadow-[0_1px_2px_rgba(30,20,25,0.03)] ' +
        toneClass()
      "
    >
      {{ displayText() }}
    </span>
  `,
})
export class ClinicalStatusComponent {
  readonly status = input.required<string>();
  toneClass = () =>
    this.status() === 'Cancelled'
      ? 'bg-red-50 text-red-800 border-red-200'
      : this.status() === 'Awaiting Reports'
        ? 'bg-amber-50 text-amber-900 border-amber-200'
        : this.status() === 'New Consultation'
          ? 'bg-blue-50 text-blue-800 border-blue-200'
          : 'bg-emerald-50 text-emerald-800 border-emerald-200';
  displayText = () => machinePoolName(this.status());
}
