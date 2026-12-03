import { Component, computed, effect, inject, input, output, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import {
  Booking,
  BTN_CLS,
  ClinicalRecord,
  GREEN_CLS,
  INPUT_CLS,
  Machine,
  PANEL_CLS,
  PRIMARY_CLS,
  TechnicianAutoFetchSnapshot,
  TechnicianCheckResult,
  TechnicianFormData,
  TechnicianItemCheckRow,
  TechnicianPreUseCheckRow,
} from '../../models/dialysis.models';
import { DialysisStateService } from '../../services/dialysis-state.service';
import { DialogComponent } from '../shared/dialog.component';
import { IconComponent } from '../shared/icon.component';

const TECHNICIAN_SECTION_META = [
  { id: 'autofetch', num: 1, title: 'HIS & LIS Auto-Fetched Patient & Lab Details', badge: 'Locked' },
  { id: 'sectionA', num: 2, title: 'Section A · Item / Check Table', badge: 'Technician Entry' },
  { id: 'sectionB', num: 3, title: 'Section B · Prescribed treatment and equipment by technician', badge: 'Technician Entry' },
  { id: 'sectionC', num: 4, title: 'Section C · Technical and infection-control pre-use verification', badge: 'Technician Entry' },
  { id: 'sectionD', num: 5, title: 'Section D · Machine turnover — linked technical record', badge: 'AUTOFETCH · Locked' },
] as const;

type TechnicianSectionId = (typeof TECHNICIAN_SECTION_META)[number]['id'];

const DEFAULT_ITEM_CHECKS: Omit<TechnicianItemCheckRow, 'performedDate' | 'responsibleStaffOutcome'>[] = [
  { key: 'treatment_schedule', label: 'Dialysis treatment and expected schedule explained' },
  { key: 'avf_cvc_care', label: 'AVF / CVC care, infection-warning signs' },
  { key: 'hbv_counselling', label: 'HBV immunisation / results counselling', performedDateAuto: true },
  { key: 'hcv_disclosure', label: 'HCV result disclosure, referral and treatment (if applicable)' },
  { key: 'medication_adherence', label: 'Medication adherence / reconciliation' },
  { key: 'fluid_diet_nutrition', label: 'Fluid restriction / diet / nutrition' },
  { key: 'consent_understanding', label: 'Consent recorded; patient/attender understanding' },
  { key: 'missed_dialysis_transport', label: 'Missed dialysis / transport or mobility issues' },
];

const DEFAULT_PRE_USE_CHECKS: Omit<TechnicianPreUseCheckRow, 'result' | 'timeException'>[] = [
  { key: 'prev_cleaning_log', label: 'Machine previous CLEANING LOG ID / after-use clearance' },
  { key: 'internal_disinfection', label: 'Internal disinfection cycle completed; machine release valid' },
  { key: 'external_cleaning', label: 'External machine / station high-touch surface cleaning verified' },
  { key: 'self_test_alarms', label: 'Self-test / alarms / air detector / clamps / saline T-junction' },
  { key: 'circuit_assembly', label: 'Correct circuit assembly, priming and lines / connections' },
  { key: 'ro_water_dialysate', label: 'RO water/dialysate release, conductivity and temperature' },
  { key: 'access_asepsis', label: 'Access asepsis / cannulation operator competency verified' },
];

function cloneTechnicianForm(src: TechnicianFormData): TechnicianFormData {
  return {
    ...src,
    itemChecks: (src.itemChecks || []).map(r => ({ ...r })),
    preUseChecks: (src.preUseChecks || []).map(r => ({ ...r })),
    turnover: src.turnover ? { ...src.turnover } : undefined,
  };
}

function buildInitialTechnicianForm(
  patient: ClinicalRecord,
  auto: TechnicianAutoFetchSnapshot,
  defaultUhid: string
): TechnicianFormData {
  const existing = patient.technicianForm;
  if (existing) {
    const cloned = cloneTechnicianForm(existing);
    if (!cloned.uhidFetched) cloned.uhidFetched = defaultUhid;
    if (!cloned.itemChecks.length) {
      cloned.itemChecks = DEFAULT_ITEM_CHECKS.map(item => ({
        ...item,
        performedDate: item.performedDateAuto ? auto.hbvCounsellingPerformedDate : '',
        responsibleStaffOutcome: '',
      }));
    } else if (existing.status !== 'submitted') {
      cloned.itemChecks = DEFAULT_ITEM_CHECKS.map(def => {
        const match = cloned.itemChecks.find(r => r.key === def.key);
        return {
          ...def,
          performedDate: def.performedDateAuto ? auto.hbvCounsellingPerformedDate : match?.performedDate || '',
          responsibleStaffOutcome: match?.responsibleStaffOutcome || '',
        };
      });
    }
    if (!cloned.preUseChecks.length) {
      cloned.preUseChecks = DEFAULT_PRE_USE_CHECKS.map((item, idx) => ({
        ...item,
        result: '',
        timeException: idx === 0 ? auto.previousCleaningLogSummary : '',
      }));
    }
    if (existing.status !== 'submitted') {
      cloned.turnover = { ...auto.turnover };
    }
    return cloned;
  }

  return {
    status: 'draft',
    uhidFetched: defaultUhid,
    itemChecks: DEFAULT_ITEM_CHECKS.map(item => ({
      ...item,
      performedDate: item.performedDateAuto ? auto.hbvCounsellingPerformedDate : '',
      responsibleStaffOutcome: '',
    })),
    dialysisNo: '',
    dialyserId: '',
    dialysateK: '',
    dialysateNa: '',
    dialysateBicarbonate: '',
    ufGoal: '',
    heparinAgent: '',
    heparinOrder: '',
    heparinDose: '',
    dialyserSingleUse: false,
    dialysisDuration: '',
    qb: '',
    qd: '',
    acidConcentrateType: '',
    temp: '',
    conductivity: '',
    needleGauge: '',
    catheter: '',
    preUseChecks: DEFAULT_PRE_USE_CHECKS.map((item, idx) => ({
      ...item,
      result: '',
      timeException: idx === 0 ? auto.previousCleaningLogSummary : '',
    })),
    turnover: { ...auto.turnover },
  };
}

@Component({
  selector: 'app-technician-patient-form',
  standalone: true,
  imports: [FormsModule, IconComponent, DialogComponent],
  template: `
    <div class="space-y-4">
      <!-- Top Form Status & Section Selector -->
      <section [class]="panelCls + ' p-4 md:p-5'">
        <div class="flex flex-wrap items-start justify-between gap-3">
          <div class="min-w-0">
            <div class="flex flex-wrap items-center gap-2.5">
              <h3 class="text-lg font-semibold text-slate-900">Technician Clinical Form</h3>
              @if (isFrozen()) {
                <span class="inline-flex items-center gap-1.5 rounded-full border border-emerald-200 bg-emerald-50 px-3 py-1 text-xs font-semibold text-emerald-800">
                  <app-icon name="lock" className="h-3.5 w-3.5" />Submitted
                </span>
              } @else if (patient().technicianForm?.lastSavedAt) {
                <span class="inline-flex items-center gap-1.5 rounded-full border border-amber-200 bg-amber-50 px-3 py-1 text-xs font-semibold text-amber-900">
                  <app-icon name="clock" className="h-3.5 w-3.5" />Saved
                </span>
              } @else {
                <span class="inline-flex items-center gap-1.5 rounded-full border border-slate-200 bg-slate-100 px-3 py-1 text-xs font-semibold text-slate-700">
                  Not Started
                </span>
              }
            </div>

            @if (isFrozen() || patient().technicianForm?.lastSavedAt) {
              <p class="mt-1.5 text-sm text-slate-600">
                @if (isFrozen()) {
                  Submitted by {{ patient().technicianForm?.submittedBy || 'Technician' }}
                  @if (patient().technicianForm?.submittedAt) {
                    on {{ formatTime(patient().technicianForm!.submittedAt!) }}
                  }
                  · All fields are locked.
                } @else if (patient().technicianForm?.lastSavedAt) {
                  <span class="font-medium text-slate-700">Last saved {{ formatTime(patient().technicianForm!.lastSavedAt!) }}.</span>
                }
              </p>
            }
          </div>
        </div>

        @if (statusMessage()) {
          <p
            role="status"
            [class]="
              'mt-3 rounded-xl border px-3.5 py-2.5 text-sm font-medium ' +
              (statusError() ? 'border-red-200 bg-red-50 text-red-900' : 'border-emerald-200 bg-emerald-50 text-emerald-900')
            "
          >
            {{ statusMessage() }}
          </p>
        }

        <!-- Section Dropdown Selector -->
        <div class="mt-4 border-t border-slate-100 pt-4">
          <label class="grid max-w-md gap-1.5 text-xs font-semibold text-slate-600">
            Section
            <select
              aria-label="Technician form section"
              [class]="inputCls"
              [ngModel]="activeSection()"
              (ngModelChange)="activeSection.set($event)"
            >
              <option value="all">All Sections (5)</option>
              @for (sec of sections; track sec.id) {
                <option [value]="sec.id">{{ sec.num }}. {{ sec.title }}</option>
              }
            </select>
          </label>
        </div>
      </section>

      <!-- SECTION 1: HIS & LIS AUTO-FETCHED DETAILS (ALWAYS LOCKED) -->
      @if (showSection('autofetch')) {
        <section [class]="panelCls + ' overflow-hidden'">
          <header class="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 bg-[#f9f6f8] px-5 py-3.5">
            <div class="flex items-center gap-2.5">
              <span class="flex h-7 w-7 items-center justify-center rounded-lg bg-[#6B1D2F] text-xs font-bold text-white">1</span>
              <h4 class="font-semibold text-slate-900">HIS &amp; LIS Auto-Fetched Patient &amp; Lab Details</h4>
            </div>
            <span class="inline-flex items-center gap-1.5 rounded-full border border-slate-300 bg-white px-2.5 py-1 text-xs font-semibold text-slate-700">
              <app-icon name="lock" className="h-3.5 w-3.5 text-[#6B1D2F]" />Locked
            </span>
          </header>

          <div class="space-y-5 p-5">
            <!-- UHID Auto-Fetch Lookup Bar -->
            <div class="rounded-xl border border-[#e6cdd5] bg-[#fbf5f7] p-4">
              <div class="flex flex-wrap items-end gap-3">
                <label class="grid min-w-60 flex-1 gap-1.5 text-xs font-semibold text-slate-700">
                  Patient UHID (Auto-Fetches HIS, LIS &amp; Linked Records)
                  <input
                    aria-label="Patient UHID for HIS and LIS auto-fetch"
                    [disabled]="isFrozen()"
                    [readOnly]="isFrozen()"
                    [class]="inputCls"
                    [ngModel]="uhidInput()"
                    (ngModelChange)="onUhidChange($event)"
                    placeholder="Enter UHID (e.g. 2563-3101)"
                  />
                </label>
                @if (!isFrozen() && uhidInput().trim() !== patientUhid()) {
                  <button type="button" [class]="btnCls" (click)="onUhidChange(patientUhid())">
                    Reset to Patient UHID ({{ patientUhid() }})
                  </button>
                }
              </div>
              <p class="mt-2 text-xs font-medium text-slate-700">
                @if (autoSnapshot().hisLis.found) {
                  HIS &amp; LIS records automatically fetched for UHID <span class="font-mono font-semibold">{{ autoSnapshot().hisLis.uhid }}</span>. All fetched values are read-only.
                } @else {
                  No HIS/LIS record found for UHID <span class="font-mono font-semibold">{{ uhidInput().trim() || '—' }}</span>. Unavailable fields remain blank without fabricated values.
                }
              </p>
            </div>

            @for (group of lockedFieldGroups(); track group.heading) {
              <div [class]="group.divider ? 'border-t border-slate-100 pt-4' : ''">
                <h5 class="mb-3 text-xs font-semibold uppercase tracking-wide text-slate-600">{{ group.heading }}</h5>
                <div class="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                  @for (item of group.fields; track item.label) {
                    <label class="grid min-w-0 gap-1.5 text-xs font-medium text-slate-600">
                      <span class="flex items-center justify-between gap-2">
                        <span>{{ item.label }}</span>
                        <app-icon name="lock" className="h-3 w-3 shrink-0 text-slate-400" />
                      </span>
                      <input
                        disabled
                        readonly
                        [value]="item.value"
                        placeholder="Unavailable in HIS/LIS"
                        [class]="lockedInputCls"
                      />
                    </label>
                  }
                </div>
              </div>
            }
          </div>
        </section>
      }

      <!-- SECTION A: ITEM / CHECK TABLE -->
      @if (showSection('sectionA')) {
        <section [class]="panelCls + ' overflow-hidden'">
          <header class="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 bg-slate-50 px-5 py-3.5">
            <div class="flex items-center gap-2.5">
              <span class="flex h-7 w-7 items-center justify-center rounded-lg bg-[#6B1D2F] text-xs font-bold text-white">A</span>
              <h4 class="font-semibold text-slate-900">Item / Check Table</h4>
            </div>
            <span class="text-xs font-medium text-slate-600">{{ isFrozen() ? 'Locked' : 'Technician Entry' }}</span>
          </header>

          <div class="p-5">
            <div class="overflow-x-auto rounded-xl border border-slate-200">
              <table class="w-full min-w-[700px] text-left text-sm">
                <thead class="bg-[#f8f5f7] text-xs font-semibold text-slate-600">
                  <tr>
                    <th class="px-3 py-2.5">Item / check</th>
                    <th class="px-3 py-2.5">Performed / date</th>
                    <th class="px-3 py-2.5">Responsible staff / outcome</th>
                  </tr>
                </thead>
                <tbody>
                  @for (row of form().itemChecks; track row.key; let i = $index) {
                    @let autoPerf = !!row.performedDateAuto;
                    <tr class="border-t border-slate-100">
                      <td class="px-3 py-2.5 font-medium text-slate-800">{{ row.label }}</td>
                      <td class="p-2">
                        @if (autoPerf) {
                          <div class="flex items-center gap-2">
                            <input
                              type="text"
                              [attr.aria-label]="row.label + ' Performed / date (Autofetch)'"
                              disabled
                              readonly
                              [value]="row.performedDate"
                              placeholder="Unavailable in LIS/HIS"
                              [class]="lockedCellCls"
                            />
                            <span class="inline-flex shrink-0 items-center gap-1 rounded-full border border-slate-200 bg-slate-100 px-2 py-0.5 text-[10px] font-semibold text-slate-700">
                              <app-icon name="lock" className="h-3 w-3" />AUTOFETCH
                            </span>
                          </div>
                        } @else {
                          <input
                            type="text"
                            [attr.aria-label]="row.label + ' Performed / date'"
                            [disabled]="isFrozen()"
                            [readOnly]="isFrozen()"
                            [class]="cellCls"
                            [ngModel]="row.performedDate"
                            (ngModelChange)="updateItemCheck(i, 'performedDate', $event)"
                            placeholder="Performed / date"
                          />
                        }
                      </td>
                      <td class="p-2">
                        <input
                          type="text"
                          [attr.aria-label]="row.label + ' Responsible staff / outcome'"
                          [disabled]="isFrozen()"
                          [readOnly]="isFrozen()"
                          [class]="cellCls"
                          [ngModel]="row.responsibleStaffOutcome"
                          (ngModelChange)="updateItemCheck(i, 'responsibleStaffOutcome', $event)"
                          placeholder="Staff name / outcome"
                        />
                      </td>
                    </tr>
                  }
                </tbody>
              </table>
            </div>
          </div>
        </section>
      }

      <!-- SECTION B: PRESCRIBED TREATMENT AND EQUIPMENT BY TECHNICIAN -->
      @if (showSection('sectionB')) {
        <section [class]="panelCls + ' overflow-hidden'">
          <header class="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 bg-slate-50 px-5 py-3.5">
            <div class="flex items-center gap-2.5">
              <span class="flex h-7 w-7 items-center justify-center rounded-lg bg-[#6B1D2F] text-xs font-bold text-white">B</span>
              <h4 class="font-semibold text-slate-900">Prescribed treatment and equipment by technician</h4>
            </div>
            <span class="text-xs font-medium text-slate-600">{{ isFrozen() ? 'Locked' : 'Technician Entry' }}</span>
          </header>

          <div class="grid gap-6 p-5 lg:grid-cols-2">
            <!-- LEFT COLUMN -->
            <div class="space-y-4 rounded-xl border border-slate-200 bg-slate-50/40 p-4">
              <label class="grid min-w-0 gap-1.5 text-sm font-medium text-slate-700">
                Dialysis no.
                <input
                  type="text"
                  [disabled]="isFrozen()"
                  [readOnly]="isFrozen()"
                  [class]="inputCls"
                  [ngModel]="form().dialysisNo"
                  (ngModelChange)="setField('dialysisNo', $event)"
                  placeholder="Enter dialysis no."
                />
              </label>

              <label class="grid min-w-0 gap-1.5 text-sm font-medium text-slate-700">
                Dialyser ID
                <input
                  type="text"
                  [disabled]="isFrozen()"
                  [readOnly]="isFrozen()"
                  [class]="inputCls"
                  [ngModel]="form().dialyserId"
                  (ngModelChange)="setField('dialyserId', $event)"
                  placeholder="Enter dialyser ID"
                />
              </label>

              <!-- Dialysate K / Na / bicarbonate on one row -->
              <div class="grid grid-cols-1 gap-3 sm:grid-cols-3">
                <label class="grid min-w-0 gap-1.5 text-sm font-medium text-slate-700">
                  Dialysate K
                  <input
                    type="text"
                    [disabled]="isFrozen()"
                    [readOnly]="isFrozen()"
                    [class]="inputCls"
                    [ngModel]="form().dialysateK"
                    (ngModelChange)="setField('dialysateK', $event)"
                    placeholder="mEq/L"
                  />
                </label>

                <label class="grid min-w-0 gap-1.5 text-sm font-medium text-slate-700">
                  Dialysate Na
                  <input
                    type="text"
                    [disabled]="isFrozen()"
                    [readOnly]="isFrozen()"
                    [class]="inputCls"
                    [ngModel]="form().dialysateNa"
                    (ngModelChange)="setField('dialysateNa', $event)"
                    placeholder="mEq/L"
                  />
                </label>

                <label class="grid min-w-0 gap-1.5 text-sm font-medium text-slate-700">
                  Dialysate bicarbonate
                  <input
                    type="text"
                    [disabled]="isFrozen()"
                    [readOnly]="isFrozen()"
                    [class]="inputCls"
                    [ngModel]="form().dialysateBicarbonate"
                    (ngModelChange)="setField('dialysateBicarbonate', $event)"
                    placeholder="mEq/L"
                  />
                </label>
              </div>

              <label class="grid min-w-0 gap-1.5 text-sm font-medium text-slate-700">
                UF goal
                <input
                  type="text"
                  [disabled]="isFrozen()"
                  [readOnly]="isFrozen()"
                  [class]="inputCls"
                  [ngModel]="form().ufGoal"
                  (ngModelChange)="setField('ufGoal', $event)"
                  placeholder="e.g. 2.5 L"
                />
              </label>

              <div class="grid grid-cols-1 gap-3 sm:grid-cols-3">
                <label class="grid min-w-0 gap-1.5 text-sm font-medium text-slate-700">
                  Heparin agent
                  <input
                    type="text"
                    [disabled]="isFrozen()"
                    [readOnly]="isFrozen()"
                    [class]="inputCls"
                    [ngModel]="form().heparinAgent"
                    (ngModelChange)="setField('heparinAgent', $event)"
                    placeholder="Agent"
                  />
                </label>

                <label class="grid min-w-0 gap-1.5 text-sm font-medium text-slate-700">
                  Heparin order
                  <input
                    type="text"
                    [disabled]="isFrozen()"
                    [readOnly]="isFrozen()"
                    [class]="inputCls"
                    [ngModel]="form().heparinOrder"
                    (ngModelChange)="setField('heparinOrder', $event)"
                    placeholder="Order"
                  />
                </label>

                <label class="grid min-w-0 gap-1.5 text-sm font-medium text-slate-700">
                  Heparin dose
                  <input
                    type="text"
                    [disabled]="isFrozen()"
                    [readOnly]="isFrozen()"
                    [class]="inputCls"
                    [ngModel]="form().heparinDose"
                    (ngModelChange)="setField('heparinDose', $event)"
                    placeholder="Dose"
                  />
                </label>
              </div>
            </div>

            <!-- RIGHT COLUMN -->
            <div class="space-y-4 rounded-xl border border-slate-200 bg-slate-50/40 p-4">
              <div class="pt-1">
                <label
                  [class]="
                    'flex min-h-11 items-center gap-3 rounded-xl border px-3.5 text-sm font-medium cursor-pointer ' +
                    (form().dialyserSingleUse ? 'border-[#6B1D2F] bg-[#fbf5f7] text-[#6B1D2F]' : 'border-slate-200 bg-white text-slate-700')
                  "
                >
                  <input
                    type="checkbox"
                    [disabled]="isFrozen()"
                    [checked]="form().dialyserSingleUse"
                    (change)="setField('dialyserSingleUse', $any($event.target).checked)"
                    class="h-4 w-4 accent-[#6B1D2F]"
                  />
                  <span>Dialyser single use</span>
                </label>
              </div>

              <div class="grid grid-cols-1 gap-3 sm:grid-cols-3">
                <label class="grid min-w-0 gap-1.5 text-sm font-medium text-slate-700">
                  Dialysis duration
                  <input
                    type="number"
                    min="1"
                    step="1"
                    [disabled]="isFrozen()"
                    [readOnly]="isFrozen()"
                    [class]="inputCls"
                    [ngModel]="form().dialysisDuration"
                    (ngModelChange)="setDuration($event)"
                    placeholder="min"
                  />
                </label>

                <label class="grid min-w-0 gap-1.5 text-sm font-medium text-slate-700">
                  Qb
                  <input
                    type="text"
                    [disabled]="isFrozen()"
                    [readOnly]="isFrozen()"
                    [class]="inputCls"
                    [ngModel]="form().qb"
                    (ngModelChange)="setField('qb', $event)"
                    placeholder="mL/min"
                  />
                </label>

                <label class="grid min-w-0 gap-1.5 text-sm font-medium text-slate-700">
                  Qd
                  <input
                    type="text"
                    [disabled]="isFrozen()"
                    [readOnly]="isFrozen()"
                    [class]="inputCls"
                    [ngModel]="form().qd"
                    (ngModelChange)="setField('qd', $event)"
                    placeholder="mL/min"
                  />
                </label>
              </div>

              <div class="grid grid-cols-1 gap-3 sm:grid-cols-3">
                <label class="grid min-w-0 gap-1.5 text-sm font-medium text-slate-700">
                  Acid concentrate type
                  <input
                    type="text"
                    [disabled]="isFrozen()"
                    [readOnly]="isFrozen()"
                    [class]="inputCls"
                    [ngModel]="form().acidConcentrateType"
                    (ngModelChange)="setField('acidConcentrateType', $event)"
                    placeholder="Type"
                  />
                </label>

                <label class="grid min-w-0 gap-1.5 text-sm font-medium text-slate-700">
                  Temp
                  <input
                    type="text"
                    [disabled]="isFrozen()"
                    [readOnly]="isFrozen()"
                    [class]="inputCls"
                    [ngModel]="form().temp"
                    (ngModelChange)="setField('temp', $event)"
                    placeholder="°C"
                  />
                </label>

                <label class="grid min-w-0 gap-1.5 text-sm font-medium text-slate-700">
                  Conductivity
                  <input
                    type="text"
                    [disabled]="isFrozen()"
                    [readOnly]="isFrozen()"
                    [class]="inputCls"
                    [ngModel]="form().conductivity"
                    (ngModelChange)="setField('conductivity', $event)"
                    placeholder="mS/cm"
                  />
                </label>
              </div>

              <div class="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <label class="grid min-w-0 gap-1.5 text-sm font-medium text-slate-700">
                  Needle gauge
                  <input
                    type="text"
                    [disabled]="isFrozen()"
                    [readOnly]="isFrozen()"
                    [class]="inputCls"
                    [ngModel]="form().needleGauge"
                    (ngModelChange)="setField('needleGauge', $event)"
                    placeholder="e.g. 16G"
                  />
                </label>

                <label class="grid min-w-0 gap-1.5 text-sm font-medium text-slate-700">
                  Catheter
                  <input
                    type="text"
                    [disabled]="isFrozen()"
                    [readOnly]="isFrozen()"
                    [class]="inputCls"
                    [ngModel]="form().catheter"
                    (ngModelChange)="setField('catheter', $event)"
                    placeholder="Catheter details"
                  />
                </label>
              </div>
            </div>
          </div>
        </section>
      }

      <!-- SECTION C: TECHNICAL AND INFECTION-CONTROL PRE-USE VERIFICATION -->
      @if (showSection('sectionC')) {
        <section [class]="panelCls + ' overflow-hidden'">
          <header class="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 bg-slate-50 px-5 py-3.5">
            <div class="flex items-center gap-2.5">
              <span class="flex h-7 w-7 items-center justify-center rounded-lg bg-[#6B1D2F] text-xs font-bold text-white">C</span>
              <h4 class="font-semibold text-slate-900">Technical and infection-control pre-use verification</h4>
            </div>
            <span class="text-xs font-medium text-slate-600">{{ isFrozen() ? 'Locked' : 'Technician Entry' }}</span>
          </header>

          <div class="space-y-4 p-5">
            <div class="overflow-x-auto rounded-xl border border-slate-200">
              <table class="w-full min-w-[700px] text-left text-sm">
                <thead class="bg-[#f8f5f7] text-xs font-semibold text-slate-600">
                  <tr>
                    <th class="px-3 py-2.5">CHECK BEFORE START</th>
                    <th class="px-3 py-2.5">Result (Y/N/NA), time / exception</th>
                  </tr>
                </thead>
                <tbody>
                  @for (row of form().preUseChecks; track row.key; let i = $index) {
                    <tr class="border-t border-slate-100">
                      <td class="px-3 py-2.5 font-medium text-slate-800">{{ row.label }}</td>
                      <td class="p-2">
                        <div class="flex flex-wrap items-center gap-3">
                          <div class="flex shrink-0 items-center gap-2" role="group" [attr.aria-label]="row.label + ' Result'">
                            @for (opt of preUseOptions; track opt) {
                              <label
                                [class]="
                                  'flex min-h-9 items-center gap-1.5 rounded-lg border px-2.5 text-xs font-semibold cursor-pointer ' +
                                  (row.result === opt ? 'border-[#6B1D2F] bg-[#fbf5f7] text-[#6B1D2F]' : 'border-slate-200 bg-white text-slate-700')
                                "
                              >
                                <input
                                  type="checkbox"
                                  [disabled]="isFrozen()"
                                  [checked]="row.result === opt"
                                  (change)="togglePreUseResult(i, opt, $any($event.target).checked)"
                                  class="h-3.5 w-3.5 accent-[#6B1D2F]"
                                />
                                {{ opt }}
                              </label>
                            }
                          </div>
                          <input
                            type="text"
                            [attr.aria-label]="row.label + ' time / exception'"
                            [disabled]="isFrozen()"
                            [readOnly]="isFrozen()"
                            [class]="cellCls + ' min-w-44 flex-1'"
                            [ngModel]="row.timeException"
                            (ngModelChange)="updatePreUseTimeException(i, $event)"
                            placeholder="Time / exception"
                          />
                        </div>
                      </td>
                    </tr>
                  }
                </tbody>
              </table>
            </div>

            <p class="rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm font-medium text-amber-950">
              If cleaning, testing, correct identity or safety clearance cannot be confirmed: HOLD use, escalate and record corrective action.
            </p>
          </div>
        </section>
      }

      <!-- SECTION D: MACHINE TURNOVER — LINKED TECHNICAL RECORD (AUTOFETCH) -->
      @if (showSection('sectionD')) {
        <section [class]="panelCls + ' overflow-hidden'">
          <header class="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 bg-[#f9f6f8] px-5 py-3.5">
            <div class="flex items-center gap-2.5">
              <span class="flex h-7 w-7 items-center justify-center rounded-lg bg-[#6B1D2F] text-xs font-bold text-white">D</span>
              <h4 class="font-semibold text-slate-900">Machine turnover — linked technical record (not the full unit cleaning log)</h4>
            </div>
            <span class="inline-flex items-center gap-1.5 rounded-full border border-slate-300 bg-white px-2.5 py-1 text-xs font-semibold text-slate-700">
              <app-icon name="lock" className="h-3.5 w-3.5 text-[#6B1D2F]" />AUTOFETCH · Locked
            </span>
          </header>

          @let t = activeTurnover();
          <div class="grid gap-6 p-5 lg:grid-cols-2">
            <!-- LEFT COLUMN -->
            <div class="space-y-4 rounded-xl border border-slate-200 bg-slate-50/50 p-4">
              <label class="grid min-w-0 gap-1.5 text-xs font-medium text-slate-600">
                <span class="flex items-center justify-between gap-2">
                  <span>Machine asset ID / station</span>
                  <app-icon name="lock" className="h-3 w-3 shrink-0 text-slate-400" />
                </span>
                <input disabled readonly [value]="t.machineAssetStation" placeholder="Unavailable in linked record" [class]="lockedInputCls" />
              </label>

              <label class="grid min-w-0 gap-1.5 text-xs font-medium text-slate-600">
                <span class="flex items-center justify-between gap-2">
                  <span>After-use CLEANING LOG ID</span>
                  <app-icon name="lock" className="h-3 w-3 shrink-0 text-slate-400" />
                </span>
                <input disabled readonly [value]="t.afterUseCleaningLogId" placeholder="Unavailable in linked record" [class]="lockedInputCls" />
              </label>

              <label class="grid min-w-0 gap-1.5 text-xs font-medium text-slate-600">
                <span class="flex items-center justify-between gap-2">
                  <span>Internal disinfection cycle / log ID</span>
                  <app-icon name="lock" className="h-3 w-3 shrink-0 text-slate-400" />
                </span>
                <input disabled readonly [value]="t.internalDisinfectionCycleLogId" placeholder="Unavailable in linked record" [class]="lockedInputCls" />
              </label>

              <fieldset class="grid min-w-0 gap-1.5 text-xs font-medium text-slate-600">
                <legend class="flex items-center justify-between gap-2 text-xs font-medium text-slate-600">
                  <span>Release to next patient: Cleared / HOLD</span>
                  <app-icon name="lock" className="h-3 w-3 shrink-0 text-slate-400" />
                </legend>
                <div class="flex gap-2">
                  @for (opt of ['Cleared', 'HOLD']; track opt) {
                    <label
                      [class]="
                        'flex min-h-11 flex-1 items-center justify-center gap-2 rounded-xl border px-3 text-sm cursor-not-allowed ' +
                        (t.releaseStatus === opt ? 'border-[#6B1D2F] bg-[#fbf5f7] font-semibold text-[#6B1D2F]' : 'border-slate-200 bg-slate-50 text-slate-500')
                      "
                    >
                      <input
                        type="checkbox"
                        disabled
                        [checked]="t.releaseStatus === opt"
                        class="h-4 w-4 accent-[#6B1D2F]"
                      />
                      {{ opt }}
                    </label>
                  }
                </div>
              </fieldset>

              <label class="grid min-w-0 gap-1.5 text-xs font-medium text-slate-600">
                <span class="flex items-center justify-between gap-2">
                  <span>If hold, what reason</span>
                  <app-icon name="lock" className="h-3 w-3 shrink-0 text-slate-400" />
                </span>
                <input disabled readonly [value]="t.holdReason" placeholder="—" [class]="lockedInputCls" />
              </label>
            </div>

            <!-- RIGHT COLUMN -->
            <div class="space-y-4 rounded-xl border border-slate-200 bg-slate-50/50 p-4">
              <label class="grid min-w-0 gap-1.5 text-xs font-medium text-slate-600">
                <span class="flex items-center justify-between gap-2">
                  <span>Completed treatment session ID</span>
                  <app-icon name="lock" className="h-3 w-3 shrink-0 text-slate-400" />
                </span>
                <input disabled readonly [value]="t.completedSessionId" placeholder="Unavailable in linked record" [class]="lockedInputCls" />
              </label>

              <label class="grid min-w-0 gap-1.5 text-xs font-medium text-slate-600">
                <span class="flex items-center justify-between gap-2">
                  <span>External disinfection time</span>
                  <app-icon name="lock" className="h-3 w-3 shrink-0 text-slate-400" />
                </span>
                <input disabled readonly [value]="t.externalDisinfectionTime" placeholder="Unavailable in linked record" [class]="lockedInputCls" />
              </label>

              <label class="grid min-w-0 gap-1.5 text-xs font-medium text-slate-600">
                <span class="flex items-center justify-between gap-2">
                  <span>Scheduled deep-clean due date</span>
                  <app-icon name="lock" className="h-3 w-3 shrink-0 text-slate-400" />
                </span>
                <input disabled readonly [value]="t.scheduledDeepCleanDueDate" placeholder="Unavailable in linked record" [class]="lockedInputCls" />
              </label>

              <div class="grid grid-cols-1 gap-3 sm:grid-cols-3">
                <label class="grid min-w-0 gap-1.5 text-xs font-medium text-slate-600">
                  <span class="flex items-center justify-between gap-2">
                    <span>Verifier name</span>
                    <app-icon name="lock" className="h-3 w-3 shrink-0 text-slate-400" />
                  </span>
                  <input disabled readonly [value]="t.verifierName" placeholder="Unavailable" [class]="lockedInputCls" />
                </label>

                <label class="grid min-w-0 gap-1.5 text-xs font-medium text-slate-600">
                  <span class="flex items-center justify-between gap-2">
                    <span>Sign</span>
                    <app-icon name="lock" className="h-3 w-3 shrink-0 text-slate-400" />
                  </span>
                  <input disabled readonly [value]="t.verifierSign" placeholder="Unavailable" [class]="lockedInputCls" />
                </label>

                <label class="grid min-w-0 gap-1.5 text-xs font-medium text-slate-600">
                  <span class="flex items-center justify-between gap-2">
                    <span>Clearance date/time</span>
                    <app-icon name="lock" className="h-3 w-3 shrink-0 text-slate-400" />
                  </span>
                  <input disabled readonly [value]="t.clearanceDateTime" placeholder="Unavailable" [class]="lockedInputCls" />
                </label>
              </div>
            </div>
          </div>
        </section>
      }

      <!-- Bottom Save / Submit Bar -->
      @if (!isFrozen()) {
        <section [class]="panelCls + ' flex flex-wrap items-center justify-between gap-3 p-4'">
          <p class="text-xs text-slate-600">
            Save to continue editing later. Submitting locks this form permanently.
          </p>
          <div class="flex flex-wrap items-center gap-2">
            <button type="button" [class]="btnCls" (click)="saveDraft()">
              <app-icon name="check" className="h-4 w-4" />Save
            </button>
            <button type="button" [class]="greenCls" (click)="confirmSubmitOpen.set(true)">
              <app-icon name="lock" className="h-4 w-4" />Submit
            </button>
          </div>
        </section>
      }

      <!-- Submit Confirmation Dialog -->
      @if (confirmSubmitOpen() && !isFrozen()) {
        <app-dialog title="Submit Technician Form" (close)="confirmSubmitOpen.set(false)">
          <div class="space-y-4">
            <p class="text-sm leading-6 text-slate-700">
              Are you sure you want to submit the Technician Clinical Form for <strong>{{ patient().name }}</strong>
              (<span class="font-mono">{{ patientUhid() }}</span>)?
            </p>
            <p class="rounded-xl border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900">
              Once submitted, the entire form will be frozen and cannot be modified. Use <strong>Save</strong> if you still need to edit fields later.
            </p>
            <div class="flex flex-wrap justify-end gap-2">
              <button type="button" [class]="btnCls" (click)="confirmSubmitOpen.set(false)">Cancel</button>
              <button type="button" [class]="greenCls" (click)="submitAndFreeze()">
                <app-icon name="lock" className="h-4 w-4" />Confirm Submit
              </button>
            </div>
          </div>
        </app-dialog>
      }
    </div>
  `,
})
export class TechnicianPatientFormComponent {
  private readonly state = inject(DialysisStateService);
  readonly patient = input.required<ClinicalRecord>();
  readonly machines = input.required<Machine[]>();
  readonly bookings = input.required<Booking[]>();

  readonly saveForm = output<TechnicianFormData>();

  readonly activeSection = signal<'all' | TechnicianSectionId>('all');
  readonly confirmSubmitOpen = signal(false);
  readonly statusMessage = signal('');
  readonly statusError = signal(false);
  readonly uhidInput = signal('');
  readonly form = signal<TechnicianFormData>(this.emptyForm());

  readonly sections = TECHNICIAN_SECTION_META;
  readonly preUseOptions: ('Y' | 'N' | 'NA')[] = ['Y', 'N', 'NA'];
  readonly btnCls = BTN_CLS;
  readonly primaryCls = PRIMARY_CLS;
  readonly greenCls = GREEN_CLS;
  readonly inputCls = INPUT_CLS;
  readonly panelCls = PANEL_CLS;
  readonly lockedInputCls =
    'min-h-11 w-full min-w-0 rounded-xl border border-slate-200 bg-slate-50 px-3.5 text-sm font-medium text-slate-800 placeholder:text-slate-500 disabled:cursor-not-allowed disabled:opacity-100';
  readonly cellCls =
    'min-h-10 w-full min-w-0 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-sm text-slate-800 outline-none focus:border-[#9c5a6e] focus:ring-2 focus:ring-[#6B1D2F]/15 disabled:cursor-not-allowed disabled:bg-slate-50 disabled:text-slate-600';
  readonly lockedCellCls =
    'min-h-10 w-full min-w-0 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-sm font-medium text-slate-700 placeholder:text-slate-500 disabled:cursor-not-allowed disabled:opacity-100';

  readonly patientUhid = computed(() => this.patient().uhid || this.patient().id);

  readonly isFrozen = computed(
    () => this.patient().technicianForm?.status === 'submitted' || this.form().status === 'submitted'
  );

  readonly autoSnapshot = computed<TechnicianAutoFetchSnapshot>(() => {
    const u = this.uhidInput().trim() || this.patientUhid();
    return this.state.fetchTechnicianAutoData(u, this.patient());
  });

  readonly activeTurnover = computed(() => {
    if (this.isFrozen() && this.form().turnover) {
      return this.form().turnover!;
    }
    return this.autoSnapshot().turnover;
  });

  readonly lockedFieldGroups = computed(() => {
    const snap = this.autoSnapshot().hisLis;
    return [
      { heading: 'HIS — Patient Details', divider: false, fields: snap.hisFields },
      { heading: 'HIS — Session, Machine & Clinical Details', divider: true, fields: snap.sessionFields },
      { heading: 'LIS — Laboratory & Viral Screening Details', divider: true, fields: snap.lisFields },
    ];
  });

  private lastPatientId = '';
  private lastSavedMarker = '';

  constructor() {
    effect(() => {
      const p = this.patient();
      const tf = p.technicianForm;
      const marker = `${p.id}|${tf?.status || ''}|${tf?.lastSavedAt || ''}|${tf?.submittedAt || ''}`;
      if (this.lastPatientId !== p.id || this.lastSavedMarker !== marker) {
        this.lastPatientId = p.id;
        this.lastSavedMarker = marker;
        const defaultUhid = tf?.uhidFetched || p.uhid || p.id;
        this.uhidInput.set(defaultUhid);
        const snap = this.state.fetchTechnicianAutoData(defaultUhid, p);
        this.form.set(buildInitialTechnicianForm(p, snap, defaultUhid));
        this.statusMessage.set('');
        this.statusError.set(false);
      }
    });
  }

  private emptyForm(): TechnicianFormData {
    return {
      status: 'draft',
      uhidFetched: '',
      itemChecks: [],
      dialysisNo: '',
      dialyserId: '',
      dialysateK: '',
      dialysateNa: '',
      dialysateBicarbonate: '',
      ufGoal: '',
      heparinAgent: '',
      heparinOrder: '',
      heparinDose: '',
      dialyserSingleUse: false,
      dialysisDuration: '',
      qb: '',
      qd: '',
      acidConcentrateType: '',
      temp: '',
      conductivity: '',
      needleGauge: '',
      catheter: '',
      preUseChecks: [],
    };
  }

  showSection(id: TechnicianSectionId): boolean {
    const sel = this.activeSection();
    return sel === 'all' || sel === id;
  }

  formatTime(iso: string): string {
    return new Date(iso).toLocaleString();
  }

  onUhidChange(nextUhid: string): void {
    if (this.isFrozen()) return;
    this.uhidInput.set(nextUhid);
    const snap = this.state.fetchTechnicianAutoData(nextUhid, this.patient());
    this.form.update(curr => ({
      ...curr,
      uhidFetched: nextUhid.trim(),
      itemChecks: curr.itemChecks.map(row =>
        row.key === 'hbv_counselling' || row.performedDateAuto
          ? { ...row, performedDate: snap.hbvCounsellingPerformedDate, performedDateAuto: true }
          : row
      ),
      turnover: { ...snap.turnover },
    }));
  }

  setField<K extends keyof TechnicianFormData>(key: K, value: TechnicianFormData[K]): void {
    if (this.isFrozen()) return;
    this.form.update(curr => ({ ...curr, [key]: value }));
  }

  setDuration(value: unknown): void {
    const str = value === null || value === undefined ? '' : String(value);
    this.setField('dialysisDuration', str);
  }

  updateItemCheck(index: number, field: 'performedDate' | 'responsibleStaffOutcome', value: string): void {
    if (this.isFrozen()) return;
    this.form.update(curr => {
      const next = cloneTechnicianForm(curr);
      const target = next.itemChecks[index];
      if (!target) return curr;
      if (field === 'performedDate' && (target.performedDateAuto || target.key === 'hbv_counselling')) {
        return curr;
      }
      next.itemChecks[index] = { ...target, [field]: value };
      return next;
    });
  }

  togglePreUseResult(index: number, opt: 'Y' | 'N' | 'NA', checked: boolean): void {
    if (this.isFrozen()) return;
    this.form.update(curr => {
      const next = cloneTechnicianForm(curr);
      const target = next.preUseChecks[index];
      if (!target) return curr;
      const result: TechnicianCheckResult = checked ? opt : '';
      next.preUseChecks[index] = { ...target, result };
      return next;
    });
  }

  updatePreUseTimeException(index: number, value: string): void {
    if (this.isFrozen()) return;
    this.form.update(curr => {
      const next = cloneTechnicianForm(curr);
      const target = next.preUseChecks[index];
      if (!target) return curr;
      next.preUseChecks[index] = { ...target, timeException: value };
      return next;
    });
  }

  saveDraft(): void {
    if (this.isFrozen()) return;
    const payload: TechnicianFormData = {
      ...cloneTechnicianForm(this.form()),
      uhidFetched: this.uhidInput().trim() || this.patientUhid(),
      status: 'draft',
    };
    const result = this.state.saveTechnicianForm(this.patient(), payload);
    if (!result.ok || !result.record?.technicianForm) {
      this.statusError.set(true);
      this.statusMessage.set(result.message);
      return;
    }
    const saved = result.record.technicianForm;
    this.lastSavedMarker = `${this.patient().id}|${saved.status}|${saved.lastSavedAt || ''}|${saved.submittedAt || ''}`;
    this.form.set(cloneTechnicianForm(saved));
    this.saveForm.emit(saved);
    this.statusError.set(false);
    this.statusMessage.set('Saved. You can continue editing before submitting.');
  }

  submitAndFreeze(): void {
    if (this.isFrozen()) return;
    const payload: TechnicianFormData = {
      ...cloneTechnicianForm(this.form()),
      uhidFetched: this.uhidInput().trim() || this.patientUhid(),
      status: 'submitted',
    };
    const result = this.state.saveTechnicianForm(this.patient(), payload);
    this.confirmSubmitOpen.set(false);
    if (!result.ok || !result.record?.technicianForm) {
      this.statusError.set(true);
      this.statusMessage.set(result.message);
      return;
    }
    const saved = result.record.technicianForm;
    this.lastSavedMarker = `${this.patient().id}|${saved.status}|${saved.lastSavedAt || ''}|${saved.submittedAt || ''}`;
    this.form.set(cloneTechnicianForm(saved));
    this.saveForm.emit(saved);
    this.statusError.set(false);
    this.statusMessage.set('Form submitted and permanently locked.');
  }
}
