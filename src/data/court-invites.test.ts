import test from 'node:test';
import assert from 'node:assert/strict';
import { hubServices } from './hub.ts';
import { composeEnquiry, contactChannel, courtMessage, enquiryOptions, providerDraft, stringingDetails } from './courtMessages.ts';
import { emptyRacquetProfile } from './racquets.ts';
import { otherTimetables, startsByTime, courtInvitation, courtStarts, timetableForDay } from './courtInvites.ts';
import { courtCalendar } from './tournamentCalendar.ts';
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

test('compare starts across venues without counting duplicates, other settings or expired courts',()=>{
  const slots=[slot('Court 1',fields.id,start+60000),slot('Indoor Court 1'),slot('Indoor Court 1'),
    slot('Outdoor Court 2'),slot('Court 1',fields.id),slot('Court 2',fields.id,start-1)];
  const groups=startsByTime([centre,fields],slots,start,start+60001,'');
  assert.deepEqual(groups.map(g=>[g.start,g.options.length]),[[start,3],[start+60000,1]]);
  assert.deepEqual(groups[0].options.map(o=>o.choice.courts),[1,1,1]);
  assert.equal(groups[0].time,'09:00');
  assert.deepEqual(startsByTime([centre,fields],slots,start,start+60000,'Outdoor')[0].options.map(o=>o.venue.id),[centre.id,fields.id]);
  const indoor=startsByTime([centre,fields],slots,start,start+60001,'Indoor');
  assert.equal(indoor.length,1);
  assert.match(indoor[0].options[0].choice.url,/tennis-court-indoor/);
  assert.deepEqual(startsByTime([centre,fields],[],start,start+60001,''),[]);
});

test('date links follow London daylight saving and unknown activities keep the operator chooser',()=>{
  const summer=Date.parse('2027-06-02T23:15:00Z');
  assert.equal(timetableForDay(fields.bookingUrl!,summer),fields.bookingUrl+'/2027-06-03/by-time');
  assert.equal(timetableForDay('https://example.org/',start),'https://example.org/');
  const [fallback]=courtStarts(centre,[slot('Court 5')],start,start+1000);
  assert.equal(fallback.url,centre.bookingUrl);
  assert.deepEqual(courtStarts(centre,[],start,start+1000),[]);
});

test('separate lengths at one start preserve the listed finish without guessing a duration',()=>{
  const withEnd=(name:string,minutes:number)=>({...slot(name),end_at:new Date(start+minutes*60000).toISOString()});
  const options=courtStarts(centre,[withEnd('Outdoor Court 1',60),withEnd('Outdoor Court 2',90)],start,start+1);
  assert.deepEqual(options.map(t=>[t.time,t.courts]),[['09:00–10:00',1],['09:00–10:30',1]]);
  assert.notEqual(options[0].id,options[1].id);
  const [unknown]=courtStarts(centre,[withEnd('Court 5',-1)],start,start+1);
  assert.equal(unknown.end,undefined);
  assert.equal(courtCalendar(centre,unknown,new Date(start-60000)),null);
});

test('a court reminder uses the UTC slot, links to the right day and never represents a booking',()=>{
  const entry={...slot('Indoor Court 3'),end_at:'2027-06-02T09:00:00Z'};
  const [choice]=courtStarts(centre,[entry],start,start+1);
  assert.match(courtInvitation(centre,choice), /from 09:00 to 10:00 London time/);
  const now=new Date(start-60000);
  const ics=courtCalendar(centre,choice,now)!;
  for(const line of ics.split('\r\n')) assert.ok(new TextEncoder().encode(line).length<=75);
  const text=ics.replace(/\r\n /g,'');
  assert.ok(text.includes('DTSTART:20270602T080000Z\r\nDTEND:20270602T090000Z'));
  assert.ok(text.includes('STATUS:TENTATIVE\r\nTRANSP:TRANSPARENT'));
  assert.ok(text.includes('Court still to book'));
  assert.ok(text.includes('URL:'+choice.url));
  assert.ok(text.includes('Proposed tennis at Islington Tennis Centre (indoor)'));
  assert.equal(courtCalendar(centre,choice,new Date(start)),null);
  assert.equal(text.match(/BEGIN:VEVENT/g)?.length,1);
  assert.ok(!/ATTENDEE:|ORGANIZER:|METHOD:REQUEST/.test(text));
});

