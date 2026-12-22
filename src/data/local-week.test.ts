import test from 'node:test';
import assert from 'node:assert/strict';
import { localWeek, plannedDay, proposedHour, weeklyLinks } from './localWeek.ts';
import { venues } from './venues.ts';

test('a listed time suggests its London day only for a drill at the same venue',()=>{
  const venueId='highbury-fields';
  const plan={venueId,chosen:{start:Date.parse('2027-06-07T23:30Z')}};
  assert.deepEqual(plannedDay(venueId,plan),{stamp:Date.parse('2027-06-08T12:00Z')});
  assert.equal(plannedDay('spa-fields',plan),undefined);
  assert.equal(plannedDay(venueId,{venueId}),undefined);
});

test('London dates and provider links survive the two clock changes',()=>{
  for(const [instant,first] of [['2027-03-27T23:30Z','2027-03-27'],['2027-10-30T23:30Z','2027-10-31']]){
    const week=localWeek(Date.parse(instant));
    assert.equal(new Set(week.map(d=>d.label)).size,7);
    const {hire}=weeklyLinks(venues,week[0]);
    assert.equal(hire.length,5);
    assert.ok(hire.every(h=>h.url.endsWith('/'+first+'/by-time')));
  }
});

test('weekly sessions respect the venue and hand off to the correct activity',()=>{
  const week=localWeek(Date.parse('2027-01-11T11:00Z'));
  const centre=venues.filter(v=>v.id==='islington-tennis-centre');
  const monday=weeklyLinks(centre,week[0]);
  assert.equal(monday.hire.length,2);
  assert.match(monday.sessions[0].name,/50\+/);
  assert.ok(monday.sessions[0].url.endsWith('/tennis-social/2027-01-11/by-time'));
  const thursday=weeklyLinks(centre,week[3]);
  assert.ok(thursday.sessions[0].url.endsWith('/tennis-drop-in/2027-01-14/by-time'));
  assert.match(thursday.sessions[0].detail,/13:30–15:00/);
  assert.equal(thursday.sessions[0].kind,'lessons');
  assert.match(thursday.sessions[0].when,/13:30–15:00/);
  const wednesday=weeklyLinks(venues,week[2]).sessions;
  assert.deepEqual(wednesday.map(s=>s.venueId).sort(),['islington-tennis-centre','rosemary-gardens']);
  assert.ok(wednesday.every(s=>s.kind==='social'));
  assert.equal(weeklyLinks(venues,week[2]).sessions.length,2);
  assert.equal(weeklyLinks(centre,week[2]).sessions.length,1);
  assert.ok(weeklyLinks(venues,week[6]).sessions.some(s=>s.url.includes('weekend-mix-ins')));
});

test('a suggested London hour leads to the correct dated court timetable without claiming a vacancy',()=>{
  const now=Date.parse('2027-06-12T18:00:00Z');
  const days=localWeek(now);
  const centre=venues.find(v=>v.id==='islington-tennis-centre')!;
  const park=venues.find(v=>v.id==='rosemary-gardens')!;
  const indoor=proposedHour(centre,days[1].stamp,'10:30','Indoor',now)!;
  assert.equal(indoor.start,Date.parse('2027-06-13T09:30:00Z'));
  assert.equal(indoor.end-indoor.start,3600000);
  assert.match(indoor.url,/tennis-court-indoor\/2027-06-13\/by-time$/);
  assert.match(proposedHour(centre,days[1].stamp,'10:30','Outdoor',now)!.url,/tennis-court-outdoor\/2027-06-13\/by-time$/);
  const atPark=proposedHour(park,days[1].stamp,'10:30','Indoor',now)!;
  assert.equal(atPark.setting,'Outdoor');
  assert.match(atPark.url,/rosemary-gardens-tennis\/2027-06-13\/by-time$/);
  for(const time of ['18:00','19:00','23:15','bad'])assert.equal(proposedHour(park,days[0].stamp,time,'Outdoor',now),null);
  assert.equal(proposedHour(centre,Date.parse('2027-10-31T12:00Z'),'01:30','Indoor',now),null);
});
