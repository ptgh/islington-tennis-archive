import { useState } from 'react';
import { Icon } from './Icon';
import { CENTRE_SOURCE, COACHES_CHECKED, coachTel, centreCoaches, centreSessions } from '../data/centre';
export function CentreProgramme({profiles,onCoaching}:{profiles?:{id:string;phone?:string}[];onCoaching?:(id:string)=>void}){
  const [query,setQuery]=useState('');
  const matches=centreCoaches.filter(coach=>`${coach.name} ${coach.specialism}`.toLowerCase().includes(query.toLowerCase().trim()));
  return <section className="centre-programme" aria-label="Islington Tennis Centre coaches and sessions">
    {!profiles&&<h2>Coaches & sessions</h2>}<p>Sessions from Better · Checked 22 September 2026. Times are London local time.</p>
    <details><summary>{centreCoaches.length} registered private coaches</summary><p>Arrange lessons directly. Coach listings and levels checked against Better on {COACHES_CHECKED}.</p><input aria-label="Search centre coaches" placeholder="Name or specialism" value={query} onChange={e=>setQuery(e.target.value)}/><p role="status">{matches.length} {matches.length===1?'coach':'coaches'}</p>{matches.map(coach=>{
      const profile=profiles?.find(provider=>provider.phone===coach.phone);
      return <article key={coach.name}><h3>{coach.name} <small>LTA {coach.level}</small></h3><p>{coach.specialism}</p><a href={coachTel(coach.phone)}>{coach.phone}</a>
        {profile&&onCoaching&&<button className="coaching-link" aria-label={`View profile for ${coach.name}`} onClick={()=>onCoaching(profile.id)}>View profile <Icon name="arrow" size={15}/></button>}
      </article>;
    })}{!matches.length&&<p>No coaches match. Try a name or a different specialism.</p>}</details>
    {centreSessions.map(group=><details key={group.name}><summary>{group.name}</summary><dl>{group.rows.map(([label,time])=><div key={label}><dt>{label}</dt><dd>{time}</dd></div>)}</dl><p>{group.note}</p></details>)}
    <a href="https://betterflow.courseprogress.co.uk/" target="_blank" rel="noreferrer">Find a course on Better <Icon name="external" size={12}/></a>
    <a href={CENTRE_SOURCE} target="_blank" rel="noreferrer">Current programme, prices & booking <Icon name="external" size={12}/></a>
  </section>;
}