test('alternative timetables use the same London day and keep centre activities separate',()=>{
  const midnight=Date.parse('2027-06-01T23:30:00Z');
  const [choice]=courtStarts(fields,[slot('Court 1',fields.id,midnight)],midnight,midnight+1);
  const links=otherTimetables(venues,fields.id,choice);
  assert.equal(links.length,4);
  assert.deepEqual(links.filter(t=>t.name===centre.name).map(t=>t.activity),['Indoor courts','Outdoor courts']);
  assert.ok(links.every(t=>t.name!==fields.name&&t.url.endsWith('/2027-06-02/by-time')));
  assert.equal(new Set(links.map(t=>t.url)).size,links.length);
});

test('local messages carry the chosen time and only a player invite includes the booking link',()=>{
  const [choice]=courtStarts(centre,[{...slot('Indoor Court 1'),end_at:'2027-06-02T09:00:00Z'}],start,start+1);
  assert.equal(courtMessage('play',centre,choice),courtInvitation(centre,choice));
  const focus='I’d like to practise deep returns.';
  for(const kind of ['play','coaching'] as const){
    assert.equal(courtMessage(kind,centre,choice,focus),courtMessage(kind,centre,choice)+'\n\n'+focus);
  }
  assert.equal(courtMessage('gear',centre,choice,focus),courtMessage('gear',centre,choice));
  assert.match(courtMessage('coaching',centre,choice),/Islington Tennis Centre \(indoor\).*09:00–10:00 London time/);
  const gear=courtMessage('gear',centre,choice);
  assert.match(gear,/before Wed 2 Jun at 09:00 London time/);
  assert.ok(!gear.includes(centre.name)&&!gear.includes(choice.url));
  assert.ok(!courtMessage('coaching',centre,choice).includes(choice.url));
});

test('equipment attachment omits profile details, UTR and personal notes',()=>{
  assert.equal(stringingDetails(emptyRacquetProfile),'');
  const info=stringingDetails({...emptyRacquetProfile,otherRacquet:'My frame',strings:'Poly',tension:'52 lb',
    name:'Private',note:'Private',utr:'5',level:'Beginner',gripSize:'4'});
  assert.equal(info,'Racquet: My frame\nStrings: Poly\nTension: 52 lb');
});

test('alternate times match the London date, activity, closest start and feed window',()=>{
  const [choice]=courtStarts(fields,[slot('Court 1',fields.id)],start,start+1);
  const minute=60_000;
  const slots=[slot('Indoor Court 1',centre.id,start+40*minute),slot('Indoor Court 2'),
    slot('Outdoor Court 1',centre.id,start+30*minute),slot('Outdoor Court 2',centre.id,start,0)];
  const compare=(from:number)=>otherTimetables([fields,centre],fields.id,choice,slots,from,start+91*minute);
  assert.deepEqual(compare(start).map(x=>x.listed?.start),[start,start+30*minute]);
  assert.deepEqual(compare(start+minute).map(x=>x.listed?.start),[start+40*minute,start+30*minute]);
  assert.ok(compare(start).every(x=>x.url===x.listed?.url));
  const midnight=Date.parse('2027-06-02T23:00:00Z');
  const [late]=courtStarts(fields,[slot('Court 1',fields.id,midnight)],midnight,midnight+1);
  assert.ok(otherTimetables([centre],fields.id,late,[
    slot('Indoor Court 1',centre.id,midnight-minute),slot('Outdoor Court 1',centre.id,midnight+91*minute)
  ]).every(x=>!x.listed));
});

