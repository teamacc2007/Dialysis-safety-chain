import { Component, input, output } from '@angular/core';
import { BTN_CLS, GREEN_CLS, PANEL_CLS, PRIMARY_CLS } from '../../models/dialysis.models';
import { IconComponent } from './icon.component';

export const INVALID_FIELD_CLS =
  ' border-red-500! bg-red-50! text-red-950 focus:border-red-600! focus:ring-red-500/20!';

export const ICON_ADD_BTN_CLS = `${BTN_CLS} w-11 px-0!`;

export const ICON_REMOVE_BTN_CLS =
  'inline-flex h-9 w-9 items-center justify-center rounded-lg border border-red-200 bg-red-50 text-red-700 transition hover:border-red-300 hover:bg-red-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red-600 cursor-pointer';

export function isBlankValue(val: unknown): boolean {
  return String(val ?? '').trim().length === 0;
}

export function getSplitPart(raw: string | undefined | null, index: number): string {
  const text = String(raw ?? '');
  if (!text) return '';
  if (!text.includes(' / ')) return index === 0 ? text : '';
  return text.split(' / ')[index] ?? '';
}

export function setSplitPart(raw: string | undefined | null, index: number, value: string, total: number): string {
  const existing = String(raw ?? '');
  const parts = existing.includes(' / ')
    ? existing.split(' / ').slice(0, total)
    : Array.from({ length: total }, (_, i) => (i === 0 ? existing : ''));
  while (parts.length < total) parts.push('');
  parts[index] = value.replace(/\s*\/\s*/g, ', ');
  if (parts.every(p => !p.trim())) return '';
  return parts.join(' / ');
}

export function scrollToStepTop(host: HTMLElement | null | undefined): void {
  if (!host) return;
  setTimeout(() => {
    const target = host.querySelector<HTMLElement>('[data-step-top="true"]') || host;
    target.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }, 0);
}

export function focusFirstInvalidField(host: HTMLElement | null | undefined): void {
  if (!host) return;
  setTimeout(() => {
    const invalid = host.querySelector<HTMLElement>('[data-invalid="true"]');
    if (!invalid) return;
    invalid.scrollIntoView({ behavior: 'smooth', block: 'center' });
    const focusable = invalid.matches('input, textarea, select, button')
      ? invalid
      : invalid.querySelector<HTMLElement>('input, textarea, select, button');
    focusable?.focus({ preventScroll: true });
  }, 0);
}

@Component({
  selector: 'app-form-step-bar',
  standalone: true,
  imports: [IconComponent],
  template: `
    <section [class]="panelCls + ' flex flex-wrap items-center justify-between gap-3 p-4'">
      <div>
        @if (!isFirst()) {
          <button type="button" [class]="btnCls" (click)="previous.emit()">
            <app-icon name="chevron" className="h-4 w-4" />Back
          </button>
        }
      </div>

      <div class="flex flex-wrap items-center justify-end gap-2">
        @if (!frozen()) {
          <button type="button" [class]="btnCls" (click)="saveDraft.emit()">
            <app-icon name="check" className="h-4 w-4" />Save
          </button>
          @if (isLast()) {
            <button type="button" [class]="greenCls" (click)="submitForm.emit()">
              <app-icon name="lock" className="h-4 w-4" />Submit
            </button>
          } @else {
            <button type="button" [class]="primaryCls" (click)="saveAndProceed.emit()">
              Next<app-icon name="arrow" className="h-4 w-4" />
            </button>
          }
        } @else if (!isLast()) {
          <button type="button" [class]="btnCls" (click)="nextFrozen.emit()">
            Next<app-icon name="arrow" className="h-4 w-4" />
          </button>
        }
      </div>
    </section>
  `,
})
export class FormStepBarComponent {
  readonly isFirst = input.required<boolean>();
  readonly isLast = input.required<boolean>();
  readonly frozen = input.required<boolean>();

  readonly previous = output<void>();
  readonly nextFrozen = output<void>();
  readonly saveDraft = output<void>();
  readonly saveAndProceed = output<void>();
  readonly submitForm = output<void>();

  readonly btnCls = BTN_CLS;
  readonly primaryCls = PRIMARY_CLS;
  readonly greenCls = GREEN_CLS;
  readonly panelCls = PANEL_CLS;
}
