import { Component, input } from '@angular/core';

@Component({
  selector: 'app-brand-logo',
  standalone: true,
  template: `
    <svg
      viewBox="0 0 64 64"
      preserveAspectRatio="xMidYMid meet"
      fill="none"
      aria-hidden="true"
      focusable="false"
      [class]="'shrink-0 ' + className()"
    >
      <path
        d="M32 5C26 15 13 28 13 40a19 19 0 0 0 38 0C51 28 38 15 32 5Z"
        fill="currentColor"
        fill-opacity=".12"
        stroke="currentColor"
        stroke-width="2.3"
        stroke-linejoin="round"
      />
      <path
        d="M5 38h16l5-9 8 20 6-11h19"
        stroke="currentColor"
        stroke-width="2.8"
        stroke-linecap="round"
        stroke-linejoin="round"
      />
    </svg>
  `,
})
export class BrandLogoComponent {
  readonly className = input<string>('');
}
