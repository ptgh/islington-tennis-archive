import { useState } from 'react';
import { DEFAULT_PLANNER, playWindow, type PlayPeriod } from '../data/courtPlanner';
import { venues } from '../data/venues';
import { Icon } from './Icon';
import { listedTimeLabel } from './CourtPlanner';
import { LIVE_TIME_VENUES, useCourtAvailability } from './useCourtAvailability';

const destinations = [
  ['partners','people','Find a hitting partner','Meet players through the player directory'],
  ['play','ball','Social tennis','Browse sessions, leagues and meet-ups'],
  ['coaching','person','Find a coach','Lessons and programmes by venue'],
  ['gear','bag','Gear & stringing','Shops, stringers and your racquet collection'],
] as const;
export type LocalDestination = typeof destinations[number][0] | 'courts';
export type LocalActions = {
  onHub: (destination: LocalDestination) => void;
  onBooking: (id: string) => void;
};

// The map suspends its read while the atlas is open. Reuse the planner's
// snapshot and freshness checks here, keeping these choices temporary.
export function AtlasLocal({ now, onHub, onBooking }: LocalActions & { now: number }) {
  const [period,setPeriod] = useState<PlayPeriod>('next24');
  const range = playWindow({...DEFAULT_PLANNER,period},now);
  const times = useCourtAvailability(true,range.start,range.end,now);
  return <div className="atlas-local">
    <section aria-labelledby="local-book">
      <span className="atlas-eyebrow">ISLINGTON · LONDON TIME</span>
      <h3 id="local-book">Court times</h3>
      <div className="atlas-filters" role="group" aria-label="When to play">
        {([['next24','Next 24 hours'],['tonight','This evening'],['tomorrow','Tomorrow']] as const).map(([id,name])=>
          <button key={id} aria-pressed={period===id} onClick={()=>setPeriod(id)}>{name}</button>)}
      </div>
      <div aria-live="polite">
        {venues.filter(v=>v.access==='public' && v.action==='book').map(venue=>
          <button key={venue.id} className="atlas-local-row" onClick={()=>onBooking(venue.id)}>
            <Icon name="court" size={20}/>
            <span><strong>{venue.name}</strong><small>{LIVE_TIME_VENUES.includes(venue.id)?listedTimeLabel(venue,times):'Check times with Better'}</small></span>
            <Icon name="arrow" size={17}/>
          </button>)}
      </div>
      <p>Times from Better’s open data (CC BY 4.0). Choose a venue for prices and booking. Confirm availability with Better.</p>
      <button className="primary-button" onClick={()=>onHub('courts')}>Browse the court directory <Icon name="arrow" size={17}/></button>
    </section>
    <section aria-labelledby="local-people">
      <span className="atlas-eyebrow">TENNIS HUB</span>
      <h3 id="local-people">People & services</h3>
      {destinations.map(([id,icon,name,note])=><button key={id} className="atlas-local-row" onClick={()=>onHub(id)}>
        <Icon name={icon} size={20}/><span><strong>{name}</strong><small>{note}</small></span><Icon name="arrow" size={17}/>
      </button>)}
      <div className="atlas-local-links">
        <a href="https://www.lta.org.uk/play/book-a-tennis-court/" target="_blank" rel="noreferrer">Book with the LTA <Icon name="external" size={14}/></a>
        <a href="https://www.lta.org.uk/play/find-a-coach/" target="_blank" rel="noreferrer">LTA coach finder <Icon name="external" size={14}/></a>
        <a href="https://clubspark.lta.org.uk/IslingtonTennisCentre/TennisLeagues" target="_blank" rel="noreferrer">Islington Tennis Centre league <Icon name="external" size={14}/></a>
      </div>
    </section>
  </div>;
}
