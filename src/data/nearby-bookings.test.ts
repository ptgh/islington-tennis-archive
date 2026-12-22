import test from 'node:test';
import assert from 'node:assert/strict';
import { courtPlanNotes, byListedStart, bookingDistance, bookingShortcuts, bookingTerms, matchesBooking, nearestStringer, rankedStringers, listedStarts, origins, rankBookings } from './nearbyBookings.ts';
import { bookableVenues } from './venues.ts';
import { courtCalendar } from './tournamentCalendar.ts';
import { drillProposal, isPracticeDrill, localHour, localWeek } from './localWeek.ts';
import { parkGuides } from './parkGuides.ts';

test('serve and volley keeps the London session and only hands off playable shot goals',()=>{
  const now=Date.parse('2027-06-03T12:00Z');
  const request={stamp:localWeek(now)[2].stamp,time:'14:30',draft:'play' as const};
  assert.ok(isPracticeDrill('volley'));
  const {practice,...plan}=drillProposal('volley','Angled volley',now,request);
  assert.deepEqual(plan,request);
  assert.match(practice!,/playing a short angled volley/);
  assert.match(drillProposal('volley','Wide',now).practice!,/wide serves/);
  assert.match(drillProposal('volley','Deep volley',now).practice!,/punching the first volley deep/);
  assert.match(drillProposal('volley','Middle volley',now).practice!,/volleying through the middle/);
  assert.equal(drillProposal('volley','Body',now).practice,drillProposal('volley',undefined,now).practice);
});

test('a change of direction drill keeps the local plan and targets the right ball',()=>{
  const now=Date.parse('2027-01-07T12:00Z');
  const request={stamp:localWeek(now)[2].stamp,time:'14:30',draft:'coaching' as const};
  const {practice,...plan}=drillProposal('change','Down the line',now,request);
  assert.deepEqual(plan,request);
  assert.match(practice!,/redirecting the second ball down the line/);
  assert.match(drillProposal('change','Crosscourt',now).practice!,/depth on the crosscourt return/);
  assert.equal(drillProposal('change','Wide',now).practice,drillProposal('change',undefined,now).practice);
  for(const name of ['change','receive','plus','return','serve'])assert.ok(isPracticeDrill(name));
  for(const value of ['toString','__proto__','mini',['receive'],null])assert.ok(!isPracticeDrill(value));
});

test('drills keep a proposed London session and use only recognised goals for that drill',()=>{
  const now=Date.parse('2027-01-07T12:00Z');
  const week=localWeek(now);
  const request={stamp:week[3].stamp,time:'14:30',draft:'coaching' as const};
  const {practice,...session}=drillProposal('plus','Deep corner',now,request);
  assert.deepEqual(session,request);
  assert.match(practice!,/first shot deep into the corner/);
  assert.match(drillProposal('return','Deep middle',now).practice!,/focus on returns deep/);
  assert.match(drillProposal('serve','Down the T',now).practice!,/focus on serves down the T/);
  assert.equal(drillProposal('serve','Down the line',now).practice,drillProposal('serve',undefined,now).practice);
  assert.match(drillProposal('receive','Open lane',now).practice!,/moving the next ball into the open lane/);
  assert.match(drillProposal('receive','Deep middle',now).practice!,/focus on returns deep/);
  assert.equal(drillProposal('receive','Down the T',now).practice,drillProposal('receive',undefined,now).practice);
  assert.doesNotMatch(drillProposal('plus','mailto:unexpected',now).practice!,/mailto/);
  const expired=drillProposal('plus',undefined,Date.parse('2027-01-10T15:00Z'),request);
  assert.equal(expired.stamp,request.stamp);
  assert.equal(expired.time,undefined);
  assert.equal(expired.draft,'coaching');
  assert.equal(drillProposal('serve',undefined,now).stamp,week[1].stamp);
});

test('proposed court calendars carry the practice and public links for the chosen venue',()=>{
  const venue=bookableVenues.find(v=>v.id==='highbury-fields')!;
  const goal='Serve + 1, then a deep shot.';
  const notes=courtPlanNotes(venue.id,goal);
  assert.match(notes,/spintennisapp\.com\/court\/highbury-fields-islington/);
  assert.match(notes,/Tennis Coaching with Karen/);
  assert.doesNotMatch(notes,/Racquet hire|mailto:|tel:|@/);
  const start=Date.parse('2027-01-03T12:00:00Z');
  const url=bookingShortcuts(venue.id,'all',start)!.courts[0].url;
  const calendar=courtCalendar(venue,{id:'test',start,end:start+3600000,url,setting:''},new Date(start-60000),undefined,notes)!;
  for(const line of calendar.split('\r\n'))assert.ok(new TextEncoder().encode(line).length<=75);
  const unfolded=calendar.replace(/\r\n /g,'');
  assert.ok(unfolded.includes('Serve + 1\\, then a deep shot.'));
  assert.ok(unfolded.includes('STATUS:TENTATIVE'));
  assert.ok(unfolded.includes('URL:'+url));
  assert.match(courtPlanNotes('islington-tennis-centre'),/Racquet hire/);
  assert.match(courtPlanNotes('clissold-park'),/Hackney Tennis Shop/);
  assert.equal(courtPlanNotes('unknown'), '');
});

