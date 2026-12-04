const shapes = {
  logo: '<path d="M4 8h16v12H4zM4 8l-1-3 16-3 1 3L4 8Z"/><path d="m7 4 3 3m3-4 3 3m-6 6 5 2.5-5 2.5Z"/>',
  upload: '<path d="M12 16V3m-5 5 5-5 5 5M4 16v4h16v-4"/>',
  download: '<path d="M12 3v13m-5-5 5 5 5-5M4 16v4h16v-4"/>',
  screen: '<rect x="3" y="4" width="18" height="13" rx="2"/><path d="M8 21h8m-4-4v4"/>',
  diagonal: '<path d="M7 17 17 7M7 7h10v10"/>',
  up: '<path d="m6 14 6-6 6 6"/>',
  down: '<path d="m6 10 6 6 6-6"/>',
  right: '<path d="m9 6 6 6-6 6"/>',
  film: '<rect x="3" y="4" width="18" height="16" rx="2"/><path d="M7 4v16M17 4v16M3 9h4m10 0h4M3 15h4m10 0h4"/>',
  folder: '<path d="M3 17V6a2 2 0 0 1 2-2h4l2 3h8a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2Z"/>',
  list: '<path d="M8 6h12M8 12h12M8 18h12M4 6h.01M4 12h.01M4 18h.01"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  flag: '<path d="M5 21V4c4-3 8 3 14 0v11c-6 3-10-3-14 0"/>',
  play: '<path d="m9 5 11 7-11 7z" fill="currentColor"/>',
  pause: '<path d="M9 5v14m6-14v14" stroke-width="3"/>',
  previous: '<path d="M5 5v14M18 6 8 12l10 6Z"/>',
  next: '<path d="M19 5v14M6 6l10 6-10 6Z"/>',
  'previous-part': '<path d="M3 6v12m8-12-6 6 6 6zm8 0-6 6 6 6z"/>',
  'next-part': '<path d="M21 6v12M5 6l6 6-6 6zm8 0 6 6-6 6z"/>',
  volume: '<path d="M10 5 5 9H2v6h3l5 4zM14 9a4 4 0 0 1 0 6m3-9a8 8 0 0 1 0 12"/>',
  mute: '<path d="M10 5 5 9H2v6h3l5 4zm5 4 6 6m0-6-6 6"/>',
  save: '<path d="M4 4h16v16H4zM8 4v5h8V4M8 20v-7h8v7"/>',
  keyboard: '<rect x="2" y="6" width="20" height="12" rx="2"/><path d="M6 10h.01M10 10h.01M14 10h.01M18 10h.01M7 14h10"/>',
  lock: '<rect x="5" y="10" width="14" height="11" rx="2"/><path d="M8 10V7a4 4 0 0 1 8 0v3m-4 4v3"/>',
  edit: '<path d="m14 5 5 5M4 20l1-5L16 4a2 2 0 0 1 4 4L9 19z"/>',
  trash: '<path d="M3 6h18M9 6V3h6v3m4 0-1 15H6L5 6m5 4v7m4-7v7"/>',
  x: '<path d="m6 6 12 12M18 6 6 18"/>',
  clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l4 2"/>',
  speed: '<path d="m3 5 9 7-9 7zm9 0 9 7-9 7"/>',
  skip: '<path d="m3 5 12 7-12 7zm16 0v14"/>',
  replace: '<path d="M3 7h17m-4-4 4 4-4 4M21 17H4m4-4-4 4 4 4"/>',
  include: '<path d="M4 5h16v14H4zM8 12l3 3 5-6"/>',
  exclude: '<path d="M4 5h16v14H4zM8 12h8"/>',
  fullscreen: '<path d="M8 3H3v5m13-5h5v5M3 16v5h5m13-5v5h-5"/>'
};

export function icon(name) {
  return '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.65" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + shapes[name] + '</svg>';
}

export function mountIcons() {
  document.querySelectorAll('[data-icon]').forEach(el => { el.innerHTML = icon(el.dataset.icon); });
}
