// Small, local SVGs: no icon font, remote assets, or motion dependency.
const paths = {
  shield: 'M12 3 20 6v5c0 5-4 8.5-8 10-4-1.5-8-5-8-10V6z M8.7 11.9l2.2 2.2 4.7-5',
  phone: 'M7 3H4.8A1.8 1.8 0 0 0 3 5.1C4.1 14 10 20 18.9 21a1.8 1.8 0 0 0 2.1-1.8V17l-4.9-2-1.9 2c-2.8-1.3-5.8-4.3-7.1-7.1l2-1.9z',
  box: 'm3 7 9-5 9 5v10l-9 5-9-5z M3 7l9 5 9-5 M12 12v10 M7.5 4.5l9 5',
  bank: 'm2 9 10-6 10 6z M4 20h16 M6 11v6 M12 11v6 M18 11v6',
  mic: 'M9 6a3 3 0 0 1 6 0v6a3 3 0 0 1-6 0z M5 11v1a7 7 0 0 0 14 0v-1 M12 19v3 M9 22h6',
  arrow: 'M4 12h15m-6-6 6 6-6 6',
  external: 'M6 18 18 6 M7 6h11v11',
  check: 'm4 12 5 5L20 6',
  flag: 'M5 21V4m0 1c5-5 9 4 15 0v10c-6 4-10-5-15 0',
  volume: 'M3 9h4l5-4v14l-5-4H3z M16 8a6 6 0 0 1 0 8 M19 5a10 10 0 0 1 0 14',
  repeat: 'M4 11a8 8 0 1 1 2 7 M4 4v7h7',
  stop: 'M6 6h12v12H6z',
  activity: 'M2 12h5l3-7 4 14 3-7h5',
  target: 'M21 12a9 9 0 1 1-9-9 M16 12a4 4 0 1 1-4-4 M12 12l8-8 M16 4h4v4',
  alert: 'M12 3 2 21h20z M12 9v5 M12 17v.2',
  chevron: 'm9 5 7 7-7 7',
  file: 'M5 3h9l5 5v13H5z M14 3v6h5 M8 13h8 M8 17h6',
  lock: 'M5 10h14v11H5z M8 10V7a4 4 0 0 1 8 0v3 M12 14v3',
  headset: 'M4 13v-2a8 8 0 1 1 16 0v5a4 4 0 0 1-4 4h-3 M4 12h4v6H4z M16 12h4v5h-4z',
  upload: 'M12 16V3m-5 5 5-5 5 5 M4 16v5h16v-5',
  copy: 'M8 8h12v13H8z M5 17H3V3h13v2',
  share: 'M4 12v8h16v-8 M12 15V3m-5 5 5-5 5 5',
  search: 'M17 10a7 7 0 1 1-14 0 7 7 0 0 1 14 0 M15 15l6 6',
  speed: 'M3 18a10 10 0 0 1 18 0 M12 16l5-6 M5 18h14',
  back: 'M20 12H5m6-6-6 6 6 6',
  language: 'M2 5h12 M8 2v3 M5 8c1 4 4 7 8 9 M12 6c-1 5-4 8-9 11 M14 21l4-11 4 11 M15.5 17h5',
}
export function Icon({ name, size = 22, className = '' }) {
  return <svg className={`icon ${className}`} width={size} height={size} viewBox="0 0 24 24" fill="none"
    stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d={paths[name]} />
  </svg>
}

export function BrandMark() {
  return <svg className="brand-mark" viewBox="0 0 40 44" width="36" height="40" aria-hidden="true">
    <path fill="#285ed2" d="M20 1 37 7v13c0 10-8.5 17-17 22C11.5 37 3 30 3 20V7z" />
    <path fill="none" stroke="#fff" strokeWidth="3" d="m28 12-9-3-8 3v7l16 5v3l-7 6-7-5" />
  </svg>
}

export function Signal({ active = false }) {
  return <span className={`signal${active ? ' signal-live' : ''}`} aria-hidden="true">
    {[5, 10, 17, 8, 23, 14, 7, 18, 12, 6, 11, 5].map((h, i) =>
      <i key={i} style={{ height: h, animationDelay: `${i * -0.13}s` }} />)}
  </span>
}
