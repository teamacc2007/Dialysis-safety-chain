import { Component, computed, inject, input, signal } from '@angular/core';
import { BTN_CLS, PRIMARY_CLS, ROLE_NOTICES, roleLabel } from '../../models/dialysis.models';
import { DialysisStateService } from '../../services/dialysis-state.service';
import { DialogComponent } from './dialog.component';
import { IconComponent } from './icon.component';

@Component({
  selector: 'app-notification-bell',
  standalone: true,
  imports: [IconComponent, DialogComponent],
  template: `
    <button
      type="button"
      [attr.aria-label]="state.tamil() ? 'அறிவிப்புகள்' : 'Notifications, ' + unreadCount() + ' unread'"
      [attr.aria-expanded]="open()"
      (click)="open.set(true)"
      [class]="btnCls + ' relative px-3'"
    >
      <app-icon name="bell" />
      @if (unreadCount() > 0) {
        <span class="absolute -right-1 -top-1 flex h-5 min-w-5 items-center justify-center rounded-full border-2 border-white bg-red-700 px-1 text-xs font-semibold text-white">
          {{ unreadCount() }}
        </span>
      }
    </button>

    @if (open()) {
      <app-dialog
        [title]="state.tamil() ? 'அறிவிப்புகள்' : roleLabelFn(state.role()) + ' notifications'"
        [slideOver]="true"
        (close)="open.set(false)"
      >
        <div class="mb-4 flex flex-wrap items-center justify-between gap-2">
          <span class="text-sm text-slate-600">
            {{ unreadCount() ? unreadCount() + ' unread updates' : 'You’re all caught up' }}
          </span>
          <button type="button" [class]="btnCls" [disabled]="!unreadCount()" (click)="markAllRead()">
            Mark all as read
          </button>
        </div>
        <button type="button" [class]="primaryCls + ' mb-4 w-full'" (click)="openAllQueries()">
          <app-icon name="log" />Open Queries
        </button>
        <div class="space-y-3">
          @for (notice of state.queryNotices(); track notice.id) {
            <button
              type="button"
              (click)="openQuery(notice.id)"
              [class]="
                'w-full rounded-xl border p-4 text-left focus-visible:ring-2 focus-visible:ring-[#6B1D2F] ' +
                (notice.unread ? 'border-[#e6cdd5] bg-[#fbf5f7]' : 'border-slate-200 bg-white')
              "
            >
              <span class="flex items-center gap-2 text-sm font-semibold text-[#6B1D2F]">
                <app-icon name="log" className="h-4 w-4" />
                {{ notice.unread ? 'New query update' : 'Query update' }}
              </span>
              <span class="mt-2 block text-sm font-medium">{{ notice.text }}</span>
              <time class="mt-2 block text-xs text-slate-600">{{ formatTime(notice.time) }}</time>
            </button>
          }
          @for (notice of notices(); track $index) {
            <article
              [class]="
                'flex gap-3 rounded-xl border p-4 ' +
                (read() ? 'border-slate-200 bg-white' : 'border-rose-100 bg-[#fbf5f7]')
              "
            >
              <span class="h-fit rounded-lg bg-white p-2 text-[#6B1D2F]">
                <app-icon [name]="$index ? 'calendar' : 'bell'" />
              </span>
              <div>
                <p class="text-sm font-medium leading-6">{{ notice }}</p>
                <p class="mt-1 text-xs text-slate-600">
                  {{ state.tamil() ? 'இன்று' : 'Today' }} · {{ $index ? '09:30 AM' : 'Just now' }}
                </p>
              </div>
            </article>
          }
        </div>
      </app-dialog>
    }
  `,
})
export class NotificationBellComponent {
  readonly extra = input<string[]>([]);
  readonly state = inject(DialysisStateService);
  readonly open = signal(false);
  readonly read = signal(false);

  readonly btnCls = BTN_CLS;
  readonly primaryCls = PRIMARY_CLS;
  readonly roleLabelFn = roleLabel;

  readonly notices = computed(() => {
    const r = this.state.role();
    if (!r) return [];
    if (this.state.tamil() && r === 'Patient') {
      return [
        'நினைவூட்டல்: நிலுவையில் உள்ள ஹெபடைடிஸ் C RNA அறிக்கையைப் பதிவேற்றவும்',
        'நாளை காலை 07:00 மணிக்கு டயாலிசிஸ் அமர்வு உறுதிசெய்யப்பட்டது',
      ];
    }
    return [...this.extra(), ...ROLE_NOTICES[r]];
  });

  readonly unreadCount = computed(() => {
    const noticeUnread = this.read() ? 0 : this.notices().length;
    const queryUnread = this.state.queryNotices().filter(q => q.unread).length;
    return noticeUnread + queryUnread;
  });

  markAllRead(): void {
    this.read.set(true);
    this.state.markRoleQueriesRead();
  }

  openAllQueries(): void {
    this.open.set(false);
    this.state.openQueries();
  }

  openQuery(id: string): void {
    this.open.set(false);
    this.state.openQueries(id);
  }

  formatTime(iso: string): string {
    return new Date(iso).toLocaleString();
  }
}
