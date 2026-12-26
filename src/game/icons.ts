import { ArrowDown02Icon, ArrowLeft01Icon, ArrowRight01Icon, ArrowUp02Icon, HandIcon, PauseIcon, PlayIcon, RefreshIcon, VolumeHighIcon, VolumeMute02Icon } from '@hugeicons/core-free-icons'

type Icon = readonly (readonly [string, { readonly [key: string]: string | number }])[]
/** Hugeicons are `[tag, attributes][]` trees: render one to an inline SVG string that inherits `currentColor` and the font size. */
const svg = (icon: Icon) =>
  `<svg viewBox="0 0 24 24" width="1em" height="1em" fill="none" aria-hidden="true" focusable="false">${icon
    .map(([tag, attrs]) => `<${tag} ${Object.entries(attrs).filter(([k]) => k !== 'key').map(([k, v]) => `${k.replace(/[A-Z]/g, c => '-' + c.toLowerCase())}="${v}"`).join(' ')}/>`)
    .join('')}</svg>`

export const icons = {
  pause: svg(PauseIcon), play: svg(PlayIcon), sound: svg(VolumeHighIcon), muted: svg(VolumeMute02Icon), reset: svg(RefreshIcon),
  left: svg(ArrowLeft01Icon), right: svg(ArrowRight01Icon), up: svg(ArrowUp02Icon), down: svg(ArrowDown02Icon), handbrake: svg(HandIcon),
  star: '<svg viewBox="0 0 24 24" width="1em" height="1em" aria-hidden="true"><path fill="currentColor" stroke="currentColor" stroke-width="2" stroke-linejoin="round" d="m12 2.8 2.9 5.9 6.5.9-4.7 4.6 1.1 6.4L12 17.5l-5.8 3.1 1.1-6.4-4.7-4.6 6.5-.9z"/></svg>',
  lock: '<svg viewBox="0 0 24 24" width="1em" height="1em" aria-hidden="true"><path fill="none" stroke="currentColor" stroke-width="2.6" d="M7 11V8a5 5 0 0 1 10 0v3"/><rect x="4" y="10.5" width="16" height="11" rx="2" fill="currentColor"/></svg>',
  // A crate of fish coloured by --c, and a boat on a trailer.
  crate: '<svg viewBox="0 0 24 24" width="1em" height="1em" aria-hidden="true"><path class="fish" fill="#fff6e4" d="M3.4 8.6c2-4.4 8.3-5.6 12.2-2l3.6-2.8-.8 5.4z"/><path fill="#26272d" d="M6.6 5.9h1.7v1.7H6.6z"/><path fill="var(--c)" d="M1.5 9.5h21l-1.4 12H2.9z"/><path fill="#26272d" opacity=".4" d="M2 13h20l-.2 1.8H2.2zM2.5 17h19l-.2 1.8H2.7z"/></svg>',
  boat: '<svg viewBox="0 0 24 24" width="1em" height="1em" aria-hidden="true"><path fill="currentColor" d="M1 11h22l-3.4 6.2H4.2zM7.2 5.2h6.4l3 4.4H7.2z"/><circle cx="10" cy="19.6" r="2.4" fill="currentColor"/><path stroke="currentColor" stroke-width="1.8" d="M12 19.6h11"/></svg>',
}
