import { Injectable, computed, effect, signal } from '@angular/core';
import {
  AttentionRow,
  Booking,
  CLINICAL_POOLS,
  CLINICAL_SEEDS,
  CleaningQueryAction,
  CleaningQueryPhoto,
  ClinicalRecord,
  Evidence,
  FLEET,
  INITIAL_LOGS,
  INITIAL_USERS,
  IntakeSubmission,
  Log,
  Machine,
  MachineAccessRequest,
  PATIENT_PROFILES,
  PatientReport,
  PatientTimelineSelection,
  PortalUser,
  QUERY_DIRECTORY,
  QueryMessage,
  QueryNotice,
  QueryPerson,
  Role,
  StaffQuery,
  Status,
  TECHNICIAN_CLINICAL_SEEDS,
  TECHNICIAN_SLOTS,
  VERIFICATION_SEEDS,
  categoryForMachine,
  categoryForPool,
  createSessionId,
  defaultMachineStaff,
  machineCleaner,
  machinePoolName,
  machineStatusLabel,
  machineStatusText,
  NAVIGATION,
  nextSessionSequence,
  normalizeClinicalRecords,
  releaseAdminMachineLock,
  roleLabel,
  saveFile,
  validOrderId,
} from '../models/dialysis.models';

function loadLocal<T>(key: string, initial: T, normalize?: (val: T) => T): T {
  try {
    const saved = localStorage.getItem(key);
    const parsed = saved ? (JSON.parse(saved) as T) : initial;
    return normalize ? normalize(parsed) : parsed;
  } catch {
    return initial;
  }
}

function saveLocal(key: string, val: unknown): boolean {
  try {
    localStorage.setItem(key, JSON.stringify(val));
    return true;
  } catch {
    return false;
  }
}

@Injectable({ providedIn: 'root' })
export class DialysisStateService {
  readonly role = signal<Role | null>(null);
  readonly view = signal<string>('Dashboard');
  readonly collapsed = signal(false);
  readonly drawer = signal(false);
  readonly modal = signal('');
  readonly selectedMachineId = signal(3);
  readonly toast = signal('');
  readonly search = signal('');
  readonly pool = signal('All');
  readonly statusFilter = signal('All');
  readonly inspections = signal<string[]>([]);
  readonly patientCalled = signal(false);
  readonly remaining = signal(14280);
  readonly cleaningComplaintOpen = signal(false);
  readonly profileRecord = signal<ClinicalRecord | null>(null);
  readonly timelinePatient = signal<PatientTimelineSelection | null>(null);

  readonly clinicalRecords = signal<ClinicalRecord[]>(
    loadLocal('tsr-clinical-chain-v2', CLINICAL_SEEDS, normalizeClinicalRecords)
  );
  readonly storedMachines = signal<Machine[]>(
    loadLocal('tsr-fleet-v3', FLEET, saved =>
      saved.map(m => {
        const defaults = defaultMachineStaff(m.id);
        return {
          ...m,
          pool: m.id > 27 ? m.pool : categoryForMachine(m.id).key,
          technician: m.technician || defaults.technician,
          nurse: m.nurse || defaults.nurse,
          pgDoctor: m.pgDoctor || defaults.pgDoctor,
          jrDoctor: m.jrDoctor || defaults.jrDoctor,
        };
      })
    )
  );
  readonly logs = signal<Log[]>(loadLocal('tsr-audit-v3', INITIAL_LOGS));
  readonly bookings = signal<Booking[]>(loadLocal('tsr-bookings-v3', []));
  readonly evidence = signal<Record<number, Evidence>>(loadLocal('tsr-evidence-v3', {}));
  readonly cleared = signal<string[]>(loadLocal('tsr-cleared-v3', []));
  readonly intakes = signal<string[]>(loadLocal('tsr-intakes-v3', []));
  readonly patientLanguage = signal<'en' | 'ta'>(loadLocal('tsr-patient-language-v1', 'en'));
  readonly patientReports = signal<PatientReport[]>(
    loadLocal<PatientReport[]>('tsr-patient-reports-1024', []).map(r =>
      validOrderId(r.orderId) ? r : { ...r, previousOrderId: r.previousOrderId || r.orderId, orderId: '' }
    )
  );
  readonly attention = signal<AttentionRow[]>(loadLocal('tsr-nurse-attention-v1', []));
  readonly queries = signal<StaffQuery[]>(loadLocal('tsr-staff-queries-v1', []));
  readonly queryIdentity = signal<Partial<Record<Role, string>>>(loadLocal('tsr-query-identity-v1', {}));
  readonly queryFocus = signal('');
  readonly users = signal<PortalUser[]>(loadLocal('tsr-users-v1', INITIAL_USERS));
  readonly accessRequests = signal<MachineAccessRequest[]>(loadLocal('tsr-machine-access-requests-v1', []));

