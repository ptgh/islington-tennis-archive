import test from 'node:test';
import assert from 'node:assert/strict';
import { courtInvitation, courtStarts, timetableForDay } from './courtInvites.ts';
import { venues } from './venues.ts';

const centre=venues.find(v=>v.id==='islington-tennis-centre')!;
const fields=venues.find(v=>v.id==='highbury-fields')!;
const start=Date.parse('2027-06-02T08:00:00Z');
const slot=(name:string,id=centre.id,time=start,uses=1)=>({
  start_at:new Date(time).toISOString(),venue_id:id,court_name:name,remaining_uses:uses,
});

test('the same time can have distinct indoor and outdoor timetables, with each court counted once',()=>{
  const choices=courtStarts(centre,[
    slot('Outdoor Court 1'),slot('Indoor Court 2'),slot('Indoor Court 1'),slot('Indoor Court 2'),
    slot('Indoor Court 3',centre.id,start,0),slot('Court 1',fields.id),slot('Indoor Court 1',centre.id,start-1),
    slot('Indoor Court 2',centre.id,start+60000),
  ],start,start+60000);
  assert.deepEqual(choices.map(c=>[c.time,c.setting,c.courts]),[['09:00','Indoor',2],['09:00','Outdoor',1]]);
  assert.match(choices[0].url,/tennis-court-indoor\/2027-06-02\/by-time$/);
  assert.match(choices[1].url,/tennis-court-outdoor\/2027-06-02\/by-time$/);
  const invite=courtInvitation(centre,choices[1]);
  assert.ok(invite.includes('Islington Tennis Centre (outdoor)'));
  assert.ok(invite.includes('09:00 London time'));
  assert.ok(invite.includes('still need to book'));
  assert.ok(invite.endsWith(choices[1].url));
});

test('date links follow London daylight saving and unknown activities keep the operator chooser',()=>{
  const summer=Date.parse('2027-06-02T23:15:00Z');
  assert.equal(timetableForDay(fields.bookingUrl!,summer),fields.bookingUrl+'/2027-06-03/by-time');
  assert.equal(timetableForDay('https://example.org/',start),'https://example.org/');
  const [fallback]=courtStarts(centre,[slot('Court 5')],start,start+1000);
  assert.equal(fallback.url,centre.bookingUrl);
  assert.deepEqual(courtStarts(centre,[],start,start+1000),[]);
});
