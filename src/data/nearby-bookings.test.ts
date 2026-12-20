import test from 'node:test';
import assert from 'node:assert/strict';
import { bookingShortcuts, bookingTerms, matchesBooking, nextListedStart, origins, rankBookings } from './nearbyBookings.ts';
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

test('distance shortcuts match each venue, its services and its supported booking dates',()=>{
  const stamp=Date.parse('2027-03-28T12:00Z');
  for(const row of rankBookings(origins[0],'all')){
    const links=bookingShortcuts(row.id,'all',stamp)!;
    assert.match(links.service.url!,/^https:\/\/www\.spintennisapp\.com\/court\//);
    assert.equal(links.courts.length,row.id==='islington-tennis-centre'?2:1);
    for(const {url} of links.courts){
      if(row.operator==='Better'||row.id==='regents-park')assert.match(url,/\/2027-03-28\/by-time$/);
      else assert.equal(url,parkGuides.find(p=>p.id===row.id)!.booking);
    }
    for(const key of ['social','lessons','hire'] as const){
      const service=bookingShortcuts(row.id,key)?.service;
      assert.equal(!!service,row[key]);
      if(service)assert.ok(service.url?.startsWith('https://')||service.hub);
    }
  }
  assert.equal(bookingShortcuts('unknown','all'),undefined);
  assert.equal(bookingShortcuts('islington-tennis-centre','hire')?.service.hub,'hire');
  assert.equal(bookingShortcuts('highbury-fields','social')?.service.hub,'play');
  assert.equal(bookingShortcuts('rosemary-gardens','lessons')?.service.hub,'coaching');
});

test('a selected London day respects both clock changes, freshness and the 48-hour limit',()=>{
  const id='islington-tennis-centre';
  for(const [day,first,last,next] of [
    ['2027-03-28','2027-03-28T00:00Z','2027-03-28T22:30Z','2027-03-28T23:00Z'],
    ['2027-10-31','2027-10-30T23:00Z','2027-10-31T23:30Z','2027-11-01T00:00Z'],
  ]){
    const stamp=Date.parse(day+'T12:00Z'),now=Date.parse(first)-3600000;
    const slot=(start_at:string)=>({venue_id:id,court_name:'Indoor Court 1',remaining_uses:1,start_at});
    const times={now,fresh:true,slots:[slot(new Date(now).toISOString()),slot(next),slot(last)]};
    assert.equal(nextListedStart(id,times,stamp)?.start,Date.parse(last));
    assert.equal(nextListedStart(id,times,stamp+86400000)?.start,Date.parse(next));
    assert.equal(nextListedStart(id,{...times,slots:[slot(first)]},stamp)?.start,Date.parse(first));
    assert.equal(nextListedStart(id,{...times,fresh:false},stamp),undefined);
    assert.equal(nextListedStart(id,{...times,now:Date.parse(last)-48*3600000},stamp),undefined);
  }
});