  readonly queryPeople = computed<QueryPerson[]>(() => {
    const active = this.users().filter(u => u.status === 'Active');
    return [
      ...active,
      ...QUERY_DIRECTORY.filter(
        person => !active.some(user => user.id === person.id) && !this.users().some(user => user.id === person.id)
      ),
    ];
  });

  readonly machines = computed<Machine[]>(() => {
    const qs = this.queries();
    return this.storedMachines().map(machine => {
      const linked = qs.filter(q => q.cleaning?.machineId === machine.id);
      const status: Status =
        machine.adminLocked || linked.some(q => q.cleaning?.status === 'Awaiting correction')
          ? 'HOLD'
          : linked.some(q => q.cleaning?.status === 'Resubmitted')
            ? 'PENDING VERIFICATION'
            : machine.status;
      return status === machine.status ? machine : { ...machine, status };
    });
  });

  readonly holds = computed(() => this.machines().filter(m => m.status === 'HOLD' || m.status === 'PENDING VERIFICATION'));
  readonly verificationQueue = this.holds;
  readonly selectedMachine = computed(
    () => this.machines().find(m => m.id === this.selectedMachineId()) || this.machines()[0]
  );

  readonly generatedUnlockSession = computed(() => {
    const sel = this.selectedMachineId();
    const ev = this.evidence()[sel];
    if (ev?.sessionId) return ev.sessionId;
    const latestBooking = this.bookings()
      .filter(b => b.machine === sel)
      .sort((a, b) => b.date.localeCompare(a.date))[0];
    return latestBooking?.id || VERIFICATION_SEEDS[sel]?.session || '';
  });

  readonly selectedCleaner = computed(() =>
    machineCleaner(this.selectedMachine(), this.evidence()[this.selectedMachineId()], this.queryPeople())
  );

  readonly linkedCleaningQueries = computed(() =>
    this.queries().filter(q => q.cleaning?.machineId === this.selectedMachineId())
  );

  readonly cleaningUnlockBlocked = computed(() =>
    this.linkedCleaningQueries().some(q => q.cleaning?.status === 'Awaiting correction')
  );

  readonly selectedLockReason = computed(() => {
    const m = this.selectedMachine();
    return (
      m.lockReason ||
      this.linkedCleaningQueries()
        .find(q => q.cleaning?.status === 'Awaiting correction')
        ?.messages.slice(-1)[0]?.body ||
      (m.cleaningRequired
        ? 'Dialysis completed. Cleaning evidence must be submitted and approved by the Doctor.'
        : 'Lock reason was not recorded.')
    );
  });

  readonly tamil = computed(() => this.role() === 'Patient' && this.patientLanguage() === 'ta');

  readonly pendingTestCount = computed(() => {
    const krishnan = this.clinicalRecords().find(p => p.id === '2563-1024');
    const prescribed = krishnan?.prescribed || [];
    const reports = this.patientReports();
    return prescribed.filter(
      test => !krishnan?.uploads[test]?.data && !reports.some(r => r.group === 'Doctor' && r.test === test)
    ).length;
  });

