import { Component, input } from '@angular/core';

let nextWaveId = 1;

@Component({
  selector: 'app-decorative-waves',
  standalone: true,
  template: `
    <svg
      aria-hidden="true"
      focusable="false"
      viewBox="0 0 900 600"
      fill="none"
      [class]="
        sidebar()
          ? 'pointer-events-none absolute -bottom-12 -left-44 -z-10 h-[420px] w-[640px] max-w-none'
          : 'pointer-events-none fixed -right-52 top-24 -z-10 h-[640px] w-[1050px] max-w-none'
      "
    >
      <defs>
        <linearGradient [attr.id]="gradId" x1="80" y1="100" x2="850" y2="540" gradientUnits="userSpaceOnUse">
          <stop [attr.stop-color]="sidebar() ? '#f2c2d3' : '#6b1d2f'" [attr.stop-opacity]="sidebar() ? '.04' : '.025'" />
          <stop offset=".55" stop-color="#cb8098" [attr.stop-opacity]="sidebar() ? '.16' : '.065'" />
          <stop offset="1" stop-color="#eac4d1" stop-opacity=".015" />
        </linearGradient>
      </defs>
      <path
        d="M-60 510C110 580 150 235 365 310S660 455 965 115"
        [attr.stroke]="'url(#' + gradId + ')'"
        stroke-width="32"
        stroke-linecap="round"
      />
      <path
        d="M-85 555C135 605 160 295 370 365S690 470 970 190"
        [attr.stroke]="'url(#' + gradId + ')'"
        stroke-width="12"
        stroke-linecap="round"
      />
    </svg>
  `,
})
export class DecorativeWavesComponent {
  readonly sidebar = input<boolean>(false);
  readonly gradId = `wave-grad-${nextWaveId++}`;
}
