import test from 'node:test';
import assert from 'node:assert/strict';
import { bookingTerms, origins, rankBookings } from './nearbyBookings.ts';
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