  readonly countdown = computed(() => {
    const rem = this.remaining();
    return `${String(Math.floor(rem / 3600)).padStart(2, '0')}h ${String(Math.floor(rem / 60) % 60).padStart(2, '0')}m`;
  });

  readonly activeSlot = computed(() =>
    TECHNICIAN_SLOTS.findIndex(slot => this.clinicalRecords().find(p => p.id === slot.uhid)?.status !== 'Completed')
  );

  readonly activeTechnicianPatient = computed(
    () => TECHNICIAN_SLOTS[this.activeSlot()] || TECHNICIAN_SLOTS[TECHNICIAN_SLOTS.length - 1]
  );

  readonly queryNotices = computed<QueryNotice[]>(() => {
    const r = this.role();
    if (!r) return [];
    return this.queries()
      .filter(q => q.senderRole === r || q.recipientRole === r)
      .map(query => {
        const person = query.recipientRole === r ? query.recipientId : query.senderId;
        const incoming = query.messages.filter((msg, idx) => msg.authorId !== person && idx >= (query.readBy[person] || 0));
        const last = query.messages[query.messages.length - 1];
        return {
          id: query.id,
          text: `${query.recipientRole === r ? 'Query' : 'Query reply'}: ${query.subject}`,
          time: last.createdAt,
          unread: incoming.length > 0,
        };
      })
      .sort((a, b) => b.time.localeCompare(a.time));
  });

  private toastTimer?: ReturnType<typeof setTimeout>;
  private countdownTimer?: ReturnType<typeof setInterval>;

  constructor() {
    this.seedInitialState();

    effect(() => saveLocal('tsr-clinical-chain-v2', this.clinicalRecords()));
    effect(() => saveLocal('tsr-fleet-v3', this.storedMachines()));
    effect(() => saveLocal('tsr-audit-v3', this.logs()));
    effect(() => saveLocal('tsr-bookings-v3', this.bookings()));
    effect(() => saveLocal('tsr-evidence-v3', this.evidence()));
    effect(() => saveLocal('tsr-cleared-v3', this.cleared()));
    effect(() => saveLocal('tsr-intakes-v3', this.intakes()));
    effect(() => saveLocal('tsr-patient-language-v1', this.patientLanguage()));
    effect(() => saveLocal('tsr-nurse-attention-v1', this.attention()));
    effect(() => saveLocal('tsr-query-identity-v1', this.queryIdentity()));
    effect(() => saveLocal('tsr-users-v1', this.users()));
    effect(() => saveLocal('tsr-machine-access-requests-v1', this.accessRequests()));

    effect(() => {
      const m4Status = this.machines()[3]?.status;
      if (this.countdownTimer) {
        clearInterval(this.countdownTimer);
        this.countdownTimer = undefined;
      }
      if (m4Status === 'IN-SESSION') {
        this.countdownTimer = setInterval(() => {
          this.remaining.update(s => Math.max(0, s - 1));
        }, 1000);
      }
    });
  }

  private seedInitialState(): void {
    const techInit = loadLocal('tsr-technician-call-first-v1', false);
    if (!techInit) {
      this.storedMachines.update(curr => curr.map(m => (m.id === 4 ? { ...m, status: 'READY' } : m)));
      this.evidence.update(curr => {
        const next = { ...curr };
        delete next[4];
        return next;
      });
      this.patientCalled.set(false);
      this.remaining.set(14280);
      saveLocal('tsr-technician-call-first-v1', true);
    }

    const verSeeded = loadLocal('tsr-verification-seed-v1', false);
    if (!verSeeded) {
      this.storedMachines.update(curr =>
        curr.map(m => ([2, 8].includes(m.id) ? { ...m, status: 'PENDING VERIFICATION' } : m))
      );
      saveLocal('tsr-verification-seed-v1', true);
    }
  }

