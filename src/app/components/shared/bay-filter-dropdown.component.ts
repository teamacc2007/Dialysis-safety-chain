import { Component, ElementRef, HostListener, input, output, signal, viewChild } from '@angular/core';
import { BAY_FILTER_OPTIONS, BTN_CLS } from '../../models/dialysis.models';
import { IconComponent } from './icon.component';

@Component({
  selector: 'app-bay-filter-dropdown',
  standalone: true,
  imports: [IconComponent],
  template: `
    <div class="relative shrink-0" #wrap>
      <button
        type="button"
        aria-haspopup="listbox"
        [attr.aria-expanded]="open()"
        (click)="toggle($event)"
        [class]="
          btnCls +
          ' px-3.5 ' +
          buttonClass() +
          (value() !== 'All Bays' ? ' border-[#6B1D2F]! bg-[#f7edf0]! text-[#6B1D2F]' : '')
        "
      >
        <span>{{ value() === 'All Bays' ? 'Bay' : 'Bay · ' + value() }}</span>
        <app-icon
          name="chevron"
          [className]="'h-4 w-4 transition-transform duration-150 ' + (open() ? 'rotate-90' : '-rotate-90')"
        />
      </button>

      @if (open()) {
        <div
          role="listbox"
          aria-label="Filter machines by bay"
          [class]="
            'absolute z-30 mt-2 w-48 overflow-hidden rounded-xl border border-[#e5dfe2] bg-white py-1.5 shadow-[0_12px_28px_-6px_rgba(45,25,34,0.16)] ' +
            (align() === 'right' ? 'right-0' : 'left-0')
          "
        >
          @for (option of options; track option) {
            <button
              type="button"
              role="option"
              [attr.aria-selected]="value() === option"
              (click)="select(option)"
              [class]="
                'flex w-full items-center justify-between gap-2 px-3.5 py-2 text-left text-sm transition-colors cursor-pointer ' +
                (value() === option
                  ? 'bg-[#f7edf0] font-semibold text-[#6B1D2F]'
                  : 'font-medium text-slate-700 hover:bg-[#faf6f7] hover:text-[#6B1D2F]')
              "
            >
              <span>{{ option }}</span>
              @if (value() === option) {
                <app-icon name="check" className="h-4 w-4 text-[#6B1D2F]" />
              }
            </button>
          }
        </div>
      }
    </div>
  `,
})
export class BayFilterDropdownComponent {
  readonly value = input<string>('All Bays');
  readonly align = input<'left' | 'right'>('left');
  readonly buttonClass = input<string>('');
  readonly valueChange = output<string>();

  readonly btnCls = BTN_CLS;
  readonly options = BAY_FILTER_OPTIONS;
  readonly open = signal(false);
  readonly wrap = viewChild<ElementRef<HTMLElement>>('wrap');

  toggle(event: Event): void {
    event.stopPropagation();
    this.open.update(curr => !curr);
  }

  select(option: string): void {
    this.valueChange.emit(option);
    this.open.set(false);
  }

  @HostListener('document:click', ['$event'])
  onDocumentClick(event: Event): void {
    if (!this.open()) return;
    const target = event.target as Node | null;
    if (target && !this.wrap()?.nativeElement.contains(target)) {
      this.open.set(false);
    }
  }

  @HostListener('document:keydown.escape')
  onEscapeKey(): void {
    if (this.open()) {
      this.open.set(false);
    }
  }
}
