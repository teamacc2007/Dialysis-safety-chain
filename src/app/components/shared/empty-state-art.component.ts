import { Component, input } from '@angular/core';
import { IconComponent } from './icon.component';

@Component({
  selector: 'app-empty-state-art',
  standalone: true,
  imports: [IconComponent],
  template: `
    <div aria-hidden="true" class="relative mx-auto flex h-28 w-36 items-center justify-center">
      <span class="absolute inset-x-2 inset-y-0 rounded-full bg-linear-to-br from-[#f7eaf0] to-[#fcf9fa]"></span>
      <span class="absolute left-5 top-6 h-16 w-20 -rotate-12 rounded-xl border border-[#e7d4dc] bg-white shadow-sm"></span>
      <span class="relative flex h-16 w-20 items-center justify-center rounded-xl border border-[#dcc0cb] bg-white shadow-[0_6px_16px_-6px_rgba(107,29,47,0.22)]">
        <app-icon [name]="conversation() ? 'messages' : 'inbox'" className="h-8 w-8 text-[#8a4257]" />
      </span>
      <span class="absolute bottom-3 right-3 flex h-8 w-8 items-center justify-center rounded-full border-4 border-white bg-[#f0dce4]">
        <app-icon [name]="conversation() ? 'heart' : 'check'" className="h-3.5 w-3.5 text-[#6b1d2f]" />
      </span>
    </div>
  `,
})
export class EmptyStateArtComponent {
  readonly conversation = input<boolean>(false);
}