  pt(english: string, tamilText: string): string {
    return this.tamil() ? tamilText : english;
  }

  patientNavLabel(label: string): string {
    const map: Record<string, string> = {
      'My Passport': this.pt('My Passport', 'என் பாஸ்போர்ட்'),
      'Scheduled Dialysis': this.pt('Scheduled Dialysis', 'திட்டமிட்ட டயாலிசிஸ்'),
      'Pending Test': this.pt('Pending Test', 'நிலுவை பரிசோதனைகள்'),
      History: this.pt('History', 'சிகிச்சை வரலாறு'),
    };
    return map[label] || label;
  }

  showToast(msg: string): void {
    this.toast.set(msg);
    if (this.toastTimer) clearTimeout(this.toastTimer);
    if (msg) {
      this.toastTimer = setTimeout(() => this.toast.set(''), 4500);
    }
  }

  login(r: Role): void {
    this.role.set(r);
    this.view.set(NAVIGATION[r][0][0]);
    this.pool.set('All');
    this.search.set('');
    this.modal.set('');
    this.drawer.set(false);
  }

  logout(): void {
    this.role.set(null);
    this.modal.set('');
    this.drawer.set(false);
    this.showToast('');
    this.cleaningComplaintOpen.set(false);
    this.profileRecord.set(null);
  }

  go(v: string): void {
    this.view.set(v);
    this.search.set('');
    this.drawer.set(false);
  }

  addLog(action: string, detail: string): void {
    const r = this.role();
    const userCode = r ? `${r.slice(0, 3).toUpperCase()}-001` : 'SYS-001';
    this.logs.update(a => [{ time: new Date().toLocaleTimeString('en-GB'), user: userCode, action, detail }, ...a]);
  }

  updateMachineStatus(id: number, next: Status): boolean {
    if (['READY', 'IN-SESSION'].includes(next) && this.machines().find(m => m.id === id)?.adminLocked) {
      this.showToast('Admin lock must be released first.');
      return false;
    }
    if (
      ['READY', 'IN-SESSION'].includes(next) &&
      this.queries().some(q => q.cleaning?.machineId === id && ['Awaiting correction', 'Resubmitted'].includes(q.cleaning.status))
    ) {
      this.showToast('Cleaning complaint unresolved. Doctor verification is required.');
      return false;
    }
    this.storedMachines.update(a =>
      a.map(m =>
        m.id === id
          ? {
              ...m,
              status: next,
              cleaningRequired: next === 'HOLD' || next === 'PENDING VERIFICATION',
              lockReason: next === 'HOLD' ? 'Dialysis completed. Awaiting cleaning submission and Doctor approval.' : undefined,
            }
          : m
      )
    );
    this.addLog('Machine status updated', `HD-${String(id).padStart(2, '0')} → ${machineStatusLabel(next)}`);
    return true;
  }

  updateClinical(record: ClinicalRecord): void {
    this.clinicalRecords.update(curr =>
      curr.some(p => p.id === record.id) ? curr.map(p => (p.id === record.id ? record : p)) : [...curr, record]
    );
    if (record.status === 'Pending Schedule') {
      this.cleared.update(curr => [...new Set([...curr, record.name])]);
    }
  }

  reserveSlot(record: ClinicalRecord, booking: Booking): void {
    this.updateClinical(record);
    this.bookings.update(curr => [...curr, booking]);
    this.addLog('Dialysis slot reserved', booking.id);
    this.showToast(`Dialysis slot successfully confirmed for ${record.name}.`);
  }

  reviewMachine(id: number): void {
    this.selectedMachineId.set(id);
    this.inspections.set([]);
    const m = this.machines().find(item => item.id === id);
    const r = this.role();
    if (m?.status === 'HOLD' || m?.adminLocked) {
      this.modal.set('Machine lock reason');
    } else if (r === 'Doctor') {
      this.modal.set('Cleaning verification');
    } else {
      this.modal.set('Machine history');
    }
  }

