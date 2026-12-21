import { Component, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import {
  BTN_CLS,
  CLINICAL_SHIFTS,
  ClinicalRecord,
  INPUT_CLS,
  MACHINE_GROUP_NAMES,
  Machine,
  PANEL_CLS,
  ShiftCode,
  Status,
  TOGGLE_BTN_ACTIVE_CLS,
  TOGGLE_BTN_IDLE_CLS,
  TOGGLE_GROUP_CLS,
  machineBayGroup,
  machinePoolName,
  machineStatusGroup,
} from '../../models/dialysis.models';
import { DialysisStateService } from '../../services/dialysis-state.service';
import { BadgeComponent } from '../shared/badge.component';
import { BayFilterDropdownComponent } from '../shared/bay-filter-dropdown.component';
import { IconComponent } from '../shared/icon.component';
import { DateRangeFilterComponent, matchesPatientDateRange } from '../shared/date-range-filter.component';
import { SearchExpandComponent } from '../shared/search-expand.component';
import { ClinicalPatientDetailComponent } from './clinical-patient-detail.component';
import { OpdActionTableComponent } from './clinical-worklist.component';

type PoolGroup = (typeof MACHINE_GROUP_NAMES)[number];

interface DonutSlice {
  key: string;
  label: string;
  count: number;
  percent: number;
  color: string;
  dashArray: string;
  dashOffset: number;
}

const POOL_COLORS: Record<PoolGroup, string> = {
  Negative: '#10B981',
  Positive: '#6B1D2F',
  Bridge: '#F59E0B',
};

const STATUS_META: { status: Status; label: string; color: string }[] = [
  { status: 'IN-SESSION', label: 'In-session', color: '#3B82F6' },
  { status: 'READY', label: 'Ready', color: '#10B981' },
  { status: 'HOLD', label: 'Locked (HOLD)', color: '#EF4444' },
  { status: 'PENDING VERIFICATION', label: 'Review Cleaning', color: '#F59E0B' },
  { status: 'MAINTENANCE', label: 'Maintenance', color: '#64748B' },
];

const RING_CIRCUMFERENCE = 2 * Math.PI * 52;

function buildDonutSlices(items: { key: string; label: string; count: number; color: string }[]): DonutSlice[] {
  const total = items.reduce((sum, item) => sum + item.count, 0);
  if (!total) return [];
  let accumulated = 0;
  return items
    .filter(item => item.count > 0)
    .map(item => {
      const length = (item.count / total) * RING_CIRCUMFERENCE;
      const slice: DonutSlice = {
        key: item.key,
        label: item.label,
        count: item.count,
        percent: Math.round((item.count / total) * 100),
        color: item.color,
        dashArray: `${length} ${RING_CIRCUMFERENCE}`,
        dashOffset: -accumulated,
      };
      accumulated += length;
      return slice;
    });
}

@Component({
  selector: 'app-quality-analytics',
  standalone: true,
  imports: [FormsModule, BadgeComponent, BayFilterDropdownComponent, IconComponent],
  template: `
    <div class="space-y-5">
      <!-- Interactive Filter Toolbar -->
      <section [class]="panelCls + ' p-4 md:p-5'">
        <div class="flex flex-wrap items-center justify-between gap-3">
          <h2 class="text-base font-semibold text-slate-900">Quality &amp; Isolation Utilization Analytics</h2>
          @if (hasActiveFilter()) {
            <button type="button" [class]="btnCls + ' min-h-9 px-3 text-xs'" (click)="resetFilters()">
              <app-icon name="close" className="h-3.5 w-3.5" />Reset
            </button>
          }
        </div>

        <div class="mt-4 flex flex-wrap items-end justify-between gap-3 border-t border-slate-100 pt-4">
          <div class="flex flex-wrap items-center gap-2" role="group" aria-label="Filter by isolation pool">
            <button
              type="button"
              [attr.aria-pressed]="poolFilter() === 'All'"
              (click)="poolFilter.set('All')"
              [class]="poolChipClass(poolFilter() === 'All')"
            >
              All Pools ({{ state.machines().length }})
            </button>
            @for (pool of poolNames; track pool) {
              <button
                type="button"
                [attr.aria-pressed]="poolFilter() === pool"
                (click)="togglePool(pool)"
                [class]="poolChipClass(poolFilter() === pool)"
              >
                <span class="h-2.5 w-2.5 rounded-full" [style.background]="poolColors[pool]"></span>
                {{ pool }} ({{ poolMachineCount(pool) }})
              </button>
            }
            <app-bay-filter-dropdown [value]="bayFilter()" (valueChange)="bayFilter.set($event)" />
          </div>

          <div class="flex flex-wrap items-end gap-3">
            <label class="grid min-w-0 gap-1 text-xs font-semibold text-slate-600">
              Machine status
              <select
                aria-label="Filter analytics by machine status"
                [class]="inputCls + ' h-10 w-auto!'"
                [ngModel]="statusFilter()"
                (ngModelChange)="statusFilter.set($event)"
              >
                <option value="All">All statuses</option>
                @for (seg of statusMeta; track seg.status) {
                  <option [value]="seg.status">{{ seg.label }}</option>
                }
              </select>
            </label>

            <label class="grid min-w-0 gap-1 text-xs font-semibold text-slate-600">
              Shift window
              <select
                aria-label="Filter analytics by shift"
                [class]="inputCls + ' h-10 w-auto!'"
                [ngModel]="shiftFilter()"
                (ngModelChange)="shiftFilter.set($event)"
              >
                <option value="All">All shifts</option>
                @for (sh of shifts; track sh.code) {
                  <option [value]="sh.code">{{ sh.label }} ({{ sh.code }})</option>
                }
              </select>
            </label>
          </div>
        </div>
      </section>

      <!-- Live KPI Summary -->
      <div class="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <section [class]="panelCls + ' p-4'">
          <p class="text-xs font-semibold uppercase tracking-wide text-slate-500">Filtered Machines</p>
          <p class="mt-2 text-3xl font-semibold text-slate-900">{{ filteredMachines().length }}</p>
          <p class="mt-1 text-xs text-slate-600">of {{ state.machines().length }} total fleet units</p>
        </section>
        <section [class]="panelCls + ' p-4'">
          <p class="text-xs font-semibold uppercase tracking-wide text-slate-500">Active Utilization</p>
          <p class="mt-2 text-3xl font-semibold text-blue-700">{{ utilizationPercent() }}%</p>
          <p class="mt-1 text-xs text-slate-600">{{ activeCount() }} in-session right now</p>
        </section>
        <section [class]="panelCls + ' p-4'">
          <p class="text-xs font-semibold uppercase tracking-wide text-slate-500">Operational Readiness</p>
          <p class="mt-2 text-3xl font-semibold text-emerald-700">{{ readinessPercent() }}%</p>
          <p class="mt-1 text-xs text-slate-600">{{ readyCount() }} ready + {{ activeCount() }} in-session</p>
        </section>
        <section [class]="panelCls + ' p-4'">
          <p class="text-xs font-semibold uppercase tracking-wide text-slate-500">Active Pool Bookings</p>
          <p class="mt-2 text-3xl font-semibold text-[#6B1D2F]">{{ filteredBookings().length }}</p>
          <p class="mt-1 text-xs text-slate-600">{{ shiftFilter() === 'All' ? 'Across all shifts' : 'Shift ' + shiftFilter() }}</p>
        </section>
      </div>

      <!-- Row 1: Two Interactive Pie / Donut Charts -->
      <div class="grid gap-4 lg:grid-cols-2">
        <!-- Pie Chart 1: Positive / Negative / Bridge -->
        <section [class]="panelCls + ' p-5'">
          <div class="flex flex-wrap items-center justify-between gap-2">
            <h3 class="font-semibold text-slate-900">Isolation Pool Share</h3>
            <div [class]="toggleGroupCls + ' h-9!'">
              <button
                type="button"
                (click)="poolMetric.set('machines')"
                [class]="poolMetric() === 'machines' ? toggleActiveCls : toggleIdleCls"
              >
                Machines
              </button>
              <button
                type="button"
                (click)="poolMetric.set('patients')"
                [class]="poolMetric() === 'patients' ? toggleActiveCls : toggleIdleCls"
              >
                Patients
              </button>
            </div>
          </div>

          <div class="mt-5 flex flex-col items-center gap-6 sm:flex-row">
            <div class="relative flex h-44 w-44 shrink-0 items-center justify-center">
              <svg viewBox="0 0 140 140" class="h-44 w-44 -rotate-90" role="img" aria-label="Isolation pool pie chart">
                <circle cx="70" cy="70" r="52" fill="none" stroke="#f1f5f9" stroke-width="22" />
                @for (slice of poolSlices(); track slice.key) {
                  <circle
                    cx="70"
                    cy="70"
                    r="52"
                    fill="none"
                    [attr.stroke]="slice.color"
                    [attr.stroke-width]="hoveredPoolSlice()?.key === slice.key || poolFilter() === slice.key ? 26 : 22"
                    [attr.stroke-dasharray]="slice.dashArray"
                    [attr.stroke-dashoffset]="slice.dashOffset"
                    [attr.opacity]="poolFilter() === 'All' || poolFilter() === slice.key ? 1 : 0.35"
                    class="cursor-pointer transition-all duration-200"
                    (mouseenter)="hoveredPoolKey.set(slice.key)"
                    (mouseleave)="hoveredPoolKey.set('')"
                    (click)="togglePool(slice.key)"
                  />
                }
              </svg>
              <div class="pointer-events-none absolute inset-0 flex flex-col items-center justify-center text-center">
                @if (hoveredPoolSlice(); as hov) {
                  <span class="text-xs font-semibold text-slate-600">{{ hov.label }}</span>
                  <span class="text-2xl font-bold text-slate-900">{{ hov.count }}</span>
                  <span class="text-[11px] font-medium text-slate-500">{{ hov.percent }}%</span>
                } @else {
                  <span class="text-2xl font-bold text-slate-900">{{ poolTotalCount() }}</span>
                  <span class="text-[11px] font-medium text-slate-500">{{ poolMetric() === 'machines' ? 'Machines' : 'Patients' }}</span>
                }
              </div>
            </div>

            <div class="w-full min-w-0 flex-1 space-y-2.5">
              @for (item of poolLegendRows(); track item.key) {
                <button
                  type="button"
                  (mouseenter)="hoveredPoolKey.set(item.key)"
                  (mouseleave)="hoveredPoolKey.set('')"
                  (click)="togglePool(item.key)"
                  [class]="
                    'flex w-full items-center justify-between gap-3 rounded-xl border px-3 py-2 text-left text-sm transition cursor-pointer ' +
                    (poolFilter() === item.key ? 'border-[#6B1D2F] bg-[#faf2f5]' : 'border-slate-200 bg-white hover:bg-slate-50')
                  "
                >
                  <span class="flex items-center gap-2 font-medium text-slate-800">
                    <span class="h-3 w-3 shrink-0 rounded-full" [style.background]="item.color"></span>
                    {{ item.label }}
                  </span>
                  <span class="flex items-center gap-2">
                    <strong class="font-semibold text-slate-900">{{ item.count }}</strong>
                    <span class="w-10 text-right text-xs text-slate-500">{{ item.percent }}%</span>
                  </span>
                </button>
              }
            </div>
          </div>
        </section>

        <!-- Pie Chart 2: Machine Status Distribution -->
        <section [class]="panelCls + ' p-5'">
          <div class="flex items-center justify-between gap-2">
            <h3 class="font-semibold text-slate-900">Machine Status Distribution</h3>
            <span class="rounded-full bg-[#f7edf0] px-2.5 py-1 text-xs font-semibold text-[#6B1D2F]">
              {{ poolScopedMachines().length }} units
            </span>
          </div>

          <div class="mt-5 flex flex-col items-center gap-6 sm:flex-row">
            <div class="relative flex h-44 w-44 shrink-0 items-center justify-center">
              <svg viewBox="0 0 140 140" class="h-44 w-44 -rotate-90" role="img" aria-label="Machine status pie chart">
                <circle cx="70" cy="70" r="52" fill="none" stroke="#f1f5f9" stroke-width="22" />
                @for (slice of statusSlices(); track slice.key) {
                  <circle
                    cx="70"
                    cy="70"
                    r="52"
                    fill="none"
                    [attr.stroke]="slice.color"
                    [attr.stroke-width]="hoveredStatusSlice()?.key === slice.key || statusFilter() === slice.key ? 26 : 22"
                    [attr.stroke-dasharray]="slice.dashArray"
                    [attr.stroke-dashoffset]="slice.dashOffset"
                    [attr.opacity]="statusFilter() === 'All' || statusFilter() === slice.key ? 1 : 0.35"
                    class="cursor-pointer transition-all duration-200"
                    (mouseenter)="hoveredStatusKey.set(slice.key)"
                    (mouseleave)="hoveredStatusKey.set('')"
                    (click)="toggleStatus(slice.key)"
                  />
                }
              </svg>
              <div class="pointer-events-none absolute inset-0 flex flex-col items-center justify-center text-center">
                @if (hoveredStatusSlice(); as hov) {
                  <span class="max-w-20 text-[11px] font-semibold leading-tight text-slate-600">{{ hov.label }}</span>
                  <span class="mt-0.5 text-2xl font-bold text-slate-900">{{ hov.count }}</span>
                  <span class="text-[11px] font-medium text-slate-500">{{ hov.percent }}%</span>
                } @else {
                  <span class="text-2xl font-bold text-slate-900">{{ readinessPercentForPool() }}%</span>
                  <span class="text-[11px] font-medium text-slate-500">Operational</span>
                }
              </div>
            </div>

            <div class="w-full min-w-0 flex-1 space-y-2">
              @for (row of statusLegendRows(); track row.key) {
                <button
                  type="button"
                  (mouseenter)="hoveredStatusKey.set(row.key)"
                  (mouseleave)="hoveredStatusKey.set('')"
                  (click)="toggleStatus(row.key)"
                  [class]="
                    'flex w-full items-center justify-between gap-3 rounded-xl border px-3 py-1.5 text-left text-xs transition cursor-pointer ' +
                    (statusFilter() === row.key ? 'border-[#6B1D2F] bg-[#faf2f5]' : 'border-slate-200 bg-white hover:bg-slate-50')
                  "
                >
                  <span class="flex items-center gap-2 font-medium text-slate-700">
                    <span class="h-2.5 w-2.5 shrink-0 rounded-full" [style.background]="row.color"></span>
                    {{ row.label }}
                  </span>
                  <span class="flex items-center gap-2">
                    <strong class="font-semibold text-slate-900">{{ row.count }}</strong>
                    <span class="w-9 text-right text-slate-500">{{ row.percent }}%</span>
                  </span>
                </button>
              }
            </div>
          </div>
        </section>
      </div>

      <!-- Row 2: Interactive Bar Charts -->
      <div class="grid gap-4 lg:grid-cols-2">
        <!-- Bar Chart 1: Utilization by Pool (Bar Chart) -->
        <section [class]="panelCls + ' p-5'">
          <div class="flex flex-wrap items-center justify-between gap-2">
            <h3 class="font-semibold text-slate-900">Machine Utilization by Pool</h3>
            <span class="rounded-full bg-slate-100 px-2.5 py-1 text-xs font-semibold text-slate-700">
              {{ utilizationPercent() }}% utilized
            </span>
          </div>

          <div class="mt-6 rounded-xl border border-slate-100 bg-slate-50/70 p-4">
            <div class="grid grid-cols-[2.25rem_1fr] items-end gap-2">
              <div class="flex h-36 flex-col justify-between pb-1 text-right text-[11px] font-medium text-slate-400" aria-hidden="true">
                <span>100%</span>
                <span>50%</span>
                <span>0%</span>
              </div>
              <div class="relative grid grid-cols-3 items-end gap-3 border-b border-l border-slate-200 pl-3 pb-1">
                <div class="pointer-events-none absolute inset-x-0 top-0 border-t border-dashed border-slate-200/80"></div>
                <div class="pointer-events-none absolute inset-x-0 top-1/2 border-t border-dashed border-slate-200/80"></div>
                @for (row of poolBarRows(); track row.pool) {
                  <button
                    type="button"
                    (click)="togglePool(row.pool)"
                    [title]="row.pool + ' Pool: ' + row.utilizationPct + '% utilized (' + row.inSession + ' / ' + row.total + ' active)'"
                    [attr.aria-pressed]="poolFilter() === row.pool"
                    [class]="
                      'relative z-10 flex flex-col items-center gap-2 rounded-xl border px-2 py-2 transition cursor-pointer ' +
                      (poolFilter() === row.pool
                        ? 'border-[#6B1D2F] bg-white shadow-xs'
                        : 'border-transparent hover:border-slate-200 hover:bg-white')
                    "
                    [style.opacity]="poolFilter() === 'All' || poolFilter() === row.pool ? 1 : 0.4"
                  >
                    <span class="text-xs font-bold text-slate-900">{{ row.utilizationPct }}%</span>
                    <div class="flex h-32 w-full items-end justify-center">
                      <div class="flex h-full w-10 items-end justify-center rounded-t-lg bg-slate-200/50">
                        <div
                          class="w-full rounded-t-md transition-all duration-300"
                          [style.height.%]="row.utilizationPct > 0 ? Math.max(8, row.utilizationPct) : 3"
                          [style.background]="row.utilizationPct > 0 ? poolColors[row.pool] : '#cbd5e1'"
                        ></div>
                      </div>
                    </div>
                  </button>
                }
              </div>
            </div>

            <div class="mt-2 grid grid-cols-[2.25rem_1fr] gap-2">
              <div></div>
              <div class="grid grid-cols-3 gap-3 pl-3 text-center">
                @for (row of poolBarRows(); track row.pool) {
                  <button
                    type="button"
                    (click)="togglePool(row.pool)"
                    class="flex flex-col items-center gap-0.5 text-center cursor-pointer hover:text-[#6B1D2F]"
                  >
                    <span class="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-900">
                      <span class="h-2.5 w-2.5 rounded-full" [style.background]="poolColors[row.pool]"></span>
                      {{ row.pool }}
                    </span>
                    <span class="text-[11px] font-medium text-slate-600">{{ row.inSession }} / {{ row.total }} active</span>
                  </button>
                }
              </div>
            </div>
          </div>

          <div class="mt-4 flex flex-wrap gap-3 text-xs text-slate-600">
            @for (pool of poolNames; track pool) {
              <span class="flex items-center gap-1.5">
                <span class="h-2.5 w-2.5 rounded-full" [style.background]="poolColors[pool]"></span>
                {{ pool }} Pool
              </span>
            }
          </div>
        </section>

        <!-- Bar Chart 2: Shift Booking Load by Pool -->
        <section [class]="panelCls + ' p-5'">
          <div class="flex items-center justify-between gap-2">
            <h3 class="font-semibold text-slate-900">Shift Utilization</h3>
            <span class="rounded-full bg-slate-100 px-2.5 py-1 text-xs font-semibold text-slate-700">
              {{ totalBookingsInPoolScope() }} bookings
            </span>
          </div>

          <div class="mt-6 grid grid-cols-3 items-end gap-4 rounded-xl border border-slate-100 bg-slate-50/70 p-4">
            @for (col of shiftBars(); track col.code) {
              <button
                type="button"
                (click)="toggleShift(col.code)"
                [class]="
                  'flex flex-col items-center gap-2 rounded-xl border p-3 transition cursor-pointer ' +
                  (shiftFilter() === col.code ? 'border-[#6B1D2F] bg-white shadow-xs' : 'border-transparent hover:border-slate-200 hover:bg-white')
                "
              >
                <span class="text-xs font-semibold text-slate-700">{{ col.total }} sessions</span>
                <div class="flex h-36 w-full items-end justify-center gap-1.5">
                  @for (bar of col.byPool; track bar.pool) {
                    <div class="flex h-full w-6 flex-col justify-end">
                      <div
                        [title]="col.label + ' · ' + bar.pool + ': ' + bar.count + ' bookings'"
                        class="w-full rounded-t-md transition-all"
                        [style.height.%]="bar.heightPct"
                        [style.background]="poolColors[bar.pool]"
                        [style.opacity]="poolFilter() === 'All' || poolFilter() === bar.pool ? 1 : 0.3"
                      ></div>
                    </div>
                  }
                </div>
                <span class="text-xs font-semibold text-slate-900">{{ col.label }}</span>
              </button>
            }
          </div>

          <div class="mt-4 flex flex-wrap gap-3 text-xs text-slate-600">
            @for (pool of poolNames; track pool) {
              <span class="flex items-center gap-1.5">
                <span class="h-2.5 w-2.5 rounded-full" [style.background]="poolColors[pool]"></span>
                {{ pool }}
              </span>
            }
          </div>
        </section>
      </div>

      <!-- Filtered Machine Drill-Down Table -->
      <section [class]="panelCls + ' overflow-hidden'">
        <div class="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 px-5 py-4">
          <h3 class="font-semibold text-slate-900">
            Machine Utilization Breakdown · {{ filteredMachines().length }}
          </h3>
          <span class="rounded-full bg-[#f7edf0] px-3 py-1 text-xs font-semibold text-[#6B1D2F]">
            {{ poolFilter() === 'All' ? 'All Pools' : poolFilter() }} · {{ bayFilter() }} · {{ statusFilter() === 'All' ? 'All Statuses' : statusFilter() }}
          </span>
        </div>

        <div class="overflow-x-auto">
          <table class="w-full min-w-[700px] text-left text-sm">
            <thead class="bg-[#f8f5f7] text-xs font-semibold text-slate-600">
              <tr>
                <th class="px-4 py-3">Machine</th>
                <th class="px-4 py-3">Pool</th>
                <th class="px-4 py-3">Bay</th>
                <th class="px-4 py-3">Status</th>
                <th class="px-4 py-3">Bookings ({{ shiftFilter() === 'All' ? 'All Shifts' : shiftFilter() }})</th>
                <th class="px-4 py-3">Assigned Technician / Nurse</th>
              </tr>
            </thead>
            <tbody>
              @for (m of filteredMachines(); track m.id) {
                <tr class="border-t border-slate-100 hover:bg-[#faf4f6]">
                  <td class="px-4 py-3 font-mono font-semibold text-[#6B1D2F]">HD-{{ pad2(m.id) }}-6TRV</td>
                  <td class="px-4 py-3 font-medium text-slate-800">{{ poolName(m.pool) }}</td>
                  <td class="px-4 py-3 text-slate-700">Bay {{ m.bay }}</td>
                  <td class="px-4 py-3"><app-badge [status]="m.status" /></td>
                  <td class="px-4 py-3 font-semibold text-slate-800">{{ bookingsForMachine(m.id) }}</td>
                  <td class="px-4 py-3 text-slate-600">{{ m.technician || 'Assigned Tech' }} · {{ m.nurse || 'Assigned Nurse' }}</td>
                </tr>
              }
            </tbody>
          </table>
          @if (!filteredMachines().length) {
            <p class="p-6 text-center text-sm text-slate-600">No machines match the current filter combination.</p>
          }
        </div>
      </section>
    </div>
  `,
})
export class QualityAnalyticsComponent {
  readonly state = inject(DialysisStateService);
  readonly btnCls = BTN_CLS;
  readonly inputCls = INPUT_CLS;
  readonly panelCls = PANEL_CLS;
  readonly toggleGroupCls = TOGGLE_GROUP_CLS;
  readonly toggleActiveCls = TOGGLE_BTN_ACTIVE_CLS;
  readonly toggleIdleCls = TOGGLE_BTN_IDLE_CLS;

  readonly poolNames = MACHINE_GROUP_NAMES;
  readonly poolColors = POOL_COLORS;
  readonly statusMeta = STATUS_META;
  readonly shifts: { code: ShiftCode; label: string }[] = CLINICAL_SHIFTS.map(s => ({
    code: s.code as ShiftCode,
    label: s.name,
  }));

  readonly poolFilter = signal<'All' | PoolGroup>('All');
  readonly bayFilter = signal('All Bays');
  readonly statusFilter = signal<'All' | Status>('All');
  readonly shiftFilter = signal<'All' | ShiftCode>('All');
  readonly poolMetric = signal<'machines' | 'patients'>('machines');
  readonly Math = Math;
  readonly hoveredPoolKey = signal('');
  readonly hoveredStatusKey = signal('');

  readonly hasActiveFilter = computed(
    () =>
      this.poolFilter() !== 'All' ||
      this.bayFilter() !== 'All Bays' ||
      this.statusFilter() !== 'All' ||
      this.shiftFilter() !== 'All'
  );

  readonly poolScopedMachines = computed(() => {
    const pf = this.poolFilter();
    const bf = this.bayFilter();
    return this.state
      .machines()
      .filter(m => (pf === 'All' || machinePoolName(m.pool) === pf) && (bf === 'All Bays' || machineBayGroup(m.id) === bf));
  });

  readonly filteredMachines = computed(() => {
    const sf = this.statusFilter();
    return this.poolScopedMachines().filter(m => sf === 'All' || machineStatusGroup(m.status) === sf);
  });

  readonly filteredBookings = computed(() => {
    const ids = new Set(this.filteredMachines().map(m => m.id));
    const sh = this.shiftFilter();
    return this.state.bookings().filter(b => ids.has(b.machine) && (sh === 'All' || b.shift === sh));
  });

  readonly activeCount = computed(() => this.filteredMachines().filter(m => m.status === 'IN-SESSION').length);
  readonly readyCount = computed(() => this.filteredMachines().filter(m => m.status === 'READY').length);
  readonly utilizationPercent = computed(() => {
    const total = this.filteredMachines().length;
    return total ? Math.round((this.activeCount() / total) * 100) : 0;
  });
  readonly readinessPercent = computed(() => {
    const total = this.filteredMachines().length;
    return total ? Math.round(((this.activeCount() + this.readyCount()) / total) * 100) : 0;
  });
  readonly readinessPercentForPool = computed(() => {
    const list = this.poolScopedMachines();
    if (!list.length) return 0;
    const ok = list.filter(m => m.status === 'READY' || m.status === 'IN-SESSION').length;
    return Math.round((ok / list.length) * 100);
  });

  readonly poolLegendRows = computed(() => {
    const metric = this.poolMetric();
    const counts = this.poolNames.map(pool => ({
      key: pool,
      label: pool,
      color: POOL_COLORS[pool],
      count:
        metric === 'machines'
          ? this.poolMachineCount(pool)
          : this.state.clinicalRecords().filter(p => machinePoolName(p.pool || '') === pool).length,
    }));
    const total = counts.reduce((sum, r) => sum + r.count, 0);
    return counts.map(r => ({
      ...r,
      percent: total ? Math.round((r.count / total) * 100) : 0,
    }));
  });

  readonly poolTotalCount = computed(() => this.poolLegendRows().reduce((s, r) => s + r.count, 0));
  readonly poolSlices = computed(() => buildDonutSlices(this.poolLegendRows()));
  readonly hoveredPoolSlice = computed(() => this.poolSlices().find(s => s.key === this.hoveredPoolKey()) || null);

  readonly statusLegendRows = computed(() => {
    const list = this.poolScopedMachines();
    const total = list.length;
    return this.statusMeta.map(seg => {
      const count = list.filter(m => machineStatusGroup(m.status) === seg.status).length;
      return {
        key: seg.status,
        label: seg.label,
        color: seg.color,
        count,
        percent: total ? Math.round((count / total) * 100) : 0,
      };
    });
  });

  readonly statusSlices = computed(() => buildDonutSlices(this.statusLegendRows()));
  readonly hoveredStatusSlice = computed(() => this.statusSlices().find(s => s.key === this.hoveredStatusKey()) || null);

  readonly poolBarRows = computed(() => {
    const bf = this.bayFilter();
    return this.poolNames.map(pool => {
      const list = this.state
        .machines()
        .filter(m => machinePoolName(m.pool) === pool && (bf === 'All Bays' || machineBayGroup(m.id) === bf));
      const total = list.length;
      const inSession = list.filter(m => m.status === 'IN-SESSION').length;
      return {
        pool,
        total,
        inSession,
        utilizationPct: total ? Math.round((inSession / total) * 100) : 0,
      };
    });
  });

  readonly totalBookingsInPoolScope = computed(() => {
    const pf = this.poolFilter();
    const ids = new Set(
      this.state
        .machines()
        .filter(m => pf === 'All' || machinePoolName(m.pool) === pf)
        .map(m => m.id)
    );
    return this.state.bookings().filter(b => ids.has(b.machine)).length;
  });

  readonly shiftBars = computed(() => {
    const machinesById = new Map(this.state.machines().map(m => [m.id, m]));
    const raw = this.shifts.map(sh => {
      const shiftBookings = this.state.bookings().filter(b => b.shift === sh.code);
      const byPool = this.poolNames.map(pool => ({
        pool,
        count: shiftBookings.filter(b => {
          const m = machinesById.get(b.machine);
          return m ? machinePoolName(m.pool) === pool : false;
        }).length,
      }));
      return {
        code: sh.code,
        label: sh.label,
        total: byPool.reduce((s, x) => s + x.count, 0),
        byPool,
      };
    });
    const maxCount = Math.max(1, ...raw.flatMap(r => r.byPool.map(p => p.count)));
    return raw.map(r => ({
      ...r,
      byPool: r.byPool.map(p => ({
        ...p,
        heightPct: p.count ? Math.max(12, Math.round((p.count / maxCount) * 100)) : 4,
      })),
    }));
  });

  poolMachineCount(pool: PoolGroup): number {
    return this.state.machines().filter(m => machinePoolName(m.pool) === pool).length;
  }

  poolName(pool: string): string {
    return machinePoolName(pool);
  }

  pad2(n: number): string {
    return String(n).padStart(2, '0');
  }

  bookingsForMachine(id: number): number {
    const sh = this.shiftFilter();
    return this.state.bookings().filter(b => b.machine === id && (sh === 'All' || b.shift === sh)).length;
  }

  poolChipClass(active: boolean): string {
    return (
      'inline-flex min-h-9 items-center gap-2 rounded-full border px-3.5 py-1.5 text-xs font-semibold transition cursor-pointer ' +
      (active
        ? 'border-[#6B1D2F] bg-[#6B1D2F] text-white shadow-xs'
        : 'border-slate-200 bg-white text-slate-700 hover:border-[#c8aeb8] hover:bg-[#faf4f6]')
    );
  }

  togglePool(pool: string): void {
    const typed = pool as PoolGroup;
    this.poolFilter.update(curr => (curr === typed ? 'All' : typed));
  }

  toggleStatus(status: string): void {
    const typed = status as Status;
    this.statusFilter.update(curr => (curr === typed ? 'All' : typed));
  }

  selectPoolAndStatus(pool: PoolGroup, status: Status): void {
    this.poolFilter.set(pool);
    this.statusFilter.set(status);
  }

  toggleShift(code: ShiftCode): void {
    this.shiftFilter.update(curr => (curr === code ? 'All' : code));
  }

  resetFilters(): void {
    this.poolFilter.set('All');
    this.bayFilter.set('All Bays');
    this.statusFilter.set('All');
    this.shiftFilter.set('All');
  }
}

@Component({
  selector: 'app-quality-patient-profiles',
  standalone: true,
  imports: [FormsModule, IconComponent, OpdActionTableComponent, ClinicalPatientDetailComponent, DateRangeFilterComponent, SearchExpandComponent],
  template: `
    @if (selectedPatient(); as pat) {
      <app-clinical-patient-detail
        [patient]="pat"
        role="Quality"
        [machines]="state.machines()"
        [bookings]="state.bookings()"
        (back)="selectedId.set('')"
      />
    } @else {
      <div class="space-y-4">
        <!-- Interactive Summary Tiles -->
        <div aria-label="Active patient status summaries" class="grid grid-cols-2 gap-3 sm:grid-cols-4 lg:grid-cols-7">
          @for (tile of tiles(); track tile.key) {
            <button
              type="button"
              [attr.aria-pressed]="statusFilter() === tile.key"
              (click)="toggleTile(tile.key)"
              [class]="
                panelCls +
                ' flex min-h-22 flex-col justify-between gap-2 p-3 text-left focus-visible:ring-2 focus-visible:ring-[#6B1D2F] cursor-pointer ' +
                (statusFilter() === tile.key ? 'border-[#6B1D2F] bg-[#fcf6f8] ring-1 ring-[#6B1D2F]' : '')
              "
            >
              <span class="flex justify-between gap-2">
                <span class="text-xs font-medium leading-4 text-slate-600">{{ tile.label }}</span>
                <span [class]="'flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-slate-100 ' + tile.tone">
                  <app-icon [name]="tile.icon" className="h-3.5 w-3.5" />
                </span>
              </span>
              <span class="text-xl font-semibold text-slate-900">{{ tile.count }}</span>
            </button>
          }
        </div>

        <!-- Filters & Non-Completed Patient Table -->
        <section [class]="panelCls + ' overflow-hidden'">
          <div class="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 p-4">
            <div class="flex flex-wrap items-center gap-2.5">
              <h2 class="font-semibold text-slate-900">Active Patients (Dialysis Not Completed)</h2>
              <span class="rounded-full bg-[#f7edf0] px-3 py-1 text-xs font-semibold text-[#6B1D2F]">
                View only · {{ visible().length }} of {{ activeRecords().length }}
              </span>
            </div>

            <div class="flex flex-wrap items-center gap-2">
              <app-date-range-filter [(from)]="fromDate" [(to)]="toDate" />
              <app-search-expand
                ariaLabel="Search active patients"
                placeholder="Search name, UHID or IPID..."
                expandedClass="w-56 sm:w-64"
                [value]="query()"
                (valueChange)="query.set($event)"
              />
              <select
                aria-label="Filter by patient status"
                [class]="inputCls + ' md:w-auto'"
                [ngModel]="statusFilter()"
                (ngModelChange)="statusFilter.set($event)"
              >
                <option value="All">All active statuses</option>
                <option value="Scheduled">Scheduled</option>
                <option value="Pending Schedule">Pending Schedule</option>
                <option value="In Session">In Session</option>
                <option value="Reports Uploaded">Reports Uploaded</option>
                <option value="Awaiting Reports">Awaiting Reports</option>
                <option value="New Consultation">New Consultation</option>
              </select>
              <select
                aria-label="Filter by isolation pool"
                [class]="inputCls + ' md:w-auto'"
                [ngModel]="poolFilter()"
                (ngModelChange)="poolFilter.set($event)"
              >
                <option value="All">All pools</option>
                <option value="Negative">Negative</option>
                <option value="Positive">Positive</option>
                <option value="Bridge">Bridge</option>
                <option value="Unassigned">Unassigned</option>
              </select>
            </div>
          </div>

          <app-opd-action-table [records]="visible()" [showFormStatus]="true" (openPatient)="selectedId.set($event)" />

          @if (!visible().length) {
            <p class="p-8 text-center text-sm text-slate-600">No uncompleted patient records match the active filters.</p>
          }
        </section>
      </div>
    }
  `,
})
export class QualityPatientProfilesComponent {
  readonly state = inject(DialysisStateService);
  readonly query = signal('');
  readonly fromDate = signal('');
  readonly toDate = signal('');
  readonly statusFilter = signal('All');
  readonly poolFilter = signal('All');
  readonly selectedId = signal('');

  readonly panelCls = PANEL_CLS;
  readonly toggleGroupCls = TOGGLE_GROUP_CLS;
  readonly toggleActiveCls = TOGGLE_BTN_ACTIVE_CLS;
  readonly toggleIdleCls = TOGGLE_BTN_IDLE_CLS;
  readonly inputCls = INPUT_CLS;

  readonly activeRecords = computed(() =>
    this.state.clinicalRecords().filter(p => p.status !== 'Completed')
  );

  readonly selectedPatient = computed(() =>
    this.activeRecords().find(p => p.id === this.selectedId())
  );

  readonly tiles = computed(() => {
    const rows = this.activeRecords();
    const count = (status: ClinicalRecord['status']) => rows.filter(p => p.status === status).length;
    return [
      { key: 'All', label: 'All Active', count: rows.length, icon: 'users', tone: 'text-[#6B1D2F]' },
      { key: 'Scheduled', label: 'Scheduled', count: count('Scheduled'), icon: 'calendar', tone: 'text-blue-700' },
      { key: 'Pending Schedule', label: 'Pending Schedule', count: count('Pending Schedule'), icon: 'clock', tone: 'text-purple-700' },
      { key: 'In Session', label: 'In Session', count: count('In Session'), icon: 'machine', tone: 'text-indigo-700' },
      { key: 'Reports Uploaded', label: 'Reports Uploaded', count: count('Reports Uploaded'), icon: 'check', tone: 'text-emerald-700' },
      { key: 'Awaiting Reports', label: 'Awaiting Reports', count: count('Awaiting Reports'), icon: 'shield', tone: 'text-red-700' },
      { key: 'New Consultation', label: 'New Consultation', count: count('New Consultation'), icon: 'log', tone: 'text-amber-700' },
    ];
  });

  readonly visible = computed(() => {
    const sf = this.statusFilter();
    const pf = this.poolFilter();
    const q = this.query().trim().toLowerCase();

    return this.activeRecords().filter(p => {
      if (sf !== 'All' && p.status !== sf) return false;

      if (pf !== 'All') {
        const mappedPool = p.pool ? machinePoolName(p.pool) : 'Unassigned';
        if (mappedPool !== pf) return false;
      }

      if (q && !`${p.name} ${p.id} ${p.uhid || ''}`.toLowerCase().includes(q)) return false;
      return true;
    });
  });

  toggleTile(key: string): void {
    if (key === 'All') {
      this.statusFilter.set('All');
      return;
    }
    this.statusFilter.update(curr => (curr === key ? 'All' : key));
  }
}
