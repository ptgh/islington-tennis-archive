import type { stationNetwork } from '../data/transit';

export function StationSymbol({network}:{network:ReturnType<typeof stationNetwork>}) {
  return <span className="town-station__roundel" aria-hidden="true">{network==='rail'&&<svg width="23" height="18" viewBox="0 0 32 24" fill="none" stroke="currentColor" strokeWidth="2.8" strokeLinejoin="miter"><path d="M2 8h28M2 16h28M9 1l14 7-14 7m14-6L9 16l14 7"/></svg>}</span>;
}