  openClinicalPatientByKey(key: string): void {
    const rec = this.clinicalRecords().find(p => p.id === key || p.name === key);
    if (rec) {
      this.profileRecord.set(rec);
      return;
    }
    const slot = TECHNICIAN_SLOTS.find(s => s.uhid === key || s.patient === key);
    if (slot) {
      const known = TECHNICIAN_CLINICAL_SEEDS.find(p => p.id === slot.uhid);
      if (known) this.profileRecord.set(known);
      return;
    }
    const sample = PATIENT_PROFILES.find(p => p.uhid === key || p.name === key);
    if (sample) {
      this.profileRecord.set({
        ...CLINICAL_SEEDS[0],
        id: sample.uhid,
        name: sample.name,
        age: sample.age || 0,
        sex: sample.sex || 'Not recorded',
        blood: sample.blood || 'Not recorded',
        phone: sample.phone || 'Not recorded',
        diagnosis: sample.diagnosis || '',
        doctor: '',
        prescribed: [],
        uploads: {},
        screening: {},
        pool: '',
        vitals: null,
        schedule: '',
        note: '',
        access: sample.access || 'Not recorded',
        status: 'New Consultation',
        criticalAlert: '',
        criticalAlertApplicable: false,
        complication: '',
      });
    }
  }

  openQueries(id = ''): void {
    const thread = this.queries().find(q => q.id === id);
    const r = this.role();
    if (thread && r) {
      const person = thread.recipientRole === r ? thread.recipientId : thread.senderId;
      this.queryIdentity.update(curr => ({ ...curr, [r]: person }));
    }
    this.queryFocus.set(id);
    if (thread?.cleaning && r === 'Doctor') {
      this.selectedMachineId.set(thread.cleaning.machineId);
      this.inspections.set([]);
      this.view.set('Cleaning Verification');
      this.modal.set('Cleaning verification');
    } else {
      this.view.set('Queries');
    }
    this.drawer.set(false);
  }

  markQueryRead(id: string, person: string): void {
    this.queries.update(curr =>
      curr.map(q => (q.id === id ? { ...q, readBy: { ...q.readBy, [person]: q.messages.length } } : q))
    );
  }

  markRoleQueriesRead(): void {
    const r = this.role();
    if (!r) return;
    this.queries.update(curr =>
      curr.map(q => {
        const person = q.recipientRole === r ? q.recipientId : q.senderRole === r ? q.senderId : '';
        return person ? { ...q, readBy: { ...q.readBy, [person]: q.messages.length } } : q;
      })
    );
  }

  private persistCleaningQueries(next: StaffQuery[]): boolean {
    if (!saveLocal('tsr-staff-queries-v1', next)) {
      this.showToast('Browser storage is full or unavailable. Nothing was submitted; please free storage and retry.');
      return false;
    }
    this.queries.set(next);
    return true;
  }

