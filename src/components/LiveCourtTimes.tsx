import { useEffect, useState } from 'react';
import { supabase } from '../integrations/supabase/client';
import { feedIsFresh, nextFreeByVenue, LIVE_TIME_VENUES, type NextFree } from '../data/freeCourts';

import { MessageDraft } from './CourtMessage';
import { courtMessage } from '../data/courtMessages';
import type { CourtPlan } from './useCourtPlan';
import { forecastAtStart, type CourtForecast } from '../data/weather';
import { courtPlanNotes } from '../data/nearbyBookings';
import { courtCalendar } from '../data/tournamentCalendar';
import { courtStarts, otherTimetables, type CourtStart } from '../data/courtInvites';
import { venues, type Venue } from '../data/venues';
import type { CourtAvailability } from './useCourtAvailability';
import { Icon } from './Icon';

export { LIVE_TIME_VENUES } from '../data/freeCourts';
const time = (iso: string) => new Date(iso).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit', timeZone: 'Europe/London' });

/** Next free start per live venue for the map pins; empty unless Better's feed is fresh.
 * Refreshes every ten minutes while the page is open, matching the 15-minute sync. */
export function useNextFreeCourts(enabled: boolean) {
  const [next, setNext] = useState<Record<string, NextFree>>({});
  useEffect(() => {
    if (!enabled) return;
    let live = true;
    const load = () => {
      const now = new Date(), until = new Date(now.getTime() + 86400_000);
      Promise.all([
        supabase.from('court_slots').select('venue_id,start_at,court_name,remaining_uses').in('venue_id', LIVE_TIME_VENUES).gt('remaining_uses', 0)
          .gte('start_at', now.toISOString()).lt('start_at', until.toISOString()).order('start_at').limit(400),
        supabase.from('feed_state').select('last_success,caught_up').eq('id', 'better-slots').maybeSingle(),
      ]).then(([slots, feed]) => {
        if (live) setNext(!slots.error && feedIsFresh(feed.data) ? nextFreeByVenue(slots.data ?? []) : {});
      });
    };
    load();
    const timer = setInterval(load, 10 * 60_000);
    return () => { live = false; clearInterval(timer); };
  }, [enabled]);
  return next;
}

function InviteActions({venue, choice, now, practice}:{venue:Venue;choice:CourtStart;now:number;practice?:string}) {
  const calendar=courtCalendar(venue,choice,new Date(now),undefined,courtPlanNotes(venue.id,practice));
  const [result,setResult]=useState<'idle'|'copied'|'manual'>('idle');
  const message=courtMessage('play',venue,choice,practice);
  async function copy() {
    try {
      await navigator.clipboard.writeText(message);
      setResult('copied');
    } catch { setResult('manual'); }
  }
  return <><div className="court-invite">
    <a href={choice.url} target="_blank" rel="noreferrer">Check on Better <Icon name="external" size={13}/></a>
    <button onClick={copy}>{result==='copied'&&<Icon name="check" size={14}/>}<span aria-live="polite">{result==='copied'?'Invite copied':'Copy invite'}</span></button>
    {result==='manual'&&<textarea aria-label="Copy this proposed time" readOnly value={message} onFocus={e=>e.target.select()}/>}
  </div>
  {calendar&&<a className="court-reminder" href={`data:text/calendar;charset=utf-8,${encodeURIComponent(calendar)}`} download={`tennis-${venue.id}.ics`}>
    <Icon name="calendar" size={16}/> Save tentative time & links (.ics)
  </a>}</>;
}

