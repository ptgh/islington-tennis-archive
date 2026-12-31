import { useEffect, useId, useMemo, useRef, useState } from 'react';
import { CompareStarts } from './CompareStarts';
import { DirectorySearch, mapResultKeys } from './DirectorySearch';
import { normalisePlace } from './placeSearch';
import { courtStarts, type CourtStart } from '../data/courtInvites';
import { forecastAtStart, type CourtForecast } from '../data/weather';
import type { CourtPlan } from './useCourtPlan';
import type { CourtAvailability } from './useCourtAvailability';
import { freeLabel } from '../data/freeCourts';
import type { LocalActions } from './AtlasLocal';
import { bookingChoices, bookingShortcuts, bookingTerms, bookingDistance, matchesBooking, origins, rankedStringers, type BookingChoice } from '../data/nearbyBookings';
import { hubServices } from '../data/hub';
import { playOpportunities } from '../data/play';
import { bookableVenues } from '../data/venues';
import { nextParkRelease, parkGuide, parkGuides } from '../data/parkGuides';
import { Icon } from './Icon';
import { CloseButton } from './CloseButton';
import './MapLayers.css';
import type { WatchableCourt } from '../scene/boroughGeometry';

// Only public directory entries belong in map search. Player cards remain in the signed-in finder.
const listings=[
  ...playOpportunities.map(o=>({id:o.id,section:'play' as const,name:o.name,area:o.area,scope:o.kind,venueIds:o.venueIds,venueId:o.venueIds.length===1?o.venueIds[0]:undefined})),
  ...hubServices.map(s=>({id:s.id,section:s.kind,name:s.name,area:s.area,venueId:s.venueId,venueIds:s.venueId?[s.venueId]:[],
    scope:s.kind==='coaching'?'lessons':s.id==='centre-racquet-hire'?'hire':'gear',restringing:s.restringing})),
].map(item=>({...item,venue:bookableVenues.find(v=>v.id===item.venueId)}));
type ListingSection=typeof listings[number]['section'];
const sections={play:'Players',coaching:'Coaches',gear:'Gear'} as const;
const shortcuts={
  play:{name:'Find a hitting partner',link:'partners'},
  coaching:{name:'Browse all coaching',link:'coaching'},
  gear:{name:'My racquet setup',link:'frame'},
} as const;

