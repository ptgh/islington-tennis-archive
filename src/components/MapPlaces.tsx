import {useRef, useState} from 'react';
import {borough} from '../data/borough';
import {BoroughDiscovery, type LocatedPlace} from './BoroughDiscovery';
import {Icon} from './Icon';

type Life = 'cycle' | 'fox' | 'emergency' | 'train';
type Props = {
  selected: LocatedPlace | null;
  onLocate: (lat:number, lng:number, zoom?:number, name?:string) => void;
  onFindLife: (kind:Life) => boolean;
  open: boolean;
  onOpenChange: (open:boolean) => void;
};

export function MapPlaces({selected, onLocate, onFindLife, open, onOpenChange}: Props) {
  const trigger = useRef<HTMLButtonElement>(null);
  const [lifeStatus, setLifeStatus] = useState('');
  // Phones dismiss Places after a flight. Keep tour progress across those visits.
  const [stop, setStop] = useState<number | null>(null);
  const {tour} = borough;

  function findLife(kind:Life) {
    const found = onFindLife(kind);
    if (found && kind === 'train') trigger.current?.focus({preventScroll:true});
    setLifeStatus(found ? '' : {
      train:'The train view needs the 3D map. It’s unavailable right now.',
      cycle:'No cyclist is loaded nearby yet. Zoom into the streets and try again.',
      fox:'No fox habitat is loaded nearby. Explore closer to a park and try again.',
      emergency:'No emergency miniature is loaded nearby. Explore another neighbourhood and try again.',
    }[kind]);
  }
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
    {open && <BoroughDiscovery selected={selected} onLocate={onLocate} onClose={close}>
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
      <details className="places-note">
        <summary>Street life <Icon name="plus" size={16}/></summary>
        <p>Look for walkers and birds by day, foxes after dark and trains on the surface tracks.</p>
        <button onClick={() => findLife('train')}>See a train near Canonbury <Icon name="arrow" size={16}/></button>
        <button onClick={() => findLife('cycle')}>Find cyclists by day <Icon name="arrow" size={16}/></button>
        <button onClick={() => findLife('fox')}>Find a fox after dark <Icon name="arrow" size={16}/></button>
        <button onClick={() => findLife('emergency')}>Find an emergency miniature <Icon name="arrow" size={16}/></button>
        {lifeStatus && <p role="status">{lifeStatus}</p>}
      </details>
    </BoroughDiscovery>}
  </div>;
}
