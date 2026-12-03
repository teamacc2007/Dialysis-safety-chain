import { Component, computed, effect, inject, input, output, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import {
  AttendanceDeviationRow,
  Booking,
  BTN_CLS,
  CapaLinkageRow,
  ClinicalRecord,
  ComplicationEscalationRow,
  defaultMachineStaff,
  DischargeCriterionRow,
  ExposureHistoryRow,
  GREEN_CLS,
  INPATIENT_ADMISSIONS,
  INPUT_CLS,
  IntradialyticObservationRow,
  Machine,
  machinePoolName,
  machinePoolText,
  MedicationAdminRow,
  NurseFormData,
  OutsideDialysisRow,
  PANEL_CLS,
  PATIENT_PROFILES,
  pendingClinical,
  PRIMARY_CLS,
  requiredClinicalReports,
} from '../../models/dialysis.models';
import { DialysisStateService } from '../../services/dialysis-state.service';
import { DialogComponent } from '../shared/dialog.component';
import { IconComponent } from '../shared/icon.component';

const DEFAULT_EXPOSURE_CATEGORIES = [
  'Blood transfusion & blood products details',
  'Hospitalization / surgery / invasive procedure',
  'External catheter insertion',
  'Injections / known occupational or other exposure',
  'Jaundice / previous HCV / HBV / treatment',
];

const DEFAULT_DISCHARGE_CRITERIA: Omit<DischargeCriterionRow, 'met' | 'actuals'>[] = [
  { key: 'pulse', label: 'Pulse (Between 50 – 110 / min)' },
  { key: 'bp', label: 'BP (SBP 110 – 210 mmHg / DBP 70 – 110 mmHg)' },
  { key: 'saturation', label: 'Saturation (> 90 %)' },
  { key: 'accessFunctioning', label: 'Access Functioning' },
  { key: 'bleeding', label: 'Bleeding from access' },
];

const SECTION_META = [
  { id: 'autofetch', num: 1, title: 'Patient, Machine & Clinical Details', badge: 'Locked' },
  { id: 'baseline', num: 2, title: 'Enrollment & Baseline Renal Profile (A1–A2)', badge: 'Nurse Entry' },
  { id: 'exposure', num: 3, title: 'Dialysis History, Exposure & Vascular Access (A3–A5)', badge: 'Nurse Entry' },
  { id: 'predialysis', num: 4, title: 'Pre-Dialysis Nursing Assessment', badge: 'Nurse Entry' },
  { id: 'intradialytic', num: 5, title: 'Intradialytic Observations, Medications & Escalation', badge: 'Nurse Entry' },
  { id: 'postdialysis', num: 6, title: 'Post-Dialysis Assessment & Discharge Criteria', badge: 'Nurse Entry' },
  { id: 'deviations', num: 7, title: 'Attendance Deviations (E2) & CAPA Linkage (E3)', badge: 'Nurse Entry' },
] as const;

type SectionId = (typeof SECTION_META)[number]['id'];

function cloneForm(src: NurseFormData): NurseFormData {
  return {
    ...src,
    outsideDialysis: src.outsideDialysis.map(r => ({ ...r })),
    exposureHistory: src.exposureHistory.map(r => ({ ...r })),
    intradialyticRows: src.intradialyticRows.map(r => ({ ...r })),
    medicationRows: src.medicationRows.map(r => ({ ...r })),
    complicationRows: src.complicationRows.map(r => ({ ...r })),
    dischargeCriteria: src.dischargeCriteria.map(r => ({ ...r })),
    attendanceDeviations: src.attendanceDeviations.map(r => ({ ...r })),
    capaLinkage: src.capaLinkage.map(r => ({ ...r })),
  };
}

function buildInitialForm(patient: ClinicalRecord, prevTypeAuto: 'Maintenance' | ''): NurseFormData {
  const existing = patient.nurseForm;
  if (existing) {
    const cloned = cloneForm(existing);
    if (!cloned.dialysisType && prevTypeAuto) cloned.dialysisType = prevTypeAuto;
    return cloned;
  }

  return {
    status: 'draft',
    dialysisType: prevTypeAuto,
    referringFacility: '',
    firstDialysisDate: '',
    primaryRenalDiagnosis: patient.diagnosis && patient.diagnosis !== 'Not recorded' ? patient.diagnosis : '',
    ckdStage: patient.diagnosis?.toLowerCase().includes('stage 5') ? 'Stage 5' : '',
    comorbidities: '',
    otherComorbidities: '',
    allergies: '',
    residualUrineOutput: '',
    mobilityFallRisk: '',
    nutritionConcerns: '',
    transplantHistory: '',
    pdHistory: '',
    outsideDialysis: [{ centre: '', dates: '', sessions: '', access: '', recordAvailable: '' }],
    exposureHistory: DEFAULT_EXPOSURE_CATEGORIES.map(category => ({ category, dateFacility: '', source: '' })),
    accessType: patient.access && patient.access !== 'Not recorded' ? patient.access : '',
    accessSide: patient.access?.toLowerCase().includes('left') ? 'Left' : patient.access?.toLowerCase().includes('right') ? 'Right' : '',
    anatomicalSite: patient.access?.toLowerCase().includes('forearm') ? 'Forearm' : '',
    accessCreationDate: '',
    lastAccessAssessmentDate: '',
    accessThrillBruit: '',
    priorAccessEvents: '',
    senderName: patient.attenderName && patient.attenderName !== 'Not recorded' ? patient.attenderName : '',
    senderRelation: '',
    senderContact: patient.attender && patient.attender !== 'Not recorded' ? patient.attender : '',
    preDialysisAccessCheck: '',
    painScoreSiteOnset: '',
    symptoms: '',
    abnormalLabs: '',
    pendingInfectionScreen: '',
    nextDueDate: '',
    hiccFollowUpDue: '',
    intradialyticRows: [{ time: '', bp: '', pr: '', rr: '', spo2: '' }],
    medicationRows: [{ time: '', medicineDose: '', routeOrderRef: '', administeredBy: '' }],
    complicationRows: [{ eventTime: '', responseContactTime: '', doctorInstructionOutcome: '' }],
    hdFinished: '',
    actualDuration: '',
    postWeight: '',
    ufTargetVsAchieved: '',
    postBp: '',
    postPr: '',
    postTemp: '',
    postRr: '',
    postSpo2: '',
    accessHaemostasis: '',
    complicationResolved: '',
    medicalReviewRequired: '',
    clinicallyStable: '',
    dischargeDecision: '',
    postPendingTests: '',
    nextHdInstructions: '',
    patientAdvice: '',
    dischargeCriteria: DEFAULT_DISCHARGE_CRITERIA.map(c => ({ ...c, met: '', actuals: '' })),
    attendanceDeviations: [{ scheduledDateTime: '', attendanceSession: '', reasonContacted: '', medicalDecisionDate: '' }],
    capaLinkage: [{ reference: '', actionDueDate: '', owner: 'Nurse', closureEvidence: '' }],
  };
}

@Component({
  selector: 'app-nurse-patient-form',
  standalone: true,
  imports: [FormsModule, IconComponent, DialogComponent],
  template: `
    <div class="space-y-4">
      <!-- Top Form Status & Section Selector -->
      <section [class]="panelCls + ' p-4 md:p-5'">
        <div class="flex flex-wrap items-start justify-between gap-3">
          <div class="min-w-0">
            <div class="flex flex-wrap items-center gap-2.5">
              <h3 class="text-lg font-semibold text-slate-900">Nursing Clinical Form</h3>
              @if (isFrozen()) {
                <span class="inline-flex items-center gap-1.5 rounded-full border border-emerald-200 bg-emerald-50 px-3 py-1 text-xs font-semibold text-emerald-800">
                  <app-icon name="lock" className="h-3.5 w-3.5" />Submitted
                </span>
              } @else if (patient().nurseForm?.lastSavedAt) {
                <span class="inline-flex items-center gap-1.5 rounded-full border border-amber-200 bg-amber-50 px-3 py-1 text-xs font-semibold text-amber-900">
                  <app-icon name="clock" className="h-3.5 w-3.5" />Saved
                </span>
              } @else {
                <span class="inline-flex items-center gap-1.5 rounded-full border border-slate-200 bg-slate-100 px-3 py-1 text-xs font-semibold text-slate-700">
                  Not Started
                </span>
              }
              @if (form().flagged) {
                <span class="inline-flex items-center gap-1.5 rounded-full border border-amber-300 bg-amber-50 px-3 py-1 text-xs font-semibold text-amber-900">
                  <app-icon name="flag" className="h-3.5 w-3.5 text-amber-700" />Flagged
                </span>
              }
            </div>
            @if (isFrozen() || patient().nurseForm?.lastSavedAt) {
              <p class="mt-1.5 text-sm text-slate-600">
                @if (isFrozen()) {
                  Submitted by {{ patient().nurseForm?.submittedBy || 'Nurse' }}
                  @if (patient().nurseForm?.submittedAt) {
                    on {{ formatTime(patient().nurseForm!.submittedAt!) }}
                  }
                  · All fields are locked.
                } @else if (patient().nurseForm?.lastSavedAt) {
                  <span class="font-medium text-slate-700">Last saved {{ formatTime(patient().nurseForm!.lastSavedAt!) }}.</span>
                }
              </p>
            }
          </div>

          @if (!isFrozen()) {
            <button
              type="button"
              (click)="openFlagEditor()"
              [attr.aria-expanded]="flagEditorOpen()"
              [attr.aria-label]="form().flagged ? 'Edit reminder flag' : 'Set reminder flag'"
              [attr.title]="form().flagged ? 'Edit or clear reminder flag' : 'Set reminder flag for pending fields'"
              [class]="
                'relative inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl border transition-all duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-500 cursor-pointer ' +
                (form().flagged
                  ? 'border-amber-400 bg-linear-to-br from-amber-500 to-orange-500 text-white shadow-sm hover:from-amber-600 hover:to-orange-600'
                  : 'border-slate-200 bg-white text-[#6B1D2F] shadow-xs hover:border-amber-300 hover:bg-amber-50 hover:text-amber-700')
              "
            >
              <svg viewBox="0 0 24 24" class="h-5 w-5" aria-hidden="true">
                <path d="M5 3v18" stroke="currentColor" stroke-width="2" stroke-linecap="round" />
                <path
                  d="M6 4.5h12.2a1 1 0 0 1 .8 1.6l-2.3 3.1a1 1 0 0 0 0 1.2l2.3 3.1a1 1 0 0 1-.8 1.6H6z"
                  fill="currentColor"
                  [attr.fill-opacity]="form().flagged ? '0.92' : '0.18'"
                  stroke="currentColor"
                  stroke-width="1.8"
                  stroke-linejoin="round"
                />
              </svg>
              @if (form().flagged) {
                <span class="absolute -top-1 -right-1 flex h-3 w-3">
                  <span class="relative inline-flex h-3 w-3 rounded-full border-2 border-white bg-emerald-500"></span>
                </span>
              }
            </button>
          }
        </div>

        @if (form().flagged && !flagEditorOpen()) {
          <div class="mt-3.5 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-amber-200 border-l-4 border-l-amber-500 bg-linear-to-r from-amber-50/90 via-orange-50/40 to-white px-4 py-3 shadow-xs">
            <div class="flex min-w-0 items-start gap-3">
              <span class="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-amber-500 text-white shadow-xs">
                <svg viewBox="0 0 24 24" class="h-4 w-4" aria-hidden="true">
                  <path d="M5 3v18" stroke="currentColor" stroke-width="2" stroke-linecap="round" />
                  <path d="M6 4.5h12.2a1 1 0 0 1 .8 1.6l-2.3 3.1a1 1 0 0 0 0 1.2l2.3 3.1a1 1 0 0 1-.8 1.6H6z" fill="currentColor" fill-opacity="0.9" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round" />
                </svg>
              </span>
              <div class="min-w-0">
                <div class="flex flex-wrap items-center gap-2">
                  <p class="text-xs font-bold uppercase tracking-wider text-amber-900">Pending Fields Reminder</p>
                  @if (form().flaggedAt) {
                    <span class="text-[11px] font-medium text-amber-800/80">· {{ formatTime(form().flaggedAt!) }}</span>
                  }
                </div>
                <p class="mt-0.5 break-words text-sm font-medium text-amber-950">{{ form().flagComment || 'Pending fields marked for follow-up' }}</p>
              </div>
            </div>
            @if (!isFrozen()) {
              <div class="flex shrink-0 items-center gap-2">
                <button
                  type="button"
                  class="rounded-lg border border-amber-200 bg-white px-2.5 py-1 text-xs font-semibold text-amber-900 hover:bg-amber-50 cursor-pointer"
                  (click)="openFlagEditor()"
                >
                  Edit
                </button>
                <button
                  type="button"
                  class="rounded-lg px-2.5 py-1 text-xs font-semibold text-amber-900/80 hover:bg-amber-100/70 hover:text-amber-950 cursor-pointer"
                  (click)="clearFlagReminder()"
                >
                  Clear
                </button>
              </div>
            }
          </div>
        }

        @if (flagEditorOpen() && !isFrozen()) {
          <div class="mt-3.5 space-y-3 rounded-2xl border border-amber-300 border-l-4 border-l-amber-500 bg-linear-to-br from-amber-50/80 via-orange-50/30 to-white p-4 shadow-xs">
            <div class="flex items-center justify-between gap-2">
              <div class="flex items-center gap-2.5">
                <span class="flex h-7 w-7 items-center justify-center rounded-lg bg-amber-500 text-white shadow-xs">
                  <svg viewBox="0 0 24 24" class="h-3.5 w-3.5" aria-hidden="true">
                    <path d="M5 3v18" stroke="currentColor" stroke-width="2" stroke-linecap="round" />
                    <path d="M6 4.5h12.2a1 1 0 0 1 .8 1.6l-2.3 3.1a1 1 0 0 0 0 1.2l2.3 3.1a1 1 0 0 1-.8 1.6H6z" fill="currentColor" fill-opacity="0.9" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round" />
                  </svg>
                </span>
                <div>
                  <h4 class="text-xs font-bold uppercase tracking-wider text-amber-950">Mark Pending Fields Reminder</h4>
                  <p class="text-xs text-amber-900/80">Visible below this patient’s name &amp; UHID in Patient queue</p>
                </div>
              </div>
            </div>

            <div class="flex flex-wrap gap-1.5">
              @for (chip of flagSuggestions; track chip) {
                <button
                  type="button"
                  (click)="appendFlagChip(chip)"
                  class="rounded-full border border-amber-200 bg-white px-2.5 py-1 text-[11px] font-medium text-amber-900 transition hover:border-amber-400 hover:bg-amber-50 cursor-pointer"
                >
                  + {{ chip }}
                </button>
              }
            </div>

            <textarea
              aria-label="Form flag reminder comment"
              rows="2"
              maxlength="300"
              [ngModel]="flagDraftComment()"
              (ngModelChange)="flagDraftComment.set($event)"
              [class]="inputCls + ' min-h-16 border-amber-200 bg-white py-2 focus:border-amber-500 focus:ring-amber-500/20'"
              placeholder="Write which sections or fields still need to be filled..."
            ></textarea>

            <div class="flex flex-wrap items-center justify-end gap-2">
              @if (form().flagged) {
                <button type="button" [class]="btnCls" (click)="clearFlagReminder()">Clear Flag</button>
              }
              <button type="button" [class]="btnCls" (click)="flagEditorOpen.set(false)">Cancel</button>
              <button
                type="button"
                [disabled]="!flagDraftComment().trim()"
                (click)="saveFlagReminder()"
                class="inline-flex min-h-10 items-center gap-2 rounded-xl bg-amber-600 px-4 text-sm font-semibold text-white shadow-xs transition hover:bg-amber-700 disabled:cursor-not-allowed disabled:opacity-50 cursor-pointer"
              >
                <app-icon name="flag" className="h-4 w-4" />Set Flag
              </button>
            </div>
          </div>
        }

        @if (statusMessage()) {
          <p role="status" class="mt-3 rounded-xl border border-emerald-200 bg-emerald-50 px-3.5 py-2.5 text-sm font-medium text-emerald-900">
            {{ statusMessage() }}
          </p>
        }

        <!-- Section Dropdown Selector -->
        <div class="mt-4 border-t border-slate-100 pt-4">
          <label class="grid max-w-md gap-1.5 text-xs font-semibold text-slate-600">
            Section
            <select
              aria-label="Form section"
              [class]="inputCls"
              [ngModel]="activeSection()"
              (ngModelChange)="activeSection.set($event)"
            >
              <option value="all">All Sections (7)</option>
              @for (sec of sections; track sec.id) {
                <option [value]="sec.id">{{ sec.num }}. {{ sec.title }}</option>
              }
            </select>
          </label>
        </div>
      </section>

      <!-- SECTION 1: PATIENT, MACHINE, TECHNICIAN & LAB DETAILS (ALWAYS LOCKED) -->
      @if (showSection('autofetch')) {
        <section [class]="panelCls + ' overflow-hidden'">
          <header class="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 bg-[#f9f6f8] px-5 py-3.5">
            <div class="flex items-center gap-2.5">
              <span class="flex h-7 w-7 items-center justify-center rounded-lg bg-[#6B1D2F] text-xs font-bold text-white">1</span>
              <h4 class="font-semibold text-slate-900">Patient, Machine &amp; Clinical Details</h4>
            </div>
            <span class="inline-flex items-center gap-1.5 rounded-full border border-slate-300 bg-white px-2.5 py-1 text-xs font-semibold text-slate-700">
              <app-icon name="lock" className="h-3.5 w-3.5 text-[#6B1D2F]" />Locked
            </span>
          </header>

          <div class="space-y-5 p-5">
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
                        placeholder="Yet to be filled"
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

      <!-- SECTION 2: ENROLLMENT & BASELINE RENAL PROFILE (A1-A2) -->
      @if (showSection('baseline')) {
        <section [class]="panelCls + ' overflow-hidden'">
          <header class="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 bg-slate-50 px-5 py-3.5">
            <div class="flex items-center gap-2.5">
              <span class="flex h-7 w-7 items-center justify-center rounded-lg bg-[#6B1D2F] text-xs font-bold text-white">2</span>
              <h4 class="font-semibold text-slate-900">Enrollment &amp; Baseline Renal Profile (A1–A2)</h4>
            </div>
            <span class="text-xs font-medium text-slate-600">{{ isFrozen() ? 'Locked' : 'Nurse Entry' }}</span>
          </header>

          <div class="grid gap-4 p-5 md:grid-cols-2">
            <!-- Dialysis Type: Locked if from previous record, else Nurse selects -->
            <label class="grid min-w-0 gap-1.5 text-sm font-medium text-slate-700">
              <span class="flex items-center justify-between gap-2">
                <span>Type: HD (Maintenance / Acute / Temporary)</span>
                @if (previousDialysisType()) {
                  <span class="inline-flex items-center gap-1 rounded bg-slate-100 px-2 py-0.5 text-[11px] font-semibold text-slate-700">
                    <app-icon name="lock" className="h-3 w-3" />Locked
                  </span>
                }
              </span>
              <select
                [disabled]="isFrozen() || !!previousDialysisType()"
                [class]="inputCls"
                [ngModel]="form().dialysisType"
                (ngModelChange)="setField('dialysisType', $event)"
              >
                <option value="">Select dialysis type</option>
                <option value="Maintenance">Maintenance</option>
                <option value="Acute">Acute</option>
                <option value="Temporary">Temporary</option>
              </select>
            </label>

            <label class="grid min-w-0 gap-1.5 text-sm font-medium text-slate-700">
              First dialysis date (any centre)
              <input
                type="date"
                [disabled]="isFrozen()"
                [class]="inputCls"
                [ngModel]="form().firstDialysisDate"
                (ngModelChange)="setField('firstDialysisDate', $event)"
              />
            </label>

            <label class="grid min-w-0 gap-1.5 text-sm font-medium text-slate-700 md:col-span-2">
              Referring facility and contact
              <input
                [disabled]="isFrozen()"
                [class]="inputCls"
                placeholder="Hospital / clinic name and phone"
                [ngModel]="form().referringFacility"
                (ngModelChange)="setField('referringFacility', $event)"
              />
            </label>

            <label class="grid min-w-0 gap-1.5 text-sm font-medium text-slate-700">
              Primary renal diagnosis / CKD cause
              <input
                [disabled]="isFrozen()"
                [class]="inputCls"
                placeholder="e.g. Diabetic nephropathy / HTN nephrosclerosis"
                [ngModel]="form().primaryRenalDiagnosis"
                (ngModelChange)="setField('primaryRenalDiagnosis', $event)"
              />
            </label>

            <label class="grid min-w-0 gap-1.5 text-sm font-medium text-slate-700">
              CKD stage
              <select
                [disabled]="isFrozen()"
                [class]="inputCls"
                [ngModel]="form().ckdStage"
                (ngModelChange)="setField('ckdStage', $event)"
              >
                <option value="">Select stage</option>
                <option value="Stage 3">Stage 3</option>
                <option value="Stage 4">Stage 4</option>
                <option value="Stage 5">Stage 5 (CKD-5D)</option>
                <option value="AKI on CKD">AKI on CKD</option>
                <option value="AKI">Acute Kidney Injury (AKI)</option>
              </select>
            </label>

            <label class="grid min-w-0 gap-1.5 text-sm font-medium text-slate-700">
              Diabetes / hypertension / cardiovascular disease
              <input
                [disabled]="isFrozen()"
                [class]="inputCls"
                placeholder="e.g. T2DM (10 yrs), HTN, CAD"
                [ngModel]="form().comorbidities"
                (ngModelChange)="setField('comorbidities', $event)"
              />
            </label>

            <label class="grid min-w-0 gap-1.5 text-sm font-medium text-slate-700">
              Other comorbidities / immunosuppression
              <input
                [disabled]="isFrozen()"
                [class]="inputCls"
                placeholder="e.g. Hypothyroid, steroids, none"
                [ngModel]="form().otherComorbidities"
                (ngModelChange)="setField('otherComorbidities', $event)"
              />
            </label>

            <label class="grid min-w-0 gap-1.5 text-sm font-medium text-slate-700">
              Allergies / previous adverse reactions
              <input
                [disabled]="isFrozen()"
                [class]="inputCls"
                placeholder="Drug, latex, dialyser membrane reactions or Nil"
                [ngModel]="form().allergies"
                (ngModelChange)="setField('allergies', $event)"
              />
            </label>

            <label class="grid min-w-0 gap-1.5 text-sm font-medium text-slate-700">
              Residual urine output (mL/day)
              <input
                [disabled]="isFrozen()"
                [class]="inputCls"
                placeholder="e.g. 200 mL/day or Anuric"
                [ngModel]="form().residualUrineOutput"
                (ngModelChange)="setField('residualUrineOutput', $event)"
              />
            </label>

            <label class="grid min-w-0 gap-1.5 text-sm font-medium text-slate-700">
              Mobility / Fall risk screening for adults
              <select
                [disabled]="isFrozen()"
                [class]="inputCls"
                [ngModel]="form().mobilityFallRisk"
                (ngModelChange)="setField('mobilityFallRisk', $event)"
              >
                <option value="">Select risk level</option>
                <option value="Low risk · Independent ambulatory">Low risk · Independent ambulatory</option>
                <option value="Moderate risk · Assisted ambulation">Moderate risk · Assisted ambulation</option>
                <option value="High risk · Wheelchair / stretcher bound">High risk · Wheelchair / stretcher bound</option>
              </select>
            </label>

            <label class="grid min-w-0 gap-1.5 text-sm font-medium text-slate-700">
              Nutrition concerns
              <input
                [disabled]="isFrozen()"
                [class]="inputCls"
                placeholder="e.g. Poor appetite, hypoalbuminaemia, nil"
                [ngModel]="form().nutritionConcerns"
                (ngModelChange)="setField('nutritionConcerns', $event)"
              />
            </label>

            <label class="grid min-w-0 gap-1.5 text-sm font-medium text-slate-700">
              Transplant history
              <input
                [disabled]="isFrozen()"
                [class]="inputCls"
                placeholder="Donor date / failed graft / Nil"
                [ngModel]="form().transplantHistory"
                (ngModelChange)="setField('transplantHistory', $event)"
              />
            </label>

            <label class="grid min-w-0 gap-1.5 text-sm font-medium text-slate-700">
              PD (Peritoneal Dialysis) history
              <input
                [disabled]="isFrozen()"
                [class]="inputCls"
                placeholder="CAPD duration / peritonitis / Nil"
                [ngModel]="form().pdHistory"
                (ngModelChange)="setField('pdHistory', $event)"
              />
            </label>
          </div>
        </section>
      }

      <!-- SECTION 3: DIALYSIS HISTORY, EXPOSURE & VASCULAR ACCESS MASTER (A3-A5) -->
      @if (showSection('exposure')) {
        <section [class]="panelCls + ' overflow-hidden'">
          <header class="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 bg-slate-50 px-5 py-3.5">
            <div class="flex items-center gap-2.5">
              <span class="flex h-7 w-7 items-center justify-center rounded-lg bg-[#6B1D2F] text-xs font-bold text-white">3</span>
              <h4 class="font-semibold text-slate-900">Dialysis History, Exposure &amp; Vascular Access Master (A3–A5)</h4>
            </div>
            <span class="text-xs font-medium text-slate-600">{{ isFrozen() ? 'Locked' : 'Nurse Entry' }}</span>
          </header>

          <div class="space-y-6 p-5">
            <!-- A3. Outside dialysis & transfer history -->
            <div>
              <div class="mb-2 flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h5 class="text-sm font-semibold text-slate-900">A3. Outside dialysis and transfer history</h5>
                  <p class="text-xs text-slate-600">Document proof annexured; record prior centres and transfer sessions.</p>
                </div>
                @if (!isFrozen()) {
                  <button type="button" [class]="btnCls" (click)="addOutsideDialysis()">
                    <app-icon name="plus" className="h-4 w-4" />Add Row
                  </button>
                }
              </div>
              <div class="overflow-x-auto rounded-xl border border-slate-200">
                <table class="w-full min-w-[680px] text-left text-sm">
                  <thead class="bg-[#f8f5f7] text-xs font-semibold text-slate-600">
                    <tr>
                      <th class="px-3 py-2.5">Centre / location</th>
                      <th class="px-3 py-2.5">From–to dates</th>
                      <th class="px-3 py-2.5">Sessions</th>
                      <th class="px-3 py-2.5">Access</th>
                      <th class="px-3 py-2.5">Record available?</th>
                      @if (!isFrozen()) {
                        <th class="w-16 px-3 py-2.5 text-center">Action</th>
                      }
                    </tr>
                  </thead>
                  <tbody>
                    @for (row of form().outsideDialysis; track $index; let i = $index) {
                      <tr class="border-t border-slate-100">
                        <td class="p-2">
                          <input [disabled]="isFrozen()" [class]="cellCls" [ngModel]="row.centre" (ngModelChange)="updateRow('outsideDialysis', i, 'centre', $event)" placeholder="Centre name" />
                        </td>
                        <td class="p-2">
                          <input [disabled]="isFrozen()" [class]="cellCls" [ngModel]="row.dates" (ngModelChange)="updateRow('outsideDialysis', i, 'dates', $event)" placeholder="DD/MM – DD/MM" />
                        </td>
                        <td class="p-2">
                          <input [disabled]="isFrozen()" [class]="cellCls" [ngModel]="row.sessions" (ngModelChange)="updateRow('outsideDialysis', i, 'sessions', $event)" placeholder="Count" />
                        </td>
                        <td class="p-2">
                          <input [disabled]="isFrozen()" [class]="cellCls" [ngModel]="row.access" (ngModelChange)="updateRow('outsideDialysis', i, 'access', $event)" placeholder="AVF / CVC" />
                        </td>
                        <td class="p-2">
                          <select [disabled]="isFrozen()" [class]="cellCls" [ngModel]="row.recordAvailable" (ngModelChange)="updateRow('outsideDialysis', i, 'recordAvailable', $event)">
                            <option value="">Select</option>
                            <option value="Yes">Yes</option>
                            <option value="No">No</option>
                            <option value="Pending">Pending</option>
                          </select>
                        </td>
                        @if (!isFrozen()) {
                          <td class="p-2 text-center">
                            <button type="button" class="text-xs font-semibold text-red-700 hover:underline cursor-pointer" (click)="removeRow('outsideDialysis', i)">Remove</button>
                          </td>
                        }
                      </tr>
                    }
                  </tbody>
                </table>
              </div>
            </div>

            <!-- A4. Blood-borne infection & healthcare exposure history -->
            <div>
              <h5 class="text-sm font-semibold text-slate-900">A4. Blood-borne infection and healthcare exposure history</h5>
              <p class="mb-2 text-xs text-slate-600">Annexure to be attached; distinguish patient-reported vs documented confirmation.</p>
              <div class="overflow-x-auto rounded-xl border border-slate-200">
                <table class="w-full min-w-[640px] text-left text-sm">
                  <thead class="bg-[#f8f5f7] text-xs font-semibold text-slate-600">
                    <tr>
                      <th class="px-3 py-2.5">Exposure Category</th>
                      <th class="px-3 py-2.5">Date &amp; Facility details</th>
                      <th class="px-3 py-2.5">Source: Patient reports / Documents</th>
                    </tr>
                  </thead>
                  <tbody>
                    @for (row of form().exposureHistory; track row.category; let i = $index) {
                      <tr class="border-t border-slate-100">
                        <td class="px-3 py-2.5 font-medium text-slate-800">{{ row.category }}</td>
                        <td class="p-2">
                          <input [disabled]="isFrozen()" [class]="cellCls" [ngModel]="row.dateFacility" (ngModelChange)="updateRow('exposureHistory', i, 'dateFacility', $event)" placeholder="Date, facility or Nil" />
                        </td>
                        <td class="p-2">
                          <input [disabled]="isFrozen()" [class]="cellCls" [ngModel]="row.source" (ngModelChange)="updateRow('exposureHistory', i, 'source', $event)" placeholder="Patient report / Discharge summary" />
                        </td>
                      </tr>
                    }
                  </tbody>
                </table>
              </div>
            </div>

            <!-- A5. Vascular access master -->
            <div>
              <h5 class="mb-3 text-sm font-semibold text-slate-900">A5. Vascular access master</h5>
              <div class="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
                <label class="grid min-w-0 gap-1.5 text-sm font-medium text-slate-700">
                  Access type
                  <select [disabled]="isFrozen()" [class]="inputCls" [ngModel]="form().accessType" (ngModelChange)="setField('accessType', $event)">
                    <option value="">Select access type</option>
                    <option value="AVF">AVF (AV Fistula)</option>
                    <option value="AVG">AVG (AV Graft)</option>
                    <option value="Tunneled CVC">Tunneled CVC</option>
                    <option value="Non-Tunneled CVC">Non-Tunneled CVC</option>
                    <option value="TDC">TDC</option>
                    <option value="Permcath">Permcath</option>
                  </select>
                </label>

                <fieldset class="grid min-w-0 gap-1.5 text-sm font-medium text-slate-700">
                  <legend class="text-sm font-medium text-slate-700">Access side</legend>
                  <div class="flex gap-2">
                    @for (side of accessSides; track side) {
                      <label [class]="'flex min-h-11 flex-1 items-center justify-center gap-2 rounded-xl border px-3 text-sm cursor-pointer ' + (form().accessSide === side ? 'border-[#6B1D2F] bg-[#fbf5f7] font-semibold text-[#6B1D2F]' : 'border-slate-200 bg-white')">
                        <input
                          type="radio"
                          name="accessSide"
                          [disabled]="isFrozen()"
                          [checked]="form().accessSide === side"
                          (change)="setField('accessSide', side)"
                          class="accent-[#6B1D2F]"
                        />
                        {{ side }}
                      </label>
                    }
                  </div>
                </fieldset>

                <label class="grid min-w-0 gap-1.5 text-sm font-medium text-slate-700">
                  Anatomical site
                  <input [disabled]="isFrozen()" [class]="inputCls" [ngModel]="form().anatomicalSite" (ngModelChange)="setField('anatomicalSite', $event)" placeholder="e.g. Radiocephalic / IJV" />
                </label>

                <label class="grid min-w-0 gap-1.5 text-sm font-medium text-slate-700">
                  Creation / insertion date
                  <input type="date" [disabled]="isFrozen()" [class]="inputCls" [ngModel]="form().accessCreationDate" (ngModelChange)="setField('accessCreationDate', $event)" />
                </label>

                <label class="grid min-w-0 gap-1.5 text-sm font-medium text-slate-700">
                  Last access assessment date
                  <input type="date" [disabled]="isFrozen()" [class]="inputCls" [ngModel]="form().lastAccessAssessmentDate" (ngModelChange)="setField('lastAccessAssessmentDate', $event)" />
                </label>

                <label class="grid min-w-0 gap-1.5 text-sm font-medium text-slate-700">
                  Thrill / bruit at AVF
                  <input [disabled]="isFrozen()" [class]="inputCls" [ngModel]="form().accessThrillBruit" (ngModelChange)="setField('accessThrillBruit', $event)" placeholder="Strong thrill & bruit / Weak / NA" />
                </label>

                <label class="grid min-w-0 gap-1.5 text-sm font-medium text-slate-700 md:col-span-2 lg:col-span-3">
                  Prior infections / Thrombosis / Interventions
                  <input [disabled]="isFrozen()" [class]="inputCls" [ngModel]="form().priorAccessEvents" (ngModelChange)="setField('priorAccessEvents', $event)" placeholder="History of thrombosis, fistuloplasty, exit-site infection or Nil" />
                </label>
              </div>
            </div>
          </div>
        </section>
      }

      <!-- SECTION 4: PRE-DIALYSIS NURSING ASSESSMENT (NO VITALS INPUTS HERE) -->
      @if (showSection('predialysis')) {
        <section [class]="panelCls + ' overflow-hidden'">
          <header class="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 bg-slate-50 px-5 py-3.5">
            <div class="flex items-center gap-2.5">
              <span class="flex h-7 w-7 items-center justify-center rounded-lg bg-[#6B1D2F] text-xs font-bold text-white">4</span>
              <h4 class="font-semibold text-slate-900">Pre-Dialysis Nursing Assessment</h4>
            </div>
            <span class="text-xs font-medium text-slate-600">{{ isFrozen() ? 'Locked' : 'Nurse Entry' }}</span>
          </header>

          <div class="space-y-4 p-5">
            <!-- Reminder note directing vitals entry to the Vitals & Vascular Access tab -->
            <div class="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#e6cdd5] bg-[#fbf5f7] px-4 py-3 text-sm">
              <div class="text-slate-700">
                <strong class="text-[#6B1D2F]">Pre-dialysis vitals</strong> (Temperature, BP, Pulse, RR, SpO₂, Weight &amp; IDWG) are entered directly in the
                <strong>Vitals &amp; Vascular Access</strong> tab.
                @if (patient().vitals) {
                  <span class="ml-1 text-xs font-medium text-emerald-800">
                    Current: BP {{ patient().vitals!.bp }} · PR {{ patient().vitals!.pulse }} · SpO₂ {{ patient().vitals!.spo2 }}%
                  </span>
                }
              </div>
              <button type="button" [class]="btnCls" (click)="openVitals.emit()">
                Open Vitals Tab
              </button>
            </div>

            <div class="grid gap-4 md:grid-cols-3">
              <label class="grid min-w-0 gap-1.5 text-sm font-medium text-slate-700">
                Bystander / Attender Name
                <input [disabled]="isFrozen()" [class]="inputCls" [ngModel]="form().senderName" (ngModelChange)="setField('senderName', $event)" placeholder="Attender name" />
              </label>

              <label class="grid min-w-0 gap-1.5 text-sm font-medium text-slate-700">
                Relation
                <input [disabled]="isFrozen()" [class]="inputCls" [ngModel]="form().senderRelation" (ngModelChange)="setField('senderRelation', $event)" placeholder="e.g. Spouse, Son, Daughter" />
              </label>

              <label class="grid min-w-0 gap-1.5 text-sm font-medium text-slate-700">
                Contact Number
                <input type="tel" [disabled]="isFrozen()" [class]="inputCls" [ngModel]="form().senderContact" (ngModelChange)="setField('senderContact', $event)" placeholder="10-digit mobile no." />
              </label>
            </div>

            <div class="grid gap-4 md:grid-cols-2">
              <label class="grid min-w-0 gap-1.5 text-sm font-medium text-slate-700">
                Pre-dialysis access site check (infection signs / tenderness)
                <input [disabled]="isFrozen()" [class]="inputCls" [ngModel]="form().preDialysisAccessCheck" (ngModelChange)="setField('preDialysisAccessCheck', $event)" placeholder="Clean, dry, no erythema / swelling / discharge" />
              </label>

              <label class="grid min-w-0 gap-1.5 text-sm font-medium text-slate-700">
                Pain score / site / onset
                <input [disabled]="isFrozen()" [class]="inputCls" [ngModel]="form().painScoreSiteOnset" (ngModelChange)="setField('painScoreSiteOnset', $event)" placeholder="e.g. 0/10, no acute pain" />
              </label>

              <label class="grid min-w-0 gap-1.5 text-sm font-medium text-slate-700">
                Symptoms before session
                <input [disabled]="isFrozen()" [class]="inputCls" [ngModel]="form().symptoms" (ngModelChange)="setField('symptoms', $event)" placeholder="Dyspnoea, oedema, fever, nausea or None" />
              </label>

              <label class="grid min-w-0 gap-1.5 text-sm font-medium text-slate-700">
                Abnormal labs flagged (Nurse review)
                <input [disabled]="isFrozen()" [class]="inputCls" [ngModel]="form().abnormalLabs" (ngModelChange)="setField('abnormalLabs', $event)" placeholder="e.g. K+ 5.8, Hb 8.2 or None" />
              </label>

              <label class="grid min-w-0 gap-1.5 text-sm font-medium text-slate-700">
                Pending infection screen
                <input [disabled]="isFrozen()" [class]="inputCls" [ngModel]="form().pendingInfectionScreen" (ngModelChange)="setField('pendingInfectionScreen', $event)" placeholder="e.g. Quarterly Anti-HCV RNA, or Nil" />
              </label>

              <div class="grid gap-4 sm:grid-cols-2">
                <label class="grid min-w-0 gap-1.5 text-sm font-medium text-slate-700">
                  Next screening due date
                  <input type="date" [disabled]="isFrozen()" [class]="inputCls" [ngModel]="form().nextDueDate" (ngModelChange)="setField('nextDueDate', $event)" />
                </label>

                <label class="grid min-w-0 gap-1.5 text-sm font-medium text-slate-700">
                  HICC follow-up due
                  <input type="date" [disabled]="isFrozen()" [class]="inputCls" [ngModel]="form().hiccFollowUpDue" (ngModelChange)="setField('hiccFollowUpDue', $event)" />
                </label>
              </div>
            </div>
          </div>
        </section>
      }

      <!-- SECTION 5: INTRADIALYTIC OBSERVATIONS, MEDICATIONS & COMPLICATION RECORD -->
      @if (showSection('intradialytic')) {
        <section [class]="panelCls + ' overflow-hidden'">
          <header class="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 bg-slate-50 px-5 py-3.5">
            <div class="flex items-center gap-2.5">
              <span class="flex h-7 w-7 items-center justify-center rounded-lg bg-[#6B1D2F] text-xs font-bold text-white">5</span>
              <h4 class="font-semibold text-slate-900">Intradialytic Observations, Medications &amp; Complication Record</h4>
            </div>
            <span class="text-xs font-medium text-slate-600">{{ isFrozen() ? 'Locked' : 'Nurse Entry' }}</span>
          </header>

          <div class="space-y-6 p-5">
            <!-- Intradialytic Observations -->
            <div>
              <div class="mb-2 flex flex-wrap items-center justify-between gap-2">
                <h5 class="text-sm font-semibold text-slate-900">Intradialytic observations and machine response</h5>
                @if (!isFrozen()) {
                  <button type="button" [class]="btnCls" (click)="addIntradialyticRow()">
                    <app-icon name="plus" className="h-4 w-4" />Add Reading
                  </button>
                }
              </div>
              <div class="overflow-x-auto rounded-xl border border-slate-200">
                <table class="w-full min-w-[600px] text-left text-sm">
                  <thead class="bg-[#f8f5f7] text-xs font-semibold text-slate-600">
                    <tr>
                      <th class="px-3 py-2.5">Time</th>
                      <th class="px-3 py-2.5">BP</th>
                      <th class="px-3 py-2.5">PR</th>
                      <th class="px-3 py-2.5">RR</th>
                      <th class="px-3 py-2.5">SpO₂</th>
                      @if (!isFrozen()) {
                        <th class="w-16 px-3 py-2.5 text-center">Action</th>
                      }
                    </tr>
                  </thead>
                  <tbody>
                    @for (row of form().intradialyticRows; track $index; let i = $index) {
                      <tr class="border-t border-slate-100">
                        <td class="p-2"><input [disabled]="isFrozen()" [class]="cellCls" [ngModel]="row.time" (ngModelChange)="updateRow('intradialyticRows', i, 'time', $event)" placeholder="07:30 AM" /></td>
                        <td class="p-2"><input [disabled]="isFrozen()" [class]="cellCls" [ngModel]="row.bp" (ngModelChange)="updateRow('intradialyticRows', i, 'bp', $event)" placeholder="126/80" /></td>
                        <td class="p-2"><input [disabled]="isFrozen()" [class]="cellCls" [ngModel]="row.pr" (ngModelChange)="updateRow('intradialyticRows', i, 'pr', $event)" placeholder="78" /></td>
                        <td class="p-2"><input [disabled]="isFrozen()" [class]="cellCls" [ngModel]="row.rr" (ngModelChange)="updateRow('intradialyticRows', i, 'rr', $event)" placeholder="18" /></td>
                        <td class="p-2"><input [disabled]="isFrozen()" [class]="cellCls" [ngModel]="row.spo2" (ngModelChange)="updateRow('intradialyticRows', i, 'spo2', $event)" placeholder="98%" /></td>
                        @if (!isFrozen()) {
                          <td class="p-2 text-center">
                            <button type="button" class="text-xs font-semibold text-red-700 hover:underline cursor-pointer" (click)="removeRow('intradialyticRows', i)">Remove</button>
                          </td>
                        }
                      </tr>
                    }
                  </tbody>
                </table>
              </div>
            </div>

            <!-- Medicine / fluid / blood product table -->
            <div>
              <div class="mb-2 flex flex-wrap items-center justify-between gap-2">
                <h5 class="text-sm font-semibold text-slate-900">Medications, Fluids &amp; Blood Products Administered</h5>
                @if (!isFrozen()) {
                  <button type="button" [class]="btnCls" (click)="addMedicationRow()">
                    <app-icon name="plus" className="h-4 w-4" />Add Entry
                  </button>
                }
              </div>
              <div class="overflow-x-auto rounded-xl border border-slate-200">
                <table class="w-full min-w-[660px] text-left text-sm">
                  <thead class="bg-[#f8f5f7] text-xs font-semibold text-slate-600">
                    <tr>
                      <th class="px-3 py-2.5">Time</th>
                      <th class="px-3 py-2.5">Medicine / fluid / blood product, dose</th>
                      <th class="px-3 py-2.5">Route / rate / order ref</th>
                      <th class="px-3 py-2.5">Administered by / sign</th>
                      @if (!isFrozen()) {
                        <th class="w-16 px-3 py-2.5 text-center">Action</th>
                      }
                    </tr>
                  </thead>
                  <tbody>
                    @for (row of form().medicationRows; track $index; let i = $index) {
                      <tr class="border-t border-slate-100">
                        <td class="p-2"><input [disabled]="isFrozen()" [class]="cellCls" [ngModel]="row.time" (ngModelChange)="updateRow('medicationRows', i, 'time', $event)" placeholder="08:00 AM" /></td>
                        <td class="p-2"><input [disabled]="isFrozen()" [class]="cellCls" [ngModel]="row.medicineDose" (ngModelChange)="updateRow('medicationRows', i, 'medicineDose', $event)" placeholder="Heparin 2500 IU / NS 100 mL" /></td>
                        <td class="p-2"><input [disabled]="isFrozen()" [class]="cellCls" [ngModel]="row.routeOrderRef" (ngModelChange)="updateRow('medicationRows', i, 'routeOrderRef', $event)" placeholder="IV bolus / ORD-12" /></td>
                        <td class="p-2"><input [disabled]="isFrozen()" [class]="cellCls" [ngModel]="row.administeredBy" (ngModelChange)="updateRow('medicationRows', i, 'administeredBy', $event)" placeholder="Anjali Devi" /></td>
                        @if (!isFrozen()) {
                          <td class="p-2 text-center">
                            <button type="button" class="text-xs font-semibold text-red-700 hover:underline cursor-pointer" (click)="removeRow('medicationRows', i)">Remove</button>
                          </td>
                        }
                      </tr>
                    }
                  </tbody>
                </table>
              </div>
            </div>

            <!-- Complication and escalation record -->
            <div>
              <div class="mb-2 flex flex-wrap items-center justify-between gap-2">
                <h5 class="text-sm font-semibold text-slate-900">Complication and escalation record</h5>
                @if (!isFrozen()) {
                  <button type="button" [class]="btnCls" (click)="addComplicationRow()">
                    <app-icon name="plus" className="h-4 w-4" />Add Entry
                  </button>
                }
              </div>
              <div class="overflow-x-auto rounded-xl border border-slate-200">
                <table class="w-full min-w-[640px] text-left text-sm">
                  <thead class="bg-[#f8f5f7] text-xs font-semibold text-slate-600">
                    <tr>
                      <th class="px-3 py-2.5">Event / time</th>
                      <th class="px-3 py-2.5">Response / medical contact time</th>
                      <th class="px-3 py-2.5">Doctor instruction and clinical outcome</th>
                      @if (!isFrozen()) {
                        <th class="w-16 px-3 py-2.5 text-center">Action</th>
                      }
                    </tr>
                  </thead>
                  <tbody>
                    @for (row of form().complicationRows; track $index; let i = $index) {
                      <tr class="border-t border-slate-100">
                        <td class="p-2"><input [disabled]="isFrozen()" [class]="cellCls" [ngModel]="row.eventTime" (ngModelChange)="updateRow('complicationRows', i, 'eventTime', $event)" placeholder="Event & time or Nil" /></td>
                        <td class="p-2"><input [disabled]="isFrozen()" [class]="cellCls" [ngModel]="row.responseContactTime" (ngModelChange)="updateRow('complicationRows', i, 'responseContactTime', $event)" placeholder="Nursing action & doctor notified time" /></td>
                        <td class="p-2"><input [disabled]="isFrozen()" [class]="cellCls" [ngModel]="row.doctorInstructionOutcome" (ngModelChange)="updateRow('complicationRows', i, 'doctorInstructionOutcome', $event)" placeholder="Instruction & patient outcome" /></td>
                        @if (!isFrozen()) {
                          <td class="p-2 text-center">
                            <button type="button" class="text-xs font-semibold text-red-700 hover:underline cursor-pointer" (click)="removeRow('complicationRows', i)">Remove</button>
                          </td>
                        }
                      </tr>
                    }
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        </section>
      }

      <!-- SECTION 6: POST-DIALYSIS ASSESSMENT, DISPOSITION & DISCHARGE CRITERIA -->
      @if (showSection('postdialysis')) {
        <section [class]="panelCls + ' overflow-hidden'">
          <header class="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 bg-slate-50 px-5 py-3.5">
            <div class="flex items-center gap-2.5">
              <span class="flex h-7 w-7 items-center justify-center rounded-lg bg-[#6B1D2F] text-xs font-bold text-white">6</span>
              <h4 class="font-semibold text-slate-900">Post-Dialysis Assessment, Disposition &amp; Discharge Criteria</h4>
            </div>
            <span class="text-xs font-medium text-slate-600">{{ isFrozen() ? 'Locked' : 'Nurse Entry' }}</span>
          </header>

          <div class="space-y-6 p-5">
            <div class="grid gap-4 md:grid-cols-2 lg:grid-cols-4">
              <label class="grid min-w-0 gap-1.5 text-sm font-medium text-slate-700">
                HD finished (time)
                <input [disabled]="isFrozen()" [class]="inputCls" [ngModel]="form().hdFinished" (ngModelChange)="setField('hdFinished', $event)" placeholder="e.g. 11:00 AM" />
              </label>

              <label class="grid min-w-0 gap-1.5 text-sm font-medium text-slate-700">
                Actual duration
                <input [disabled]="isFrozen()" [class]="inputCls" [ngModel]="form().actualDuration" (ngModelChange)="setField('actualDuration', $event)" placeholder="e.g. 4 hrs 00 min" />
              </label>

              <label class="grid min-w-0 gap-1.5 text-sm font-medium text-slate-700">
                Post weight (kg)
                <input [disabled]="isFrozen()" [class]="inputCls" [ngModel]="form().postWeight" (ngModelChange)="setField('postWeight', $event)" placeholder="e.g. 64.8" />
              </label>

              <label class="grid min-w-0 gap-1.5 text-sm font-medium text-slate-700">
                UF target vs achieved
                <input [disabled]="isFrozen()" [class]="inputCls" [ngModel]="form().ufTargetVsAchieved" (ngModelChange)="setField('ufTargetVsAchieved', $event)" placeholder="e.g. 2.5 L / 2.4 L" />
              </label>
            </div>

            <!-- Post Vitals strip -->
            <div class="rounded-xl border border-slate-200 bg-slate-50/70 p-4">
              <h5 class="mb-3 text-sm font-semibold text-slate-900">Post-Dialysis Vitals</h5>
              <div class="grid gap-3 sm:grid-cols-2 md:grid-cols-5">
                <label class="grid min-w-0 gap-1 text-xs font-medium text-slate-700">
                  Post BP (mmHg)
                  <input [disabled]="isFrozen()" [class]="cellCls" [ngModel]="form().postBp" (ngModelChange)="setField('postBp', $event)" placeholder="124/78" />
                </label>
                <label class="grid min-w-0 gap-1 text-xs font-medium text-slate-700">
                  Post PR (/min)
                  <input [disabled]="isFrozen()" [class]="cellCls" [ngModel]="form().postPr" (ngModelChange)="setField('postPr', $event)" placeholder="76" />
                </label>
                <label class="grid min-w-0 gap-1 text-xs font-medium text-slate-700">
                  Temp (°C / °F)
                  <input [disabled]="isFrozen()" [class]="cellCls" [ngModel]="form().postTemp" (ngModelChange)="setField('postTemp', $event)" placeholder="36.8°C" />
                </label>
                <label class="grid min-w-0 gap-1 text-xs font-medium text-slate-700">
                  RR (/min)
                  <input [disabled]="isFrozen()" [class]="cellCls" [ngModel]="form().postRr" (ngModelChange)="setField('postRr', $event)" placeholder="18" />
                </label>
                <label class="grid min-w-0 gap-1 text-xs font-medium text-slate-700">
                  SpO₂ (%)
                  <input [disabled]="isFrozen()" [class]="cellCls" [ngModel]="form().postSpo2" (ngModelChange)="setField('postSpo2', $event)" placeholder="99%" />
                </label>
              </div>
            </div>

            <div class="grid gap-4 md:grid-cols-2">
              <label class="grid min-w-0 gap-1.5 text-sm font-medium text-slate-700">
                Access haemostasis / bleeding / site status
                <input [disabled]="isFrozen()" [class]="inputCls" [ngModel]="form().accessHaemostasis" (ngModelChange)="setField('accessHaemostasis', $event)" placeholder="Haemostasis achieved, thrill present, dressing dry" />
              </label>

              <label class="grid min-w-0 gap-1.5 text-sm font-medium text-slate-700">
                Individualised discharge decision
                <input [disabled]="isFrozen()" [class]="inputCls" [ngModel]="form().dischargeDecision" (ngModelChange)="setField('dischargeDecision', $event)" placeholder="Discharged to home / Returned to ward" />
              </label>

              <label class="grid min-w-0 gap-1.5 text-sm font-medium text-slate-700">
                Intradialytic complication resolved if any
                <select [disabled]="isFrozen()" [class]="inputCls" [ngModel]="form().complicationResolved" (ngModelChange)="setField('complicationResolved', $event)">
                  <option value="">Select</option>
                  <option value="Y">Yes</option>
                  <option value="N">No</option>
                  <option value="NA">NA (None occurred)</option>
                </select>
              </label>

              <div class="grid gap-4 sm:grid-cols-2">
                <label class="grid min-w-0 gap-1.5 text-sm font-medium text-slate-700">
                  Medical review required?
                  <select [disabled]="isFrozen()" [class]="inputCls" [ngModel]="form().medicalReviewRequired" (ngModelChange)="setField('medicalReviewRequired', $event)">
                    <option value="">Select</option>
                    <option value="Y">Yes</option>
                    <option value="N">No</option>
                  </select>
                </label>

                <label class="grid min-w-0 gap-1.5 text-sm font-medium text-slate-700">
                  Clinically stable
                  <select [disabled]="isFrozen()" [class]="inputCls" [ngModel]="form().clinicallyStable" (ngModelChange)="setField('clinicallyStable', $event)">
                    <option value="">Select</option>
                    <option value="Y">Yes</option>
                    <option value="N">No</option>
                  </select>
                </label>
              </div>

              <label class="grid min-w-0 gap-1.5 text-sm font-medium text-slate-700">
                Pending tests
                <input [disabled]="isFrozen()" [class]="inputCls" [ngModel]="form().postPendingTests" (ngModelChange)="setField('postPendingTests', $event)" placeholder="Pending post-HD labs or Nil" />
              </label>

              <label class="grid min-w-0 gap-1.5 text-sm font-medium text-slate-700">
                Next HD date/time / transport instructions
                <input [disabled]="isFrozen()" [class]="inputCls" [ngModel]="form().nextHdInstructions" (ngModelChange)="setField('nextHdInstructions', $event)" placeholder="Next slot, wheelchair / ambulance if needed" />
              </label>

              <label class="grid min-w-0 gap-1.5 text-sm font-medium text-slate-700 md:col-span-2">
                Patient / caregiver advice and return precautions
                <textarea [disabled]="isFrozen()" [class]="inputCls + ' min-h-20 py-2.5'" [ngModel]="form().patientAdvice" (ngModelChange)="setField('patientAdvice', $event)" placeholder="Fluid restriction, AVF care, bleeding/fever emergency return advice"></textarea>
              </label>
            </div>

            <!-- Discharge Criteria Checklist (deduplicated once) -->
            <div>
              <h5 class="mb-2 text-sm font-semibold text-slate-900">Discharge Criteria Checklist</h5>
              <div class="overflow-x-auto rounded-xl border border-slate-200">
                <table class="w-full min-w-[600px] text-left text-sm">
                  <thead class="bg-[#f8f5f7] text-xs font-semibold text-slate-600">
                    <tr>
                      <th class="px-3 py-2.5">Discharge Criteria</th>
                      <th class="w-40 px-3 py-2.5">Yes / No</th>
                      <th class="px-3 py-2.5">Actuals</th>
                    </tr>
                  </thead>
                  <tbody>
                    @for (crit of form().dischargeCriteria; track crit.key; let i = $index) {
                      <tr class="border-t border-slate-100">
                        <td class="px-3 py-2.5 font-medium text-slate-800">{{ crit.label }}</td>
                        <td class="px-3 py-2">
                          <div class="flex gap-3">
                            @for (opt of ['Yes', 'No']; track opt) {
                              <label class="flex items-center gap-1.5 text-sm cursor-pointer">
                                <input
                                  type="radio"
                                  [name]="'dc-' + crit.key"
                                  [disabled]="isFrozen()"
                                  [checked]="crit.met === opt"
                                  (change)="updateRow('dischargeCriteria', i, 'met', opt)"
                                  class="accent-[#6B1D2F]"
                                />
                                {{ opt }}
                              </label>
                            }
                          </div>
                        </td>
                        <td class="p-2">
                          <input [disabled]="isFrozen()" [class]="cellCls" [ngModel]="crit.actuals" (ngModelChange)="updateRow('dischargeCriteria', i, 'actuals', $event)" placeholder="Recorded reading / status" />
                        </td>
                      </tr>
                    }
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        </section>
      }

      <!-- SECTION 7: ATTENDANCE DEVIATIONS (E2) & CAPA LINKAGE (E3) -->
      @if (showSection('deviations')) {
        <section [class]="panelCls + ' overflow-hidden'">
          <header class="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 bg-slate-50 px-5 py-3.5">
            <div class="flex items-center gap-2.5">
              <span class="flex h-7 w-7 items-center justify-center rounded-lg bg-[#6B1D2F] text-xs font-bold text-white">7</span>
              <h4 class="font-semibold text-slate-900">Attendance Deviations (E2) &amp; Patient-Level CAPA Linkage (E3)</h4>
            </div>
            <span class="text-xs font-medium text-slate-600">{{ isFrozen() ? 'Locked' : 'Nurse Entry' }}</span>
          </header>

          <div class="space-y-6 p-5">
            <!-- E2. Missed dialysis and scheduled treatment deviations -->
            <div>
              <div class="mb-2 flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h5 class="text-sm font-semibold text-slate-900">E2. Missed dialysis and scheduled treatment deviations (Every Month)</h5>
                  <p class="text-xs text-slate-600">Table must be filled every month — record "Nil" if no sessions were missed.</p>
                </div>
                @if (!isFrozen()) {
                  <button type="button" [class]="btnCls" (click)="addDeviationRow()">
                    <app-icon name="plus" className="h-4 w-4" />Add Row
                  </button>
                }
              </div>
              <div class="overflow-x-auto rounded-xl border border-slate-200">
                <table class="w-full min-w-[660px] text-left text-sm">
                  <thead class="bg-[#f8f5f7] text-xs font-semibold text-slate-600">
                    <tr>
                      <th class="px-3 py-2.5">Scheduled date/time</th>
                      <th class="px-3 py-2.5">Attendance / actual session</th>
                      <th class="px-3 py-2.5">Reason / patient contacted</th>
                      <th class="px-3 py-2.5">Medical decision / new date</th>
                      @if (!isFrozen()) {
                        <th class="w-16 px-3 py-2.5 text-center">Action</th>
                      }
                    </tr>
                  </thead>
                  <tbody>
                    @for (row of form().attendanceDeviations; track $index; let i = $index) {
                      <tr class="border-t border-slate-100">
                        <td class="p-2"><input [disabled]="isFrozen()" [class]="cellCls" [ngModel]="row.scheduledDateTime" (ngModelChange)="updateRow('attendanceDeviations', i, 'scheduledDateTime', $event)" placeholder="Date / time or Nil" /></td>
                        <td class="p-2"><input [disabled]="isFrozen()" [class]="cellCls" [ngModel]="row.attendanceSession" (ngModelChange)="updateRow('attendanceDeviations', i, 'attendanceSession', $event)" placeholder="Attended / Missed" /></td>
                        <td class="p-2"><input [disabled]="isFrozen()" [class]="cellCls" [ngModel]="row.reasonContacted" (ngModelChange)="updateRow('attendanceDeviations', i, 'reasonContacted', $event)" placeholder="Reason & call log" /></td>
                        <td class="p-2"><input [disabled]="isFrozen()" [class]="cellCls" [ngModel]="row.medicalDecisionDate" (ngModelChange)="updateRow('attendanceDeviations', i, 'medicalDecisionDate', $event)" placeholder="Rescheduled date / advice" /></td>
                        @if (!isFrozen()) {
                          <td class="p-2 text-center">
                            <button type="button" class="text-xs font-semibold text-red-700 hover:underline cursor-pointer" (click)="removeRow('attendanceDeviations', i)">Remove</button>
                          </td>
                        }
                      </tr>
                    }
                  </tbody>
                </table>
              </div>
            </div>

            <!-- E3. Patient-level CAPA linkage -->
            <div>
              <div class="mb-2 flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h5 class="text-sm font-semibold text-slate-900">E3. Patient-level CAPA linkage</h5>
                  <p class="text-xs text-slate-600">Confidential HICC investigation remains separate.</p>
                </div>
                @if (!isFrozen()) {
                  <button type="button" [class]="btnCls" (click)="addCapaRow()">
                    <app-icon name="plus" className="h-4 w-4" />Add Row
                  </button>
                }
              </div>
              <div class="overflow-x-auto rounded-xl border border-slate-200">
                <table class="w-full min-w-[660px] text-left text-sm">
                  <thead class="bg-[#f8f5f7] text-xs font-semibold text-slate-600">
                    <tr>
                      <th class="px-3 py-2.5">HICC / CAPA reference</th>
                      <th class="px-3 py-2.5">Patient-level action / due date</th>
                      <th class="px-3 py-2.5">Owner</th>
                      <th class="px-3 py-2.5">Verified closure evidence</th>
                      @if (!isFrozen()) {
                        <th class="w-16 px-3 py-2.5 text-center">Action</th>
                      }
                    </tr>
                  </thead>
                  <tbody>
                    @for (row of form().capaLinkage; track $index; let i = $index) {
                      <tr class="border-t border-slate-100">
                        <td class="p-2"><input [disabled]="isFrozen()" [class]="cellCls" [ngModel]="row.reference" (ngModelChange)="updateRow('capaLinkage', i, 'reference', $event)" placeholder="CAPA ref or NA" /></td>
                        <td class="p-2"><input [disabled]="isFrozen()" [class]="cellCls" [ngModel]="row.actionDueDate" (ngModelChange)="updateRow('capaLinkage', i, 'actionDueDate', $event)" placeholder="Action & due date" /></td>
                        <td class="p-2"><input [disabled]="isFrozen()" [class]="cellCls" [ngModel]="row.owner" (ngModelChange)="updateRow('capaLinkage', i, 'owner', $event)" placeholder="Nurse" /></td>
                        <td class="p-2"><input [disabled]="isFrozen()" [class]="cellCls" [ngModel]="row.closureEvidence" (ngModelChange)="updateRow('capaLinkage', i, 'closureEvidence', $event)" placeholder="Verification summary" /></td>
                        @if (!isFrozen()) {
                          <td class="p-2 text-center">
                            <button type="button" class="text-xs font-semibold text-red-700 hover:underline cursor-pointer" (click)="removeRow('capaLinkage', i)">Remove</button>
                          </td>
                        }
                      </tr>
                    }
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        </section>
      }

      <!-- Bottom Save / Submit Bar (only below the form) -->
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
        <app-dialog title="Submit Nursing Form" (close)="confirmSubmitOpen.set(false)">
          <div class="space-y-4">
            <p class="text-sm leading-6 text-slate-700">
              Are you sure you want to submit the Nursing Clinical Form for <strong>{{ patient().name }}</strong>
              (<span class="font-mono">{{ patient().uhid || patient().id }}</span>)?
            </p>
            <p class="rounded-xl border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900">
              Once submitted, the form will be locked and cannot be modified. Use <strong>Save</strong> if you still need to add readings later.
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
export class NursePatientFormComponent {
  private readonly state = inject(DialysisStateService);
  readonly patient = input.required<ClinicalRecord>();
  readonly machines = input.required<Machine[]>();
  readonly bookings = input.required<Booking[]>();
  readonly nurseName = input<string>('Anjali Devi');

  readonly saveForm = output<NurseFormData>();
  readonly openVitals = output<void>();

  readonly activeSection = signal<'all' | SectionId>('all');
  readonly confirmSubmitOpen = signal(false);
  readonly flagEditorOpen = signal(false);
  readonly flagDraftComment = signal('');
  readonly statusMessage = signal('');
  readonly form = signal<NurseFormData>(this.emptyForm());

  readonly sections = SECTION_META;
  readonly accessSides: ('Right' | 'Left')[] = ['Right', 'Left'];
  readonly flagSuggestions = ['Post-HD weight & UF', 'AVF creation date', 'Intradialytic readings', 'E2 deviation check', 'Discharge criteria'];
  readonly btnCls = BTN_CLS;
  readonly primaryCls = PRIMARY_CLS;
  readonly greenCls = GREEN_CLS;
  readonly inputCls = INPUT_CLS;
  readonly panelCls = PANEL_CLS;
  readonly lockedInputCls =
    'min-h-11 w-full min-w-0 rounded-xl border border-slate-200 bg-slate-50 px-3.5 text-sm font-medium text-slate-800 placeholder:text-slate-500 disabled:cursor-not-allowed disabled:opacity-100';
  readonly cellCls =
    'min-h-10 w-full min-w-0 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-sm text-slate-800 outline-none focus:border-[#9c5a6e] focus:ring-2 focus:ring-[#6B1D2F]/15 disabled:bg-slate-50 disabled:text-slate-600';

  readonly isFrozen = computed(() => this.patient().nurseForm?.status === 'submitted' || this.form().status === 'submitted');

  private readonly matchedProfile = computed(() => {
    const p = this.patient();
    const uhid = p.uhid || p.id;
    return PATIENT_PROFILES.find(pr => pr.uhid === uhid || pr.name === p.name);
  });

  private readonly matchedAdmission = computed(() => INPATIENT_ADMISSIONS.find(a => a.id === this.patient().id));

  private readonly matchedBooking = computed(() => {
    const p = this.patient();
    return this.bookings().find(b => b.patient === p.name) || null;
  });

  private readonly assignedMachine = computed(() => {
    const p = this.patient();
    const b = this.matchedBooking();
    if (b) {
      return this.machines().find(m => m.id === b.machine) || null;
    }
    const hdMatch = /HD-(\d+)/i.exec(p.schedule || p.sessionId || '');
    if (hdMatch) {
      const id = Number(hdMatch[1]);
      return this.machines().find(m => m.id === id) || null;
    }
    return null;
  });

  readonly previousDialysisType = computed<'Maintenance' | ''>(() => {
    const p = this.patient();
    if (
      p.status === 'Completed' ||
      p.status === 'Scheduled' ||
      p.status === 'In Session' ||
      Boolean(this.matchedProfile())
    ) {
      return 'Maintenance';
    }
    return '';
  });

  readonly lockedFieldGroups = computed(() => {
    const p = this.patient();
    const prof = this.matchedProfile();
    const adm = this.matchedAdmission();
    const b = this.matchedBooking();
    const machine = this.assignedMachine();

    const staff = machine
      ? {
          technician: machine.technician || defaultMachineStaff(machine.id).technician,
          nurse: machine.nurse || defaultMachineStaff(machine.id).nurse,
          pgDoctor: machine.pgDoctor || defaultMachineStaff(machine.id).pgDoctor,
          jrDoctor: machine.jrDoctor || defaultMachineStaff(machine.id).jrDoctor,
        }
      : null;

    const ev = machine ? this.state.evidence()[machine.id] : undefined;
    const matchedEv = ev && (!ev.sessionId || !p.sessionId || ev.sessionId === p.sessionId) ? ev : undefined;

    const uhid = p.uhid || prof?.uhid || adm?.uhid || p.id;
    const isIp = p.pathway === 'IP' || p.id.startsWith('IP-');
    const padId = machine ? String(machine.id).padStart(2, '0') : '';

    const shiftStation = machine
      ? `${b?.shift || (p.schedule ? 'Scheduled' : 'Assigned')} · HD-${padId} (Bay ${machine.bay})`
      : adm
        ? `${adm.ward} · ${adm.bed}`
        : machinePoolText(p.schedule || '');

    const req = requiredClinicalReports(p);
    const pendingCount = pendingClinical(p);
    const pendingNames = req.filter(t => !p.uploads[t]?.data);

    const hcv = p.screening['Anti-HCV'] && p.screening['Anti-HCV'] !== 'Pending'
      ? p.screening['Anti-HCV']
      : p.pool.includes('HCV') ? 'Positive' : p.pool ? 'Negative' : '';
    const hbv = p.screening['HBsAg'] && p.screening['HBsAg'] !== 'Pending'
      ? p.screening['HBsAg']
      : p.pool.includes('HBV') ? 'Positive' : p.pool ? 'Negative' : '';
    const hiv = p.screening['HIV'] && p.screening['HIV'] !== 'Pending'
      ? p.screening['HIV']
      : p.pool ? 'Negative' : '';

    const hbVal = prof ? `${prof.hb} g/dL` : Object.keys(p.uploads).length ? '10.6 g/dL' : '';
    const kVal = prof ? `${prof.potassium} mEq/L` : Object.keys(p.uploads).length ? '4.8 mEq/L' : '';
    const labSummary = hbVal || kVal ? `Hb: ${hbVal || '—'} · K+: ${kVal || '—'}` : '';

    return [
      {
        heading: 'Patient & Session Details',
        divider: false,
        fields: [
          { label: 'Patient Name / Label', value: `${p.name} (${p.age}/${p.sex} · ${p.blood})` },
          { label: 'UHID / IPID', value: isIp ? `UHID ${uhid} · IPID ${p.id}` : `UHID ${uhid}` },
          { label: 'Session ID / Date', value: p.sessionId || (b ? `${b.id} (${b.date})` : p.schedule ? machinePoolText(p.schedule) : '') },
          {
            label: 'Mobile No. / Address',
            value: `${p.phone && p.phone !== 'Not recorded' ? p.phone : prof?.phone || 'On file'} · ${p.address || 'Registered hospital address'}`,
          },
          { label: 'Date Registered at TSRM', value: p.intakeAt ? this.formatTime(p.intakeAt) : p.admissionDate || 'Registered' },
          { label: 'Nephrologist / Consultant', value: p.doctor || 'Dr. Meera Raman' },
        ],
      },
      {
        heading: 'Machine & Assigned Staff Details',
        divider: true,
        fields: [
          { label: 'Machine Asset ID', value: machine ? (machine.asset || `HD-${padId}`) : '' },
          { label: 'Machine Model & Serial No.', value: machine ? [machine.model, machine.serial].filter(Boolean).join(' · ') : '' },
          { label: 'Shift / Bed / Station', value: shiftStation },
          { label: 'Assigned Medical Officer (PG / JR)', value: staff ? `${staff.pgDoctor} · ${staff.jrDoctor}` : '' },
          { label: 'Assigned Nurse / Technician', value: staff ? `${staff.nurse} · ${staff.technician}` : '' },
          { label: 'Isolation Pool (Machine)', value: machine ? machinePoolName(machine.pool) : '' },
        ],
      },
      {
        heading: 'Technician Session Details',
        divider: true,
        fields: [
          { label: 'Treatment Flow (Qb / Qd)', value: p.status === 'In Session' || p.status === 'Completed' ? 'Qb 300 mL/min · Qd 500 mL/min' : '' },
          { label: 'Disinfection Cycle (Technician)', value: matchedEv?.cycle || '' },
          { label: 'Machine Run ID (Technician)', value: matchedEv?.run || '' },
          {
            label: 'Treatment Completion / Status',
            value: p.status === 'Completed'
              ? (p.completedAt ? `Completed · ${this.formatTime(p.completedAt)}` : 'Completed')
              : p.status === 'In Session'
                ? 'In Session'
                : '',
          },
        ],
      },
      {
        heading: 'Laboratory & Viral Screening Details',
        divider: true,
        fields: [
          { label: 'Current HCV (Anti-HCV / RNA)', value: hcv },
          { label: 'Current HBV (HBsAg)', value: hbv },
          { label: 'HIV Screening Status', value: hiv },
          { label: 'Precautions Advisory Ref / Pool', value: machinePoolName(p.pool) || '' },
          { label: 'Haemoglobin (Hb) · Potassium (K+)', value: labSummary },
          {
            label: 'Lab Order Status',
            value: req.length === 0 ? '' : pendingCount === 0 ? `All ${req.length} reports verified` : `${pendingCount} pending (${pendingNames.join(', ')})`,
          },
        ],
      },
    ];
  });

  private lastPatientId = '';
  private lastSavedMarker = '';

  constructor() {
    effect(() => {
      const p = this.patient();
      const nf = p.nurseForm;
      const marker = `${p.id}|${nf?.status || ''}|${nf?.lastSavedAt || ''}|${nf?.submittedAt || ''}|${nf?.flagged ? '1' : '0'}|${nf?.flaggedAt || ''}`;
      if (this.lastPatientId !== p.id || this.lastSavedMarker !== marker) {
        this.lastPatientId = p.id;
        this.lastSavedMarker = marker;
        this.form.set(buildInitialForm(p, this.previousDialysisType()));
        this.statusMessage.set('');
        this.flagEditorOpen.set(false);
      }
    });
  }

  private emptyForm(): NurseFormData {
    return {
      status: 'draft',
      dialysisType: '',
      referringFacility: '',
      firstDialysisDate: '',
      primaryRenalDiagnosis: '',
      ckdStage: '',
      comorbidities: '',
      otherComorbidities: '',
      allergies: '',
      residualUrineOutput: '',
      mobilityFallRisk: '',
      nutritionConcerns: '',
      transplantHistory: '',
      pdHistory: '',
      outsideDialysis: [],
      exposureHistory: [],
      accessType: '',
      accessSide: '',
      anatomicalSite: '',
      accessCreationDate: '',
      lastAccessAssessmentDate: '',
      accessThrillBruit: '',
      priorAccessEvents: '',
      senderName: '',
      senderRelation: '',
      senderContact: '',
      preDialysisAccessCheck: '',
      painScoreSiteOnset: '',
      symptoms: '',
      abnormalLabs: '',
      pendingInfectionScreen: '',
      nextDueDate: '',
      hiccFollowUpDue: '',
      intradialyticRows: [],
      medicationRows: [],
      complicationRows: [],
      hdFinished: '',
      actualDuration: '',
      postWeight: '',
      ufTargetVsAchieved: '',
      postBp: '',
      postPr: '',
      postTemp: '',
      postRr: '',
      postSpo2: '',
      accessHaemostasis: '',
      complicationResolved: '',
      medicalReviewRequired: '',
      clinicallyStable: '',
      dischargeDecision: '',
      postPendingTests: '',
      nextHdInstructions: '',
      patientAdvice: '',
      dischargeCriteria: [],
      attendanceDeviations: [],
      capaLinkage: [],
    };
  }

  showSection(id: SectionId): boolean {
    const sel = this.activeSection();
    return sel === 'all' || sel === id;
  }

  formatTime(iso: string): string {
    return new Date(iso).toLocaleString();
  }

  setField<K extends keyof NurseFormData>(key: K, value: NurseFormData[K]): void {
    if (this.isFrozen()) return;
    this.form.update(curr => ({ ...curr, [key]: value }));
  }

  updateRow(
    table:
      | 'outsideDialysis'
      | 'exposureHistory'
      | 'intradialyticRows'
      | 'medicationRows'
      | 'complicationRows'
      | 'dischargeCriteria'
      | 'attendanceDeviations'
      | 'capaLinkage',
    index: number,
    field: string,
    value: string
  ): void {
    if (this.isFrozen()) return;
    this.form.update(curr => {
      const next = cloneForm(curr);
      const rows = next[table] as unknown as Record<string, string>[];
      if (rows[index]) {
        rows[index] = { ...rows[index], [field]: value };
      }
      return next;
    });
  }

  removeRow(
    table: 'outsideDialysis' | 'intradialyticRows' | 'medicationRows' | 'complicationRows' | 'attendanceDeviations' | 'capaLinkage',
    index: number
  ): void {
    if (this.isFrozen()) return;
    this.form.update(curr => {
      const next = cloneForm(curr);
      const rows = next[table] as unknown[];
      if (rows.length > 1) {
        rows.splice(index, 1);
      }
      return next;
    });
  }

  addOutsideDialysis(): void {
    const row: OutsideDialysisRow = { centre: '', dates: '', sessions: '', access: '', recordAvailable: '' };
    this.form.update(curr => ({ ...curr, outsideDialysis: [...curr.outsideDialysis, row] }));
  }

  addIntradialyticRow(): void {
    const row: IntradialyticObservationRow = { time: '', bp: '', pr: '', rr: '', spo2: '' };
    this.form.update(curr => ({ ...curr, intradialyticRows: [...curr.intradialyticRows, row] }));
  }

  addMedicationRow(): void {
    const row: MedicationAdminRow = { time: '', medicineDose: '', routeOrderRef: '', administeredBy: this.nurseName() };
    this.form.update(curr => ({ ...curr, medicationRows: [...curr.medicationRows, row] }));
  }

  addComplicationRow(): void {
    const row: ComplicationEscalationRow = { eventTime: '', responseContactTime: '', doctorInstructionOutcome: '' };
    this.form.update(curr => ({ ...curr, complicationRows: [...curr.complicationRows, row] }));
  }

  addDeviationRow(): void {
    const row: AttendanceDeviationRow = { scheduledDateTime: '', attendanceSession: '', reasonContacted: '', medicalDecisionDate: '' };
    this.form.update(curr => ({ ...curr, attendanceDeviations: [...curr.attendanceDeviations, row] }));
  }

  addCapaRow(): void {
    const row: CapaLinkageRow = { reference: '', actionDueDate: '', owner: 'Nurse', closureEvidence: '' };
    this.form.update(curr => ({ ...curr, capaLinkage: [...curr.capaLinkage, row] }));
  }

  openFlagEditor(): void {
    if (this.isFrozen()) return;
    this.flagDraftComment.set(this.form().flagComment || '');
    this.flagEditorOpen.update(open => !open);
  }

  appendFlagChip(chip: string): void {
    this.flagDraftComment.update(curr => {
      const clean = curr.trim();
      if (!clean) return chip;
      if (clean.toLowerCase().includes(chip.toLowerCase())) return clean;
      return `${clean}, ${chip}`;
    });
  }

  saveFlagReminder(): void {
    const comment = this.flagDraftComment().trim();
    if (this.isFrozen() || !comment) return;
    const now = new Date().toISOString();
    const currentStatus = this.patient().nurseForm?.status === 'submitted' ? 'submitted' : 'draft';
    const payload: NurseFormData = {
      ...cloneForm(this.form()),
      status: currentStatus,
      flagged: true,
      flagComment: comment,
      flaggedAt: now,
    };
    this.lastSavedMarker = `${this.patient().id}|${payload.status}|${payload.lastSavedAt || ''}|${payload.submittedAt || ''}|1|${now}`;
    this.form.set(payload);
    this.flagEditorOpen.set(false);
    this.saveForm.emit(payload);
    this.statusMessage.set('Flag reminder saved.');
  }

  clearFlagReminder(): void {
    if (this.isFrozen()) return;
    const payload: NurseFormData = {
      ...cloneForm(this.form()),
      flagged: false,
      flagComment: '',
      flaggedAt: undefined,
    };
    this.lastSavedMarker = `${this.patient().id}|${payload.status}|${payload.lastSavedAt || ''}|${payload.submittedAt || ''}|0|`;
    this.form.set(payload);
    this.flagDraftComment.set('');
    this.flagEditorOpen.set(false);
    this.saveForm.emit(payload);
    this.statusMessage.set('Flag reminder cleared.');
  }

  saveDraft(): void {
    if (this.isFrozen()) return;
    const now = new Date().toISOString();
    const payload: NurseFormData = {
      ...cloneForm(this.form()),
      status: 'draft',
      lastSavedAt: now,
    };
    this.lastSavedMarker = `${this.patient().id}|draft|${now}||${payload.flagged ? '1' : '0'}|${payload.flaggedAt || ''}`;
    this.form.set(payload);
    this.saveForm.emit(payload);
    this.statusMessage.set('Saved. You can continue editing before submitting.');
  }

  submitAndFreeze(): void {
    if (this.isFrozen()) return;
    const now = new Date().toISOString();
    const payload: NurseFormData = {
      ...cloneForm(this.form()),
      status: 'submitted',
      lastSavedAt: now,
      submittedAt: now,
      submittedBy: `${this.nurseName()} (Nurse)`,
    };
    this.lastSavedMarker = `${this.patient().id}|submitted|${now}|${now}|${payload.flagged ? '1' : '0'}|${payload.flaggedAt || ''}`;
    this.form.set(payload);
    this.confirmSubmitOpen.set(false);
    this.saveForm.emit(payload);
    this.statusMessage.set('Form submitted and locked.');
  }
}