  raiseCleaningQuery(comment: string): boolean {
    const cleaner = this.selectedCleaner();
    const sel = this.selectedMachineId();
    const selMachine = this.selectedMachine();
    if (this.role() !== 'Doctor' || !cleaner || !comment.trim()) return false;
    if (
      this.linkedCleaningQueries().some(
        q => q.cleaning && ['Awaiting correction', 'Resubmitted'].includes(q.cleaning.status)
      )
    ) {
      this.showToast('Reply in the existing cleaning complaint below.');
      return false;
    }
    const doctor =
      this.queryPeople().find(p => p.id === (this.queryIdentity().Doctor || 'DOC-003')) ||
      this.queryPeople().find(p => p.role === 'Doctor');
    if (!doctor) return false;
    const now = new Date().toISOString();
    const message: QueryMessage = {
      id: crypto.randomUUID(),
      authorId: doctor.id,
      authorName: doctor.name,
      authorRole: 'Doctor',
      body: comment.trim(),
      createdAt: now,
      cleaningAction: 'Complaint raised',
    };
    const query: StaffQuery = {
      id: crypto.randomUUID(),
      subject: `Cleaning complaint · HD-${String(sel).padStart(2, '0')}`,
      senderId: doctor.id,
      senderName: doctor.name,
      senderRole: 'Doctor',
      recipientId: cleaner.id,
      recipientName: cleaner.name,
      recipientRole: 'Technician',
      messages: [message],
      readBy: { [doctor.id]: 1, [cleaner.id]: 0 },
      cleaning: { machineId: sel, bay: selMachine.bay, status: 'Awaiting correction' },
    };
    if (!this.persistCleaningQueries([query, ...this.queries()])) return false;
    this.storedMachines.update(curr => curr.map(m => (m.id === sel ? { ...m, status: 'HOLD' } : m)));
    this.inspections.set([]);
    this.cleaningComplaintOpen.set(false);
    this.addLog('Cleaning complaint sent to cleaner', `HD-${sel} · ${cleaner.name}`);
    this.showToast(`Complaint sent to ${cleaner.name}. Machine remains locked.`);
    return true;
  }

  cleaningQueryAction(
    id: string,
    actorId: string,
    action: CleaningQueryAction,
    comment: string,
    photos: CleaningQueryPhoto[]
  ): boolean {
    const q = this.queries().find(query => query.id === id);
    if (!q?.cleaning || !comment.trim()) return false;
    const r = this.role();
    const technician = r === 'Technician' && actorId === q.recipientId;
    const doctor = r === 'Doctor' && actorId === q.senderId;
    let status = q.cleaning.status;

    if (action === 'Resubmitted' && technician && status === 'Awaiting correction' && photos.length > 0) status = 'Resubmitted';
    else if (action === 'Resubmission revoked' && technician && status === 'Resubmitted') status = 'Awaiting correction';
    else if (action === 'Revoked by technician' && technician && status === 'Awaiting correction') status = 'Awaiting correction';
    else if (action === 'Returned for correction' && doctor && status === 'Resubmitted') status = 'Awaiting correction';
    else if (action === 'Complaint revoked' && doctor && ['Awaiting correction', 'Resubmitted'].includes(status)) status = 'Revoked';
    else if (!(action === 'Comment' && doctor && ['Awaiting correction', 'Resubmitted'].includes(status))) {
      this.showToast('This action is unavailable. A new resubmission requires clear photographs and a comment.');
      return false;
    }

    const message: QueryMessage = {
      id: crypto.randomUUID(),
      authorId: actorId,
      authorName: technician ? q.recipientName : q.senderName,
      authorRole: technician ? 'Technician' : 'Doctor',
      body: comment.trim(),
      createdAt: new Date().toISOString(),
      photos,
      cleaningAction: action,
    };
    const next = this.queries().map(query =>
      query.id === id
        ? {
            ...query,
            cleaning: { ...query.cleaning!, status },
            messages: [...query.messages, message],
            readBy: { ...query.readBy, [actorId]: query.messages.length + 1 },
          }
        : query
    );
    if (!this.persistCleaningQueries(next)) return false;

    const otherBlocked = next.some(
      query => query.cleaning?.machineId === q.cleaning!.machineId && query.cleaning.status === 'Awaiting correction'
    );
    this.storedMachines.update(curr =>
      curr.map(m => (m.id === q.cleaning!.machineId ? { ...m, status: otherBlocked ? 'HOLD' : 'PENDING VERIFICATION' } : m))
    );
    this.inspections.set([]);
    this.addLog(`Cleaning query: ${action}`, `HD-${q.cleaning.machineId} · ${comment.trim()}`);
    this.showToast(
      action === 'Resubmitted'
        ? 'Photos and comment resubmitted. Doctor notified; machine remains locked.'
        : action === 'Resubmission revoked' || action === 'Revoked by technician'
          ? 'Revoked with your comment. Doctor notified; machine remains LOCKED.'
          : 'Comment sent and cleaning review updated.'
    );
    return true;
  }

