import { useEffect, useRef, useState } from 'react';
import { CloseButton } from './CloseButton';
import { Icon } from './Icon';
import './MiniTennis.css';

/** App's shared card state still owns the game. The dialog keeps keyboard
 * navigation on the court until the player returns to the map. */
export function MiniTennis({onClose,venueName}:{onClose:()=>void;venueName?:string}) {
  const root=useRef<HTMLDialogElement>(null),frame=useRef<HTMLIFrameElement>(null);
  const [expanded,setExpanded]=useState(false);
  useEffect(()=>{
    const dialog=root.current!,returnFocus=document.activeElement;
    const closeFromGame=(event:MessageEvent)=>{
      if(event.origin===window.location.origin&&event.source===frame.current?.contentWindow&&event.data?.type==='islington-tennis:close-game')onClose();
    };
    dialog.showModal();
    window.addEventListener('message',closeFromGame);
    return()=>{
      window.removeEventListener('message',closeFromGame);
      dialog.close();
      const previous=returnFocus instanceof HTMLElement&&returnFocus!==document.body&&returnFocus.isConnected&&!returnFocus.closest('[inert]')?returnFocus:null;
      // The launcher can lose focus when the map hides, before this effect runs.
      const target=previous??document.querySelector<HTMLButtonElement>('.visit-bar .mini-tennis-launch')
        ??document.querySelector<HTMLButtonElement>('.mini-tennis-footer')
        ??document.querySelector<HTMLButtonElement>('.map-courts__trigger');
      target?.focus({preventScroll:true});
    };
  },[onClose]);
  const sizeLabel=expanded?'Restore court size':'Enlarge court';
  return <dialog ref={root} className={`mini-tennis ${expanded?'is-expanded':''}`} aria-label="Mini tennis"
    onCancel={event=>{event.preventDefault();onClose();}}
    onClick={event=>{if(event.target===event.currentTarget)onClose();}}>
    <header className="mini-tennis__heading">
      <Icon name="ball" size={26}/>
      <div><strong>Mini tennis</strong>{venueName&&<span>{venueName}</span>}</div>
      <button className="mini-tennis__size" onClick={()=>setExpanded(value=>!value)} aria-label={sizeLabel} title={sizeLabel}>
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <path d={expanded?'M9 3v6H3m18 0h-6V3M3 15h6v6m6 0v-6h6':'M3 9V3h6m6 0h6v6m0 6v6h-6m-6 0H3v-6'}/>
        </svg>
        <span>{expanded?'Restore':'Enlarge'}</span>
      </button>
      <CloseButton label="Back to the map" onClick={onClose}/>
    </header>
    <iframe ref={frame} src="/games/tie-break/index.html" title="Play mini tennis" allow="fullscreen" onLoad={()=>frame.current?.contentDocument?.querySelector<HTMLCanvasElement>('canvas')?.focus({preventScroll:true})}/>
  </dialog>;
}
