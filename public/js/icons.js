const icons = {
  book: '<path d="M12 6Q6 3 2 5v14q4-2 10 1 6-3 10-1V5q-4-2-10 1v14"/>',
  down: '<path d="m6 9 6 6 6-6"/>',
  sun: '<circle cx="12" cy="12" r="4"/><path d="M12 2v2m0 16v2M2 12h2m16 0h2M5 5l1.4 1.4m11.2 11.2L19 19M5 19l1.4-1.4M17.6 6.4 19 5"/>',
  moon: '<path d="M20.8 14A9 9 0 0 1 10 3.2 9 9 0 1 0 20.8 14Z"/>',
  share: '<circle cx="6" cy="12" r="3"/><circle cx="18" cy="5" r="3"/><circle cx="18" cy="19" r="3"/><path d="m8.6 10.5 6.8-4m-6.8 7 6.8 4"/>',
  download: '<path d="M12 3v12m-5-5 5 5 5-5M4 15v4q0 2 2 2h12q2 0 2-2v-4"/>',
  image: '<rect x="3" y="3" width="18" height="18" rx="3"/><circle cx="9" cy="9" r="2"/><path d="m21 14-4-3L7 21"/>',
  file: '<path d="M5 2h9l5 5v15H5z M14 2v6h5M8 12h8m-8 4h8"/>',
  sliders: '<path d="M3 6h4m5 0h9M3 12h10m5 0h3M3 18h4m5 0h9"/><circle cx="9.5" cy="6" r="2.4"/><circle cx="15.5" cy="12" r="2.4"/><circle cx="9.5" cy="18" r="2.4"/>',
  reset: '<path d="M3 4v6h6M3 10a9 9 0 1 1 .5 6"/>',
  minus: '<path d="M5 12h14"/>',
  plus: '<path d="M5 12h14m-7-7v14"/>',
  play: '<path d="M6 4a1 1 0 0 1 1.5-.8l13 8a1 1 0 0 1 0 1.6l-13 8A1 1 0 0 1 6 20Z" stroke="none" fill="currentColor"/>',
  stop: '<rect x="5" y="5" width="14" height="14" rx="2" fill="currentColor" stroke="none"/>',
  eye: '<path d="M2 12s3-7 10-7 10 7 10 7-3 7-10 7S2 12 2 12Z"/><circle cx="12" cy="12" r="3"/>',
  fit: '<path d="M3 8V4h4m10 0h4v4M3 16v4h4m10 0h4v-4M8 9h8v6H8z"/>',
  expand: '<path d="M4 9V4h5m6 0h5v5m0 6v5h-5m-6 0H4v-5"/>',
  contract: '<path d="M9 4v5H4m16 0h-5V4M4 15h5v5m6 0v-5h5"/>',
  close: '<path d="m6 6 12 12M6 18 18 6"/>',
  pointer: '<path d="m4 3 16 8-7 2-2 7zM13 13l7 7"/>',
  mouse: '<rect x="5" y="2" width="14" height="20" rx="7"/><path d="M12 6v4"/>',
  move: '<path d="M2 12h20m-3-3 3 3-3 3M5 9l-3 3 3 3M12 2v20m-3-3 3 3 3-3M9 5l3-3 3 3"/>',
  bars: '<path d="M4 20h16M6 16V9m6 7V4m6 12v-5" stroke-width="2"/>',
  check: '<circle cx="12" cy="12" r="9"/><path d="m8 12 3 3 5-6"/>',
  cycle: '<path d="M3 11Q3 5 9 5h11m-4-4 4 4-4 4m5 4q0 6-6 6H4m4 4-4-4 4-4"/>',
  info: '<circle cx="12" cy="12" r="9"/><path d="M12 11v5m0-9v.4"/>'
}

export function icon(name) {
  return '<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">' + icons[name] + '</svg>'
}

for (const el of document.querySelectorAll('[data-icon]')) el.outerHTML = icon(el.dataset.icon)