  verifyCleaningMachine(): void {
    const sel = this.selectedMachineId();
    const selMachine = this.selectedMachine();
    if (
      this.role() !== 'Doctor' ||
      selMachine.adminLocked ||
      this.cleaningUnlockBlocked() ||
      selMachine.status !== 'PENDING VERIFICATION' ||
      this.inspections().length !== 2 ||
      !this.generatedUnlockSession()
    ) {
      return;
    }
    const next = this.queries().map(q => {
      if (
        q.cleaning?.machineId !== sel ||
        !['Resubmitted', 'Revoked'].includes(q.cleaning.status) ||
        q.messages[q.messages.length - 1].cleaningAction === 'Verified & unlocked'
      ) {
        return q;
      }
      const message: QueryMessage = {
        id: crypto.randomUUID(),
        authorId: q.senderId,
        authorName: q.senderName,
        authorRole: 'Doctor',
        body: 'Cleaning evidence reviewed, physical checks completed, and machine unlock authorized.',
        createdAt: new Date().toISOString(),
        cleaningAction: 'Verified & unlocked',
      };
      return {
        ...q,
        cleaning: { ...q.cleaning, status: q.cleaning.status === 'Revoked' ? ('Revoked' as const) : ('Verified' as const) },
        messages: [...q.messages, message],
        readBy: { ...q.readBy, [q.senderId]: q.messages.length + 1 },
      };
    });
    if (!this.persistCleaningQueries(next)) return;
    this.storedMachines.update(curr =>
      curr.map(m => (m.id === sel ? { ...m, status: 'READY', cleaningRequired: false, lockReason: undefined } : m))
    );
    this.addLog('Cleaning verified and machine unlocked', `HD-${sel}`);
    this.modal.set('');
    this.showToast('Cleaning verified. Machine unlocked and READY.');
  }

  releaseSelectedLock(): void {
    const sel = this.selectedMachineId();
    const selMachine = this.selectedMachine();
    if (this.role() !== 'Admin' || selMachine.status !== 'HOLD' || this.cleaningUnlockBlocked()) return;
    this.storedMachines.update(curr => curr.map(m => (m.id === sel ? releaseAdminMachineLock(m) : m)));
    this.addLog('Admin machine lock released', `HD-${sel} · ${this.selectedLockReason()}`);
    this.modal.set('');
    this.showToast(
      selMachine.cleaningRequired
        ? 'Admin lock released. Machine remains locked until cleaning is submitted and approved.'
        : 'Machine unlocked by Admin.'
    );
  }

  exportLogs(): void {
    const csv =
      'Timestamp,User,Action,Details\n' +
      this.logs()
        .map(l =>
          [l.time, l.user, machineStatusText(l.action), machineStatusText(l.detail)]
            .map(s => `"${s.replace(/"/g, '""')}"`)
            .join(',')
        )
        .join('\n');
    saveFile(csv, 'dialysis-audit.csv', 'text/csv');
  }

  addPatientReport(report: PatientReport): boolean {
    const next = [report, ...this.patientReports().filter(item => !(item.test === report.test && item.sessionId === report.sessionId))];
    if (!saveLocal('tsr-patient-reports-1024', next)) return false;
    this.patientReports.set(next);
    return true;
  }

  updatePatientReportOrderId(reportId: string, orderId: string): boolean {
    const next = this.patientReports().map(item => (item.id === reportId ? { ...item, orderId } : item));
    if (!saveLocal('tsr-patient-reports-1024', next)) return false;
    this.patientReports.set(next);
    return true;
  }
}
