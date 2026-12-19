import { useRef, useState } from 'react';
import type { CourtStart } from '../data/courtInvites';
import { courtMessage, stringingDetails, type MessageKind } from '../data/courtMessages';
import { parseRacquetProfile, RACQUET_PROFILE_KEY } from '../data/racquets';
import type { Venue } from '../data/venues';
import { Icon } from './Icon';

const titles = { play: 'Invite a player', coaching: 'Ask about a lesson', gear: 'Ask about restringing' };

export function CourtMessage({kind, venue, choice}: {kind: MessageKind; venue: Venue; choice: CourtStart}) {
  const [draft, setDraft] = useState(() => courtMessage(kind, venue, choice));
  const [status, setStatus] = useState('');
  const [setup, setSetup] = useState('');
  const [manual, setManual] = useState(false);
  const field = useRef<HTMLTextAreaElement>(null);
  const message = draft.trim() + (setup ? '\n\n' + setup : '');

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

  return <details className="court-message">
    <summary><Icon name={kind==='gear'?'bag':kind==='play'?'people':'ball'} size={16}/>{titles[kind]}</summary>
    <textarea aria-label="Message preview" value={draft} rows={5} onChange={e=>{setDraft(e.target.value);setStatus('');}}/>
    {kind==='gear'&&<>
      <button className="text-button" aria-pressed={!!setup} onClick={toggleSetup}>{setup?'Remove equipment details':'Add equipment from My frame'}</button>
      {setup&&<p className="court-message__setup">{setup}</p>}
    </>}
    <div className="court-invite">
      <button disabled={!draft.trim()} onClick={copy}>Copy message</button>
      {typeof navigator.share==='function'&&<button disabled={!draft.trim()} onClick={share}>Share…</button>}
    </div>
    <small role="status">{status || 'Choose who receives this message. The court still needs booking.'}</small>
    {manual&&<textarea ref={field} readOnly aria-label="Copy this message" rows={4} value={message} onFocus={e=>e.target.select()}/>}
  </details>;
}
