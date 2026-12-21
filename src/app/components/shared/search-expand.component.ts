import { Component, ElementRef, input, output, viewChild } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { IconComponent } from './icon.component';

@Component({
  selector: 'app-search-expand',
  standalone: true,
  imports: [FormsModule, IconComponent],
  template: `
    <div
      [class]="
        'relative inline-flex h-10 max-w-full shrink-0 items-center rounded-xl border border-slate-300 bg-white shadow-xs transition focus-within:border-[#8a4057] focus-within:ring-2 focus-within:ring-[#6B1D2F]/15 ' +
        expandedClass()
      "
    >
      <span
        aria-hidden="true"
        class="pointer-events-none flex h-full w-9 shrink-0 items-center justify-center text-slate-500"
      >
        <app-icon name="search" className="h-4 w-4" />
      </span>

      <input
        #inputEl
        type="text"
        [attr.aria-label]="ariaLabel()"
        [placeholder]="placeholder()"
        [ngModel]="value()"
        (ngModelChange)="valueChange.emit($event)"
        class="h-full min-w-0 flex-1 bg-transparent pr-2 text-sm text-slate-900 outline-none placeholder:text-slate-400"
      />

      @if (value()) {
        <button
          type="button"
          aria-label="Clear search"
          title="Clear search"
          (click)="clearSearch()"
          class="mr-1 flex h-7 w-7 shrink-0 cursor-pointer items-center justify-center rounded-lg text-slate-400 transition hover:bg-slate-100 hover:text-slate-700"
        >
          <app-icon name="close" className="h-3.5 w-3.5" />
        </button>
      }
    </div>
  `,
})
export class SearchExpandComponent {
  readonly value = input<string>('');
  readonly placeholder = input<string>('Search...');
  readonly ariaLabel = input<string>('Search');
  readonly expandedClass = input<string>('w-56 sm:w-64');
  readonly valueChange = output<string>();

  readonly inputEl = viewChild<ElementRef<HTMLInputElement>>('inputEl');

  clearSearch(): void {
    this.valueChange.emit('');
    setTimeout(() => this.inputEl()?.nativeElement.focus(), 0);
  }
}
