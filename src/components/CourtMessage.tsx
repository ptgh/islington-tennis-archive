import { useRef, useState } from 'react';
import type { CourtStart } from '../data/courtInvites';
import { composeEnquiry, contactChannel, courtMessage, enquiryOptions, providerDraft, stringingDetails, type DraftContact, type MessageKind } from '../data/courtMessages';
import { bookingDistance, rankedStringers, origins } from '../data/nearbyBookings';
import { hubServices, type HubService } from '../data/hub';
import { parseRacquetProfile, RACQUET_PROFILE_KEY } from '../data/racquets';
import type { Venue } from '../data/venues';
import { Icon } from './Icon';

const titles = { play: 'Invite a player', coaching: 'Ask about a lesson', gear: 'Ask about restringing' };

export function CourtMessage({kind, venue, choice, service, practice}: {practice?:string; kind: MessageKind; venue: Venue; choice: CourtStart; service?:HubService}) {
  return <MessageDraft kind={kind} venue={venue} service={service} initial={courtMessage(kind,venue,choice,practice)}/>;
}

export function MessageDraft({kind,venue,service,initial,chooseContact=false}:{kind:MessageKind;venue:Pick<Venue,'id'>;service?:DraftContact;initial:string;chooseContact?:boolean}) {
  const [draft, setDraft] = useState(initial);
  const [status, setStatus] = useState('');
  const [setup, setSetup] = useState('');
  const [manual, setManual] = useState(false);
  const field = useRef<HTMLTextAreaElement>(null);
  const [detail,setDetail] = useState('');
  const message = composeEnquiry(kind,draft,detail,setup);
  const [recipient,setRecipient]=useState('');
  const contacts=chooseContact ? hubServices.filter(s=>contactChannel(kind,venue.id,s)) : [];
  const selected=contacts.find(s=>s.id===recipient);
  const direct=providerDraft(kind,venue.id,message,service??selected);
  const origin=chooseContact&&kind==='gear'&&origins.find(o=>o.id===venue.id);
  const distances=new Map(origin?rankedStringers(origin).map(s=>[s.id,s.metres]):[]);
  if(origin)contacts.sort((a,b)=>(distances.get(a.id)??Number.MAX_SAFE_INTEGER)-(distances.get(b.id)??Number.MAX_SAFE_INTEGER));

  function toggleSetup() {
    setStatus('');
    if (setup) { setSetup(''); return; }
    try {
      const details = stringingDetails(parseRacquetProfile(localStorage.getItem(RACQUET_PROFILE_KEY)));
      if (details) setSetup(details);
      else setStatus('Save your racquet or strings in My frame first.');
    } catch { setStatus('Saved equipment is unavailable. Enter your setup above.'); }
  }

  async function copy() {
    try {
      await navigator.clipboard.writeText(message);
      setStatus('Message copied');
    } catch {
      setManual(true);
      setStatus('Select and copy the text below.');
      requestAnimationFrame(() => field.current?.select());
    }
  }

  async function share() {
    try {
      setStatus('');
      await navigator.share({text: message});
    } catch (error) {
      if (!(error instanceof DOMException && error.name === 'AbortError')) setStatus('Sharing unavailable. Copy the message instead.');
    }
  }

  return <details className="court-message" data-kind={kind}>
    <summary><Icon name={kind==='gear'?'bag':kind==='play'?'people':'ball'} size={16}/>{titles[kind]}</summary>
    {contacts.length>0&&<select className="tennis-choice" aria-label={kind==='gear'?'Choose a stringer':'Choose a coach'}
      value={recipient} onChange={e=>{setRecipient(e.target.value);setStatus('');}}>
      <option value="">{kind==='gear'?'Choose a stringer':'Choose a coach'} (optional)</option>
      {contacts.map(s=><option key={s.id} value={s.id}>{s.name}{distances.has(s.id)?' · '+bookingDistance(distances.get(s.id)!)+' from court':''}</option>)}
    </select>}
    {selected&&<div className="court-invite">
      <a href={selected.url} target="_blank" rel="noreferrer">{selected.actionLabel} <Icon name="external" size={14}/></a>
    </div>}
    <textarea aria-label="Message preview" value={draft} rows={5} onChange={e=>{setDraft(e.target.value);setStatus('');}}/>
    <div className="court-message__choices" role="group" aria-label="Add a detail to the message">
      {Object.entries(enquiryOptions[kind]).map(([label,line])=>
        <button type="button" key={label} aria-pressed={detail===line}
          onClick={()=>{setDetail(detail===line?'':line);setStatus('');setManual(false);}}>{label}</button>
      )}
    </div>
    {detail&&<p className="court-message__setup">{detail}</p>}
    {kind==='gear'&&<>
      <button className="text-button" aria-pressed={!!setup} onClick={toggleSetup}>{setup?'Remove equipment details':'Add equipment from My frame'}</button>
      {setup&&<p className="court-message__setup">{setup}</p>}
    </>}
    <div className="court-invite">
      {direct&&<a href={direct.url}>{direct.label} <Icon name="external" size={14}/></a>}
      <button disabled={!draft.trim()} onClick={copy}>Copy message</button>
      {typeof navigator.share==='function'&&<button disabled={!draft.trim()} onClick={share}>Share…</button>}
    </div>
    <small role="status">{status || (direct?'Review the draft in your app before sending. The court still needs booking.':'Choose who receives this message. The court still needs booking.')}</small>
    {manual&&<textarea ref={field} readOnly aria-label="Copy this message" rows={4} value={message} onFocus={e=>e.target.select()}/>}
  </details>;
}
