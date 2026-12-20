import test from 'node:test';
import assert from 'node:assert/strict';
import { providerDraft } from './courtMessages.ts';
import { parkBookingLink, goldenLaneRequest, nextParkRelease, parkCoach, parkGuides, parkGuide } from './parkGuides.ts';
import { otherCourtSites } from './otherCourts.ts';
import { venues } from './venues.ts';
import { hubServices } from './hub.ts';
import { localWeek } from './localWeek.ts';
import { civilInstant } from './tennisAtlas.ts';
import { courtCalendar, parkReleaseCalendar } from './tournamentCalendar.ts';

test('London park releases follow the local clock, separate from court availability',()=>{
  const finsbury=parkGuide('finsbury-park')!;
  const regents=parkGuide('regents-park')!;
  const now=Date.parse('2027-03-27T23:59Z');
  const midnight=nextParkRelease(finsbury,now)!;
  assert.equal(midnight.instant,Date.parse('2027-03-28T00:00Z'));
  assert.equal(midnight.playDay,'Sun 4 Apr');
  assert.equal(nextParkRelease(finsbury,midnight.instant)?.instant,Date.parse('2027-03-28T23:00Z'));
  assert.equal(nextParkRelease(regents,now)?.instant,Date.parse('2027-03-28T06:00Z'));
  assert.equal(nextParkRelease(parkGuide('waterlow-park')!,now),null);
  assert.match(parkReleaseCalendar(finsbury,midnight,now),/TRIGGER:PT0S/);
  for(const id of ['clissold-park','aske-gardens']){
    const park=parkGuide(id)!;
    const winter=Date.parse('2026-12-20T10:30Z');
    const release=nextParkRelease(park,winter)!;
    assert.equal(release.playDay,'Sun 27 Dec');
    assert.ok(park.morePlayers&&park.morePlayers.url!==park.players.url);
    assert.equal(release.source,'https://www.hackneytennis.co.uk/booking/court-booking-terms-and-conditions/');
    const calendar=parkReleaseCalendar(park,release,winter).replace(/\r\n /g,'');
    assert.match(calendar,/DTSTART:20261220T220000Z/);
    assert.match(calendar,/TRIGGER:-PT10M/);
    assert.ok(calendar.includes('URL:'+park.booking));
    assert.match(calendar,/TRANSP:TRANSPARENT/);
  }
});

test('the proposed match includes the exact London release day across clock and year changes',()=>{
  for(const now of ['2026-12-26T21:58Z','2027-03-27T23:58Z','2027-10-30T23:58Z'].map(s=>Date.parse(s))){
    for(const park of parkGuides){
      const release=nextParkRelease(park,now);
      const dates=localWeek(now,release?.playStamp);
      if(!release)assert.equal(dates.length,7);
      else {
        assert.ok(dates.length===8||dates.length===9);
        assert.equal(dates.at(-1)?.stamp,release.playStamp);
        assert.equal(new Set(dates.map(d=>d.label)).size,dates.length);
        assert.equal(dates.at(-1)?.day,release.playDay.slice(0,3));
      }
    }
  }
});

test('nearby park bookings use named mapped courts and stay separate from Better venues',()=>{
  assert.equal(parkGuide('parliament-hill-school'),undefined);
  assert.equal(new Set(parkGuides.map(p=>p.id)).size,8);
  for(const p of parkGuides){
    const site=otherCourtSites.find(s=>s.id===p.id);
    assert.equal(site?.name,p.name);
    assert.ok(site?.courtIds.length);
    assert.ok(!venues.some(v=>v.id===p.id));
    assert.equal(parkGuide(p.id),p);
    if(p.id==='golden-lane') assert.equal(p.booking,'https://www.cityoflondon.gov.uk/services/health-and-wellbeing/golden-lane-sport-fitness');
    else if(p.id==='waterlow-park') assert.equal(p.booking,'https://camdenactive.camden.gov.uk/sports/waterlow/');
    else if(p.id==='regents-park') assert.equal(p.booking,'https://sportsandleisureroyalparks.bookings.flow.onl/location/the-regents-park-courts/tennis');
    else assert.match(p.booking,/^https:\/\/clubspark\.lta\.org\.uk\/[^/]+\/Booking\/BookBy(Date|Court)$/i);
    for(const url of [p.info,p.players.url,p.lessons.url]){
      assert.ok(['https://www.cityoflondon.gov.uk','https://clubspark.lta.org.uk','https://www.hackneytennis.co.uk',
        'https://sportsandleisure.royalparks.org.uk','https://camdenactive.camden.gov.uk',
        'https://www.lta.org.uk','https://tennhicks.co.uk'].includes(new URL(url).origin),url);
    }
    if(p.shopId) assert.equal(hubServices.filter(s=>s.kind==='gear'&&s.id===p.shopId).length,1);
  }
  const park=parkGuide('clissold-park')!;
  const shop=hubServices.find(s=>s.id===park.shopId);
  assert.equal(shop?.kind,'gear');
  assert.ok(shop?.sources.some(s=>s.url===park.info));
});

test('Joe White Gardens keeps the original ClubSpark id and links to the off-site pavilion',()=>{
  const park=parkGuide('aske-gardens')!;
  assert.equal(park.name,'Joe White Gardens');
  assert.equal(park.booking,'https://clubspark.lta.org.uk/AskeGardens/Booking/BookByDate');
  assert.equal(park.shopId,parkGuide('clissold-park')!.shopId);
  assert.match(park.shopDetail!,/off site/);
  assert.equal(park.juniorPhone,'020 8800 0680');
});

