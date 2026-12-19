import { useEffect, useId, useRef, useState } from 'react';
import { DirectorySearch, mapResultKeys } from './DirectorySearch';
import { normalisePlace } from './placeSearch';
import { bookableVenues } from '../data/venues';
import { parkGuide } from '../data/parkGuides';
import { Icon } from './Icon';
import { CloseButton } from './CloseButton';
import './MapLayers.css';
import type { WatchableCourt } from '../scene/boroughGeometry';

/** Every court on the map in one list. Choosing one goes straight to its rally. */
export function MapCourts({ open, onOpenChange, groups, onWatch, onPlan }: { open: boolean; onOpenChange: (open: boolean) => void; groups: { islington: WatchableCourt[]; nearby: WatchableCourt[] }; onWatch: (id: string) => void; onPlan: (id: string) => void }) {
  const id = useId(), root = useRef<HTMLDivElement>(null), trigger = useRef<HTMLButtonElement>(null);
  const listRef = useRef<HTMLDivElement>(null);
  const [query, setQuery] = useState('');
  const terms = normalisePlace(query).split(/\s+/);
  const matches = (courts: WatchableCourt[]) => courts.filter(court => {
    const park = parkGuide(court.id);
    const text = normalisePlace(park
      ? [court.name, park.borough, park.operator, park.players.label, park.lessons.label, park.shopTitle].join(' ')
      : court.name);
    return terms.every(term => text.includes(term));
  });
  const local = matches(groups.islington), nearby = matches(groups.nearby);
  const close = () => { onOpenChange(false); trigger.current?.focus({ preventScroll: true }); };
  useEffect(() => {
    if (!open) return;
    const outside = (event: PointerEvent) => { if (!root.current?.contains(event.target as Node)) onOpenChange(false); };
    document.addEventListener('pointerdown', outside);
    return () => document.removeEventListener('pointerdown', outside);
  }, [open, onOpenChange]);
  const list = (label: string, courts: WatchableCourt[]) => courts.length > 0 && <section aria-label={label}>
    <h3>{label} <span>{courts.length}</span></h3>
    <ul>{courts.map(court => {
      const planning = parkGuide(court.id) || bookableVenues.some(v => v.id === court.id);
      return <li key={court.id}>
        <button onClick={() => onWatch(court.id)}>
          <Icon name="play" size={15}/>
          <span>{court.name}<small>{court.courts === null ? 'Shared court' : `${court.courts} ${court.courts === 1 ? 'court' : 'courts'}`}</small></span>
        </button>
        {planning && <button className="map-courts__plan" aria-label={`Booking options at ${court.name}`} aria-haspopup="dialog"
          onClick={() => { trigger.current?.focus({preventScroll:true}); onPlan(court.id); }}>
          <Icon name="calendar" size={15}/> Booking
        </button>}
      </li>;
    })}</ul>
  </section>;
  return <div ref={root} className="map-courts" onKeyDown={event => { if (event.key === 'Escape' && open) { event.preventDefault(); event.stopPropagation(); close(); } }}>
    <button ref={trigger} className="pill map-courts__trigger" aria-expanded={open} aria-controls={open ? id : undefined} onClick={() => { if (!open) setQuery(''); onOpenChange(!open); }}><Icon name="play" size={14}/> Rallies</button>
    {open && <section id={id} className="map-courts__panel" aria-labelledby={`${id}-title`} onKeyDown={mapResultKeys}>
      <div className="map-courts__header">
        <div className="map-courts__heading"><h2 id={`${id}-title`}>Watch a rally</h2><CloseButton label="Close rallies" onClick={close}/></div>
        <DirectorySearch id={`${id}-search`} className="map-courts__search" label="Search rally venues" placeholder="Venue, park or operator"
          value={query} onChange={value => { setQuery(value); listRef.current?.scrollTo(0,0); }}/>
      </div>
      <div ref={listRef} className="map-courts__results">
        {list('In Islington', local)}
        {list('Beyond Islington', nearby)}
        {!local.length && !nearby.length && <p role="status">No venues match your search.</p>}
      </div>
    </section>}
  </div>;
}
