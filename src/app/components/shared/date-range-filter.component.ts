import { Component, ElementRef, HostListener, computed, inject, input, model, signal } from '@angular/core';
import { Booking, ClinicalRecord, localDateKey } from '../../models/dialysis.models';
import { IconComponent } from './icon.component';

function isoToDDMMYYYY(iso: string): string {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(iso)) return '';
  const [y, m, d] = iso.split('-');
  return `${d}/${m}/${y}`;
}

function parseDDMMYYYYToIso(raw: string): string | null {
  const m = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(raw.trim());
  if (!m) return null;
  const day = Number(m[1]);
  const month = Number(m[2]);
  const year = Number(m[3]);
  if (month < 1 || month > 12 || day < 1 || day > 31 || year < 1900 || year > 2100) return null;
  const dt = new Date(year, month - 1, day);
  if (dt.getFullYear() !== year || dt.getMonth() !== month - 1 || dt.getDate() !== day) return null;
  return `${String(year).padStart(4, '0')}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
}

export function patientDateKeys(patient: ClinicalRecord, bookings: Booking[]): string[] {
  const keys = new Set<string>();
  const addIso = (raw?: string | null) => {
    if (!raw) return;
    const iso = /^(\d{4}-\d{2}-\d{2})/.exec(raw);
    if (iso) {
      keys.add(iso[1]);
      return;
    }
    const compact = /(\d{4})(\d{2})(\d{2})/.exec(raw);
    if (compact) {
      const y = Number(compact[1]);
      const m = Number(compact[2]);
      const d = Number(compact[3]);
      if (y >= 2020 && y <= 2100 && m >= 1 && m <= 12 && d >= 1 && d <= 31) {
        keys.add(`${compact[1]}-${compact[2]}-${compact[3]}`);
      }
    }
  };

  addIso(patient.scheduledAt);
  addIso(patient.intakeAt);
  addIso(patient.requestedAt);
  addIso(patient.completedAt);
  addIso(patient.schedule);
  addIso(patient.sessionId);

  const nameLower = patient.name.trim().toLowerCase();
  for (const b of bookings) {
    if (
      (patient.sessionId && b.id === patient.sessionId) ||
      (b.patient && b.patient.trim().toLowerCase() === nameLower)
    ) {
      addIso(b.date);
    }
  }
  return Array.from(keys);
}

export function matchesPatientDateRange(
  patient: ClinicalRecord,
  bookings: Booking[],
  fromIso: string,
  toIso: string
): boolean {
  if (!fromIso) return true;
  const dates = patientDateKeys(patient, bookings);
  if (!dates.length) return false;
  if (!toIso) {
    return dates.includes(fromIso);
  }
  const start = fromIso <= toIso ? fromIso : toIso;
  const end = fromIso <= toIso ? toIso : fromIso;
  return dates.some(d => d >= start && d <= end);
}

@Component({
  selector: 'app-date-range-filter',
  standalone: true,
  imports: [IconComponent],
  template: `
    <div class="relative inline-flex flex-wrap items-center gap-2">
      <!-- FROM -->
      <div
        [class]="
          'group flex h-10 items-center rounded-xl border bg-white pl-3 pr-1 transition ' +
          (activeField() === 'from' && open()
            ? 'border-[#6B1D2F] ring-2 ring-[#6B1D2F]/15'
            : 'border-slate-200 hover:border-[#cfaeba]')
        "
      >
        <span class="mr-2 text-[10px] font-bold uppercase tracking-wider text-slate-400">From</span>
        <input
          type="text"
          inputmode="numeric"
          maxlength="10"
          aria-label="From date (dd/mm/yyyy)"
          [value]="fromDisplay()"
          (input)="onManualInput('from', $any($event.target).value)"
          (blur)="onManualBlur('from')"
          placeholder="dd/mm/yyyy"
          class="w-24 bg-transparent font-mono text-xs font-semibold text-slate-800 outline-none placeholder:font-sans placeholder:font-normal placeholder:text-slate-400"
        />
        <button
          type="button"
          aria-label="Open From calendar"
          (click)="toggleCalendar('from')"
          class="flex h-8 w-8 items-center justify-center rounded-lg text-[#6B1D2F] transition hover:bg-[#faf0f3] cursor-pointer"
        >
          <app-icon name="calendar" className="h-4 w-4" />
        </button>
      </div>

      <span aria-hidden="true" class="text-xs font-bold text-slate-300">→</span>

      <!-- TO -->
      <div
        [class]="
          'group flex h-10 items-center rounded-xl border pl-3 pr-1 transition ' +
          (!from()
            ? 'border-slate-200 bg-slate-50/80 opacity-60'
            : activeField() === 'to' && open()
              ? 'border-[#6B1D2F] bg-white ring-2 ring-[#6B1D2F]/15'
              : 'border-slate-200 bg-white hover:border-[#cfaeba]')
        "
      >
        <span class="mr-2 text-[10px] font-bold uppercase tracking-wider text-slate-400">To</span>
        <input
          type="text"
          inputmode="numeric"
          maxlength="10"
          aria-label="To date (dd/mm/yyyy)"
          [disabled]="!from()"
          [value]="toDisplay()"
          (input)="onManualInput('to', $any($event.target).value)"
          (blur)="onManualBlur('to')"
          placeholder="dd/mm/yyyy"
          class="w-24 bg-transparent font-mono text-xs font-semibold text-slate-800 outline-none placeholder:font-sans placeholder:font-normal placeholder:text-slate-400 disabled:cursor-not-allowed"
        />
        <button
          type="button"
          aria-label="Open To calendar"
          [disabled]="!from()"
          (click)="toggleCalendar('to')"
          class="flex h-8 w-8 items-center justify-center rounded-lg text-[#6B1D2F] transition hover:bg-[#faf0f3] disabled:cursor-not-allowed disabled:opacity-40 cursor-pointer"
        >
          <app-icon name="calendar" className="h-4 w-4" />
        </button>
      </div>

      @if (from() || to()) {
        <button
          type="button"
          aria-label="Clear date range"
          title="Clear dates"
          (click)="clear()"
          class="inline-flex h-8 w-8 items-center justify-center rounded-full border border-slate-200 bg-white text-slate-500 transition hover:border-red-200 hover:bg-red-50 hover:text-red-700 cursor-pointer"
        >
          <app-icon name="close" className="h-3.5 w-3.5" />
        </button>
      }

      <!-- UNIQUE CUSTOM FLOATING CALENDAR POPOVER -->
      @if (open()) {
        <div
          role="dialog"
          aria-label="Select date"
          class="absolute right-0 top-12 z-40 w-[296px] overflow-hidden rounded-2xl border border-[#e5d2da] bg-white shadow-[0_20px_50px_-14px_rgba(70,20,36,0.28)]"
        >
          <!-- Header -->
          <div class="bg-linear-to-r from-[#7b233a] to-[#561626] px-4 py-3 text-white">
            <div class="flex items-center justify-between gap-2">
              <button
                type="button"
                aria-label="Previous month"
                (click)="shiftMonth(-1)"
                class="flex h-8 w-8 items-center justify-center rounded-full bg-white/15 text-white transition hover:bg-white/25 cursor-pointer"
              >
                <app-icon name="chevron" className="h-4 w-4" />
              </button>
              <div class="text-center">
                <p class="text-sm font-bold tracking-tight">{{ monthTitle() }}</p>
                <p class="mt-0.5 text-[10px] font-semibold uppercase tracking-widest text-rose-100">
                  Select {{ activeField() === 'from' ? 'From' : 'To' }} Date
                </p>
              </div>
              <button
                type="button"
                aria-label="Next month"
                (click)="shiftMonth(1)"
                class="flex h-8 w-8 items-center justify-center rounded-full bg-white/15 text-white transition hover:bg-white/25 cursor-pointer"
              >
                <app-icon name="chevron" className="h-4 w-4 rotate-180" />
              </button>
            </div>
          </div>

          <!-- Weekdays -->
          <div class="grid grid-cols-7 gap-0.5 bg-[#fcf7f9] px-3 py-2 text-center text-[10px] font-bold uppercase tracking-wider text-slate-500">
            @for (d of weekdays; track d) {
              <span>{{ d }}</span>
            }
          </div>

          <!-- Day Grid -->
          <div class="grid grid-cols-7 gap-y-1 px-3 py-2.5">
            @for (cell of calendarCells(); track cell.iso || 'b-' + $index) {
              @if (!cell.day) {
                <span></span>
              } @else {
                <button
                  type="button"
                  (click)="pickDay(cell.iso)"
                  [class]="dayCellClass(cell.iso)"
                >
                  {{ cell.day }}
                </button>
              }
            }
          </div>

          <!-- Footer -->
          <div class="flex items-center justify-between border-t border-slate-100 bg-[#faf7f8] px-3 py-2">
            <button
              type="button"
              (click)="pickToday()"
              class="rounded-lg px-2.5 py-1 text-xs font-semibold text-[#6B1D2F] transition hover:bg-[#f1e1e7] cursor-pointer"
            >
              Today
            </button>
            <div class="flex items-center gap-1">
              <button
                type="button"
                (click)="clear()"
                class="rounded-lg px-2.5 py-1 text-xs font-medium text-slate-600 transition hover:bg-slate-200/70 cursor-pointer"
              >
                Clear
              </button>
              <button
                type="button"
                (click)="open.set(false)"
                class="rounded-lg bg-[#6B1D2F] px-3 py-1 text-xs font-semibold text-white transition hover:bg-[#521524] cursor-pointer"
              >
                Done
              </button>
            </div>
          </div>
        </div>
      }
    </div>
  `,
})
export class DateRangeFilterComponent {
  private readonly host = inject(ElementRef<HTMLElement>);

  readonly from = model<string>('');
  readonly to = model<string>('');

  readonly open = signal(false);
  readonly activeField = signal<'from' | 'to'>('from');
  readonly viewMonth = signal(new Date(new Date().getFullYear(), new Date().getMonth(), 1));
  readonly fromText = signal('');
  readonly toText = signal('');
  readonly todayIso = localDateKey(new Date());
  readonly weekdays = ['Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa', 'Su'];

  readonly fromDisplay = computed(() => this.fromText() || isoToDDMMYYYY(this.from()));
  readonly toDisplay = computed(() => this.toText() || isoToDDMMYYYY(this.to()));

  readonly monthTitle = computed(() =>
    this.viewMonth().toLocaleDateString('en-US', { month: 'long', year: 'numeric' })
  );

  readonly calendarCells = computed<{ day: number; iso: string }[]>(() => {
    const m = this.viewMonth();
    const year = m.getFullYear();
    const month = m.getMonth();
    const firstDay = new Date(year, month, 1).getDay();
    const leadBlanks = (firstDay + 6) % 7;
    const daysInMonth = new Date(year, month + 1, 0).getDate();
    const cells: { day: number; iso: string }[] = [];
    for (let i = 0; i < leadBlanks; i++) cells.push({ day: 0, iso: '' });
    for (let d = 1; d <= daysInMonth; d++) {
      const iso = `${year}-${String(month + 1).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
      cells.push({ day: d, iso });
    }
    return cells;
  });

  @HostListener('document:click', ['$event'])
  onDocumentClick(event: MouseEvent): void {
    if (!this.open()) return;
    if (!this.host.nativeElement.contains(event.target as Node)) {
      this.open.set(false);
    }
  }

  toggleCalendar(field: 'from' | 'to'): void {
    if (field === 'to' && !this.from()) return;
    if (this.open() && this.activeField() === field) {
      this.open.set(false);
      return;
    }
    this.activeField.set(field);
    const seed = field === 'from' ? this.from() : this.to() || this.from();
    if (/^\d{4}-\d{2}-\d{2}$/.test(seed)) {
      const [y, mo] = seed.split('-').map(Number);
      this.viewMonth.set(new Date(y, mo - 1, 1));
    }
    this.open.set(true);
  }

  shiftMonth(delta: number): void {
    const m = this.viewMonth();
    this.viewMonth.set(new Date(m.getFullYear(), m.getMonth() + delta, 1));
  }

  pickDay(iso: string): void {
    if (this.activeField() === 'from') {
      this.from.set(iso);
      this.fromText.set(isoToDDMMYYYY(iso));
      if (this.to() && this.to() < iso) {
        this.to.set('');
        this.toText.set('');
      }
      this.open.set(false);
    } else {
      if (this.from() && iso < this.from()) {
        const prevFrom = this.from();
        this.from.set(iso);
        this.fromText.set(isoToDDMMYYYY(iso));
        this.to.set(prevFrom);
        this.toText.set(isoToDDMMYYYY(prevFrom));
      } else {
        this.to.set(iso);
        this.toText.set(isoToDDMMYYYY(iso));
      }
      this.open.set(false);
    }
  }

  pickToday(): void {
    this.pickDay(this.todayIso);
  }

  clear(): void {
    this.from.set('');
    this.to.set('');
    this.fromText.set('');
    this.toText.set('');
    this.open.set(false);
  }

  onManualInput(field: 'from' | 'to', raw: string): void {
    const digits = raw.replace(/\D/g, '').slice(0, 8);
    let formatted = digits;
    if (digits.length > 4) {
      formatted = `${digits.slice(0, 2)}/${digits.slice(2, 4)}/${digits.slice(4)}`;
    } else if (digits.length > 2) {
      formatted = `${digits.slice(0, 2)}/${digits.slice(2)}`;
    }
    if (field === 'from') {
      this.fromText.set(formatted);
      if (!digits) {
        this.from.set('');
        this.to.set('');
        this.toText.set('');
        return;
      }
      const parsed = parseDDMMYYYYToIso(formatted);
      if (parsed) {
        this.from.set(parsed);
        if (this.to() && this.to() < parsed) {
          this.to.set('');
          this.toText.set('');
        }
      }
    } else {
      this.toText.set(formatted);
      if (!digits) {
        this.to.set('');
        return;
      }
      const parsed = parseDDMMYYYYToIso(formatted);
      if (parsed) this.to.set(parsed);
    }
  }

  onManualBlur(field: 'from' | 'to'): void {
    if (field === 'from') {
      const parsed = parseDDMMYYYYToIso(this.fromText());
      if (!parsed && this.fromText()) {
        this.fromText.set(isoToDDMMYYYY(this.from()));
      }
    } else {
      const parsed = parseDDMMYYYYToIso(this.toText());
      if (!parsed && this.toText()) {
        this.toText.set(isoToDDMMYYYY(this.to()));
      }
    }
  }

  dayCellClass(iso: string): string {
    const f = this.from();
    const t = this.to();
    const isStart = Boolean(f && iso === f);
    const isEnd = Boolean(t && iso === t);
    const inRange = Boolean(f && t && iso > f && iso < t);
    const isToday = iso === this.todayIso;

    if (isStart || isEnd) {
      return 'mx-auto flex h-8 w-8 items-center justify-center rounded-full bg-[#6B1D2F] text-xs font-bold text-white shadow-sm cursor-pointer';
    }
    if (inRange) {
      return 'flex h-8 w-full items-center justify-center bg-[#f6e7ed] text-xs font-semibold text-[#6B1D2F] hover:bg-[#edd4df] cursor-pointer';
    }
    if (isToday) {
      return 'mx-auto flex h-8 w-8 items-center justify-center rounded-full border border-[#6B1D2F] text-xs font-bold text-[#6B1D2F] hover:bg-[#faf0f3] cursor-pointer';
    }
    return 'mx-auto flex h-8 w-8 items-center justify-center rounded-full text-xs font-medium text-slate-700 transition hover:bg-[#faf0f3] hover:text-[#6B1D2F] cursor-pointer';
  }
}
