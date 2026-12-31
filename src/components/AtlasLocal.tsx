import { useRef, useState } from 'react';
import type { CourtForecast } from '../data/weather';
import type { CourtPlan } from './useCourtPlan';
import { courtStarts, timetableForDay } from '../data/courtInvites';
import { servicesForVenue } from '../data/hub';
import { playOpportunities } from '../data/play';
import { bookableVenues as courts } from '../data/venues';
import { courtsNearVenue } from '../scene/boroughGeometry';
import { Icon } from './Icon';
import { listedTimeLabel } from './CourtPlanner';
import { CompareStarts } from './CompareStarts';
import type { BookingProposal } from '../data/nearbyBookings';
import type { PracticeDrill } from '../data/localWeek';
import { LocalWeek } from './LocalWeek';
import { LiveCourtTimes } from './LiveCourtTimes';
import { LIVE_TIME_VENUES, type CourtAvailability } from './useCourtAvailability';

export type LocalDestination = PracticeDrill|'courts'|'map'|'mini'|'partners'|'play'|'leagues'|'coaching'|'gear'|'frame'|'stringing'|'hire'|'park-shop'|'shop';
export type LocalActions = {
  initialVenueId?:string;
  forecast?:CourtForecast;
  plan:CourtPlan;
  onHub: (destination:LocalDestination,venueId?:string,courtId?:number,proposal?:BookingProposal) => void;
  onBooking: (id:string) => void;
};