test('each park has its own Spin page and coaching drafts stay with the right coach',()=>{
  assert.equal(new Set(parkGuides.map(p=>p.spin)).size,parkGuides.length);
  assert.match(parkGuide('aske-gardens')!.spin,/joe-white-gardens-hackney$/);
  for(const park of parkGuides) {
    assert.match(park.spin,/^https:\/\/www\.spintennisapp\.com\/court\//);
    const coach=parkCoach(park.id);
    if(park.id==='waterlow-park'||park.id==='parliament-hill') {
      const email=providerDraft('coaching',park.id,'Lesson?',coach);
      assert.equal(new URL(email!.url).pathname,'alex@tennhicks.co.uk');
      assert.equal(providerDraft('coaching','aske-gardens','Lesson?',coach),undefined);
    } else if(park.id==='clissold-park'||park.id==='aske-gardens'){
      const lesson=providerDraft('coaching',park.id,'Lesson?',coach)!;
      assert.equal(new URL(lesson.url).pathname,'headcoach@hackneytennis.co.uk');
      assert.equal(providerDraft('coaching','stationers-park','Lesson?',coach),undefined);
      const shop=hubServices.find(s=>s.id===park.shopId);
      const gear=providerDraft('gear',park.id,'Restring?',shop)!;
      assert.equal(new URL(gear.url).pathname,'info@hackneytennis.co.uk');
    } else if(park.id==='finsbury-park'||park.id==='stationers-park'){
      assert.ok(park.sessions);
      assert.match(park.sessions.url,/TennisforAll1\/Coaching\/Adult\?PageView=Calendar$/);
      const lesson=providerDraft('coaching',park.id,'Lesson?',coach)!;
      assert.equal(new URL(lesson.url).pathname,'hello@tennisforall.org.uk');
      assert.equal(providerDraft('coaching','waterlow-park','Lesson?',coach),undefined);
      const shop=hubServices.find(s=>s.id===park.shopId);
      const gear=providerDraft('gear',park.id,'Restring?',shop)!;
      assert.equal(new URL(gear.url).pathname,'Northlondonstringing@gmail.com');
    } else assert.equal(coach,undefined);
    if(park.borough==='Haringey')assert.equal(park.morePlayers?.url,'https://www.spintennisapp.com/leagues/haringey');
  }
});

test('York Bridge keeps the London day through summer midnight and separates classes from court hire',()=>{
  const park=parkGuide('regents-park')!;
  const stamp=Date.parse('2027-06-17T23:30:00Z');
  assert.equal(parkBookingLink(park,stamp),park.booking+'/2027-06-18/by-time');
  assert.equal(parkBookingLink(park),park.booking);
  assert.match(park.morePlayers!.url,/the-regents-park-courts\/classes$/);
  assert.ok(park.sessions);
  assert.match(park.sessions.url,/courses\/location\/the-regents-park-courts$/);
  for(const other of parkGuides.filter(p=>p!==park))assert.equal(parkBookingLink(other,stamp),other.booking);
});

test('Waterlow links each court number to its own Camden Active calendar',()=>{
  const park=parkGuide('waterlow-park')!;
  assert.deepEqual(park.calendars,[187,188,190,191,192,193].map((id,i)=>
    'https://camdenactive.camden.gov.uk/courses/detail/'+id+'/waterlow-park-tennis-court-'+(i+1)+'/'));
});

test('park proposals reject ambiguous or missing London hours and keep the correct booking operator',()=>{
  assert.equal(civilInstant('Europe/London','2027-03-28','01:30'),null);
  assert.equal(civilInstant('Europe/London','2027-10-31','01:30'),null);
  const start=civilInstant('Europe/London','2027-07-01','18:00')!;
  assert.equal(start,Date.parse('2027-07-01T17:00:00Z'));
  const park={...parkGuide('waterlow-park')!,address:'Tennis courts, London'};
  const slot={id:'2027-07-01-18:00',start,end:start+3600000,setting:'',url:park.booking} as const;
  const text=courtCalendar(park,slot,new Date(start-60000),park.operator)!.replace(/\r\n /g,'');
  assert.match(text,/DTSTART:20270701T170000Z\r\nDTEND:20270701T180000Z/);
  assert.match(text,/STATUS:TENTATIVE/);
  assert.match(text,/Camden Active/);
  assert.ok(text.includes('URL:'+park.booking));
  assert.doesNotMatch(text,/Better/);
  assert.equal(courtCalendar(park,slot,new Date(start+60000),park.operator),null);
});

test('Golden Lane drafts a request only after enough notice and inside London court hours',()=>{
  const start=Date.parse('2027-07-01T18:00:00Z');
  const now=start-48*3600000;
  assert.equal(goldenLaneRequest(start,now+1).url,undefined);
  const email=new URL(goldenLaneRequest(start,now).url!);
  assert.equal(email.protocol,'mailto:');
  assert.equal(email.pathname,'gllc@cityoflondon.gov.uk');
  assert.equal(email.searchParams.get('subject'),'Tennis Booking');
  assert.match(email.searchParams.get('body')!,/1 July 2027.*19:00/);
  for(const instant of ['2027-07-01T18:01Z','2027-07-03T15:00Z','2027-07-04T08:30Z','2027-12-01T15:01Z']){
    assert.equal(goldenLaneRequest(Date.parse(instant),now).url,undefined);
  }
});
