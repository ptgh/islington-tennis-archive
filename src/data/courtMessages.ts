import { courtInvitation, type CourtStart } from './courtInvites.ts';
import { racquets, type RacquetProfile } from './racquets.ts';
import type { Venue } from './venues.ts';
import type { HubService } from './hub.ts';
import { coachTel } from './centre.ts';

export type MessageKind = 'play' | 'coaching' | 'gear';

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

export function courtMessage(kind: MessageKind, venue: Venue, choice: CourtStart) {
  if (kind === 'play') return courtInvitation(venue, choice);
  if (kind === 'gear') {
    return `Hi, could you restring my racquet before ${choice.day} at ${choice.time.slice(0,5)} London time? What would it cost and when could I collect it?`;
  }
  const setting = choice.setting ? ` (${choice.setting.toLowerCase()})` : '';
  return `Hi, would you be available for a lesson at ${venue.name}${setting} on ${choice.day}, ${choice.time} London time? What would it cost, and who should book the court? I haven’t booked it yet.`;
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
