import { useRef, useState, type Ref } from 'react';
import { courtPlanNotes, type BookingProposal } from '../data/nearbyBookings';
import { localWeek } from '../data/localWeek';
import { civilInstant, londonDate } from '../data/tennisAtlas';
import { courtCalendar, parkReleaseCalendar } from '../data/tournamentCalendar';
import { parkBookingLink, goldenLaneRequest, nextParkRelease, parkCoach, parkGuides, type ParkGuide } from '../data/parkGuides';
import type { LocalActions } from './AtlasLocal';
import { MessageDraft } from './CourtMessage';
import { Icon } from './Icon';

function ParkProposal({park,now,week,stamp,setStamp,detailsRef,time,setTime,practice}:{
  time:string;setTime:(time:string)=>void;practice?:string;
  park:ParkGuide;now:number;week:ReturnType<typeof localWeek>;stamp?:number;
  setStamp:(stamp?:number)=>void;detailsRef:Ref<HTMLDetailsElement>;
}) {
  const focus=practice?' '+practice:'';
  const day=week.find(d=>d.stamp===stamp);
  const booking=parkBookingLink(park,day?.stamp);
  const date=day?londonDate(new Date(day.stamp)):'';
  const start=day&&time?civilInstant('Europe/London',date,time):null;
  const coach=parkCoach(park.id);
  const city=park.id==='golden-lane';
  const request=city&&start!==null?goldenLaneRequest(start,now):null;
  const calendar=start===null||(city&&!request?.url)?null:courtCalendar({...park,address:'Tennis courts, London'},
    {id:date+'-'+time,start,end:start+3600000,setting:'',url:booking},new Date(now),park.operator,courtPlanNotes(park.id,practice));
  const proposedDay=day&&(!time||calendar)?day.label:'';
  const when=proposedDay?' on '+proposedDay+(calendar?' at '+time+' London time for an hour':''):'';
  const prompt=calendar?'':proposedDay?' What time would suit you?':' What day and time would suit you?';
  return <>
    <details className="local-week park-proposal" ref={detailsRef}>
      <summary><Icon name="calendar" size={19}/><span>Plan a hit<small>{day?day.label+(calendar?' · '+time:''):'Suggest a day and time'}</small></span></summary>
      <div className="week-days" role="group" aria-label="Choose a day in London">
        {week.slice(0,7).map(d=><button key={d.stamp} aria-label={d.label} aria-pressed={d===day} onClick={()=>setStamp(d.stamp)}>
          {d.day}<strong>{d.number}</strong>
        </button>)}
      </div>
      {week.length>7&&<div className="week-days park-later" role="group" aria-label="Next week">
        {week.slice(7).map(d=><button key={d.stamp} aria-pressed={day===d} onClick={()=>setStamp(d.stamp)}>
          {d.label}
        </button>)}
      </div>}
      <label>Start in London<input type="time" value={time} onChange={e=>{
        if(!day)setStamp(week[0].stamp);
        setTime(e.target.value);
      }}/></label>
      {time&&day&&!calendar&&!request&&<small role="status">Choose a future time and check for a clock change.</small>}
      {booking!==park.booking&&<a href={booking} target="_blank" rel="noreferrer">
        Check courts for {day?.label} <Icon name="external" size={15}/>
      </a>}
      {request&&<small role="status">{request.note}</small>}
      {request?.url&&<a href={request.url}>Draft booking email <Icon name="external" size={15}/></a>}
      {calendar&&<a href={`data:text/calendar;charset=utf-8,${encodeURIComponent(calendar)}`} download={`${park.id}-${date}.ics`}>
        Save tentative hour (.ics) <Icon name="arrow" size={15}/>
      </a>}
      <small>Check the court with {park.operator} before you play. The calendar saves your proposal and local tennis links.</small>
      {day&&<button className="text-button" onClick={()=>{setStamp(undefined);setTime('');}}>Clear proposed time</button>}
    </details>
    <MessageDraft key={'play'+when} kind="play" venue={park}
      initial={`Fancy a hit at ${park.name}${when}?${focus}${prompt} We still need to book.\n\n${booking}`}/>
    {coach&&coach.url!==park.lessons.url&&<a className="text-button" href={coach.url} target="_blank" rel="noreferrer">
      Lessons with {coach.name} <Icon name="external" size={14}/>
    </a>}
    <MessageDraft key={'lesson'+when} kind="coaching" venue={park} service={coach} chooseContact={!coach}
      initial={`Hi, I’m near ${park.name}. Are you available for a tennis lesson${when}?${focus} Could you suggest a court and let me know the fee and who arranges the booking?`}/>
    <MessageDraft key={'gear'+when} kind="gear" venue={park} chooseContact
      initial={`Hi, I’m planning to play at ${park.name}${when}. Could you restring my racquet beforehand? What would it cost and when could I collect it?`}/>
  </>;
}

