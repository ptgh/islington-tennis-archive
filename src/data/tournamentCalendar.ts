import type { ParkGuide, nextParkRelease } from './parkGuides.ts';
import type { CourtStart } from './courtInvites.ts';
import type { Venue } from './venues.ts';
import { sessionInstant, type Tournament } from './tennisAtlas.ts';

const escapeText = (value: string) => value.replace(/\\/g, '\\\\').replace(/\r\n|\r|\n/g, '\\n').replace(/;/g, '\\;').replace(/,/g, '\\,');

/** Fold UTF-8 content lines without splitting a character (RFC 5545). */
function foldLine(value: string): string {
  const encoder = new TextEncoder();
  let result = '', bytes = 0;
  for (const character of value) {
    const length = encoder.encode(character).length;
    if (bytes + length > 75) { result += '\r\n '; bytes = 1; }
    result += character; bytes += length;
  }
  return result;
}

/** Export a saved, all-day copy of published tournament dates, never match times. */
export function tournamentCalendar(selection: Tournament | Tournament[], now = new Date()): string | null {
  const events = Array.isArray(selection) ? selection : [selection];
  const entries = events.flatMap(event => calendarEntry(event, now) ?? []);
  if (!entries.length) return null;
  return [
    'BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Islington Tennis//Tournament diary//EN',
    'CALSCALE:GREGORIAN', ...entries, 'END:VCALENDAR',
  ].map(foldLine).join('\r\n') + '\r\n';
}

function calendarEntry(event: Tournament, now: Date): string[] | null {
  if (event.status !== 'published' || !event.start || !event.end) return null;
  const validDate = (date: string) => /^\d{4}-\d{2}-\d{2}$/.test(date) &&
    Number.isFinite(Date.parse(date)) && new Date(date).toISOString().slice(0, 10) === date;
  if (!validDate(event.start) || !validDate(event.end) || event.start > event.end) return null;
  // DATE ends are exclusive. UTC arithmetic preserves the organiser's calendar
  // dates across timezones, daylight-saving changes and year boundaries.
  const end = new Date(Date.parse(event.end) + 86400000).toISOString().slice(0, 10);
  const date = (value: string) => value.replace(/-/g, '');
  return [
    'BEGIN:VEVENT',
    `UID:${encodeURIComponent(event.id)}@court-visions-archive.lovable.app`,
    `DTSTAMP:${now.toISOString().replace(/[-:]/g, '').replace(/\.\d{3}Z$/, 'Z')}`,
    `DTSTART;VALUE=DATE:${date(event.start)}`, `DTEND;VALUE=DATE:${date(end)}`,
    `SUMMARY:${escapeText(event.name)}`,
    `LOCATION:${escapeText(`${event.venue}, ${event.city}, ${event.country}`)}`,
    `DESCRIPTION:${escapeText(`${event.dateNote}\nTournament dates only; check the official site for session times.\nDate source: ${event.source}\nSaved copy from Islington Tennis; does not update automatically.`)}`,
    `URL:${event.url}`, 'TRANSP:TRANSPARENT', 'END:VEVENT',
  ];
}

const utc=(date:Date)=>date.toISOString().replace(/[-:]/g,'').replace(/\.\d{3}Z$/, 'Z');

export function parkReleaseCalendar(park:ParkGuide,release:NonNullable<ReturnType<typeof nextParkRelease>>,now:number) {
  const stamp=utc(new Date(release.instant));
  const title=escapeText(`Check ${park.name} courts for ${release.playDay}`);
  return [
    'BEGIN:VCALENDAR','VERSION:2.0','PRODID:-//Islington Tennis//Court release//EN','BEGIN:VEVENT',
    `UID:release-${park.id}-${stamp}@court-visions-archive.lovable.app`,
    `DTSTAMP:${utc(new Date(now))}`, `DTSTART:${stamp}`, `SUMMARY:${title}`,
    `DESCRIPTION:${escapeText(park.operator+' usually releases courts at '+release.time+' London time. Check availability and book directly.\n'+park.booking)}`,
    `URL:${park.booking}`, 'TRANSP:TRANSPARENT',
    'BEGIN:VALARM','ACTION:DISPLAY',release.alertMinutes?`TRIGGER:-PT${release.alertMinutes}M`:'TRIGGER:PT0S',`DESCRIPTION:${title}`,
    'END:VALARM','END:VEVENT','END:VCALENDAR',
  ].map(foldLine).join('\r\n')+'\r\n';
}

/** An individual session entered by the visitor. Keep it distinct from the all-day diary. */
export function sessionCalendar(event:Tournament, day:string, time:string, now=new Date()) {
  const start=sessionInstant(event,day,time);
  if(event.status!=='published'||start===null||start<=now.getTime())return null;
  const stamp=utc(new Date(start));
  return [
    'BEGIN:VCALENDAR','VERSION:2.0','PRODID:-//Islington Tennis//Session reminder//EN','BEGIN:VEVENT',
    `UID:session-${event.id}-${stamp}@court-visions-archive.lovable.app`,
    `DTSTAMP:${utc(now)}`, `DTSTART:${stamp}`,
    `SUMMARY:${escapeText(event.name)}`,
    `LOCATION:${escapeText(event.venue+', '+event.city)}`,
    `DESCRIPTION:${escapeText(time+' in '+event.city+'. Check the official order of play for changes.')}`,
    `URL:${event.url}`, 'TRANSP:TRANSPARENT',
    'BEGIN:VALARM','ACTION:DISPLAY','TRIGGER:-PT15M',`DESCRIPTION:${escapeText(event.name)}`,
    'END:VALARM','END:VEVENT','END:VCALENDAR',
  ].map(foldLine).join('\r\n')+'\r\n';
}

/** A suggestion only. UTC timestamps keep the London slot intact across time zones. */
export function courtCalendar(venue: Pick<Venue,'id'|'name'|'address'>,
  choice: Pick<CourtStart,'id'|'start'|'end'|'setting'|'url'>, now: Date, operator?:string, notes?:string): string | null {
  if (!choice.end || !Number.isFinite(choice.end) || !Number.isFinite(choice.start) ||
      choice.start <= now.getTime() || choice.end <= choice.start) return null;
  const utc = (ms: number) => new Date(ms).toISOString().replace(/[-:]/g, '').replace(/\.\d{3}Z$/, 'Z');
  const setting = choice.setting ? ` (${choice.setting.toLowerCase()})` : '';
  return [
    'BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Islington Tennis//Play locally//EN',
    'CALSCALE:GREGORIAN', 'BEGIN:VEVENT',
    `UID:hit-${encodeURIComponent(venue.id)}-${encodeURIComponent(choice.id)}@court-visions-archive.lovable.app`,
    `DTSTAMP:${utc(now.getTime())}`, `DTSTART:${utc(choice.start)}`, `DTEND:${utc(choice.end)}`,
    `SUMMARY:${escapeText('Proposed tennis at '+venue.name+setting)}`,
    `LOCATION:${escapeText(venue.name+', '+venue.address)}`,
    `DESCRIPTION:${escapeText('Court still to book. Check availability and book '+(operator?'with '+operator:'on Better')+'.\n'+choice.url+(notes?'\n\n'+notes:''))}`,
    `URL:${choice.url}`, 'STATUS:TENTATIVE', 'TRANSP:TRANSPARENT', 'END:VEVENT', 'END:VCALENDAR',
  ].map(foldLine).join('\r\n') + '\r\n';
}
