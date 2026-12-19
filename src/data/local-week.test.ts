import test from 'node:test';
import assert from 'node:assert/strict';
import { localWeek, weeklyLinks } from './localWeek.ts';
import { venues } from './venues.ts';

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
  assert.equal(weeklyLinks(venues,week[2]).sessions.length,2);
  assert.equal(weeklyLinks(centre,week[2]).sessions.length,1);
  assert.ok(weeklyLinks(venues,week[6]).sessions.some(s=>s.url.includes('weekend-mix-ins')));
});