/** The same fresh snapshot powers map pins, the two-day list and Play locally. */
export function LiveCourtTimes({venue,availability,range,plan,forecast}:{venue:Venue;forecast?:CourtForecast;plan:CourtPlan;availability:CourtAvailability;range?:{start:number;end:number}}) {
  const selected=plan.venueId===venue.id?plan.startId:undefined;
  if (!LIVE_TIME_VENUES.includes(venue.id)) return null;
  const {now}=availability;
  const options=courtStarts(venue,availability.slots,Math.max(now,range?.start??0),range?.end??now+2*86400000);
  // If a selected start disappears on refresh, never silently invite someone to a different time.
  const choice=selected?options.find(option=>option.id===selected):options[0];
  const practice=selected&&choice?plan.practice:undefined;
  // Rescheduling an active practice keeps its goal. Drafts still use the new venue and time.
  const choose=(id:string,start:CourtStart)=>plan.choose(id,start,now,practice);
  const outlook=choice && forecastAtStart(forecast,choice.start,now);
  const alternatives=choice?otherTimetables(venues,venue.id,choice,availability.fresh?availability.slots:[],
    Math.max(now,range?.start??0),range?.end??now+2*86400000):[];
  const days=[...new Set(options.map(option=>option.day))];
  const label=(s:CourtStart)=>[s.time,s.setting,`${s.courts} ${s.courts===1?'court':'courts'}`].filter(Boolean).join(' · ');
  if (range && !options.length && !selected) return null;
  return <section className="court-approach live-times" aria-label="Listed court times">
    <span className="court-approach__eyebrow">{range?'PLAN A HIT':'LISTED TIMES · NEXT 2 DAYS'}</span>
    {availability.loading ? <p>Checking Better’s court times…</p>
      : !availability.fresh ? <p>Live times are unavailable. Check the timetable on Better.</p>
      : !options.length ? <p>{selected?'Your time is no longer listed.':'No times listed.'} Check Better for availability and cancellations.</p>
      : <>
        {!choice&&<p role="status">Your time is no longer listed. Choose another start.</p>}
        <select className="tennis-choice" aria-label="Choose a listed time" value={choice?.id??''} onChange={event=>{const option=options.find(s=>s.id===event.target.value);if(option)choose(venue.id,option);}}>
          {!choice&&<option value="" disabled>Choose a new time</option>}
          {options.map(s=><option key={s.id} value={s.id}>{s.day} · {label(s)}</option>)}
        </select>
        {outlook&&<small>Islington at start · {outlook} · <a href="https://open-meteo.com/" target="_blank" rel="noreferrer">Open-Meteo</a></small>}
        {range&&choice&&<button className="plan-time" aria-pressed={!!selected} onClick={()=>selected?plan.clearTime():choose(venue.id,choice)}>
          <Icon name={selected?'check':'calendar'} size={15}/>
          {selected?'Using this time in the hub':'Use this time in the hub'}
        </button>}
        {practice&&<small>{practice}</small>}
        {choice&&<InviteActions practice={practice} now={now} key={choice.id+practice} choice={choice} venue={venue}/>}
        <small>London time. Book separately on Better to secure the court.</small>
        {range&&selected&&choice&&(['play','coaching','gear'] as const).map(kind=>
          <MessageDraft key={kind+venue.id+choice.id+practice} kind={kind} venue={venue} chooseContact={kind!=='play'} initial={courtMessage(kind,venue,choice,practice)}/>
        )}
        {choice&&<details className="compare-day">
          <summary>Other courts on {choice.day}
            {alternatives.some(t=>t.listed)&&<small>{alternatives.some(t=>t.listed?.start===choice.start)?'Same start listed nearby':'Another start within 90 minutes'}</small>}
          </summary>
          <small>Check each timetable on Better for the full day.</small>
          {alternatives.map(({id,name,activity,url,listed})=>
            <div key={url} className="compare-day__option">
              <a href={url} target="_blank" rel="noreferrer">
                <span>{name}{activity&&<small>{activity}</small>}
                  {listed&&<strong>{listed.start===choice.start?'Same start':'Also listed'} · {listed.time}</strong>}
                </span><Icon name="external" size={14}/>
              </a>
              {listed&&range&&<button aria-label={`Switch to ${name} ${activity} at ${listed.time}`} onClick={()=>{
                choose(id,listed);
                requestAnimationFrame(()=>document.querySelector<HTMLSelectElement>('.atlas-local .live-times select')?.focus());
              }}>Use time</button>}
            </div>)}
        </details>}
        {!range && days.map(day=><div key={day} className="live-times__day">
          <strong>{day}</strong>
          <div className="live-times__list">{options.filter(s=>s.day===day).map(s=>
            <button key={s.id} aria-pressed={choice?.id===s.id} aria-label={day+' · '+label(s)} onClick={event=>{
              choose(venue.id,s);
              const field=event.currentTarget.closest('.live-times')?.querySelector('select');
              field?.focus({preventScroll:true});
              field?.closest('.live-times')?.scrollIntoView({block:'start'});
            }}>{s.time}<small>{s.setting&&s.setting+' · '}{s.courts} {s.courts===1?'court':'courts'}</small></button>
          )}</div>
        </div>)}
      </>}
    {availability.fresh && !availability.complete && <p>Partial list. Check Better for other times.</p>}
    {availability.fresh && availability.checked && <small>Better open data (CC BY 4.0) · synced at {time(availability.checked)}</small>}
  </section>;
}
