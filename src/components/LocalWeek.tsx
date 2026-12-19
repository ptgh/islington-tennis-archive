import { useState } from 'react';
import { localWeek, weeklyLinks } from '../data/localWeek';
import type { Venue } from '../data/venues';
import { MessageDraft } from './CourtMessage';
import { Icon } from './Icon';

export function LocalWeek({now,venues}:{now:number;venues:Venue[]}) {
  const [chosen,setChosen]=useState<number>();
  const week=localWeek(now);
  const date=week.find(d=>d.stamp===chosen)??week[0];
  const {hire,sessions}=weeklyLinks(venues,date);
  const venue=venues.length===1?venues[0]:null;
  return <details className="local-week">
    <summary><Icon name="calendar" size={19}/><span>Plan the week<small>Courts, sessions & invitations</small></span></summary>
    <div className="week-days" role="group" aria-label="Choose a day in London">
      {week.map(d=><button key={d.stamp} aria-label={d.label} aria-pressed={date===d}
        onClick={()=>setChosen(d.stamp)}>{d.day}<strong>{d.number}</strong></button>)}
    </div>
    <strong role="status">{date.label}</strong>
    <small>Usual London times. Check holiday changes and spaces with the organiser.</small>
    {venue&&<MessageDraft key={venue.id+date.stamp} kind="play" venue={venue}
      initial={`Fancy a hit at ${venue.name} on ${date.label}? What time works for you? We still need to book.\n\n${hire.map(h=>h.detail+' · '+h.url).join('\n')}`}/>}
    {sessions.length>0&&<h4>Social play & coaching</h4>}
    {sessions.map(s=><a key={s.url} href={s.url} target="_blank" rel="noreferrer">
      <span>{s.name}<small>{s.detail}</small></span><Icon name="external" size={15}/>
    </a>)}
    <h4>Court hire with Better</h4>
    {!venue&&<small>Choose one venue above to draft a player invitation.</small>}
    {hire.map(s=><a key={s.url} href={s.url} target="_blank" rel="noreferrer">
      <span>{s.name}{s.detail!=='Court hire'&&<small>{s.detail}</small>}</span><Icon name="external" size={15}/>
    </a>)}
  </details>;
}
