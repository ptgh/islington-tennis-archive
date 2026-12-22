import type { CSSProperties } from 'react';

export type IconName = 'tree' | 'landmark' | 'ball' | 'court' | 'search' | 'arrow' | 'external' | 'back' | 'close' | 'sun' | 'moon' | 'plus' | 'minus' | 'reset' | 'rotate' | 'train' | 'pin' | 'layers' | 'pause' | 'play' | 'check' | 'info' | 'bus' | 'van' | 'move' | 'bag' | 'people' | 'person' | 'camera' | 'atlas' | 'chat' | 'clock' | 'calendar' | 'cloud' | 'bookmark' | 'phone';
const paths: Record<IconName, React.ReactNode> = {
  van: <><path d="M4 17H2V6a1 1 0 0 1 1-1h11v12H8m6-9h4l4 5v4h-2m-6 0h2m-2-4h8"/><circle cx="6" cy="17" r="2"/><circle cx="18" cy="17" r="2"/></>,
  move: <path d="M12 3v18M3 12h18M9 6l3-3 3 3m-6 12 3 3 3-3M6 9l-3 3 3 3m12-6 3 3-3 3"/>,
  phone: <path d="M6 3H4a2 2 0 0 0-2 2c1 9 8 16 17 17a2 2 0 0 0 2-2v-3l-5-2-2 2a16 16 0 0 1-7-7l2-2-2-5Z"/>,
  bookmark: <path d="M5 4q0-2 2-2h10q2 0 2 2v18l-7-5-7 5Z"/>,
  tree: <path d="M12 21v-8m-3-2 3 3 3-3M9 17a5 5 0 0 1-3-9 6 6 0 0 1 12 0 5 5 0 0 1-3 9Z"/>,
  landmark: <path d="M3 9h18L12 3 3 9Zm3 3v6m6-6v6m6-6v6M3 21h18"/>,
  atlas: <path d="M3 5l6-2 6 2 6-2v16l-6 2-6-2-6 2ZM9 3v16m6-14v16"/>,
  chat: <path d="M5 17a8 8 0 0 1-2-5.5C3 7 7 3.5 12 3.5s9 3.5 9 8-4 8-9 8c-1.3 0-2.6-.3-3.7-.7L4 21Zm3-5.5h.01m4 0h.01m4 0h.01"/>,
  calendar: <><rect x="3" y="5" width="18" height="16" rx="2"/><path d="M7 3v4m10-4v4M3 10h18M9 15l2 2 4-4"/></>,
  clock: <><circle cx="12" cy="12" r="9"/><path d="M12 6v6l4 2"/></>,
  cloud: <path d="M7 18h10a4.5 4.5 0 1 0-.6-9A6 6 0 0 0 5 10a4.1 4.1 0 0 0 2 8Z"/>,
  camera: <><path d="M8 6l2-3h4l2 3h4v14H4V6h4Z"/><circle cx="12" cy="12" r="4"/></>,
  person: <><circle cx="12" cy="7" r="4"/><path d="M4 21v-2a8 8 0 0 1 16 0v2"/></>,
  bus: <><rect x="4" y="3" width="16" height="16" rx="3"/><path d="M4 9h16M4 14h16M9 3v11M15 3v11M7 19v2m10-2v2M7 16h1m8 0h1"/></>,
  bag: <><path d="M5 7h14l1 14H4L5 7Z"/><path d="M8 9V6a4 4 0 0 1 8 0v3"/></>,
  people: <><circle cx="9" cy="7" r="3"/><path d="M3 21v-3a6 6 0 0 1 12 0v3M16 4a3 3 0 0 1 0 6m2 3a5 5 0 0 1 3 5v3"/></>,
  ball: <><circle cx="12" cy="12" r="9"/><path d="M5 6c7 0 11 6 10 14M10 3c-2 7 2 13 10 14"/></>,
  court: <><rect x="4" y="2.5" width="16" height="19" rx="1"/><path d="M7 3v18M17 3v18M4 12h16M7 7h10M7 17h10M12 7v10"/></>,
  search: <><circle cx="10.5" cy="10.5" r="6.5"/><path d="m16 16 5 5"/></>,
  arrow: <path d="M4 12h15m-5-5 5 5-5 5"/>,
  external: <><path d="M14 4h6v6m0-6L10 14M10 4H5a1 1 0 0 0-1 1v14a1 1 0 0 0 1 1h14a1 1 0 0 0 1-1v-5"/></>,
  back: <path d="M20 12H5m5-5-5 5 5 5"/>,
  close: <path d="m6 6 12 12M6 18 18 6"/>,
  sun: <><circle cx="12" cy="12" r="4"/><path d="M12 2v2m0 16v2M2 12h2m16 0h2M5 5l1.5 1.5m11 11L19 19M5 19l1.5-1.5m11-11L19 5"/></>,
  moon: <path d="M20 15a9 9 0 0 1-11-11 9 9 0 1 0 11 11Z"/>,
  plus: <path d="M12 5v14M5 12h14"/>,
  minus: <path d="M5 12h14"/>,
  reset: <><circle cx="12" cy="12" r="7"/><circle cx="12" cy="12" r="2"/><path d="M12 2v3m0 14v3M2 12h3m14 0h3"/></>,
  rotate: <><path d="M4 10a8 8 0 1 1 2 8M4 4v6h6"/></>,
  train: <><rect x="6" y="3" width="12" height="15" rx="3"/><path d="M6 10h12M9 18l-3 4m9-4 3 4M9 20h6M12 3v7"/><path d="M9 14h.01M15 14h.01"/></>,
  pin: <><path d="M19 10c0 5-7 11-7 11S5 15 5 10a7 7 0 1 1 14 0Z"/><circle cx="12" cy="10" r="2.5"/></>,
  layers: <><path d="m3 8 9-5 9 5-9 5-9-5Zm0 5 9 5 9-5M3 18l9 5 9-5"/></>,
  pause: <><path d="M9 5v14M15 5v14"/></>,
  play: <path d="m8 4 12 8-12 8Z"/>,
  check: <path d="m5 12 4 4L19 6"/>,
  info: <><circle cx="12" cy="12" r="9"/><path d="M12 11v6M12 7v.01"/></>,
};
export function Icon({name, size=20, style}: {name:IconName;size?:number;style?:CSSProperties}) {
  return <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.55" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" style={style}>{paths[name]}</svg>;
}
