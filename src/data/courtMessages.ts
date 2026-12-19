import { courtInvitation, type CourtStart } from './courtInvites.ts';
import { racquets, type RacquetProfile } from './racquets.ts';
import type { Venue } from './venues.ts';

export type MessageKind = 'play' | 'coaching' | 'gear';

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
