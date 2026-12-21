import { courtPlanNotes, type BookingProposal } from '../data/nearbyBookings';
import { useState } from 'react';
import { forecastAtStart, type CourtForecast } from '../data/weather';
import { spinCourt } from '../data/play';
import { courtCalendar } from '../data/tournamentCalendar';
import { localWeek, proposedHour, weeklyLinks } from '../data/localWeek';
import type { Venue } from '../data/venues';
import { MessageDraft } from './CourtMessage';
import { Icon } from './Icon';

export function LocalWeek({now,venues,forecast,initial}:{initial?:BookingProposal;now:number;venues:Venue[];forecast?:CourtForecast}) {
  const [chosen,setChosen]=useState(initial?.stamp);
  const [proposal,setProposal]=useState(initial?.time&&venues.length===1
    ? {venueId:venues[0].id,time:initial.time} : undefined);
  const [setting,setSetting]=useState<'Indoor'|'Outdoor'>('Indoor');
  const week=localWeek(now);
  const date=week.find(d=>d.stamp===chosen)??week[0];
  const {hire,sessions}=weeklyLinks(venues,date);
  const venue=venues.length===1?venues[0]:null;
  const time=proposal&&venue?.id===proposal.venueId&&date.stamp===chosen?proposal.time:'';
  const slot=venue&&time?proposedHour(venue,date.stamp,time,setting,now):null;
  const invite=slot&&venue?courtCalendar(venue,slot,new Date(now),undefined,courtPlanNotes(venue.id,initial?.practice)):null;
  const outlook=slot&&forecastAtStart(forecast,slot.start,now);
  const spin=venue&&spinCourt(venue.id);
  const when=date.label+(slot?' at '+time+' London time for one hour':'');
  const focus=initial?.practice?' '+initial.practice:'';
  const where=(venue?.name??'')+(slot&&venue?.timetables?' ('+setting.toLowerCase()+')':'');
  return <details className="local-week">
    <summary><Icon name="calendar" size={19}/><span>Plan the week<small>{slot?date.label+' · '+time:'Courts, sessions & invitations'}</small></span></summary>
    <div className="week-days" role="group" aria-label="Choose a day in London">
      {week.map(d=><button key={d.stamp} aria-label={d.label} aria-pressed={date===d}
        onClick={()=>setChosen(d.stamp)}>{d.day}<strong>{d.number}</strong></button>)}
    </div>
    <strong role="status">{date.label}</strong>
    <small>Usual London times. Check holiday changes and spaces with the organiser.</small>
    {venue&&<>
      <div className="weekly-start">
        <label>Propose an hour<input type="time" value={time} onChange={e=>{setChosen(date.stamp);setProposal({venueId:venue.id,time:e.target.value});}}/></label>
        {time&&venue.timetables&&<div className="atlas-filters" role="group" aria-label="Court setting">
          {(['Indoor','Outdoor'] as const).map(value=><button key={value} aria-pressed={setting===value}
            onClick={()=>setSetting(value)}>{value}</button>)}
        </div>}
        {time&&!slot&&<small role="status">Choose a future start in London with an hour left in the day. Check for clock changes.</small>}
        {outlook&&<small>Islington at start · {outlook} · <a href="https://open-meteo.com/" target="_blank" rel="noreferrer">Open-Meteo</a></small>}
        {slot&&invite&&<>
          <small>Proposed time only. Check opening hours and availability with Better.</small>
          <a href={slot.url} target="_blank" rel="noreferrer">Check {slot.setting.toLowerCase()} courts <Icon name="external" size={14}/></a>
          <a href={`data:text/calendar;charset=utf-8,${encodeURIComponent(invite)}`} download={`tennis-${venue.id}.ics`}>Save tentative hour (.ics) <Icon name="arrow" size={14}/></a>
          <small>Includes booking, player and local service links.</small>
        </>}
        {time&&<button className="text-button" onClick={()=>setProposal(undefined)}>Clear time</button>}
      </div>
      {spin&&<a href={spin} target="_blank" rel="noreferrer"><span>Find players on Spin<small>{venue.name}</small></span><Icon name="external" size={15}/></a>}
    </>}
    {venue&&(!time||slot)&&<div key={venue.id+date.stamp+(slot?.id??'')}>
      <MessageDraft kind="play" venue={venue}
        initial={`Fancy a hit at ${where} on ${when}?${focus}${slot?'':' What time works for you?'} We still need to book.\n\n${slot?slot.url:hire.map(h=>h.detail+' · '+h.url).join('\n')}`}/>
      <MessageDraft kind="coaching" venue={venue} chooseContact
        initial={`Hi, could I arrange a tennis lesson at ${where} on ${when}?${focus} What’s the fee and who books the court?`}/>
      <MessageDraft kind="gear" venue={venue} chooseContact
        initial={`Hi, I’m planning to play at ${where} on ${when}. Could you restring my racquet before then? Please let me know the cost and collection options.`}/>
    </div>}
    {sessions.length>0&&<h4>Social play & coaching</h4>}
    {sessions.map(s=><a key={s.url} href={s.url} target="_blank" rel="noreferrer">
      <span>{s.name}<small>{s.detail}</small></span><Icon name="external" size={15}/>
    </a>)}
    <h4>Court hire with Better</h4>
    {!venue&&<small>Choose a venue above to invite a player, ask about a lesson or arrange a restring.</small>}
    {hire.map(s=><a key={s.url} href={s.url} target="_blank" rel="noreferrer">
      <span>{s.name}{s.detail!=='Court hire'&&<small>{s.detail}</small>}</span><Icon name="external" size={15}/>
    </a>)}
  </details>;
}