test('named group and coaching searches stay with their listed venues',()=>{
  assert.match(bookingTerms('highbury-fields'),/Weekend mix-ins/);
  assert.match(bookingTerms('highbury-fields'),/Tennis Coaching with Karen/);
  assert.match(bookingTerms('islington-tennis-centre'),/Stella Cayer/);
  assert.doesNotMatch(bookingTerms('highbury-fields'),/Stella Cayer/);
  assert.match(bookingTerms('waterlow-park'),/Alex Hicks/);
});

test('mapped restringing options follow the starting court, excluding mobile and unlocated services',()=>{
  for(const [id,shop] of [['regents-park','wigmore-sports'],['clissold-park','hackney-tennis-shop']]){
    const origin=origins.find(o=>o.id===id)!;
    const result=nearestStringer(origin);
    const shops=rankedStringers(origin);
    assert.deepEqual(shops.map(s=>s.id).sort(),['hackney-tennis-shop','wigmore-sports']);
    assert.deepEqual(shops[0],result);
    assert.ok(shops[0].metres<shops[1].metres);
    assert.equal(result.id,shop);
    assert.ok(result.metres>0&&result.metres<1500);
  }
  assert.ok(origins.every(o=>Number.isFinite(nearestStringer(o)?.metres)));
});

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

test('rally searches follow available services and the distance menu uses the same units',()=>{
  for(const site of rankBookings(origins[0],'all')){
    const terms=bookingTerms(site.id).toLowerCase();
    assert.ok(terms.includes('spin')&&terms.includes('partners'));
    assert.equal(terms.includes('gear'),site.hire);
    assert.equal(terms.includes('coaches'),site.lessons);
    assert.equal(terms.includes('social'),site.social);
  }
  assert.deepEqual([0,151,1810].map(bookingDistance),['Here','150 m','1.8 km']);
});

test('distance only offers fresh Better starts in the next 48 hours',()=>{
  const id='islington-tennis-centre',now=Date.parse('2027-05-02T13:00Z');
  const slot=(hours:number,uses=1)=>({venue_id:id,court_name:'Indoor Court 1',
    remaining_uses:uses,start_at:new Date(now+hours*3600000).toISOString()});
  const times={now,fresh:true,slots:[slot(-1),slot(2,0),slot(48),slot(35),slot(26)]};
  const [choice,other]=listedStarts(id,times);
  assert.equal(other.start,now+35*3600000);
  assert.equal(choice.start,now+26*3600000);
  assert.equal(choice.setting,'Indoor');
  assert.match(choice.url,/2027-05-03\/by-time$/);
  assert.deepEqual(listedStarts(id,{...times,fresh:false}),[]);
  assert.deepEqual(listedStarts(id,{...times,slots:times.slots.slice(0,3)}),[]);
  assert.deepEqual(listedStarts('unknown',times),[]);
  assert.deepEqual(listedStarts('regents-park',times),[]);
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

test('earliest listed puts matching starts first and retains distance ties and unlisted courts',()=>{
  const rows=[undefined,120,90,90,undefined,105].map((start,id)=>({id,listed:start?{start}:undefined}));
  assert.deepEqual(rows.sort(byListedStart).map(r=>r.id),[2,3,5,1,0,4]);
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
    assert.equal(listedStarts(id,times,stamp)[0]?.start,Date.parse(last));
    assert.equal(listedStarts(id,times,stamp+86400000)[0]?.start,Date.parse(next));
    assert.equal(listedStarts(id,{...times,slots:[slot(first)]},stamp)[0]?.start,Date.parse(first));
    assert.deepEqual(listedStarts(id,{...times,fresh:false},stamp),[]);
    assert.deepEqual(listedStarts(id,{...times,now:Date.parse(last)-48*3600000},stamp),[]);
  }
});

test('a proposed London hour must be unambiguous, in the future and within the chosen day',()=>{
  const now=Date.parse('2027-03-27T21:00Z'),stamp=Date.parse('2027-03-28T12:00Z');
  assert.equal(localHour(stamp,'01:15',now),null);
  assert.equal(localHour(Date.parse('2027-10-31T12:00Z'),'01:30',now),null);
  assert.equal(localHour(stamp,'23:15',now),null);
  assert.equal(localHour(stamp,'16:15',Date.parse('2027-03-28T15:15Z')),null);
  assert.equal(localHour(stamp,'16:15',now)?.start,Date.parse('2027-03-28T15:15Z'));
});

test('time comparisons prefer an exact Better start, then a later one on the same day',()=>{
  const now=Date.parse('2027-03-27T21:00Z'),stamp=Date.parse('2027-03-28T12:00Z');
  const id='islington-tennis-centre',at=localHour(stamp,'16:15',now)!.start;
  const slots=[60,-60,0,540].map(minutes=>({venue_id:id,court_name:'Indoor Court 1',
    remaining_uses:1,start_at:new Date(at+minutes*60000).toISOString()}));
  const times={now,fresh:true,slots};
  const options=listedStarts(id,{...times,slots:[...slots,slots[2],{...slots[2],court_name:'Outdoor Court 3'}]},stamp,at);
  assert.deepEqual(options.map(s=>[s.start,s.setting,s.courts]),[[at,'Indoor',1],[at,'Outdoor',1],[at+3600000,'Indoor',1]]);
  assert.equal(listedStarts(id,times,stamp,at+60000)[0]?.start,at+3600000);
  assert.deepEqual(listedStarts(id,times,stamp,at+61*60000),[]);
  assert.deepEqual(listedStarts(id,{...times,fresh:false},stamp,at),[]);
});
