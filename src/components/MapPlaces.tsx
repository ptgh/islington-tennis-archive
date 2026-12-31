import {useRef, useState} from 'react';
import {borough} from '../data/borough';
import {BoroughDiscovery, type LocatedPlace} from './BoroughDiscovery';
import {Icon} from './Icon';
import type {SceneKind} from './placeSearch';

type Props = {
  selected: LocatedPlace | null;
  onLocate: (lat:number, lng:number, zoom?:number, name?:string) => void;
  onFindLife: (kind:SceneKind, label:string) => boolean;
  open: boolean;
  onOpenChange: (open:boolean) => void;
};

export function MapPlaces({selected, onLocate, onFindLife, open, onOpenChange}: Props) {
  const trigger = useRef<HTMLButtonElement>(null);
  // Phones dismiss Places after a flight. Keep tour progress across those visits.
  const [stop, setStop] = useState<number | null>(null);
  const {tour} = borough;

  function visit(index:number) {
    setStop(index);
    const point = tour[index];
    onLocate(point.lat, point.lng, 14, point.name);
  }
  function close() {
    onOpenChange(false);
    trigger.current?.focus({preventScroll:true});
  }

  return <div className="places-widget">
    <button className="pill" ref={trigger} aria-expanded={open} aria-controls={open ? 'places-panel' : undefined}
      onClick={event => {
        onOpenChange(!open);
        if (!open && event.detail === 0) requestAnimationFrame(() =>
          document.querySelector<HTMLInputElement>('#places-panel input')?.focus({preventScroll:true}));
      }}><Icon name="pin" size={16}/>Places</button>
    {open && <BoroughDiscovery selected={selected} onLocate={onLocate} onClose={close}
      onFindLife={(kind,label)=>{
        if (!onFindLife(kind,label)) return false;
        trigger.current?.focus({preventScroll:true});
        return true;
      }}>
      <div className="places-tour">
        {stop === null ? <button onClick={() => visit(0)}>
          <span><strong>Tennis tour</strong><small>Start the {tour.length}-stop tour <Icon name="arrow" size={16}/></small></span>
          <svg viewBox="0 0 98 80" aria-hidden="true">
            <g fill="none" stroke="currentColor" strokeWidth="1.2" transform="rotate(24 50 40)">
              <path d="M24 -5h52v90H24zM31 -5v90M69 -5v90M24 40h52M31 16h38v48H31zM50 16v48"/>
              <circle cx="63" cy="27" r="4" fill="#e8ec90" stroke="none"/>
            </g>
          </svg>
        </button> : <>
          <div role="status">
            <small>Stop {stop + 1} of {tour.length}</small>
            <strong>{tour[stop].name}</strong>
            <p>{tour[stop].description}</p>
          </div>
          <button onClick={() => visit((stop+1) % tour.length)}>{stop === tour.length-1 ? 'Start again' : 'Next stop'} <Icon name="arrow" size={16}/></button>
          <button onClick={() => setStop(null)}>End tour</button>
        </>}
      </div>
    </BoroughDiscovery>}
  </div>;
}