/** Rallies and booking guides share a search field and a single keyboard path. */
export function MapCourts({ open, onOpenChange, groups, favourites, availability, courtPlan, activeVenueId, forecast, onListed, onWatch, onPlan, onHub, onCompare, onListing }: {
  courtPlan:CourtPlan; activeVenueId?:string; favourites:string[];
  onListing:(section:ListingSection,id:string,venueId?:string)=>void; onHub:LocalActions['onHub']; open: boolean; onOpenChange: (open: boolean) => void; groups: { islington: WatchableCourt[]; nearby: WatchableCourt[] }; availability:CourtAvailability; forecast?:CourtForecast; onListed:(id:string,slot:CourtStart)=>void; onWatch: (id: string) => void; onPlan: (id: string) => void; onCompare:(choice:BookingChoice,venueId?:string,draft?:ListingSection)=>void }) {
  const id = useId(), root = useRef<HTMLDivElement>(null), trigger = useRef<HTMLButtonElement>(null);
  const listRef = useRef<HTMLDivElement>(null);
  const [query, setQuery] = useState('');
  const [mode,setMode]=useState<'watch'|'booking'|'local'>('watch');
  const [area,setArea]=useState<'all'|'islington'|'nearby'|'saved'>('all');
  const [section,setSection]=useState<ListingSection>('play');
  const booking=mode==='booking',directory=mode==='local';
  const [venueId,setVenueId]=useState('');
  const venue=open&&directory?bookableVenues.find(v=>v.id===venueId):undefined;
  const directoryLink=shortcuts[section];
  const hubVenue=section==='gear'||(section==='coaching'&&venue&&!matchesBooking(venue.id,'lessons'))?undefined:venue;
  const {fresh,slots,now}=availability;
  const starts=useMemo(()=>venue&&fresh?courtStarts(venue,slots,now,now+48*3600000):[],[venue,fresh,slots,now]);
  const proposed=venue&&courtPlan.venueId===venue.id?courtPlan.chosen:undefined;
  const origin=venue&&section==='gear'&&origins.find(site=>site.id===venue.id);
  const distances=new Map(origin?rankedStringers(origin).map(s=>[s.id,s.metres]):[]);
  function propose(id:string){
    const start=starts.find(s=>s.id===id);
    if(venue&&start)courtPlan.choose(venue.id,start,availability.now);
    else if(proposed)courtPlan.clearTime();
  }
  const [scope,setScope]=useState<BookingChoice|'better'|'releases'>('all');
  const service=booking&&scope!=='all'&&scope!=='better'&&scope!=='releases'?scope:null;
  const releasesOnly=booking&&scope==='releases';
  const openings=new Map<string,NonNullable<ReturnType<typeof nextParkRelease>>>();
  if(open&&booking&&scope!=='better'){
    for(const park of parkGuides){
      const next=nextParkRelease(park,availability.now);
      if(next)openings.set(park.id,next);
    }
  }
  const search=normalisePlace(query);
  const terms=search.split(/\s+/);
  const venueSearch=search&&[...groups.islington,...groups.nearby].some(court=>normalisePlace(court.name).includes(search));
  const found=open&&(directory||(!venueSearch&&search.length>=3))?listings.filter(item=>{
    if(directory&&item.section!==section)return false;
    if(venue){
      if(item.section==='gear'){
        const available=item.scope==='hire'?matchesBooking(venue.id,'hire'):item.restringing;
        if(!available)return false;
      }else if(!item.venueIds.includes(venue.id))return false;
    }
    if(booking&&scope!=='all'&&item.scope!==scope)return false;
    const name=normalisePlace(item.name+('restringing' in item&&item.restringing?' stringer stringing restringing':''));
    const at=venue&&item.section!=='gear'?venue:item.venue;
    const text=name+' '+normalisePlace(item.area+(directory&&at?' '+at.name:''));
    return (directory||terms.some(term=>name.includes(term)))&&terms.every(term=>text.includes(term));
  }):[];
  if(origin){
    const distance=(item:typeof found[number])=>item.scope==='hire'?0:distances.get(item.id)??Number.MAX_SAFE_INTEGER;
    found.sort((a,b)=>distance(a)-distance(b));
  }
  const matches = (courts: WatchableCourt[]) => courts.filter(court => {
    const park = parkGuide(court.id);
    const venue = bookableVenues.find(v=>v.id===court.id);
    if (booking && !park && !venue) return false;
    if (booking && scope==='better' && !venue) return false;
    if (releasesOnly && !openings.has(court.id)) return false;
    if (service && !matchesBooking(court.id,service)) return false;
    const text = normalisePlace((park
      ? [court.name, park.formerName, park.borough, park.operator, 'Spin', park.players.label, park.morePlayers?.label, park.lessons.label, park.sessions?.label, park.release?.time, park.shopTitle, park.shopDetail].join(' ')
      : venue ? [court.name, 'Better', venue.area, venue.setting, venue.surface].join(' ') : court.name)+' '+bookingTerms(court.id));
    return terms.every(term => text.includes(term));
  });
  const local = directory?[]:matches(groups.islington), nearby = directory?[]:matches(groups.nearby);
  // Keep search borough-wide and leave the booking and directory filters independent.
  const browseArea=mode==='watch'&&!query.trim()&&local.length>0&&nearby.length>0;
  const saved=browseArea&&favourites.length?[...local,...nearby].filter(court=>favourites.includes(court.id)):[];
  const visibleArea=!browseArea||(area==='saved'&&!saved.length)?'all':area;
  const byRelease=releasesOnly?[...local,...nearby].sort((a,b)=>
    openings.get(a.id)!.instant-openings.get(b.id)!.instant||a.name.localeCompare(b.name)):[];
  const close = () => { onOpenChange(false); trigger.current?.focus({ preventScroll: true }); };
  useEffect(() => {
    if (!open) return;
    const outside = (event: PointerEvent) => { if (!root.current?.contains(event.target as Node)) onOpenChange(false); };
    document.addEventListener('pointerdown', outside);
    return () => document.removeEventListener('pointerdown', outside);
  }, [open, onOpenChange]);
  const plan = (id: string) => {
    trigger.current?.focus({preventScroll:true});
    onPlan(id);
  };
  const choose = (id:string,start:CourtStart) => {
    trigger.current?.focus({preventScroll:true});
    onListed(id,start);
  };
  const list = (label: string, courts: WatchableCourt[]) => courts.length > 0 && <section aria-label={label}>
    {visibleArea==='all'&&<h3>{label} <span>{courts.length}</span></h3>}
    <ul>{courts.map(court => {
      const park = parkGuide(court.id);
      const venue = bookableVenues.find(v=>v.id===court.id);
      const planning = park || venue;
      const release = openings.get(court.id);
      const slot = availability.next[court.id];
      const start = booking && venue && slot ? courtStarts(venue,availability.slots,slot.start,slot.start+1)[0] : undefined;
      const shortcut = booking && (scope==='all'||service) ? bookingShortcuts(court.id,service??'all')?.service : undefined;
      const hub = shortcut?.hub;
      const outlook = start && forecastAtStart(forecast,start.start,availability.now);
      const detail = releasesOnly && release ? `For play on ${release.playDay} · ${park?.operator}` : slot ? `Better · Listed ${freeLabel(slot.start)}` : booking ? park?.operator ?? 'Better' :
        court.courts === null ? 'Shared court' : `${court.courts} ${court.courts === 1 ? 'court' : 'courts'}`;
      return <li key={court.id} className={shortcut && start ? 'with-start' : undefined}>
        <button onClick={() => booking ? plan(court.id) : onWatch(court.id)} aria-haspopup={booking?'dialog':undefined}>
          <Icon name={booking?'calendar':'play'} size={15}/>
          <span>{court.name}<small>{detail}{start?.setting && ' · '+start.setting}</small>
            {release&&<small className="map-courts__forecast">Next release · {release.day} at {release.time}</small>}
            {outlook&&<small className="map-courts__forecast">{outlook}</small>}
          </span>
          {booking&&!start&&!shortcut&&<Icon name="arrow" size={14}/>}
        </button>
        {start && <button className="map-courts__plan map-courts__start" aria-haspopup="dialog"
          aria-label={`Plan for ${start.day} ${start.time} at ${court.name} ${start.setting}`}
          onClick={()=>choose(court.id,start)}>
          Use time
        </button>}
        {shortcut?.url?<a className="map-courts__service" href={shortcut.url} target="_blank" rel="noreferrer"
          aria-label={`${shortcut.label} at ${court.name}`}>{shortcut.label}<Icon name="external" size={13}/></a>
          :hub&&<button className="map-courts__service" aria-label={`${shortcut.label} at ${court.name}`}
            onClick={()=>{close();onHub(hub,court.id);}}>{shortcut.label}<Icon name="arrow" size={13}/></button>}
        {!booking && <button className="map-courts__plan" aria-label={planning?`Booking options at ${court.name}`:`Find bookings near ${court.name}`} aria-haspopup="dialog"
          onClick={() => plan(court.id)}>
          <Icon name="calendar" size={15}/> {planning?'Booking':'Nearby'}
        </button>}
      </li>;
    })}</ul>
  </section>;
  return <div ref={root} className="map-courts" onKeyDown={event => { if (event.key === 'Escape' && open) { event.preventDefault(); event.stopPropagation(); close(); } }}>
    <button ref={trigger} className="pill map-courts__trigger" aria-expanded={open} aria-controls={open ? id : undefined} onClick={() => { if (!open) { setQuery(''); setMode('watch'); setArea('all'); setSection('play'); setVenueId(activeVenueId??''); } onOpenChange(!open); }}><Icon name="play" size={14}/> Rallies</button>
    {open && <section id={id} className="map-courts__panel" aria-labelledby={`${id}-title`} onKeyDown={mapResultKeys}>
      <div className="map-courts__header">
        <div className="map-courts__heading"><h2 id={`${id}-title`}>Rallies</h2>
          <button className="map-courts__local" aria-label="Browse local players, coaches and gear" aria-pressed={directory}
            onClick={()=>{setMode(directory?'watch':'local');listRef.current?.scrollTo(0,0);}}>
            <Icon name="people" size={15}/><span>Local</span>
          </button>
          <button className="map-courts__booking" aria-label="Show booking options only" aria-pressed={booking}
            onClick={()=>{setMode(booking?'watch':'booking');setScope('all');listRef.current?.scrollTo(0,0);}}>
            <Icon name="calendar" size={15}/><span>Booking</span>
          </button>
          <CloseButton label="Close rallies" onClick={close}/></div>
        <DirectorySearch id={`${id}-search`} className="map-courts__search" label="Search courts, groups, coaches and gear" placeholder={directory?'Search':'Court, group, coach or shop'}
          value={query} onChange={value => { setQuery(value); listRef.current?.scrollTo(0,0); }}/>
      </div>
      <div ref={listRef} className="map-courts__results">
        {browseArea&&<div className="map-courts__scope map-courts__areas" role="group" aria-label="Filter rallies">
          {([['all','All',local.length+nearby.length],['islington','Islington',local.length],['nearby','Beyond',nearby.length]] as const).map(([key,label,count])=>
            <button key={key} aria-pressed={visibleArea===key} onClick={()=>{setArea(key);listRef.current?.scrollTo(0,0);}}>
              {label} <span>{count}</span>
            </button>)}
          {saved.length>0&&<button className="map-courts__saved" aria-label={`Saved courts (${saved.length})`} title="Saved courts"
            aria-pressed={visibleArea==='saved'} onClick={()=>{setArea('saved');listRef.current?.scrollTo(0,0);}}>
            <Icon name="bookmark" size={15}/><span>{saved.length}</span>
          </button>}
        </div>}
        {directory&&<>
          <div className="map-courts__scope" role="group" aria-label="Local tennis">
            {(Object.keys(sections) as ListingSection[]).map(key=><button key={key} aria-pressed={section===key}
              onClick={()=>{setSection(key);listRef.current?.scrollTo(0,0);}}>{sections[key]}</button>)}
          </div>
          <div className="map-courts__venue">
            <select className="tennis-choice" aria-label="Local court" value={venue?.id??''} onChange={e=>setVenueId(e.target.value)}>
              <option value="">All Islington courts</option>
              {bookableVenues.map(v=><option key={v.id} value={v.id}>{v.name}</option>)}
            </select>
            {venue&&<>
              <button onClick={()=>onWatch(venue.id)}><Icon name="play" size={14}/> Watch</button>
              {starts.length>0?<select className="tennis-choice" aria-label="Propose a listed court time" value={proposed?.id??''} onChange={e=>propose(e.target.value)}>
                <option value="">Propose a time</option>
                {starts.map(s=><option key={s.id} value={s.id}>{s.day} · {s.time}{venue.timetables&&s.setting&&' · '+s.setting}</option>)}
              </select>:<small>Check with Better for times</small>}
              <button aria-haspopup="dialog" onClick={()=>plan(venue.id)}><Icon name="calendar" size={14}/> {proposed?'Plan':'Times'}</button>
            </>}
          </div>
          {starts.length>0&&<p className="map-courts__source">Better open data (CC BY 4.0) · London time<br/>
            {proposed?<>{proposed.setting&&proposed.setting+' · '}{proposed.time} proposed. Confirm with Better.</>:'Choose a time to include it in your plan.'}</p>}
          <button className="map-courts__compare" onClick={()=>{
            close();
            if(hubVenue)courtPlan.visit(hubVenue.id);
            onHub(directoryLink.link,hubVenue?.id);
          }}>
            <Icon name={section==='gear'?'bag':section==='play'?'people':'person'} size={16}/> {hubVenue&&section==='coaching'?'Coaching at this venue':directoryLink.name} <Icon name="arrow" size={15}/>
          </button>
          {venue&&!proposed&&<button className="map-courts__compare" aria-haspopup="dialog" onClick={()=>{
            trigger.current?.focus({preventScroll:true});
            onCompare(section==='coaching'?'lessons':'all',venue.id,section);
          }}>
            <Icon name="calendar" size={16}/>
            {section==='coaching'?'Plan a lesson nearby':section==='gear'?'Compare courts & stringers':'Plan a hit nearby'}
            <Icon name="arrow" size={15}/>
          </button>}
        </>}
        {booking&&<div className="map-courts__scope" role="group" aria-label="Booking options">
          {(['all','better','releases','social','lessons','hire'] as const).map(key=><button key={key} aria-pressed={scope===key} onClick={()=>{
            setScope(key);listRef.current?.scrollTo(0,0);
          }}>{key==='better'?'Better':key==='releases'?'Park releases':bookingChoices[key]}</button>)}
        </div>}
        {booking&&(scope==='all'||service)&&!query.trim()&&<button className="map-courts__compare" aria-haspopup="dialog"
          onClick={()=>{trigger.current?.focus({preventScroll:true});onCompare(service??'all');}}>
          <Icon name="atlas" size={16}/> Compare by distance <Icon name="arrow" size={15}/>
        </button>}
        {booking&&!releasesOnly&&!service&&!query.trim()&&<CompareStarts availability={availability} forecast={forecast} onChoose={choose} fromMap/>}
        {found.length>0&&<section aria-label="Local directory">
          <h3>Local directory <span>{found.length}</span></h3>
          <ul>{found.map(item=>{
            const timesAt=directory&&!venue?item.venue:undefined;
            const metres=distances.get(item.id);
            return <li key={item.id}>
              <button onClick={()=>{
                close();
                if(venue)courtPlan.visit(venue.id);
                onListing(item.section,item.id,venue?.id);
              }}>
                <Icon name={item.section==='play'?'people':item.section==='gear'?'bag':'person'} size={15}/>
                <span>{item.name}<small>{metres!==undefined?bookingDistance(metres)+' straight line · '+item.area:directory?timesAt?.name??item.area:(item.section==='coaching'?'Coaching':sections[item.section])+' · '+item.area}</small></span>
                {!timesAt&&<Icon name="arrow" size={14}/>}
              </button>
              {timesAt&&<button className="map-courts__plan" aria-haspopup="dialog" aria-label={`Court times at ${timesAt.name} for ${item.name}`}
                onClick={()=>plan(timesAt.id)}><Icon name="calendar" size={15}/> Times</button>}
            </li>;
          })}</ul>
        </section>}
        {visibleArea==='saved'?list('Saved courts',saved):releasesOnly?list('Next releases · London',byRelease):visibleArea!=='nearby'&&list('In Islington', local)}
        {booking && local.some(c=>availability.next[c.id])&&<p className="map-courts__source">Better open data (CC BY 4.0). Confirm with Better. {local.some(c=>forecastAtStart(forecast,availability.next[c.id]?.start,availability.now))&&<a href="https://open-meteo.com/" target="_blank" rel="noreferrer">Area forecast by Open-Meteo</a>}</p>}
        {!releasesOnly&&visibleArea!=='saved'&&visibleArea!=='islington'&&list('Beyond Islington', nearby)}
        {releasesOnly&&byRelease.length>0&&<p className="map-courts__source">These are scheduled opening times. Check availability with the park.</p>}
        {!local.length && !nearby.length && !found.length && <p role="status">{directory?'No local listings match. Try another court or clear the search.':booking?'No booking links found. Clear the search or turn off Booking.':'No venues match your search.'}</p>}
      </div>
    </section>}
  </div>;
}
