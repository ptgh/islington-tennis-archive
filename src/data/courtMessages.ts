import { courtInvitation, type CourtStart } from './courtInvites.ts';
import { racquets, type RacquetProfile } from './racquets.ts';
import type { Venue } from './venues.ts';
import type { HubService } from './hub.ts';
import { coachTel } from './centre.ts';

export type MessageKind = 'play' | 'coaching' | 'gear';

export const enquiryOptions = {
  play: {
    Singles: 'How about a singles match?',
    Doubles: 'Would you like to play doubles? We’ll need four players.',
    Practice: 'I’d like to practise serves and returns.',
  },
  coaching: {
    'One to one': 'Could we make it a private lesson and work on my technique?',
    Shared: 'Could two of us share the lesson? How much would it be per person?',
    Group: 'Do you have a group at my level? How could I join?',
  },
  gear: {
    Strings: 'Which strings would you recommend for this frame, and why?',
    Tension: 'Could you check the tension against the recommended range for this frame?',
    Turnaround: 'Do you offer same-day stringing? When would I need to drop it off?',
  },
};

export function composeEnquiry(kind:MessageKind, draft:string, detail:string, setup:string) {
  if (!draft.trim()) return '';
  const extra=Object.values(enquiryOptions[kind]).includes(detail) ? detail : '';
  return [draft.trim(), extra, kind==='gear' && setup].filter(Boolean).join('\n\n');
}

export type DraftContact = Pick<HubService,'id'|'kind'|'venueId'|'name'|'email'|'phone'|'registeredCoach'|'restringing'>;

/** The picker and the draft must agree on the venue and the available channel. */
export function contactChannel(kind:MessageKind, venueId:string, service:DraftContact) {
  if (service.kind!==kind) return;
  // Both Haringey parks direct coaching enquiries to Tennis for All.
  const partnerPark=service.id==='tennis-for-all' && (venueId==='finsbury-park'||venueId==='stationers-park');
  if (kind==='coaching' ? (service.venueId!==venueId&&!partnerPark) : !service.restringing) return;
  if (service.email) return 'email';
  if (service.registeredCoach && service.phone && /^07\d{9}$/.test(service.phone.replace(/\s/g,''))) return 'sms';
}

export function providerDraft(kind:MessageKind, venueId:string, message:string, service?:DraftContact) {
  if (!service || !message.trim()) return;
  const channel=contactChannel(kind,venueId,service);
  if (!channel) return;
  const body=encodeURIComponent(message);
  if (channel==='email') {
    const subject=encodeURIComponent(kind==='gear'?'Tennis racquet restring':'Tennis lesson enquiry');
    return {label:'Email '+service.name, url:`mailto:${service.email}?subject=${subject}&body=${body}`};
  }
  if (channel==='sms' && service.phone) {
    return {label:'Text '+service.name, url:`sms:${coachTel(service.phone).slice(4)}?body=${body}`};
  }
}

export function courtMessage(kind: MessageKind, venue: Venue, choice: CourtStart, practice?:string) {
  const focus=practice?'\n\n'+practice:'';
  if (kind === 'play') return courtInvitation(venue, choice)+focus;
  if (kind === 'gear') {
    return `Hi, could you restring my racquet before ${choice.day} at ${choice.time.slice(0,5)} London time? What would it cost and when could I collect it?`;
  }
  const setting = choice.setting ? ` (${choice.setting.toLowerCase()})` : '';
  return `Hi, would you be available for a lesson at ${venue.name}${setting} on ${choice.day}, ${choice.time} London time? What would it cost, and who should book the court? I haven’t booked it yet.${focus}`;
}

// Only equipment fields are offered. Leave the player's identity, level and notes out.
export function stringingDetails(frame: RacquetProfile) {
  const name = racquets.find(r => r.id === frame.racquetId)?.name || frame.otherRacquet.trim();
  return [
    name && `Racquet: ${name}`,
    frame.strings.trim() && `Strings: ${frame.strings.trim()}`,
    frame.tension.trim() && `Tension: ${frame.tension.trim()}`,
  ].filter(Boolean).join('\n');
}
