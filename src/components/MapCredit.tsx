import { useEffect, useState } from 'react';
import { Icon } from './Icon';

/** Show the licence on arrival, then keep it in the corner even on small maps. */
export function MapCredit({className}:{className:string}) {
  const [compact,setCompact]=useState(false);
  useEffect(()=>{
    const timer=window.setTimeout(()=>setCompact(true),7000);
    return ()=>window.clearTimeout(timer);
  },[]);
  return <a className={className} data-compact={compact} href="https://www.openstreetmap.org/copyright"
    target="_blank" rel="noreferrer" aria-label="© OpenStreetMap contributors · Map licence" title="© OpenStreetMap contributors">
    <Icon name="info" size={13}/><span>© OpenStreetMap</span>
  </a>;
}
