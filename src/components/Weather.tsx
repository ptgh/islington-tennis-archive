import { CloseButton } from './CloseButton';
import { SelectField } from './SelectField';
import { Icon } from './Icon';
import {useEffect,useRef,useState} from 'react';
import {bookableVenues} from '../data/venues';
import {timetableForDay} from '../data/courtInvites';
import type {WeatherSceneKind} from '../scene/createWeather';
import {fetchForecast,weatherKind,weatherLabel,type ForecastHour,type CourtForecast} from '../data/weather';
const indoor=bookableVenues.find(v=>v.id==='islington-tennis-centre')?.timetables?.find(t=>t.label==='Indoor courts');
const hourLabel=(time:number)=>new Intl.DateTimeFormat('en-GB',{weekday:'short',hour:'2-digit',minute:'2-digit',timeZone:'Europe/London'}).format(time);
export function Weather({onWeather,onForecast,open,onOpenChange:setOpen}:{onForecast:(snapshot:CourtForecast|undefined)=>void;onWeather:(kind:WeatherSceneKind,windMph?:number)=>void;open:boolean;onOpenChange:(open:boolean)=>void}){
  const trigger=useRef<HTMLButtonElement>(null);
  const [hours,setHours]=useState<ForecastHour[]>([]),[status,setStatus]=useState(''),[refresh,setRefresh]=useState(0),[selected,setSelected]=useState(0),[effects,setEffects]=useState(true),[demo,setDemo]=useState<'rain'|'snow'|false>(false),[fetched,setFetched]=useState(0);
  useEffect(()=>{
    const controller=new AbortController();let alive=true
    const timeout=setTimeout(()=>controller.abort(),24000)
    setStatus('Loading forecast…')
    fetchForecast(controller.signal).then(rows=>{
      if(!alive)return
      const fetchedAt=Date.now()
      onForecast({hours:rows,fetchedAt})
      setHours(rows);setSelected(0);setFetched(fetchedAt);setStatus('')
      try{localStorage.setItem('islington-tennis:forecast',JSON.stringify({hours:rows,fetchedAt}))}catch{/* Forecast works without storage. */}
    }).catch(()=>{
      if(!alive)return
      let cached:ForecastHour[]=[];let fetchedAt=0
      try{
        const value=JSON.parse(localStorage.getItem('islington-tennis:forecast')??'null')
        if(value&&Date.now()-value.fetchedAt>=0&&Date.now()-value.fetchedAt<3*3600000&&Array.isArray(value.hours)){
          cached=value.hours.filter((h:ForecastHour)=>h&&['time','temperature','rain','wind','code'].every(key=>typeof h[key as keyof ForecastHour]==='number'&&Number.isFinite(h[key as keyof ForecastHour]))&&h.time>=Date.now()-3600000)
          fetchedAt=value.fetchedAt
        }
      }catch{/* No usable saved forecast. */}
      onForecast(undefined)
      setHours(cached);setSelected(0);setFetched(cached.length?fetchedAt:0)
      setStatus(cached.length?'Live refresh unavailable · Showing the last saved forecast.':'Forecast unavailable. Check your connection and refresh to try again.')
    }).finally(()=>clearTimeout(timeout))
    return()=>{alive=false;controller.abort();clearTimeout(timeout)}
  },[refresh,onForecast])
  useEffect(()=>{
    const update=()=>{if(!document.hidden)setRefresh(value=>value+1);};
    const timer=window.setInterval(update,15*60*1000);
    document.addEventListener('visibilitychange',update);
    return()=>{window.clearInterval(timer);document.removeEventListener('visibilitychange',update);};
  },[]);
  const hour=hours[selected],kind=demo||(hour?weatherKind(hour.code):'clear');
  const show=!!demo||(effects&&!!hour);
  useEffect(()=>{onWeather(show?kind:'clear',show&&!demo?hour?.wind:undefined);},[show,kind,hour?.wind,demo,onWeather]);
  return <>
    <div className="weather-widget"><div className="weather-actions"><button ref={trigger} className="pill" aria-expanded={open} aria-controls="weather-panel" onClick={()=>setOpen(!open)}><Icon name="cloud" size={17}/><span>Forecast</span></button></div>
    {open&&<section id="weather-panel" className="weather-panel" aria-label="Islington weather forecast"><div className="weather-heading"><h2>Court weather</h2><CloseButton label="Close weather" onClick={()=>{setOpen(false);trigger.current?.focus({preventScroll:true});}}/></div><p>Islington area · Next 48 hours</p><p role="status">{status}</p>
    {hour&&<><SelectField label="Forecast time" value={String(selected)} onChange={value=>{setSelected(Number(value));setDemo(false);}} options={hours.map((h,i)=>({value:String(i),label:(i===0&&h.time<=Date.now()?'Now · ':'')+hourLabel(h.time)}))}/><strong>{Math.round(hour.temperature)}°C · {weatherLabel(hour.code)}</strong><dl><div><dt>Chance of precipitation</dt><dd>{hour.rain}%</dd></div><div><dt>Wind</dt><dd>{Math.round(hour.wind)} mph</dd></div></dl><label className="weather-check"><input type="checkbox" checked={effects} onChange={e=>{setEffects(e.target.checked);setDemo(false);}}/> Show forecast on map</label></>}
    <div className="forecast-actions">
      {(['rain','snow'] as const).map(mode=><button key={mode} className="text-button" aria-pressed={demo===mode} onClick={()=>setDemo(demo===mode?false:mode)}>
        {demo===mode?`Stop ${mode} preview`:`Preview ${mode}`}
      </button>)}
      <button className="text-button" onClick={()=>setRefresh(refresh+1)}>Refresh forecast</button>
      {indoor&&<a className="text-button" target="_blank" rel="noreferrer" href={hour?timetableForDay(indoor.url,hour.time):indoor.url}>
        Islington indoor courts{hour?' · '+new Date(hour.time).toLocaleDateString('en-GB',{weekday:'short',day:'numeric',month:'short',timeZone:'Europe/London'}):''} <Icon name="external" size={14}/>
      </a>}
    </div>
    <p>Previews are illustrative. Check the court surface before play.</p><p><a className="weather-source" href="https://open-meteo.com/" target="_blank" rel="noreferrer">Weather by Open-Meteo <Icon name="external" size={12}/></a>{fetched?` · Fetched ${hourLabel(fetched)}`:''}</p></section>}
    </div>
  </>;
}
