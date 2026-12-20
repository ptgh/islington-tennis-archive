import test from 'node:test';
import assert from 'node:assert/strict';
import { bookingTerms, matchesBooking, nextListedStart, origins, rankBookings } from './nearbyBookings.ts';
import { bookableVenues } from './venues.ts';
import { parkGuides } from './parkGuides.ts';

test('every rally can find public bookings, including sites with no booking link',()=>{
  const ids=[...bookableVenues,...parkGuides].map(v=>v.id).sort();
  assert.equal(origins.length,25);
  assert.equal(ids.length,12);
  for(const origin of origins){
    const rows=rankBookings(origin,'all');
    assert.deepEqual(rows.map(r=>r.id).sort(),ids);
    assert.ok(rows.every((r,i)=>i===0||r.metres>=rows[i-1].metres));
    assert.equal(rows[0].metres===0,ids.includes(origin.id));
  }
  const nearest=rankBookings(origins.find(o=>o.id==='channing-school')!,'all')[0];
  assert.equal(nearest.id,'waterlow-park');
  assert.ok(nearest.metres>140&&nearest.metres<160);
});

test('local filters exclude off-site hire, player directories and coaching directories',()=>{
  const from=origins.find(o=>o.id==='clissold-park')!;
  assert.deepEqual(rankBookings(from,'hire').map(d=>d.id),['clissold-park','islington-tennis-centre','regents-park']);
  assert.match(bookingTerms('regents-park'),/Racquet hire.*racket hire/);
  assert.doesNotMatch(bookingTerms('aske-gardens'),/hire/);
  assert.equal(bookingTerms('channing-school'),'');
  const groups=rankBookings(from,'social').map(d=>d.id);
  assert.ok(groups.includes('highbury-fields')&&groups.includes('regents-park'));
  assert.ok(!groups.includes('aske-gardens')&&!groups.includes('golden-lane'));
  const lessons=rankBookings(from,'lessons').map(d=>d.id);
  assert.ok(lessons.includes('aske-gardens')&&!lessons.includes('golden-lane'));
});

test('rally filters and distance results include exactly the same sites',()=>{
  for(const key of ['all','social','lessons','hire'] as const){
    const ids=rankBookings(origins[0],key).map(r=>r.id).sort();
    assert.deepEqual(origins.filter(o=>matchesBooking(o.id,key)).map(o=>o.id).sort(),ids);
    assert.equal(matchesBooking('unknown',key),false);
  }
});

test('distance only offers fresh Better starts in the next 48 hours',()=>{
  const id='islington-tennis-centre',now=Date.parse('2027-05-02T13:00Z');
  const slot=(hours:number,uses=1)=>({venue_id:id,court_name:'Indoor Court 1',
    remaining_uses:uses,start_at:new Date(now+hours*3600000).toISOString()});
  const times={now,fresh:true,slots:[slot(-1),slot(2,0),slot(48),slot(35),slot(26)]};
  const choice=nextListedStart(id,times)!;
  assert.equal(choice.start,now+26*3600000);
  assert.equal(choice.setting,'Indoor');
  assert.match(choice.url,/2027-05-03\/by-time$/);
  assert.equal(nextListedStart(id,{...times,fresh:false}),undefined);
  assert.equal(nextListedStart(id,{...times,slots:times.slots.slice(0,3)}),undefined);
  assert.equal(nextListedStart('unknown',times),undefined);
  assert.equal(nextListedStart('regents-park',times),undefined);
});