export function NearbyParks({park,choose,onHub,now,proposal}:{proposal?:BookingProposal;now:number;park:ParkGuide;choose:(id:string)=>void;onHub:LocalActions['onHub']}) {
  const release=nextParkRelease(park,now);
  const [stamp,setStamp]=useState(proposal?.stamp);
  const [time,setTime]=useState(proposal?.time??'');
  const session=stamp===undefined?undefined:{...proposal,stamp,time};
  const details=useRef<HTMLDetailsElement>(null);
  const week=localWeek(now,release?.playStamp);
  const selectedDay=week.find(d=>d.stamp===stamp);
  const booking=parkBookingLink(park,selectedDay?.stamp);
  function planRelease(playStamp:number){
    setStamp(playStamp);
    const panel=details.current;
    if(!panel)return;
    panel.open=true;
    panel.querySelector('summary')?.focus({preventScroll:true});
    panel.scrollIntoView({block:'center'});
  }
  const links=park.morePlayers?[park.players,park.morePlayers,park.lessons]:[park.players,park.lessons];
  if(park.sessions)links.push(park.sessions);
  return <div className="atlas-local atlas-parks">
    <section aria-labelledby="park-heading">
      <span className="atlas-eyebrow">NEAR ISLINGTON · {park.borough.toUpperCase()}</span>
      <h3 id="park-heading">Court booking</h3>
      <select className="tennis-choice" aria-label="Choose a nearby park" value={park.id} onChange={e=>{setStamp(undefined);setTime('');choose(e.target.value);}}>
        {parkGuides.map(p=><option key={p.id} value={p.id}>{p.name}</option>)}
      </select>
      <div className="park-scene">
        <img src="/tour-parks.webp" alt="" width="480" height="320"/>
        <div className="atlas-court-actions">
          <button className="text-button" onClick={()=>onHub('map',park.id)}><Icon name="play" size={16}/>Watch a rally here</button>
          <button className="text-button" onClick={()=>onHub('mini',park.id)}><Icon name="ball" size={16}/>Play mini tennis</button>
          <button className="text-button" onClick={()=>onHub('serve',park.id,undefined,session)}><Icon name="court" size={16}/>Six-serve challenge</button>
          <button className="text-button" onClick={()=>onHub('return',park.id,undefined,session)}><Icon name="court" size={16}/>Six-return challenge</button>
          <button className="text-button" onClick={()=>onHub('plus',park.id,undefined,session)}><Icon name="ball" size={16}/>Serve + 1</button>
          <button className="text-button" onClick={()=>onHub('receive',park.id,undefined,session)}><Icon name="ball" size={16}/>Return + 1</button>
          <button className="text-button" onClick={()=>onHub('change',park.id,undefined,session)}><Icon name="court" size={16}/>Crosscourt to line</button>
          <button className="text-button" onClick={()=>onHub('volley',park.id,undefined,session)}><Icon name="court" size={16}/>Serve &amp; volley</button>
        </div>
      </div>
      <div className="park-access" aria-live="polite">
        <strong>{park.operator}</strong>
        <p>{park.note}</p>
      </div>
      {park.calendars&&<nav className="park-calendars" aria-label="Camden court calendars">
        {park.calendars.map((url,i)=><a key={url} href={url} target="_blank" rel="noreferrer">
          Court {i+1} <Icon name="external" size={13}/>
        </a>)}
      </nav>}
      <a className="primary-button" href={booking} target="_blank" rel="noreferrer">
        {booking!==park.booking?'Check courts for '+selectedDay?.label:park.bookingLabel??'Check courts on ClubSpark'} <Icon name="external" size={16}/>
      </a>
      {release&&<div className="park-release">
        <span className="atlas-eyebrow">NEXT COURT RELEASE · LONDON</span>
        <strong>{release.day} at {release.time}</strong>
        <small>For play on {release.playDay}. {release.alertMinutes?'Get an alert '+release.alertMinutes+' minutes before booking opens.':'Set an alert for opening time.'} Check availability with {park.operator}.</small>
        <button className="park-plan" onClick={()=>planRelease(release.playStamp)}>
          <Icon name="people" size={16}/> Plan a hit for {release.playDay} <Icon name="arrow" size={14}/>
        </button>
        <div>
          <a className="text-button" download={park.id+'-release.ics'}
            href={'data:text/calendar;charset=utf-8,'+encodeURIComponent(parkReleaseCalendar(park,release,now))}>
            <Icon name="calendar" size={15}/> Add reminder (.ics)
          </a>
          <a className="text-button" href={release.source} target="_blank" rel="noreferrer">{park.id==='regents-park'?'Booking rules & racquet hire':'Booking rules'} <Icon name="external" size={14}/></a>
        </div>
      </div>}
      <div className="park-links">
        {park.juniorPhone&&<a className="text-button" href={'tel:'+park.juniorPhone.replace(/ /g,'')}>
          <Icon name="phone" size={15}/> Junior bookings · {park.juniorPhone}
        </a>}
        {park.info!==park.booking&&<a className="text-button" target="_blank" rel="noreferrer" href={park.info}>
          {park.infoLabel??'Venue information'} <Icon name="external" size={14}/>
        </a>}
        <a className="text-button" target="_blank" rel="noreferrer"
          href={`https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(park.name+' tennis courts, London')}&travelmode=transit`}>
          Directions <Icon name="external" size={14}/>
        </a>
      </div>
    </section>
    <section aria-labelledby="park-people">
      <span className="atlas-eyebrow">{park.name.toUpperCase()}</span>
      <h3 id="park-people">People & services</h3>
      {links.map(link=><a key={link.url} className="atlas-local-row" href={link.url} target="_blank" rel="noreferrer">
        <Icon name={link===park.lessons||link===park.sessions?'person':'people'} size={20}/>
        <span><strong>{link.label}</strong><small>{link.detail}</small></span><Icon name="external" size={15}/>
      </a>)}
      <a className="atlas-local-row" href={park.spin} target="_blank" rel="noreferrer">
        <Icon name="ball" size={20}/>
        <span><strong>Find players on Spin</strong><small>Arrange a game at {park.name}</small></span>
        <Icon name="external" size={15}/>
      </a>
      <button className="atlas-local-row" onClick={()=>park.shopId?onHub('park-shop',park.id):onHub('gear')}>
        <Icon name="bag" size={20}/>
        <span><strong>{park.shopTitle??'Gear & stringing'}</strong>
          <small>{park.shopDetail??'Browse nearby tennis shops and services'}</small></span>
        <Icon name="arrow" size={15}/>
      </button>
      <ParkProposal key={park.id} practice={proposal?.practice} time={time} setTime={setTime} park={park} now={now} week={week} stamp={stamp} setStamp={setStamp} detailsRef={details}/>
      <nav className="park-links" aria-label="Islington tennis hub">
        <button className="text-button" onClick={()=>onHub('partners')}>Player directory <Icon name="arrow" size={14}/></button>
        <button className="text-button" onClick={()=>onHub('coaching')}>Coaches <Icon name="arrow" size={14}/></button>
        <button className="text-button" onClick={()=>onHub('stringing')}>Stringers <Icon name="arrow" size={14}/></button>
      </nav>
      <p>{park.operator} handles bookings. Check current prices and availability on their site.</p>
    </section>
  </div>;
}