// Scope the session finder and the open times together, without changing saved planner preferences.
export function AtlasLocal({ now, night, forecast, plan, onHub, onBooking, times, proposal }: LocalActions & { proposal?:BookingProposal; now: number; night: boolean; times:CourtAvailability }) {
  const {period,venueId}=plan;
  // The weekly planner and the drills share the date. A time belongs to its venue.
  const [stamp,setStamp]=useState(proposal?.stamp);
  const [hour,setHour]=useState({venueId,time:proposal?.time});
  const session=stamp===undefined?undefined:{...proposal,stamp,time:hour.venueId===venueId?hour.time:undefined};
  const venue=courts.find(v=>v.id===venueId);
  const timesTitle=useRef<HTMLHeadingElement>(null);
  const week=useRef<HTMLDivElement>(null);
  const peopleTitle=useRef<HTMLHeadingElement>(null);
  function showWeek(){
    const planner=week.current?.querySelector('details');
    if(!planner)return;
    planner.open=true;
    planner.querySelector('summary')?.focus({preventScroll:true});
    week.current?.scrollIntoView({block:'start'});
  }
  function showPeople(){
    peopleTitle.current?.focus({preventScroll:true});
    peopleTitle.current?.closest('section')?.scrollIntoView({block:'start'});
  }
  function returnToTimes(){
    timesTitle.current?.focus({preventScroll:true});
    timesTitle.current?.closest('.atlas-content')?.scrollTo({top:0});
  }
  const backToTimes=<button className="atlas-times-back" onClick={returnToTimes} aria-controls="local-book">
    Court times <Icon name="arrow" size={15} style={{rotate:'-90deg'}}/>
  </button>;
  // The scene is illustrative. Never map a Better slot to a numbered enclosure.
  const rally=venue && courtsNearVenue(venue.lat,venue.lng).find(c=>!night||c.lit);
  const range = {start:times.start,end:times.end};
  function openBooking(id:string) {
    const target=courts.find(v=>v.id===id);
    if (target && (!plan.startId || plan.venueId!==id)) {
      // Carry the day shown in the list, even when its first start was already selected.
      const first=courtStarts(target,times.slots,Math.max(range.start,now),range.end)[0];
      if (first) plan.choose(id,first,now);
      else plan.visit(id);
    }
    onBooking(id);
  }
  const social=venue && playOpportunities.filter(o=>o.kind==='social'&&o.venueIds.includes(venue.id));
  const opponents=playOpportunities.filter(o=>o.kind==='partners'&&(!venue||o.venueIds.includes(venue.id)));
  const coaches=venue && servicesForVenue(venue.id).filter(s=>s.kind==='coaching');
  const matchNote=!venue||!opponents.length?'Spin, LTA leagues and Highbury Tennis Club'
    :opponents.length===1&&opponents[0].id==='spin-islington'?'See '+venue.name+' on Spin'
    :'Find opponents at '+venue.name;
  const destinations = [
    ['partners','people','Find a hitting partner',venue?'Players who chose '+venue.name:'Meet players through the player directory',venue?.id],
    ['leagues','court','Leagues & match play',matchNote,opponents.length?venue?.id:undefined],
    ['play','ball','Social tennis',social?.length?social.map(o=>o.name).join(' · '):venue?'Browse sessions across Islington':'Browse local sessions and meet-ups',social?.length?venueId:undefined],
    ['coaching','person','Find a coach',venue&&coaches?.length?coaches.length+' coaching '+(coaches.length===1?'option':'options')+' at '+venue.name:venue?'Browse coaching across Islington':'Lessons and programmes by venue',coaches?.length?venueId:undefined],
    ['gear','bag','Gear & stringing','Browse tennis shops and services',undefined],
  ] as const;
  return <div className="atlas-local">
    <section aria-labelledby="local-book">
      <span className="atlas-eyebrow">ISLINGTON · LONDON TIME</span>
      <div className="atlas-times-heading">
        <h3 id="local-book" ref={timesTitle} tabIndex={-1}>Court times</h3>
        <div>
          <button onClick={showWeek} aria-controls="atlas-week" aria-label="Plan the week">
            <Icon name="calendar" size={16}/><span>Plan the week</span><span>Week</span>
          </button>
          <button onClick={showPeople} aria-controls="local-people" aria-label="People and services">
            <Icon name="people" size={16}/> People
          </button>
        </div>
      </div>
      <select className="tennis-choice" aria-label="Choose a venue for times and local tennis" value={venueId} onChange={e=>plan.visit(e.target.value)}>
        <option value="">All bookable venues</option>
        {courts.map(v=><option key={v.id} value={v.id}>{v.name}</option>)}
      </select>
      <div className="atlas-filters" role="group" aria-label="When to play">
        {([['next24','Next 24h'],['twoDays','Next 48h'],['tonight','This evening'],['tomorrow','Tomorrow']] as const).map(([id,name])=>
          <button key={id} aria-pressed={period===id} onClick={()=>plan.changePeriod(id)}>{name}</button>)}
      </div>
      {!venue&&<CompareStarts availability={times} forecast={forecast} onChoose={(id,choice)=>{
        plan.choose(id,choice,now);
        requestAnimationFrame(()=>document.querySelector<HTMLSelectElement>('.atlas-local .live-times select')?.focus());
      }}/>}
      <div aria-live="polite">
        {(venue?[venue]:courts).map(v=>
          <button key={v.id} className="atlas-local-row" onClick={()=>openBooking(v.id)}>
            <Icon name="court" size={20}/>
            <span><strong>{v.name}</strong><small>{venue&&times.next[v.id]?'Prices & booking':LIVE_TIME_VENUES.includes(v.id)?listedTimeLabel(v,times):'Check times with Better'}</small></span>
            <Icon name="arrow" size={17}/>
          </button>)}
      </div>
      {venue && <>
        <LiveCourtTimes forecast={forecast} plan={plan} key={venueId+period} venue={venue} availability={times} range={range}/>
        {(!times.next[venueId] || venue.timetables) && <div className="atlas-local-links">
          {(venue.timetables?.filter(t=>t.label.endsWith('courts'))??[{url:venue.bookingUrl??venue.actionUrl,label:'Better timetable'}]).map(t=>
            <a key={t.url} href={timetableForDay(t.url,range.start)} target="_blank" rel="noreferrer">
              {t.label} · {period==='tomorrow'?'tomorrow':'today'} <Icon name="external" size={13}/>
            </a>)}
        </div>}
        {LIVE_TIME_VENUES.includes(venueId)&&times.fresh&&!times.next[venueId]&&<p>Better open data (CC BY 4.0). Other times may be available on Better.</p>}
        <div className="atlas-court-actions">
          <button className="text-button" onClick={()=>onHub('map',venueId,rally?.id)}><Icon name="pin" size={16}/> {rally?'Watch a rally here':'See the courts on the map'}</button>
          <button className="text-button" onClick={()=>onHub('mini',venueId,rally?.id)}><Icon name="ball" size={16}/> Play mini tennis</button>
          <button className="text-button" onClick={()=>onHub('serve',venueId,rally?.id,session)}><Icon name="court" size={16}/> Six-serve challenge</button>
          <button className="text-button" onClick={()=>onHub('return',venueId,rally?.id,session)}><Icon name="court" size={16}/> Six-return challenge</button>
          <button className="text-button" onClick={()=>onHub('plus',venueId,rally?.id,session)}><Icon name="ball" size={16}/> Serve + 1</button>
          <button className="text-button" onClick={()=>onHub('receive',venueId,rally?.id,session)}><Icon name="ball" size={16}/> Return + 1</button>
          <button className="text-button" onClick={()=>onHub('change',venueId,rally?.id,session)}><Icon name="court" size={16}/> Crosscourt to line</button>
          <button className="text-button" onClick={()=>onHub('volley',venueId,rally?.id,session)}><Icon name="court" size={16}/> Serve &amp; volley</button>
        </div>
      </>}
      {!venue && <p>Times from Better’s open data (CC BY 4.0). Choose a venue for prices and booking. Confirm availability with Better.</p>}
      <div id="atlas-week" ref={week}>
        <div className="atlas-local-return"><span className="atlas-eyebrow">{venue?.name??'All bookable venues'}</span>{backToTimes}</div>
        <LocalWeek session={session} forecast={forecast} now={now} venues={venue?[venue]:courts}
          onChange={(day,time)=>{setStamp(day);if(time!==undefined)setHour({venueId,time});}}/>
      </div>
      <button className="primary-button" onClick={()=>onHub('courts')}>Browse the court directory <Icon name="arrow" size={17}/></button>
    </section>
    <section aria-labelledby="local-people">
      <div className="atlas-local-return"><span className="atlas-eyebrow">TENNIS HUB</span>{backToTimes}</div>
      <h3 id="local-people" ref={peopleTitle} tabIndex={-1}>People & services</h3>
      {destinations.map(([id,icon,name,note,at])=><button key={id} className="atlas-local-row" onClick={()=>onHub(id,at)}>
        <Icon name={icon} size={20}/><span><strong>{name}</strong><small>{note}</small></span><Icon name="arrow" size={17}/>
      </button>)}
      <div className="atlas-racquet">
        <img src="/atlas-kit.webp" width="660" height="420" alt=""/>
        <div>
          <button onClick={()=>onHub('frame')}>My racquet setup <Icon name="arrow" size={15}/></button>
          <button onClick={()=>onHub('hire')}>Hire a racquet <Icon name="arrow" size={15}/></button>
          <button onClick={()=>onHub('stringing')}>Find a stringer <Icon name="arrow" size={15}/></button>
        </div>
      </div>
      <div className="atlas-local-links">
        <a href="https://www.lta.org.uk/play/book-a-tennis-court/" target="_blank" rel="noreferrer">Book with the LTA <Icon name="external" size={14}/></a>
        <a href="https://www.lta.org.uk/play/find-a-coach/" target="_blank" rel="noreferrer">LTA coach finder <Icon name="external" size={14}/></a>
        <a href="https://clubspark.lta.org.uk/IslingtonTennisCentre/TennisLeagues" target="_blank" rel="noreferrer">Islington Tennis Centre league <Icon name="external" size={14}/></a>
      </div>
    </section>
  </div>;
}
