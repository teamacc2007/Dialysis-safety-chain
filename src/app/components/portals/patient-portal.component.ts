import { Component, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import {
  Booking,
  CLINICAL_SHIFTS,
  PATIENT_PROFILES,
  PatientReport,
  formatDateDDMMYYYY,
  localDateKey,
  passportPDF,
  validOrderId,
} from '../../models/dialysis.models';
import { SafeUrlPipe } from '../../pipes/safe-url.pipe';
import { DialysisStateService } from '../../services/dialysis-state.service';
import { BrandLogoComponent } from '../shared/brand-logo.component';
import { DialogComponent } from '../shared/dialog.component';
import { IconComponent } from '../shared/icon.component';
import { PatientQrDialogComponent } from '../shared/patient-qr-dialog.component';

@Component({
  selector: 'app-patient-passport',
  standalone: true,
  imports: [BrandLogoComponent, IconComponent, PatientQrDialogComponent],
  template: `
    <div class="space-y-4">
      <!-- Digital Emergency Passport Hero Card -->
      <section class="relative overflow-hidden rounded-3xl bg-linear-to-br from-[#7b233a] via-[#6B1D2F] to-[#461221] p-5 text-white shadow-[0_14px_30px_-10px_rgba(107,29,47,0.45)]">
        <div class="pointer-events-none absolute -right-10 -top-10 h-36 w-36 rounded-full bg-white/10"></div>
        <div class="pointer-events-none absolute -bottom-12 -left-8 h-28 w-28 rounded-full bg-white/5"></div>

        <div class="relative flex items-center justify-between gap-2">
          <p class="flex items-center gap-1.5 text-[10px] font-bold tracking-[0.16em] text-rose-100">
            <app-brand-logo className="h-4 w-4 text-white" />
            {{ state.pt('DIALYSIS PASSPORT', 'டயாலிசிஸ் பாஸ்போர்ட்') }}
          </p>
          <span class="rounded-full bg-white/15 px-2.5 py-0.5 text-[10px] font-semibold text-rose-50 backdrop-blur-sm">
            {{ state.pt('ACTIVE', 'செயல்பாட்டில்') }}
          </span>
        </div>

        <div class="relative mt-4 flex items-end justify-between gap-3">
          <div class="min-w-0">
            <h2 class="truncate text-2xl font-bold leading-tight tracking-tight">{{ profile.name }}</h2>
            <p class="mt-1 text-xs font-medium text-rose-100">
              {{ profile.uhid }} · {{ profile.age }} {{ state.pt('yrs', 'வயது') }} · {{ state.pt(profile.sex, 'ஆண்') }}
            </p>
          </div>
          <span class="flex h-13 w-13 shrink-0 items-center justify-center rounded-2xl bg-white text-lg font-extrabold text-[#6B1D2F] shadow-md">
            {{ profile.blood }}
          </span>
        </div>

        <div class="relative mt-5 grid grid-cols-2 gap-2.5">
          <button
            type="button"
            (click)="qrOpen.set(true)"
            class="flex h-11 items-center justify-center gap-2 rounded-2xl bg-white/15 text-xs font-semibold text-white ring-1 ring-white/25 backdrop-blur-sm transition hover:bg-white/25 active:scale-[0.98] cursor-pointer"
          >
            <app-icon name="grid" className="h-4 w-4" />
            {{ state.pt('QR', 'QR') }}
          </button>
          <button
            type="button"
            (click)="downloadPassport()"
            class="flex h-11 items-center justify-center gap-2 rounded-2xl bg-white text-xs font-bold text-[#6B1D2F] shadow-sm transition hover:bg-rose-50 active:scale-[0.98] cursor-pointer"
          >
            <app-icon name="download" className="h-4 w-4" />
            {{ state.pt('Download', 'பதிவிறக்கம்') }}
          </button>
        </div>
      </section>

      <!-- Safety Screening Status Card -->
      <section class="flex items-center gap-3 rounded-2xl border border-emerald-200/80 bg-emerald-50 px-4 py-3.5 text-emerald-900">
        <span class="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-emerald-600/10 text-emerald-700">
          <app-icon name="shield" className="h-5 w-5" />
        </span>
        <div class="min-w-0 flex-1">
          <p class="text-sm font-bold leading-tight">
            {{ state.pt('Hepatitis Negative', 'ஹெபடைடிஸ் இல்லை') }}
          </p>
          <p class="mt-0.5 text-[11px] leading-snug text-emerald-800/90">
            Anti-HCV · HBsAg · HIV {{ state.pt('Non-reactive', 'எதிர்வினையற்றது') }}
          </p>
          <p class="mt-0.5 text-[11px] font-medium text-emerald-700">
            {{ state.pt('Screened', 'பரிசோதனை') }}: 20/11/2025
          </p>
        </div>
      </section>

      <!-- Pending Tests Alert Shortcut -->
      @if (state.pendingTestCount() > 0) {
        <button
          type="button"
          (click)="state.go('Pending Test')"
          class="flex w-full items-center gap-3 rounded-2xl border border-amber-200 bg-amber-50 px-4 py-3.5 text-left transition active:scale-[0.99] cursor-pointer"
        >
          <span class="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-amber-500/15 text-amber-800">
            <app-icon name="heart" className="h-5 w-5" />
          </span>
          <div class="min-w-0 flex-1">
            <p class="text-sm font-bold text-amber-950">
              {{ state.pendingTestCount() }} {{ state.pt('Pending Reports', 'நிலுவை அறிக்கைகள்') }}
            </p>
            <p class="mt-0.5 text-xs text-amber-800">
              {{ state.pt('Tap to upload required lab reports', 'தேவையான அறிக்கைகளை பதிவேற்றவும்') }}
            </p>
          </div>
          <app-icon name="arrow" className="h-4 w-4 shrink-0 text-amber-800" />
        </button>
      }

      <!-- 2x2 Quick Info Tiles -->
      <section>
        <h3 class="mb-2.5 px-0.5 text-xs font-bold uppercase tracking-wider text-slate-500">
          {{ state.pt('Care Details', 'பராமரிப்பு விவரங்கள்') }}
        </h3>
        <div class="grid grid-cols-2 gap-2.5">
          @for (entry of entries(); track entry.label) {
            <div class="rounded-2xl border border-[#ece1e6] bg-white p-3.5 shadow-[0_2px_10px_-6px_rgba(70,20,36,0.12)]">
              <span class="inline-flex h-8 w-8 items-center justify-center rounded-xl bg-[#faf0f3] text-[#6B1D2F]">
                <app-icon [name]="entry.icon" className="h-4 w-4" />
              </span>
              <p class="mt-2.5 text-[11px] font-medium text-slate-500">{{ entry.label }}</p>
              <p class="mt-0.5 break-words text-xs font-bold leading-snug text-slate-900">{{ entry.value }}</p>
            </div>
          }
        </div>
      </section>

      <!-- Next Session Quick Card -->
      <section>
        <div class="mb-2.5 flex items-center justify-between px-0.5">
          <h3 class="text-xs font-bold uppercase tracking-wider text-slate-500">
            {{ state.pt('Next Session', 'அடுத்த அமர்வு') }}
          </h3>
          <button
            type="button"
            (click)="state.go('Scheduled Dialysis')"
            class="text-xs font-semibold text-[#6B1D2F] hover:underline cursor-pointer"
          >
            {{ state.pt('See all', 'அனைத்தும்') }}
          </button>
        </div>

        @if (nextSession(); as next) {
          <button
            type="button"
            (click)="state.go('Scheduled Dialysis')"
            class="flex w-full items-center gap-3 rounded-2xl border border-[#ece1e6] bg-white p-4 text-left shadow-[0_2px_10px_-6px_rgba(70,20,36,0.12)] transition hover:border-[#d8bbc5] active:scale-[0.99] cursor-pointer"
          >
            <span class="flex h-12 w-12 shrink-0 flex-col items-center justify-center rounded-2xl bg-[#f8eef1] text-[#6B1D2F]">
              <app-icon name="calendar" className="h-5 w-5" />
            </span>
            <div class="min-w-0 flex-1">
              <p class="text-sm font-bold text-slate-900">{{ formatDate(next.date) }}</p>
              <p class="mt-0.5 text-xs text-slate-600">{{ shiftRange(next.shift) }} · HD-{{ pad(next.machine) }}</p>
              <p class="mt-1 truncate font-mono text-[11px] text-slate-500">{{ next.id }}</p>
            </div>
            <app-icon name="arrow" className="h-4 w-4 shrink-0 text-[#6B1D2F]" />
          </button>
        } @else {
          <div class="rounded-2xl border border-dashed border-slate-300 bg-white px-4 py-5 text-center text-xs text-slate-500">
            {{ state.pt('No upcoming dialysis sessions scheduled.', 'வரவிருக்கும் அமர்வுகள் இல்லை.') }}
          </div>
        }
      </section>
    </div>

    @if (qrOpen()) {
      <app-patient-qr-dialog
        [patientId]="profile.uhid"
        [patientName]="profile.name"
        [age]="profile.age"
        [sex]="profile.sex"
        [bloodGroup]="profile.blood"
        [phone]="profile.phone"
        [diagnosis]="profile.diagnosis"
        [access]="profile.access"
        (close)="qrOpen.set(false)"
      />
    }
  `,
})
export class PatientPassportComponent {
  readonly state = inject(DialysisStateService);
  readonly profile = PATIENT_PROFILES[0];
  readonly qrOpen = signal(false);
  readonly today = localDateKey(new Date());

  readonly entries = computed<{ label: string; value: string; icon: string }[]>(() => [
    {
      label: this.state.pt('Phone', 'தொலைபேசி'),
      value: this.profile.phone,
      icon: 'call',
    },
    {
      label: this.state.pt('Dry weight', 'உலர் எடை'),
      value: `${this.profile.dry.toFixed(1)} kg`,
      icon: 'heart',
    },
    {
      label: this.state.pt('Access', 'அணுகல்'),
      value: this.state.pt('Left AV Fistula', 'இடது AV ஃபிஸ்டுலா'),
      icon: 'shield',
    },
    {
      label: this.state.pt('Nephrologist', 'மருத்துவர்'),
      value: 'Dr. Meera Raman',
      icon: 'users',
    },
  ]);

  readonly nextSession = computed(() =>
    this.state
      .bookings()
      .filter(b => b.patient === 'R. Krishnan' && b.date >= this.today)
      .sort((a, b) => a.date.localeCompare(b.date))[0]
  );

  pad(n: number): string {
    return String(n).padStart(2, '0');
  }

  formatDate(date: string): string {
    return formatDateDDMMYYYY(date);
  }

  shiftRange(code: string): string {
    return CLINICAL_SHIFTS.find(s => s.code === code)?.range || code;
  }

  downloadPassport(): void {
    passportPDF();
  }
}

@Component({
  selector: 'app-patient-pages',
  standalone: true,
  imports: [FormsModule, DialogComponent, IconComponent, SafeUrlPipe],
  template: `
    <div class="space-y-4">
      @if (message()) {
        <div
          role="status"
          class="flex items-start justify-between gap-2 rounded-2xl border border-blue-200 bg-blue-50 px-3.5 py-3 text-xs font-medium text-blue-900"
        >
          <span>{{ message() }}</span>
          <button
            type="button"
            aria-label="Dismiss"
            (click)="message.set('')"
            class="shrink-0 text-blue-700 hover:text-blue-950 cursor-pointer"
          >
            <app-icon name="close" className="h-3.5 w-3.5" />
          </button>
        </div>
      }

      <!-- PENDING TEST (MOBILE CARDS) -->
      @if (state.view() === 'Pending Test') {
        <div class="flex items-center justify-between px-0.5">
          <h2 class="text-xs font-bold uppercase tracking-wider text-slate-500">
            {{ state.pt('Prescribed reports', 'பரிந்துரைத்த அறிக்கைகள்') }}
          </h2>
          <span class="rounded-full bg-[#f6e8ed] px-2.5 py-0.5 text-[11px] font-bold text-[#6B1D2F]">
            {{ tests().length }}
          </span>
        </div>

        @if (!tests().length) {
          <div class="rounded-3xl border border-dashed border-slate-300 bg-white px-5 py-10 text-center">
            <span class="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-[#faf0f3] text-[#6B1D2F]">
              <app-icon name="check" className="h-6 w-6" />
            </span>
            <p class="mt-3 text-sm font-semibold text-slate-800">
              {{ state.pt('All caught up', 'நிலுவை அறிக்கைகள் இல்லை') }}
            </p>
            <p class="mt-1 text-xs text-slate-500">
              {{ state.pt('No reports have been prescribed yet.', 'இன்னும் அறிக்கைகள் பரிந்துரைக்கப்படவில்லை.') }}
            </p>
          </div>
        } @else {
          <div class="space-y-3">
            @for (test of tests(); track test) {
              @let uploaded = uploadedReportFor(test);
              <article class="rounded-2xl border border-[#ece1e6] bg-white p-4 shadow-[0_2px_10px_-6px_rgba(70,20,36,0.12)]">
                <div class="flex items-start justify-between gap-2">
                  <div class="min-w-0">
                    <h3 class="text-sm font-bold leading-snug text-slate-900">{{ test }}</h3>
                    <p class="mt-0.5 text-[11px] text-slate-500">
                      {{ uploaded ? uploaded.filename : state.pt('PDF or image · max 2 MB', 'PDF அல்லது படம் · அதிகபட்சம் 2 MB') }}
                    </p>
                  </div>
                  <span
                    [class]="
                      'shrink-0 rounded-full px-2.5 py-1 text-[11px] font-semibold ' +
                      (uploaded ? 'bg-emerald-50 text-emerald-700' : 'bg-amber-50 text-amber-800')
                    "
                  >
                    {{ uploaded ? state.pt('Uploaded', 'பதிவேற்றப்பட்டது') : state.pt('Pending', 'நிலுவை') }}
                  </span>
                </div>

                <div class="mt-3.5 flex items-center gap-2">
                  <div class="w-28 shrink-0">
                    <label class="sr-only" [attr.for]="'order-' + test">Order ID</label>
                    <input
                      [id]="'order-' + test"
                      [attr.aria-label]="test + ' Order ID'"
                      inputmode="numeric"
                      maxlength="2"
                      pattern="[0-9]{1,2}"
                      [ngModel]="orderValueFor(test, uploaded)"
                      (ngModelChange)="onOrderInput(test, $event)"
                      (blur)="saveOrderId(test, uploaded)"
                      class="h-11 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 text-center text-sm font-semibold text-slate-900 outline-none transition focus:border-[#6B1D2F] focus:bg-white focus:ring-2 focus:ring-[#6B1D2F]/15"
                      placeholder="Order ID"
                    />
                  </div>

                  <div class="flex flex-1 items-center gap-2">
                    @if (uploaded) {
                      <button
                        type="button"
                        (click)="failed.set(false); preview.set(uploaded)"
                        class="flex h-11 flex-1 items-center justify-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 text-xs font-semibold text-slate-800 transition hover:bg-slate-50 active:scale-[0.98] cursor-pointer"
                      >
                        <app-icon name="eye" className="h-4 w-4" />
                        {{ state.pt('View', 'காண்க') }}
                      </button>
                    }
                    <label
                      class="flex h-11 flex-1 cursor-pointer items-center justify-center gap-1.5 rounded-xl bg-[#6B1D2F] px-3 text-xs font-semibold text-white shadow-sm transition hover:bg-[#581626] active:scale-[0.98] focus-within:ring-2 focus-within:ring-[#6B1D2F] focus-within:ring-offset-1"
                    >
                      <app-icon name="upload" className="h-4 w-4" />
                      {{ uploaded ? state.pt('Replace', 'மாற்று') : state.pt('Upload', 'பதிவேற்று') }}
                      <input
                        class="sr-only"
                        [attr.aria-label]="'Upload ' + test"
                        type="file"
                        accept=".pdf,.jpg,.jpeg,.png,.webp"
                        (change)="onFileSelected(test, $event)"
                      />
                    </label>
                  </div>
                </div>
              </article>
            }
          </div>
          <p class="px-1 text-center text-[11px] leading-relaxed text-slate-500">
            {{ state.pt('Enter 1–2 digit Order ID before uploading. PDF, JPG, PNG or WebP up to 2 MB.', 'பதிவேற்றுவதற்கு முன் 1–2 இலக்க Order ID ஐ உள்ளிடவும். PDF அல்லது படம் (2 MB).') }}
          </p>
        }
      }

      <!-- SCHEDULED DIALYSIS (MOBILE CARDS) -->
      @if (state.view() === 'Scheduled Dialysis') {
        <div class="flex items-center justify-between px-0.5">
          <h2 class="text-xs font-bold uppercase tracking-wider text-slate-500">
            {{ state.pt('Upcoming sessions', 'திட்டமிடப்பட்ட அமர்வுகள்') }}
          </h2>
          <span class="rounded-full bg-[#f6e8ed] px-2.5 py-0.5 text-[11px] font-bold text-[#6B1D2F]">
            {{ upcomingSessions().length }}
          </span>
        </div>

        @if (!upcomingSessions().length) {
          <div class="rounded-3xl border border-dashed border-slate-300 bg-white px-5 py-10 text-center">
            <span class="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-[#faf0f3] text-[#6B1D2F]">
              <app-icon name="calendar" className="h-6 w-6" />
            </span>
            <p class="mt-3 text-sm font-semibold text-slate-800">
              {{ state.pt('No upcoming sessions', 'வரவிருக்கும் அமர்வுகள் இல்லை') }}
            </p>
          </div>
        } @else {
          <div class="space-y-3">
            @for (b of upcomingSessions(); track b.id) {
              <article class="rounded-2xl border border-[#ece1e6] bg-white p-4 shadow-[0_2px_10px_-6px_rgba(70,20,36,0.12)]">
                <div class="flex items-start justify-between gap-2">
                  <div class="flex items-center gap-3">
                    <span class="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-[#f8eef1] text-[#6B1D2F]">
                      <app-icon name="calendar" className="h-5 w-5" />
                    </span>
                    <div>
                      <p class="text-sm font-bold text-slate-900">{{ formatSessionDate(b.date) }}</p>
                      <p class="mt-0.5 text-xs font-medium text-slate-600">{{ shiftRange(b.shift) }}</p>
                    </div>
                  </div>
                  <span class="shrink-0 rounded-full bg-emerald-50 px-2.5 py-1 text-[11px] font-semibold text-emerald-700">
                    {{ b.status || state.pt('Scheduled', 'திட்டமிடப்பட்டது') }}
                  </span>
                </div>

                <div class="mt-3.5 grid grid-cols-2 gap-2 rounded-xl bg-slate-50 p-2.5 text-xs">
                  <div>
                    <p class="text-[10px] font-medium uppercase tracking-wide text-slate-500">
                      {{ state.pt('Machine', 'இயந்திரம்') }}
                    </p>
                    <p class="mt-0.5 font-bold text-slate-900">HD-{{ pad(b.machine) }}</p>
                  </div>
                  <div>
                    <p class="text-[10px] font-medium uppercase tracking-wide text-slate-500">
                      {{ state.pt('Technician', 'தொழில்நுட்பாளர்') }}
                    </p>
                    <p class="mt-0.5 truncate font-semibold text-slate-900">{{ machineTechnician(b.machine) }}</p>
                  </div>
                </div>

                <p class="mt-2.5 truncate rounded-lg bg-[#faf6f8] px-2.5 py-1.5 font-mono text-[11px] text-slate-600">
                  {{ b.id }}
                </p>
              </article>
            }
          </div>
        }
      }

      <!-- HISTORY (MOBILE FEED + DETAIL VIEW) -->
      @if (state.view() === 'History') {
        @if (selectedHistory(); as sel) {
          <button
            type="button"
            (click)="historyId.set('')"
            class="inline-flex h-10 items-center gap-1.5 rounded-full border border-[#e6d8de] bg-white px-4 text-xs font-semibold text-[#6B1D2F] shadow-sm transition active:scale-95 cursor-pointer"
          >
            <app-icon name="chevron" className="h-4 w-4" />
            {{ state.pt('Back', 'திரும்பு') }}
          </button>

          <section class="overflow-hidden rounded-3xl border border-[#ece1e6] bg-white shadow-[0_6px_20px_-10px_rgba(70,20,36,0.18)]">
            <header class="bg-linear-to-br from-[#7b233a] to-[#4b1424] p-5 text-white">
              <p class="text-[10px] font-bold tracking-[0.16em] text-rose-100">
                {{ state.pt('SESSION DETAILS', 'அமர்வு விவரங்கள்') }}
              </p>
              <div class="mt-2.5 flex items-end justify-between gap-3">
                <div>
                  <h2 class="text-xl font-bold">{{ formatSessionDate(sel.date) }}</h2>
                  <p class="mt-1 text-xs text-rose-100">{{ shiftRange(sel.shift) }}</p>
                </div>
                <span class="shrink-0 rounded-full bg-white px-2.5 py-1 text-[11px] font-bold text-[#6B1D2F]">
                  {{ state.pt('Completed', 'முடிந்தது') }}
                </span>
              </div>
            </header>

            <div class="space-y-5 p-4">
              <section>
                <h3 class="mb-2.5 text-xs font-bold uppercase tracking-wider text-slate-500">
                  {{ state.pt('Session & Care Team', 'அமர்வு & பராமரிப்புக் குழு') }}
                </h3>
                <dl class="grid grid-cols-2 gap-2.5">
                  @for (entry of sessionDetails(sel); track entry[0]) {
                    <div class="min-w-0 rounded-xl bg-slate-50 p-3">
                      <dt class="text-[10px] font-medium uppercase tracking-wide text-slate-500">{{ entry[0] }}</dt>
                      <dd class="mt-1 break-words text-xs font-bold text-slate-900">{{ entry[1] }}</dd>
                    </div>
                  }
                </dl>
              </section>

              <section>
                <h3 class="mb-2.5 text-xs font-bold uppercase tracking-wider text-slate-500">
                  {{ state.pt('Uploaded Reports', 'பதிவேற்றிய அறிக்கைகள்') }}
                </h3>
                @if (reportsForSession(sel.id).length) {
                  <div class="space-y-2">
                    @for (rep of reportsForSession(sel.id); track rep.id) {
                      <button
                        type="button"
                        (click)="failed.set(false); preview.set(rep)"
                        class="flex w-full items-center gap-3 rounded-xl border border-slate-200 bg-white p-3 text-left transition active:scale-[0.99] cursor-pointer"
                      >
                        <span class="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-[#faf0f3] text-[#6B1D2F]">
                          <app-icon name="log" className="h-4 w-4" />
                        </span>
                        <span class="min-w-0 flex-1">
                          <strong class="block truncate text-xs font-bold text-slate-900">{{ rep.test }}</strong>
                          <span class="mt-0.5 block text-[11px] text-slate-500">Order ID · {{ rep.orderId || '-' }}</span>
                        </span>
                        <app-icon name="eye" className="h-4 w-4 shrink-0 text-[#6B1D2F]" />
                      </button>
                    }
                  </div>
                } @else {
                  <p class="rounded-xl bg-slate-50 px-3 py-3 text-xs text-slate-500">
                    {{ state.pt('No reports for this session.', 'இந்த அமர்வுக்கு அறிக்கைகள் இல்லை.') }}
                  </p>
                }

                <h4 class="mb-2 mt-4 text-xs font-bold uppercase tracking-wider text-slate-500">
                  {{ state.pt('General reports', 'பொது அறிக்கைகள்') }}
                </h4>
                @if (generalReports().length) {
                  <div class="space-y-2">
                    @for (rep of generalReports(); track rep.id) {
                      <button
                        type="button"
                        (click)="failed.set(false); preview.set(rep)"
                        class="flex w-full items-center gap-3 rounded-xl border border-slate-200 bg-white p-3 text-left transition active:scale-[0.99] cursor-pointer"
                      >
                        <span class="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-[#faf0f3] text-[#6B1D2F]">
                          <app-icon name="log" className="h-4 w-4" />
                        </span>
                        <span class="min-w-0 flex-1">
                          <strong class="block truncate text-xs font-bold text-slate-900">{{ rep.test }}</strong>
                          <span class="mt-0.5 block text-[11px] text-slate-500">Order ID · {{ rep.orderId || '-' }}</span>
                        </span>
                        <app-icon name="eye" className="h-4 w-4 shrink-0 text-[#6B1D2F]" />
                      </button>
                    }
                  </div>
                } @else {
                  <p class="rounded-xl bg-slate-50 px-3 py-3 text-xs text-slate-500">
                    {{ state.pt('No general reports uploaded.', 'பொது அறிக்கைகள் இல்லை.') }}
                  </p>
                }
              </section>
            </div>
          </section>
        } @else {
          <div class="flex items-center justify-between px-0.5">
            <h2 class="text-xs font-bold uppercase tracking-wider text-slate-500">
              {{ state.pt('Previous sessions', 'முந்தைய அமர்வுகள்') }}
            </h2>
            <span class="rounded-full bg-[#f6e8ed] px-2.5 py-0.5 text-[11px] font-bold text-[#6B1D2F]">
              {{ completedSessions().length }}
            </span>
          </div>

          <div class="space-y-3">
            @for (b of completedSessions(); track b.id) {
              <button
                type="button"
                (click)="historyId.set(b.id)"
                class="flex w-full flex-col gap-2.5 rounded-2xl border border-[#ece1e6] bg-white p-4 text-left shadow-[0_2px_10px_-6px_rgba(70,20,36,0.12)] transition hover:border-[#d8bbc5] active:scale-[0.99] cursor-pointer"
              >
                <div class="flex items-start justify-between gap-2">
                  <div class="flex items-center gap-3">
                    <span class="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-[#f8eef1] text-[#6B1D2F]">
                      <app-icon name="calendar" className="h-5 w-5" />
                    </span>
                    <div>
                      <h3 class="text-sm font-bold text-slate-900">{{ formatSessionDate(b.date) }}</h3>
                      <p class="mt-0.5 text-xs text-slate-600">{{ shiftNameTime(b.shift) }}</p>
                    </div>
                  </div>
                  <app-icon name="arrow" className="mt-1 h-4 w-4 shrink-0 text-[#6B1D2F]" />
                </div>

                <div class="flex items-center justify-between gap-2 border-t border-slate-100 pt-2.5">
                  <span class="truncate font-mono text-[11px] text-slate-500">
                    HD-{{ pad(b.machine) }} · Bay {{ machineBay(b.machine) }}
                  </span>
                  <span class="shrink-0 rounded-full bg-emerald-50 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-700">
                    {{ state.pt('Completed', 'முடிந்தது') }}
                  </span>
                </div>
              </button>
            }
          </div>
        }
      }

      @if (preview(); as rep) {
        <app-dialog [title]="rep.test" [wide]="false" (close)="preview.set(null)">
          @if (rep.mime === 'application/pdf') {
            <object [attr.data]="rep.data | safeUrl" type="application/pdf" class="h-[60vh] w-full rounded-xl">
              <a [href]="rep.data" [download]="rep.filename">Download PDF</a>
            </object>
          } @else if (failed()) {
            <div class="p-8 text-center">
              <app-icon name="log" className="mx-auto h-10 w-10 text-slate-400" />
              <p class="mt-3 text-xs text-slate-600">Image unavailable. Download the original below.</p>
            </div>
          } @else {
            <img [src]="rep.data" [alt]="rep.test + ' report'" (error)="failed.set(true)" class="max-h-[60vh] w-full rounded-xl object-contain" />
          }
          <a
            [href]="rep.data"
            [download]="rep.filename"
            class="mt-4 flex h-11 w-full items-center justify-center gap-2 rounded-2xl bg-[#6B1D2F] text-xs font-semibold text-white"
          >
            <app-icon name="download" className="h-4 w-4" />
            Download
          </a>
        </app-dialog>
      }
    </div>
  `,
})
export class PatientPagesComponent {
  readonly state = inject(DialysisStateService);

  readonly orders = signal<Record<string, string>>({});
  readonly message = signal('');
  readonly preview = signal<PatientReport | null>(null);
  readonly failed = signal(false);
  readonly historyId = signal('');

  readonly today = localDateKey(new Date());

  readonly clinicalPatient = computed(() =>
    this.state.clinicalRecords().find(p => p.id === '2563-1024')
  );

  readonly sessionId = computed(() => this.clinicalPatient()?.sessionId || '');

  readonly tests = computed(() => this.clinicalPatient()?.prescribed || []);

  readonly patientReports = computed(() =>
    this.state.patientReports().filter(r => r.group === 'Doctor')
  );

  readonly sessions = computed<Booking[]>(() => [
    ...this.state.bookings().filter(b => b.patient === 'R. Krishnan'),
    ...['2025-11-25', '2025-11-22', '2025-11-19'].map((date, index) => ({
      id: `2563-6TRV-N-${date.replace(/-/g, '')}-MR-${index + 1}`,
      date,
      shift: 'MR',
      machine: 4,
      patient: 'R. Krishnan',
      status: 'Completed' as const,
    })),
  ]);

  readonly upcomingSessions = computed(() => this.sessions().filter(b => b.date >= this.today));
  readonly completedSessions = computed(() => this.sessions().filter(b => b.status === 'Completed'));
  readonly selectedHistory = computed(() => this.sessions().find(b => b.id === this.historyId()));

  uploadedReportFor(test: string): PatientReport | undefined {
    const sess = this.sessionId() || undefined;
    return this.patientReports().find(r => r.test === test && r.sessionId === sess);
  }

  orderValueFor(test: string, uploaded?: PatientReport): string {
    return this.orders()[test] ?? uploaded?.orderId ?? '';
  }

  onOrderInput(test: string, raw: string): void {
    const clean = String(raw || '').replace(/\D/g, '').slice(0, 2);
    this.orders.update(curr => ({ ...curr, [test]: clean }));
  }

  saveOrderId(test: string, report?: PatientReport): void {
    const orderId = this.orders()[test] || report?.orderId || '';
    if (!report || !validOrderId(orderId)) return;
    const next = this.state.patientReports().map(item => (item.id === report.id ? { ...item, orderId } : item));
    try {
      localStorage.setItem('tsr-patient-reports-1024', JSON.stringify(next));
      this.state.patientReports.set(next);
    } catch {
      this.message.set('Unable to save Order ID. Browser storage unavailable.');
      return;
    }
    const cp = this.clinicalPatient();
    if (cp?.uploads[test]) {
      this.state.updateClinical({ ...cp, uploads: { ...cp.uploads, [test]: { ...cp.uploads[test], orderId } } });
    }
  }

  onFileSelected(test: string, event: Event): void {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0];
    input.value = '';
    if (!file) return;
    const uploaded = this.uploadedReportFor(test);
    const orderId = this.orders()[test] || uploaded?.orderId || '';
    if (!validOrderId(orderId)) {
      this.message.set('Enter a 1–2 digit Order ID before uploading.');
      return;
    }
    if (!['application/pdf', 'image/jpeg', 'image/png', 'image/webp'].includes(file.type) || file.size > 2 * 1024 * 1024) {
      this.message.set('Choose a PDF, JPG, PNG or WebP up to 2 MB.');
      return;
    }
    const reader = new FileReader();
    reader.onerror = () => this.message.set('Unable to read this report.');
    reader.onload = () => {
      const cp = this.clinicalPatient();
      const sess = this.sessionId() || undefined;
      const report: PatientReport = {
        id: crypto.randomUUID(),
        group: 'Doctor',
        test,
        prescribedBy: cp?.doctor || 'Dr. Meera Raman',
        filename: file.name,
        mime: file.type,
        uploaded: new Date().toISOString(),
        data: String(reader.result),
        orderId,
        sessionId: sess,
      };
      const next = [
        report,
        ...this.state.patientReports().filter(item => !(item.test === test && item.sessionId === report.sessionId)),
      ];
      try {
        localStorage.setItem('tsr-patient-reports-1024', JSON.stringify(next));
        this.state.patientReports.set(next);
      } catch {
        this.message.set('Browser storage unavailable. Report was not saved.');
        return;
      }
      if (cp) {
        this.state.updateClinical({
          ...cp,
          uploads: { ...cp.uploads, [test]: { name: file.name, data: report.data, mime: file.type, orderId } },
        });
      }
      this.message.set('Report uploaded.');
    };
    reader.readAsDataURL(file);
  }

  reportsForSession(id: string): PatientReport[] {
    return this.patientReports().filter(r => r.sessionId === id);
  }

  generalReports(): PatientReport[] {
    return this.patientReports().filter(r => !r.sessionId);
  }

  pad(n: number): string {
    return String(n).padStart(2, '0');
  }

  shiftRange(code: string): string {
    return CLINICAL_SHIFTS.find(s => s.code === code)?.range || code;
  }

  shiftNameTime(code: string): string {
    const s = CLINICAL_SHIFTS.find(item => item.code === code);
    return s ? `${s.name} · ${s.time}` : code;
  }

  machineBay(id: number): string {
    return this.state.machines().find(m => m.id === id)?.bay || 'Not recorded';
  }

  machineTechnician(id: number): string {
    return this.state.machines().find(m => m.id === id)?.technician || 'Not assigned';
  }

  formatSessionDate(date: string): string {
    return formatDateDDMMYYYY(date);
  }

  sessionDetails(sel: Booking): [string, string][] {
    const cp = this.clinicalPatient();
    return [
      ['Session ID', sel.id],
      ['Machine / Bay', `HD-${this.pad(sel.machine)} · ${this.machineBay(sel.machine)}`],
      ['Technician', this.machineTechnician(sel.machine)],
      ['Nephrologist', cp?.doctor || 'Not recorded'],
      ['Duration', sel.duration ? `${sel.duration} hrs` : 'Not recorded'],
      ['Dialyzer', sel.dialyzer || 'Not recorded'],
    ];
  }
}
