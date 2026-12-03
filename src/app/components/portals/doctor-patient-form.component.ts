import { Component, computed, effect, inject, input, output, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import {
  Booking,
  BTN_CLS,
  CapaLinkageRow,
  ClinicalRecord,
  DoctorComplicationRecordRow,
  DoctorFormData,
  DoctorHcvChronologyRow,
  DoctorHisLisSnapshot,
  DoctorPrescriptionChangeRow,
  DoctorShiftCode,
  GREEN_CLS,
  INPUT_CLS,
  Machine,
  PANEL_CLS,
  PRIMARY_CLS,
} from '../../models/dialysis.models';
import { DialysisStateService } from '../../services/dialysis-state.service';
import { DialogComponent } from '../shared/dialog.component';
import { IconComponent } from '../shared/icon.component';

const DOCTOR_SECTION_META = [
  { id: 'autofetch', num: 1, title: 'HIS & LIS Auto-Fetched Patient & Lab Details', badge: 'Locked' },
  { id: 'capa', num: 2, title: 'Section A · Patient-Level CAPA Linkage', badge: 'Doctor Entry' },
  { id: 'complications', num: 3, title: 'Section B · Date of Complication & Details', badge: 'Doctor Entry' },
  { id: 'precautions', num: 4, title: 'Section C · Patient-specific access precautions / planned intervention', badge: 'Doctor Entry' },
  { id: 'changes', num: 5, title: 'Section D · Prescription Change / Modification Records', badge: 'Doctor Entry' },
  { id: 'hcv', num: 6, title: 'Section E · HCV Chronology & D3 Specialist Advisory', badge: 'LIS + Chronology' },
] as const;

type DoctorSectionId = (typeof DOCTOR_SECTION_META)[number]['id'];

function cloneDoctorForm(src: DoctorFormData): DoctorFormData {
  return {
    ...src,
    assignedShift: [...(src.assignedShift || [])],
    capaLinkage: (src.capaLinkage || []).map(r => ({ ...r })),
    complicationRecords: (src.complicationRecords || []).map(r => ({ ...r })),
    prescriptionChanges: (src.prescriptionChanges || []).map(r => ({ ...r })),
    hcvChronology: (src.hcvChronology || []).map(r => ({ ...r })),
    d3ReviewDate: src.d3ReviewDate ?? '',
    d3FindingsInfectionStatus: src.d3FindingsInfectionStatus ?? '',
    d3SpecificInstructionNextDue: src.d3SpecificInstructionNextDue ?? '',
    d3SpecialistNameSignature: src.d3SpecialistNameSignature ?? '',
  };
}

function mergeHcvRows(
  existingRows: DoctorHcvChronologyRow[],
  lisRows: DoctorHcvChronologyRow[]
): DoctorHcvChronologyRow[] {
  const merged = existingRows.map(r => ({ ...r }));
  const seen = new Set(
    merged.map(r =>
      (
        r.id ||
        `${r.source}|${r.specimenDate}|${r.antiHcvAssayResult}|${r.rnaResultIuMlLod}|${r.labReportId}`
      ).toLowerCase()
    )
  );
  for (const row of lisRows) {
    const key = (
      row.id ||
      `${row.source}|${row.specimenDate}|${row.antiHcvAssayResult}|${row.rnaResultIuMlLod}|${row.labReportId}`
    ).toLowerCase();
    if (!seen.has(key)) {
      seen.add(key);
      merged.push({ ...row });
    }
  }
  return merged.sort((a, b) => {
    if (a.specimenDate && b.specimenDate) return a.specimenDate.localeCompare(b.specimenDate);
    if (a.specimenDate) return -1;
    if (b.specimenDate) return 1;
    return 0;
  });
}

function buildInitialDoctorForm(
  patient: ClinicalRecord,
  lisRows: DoctorHcvChronologyRow[],
  defaultUhid: string
): DoctorFormData {
  const existing = patient.doctorForm;
  if (existing) {
    const cloned = cloneDoctorForm(existing);
    if (!cloned.uhidFetched) cloned.uhidFetched = defaultUhid;
    if (!cloned.capaLinkage.length) {
      cloned.capaLinkage = [{ reference: '', actionDueDate: '', owner: '', closureEvidence: '' }];
    }
    if (!cloned.complicationRecords.length) {
      cloned.complicationRecords = [{ dateAndDetails: '', accessEventIntervention: '', clinicianOutcome: '' }];
    }
    if (!cloned.prescriptionChanges.length) {
      cloned.prescriptionChanges = [{ changeDateTime: '', parameter: '', indication: '', newOrder: '', authorizedPrescriberRegNo: '' }];
    }
    if (existing.status !== 'submitted') {
      cloned.hcvChronology = mergeHcvRows(cloned.hcvChronology, lisRows);
    }
    return cloned;
  }

  return {
    status: 'draft',
    uhidFetched: defaultUhid,
    capaLinkage: [{ reference: '', actionDueDate: '', owner: '', closureEvidence: '' }],
    complicationRecords: [{ dateAndDetails: '', accessEventIntervention: '', clinicianOutcome: '' }],
    prescriptionFirstIssued: '',
    reviewedDate: '',
    frequencyDays: '',
    assignedShift: [],
    modality: '',
    membrane: '',
    dialyserSpecification: '',
    sessionDurationMin: '',
    qbQd: '',
    targetDryWeightUfPlan: '',
    dialysateComposition: '',
    dialysateTemperature: '',
    anticoagulationAgentDose: '',
    regularMedicinesDoseFrequency: '',
    prescriptionChanges: [{ changeDateTime: '', parameter: '', indication: '', newOrder: '', authorizedPrescriberRegNo: '' }],
    hcvChronology: mergeHcvRows([], lisRows),
    d3ReviewDate: '',
    d3FindingsInfectionStatus: '',
    d3SpecificInstructionNextDue: '',
    d3SpecialistNameSignature: '',
  };
}

@Component({
  selector: 'app-doctor-patient-form',
  standalone: true,
  imports: [FormsModule, IconComponent, DialogComponent],
  template: `
    <div class="space-y-4">
      <!-- Top Form Status & Section Selector -->
      <section [class]="panelCls + ' p-4 md:p-5'">
        <div class="flex flex-wrap items-start justify-between gap-3">
          <div class="min-w-0">
            <div class="flex flex-wrap items-center gap-2.5">
              <h3 class="text-lg font-semibold text-slate-900">Doctor Clinical Form</h3>
              @if (isFrozen()) {
                <span class="inline-flex items-center gap-1.5 rounded-full border border-emerald-200 bg-emerald-50 px-3 py-1 text-xs font-semibold text-emerald-800">
                  <app-icon name="lock" className="h-3.5 w-3.5" />Submitted
                </span>
              } @else if (patient().doctorForm?.lastSavedAt) {
                <span class="inline-flex items-center gap-1.5 rounded-full border border-amber-200 bg-amber-50 px-3 py-1 text-xs font-semibold text-amber-900">
                  <app-icon name="clock" className="h-3.5 w-3.5" />Saved
                </span>
              } @else {
                <span class="inline-flex items-center gap-1.5 rounded-full border border-slate-200 bg-slate-100 px-3 py-1 text-xs font-semibold text-slate-700">
                  Not Started
                </span>
              }
            </div>

            @if (isFrozen() || patient().doctorForm?.lastSavedAt) {
              <p class="mt-1.5 text-sm text-slate-600">
                @if (isFrozen()) {
                  Submitted by {{ patient().doctorForm?.submittedBy || 'Doctor' }}
                  @if (patient().doctorForm?.submittedAt) {
                    on {{ formatTime(patient().doctorForm!.submittedAt!) }}
                  }
                  · All fields are locked.
                } @else if (patient().doctorForm?.lastSavedAt) {
                  <span class="font-medium text-slate-700">Last saved {{ formatTime(patient().doctorForm!.lastSavedAt!) }}.</span>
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
              aria-label="Doctor form section"
              [class]="inputCls"
              [ngModel]="activeSection()"
              (ngModelChange)="activeSection.set($event)"
            >
              <option value="all">All Sections (6)</option>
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
                  Patient UHID (Auto-Fetches HIS &amp; LIS)
                  <input
                    aria-label="Patient UHID for HIS and LIS auto-fetch"
                    [disabled]="isFrozen()"
                    [class]="inputCls"
                    [ngModel]="uhidInput()"
                    (ngModelChange)="onUhidChange($event)"
                    placeholder="Enter UHID (e.g. 2563-1024)"
                  />
                </label>
                @if (!isFrozen() && uhidInput().trim() !== patientUhid()) {
                  <button type="button" [class]="btnCls" (click)="onUhidChange(patientUhid())">
                    Reset to Patient UHID ({{ patientUhid() }})
                  </button>
                }
              </div>
              <p class="mt-2 text-xs font-medium text-slate-700">
                @if (hisLisSnapshot().found) {
                  HIS &amp; LIS records automatically fetched for UHID <span class="font-mono font-semibold">{{ hisLisSnapshot().uhid }}</span>. All fetched values are read-only.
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

      <!-- SECTION 2 (SECTION A): PATIENT-LEVEL CAPA LINKAGE -->
      @if (showSection('capa')) {
        <section [class]="panelCls + ' overflow-hidden'">
          <header class="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 bg-slate-50 px-5 py-3.5">
            <div class="flex items-center gap-2.5">
              <span class="flex h-7 w-7 items-center justify-center rounded-lg bg-[#6B1D2F] text-xs font-bold text-white">A</span>
              <h4 class="font-semibold text-slate-900">Patient-Level CAPA Linkage</h4>
            </div>
            <span class="text-xs font-medium text-slate-600">{{ isFrozen() ? 'Locked' : 'Doctor Entry' }}</span>
          </header>

          <div class="space-y-3 p-5">
            <div class="flex flex-wrap items-center justify-between gap-2">
              <p class="text-xs text-slate-600">Record HICC / CAPA linkage actions, ownership, and verified closure evidence.</p>
              @if (!isFrozen()) {
                <button type="button" [class]="btnCls" (click)="addCapaRow()">
                  <app-icon name="plus" className="h-4 w-4" />Add Row
                </button>
              }
            </div>

            <div class="overflow-x-auto rounded-xl border border-slate-200">
              <table class="w-full min-w-[700px] text-left text-sm">
                <thead class="bg-[#f8f5f7] text-xs font-semibold text-slate-600">
                  <tr>
                    <th class="px-3 py-2.5">HICC / CAPA Reference</th>
                    <th class="px-3 py-2.5">Patient-Level Action / Due Date</th>
                    <th class="px-3 py-2.5">Owner</th>
                    <th class="px-3 py-2.5">Verified Closure Evidence</th>
                    @if (!isFrozen()) {
                      <th class="w-16 px-3 py-2.5 text-center">Action</th>
                    }
                  </tr>
                </thead>
                <tbody>
                  @for (row of form().capaLinkage; track $index; let i = $index) {
                    <tr class="border-t border-slate-100 align-top">
                      <td class="p-2">
                        <textarea
                          rows="2"
                          aria-label="HICC / CAPA Reference"
                          [disabled]="isFrozen()"
                          [readOnly]="isFrozen()"
                          [class]="cellAreaCls"
                          [ngModel]="row.reference"
                          (ngModelChange)="updateRow('capaLinkage', i, 'reference', $event)"
                          placeholder="CAPA reference"
                        ></textarea>
                      </td>
                      <td class="p-2">
                        <textarea
                          rows="2"
                          aria-label="Patient-Level Action / Due Date"
                          [disabled]="isFrozen()"
                          [readOnly]="isFrozen()"
                          [class]="cellAreaCls"
                          [ngModel]="row.actionDueDate"
                          (ngModelChange)="updateRow('capaLinkage', i, 'actionDueDate', $event)"
                          placeholder="Action & due date"
                        ></textarea>
                      </td>
                      <td class="p-2">
                        <textarea
                          rows="2"
                          aria-label="Owner"
                          [disabled]="isFrozen()"
                          [readOnly]="isFrozen()"
                          [class]="cellAreaCls"
                          [ngModel]="row.owner"
                          (ngModelChange)="updateRow('capaLinkage', i, 'owner', $event)"
                          placeholder="Doctor / assigned owner"
                        ></textarea>
                      </td>
                      <td class="p-2">
                        <textarea
                          rows="2"
                          aria-label="Verified Closure Evidence"
                          [disabled]="isFrozen()"
                          [readOnly]="isFrozen()"
                          [class]="cellAreaCls"
                          [ngModel]="row.closureEvidence"
                          (ngModelChange)="updateRow('capaLinkage', i, 'closureEvidence', $event)"
                          placeholder="Verification summary"
                        ></textarea>
                      </td>
                      @if (!isFrozen()) {
                        <td class="p-2 text-center align-middle">
                          <button type="button" class="text-xs font-semibold text-red-700 hover:underline cursor-pointer" (click)="removeRow('capaLinkage', i)">
                            Remove
                          </button>
                        </td>
                      }
                    </tr>
                  }
                </tbody>
              </table>
            </div>
          </div>
        </section>
      }

      <!-- SECTION 3 (SECTION B): DATE OF COMPLICATION & DETAILS -->
      @if (showSection('complications')) {
        <section [class]="panelCls + ' overflow-hidden'">
          <header class="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 bg-slate-50 px-5 py-3.5">
            <div class="flex items-center gap-2.5">
              <span class="flex h-7 w-7 items-center justify-center rounded-lg bg-[#6B1D2F] text-xs font-bold text-white">B</span>
              <h4 class="font-semibold text-slate-900">Date of Complication &amp; Details</h4>
            </div>
            <span class="text-xs font-medium text-slate-600">{{ isFrozen() ? 'Locked' : 'Doctor Entry' }}</span>
          </header>

          <div class="space-y-3 p-5">
            <div class="flex flex-wrap items-center justify-between gap-2">
              <p class="text-xs text-slate-600">Document access events, complications, interventions, and clinical outcomes.</p>
              @if (!isFrozen()) {
                <button type="button" [class]="btnCls" (click)="addComplicationRecordRow()">
                  <app-icon name="plus" className="h-4 w-4" />Add Row
                </button>
              }
            </div>

            <div class="overflow-x-auto rounded-xl border border-slate-200">
              <table class="w-full min-w-[660px] text-left text-sm">
                <thead class="bg-[#f8f5f7] text-xs font-semibold text-slate-600">
                  <tr>
                    <th class="px-3 py-2.5">Date of Complication &amp; Details</th>
                    <th class="px-3 py-2.5">Access Event / Complication / Intervention</th>
                    <th class="px-3 py-2.5">Treating Clinician / Outcome</th>
                    @if (!isFrozen()) {
                      <th class="w-16 px-3 py-2.5 text-center">Action</th>
                    }
                  </tr>
                </thead>
                <tbody>
                  @for (row of form().complicationRecords; track $index; let i = $index) {
                    <tr class="border-t border-slate-100 align-top">
                      <td class="p-2">
                        <textarea
                          rows="2"
                          aria-label="Date of Complication & Details"
                          [disabled]="isFrozen()"
                          [readOnly]="isFrozen()"
                          [class]="cellAreaCls"
                          [ngModel]="row.dateAndDetails"
                          (ngModelChange)="updateRow('complicationRecords', i, 'dateAndDetails', $event)"
                          placeholder="Date & clinical details"
                        ></textarea>
                      </td>
                      <td class="p-2">
                        <textarea
                          rows="2"
                          aria-label="Access Event / Complication / Intervention"
                          [disabled]="isFrozen()"
                          [readOnly]="isFrozen()"
                          [class]="cellAreaCls"
                          [ngModel]="row.accessEventIntervention"
                          (ngModelChange)="updateRow('complicationRecords', i, 'accessEventIntervention', $event)"
                          placeholder="Event, complication & intervention"
                        ></textarea>
                      </td>
                      <td class="p-2">
                        <textarea
                          rows="2"
                          aria-label="Treating Clinician / Outcome"
                          [disabled]="isFrozen()"
                          [readOnly]="isFrozen()"
                          [class]="cellAreaCls"
                          [ngModel]="row.clinicianOutcome"
                          (ngModelChange)="updateRow('complicationRecords', i, 'clinicianOutcome', $event)"
                          placeholder="Clinician & outcome"
                        ></textarea>
                      </td>
                      @if (!isFrozen()) {
                        <td class="p-2 text-center align-middle">
                          <button type="button" class="text-xs font-semibold text-red-700 hover:underline cursor-pointer" (click)="removeRow('complicationRecords', i)">
                            Remove
                          </button>
                        </td>
                      }
                    </tr>
                  }
                </tbody>
              </table>
            </div>
          </div>
        </section>
      }

      <!-- SECTION 4 (SECTION C): PATIENT-SPECIFIC ACCESS PRECAUTIONS / PLANNED INTERVENTION -->
      @if (showSection('precautions')) {
        <section [class]="panelCls + ' overflow-hidden'">
          <header class="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 bg-slate-50 px-5 py-3.5">
            <div class="flex items-center gap-2.5">
              <span class="flex h-7 w-7 items-center justify-center rounded-lg bg-[#6B1D2F] text-xs font-bold text-white">C</span>
              <h4 class="font-semibold text-slate-900">Patient-specific access precautions / planned intervention</h4>
            </div>
            <span class="text-xs font-medium text-slate-600">{{ isFrozen() ? 'Locked' : 'Doctor Entry' }}</span>
          </header>

          <div class="space-y-6 p-5">
            <div class="border-b border-slate-100 pb-3">
              <h5 class="text-sm font-semibold text-slate-900">A6–A8. Standing dialysis prescription and infection baseline</h5>
              <p class="mt-0.5 text-xs font-medium text-slate-600">A6. Physician-authorised standing dialysis prescription</p>
            </div>

            <!-- A. PRESCRIPTION DETAILS -->
            <div class="space-y-3">
              <h6 class="text-xs font-bold uppercase tracking-wider text-[#6B1D2F]">A. Prescription Details</h6>
              <div class="grid gap-4 md:grid-cols-2 lg:grid-cols-4">
                <label class="grid min-w-0 gap-1.5 text-sm font-medium text-slate-700">
                  Prescription first issued
                  <input
                    type="date"
                    [disabled]="isFrozen()"
                    [readOnly]="isFrozen()"
                    [class]="inputCls"
                    [ngModel]="form().prescriptionFirstIssued"
                    (ngModelChange)="setField('prescriptionFirstIssued', $event)"
                  />
                </label>

                <label class="grid min-w-0 gap-1.5 text-sm font-medium text-slate-700">
                  Reviewed date
                  <input
                    type="date"
                    [disabled]="isFrozen()"
                    [readOnly]="isFrozen()"
                    [class]="inputCls"
                    [ngModel]="form().reviewedDate"
                    (ngModelChange)="setField('reviewedDate', $event)"
                  />
                </label>

                <label class="grid min-w-0 gap-1.5 text-sm font-medium text-slate-700">
                  Frequency days
                  <input
                    type="text"
                    [disabled]="isFrozen()"
                    [readOnly]="isFrozen()"
                    [class]="inputCls"
                    [ngModel]="form().frequencyDays"
                    (ngModelChange)="setField('frequencyDays', $event)"
                    placeholder="e.g. 3 days/week"
                  />
                </label>

                <fieldset class="grid min-w-0 gap-1.5 text-sm font-medium text-slate-700">
                  <legend class="text-sm font-medium text-slate-700">Assigned shift</legend>
                  <div class="flex gap-2">
                    @for (shift of shiftOptions; track shift) {
                      <label
                        [class]="
                          'flex min-h-11 flex-1 items-center justify-center gap-2 rounded-xl border px-3 text-sm cursor-pointer ' +
                          (hasShift(shift) ? 'border-[#6B1D2F] bg-[#fbf5f7] font-semibold text-[#6B1D2F]' : 'border-slate-200 bg-white')
                        "
                      >
                        <input
                          type="checkbox"
                          [disabled]="isFrozen()"
                          [checked]="hasShift(shift)"
                          (change)="toggleShift(shift, $any($event.target).checked)"
                          class="h-4 w-4 accent-[#6B1D2F]"
                        />
                        {{ shift }}
                      </label>
                    }
                  </div>
                </fieldset>
              </div>
            </div>

            <!-- B. DIALYSIS PRESCRIPTION PARAMETERS -->
            <div class="space-y-3 border-t border-slate-100 pt-5">
              <h6 class="text-xs font-bold uppercase tracking-wider text-[#6B1D2F]">B. Dialysis Prescription Parameters</h6>
              <div class="grid gap-4 md:grid-cols-2">
                <label class="grid min-w-0 gap-1.5 text-sm font-medium text-slate-700">
                  Modality
                  <input
                    type="text"
                    [disabled]="isFrozen()"
                    [readOnly]="isFrozen()"
                    [class]="inputCls"
                    [ngModel]="form().modality"
                    (ngModelChange)="setField('modality', $event)"
                    placeholder="e.g. Conventional HD / HDF"
                  />
                </label>

                <label class="grid min-w-0 gap-1.5 text-sm font-medium text-slate-700">
                  Membrane
                  <input
                    type="text"
                    [disabled]="isFrozen()"
                    [readOnly]="isFrozen()"
                    [class]="inputCls"
                    [ngModel]="form().membrane"
                    (ngModelChange)="setField('membrane', $event)"
                    placeholder="e.g. High-flux Polysulfone"
                  />
                </label>

                <label class="grid min-w-0 gap-1.5 text-sm font-medium text-slate-700">
                  Dialyser specification
                  <input
                    type="text"
                    [disabled]="isFrozen()"
                    [readOnly]="isFrozen()"
                    [class]="inputCls"
                    [ngModel]="form().dialyserSpecification"
                    (ngModelChange)="setField('dialyserSpecification', $event)"
                    placeholder="e.g. F60S / FX80"
                  />
                </label>

                <label class="grid min-w-0 gap-1.5 text-sm font-medium text-slate-700">
                  Session duration (min)
                  <input
                    type="number"
                    min="1"
                    step="1"
                    [disabled]="isFrozen()"
                    [readOnly]="isFrozen()"
                    [class]="inputCls"
                    [ngModel]="form().sessionDurationMin"
                    (ngModelChange)="setSessionDuration($event)"
                    placeholder="e.g. 240"
                  />
                </label>

                <label class="grid min-w-0 gap-1.5 text-sm font-medium text-slate-700">
                  Qb (mL/min) / Qd (mL/min)
                  <input
                    type="text"
                    [disabled]="isFrozen()"
                    [readOnly]="isFrozen()"
                    [class]="inputCls"
                    [ngModel]="form().qbQd"
                    (ngModelChange)="setField('qbQd', $event)"
                    placeholder="e.g. 300 / 500"
                  />
                </label>

                <label class="grid min-w-0 gap-1.5 text-sm font-medium text-slate-700">
                  Target dry weight / Usual UF plan
                  <input
                    type="text"
                    [disabled]="isFrozen()"
                    [readOnly]="isFrozen()"
                    [class]="inputCls"
                    [ngModel]="form().targetDryWeightUfPlan"
                    (ngModelChange)="setField('targetDryWeightUfPlan', $event)"
                    placeholder="e.g. 64.5 kg / Max 10 mL/kg/hr"
                  />
                </label>

                <label class="grid min-w-0 gap-1.5 text-sm font-medium text-slate-700">
                  Dialysate Na / K / Ca / HCO3
                  <input
                    type="text"
                    [disabled]="isFrozen()"
                    [readOnly]="isFrozen()"
                    [class]="inputCls"
                    [ngModel]="form().dialysateComposition"
                    (ngModelChange)="setField('dialysateComposition', $event)"
                    placeholder="e.g. Na 138 / K 2.0 / Ca 1.5 / HCO3 35"
                  />
                </label>

                <label class="grid min-w-0 gap-1.5 text-sm font-medium text-slate-700">
                  Dialysate Temperature
                  <input
                    type="text"
                    [disabled]="isFrozen()"
                    [readOnly]="isFrozen()"
                    [class]="inputCls"
                    [ngModel]="form().dialysateTemperature"
                    (ngModelChange)="setField('dialysateTemperature', $event)"
                    placeholder="e.g. 36.5 °C"
                  />
                </label>

                <label class="grid min-w-0 gap-1.5 text-sm font-medium text-slate-700">
                  Anticoagulation Agent and dose
                  <input
                    type="text"
                    [disabled]="isFrozen()"
                    [readOnly]="isFrozen()"
                    [class]="inputCls"
                    [ngModel]="form().anticoagulationAgentDose"
                    (ngModelChange)="setField('anticoagulationAgentDose', $event)"
                    placeholder="e.g. Unfractionated Heparin 2500 IU bolus + 1000 IU/hr"
                  />
                </label>

                <label class="grid min-w-0 gap-1.5 text-sm font-medium text-slate-700">
                  Regular Medicines (ESA / iron / other) Dose and Frequency
                  <input
                    type="text"
                    [disabled]="isFrozen()"
                    [readOnly]="isFrozen()"
                    [class]="inputCls"
                    [ngModel]="form().regularMedicinesDoseFrequency"
                    (ngModelChange)="setField('regularMedicinesDoseFrequency', $event)"
                    placeholder="e.g. Erythropoietin 4000 IU SC weekly, Iron sucrose 100 mg"
                  />
                </label>
              </div>
            </div>
          </div>
        </section>
      }

      <!-- SECTION 5 (SECTION D): PRESCRIPTION CHANGE / MODIFICATION RECORDS -->
      @if (showSection('changes')) {
        <section [class]="panelCls + ' overflow-hidden'">
          <header class="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 bg-slate-50 px-5 py-3.5">
            <div class="flex items-center gap-2.5">
              <span class="flex h-7 w-7 items-center justify-center rounded-lg bg-[#6B1D2F] text-xs font-bold text-white">D</span>
              <h4 class="font-semibold text-slate-900">Prescription Change / Modification Records</h4>
            </div>
            <span class="text-xs font-medium text-slate-600">{{ isFrozen() ? 'Locked' : 'Doctor Entry' }}</span>
          </header>

          <div class="space-y-3 p-5">
            <div class="flex flex-wrap items-center justify-between gap-2">
              <p class="text-xs text-slate-600">Record every prescription modification with indication, new order, and prescriber registration.</p>
              @if (!isFrozen()) {
                <button type="button" [class]="btnCls" (click)="addPrescriptionChangeRow()">
                  <app-icon name="plus" className="h-4 w-4" />Add Row
                </button>
              }
            </div>

            <div class="overflow-x-auto rounded-xl border border-slate-200">
              <table class="w-full min-w-[780px] text-left text-sm">
                <thead class="bg-[#f8f5f7] text-xs font-semibold text-slate-600">
                  <tr>
                    <th class="px-3 py-2.5">Change Date/Time</th>
                    <th class="px-3 py-2.5">Parameter</th>
                    <th class="px-3 py-2.5">Indication</th>
                    <th class="px-3 py-2.5">New Order</th>
                    <th class="px-3 py-2.5">Authorized Prescriber / Registration No.</th>
                    @if (!isFrozen()) {
                      <th class="w-16 px-3 py-2.5 text-center">Action</th>
                    }
                  </tr>
                </thead>
                <tbody>
                  @for (row of form().prescriptionChanges; track $index; let i = $index) {
                    <tr class="border-t border-slate-100">
                      <td class="p-2">
                        <input
                          type="datetime-local"
                          aria-label="Change Date/Time"
                          [disabled]="isFrozen()"
                          [readOnly]="isFrozen()"
                          [class]="cellCls"
                          [ngModel]="row.changeDateTime"
                          (ngModelChange)="updateRow('prescriptionChanges', i, 'changeDateTime', $event)"
                        />
                      </td>
                      <td class="p-2">
                        <input
                          type="text"
                          aria-label="Parameter"
                          [disabled]="isFrozen()"
                          [readOnly]="isFrozen()"
                          [class]="cellCls"
                          [ngModel]="row.parameter"
                          (ngModelChange)="updateRow('prescriptionChanges', i, 'parameter', $event)"
                          placeholder="Parameter"
                        />
                      </td>
                      <td class="p-2">
                        <input
                          type="text"
                          aria-label="Indication"
                          [disabled]="isFrozen()"
                          [readOnly]="isFrozen()"
                          [class]="cellCls"
                          [ngModel]="row.indication"
                          (ngModelChange)="updateRow('prescriptionChanges', i, 'indication', $event)"
                          placeholder="Clinical indication"
                        />
                      </td>
                      <td class="p-2">
                        <input
                          type="text"
                          aria-label="New Order"
                          [disabled]="isFrozen()"
                          [readOnly]="isFrozen()"
                          [class]="cellCls"
                          [ngModel]="row.newOrder"
                          (ngModelChange)="updateRow('prescriptionChanges', i, 'newOrder', $event)"
                          placeholder="Updated order"
                        />
                      </td>
                      <td class="p-2">
                        <input
                          type="text"
                          aria-label="Authorized Prescriber / Registration No."
                          [disabled]="isFrozen()"
                          [readOnly]="isFrozen()"
                          [class]="cellCls"
                          [ngModel]="row.authorizedPrescriberRegNo"
                          (ngModelChange)="updateRow('prescriptionChanges', i, 'authorizedPrescriberRegNo', $event)"
                          placeholder="Dr. Name / Reg. No."
                        />
                      </td>
                      @if (!isFrozen()) {
                        <td class="p-2 text-center">
                          <button type="button" class="text-xs font-semibold text-red-700 hover:underline cursor-pointer" (click)="removeRow('prescriptionChanges', i)">
                            Remove
                          </button>
                        </td>
                      }
                    </tr>
                  }
                </tbody>
              </table>
            </div>
          </div>
        </section>
      }

      <!-- SECTION 6 (SECTION E): HCV CHRONOLOGY -->
      @if (showSection('hcv')) {
        <section [class]="panelCls + ' overflow-hidden'">
          <header class="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 bg-slate-50 px-5 py-3.5">
            <div class="flex items-center gap-2.5">
              <span class="flex h-7 w-7 items-center justify-center rounded-lg bg-[#6B1D2F] text-xs font-bold text-white">E</span>
              <h4 class="font-semibold text-slate-900">HCV chronology – preserve the laboratory method and the entire result sequence</h4>
            </div>
            <span class="text-xs font-medium text-slate-600">{{ isFrozen() ? 'Locked' : 'LIS Auto-Fetch · Chronological' }}</span>
          </header>

          <div class="space-y-3 p-5">
            <div class="flex flex-wrap items-center justify-between gap-2">
              <p class="text-xs text-slate-600">
                LIS laboratory entries are automatically fetched in chronological order, locked against modification, and preserved without overwriting or duplicating historical results.
              </p>
              @if (!isFrozen()) {
                <button type="button" [class]="btnCls" (click)="addHcvRow()">
                  <app-icon name="plus" className="h-4 w-4" />Add Row
                </button>
              }
            </div>

            <div class="overflow-x-auto rounded-xl border border-slate-200">
              <table class="w-full min-w-[780px] text-left text-sm">
                <thead class="bg-[#f8f5f7] text-xs font-semibold text-slate-600">
                  <tr>
                    <th class="px-3 py-2.5">Specimen date</th>
                    <th class="px-3 py-2.5">Anti-HCV assay / result</th>
                    <th class="px-3 py-2.5">RNA: result / IU/mL / LoD</th>
                    <th class="px-3 py-2.5">ALT</th>
                    <th class="px-3 py-2.5">Lab report ID</th>
                    <th class="w-28 px-3 py-2.5 text-center">Source</th>
                  </tr>
                </thead>
                <tbody>
                  @for (row of form().hcvChronology; track row.id; let i = $index) {
                    @let rowLocked = isFrozen() || row.source === 'LIS';
                    <tr class="border-t border-slate-100">
                      <td class="p-2">
                        <input
                          type="date"
                          aria-label="Specimen date"
                          [disabled]="rowLocked"
                          [readOnly]="rowLocked"
                          [class]="rowLocked ? lockedCellCls : cellCls"
                          [ngModel]="row.specimenDate"
                          (ngModelChange)="updateHcvRow(i, 'specimenDate', $event)"
                        />
                      </td>
                      <td class="p-2">
                        <input
                          type="text"
                          aria-label="Anti-HCV assay / result"
                          [disabled]="rowLocked"
                          [readOnly]="rowLocked"
                          [class]="rowLocked ? lockedCellCls : cellCls"
                          [ngModel]="row.antiHcvAssayResult"
                          (ngModelChange)="updateHcvRow(i, 'antiHcvAssayResult', $event)"
                          placeholder="Assay & result"
                        />
                      </td>
                      <td class="p-2">
                        <input
                          type="text"
                          aria-label="RNA: result / IU/mL / LoD"
                          [disabled]="rowLocked"
                          [readOnly]="rowLocked"
                          [class]="rowLocked ? lockedCellCls : cellCls"
                          [ngModel]="row.rnaResultIuMlLod"
                          (ngModelChange)="updateHcvRow(i, 'rnaResultIuMlLod', $event)"
                          [placeholder]="row.source === 'LIS' ? 'Unavailable in LIS' : 'Result / IU/mL / LoD'"
                        />
                      </td>
                      <td class="p-2">
                        <input
                          type="text"
                          aria-label="ALT"
                          [disabled]="rowLocked"
                          [readOnly]="rowLocked"
                          [class]="rowLocked ? lockedCellCls : cellCls"
                          [ngModel]="row.alt"
                          (ngModelChange)="updateHcvRow(i, 'alt', $event)"
                          [placeholder]="row.source === 'LIS' ? 'Unavailable in LIS' : 'ALT (U/L)'"
                        />
                      </td>
                      <td class="p-2">
                        <input
                          type="text"
                          aria-label="Lab report ID"
                          [disabled]="rowLocked"
                          [readOnly]="rowLocked"
                          [class]="rowLocked ? lockedCellCls : cellCls"
                          [ngModel]="row.labReportId"
                          (ngModelChange)="updateHcvRow(i, 'labReportId', $event)"
                          placeholder="Lab report ID"
                        />
                      </td>
                      <td class="p-2 text-center">
                        @if (row.source === 'LIS') {
                          <span class="inline-flex items-center gap-1 rounded-full border border-slate-200 bg-slate-100 px-2.5 py-1 text-[11px] font-semibold text-slate-700">
                            <app-icon name="lock" className="h-3 w-3" />LIS
                          </span>
                        } @else if (!isFrozen()) {
                          <button type="button" class="text-xs font-semibold text-red-700 hover:underline cursor-pointer" (click)="removeHcvRow(i)">
                            Remove
                          </button>
                        } @else {
                          <span class="text-xs text-slate-600">Doctor</span>
                        }
                      </td>
                    </tr>
                  }
                  @if (!form().hcvChronology.length) {
                    <tr class="border-t border-slate-100">
                      <td colspan="6" class="px-4 py-4 text-center text-xs text-slate-600">
                        No HCV laboratory records currently available in LIS for this UHID.
                      </td>
                    </tr>
                  }
                </tbody>
              </table>
            </div>

            <!-- D3. Infectious disease / infection-control specialist advisory -->
            <div class="space-y-4 border-t border-slate-200 pt-5">
              <div class="flex flex-wrap items-center justify-between gap-2">
                <h5 class="text-sm font-semibold text-slate-900">D3. Infectious disease / infection-control specialist advisory:</h5>
                <span class="text-xs font-medium text-slate-600">{{ isFrozen() ? 'Locked' : 'Doctor Entry' }}</span>
              </div>

              <div class="grid gap-4">
                <label class="grid min-w-0 max-w-xs gap-1.5 text-sm font-medium text-slate-700">
                  Review date
                  <input
                    type="date"
                    aria-label="D3 Review date"
                    [disabled]="isFrozen()"
                    [readOnly]="isFrozen()"
                    [class]="inputCls"
                    [ngModel]="form().d3ReviewDate"
                    (ngModelChange)="setField('d3ReviewDate', $event)"
                  />
                </label>

                <label class="grid min-w-0 gap-1.5 text-sm font-medium text-slate-700">
                  Findings / assessed infection status
                  <textarea
                    rows="3"
                    aria-label="Findings / assessed infection status"
                    [disabled]="isFrozen()"
                    [readOnly]="isFrozen()"
                    [class]="inputCls + ' min-h-24 py-2.5'"
                    [ngModel]="form().d3FindingsInfectionStatus"
                    (ngModelChange)="setField('d3FindingsInfectionStatus', $event)"
                    placeholder="Document infectious disease / infection-control findings and assessed infection status"
                  ></textarea>
                </label>

                <label class="grid min-w-0 gap-1.5 text-sm font-medium text-slate-700">
                  Specific instruction and next due date
                  <textarea
                    rows="3"
                    aria-label="Specific instruction and next due date"
                    [disabled]="isFrozen()"
                    [readOnly]="isFrozen()"
                    [class]="inputCls + ' min-h-24 py-2.5'"
                    [ngModel]="form().d3SpecificInstructionNextDue"
                    (ngModelChange)="setField('d3SpecificInstructionNextDue', $event)"
                    placeholder="Enter specific infection-control instructions, isolation precautions, and next review due date"
                  ></textarea>
                </label>

                <label class="grid min-w-0 max-w-xl gap-1.5 text-sm font-medium text-slate-700">
                  <span class="flex flex-wrap items-center justify-between gap-2">
                    <span>Specialist name / signature</span>
                    @if (!isFrozen()) {
                      <button
                        type="button"
                        class="text-xs font-semibold text-[#6B1D2F] underline underline-offset-4 hover:text-[#411522] cursor-pointer"
                        (click)="applySpecialistSignature()"
                      >
                        Sign as {{ activeDoctorName() }}
                      </button>
                    }
                  </span>
                  <input
                    type="text"
                    aria-label="Specialist name / signature"
                    [disabled]="isFrozen()"
                    [readOnly]="isFrozen()"
                    [class]="inputCls + ' font-medium'"
                    [ngModel]="form().d3SpecialistNameSignature"
                    (ngModelChange)="setField('d3SpecialistNameSignature', $event)"
                    placeholder="Enter specialist name and signature / registration"
                  />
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
        <app-dialog title="Submit Doctor Form" (close)="confirmSubmitOpen.set(false)">
          <div class="space-y-4">
            <p class="text-sm leading-6 text-slate-700">
              Are you sure you want to submit the Doctor Clinical Form for <strong>{{ patient().name }}</strong>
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
export class DoctorPatientFormComponent {
  private readonly state = inject(DialysisStateService);
  readonly patient = input.required<ClinicalRecord>();
  readonly machines = input.required<Machine[]>();
  readonly bookings = input.required<Booking[]>();

  readonly saveForm = output<DoctorFormData>();

  readonly activeSection = signal<'all' | DoctorSectionId>('all');
  readonly confirmSubmitOpen = signal(false);
  readonly statusMessage = signal('');
  readonly statusError = signal(false);
  readonly uhidInput = signal('');
  readonly form = signal<DoctorFormData>(this.emptyForm());

  readonly sections = DOCTOR_SECTION_META;
  readonly shiftOptions: DoctorShiftCode[] = ['M', 'A', 'E'];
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
  readonly cellAreaCls =
    'min-h-16 w-full min-w-0 resize-y rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-sm text-slate-800 outline-none focus:border-[#9c5a6e] focus:ring-2 focus:ring-[#6B1D2F]/15 disabled:cursor-not-allowed disabled:bg-slate-50 disabled:text-slate-600';

  readonly patientUhid = computed(() => this.patient().uhid || this.patient().id);

  readonly activeDoctorName = computed(() => {
    const doctorId = this.state.queryIdentity().Doctor || 'DOC-003';
    return this.state.queryPeople().find(p => p.id === doctorId)?.name || this.patient().doctor || 'Dr. Meera Raman';
  });

  readonly isFrozen = computed(
    () => this.patient().doctorForm?.status === 'submitted' || this.form().status === 'submitted'
  );

  readonly hisLisSnapshot = computed<DoctorHisLisSnapshot>(() => {
    const u = this.uhidInput().trim() || this.patientUhid();
    return this.state.fetchHisLisByUhid(u, this.patient());
  });

  readonly lockedFieldGroups = computed(() => {
    const snap = this.hisLisSnapshot();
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
      const df = p.doctorForm;
      const marker = `${p.id}|${df?.status || ''}|${df?.lastSavedAt || ''}|${df?.submittedAt || ''}`;
      if (this.lastPatientId !== p.id || this.lastSavedMarker !== marker) {
        this.lastPatientId = p.id;
        this.lastSavedMarker = marker;
        const defaultUhid = df?.uhidFetched || p.uhid || p.id;
        this.uhidInput.set(defaultUhid);
        const snap = this.state.fetchHisLisByUhid(defaultUhid, p);
        this.form.set(buildInitialDoctorForm(p, snap.hcvRecords, defaultUhid));
        this.statusMessage.set('');
        this.statusError.set(false);
      }
    });
  }

  private emptyForm(): DoctorFormData {
    return {
      status: 'draft',
      uhidFetched: '',
      capaLinkage: [],
      complicationRecords: [],
      prescriptionFirstIssued: '',
      reviewedDate: '',
      frequencyDays: '',
      assignedShift: [],
      modality: '',
      membrane: '',
      dialyserSpecification: '',
      sessionDurationMin: '',
      qbQd: '',
      targetDryWeightUfPlan: '',
      dialysateComposition: '',
      dialysateTemperature: '',
      anticoagulationAgentDose: '',
      regularMedicinesDoseFrequency: '',
      prescriptionChanges: [],
      hcvChronology: [],
      d3ReviewDate: '',
      d3FindingsInfectionStatus: '',
      d3SpecificInstructionNextDue: '',
      d3SpecialistNameSignature: '',
    };
  }

  showSection(id: DoctorSectionId): boolean {
    const sel = this.activeSection();
    return sel === 'all' || sel === id;
  }

  formatTime(iso: string): string {
    return new Date(iso).toLocaleString();
  }

  onUhidChange(nextUhid: string): void {
    if (this.isFrozen()) return;
    this.uhidInput.set(nextUhid);
    const snap = this.state.fetchHisLisByUhid(nextUhid, this.patient());
    this.form.update(curr => ({
      ...curr,
      uhidFetched: nextUhid.trim(),
      hcvChronology: mergeHcvRows(curr.hcvChronology, snap.hcvRecords),
    }));
  }

  setField<K extends keyof DoctorFormData>(key: K, value: DoctorFormData[K]): void {
    if (this.isFrozen()) return;
    this.form.update(curr => ({ ...curr, [key]: value }));
  }

  setSessionDuration(value: unknown): void {
    const str = value === null || value === undefined ? '' : String(value);
    this.setField('sessionDurationMin', str);
  }

  applySpecialistSignature(): void {
    if (this.isFrozen()) return;
    const stamp = new Date().toLocaleDateString('en-GB');
    this.setField('d3SpecialistNameSignature', `${this.activeDoctorName()} · Signed ${stamp}`);
  }

  hasShift(code: DoctorShiftCode): boolean {
    return this.form().assignedShift.includes(code);
  }

  toggleShift(code: DoctorShiftCode, checked: boolean): void {
    if (this.isFrozen()) return;
    this.form.update(curr => {
      const next = checked
        ? [...new Set([...curr.assignedShift, code])]
        : curr.assignedShift.filter(s => s !== code);
      return { ...curr, assignedShift: next };
    });
  }

  updateRow(
    table: 'capaLinkage' | 'complicationRecords' | 'prescriptionChanges',
    index: number,
    field: string,
    value: string
  ): void {
    if (this.isFrozen()) return;
    this.form.update(curr => {
      const next = cloneDoctorForm(curr);
      const rows = next[table] as unknown as Record<string, string>[];
      if (rows[index]) {
        rows[index] = { ...rows[index], [field]: value };
      }
      return next;
    });
  }

  removeRow(
    table: 'capaLinkage' | 'complicationRecords' | 'prescriptionChanges',
    index: number
  ): void {
    if (this.isFrozen()) return;
    this.form.update(curr => {
      const next = cloneDoctorForm(curr);
      const rows = next[table] as unknown[];
      if (rows.length > 1) {
        rows.splice(index, 1);
      }
      return next;
    });
  }

  addCapaRow(): void {
    if (this.isFrozen()) return;
    const row: CapaLinkageRow = { reference: '', actionDueDate: '', owner: '', closureEvidence: '' };
    this.form.update(curr => ({ ...curr, capaLinkage: [...curr.capaLinkage, row] }));
  }

  addComplicationRecordRow(): void {
    if (this.isFrozen()) return;
    const row: DoctorComplicationRecordRow = { dateAndDetails: '', accessEventIntervention: '', clinicianOutcome: '' };
    this.form.update(curr => ({ ...curr, complicationRecords: [...curr.complicationRecords, row] }));
  }

  addPrescriptionChangeRow(): void {
    if (this.isFrozen()) return;
    const row: DoctorPrescriptionChangeRow = {
      changeDateTime: '',
      parameter: '',
      indication: '',
      newOrder: '',
      authorizedPrescriberRegNo: '',
    };
    this.form.update(curr => ({ ...curr, prescriptionChanges: [...curr.prescriptionChanges, row] }));
  }

  addHcvRow(): void {
    if (this.isFrozen()) return;
    const row: DoctorHcvChronologyRow = {
      id: `doc-${crypto.randomUUID()}`,
      specimenDate: '',
      antiHcvAssayResult: '',
      rnaResultIuMlLod: '',
      alt: '',
      labReportId: '',
      source: 'Doctor',
    };
    this.form.update(curr => ({ ...curr, hcvChronology: [...curr.hcvChronology, row] }));
  }

  updateHcvRow(
    index: number,
    field: 'specimenDate' | 'antiHcvAssayResult' | 'rnaResultIuMlLod' | 'alt' | 'labReportId',
    value: string
  ): void {
    if (this.isFrozen()) return;
    this.form.update(curr => {
      const next = cloneDoctorForm(curr);
      const target = next.hcvChronology[index];
      if (!target || target.source === 'LIS') return curr;
      next.hcvChronology[index] = { ...target, [field]: value };
      return next;
    });
  }

  removeHcvRow(index: number): void {
    if (this.isFrozen()) return;
    this.form.update(curr => {
      const target = curr.hcvChronology[index];
      if (!target || target.source === 'LIS') return curr;
      const next = cloneDoctorForm(curr);
      next.hcvChronology.splice(index, 1);
      return next;
    });
  }

  saveDraft(): void {
    if (this.isFrozen()) return;
    const payload: DoctorFormData = {
      ...cloneDoctorForm(this.form()),
      uhidFetched: this.uhidInput().trim() || this.patientUhid(),
      status: 'draft',
    };
    const result = this.state.saveDoctorForm(this.patient(), payload);
    if (!result.ok || !result.record?.doctorForm) {
      this.statusError.set(true);
      this.statusMessage.set(result.message);
      return;
    }
    const saved = result.record.doctorForm;
    this.lastSavedMarker = `${this.patient().id}|${saved.status}|${saved.lastSavedAt || ''}|${saved.submittedAt || ''}`;
    this.form.set(cloneDoctorForm(saved));
    this.saveForm.emit(saved);
    this.statusError.set(false);
    this.statusMessage.set('Saved. You can continue editing before submitting.');
  }

  submitAndFreeze(): void {
    if (this.isFrozen()) return;
    const payload: DoctorFormData = {
      ...cloneDoctorForm(this.form()),
      uhidFetched: this.uhidInput().trim() || this.patientUhid(),
      status: 'submitted',
    };
    const result = this.state.saveDoctorForm(this.patient(), payload);
    this.confirmSubmitOpen.set(false);
    if (!result.ok || !result.record?.doctorForm) {
      this.statusError.set(true);
      this.statusMessage.set(result.message);
      return;
    }
    const saved = result.record.doctorForm;
    this.lastSavedMarker = `${this.patient().id}|${saved.status}|${saved.lastSavedAt || ''}|${saved.submittedAt || ''}`;
    this.form.set(cloneDoctorForm(saved));
    this.saveForm.emit(saved);
    this.statusError.set(false);
    this.statusMessage.set('Form submitted and permanently locked.');
  }
}
