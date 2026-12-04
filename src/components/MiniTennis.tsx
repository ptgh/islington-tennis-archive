import { useEffect, useRef } from 'react';
import { CloseButton } from './CloseButton';
import './MiniTennis.css';

/** The self-contained pixel game is loaded only while open; unmount owns cleanup. */
export function MiniTennis({onClose}:{onClose:()=>void}) {
  const dialog=useRef<HTMLDialogElement>(null),frame=useRef<HTMLIFrameElement>(null);
  useEffect(()=>{
    const element=dialog.current,returnFocus=document.activeElement;
    element?.showModal();
    element?.querySelector<HTMLButtonElement>('.close-button')?.focus({preventScroll:true});
    const closeFromGame=(event:MessageEvent)=>{
      if(event.origin===window.location.origin&&event.source===frame.current?.contentWindow&&event.data?.type==='islington-tennis:close-game')onClose();
    };
    window.addEventListener('message',closeFromGame);
    return()=>{
      window.removeEventListener('message',closeFromGame);element?.close();
      const target=returnFocus instanceof HTMLElement&&returnFocus!==document.body&&returnFocus.isConnected?returnFocus:document.querySelector<HTMLButtonElement>('.map-courts__trigger');
      target?.focus({preventScroll:true});
    };
  },[onClose]);
  return <dialog ref={dialog} className="mini-tennis" aria-labelledby="mini-tennis-title" onCancel={event=>{event.preventDefault();onClose();}}>
    <header className="mini-tennis__heading"><div><h2 id="mini-tennis-title">Mini tennis</h2><p>A little clay-court escape.</p></div><CloseButton label="Close mini tennis" onClick={onClose}/></header>
    <iframe ref={frame} src="/games/tie-break/index.html" title="Play mini tennis" allow="fullscreen" allowFullScreen/>
  </dialog>;
}
