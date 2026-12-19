import { useState } from 'react';
import { startsByTime, timetableForDay, type CourtStart } from '../data/courtInvites';
import { bookableVenues } from '../data/venues';
import { LIVE_TIME_VENUES, type CourtAvailability } from './useCourtAvailability';
import { forecastAtStart, type CourtForecast } from '../data/weather';
import { Icon } from './Icon';
import './CompareStarts.css';

type Props = {
  availability:CourtAvailability;
  forecast?:CourtForecast;
  onChoose:(id:string,choice:CourtStart)=>void;
  fromMap?:boolean;
};

const liveVenues=bookableVenues.filter(v=>LIVE_TIME_VENUES.includes(v.id));

export function CompareStarts(props:Props) {
  const [open,setOpen]=useState(false);
  return <details className="compare-starts" onToggle={e=>setOpen(e.currentTarget.open)}>
    <summary><Icon name="clock" size={17}/>Compare court times</summary>
    {open&&<StartOptions {...props}/>}
  </details>;
}

function StartOptions({availability,forecast,onChoose,fromMap}:Props) {
  const [setting,setSetting]=useState<CourtStart['setting']>('');
  const [picked,setPicked]=useState<number>();
  const {now,start,end,slots,fresh,loading,complete}=availability;
  const from=Math.max(now,start);
  const groups=startsByTime(liveVenues,fresh?slots:[],from,end,setting);
  // Retain the visitor’s time if they change setting. Never replace a vanished start.
  const current=picked===undefined?groups[0]:groups.find(group=>group.start===picked);
  const outlook=current&&forecastAtStart(forecast,current.start,now);
  const status=loading?'Checking Better…':!fresh?'Listed times unavailable.':!groups.length?'No matching starts listed.':
    !current?'This time isn’t listed for these courts. Choose another start.':!complete?'Partial list from Better.':'';
  const day=picked&&picked>=from&&picked<end?picked:from;
  return <>
    <div className="start-settings" role="group" aria-label="Compare by court setting">
      {(['','Indoor','Outdoor'] as const).map(value=><button key={value} aria-pressed={setting===value}
        onClick={()=>setSetting(value)}>{value||'Any court'}</button>)}
    </div>
    {groups.length>0&&<select className="tennis-choice" aria-label="Compare a London start" value={current?.start??''}
      onChange={e=>setPicked(Number(e.target.value))}>
      {!current&&<option disabled value="">Choose a start</option>}
      {groups.map(g=><option value={g.start} key={g.start}>{g.day} · {g.time} · {g.options.length===1?'1 option':g.options.length+' options'}</option>)}
    </select>}
    <div aria-live="polite">
      {status&&<small>{status}</small>}
      {outlook&&<small>Islington · {outlook} · <a href="https://open-meteo.com/" target="_blank" rel="noreferrer">Open-Meteo</a></small>}
      {current?.options.map(({venue,choice})=>
        <button key={venue.id+choice.id} className="start-option" aria-haspopup={fromMap?'dialog':undefined} onClick={()=>onChoose(venue.id,choice)}>
          <span>{venue.name}<small>{[choice.setting||(venue.setting==='Outdoors'?'Outdoor':''),choice.time,choice.courts===1?'1 court':choice.courts+' courts'].filter(Boolean).join(' · ')}</small></span>
          <Icon name="arrow" size={16}/>
        </button>)}
    </div>
    {!loading&&!current&&liveVenues.map(v=>{
      const activity=v.timetables?.find(t=>t.label===setting+' courts');
      if(setting==='Indoor'&&v.setting==='Outdoors')return null;
      return <a className="start-option" key={v.id} target="_blank" rel="noreferrer" href={timetableForDay(activity?.url??v.bookingUrl??v.actionUrl,day)}>
        {v.name}{activity?' · '+setting:''} <Icon name="external" size={14}/>
      </a>;
    })}
    <small>London time · Better open data (CC BY 4.0). Check availability and book on Better.</small>
  </>;
}