test('weekly contact choices are scoped to the chosen venue and service',()=>{
  const coaches=hubServices.filter(s=>contactChannel('coaching',centre.id,s));
  assert.ok(coaches.length>1);
  assert.ok(coaches.every(s=>s.venueId===centre.id&&s.registeredCoach));
  assert.ok(coaches.every(s=>!contactChannel('coaching',fields.id,s)));
  assert.ok(hubServices.every(s=>!contactChannel('play',centre.id,s)));
  assert.deepEqual(hubServices.filter(s=>contactChannel('gear',fields.id,s)).map(s=>s.id),['wigmore-sports','hackney-tennis-shop','ph-tennis','north-london-stringing','sweet-spot-stringer']);
  const team=hubServices.find(s=>s.id==='tennis-for-all')!;
  assert.equal(contactChannel('coaching','rosemary-gardens',team),'email');
  assert.equal(contactChannel('coaching','finsbury-park',team),'email');
  assert.equal(contactChannel('coaching','stationers-park',team),'email');
  assert.equal(contactChannel('coaching','tufnell-park',team),undefined);
  const shop=hubServices.find(s=>s.id==='ph-tennis')!;
  assert.equal(new URL(providerDraft('gear','stationers-park','Restring?',shop)!.url).pathname,'info@ph-tennis.co.uk');
  assert.equal(new URL(providerDraft('coaching','finsbury-park','Lesson?',team)!.url).pathname,'hello@tennisforall.org.uk');
});

test('draft links are limited to matching directory contacts and preserve edited text',()=>{
  const teacher=hubServices.find(s=>s.registeredCoach&&s.phone)!;
  const karen=hubServices.find(s=>s.id==='karen-highbury')!;
  const gear=hubServices.find(s=>s.id==='sweet-spot-stringer')!;
  const note='Lesson & gear?\n#1 + £5';
  const sms=new URL(providerDraft('coaching',centre.id,note,teacher)!.url);
  assert.equal(sms.protocol,'sms:');
  assert.match(sms.pathname,/^\+447\d{9}$/);
  assert.equal(sms.searchParams.get('body'),note);
  assert.equal(new URL(providerDraft('coaching',fields.id,note,karen)!.url).pathname,karen.email);
  assert.equal(new URL(providerDraft('gear',fields.id,note,gear)!.url).searchParams.get('body'),note);
  assert.equal(providerDraft('coaching',fields.id,note,teacher),undefined);
  assert.equal(providerDraft('gear',fields.id,note,karen),undefined);
  assert.equal(providerDraft('play',fields.id,note,gear),undefined);
  assert.equal(providerDraft('gear',fields.id,'  ',gear),undefined);
});

test('message options preserve edits, dates and links and keep gear private',()=>{
  const choice=courtStarts(centre,[slot('Indoor Court 1')],start,start+1)[0];
  const draft=courtMessage('play',centre,choice)+'\nSee you outside!';
  const setup='Strings: Gut';
  assert.equal(composeEnquiry('play',draft,enquiryOptions.play.Doubles,setup),draft+'\n\n'+enquiryOptions.play.Doubles);
  assert.equal(composeEnquiry('play',draft,'',setup),draft);
  assert.equal(composeEnquiry('coaching',draft,enquiryOptions.gear.Strings,setup),draft);
  assert.equal(composeEnquiry('gear','  ',enquiryOptions.gear.Tension,setup),'');
  const shop=hubServices.find(s=>s.id==='ph-tennis')!;
  const gear=composeEnquiry('gear',courtMessage('gear',centre,choice),enquiryOptions.gear.Tension,setup);
  const url=new URL(providerDraft('gear',centre.id,gear,shop)!.url);
  assert.equal(url.searchParams.get('body'),gear);
  assert.ok(gear.endsWith(enquiryOptions.gear.Tension+'\n\n'+setup));
});
