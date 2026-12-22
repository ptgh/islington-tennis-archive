import test from 'node:test';
import assert from 'node:assert/strict';
import { tourMonths, searchTournaments, matchedTeam, matchedEntry, nextTourSession, readTourFavourites, iconicClubs, londonDate, tournaments, tournamentDates, tournamentStatus, tournamentRegion, tourClock, londonStartLabel, sessionInLondon, wtaLinks, upcomingTournaments } from './tennisAtlas.ts';

test('Australian singles entries follow one player across stops and provisional sessions use arena time',()=>{
  const [brisbane,melbourne]=searchTournaments(tournaments,'Sabalenka');
  assert.deepEqual(searchTournaments(tournaments,'Alex de Minaur').map(t=>t.city),['Brisbane','Melbourne','Rotterdam']);
  assert.deepEqual(searchTournaments(tournaments,'Raducanu').map(t=>t.city),['Sydney','Melbourne']);
  assert.equal(matchedEntry(brisbane,'brisbane swiatek'),'Iga Świątek');
  assert.equal(matchedEntry(melbourne,'Elena Sabalenka'),undefined);
  assert.equal(matchedEntry(brisbane,'Hard'),undefined);
  assert.equal(brisbane.sessionCourt,'Pat Rafter Arena');
  assert.equal(Object.values(brisbane.sessions!).flat().length,14);
  assert.deepEqual(nextTourSession(brisbane,Date.parse('2027-01-04T01:00Z')),{date:'2027-01-04',time:'11:00'});
  assert.deepEqual(nextTourSession(brisbane,Date.parse('2027-01-04T01:01Z')),{date:'2027-01-04',time:'18:30'});
  assert.equal(londonStartLabel(brisbane,'2027-01-10','14:00'),'04:00');
  assert.equal(nextTourSession(brisbane,Date.parse('2027-01-10T04:01Z')),undefined);
  assert.equal(nextTourSession(melbourne,0),undefined);
});

test('Clay swing entries follow the announced fields and Hong Kong uses match starts',()=>{
  const cities=(name:string)=>searchTournaments(tournaments,name).map(t=>t.city);
  assert.deepEqual(cities('Casper Ruud'),['Melbourne','Buenos Aires','Rio de Janeiro']);
  assert.deepEqual(cities('Francisco Cerundolo'),['Melbourne','Buenos Aires']);
  assert.deepEqual(cities('Joao Fonseca'),['Brisbane','Melbourne','Rio de Janeiro']);
  const hk=tournaments.find(t=>t.id==='hong-kong-atp-2027')!;
  assert.equal(Object.keys(hk.sessions!).length,8);
  assert.deepEqual(nextTourSession(hk,Date.parse('2027-01-03T04:01Z')),{date:'2027-01-04',time:'11:00'});
  assert.equal(londonStartLabel(hk,'2027-01-10','13:00'),'05:00');
  assert.equal(nextTourSession(hk,Date.parse('2027-01-10T05:01Z')),undefined);
});

test('Auckland and Canberra entries follow their own fields and London dates',()=>{
  const cities=(name:string)=>searchTournaments(tournaments,name).map(t=>t.city);
  assert.deepEqual(cities('Sonay Kartal'),['Auckland','Hobart','Melbourne']);
  assert.deepEqual(cities('Jakub Mensik'),['Auckland','Melbourne']);
  assert.deepEqual(cities('Marin Cilic'),['Canberra','Melbourne']);
  assert.deepEqual(cities('Tristan Schoolkate'),['Canberra']);
  const event=tournaments.find(t=>t.city==='Canberra')!;
  assert.equal(Object.keys(event.sessions!).length,7);
  assert.match(sessionInLondon(event,'2027-01-03','10:30')!,/2 Jan.*23:30/);
  assert.equal(londonStartLabel(event,'2027-01-09','11:00'),'00:00');
  assert.equal(nextTourSession(event,Date.parse('2027-01-09T00:01Z')),undefined);
});

test('United Cup players link to the correct summer fields and Hobart reminders follow Centre Court',()=>{
  const cities=(name:string)=>searchTournaments(tournaments,name).map(t=>t.city);
  assert.deepEqual(cities('Clara Tauson'),['Perth','Hobart','Melbourne']);
  assert.deepEqual(cities('Arthur Fery'),['Sydney','Adelaide','Melbourne']);
  assert.deepEqual(cities('Mirra Andreeva'),['Brisbane','Adelaide','Melbourne']);
  assert.deepEqual(cities('Paula Badosa'),['Sydney','Hobart','Melbourne']);
  for(const t of tournaments.filter(t=>t.entries))assert.equal(new Set(t.entries).size,t.entries!.length);
  const hobart=tournaments.find(t=>t.city==='Hobart')!;
  assert.equal(Object.values(hobart.sessions!).flat().length,12);
  assert.equal(londonStartLabel(hobart,'2027-01-09','11:00'),'00:00');
  assert.deepEqual(nextTourSession(hobart,Date.parse('2027-01-11T01:01Z')),{date:'2027-01-11',time:'18:30'});
  assert.equal(londonStartLabel(hobart,'2027-01-16','13:00'),'02:00');
});

test('United Cup searches stay on one team and each city lists its own sessions',()=>{
  const events=tournaments.filter(t=>t.teams);
  const [perth,sydney]=events;
  assert.deepEqual(events.map(t=>t.city),['Perth','Sydney']);
  assert.deepEqual(events.map(t=>[...new Set(t.teams!.map(team=>team.group))]),[['A','C','E'],['B','D','F']]);
  assert.equal(new Set(events.flatMap(t=>t.teams!.map(team=>team.url))).size,18);
  assert.deepEqual(events.map(t=>Object.values(t.sessions!).flat().length),[11,14]);
  assert.deepEqual(searchTournaments(tournaments,'Coco Gauff'),[perth]);
  assert.deepEqual(searchTournaments(tournaments,'Sydney Raducanu'),[sydney]);
  assert.equal(matchedTeam(sydney,'Emma Raducanu')?.country,'Great Britain');
  assert.equal(matchedTeam(sydney,'Greece Raducanu'),undefined);
  assert.equal(matchedTeam(sydney,'Arthur Raducanu'),undefined);
  assert.deepEqual(searchTournaments(events,'Group A'),[perth]);
  assert.deepEqual(searchTournaments(events,'Group D Emma'),[sydney]);
  assert.equal(matchedTeam(sydney,'Australia')?.country,'Australia');
  assert.equal(londonStartLabel(sydney,'2027-01-02','10:30'),'23:30 −1 day');
  assert.equal(londonStartLabel(perth,'2027-01-02','10:00'),'02:00');
});

test('atlas uses the London calendar day through summer midnight and winter', () => {
  assert.equal(londonDate(new Date('2026-09-27T23:30:00Z')), '2026-09-28');
  assert.equal(londonDate(new Date('2026-12-01T23:30:00Z')), '2026-12-01');
});

test('events remain through their final day, then leave the upcoming calendar', () => {
  const id='wta-finals-2026';
  assert.ok(upcomingTournaments('2026-11-15').some(t=>t.id===id));
  assert.ok(!upcomingTournaments('2026-11-16').some(t=>t.id===id));
  assert.deepEqual(upcomingTournaments('2028-01-01'), []);
  const dated=upcomingTournaments('2026-09-27').filter(t=>t.start);
  assert.deepEqual(dated.map(t=>t.start), dated.map(t=>t.start).sort());
});

test('London grass pairs the two club stops while each is still on the calendar',()=>{
  const londonGrass=(date:string)=>searchTournaments(upcomingTournaments(date),'London grass').map(t=>t.clubId);
  assert.deepEqual(londonGrass('2027-06-20'),['queens','wimbledon']);
  assert.deepEqual(londonGrass('2027-06-21'),['wimbledon']);
  assert.deepEqual(londonGrass('2027-07-12'),[]);
});

test('London clubs link to their events and the filters separate London from Grand Slams', () => {
  const london=upcomingTournaments('2026-09-27','london');
  assert.deepEqual(london.map(t=>t.clubId), ['queens','wimbledon']);
  assert.equal(upcomingTournaments('2026-09-27','slams').length,4);
  assert.ok(upcomingTournaments('2026-09-27','slams').every(t=>t.category==='Grand Slam'));
  for(const club of iconicClubs) assert.ok(london.some(t=>t.id===club.eventId&&t.clubId===club.id));
});

test('uncertain dates are never presented as a confirmed countdown', () => {
  const queens=tournaments.find(t=>t.id==='queens-2027')!;
  assert.equal(tournamentStatus(queens,'2027-06-04'),'Provisional dates');
  const usOpen=tournaments.find(t=>t.id==='us-open-2027')!;
  assert.deepEqual([usOpen.start,usOpen.end],['2027-08-29','2027-09-12']);
  const pending={...usOpen,start:undefined,end:undefined,status:'unconfirmed' as const};
  assert.equal(tournamentStatus(pending,'2026-09-27'),'Dates to come');
  assert.equal(tournamentDates(pending),'2027 · dates to be confirmed');
  const wimbledon=tournaments.find(t=>t.id==='wimbledon-2027')!;
  assert.equal(tournamentStatus(wimbledon,'2027-06-27'),'Starts tomorrow');
  assert.equal(tournamentStatus(wimbledon,'2027-06-28'),'In progress');
  assert.equal(tournamentStatus(wimbledon,'2027-07-11'),'In progress');
  assert.equal(tournamentStatus(wimbledon,'2027-07-12'),'Finished');
});

test('calendar records have unique identities, official sources and valid date ranges', () => {
  assert.equal(new Set(tournaments.map(t=>t.id)).size,tournaments.length);
  const sources=new Set(['www.openoccitanie.com','www.hkmenstennisopen.com','www.abnamro-open.nl','www.atpqataropen.com','www.croatiaopen.hr','nordeaopen.se','swissopengstaad.ch','www.generaliopen.com','www.delraybeachopen.com','mensclaycourt.com','www.wstennis.com','www.barcelonaopenbancsabadell.com','www.bmwopen.de','www.gonetgenevaopen.com','hamburgopenatp500.com','libema-open.nl','bossopen.com','www.terrawortmann-open.de','www.mallorcachampionships.com','www.atptour.com','abiertomexicanodetenis.com','www.mextenis.com','nationalbankopen.com','iebmasargentinaopen.com','www.rioopen.com','www.chileopen.cl','www.mubadalaabudhabiopen.com','dubaidutyfreetennischampionships.com','www.tennis.com.au','www.unitedcup.com','www.asbclassic.co.nz','www.lta.org.uk','www.wtatennis.com','www.nittoatpfinals.com','www.usopen.org','bnpparibasopen.com','www.miamiopen.com','montecarlotennismasters.com','mutuamadridopen.com','internazionalibnlditalia.com','www.dallasopen.com','cincinnatiopen.com','lavercup.com','www.creditonecharlestonopen.com']);
  for(const event of tournaments){
    assert.ok(sources.has(new URL(event.source).hostname));
    assert.ok(event.lat>=-90&&event.lat<=90&&event.lng>=-180&&event.lng<=180);
    if(event.status!=='unconfirmed'){
      assert.ok(event.start&&event.end&&event.start<=event.end);
      assert.ok(Number.isFinite(Date.parse(event.start!))&&Number.isFinite(Date.parse(event.end!)));
    }
  }
});

test('the Sunshine Double links both US events and rolls past the final local day', () => {
  const stops = upcomingTournaments('2026-12-18','sunshine');
  assert.deepEqual(stops.map(t=>[t.city,t.start,t.end]),[
    ['Indian Wells','2027-02-28','2027-03-14'],['Miami Gardens','2027-03-14','2027-03-28']
  ]);
  assert.deepEqual(searchTournaments(upcomingTournaments('2026-12-18'),'sunshine double'),stops);
  const [desert,miami]=stops;
  assert.equal(Object.values(desert.sessions!).flat().length,25);
  assert.equal(desert.directory?.players,'https://bnpparibasopen.com/players');
  assert.equal(londonStartLabel(desert,'2027-03-12','18:00'),'02:00 +1 day');
  assert.equal(londonStartLabel(desert,'2027-03-13','11:00'),'19:00');
  assert.equal(londonStartLabel(desert,'2027-03-14','11:00'),'18:00');
  assert.equal(miami.sessions,undefined);
  assert.equal(londonStartLabel(miami,'2027-03-27','13:00'),'17:00');
  assert.equal(londonStartLabel(miami,'2027-03-28','13:00'),'18:00');
  assert.deepEqual(upcomingTournaments('2027-03-15','sunshine').map(t=>t.city),['Miami Gardens']);
  assert.deepEqual(upcomingTournaments('2027-03-29','sunshine'),[]);
  assert.ok(stops.every(t=>tournamentRegion(t)==='north'));
  assert.deepEqual(upcomingTournaments('2026-12-18','london').map(t=>tournamentRegion(t)),['europe','europe']);
});

test('the clay season runs from South America through Paris to Sweden and the Alps', () => {
  const clay=upcomingTournaments('2026-12-19','clay');
  assert.deepEqual(clay.map(t=>[t.id,t.start,t.end]),[
    ['buenos-aires-2027','2027-02-06','2027-02-14'],
    ['rio-2027','2027-02-13','2027-02-21'],
    ['santiago-2027','2027-02-20','2027-02-28'],
    ['charleston-2027','2027-03-27','2027-04-04'],
    ['houston-2027','2027-03-27','2027-04-04'],
    ['marrakech-2027','2027-03-29','2027-04-04'],
    ['monte-carlo-2027','2027-04-03','2027-04-11'],
    ['barcelona-2027','2027-04-10','2027-04-18'],
    ['munich-2027','2027-04-10','2027-04-18'],
    ['rouen-2027','2027-04-12','2027-04-18'],
    ['madrid-2027','2027-04-19','2027-05-02'],
    ['rome-2027','2027-04-27','2027-05-16'],
    ['rabat-2027','2027-04-27','2027-05-02'],
    ['geneva-2027','2027-05-15','2027-05-22'],
    ['hamburg-2027','2027-05-15','2027-05-22'],
    ['strasbourg-2027','2027-05-16','2027-05-22'],
    ['roland-garros-2027','2027-05-23','2027-06-06'],
    ['bastad-wta-2027','2027-07-05','2027-07-10'],
    ['umag-2027','2027-07-09','2027-07-18'],
    ['gstaad-2027','2027-07-10','2027-07-18'],
    ['bastad-atp-2027','2027-07-11','2027-07-18'],
    ['kitzbuhel-wta-2027','2027-07-11','2027-07-18'],
    ['kitzbuhel-atp-2027','2027-07-17','2027-07-24'],
  ]);
  assert.ok(clay.every(t=>t.status==='published'));
  assert.deepEqual(clay.map(tournamentRegion),['south','south','south','north','north','africa',...Array(6).fill('europe'),'africa',...Array(10).fill('europe')]);
  assert.deepEqual(upcomingTournaments('2027-05-03','clay').map(t=>t.city),['Rome','Geneva','Hamburg','Strasbourg','Paris','Båstad','Umag','Gstaad','Båstad','Kitzbühel','Kitzbühel']);
});

test('Umag uses the Croatian clock and distinguishes archive links from this edition',()=>{
  const stops=searchTournaments(tournaments,'Croatia');
  assert.ok(stops.some(t=>t.city==='Perth'));
  const stop=stops.find(t=>t.country==='Croatia')!;
  assert.equal(stop.city,'Umag');
  assert.equal(stop.directory?.playersYear,2026);
  assert.equal(stop.directory?.drawsYear,2026);
  assert.equal(londonStartLabel(stop,'2027-07-13','19:00'),'18:00');
  assert.equal(upcomingTournaments(Date.parse('2027-07-18T22:00Z')).includes(stop),false);
});

test('Båstad switches editions at Swedish midnight and links the organiser’s daily schedule',()=>{
  const [women,men]=searchTournaments(tournaments,'bastad');
  assert.deepEqual([women.category,men.category],['WTA 125','ATP 250']);
  assert.deepEqual(searchTournaments(tournaments,'bastad atp'),[men]);
  assert.deepEqual(searchTournaments(upcomingTournaments(Date.parse('2027-07-10T22:00Z')),'Båstad'),[men]);
  for(const event of [women,men]){
    assert.equal(tournamentRegion(event),'europe');
    assert.match(event.directory!.order!,/nordeaopen\.se\/.*order-of-play\/$/);
    assert.ok(event.directory!.players&&event.directory!.draws);
  }
});

test('the Alpine stops distinguish the Kitzbühel draws and convert both final days',()=>{
  const alpine=searchTournaments(tournaments,'alps');
  assert.deepEqual(alpine.map(t=>t.category),['ATP 250','WTA 125','ATP 250']);
  const [swiss,women,men]=alpine;
  assert.equal(swiss.directory?.playersYear,2026);
  assert.deepEqual(searchTournaments(alpine,'kitzbuhel wta'),[women]);
  assert.notEqual(women.directory?.players,men.directory?.players);
  assert.equal(londonStartLabel(women,women.end!,'11:30'),'10:30');
  assert.deepEqual(men.sessions![men.end!].map(time=>londonStartLabel(men,men.end!,time)),['09:30','12:00']);
  assert.deepEqual(searchTournaments(upcomingTournaments('2027-07-19'),'Alps'),[men]);
});

test('the Moroccan stops use Casablanca civil time and their own tour pages',()=>{
  const [marrakech,rabat]=upcomingTournaments('2026-12-20','africa');
  assert.deepEqual([marrakech.city,rabat.city],['Marrakech','Rabat']);
  assert.equal(wtaLinks(marrakech),null);
  assert.equal(marrakech.directory?.players,'https://grandprixhassan2.com/joueurs/');
  assert.equal(wtaLinks(rabat)?.draws,'https://www.wtatennis.com/tournaments/1005/rabat/2027/draws/');
  assert.equal(londonStartLabel(marrakech,'2027-03-29','14:00'),'15:00');
  assert.equal(londonStartLabel(rabat,'2027-04-30','15:15'),'16:15');
  assert.deepEqual(upcomingTournaments(Date.parse('2027-04-04T23:00Z'),'africa'),[marrakech,rabat]);
  assert.deepEqual(upcomingTournaments(Date.parse('2027-04-05T00:00Z'),'africa'),[rabat]);
  assert.equal(upcomingTournaments(Date.parse('2027-05-03T00:00Z'),'africa').length,0);
});

test('all four Slams offer tournament directories alongside any WTA edition links',()=>{
  const slams=upcomingTournaments('2026-12-20','slams');
  const hosts=['ausopen.com','www.rolandgarros.com','www.wimbledon.com','www.usopen.org'];
  assert.deepEqual(slams.map(e=>new URL(e.directory!.players).hostname),hosts);
  assert.deepEqual(slams.map(e=>new URL(e.directory!.draws!).hostname),hosts);
});

test('the European women’s clay events link to the right draw and player list',()=>{
  const events=upcomingTournaments('2026-12-20','wta').filter(t=>t.surface==='Clay'&&tournamentRegion(t)==='europe');
  assert.deepEqual(events.map(t=>t.city),['Rouen','Madrid','Rome','Strasbourg','Paris']);
  for(const t of events){
    assert.match(wtaLinks(t)!.players,/\/2027\/player-list\/$/);
    assert.match(wtaLinks(t)!.draws,/\/2027\/draws\/$/);
    assert.match(sessionInLondon(t,t.start!,'15:30')!,/14:30/);
  }
});

test('the final day is local to the tournament even when it differs from London',()=>{
  const ny=tournaments.find(t=>t.id==='us-open-2027')!;
  const evening=Date.parse('2027-09-13T01:00:00Z');
  assert.equal(tournamentStatus(ny,evening),'In progress');
  assert.ok(upcomingTournaments(evening).includes(ny));
  assert.ok(!upcomingTournaments(Date.parse('2027-09-13T04:00:00Z')).includes(ny));
  assert.ok(!upcomingTournaments(Date.parse('2027-01-31T14:00:00Z')).some(t=>t.city==='Melbourne'));
  assert.match(tourClock('London',evening),/Mon.*02:00/);
  assert.match(tourClock('New York',evening),/Sun.*21:00/);
});

test('the British grass season spans six events with every stop on London time',()=>{
  const grass=upcomingTournaments('2026-12-19','grass').filter(t=>t.country==='UK');
  assert.deepEqual(grass.map(t=>[t.city,t.start,t.end]),[
    ['Birmingham','2027-05-29','2027-06-06'],
    ['London','2027-06-05','2027-06-20'],
    ['Ilkley','2027-06-06','2027-06-13'],
    ['Nottingham','2027-06-12','2027-06-20'],
    ['Eastbourne','2027-06-19','2027-06-26'],
    ['London','2027-06-28','2027-07-11'],
  ]);
  const eve=Date.parse('2027-06-06T22:59:00Z');
  assert.ok(grass.every(t=>t.surface==='Grass'&&tournamentRegion(t)==='europe'&&tourClock(t.city,eve)===tourClock('London',eve)));
  assert.equal(upcomingTournaments(eve,'grass').filter(t=>t.country==='UK').length,6);
  assert.equal(upcomingTournaments(eve+60000,'grass').filter(t=>t.country==='UK').length,5);
  assert.deepEqual(grass.filter(t=>t.status==='published').map(t=>t.city),['Ilkley','London']);
});

test('grass draws cover mixed and women’s events without replacing the date sources',()=>{
  const grass=upcomingTournaments('2026-12-20','wta').filter(t=>t.surface==='Grass');
  assert.equal(grass.length,7);
  assert.deepEqual(searchTournaments(upcomingTournaments('2026-12-20','grass'),'WTA'),grass);
  for(const t of grass) {
    assert.match(wtaLinks(t)!.players,/\/2027\/player-list\/$/);
    assert.match(wtaLinks(t)!.draws,/\/2027\/draws\/$/);
    if(t.clubId)assert.notEqual(t.source,t.wta);
  }
  assert.deepEqual(grass.filter(t=>t.country==='Germany').map(t=>t.start),['2027-06-14','2027-06-20']);
});

test('continental grass venues have local dates, final starts and London conversions',()=>{
  const grass=upcomingTournaments('2026-12-19','grass');
  assert.equal(grass.length,12);
  const stops=grass.filter(t=>t.country!=='UK');
  assert.deepEqual(stops.map(t=>t.city),['Rosmalen','Stuttgart','Halle','Berlin','Santa Ponça','Bad Homburg']);
  for (const t of stops) {
    assert.equal(tournamentRegion(t),'europe');
    assert.match(sessionInLondon(t,t.end!,'12:00')!,/11:00/);
  }
  assert.deepEqual(stops[0].sessions?.['2027-06-13'],['12:00']);
  assert.deepEqual(tourMonths(grass),['2027-05','2027-06','2027-07']);
  assert.deepEqual(tourMonths([stops[0]]),['2027-06']);
  assert.deepEqual(tourMonths([]),[]);
});

test('USA diary includes both coasts and ends at midnight in California',()=>{
  const usa=upcomingTournaments('2026-12-19','usa');
  assert.deepEqual(usa.map(t=>t.city),['Frisco','Delray Beach','Indian Wells','Miami Gardens','Charleston','Houston','Washington','Mason','Winston-Salem','New York','Inglewood']);
  assert.deepEqual(usa.filter(t=>['Frisco','Charleston','Mason','Inglewood'].includes(t.city)).map(t=>[t.start,t.end]),[
    ['2027-02-06','2027-02-14'],['2027-03-27','2027-04-04'],['2027-08-10','2027-08-22'],['2027-09-24','2027-09-26'],
  ]);
  const last=Date.parse('2027-09-27T06:59:00Z');
  assert.deepEqual(upcomingTournaments(last,'usa').map(t=>t.id),['laver-cup-2027']);
  assert.deepEqual(upcomingTournaments(last+60000,'usa'),[]);
  assert.match(tourClock('Frisco',last),/Mon.*01:59/);
  assert.match(tourClock('Mason',last),/Mon.*02:59/);
  assert.match(tourClock('Charleston',last),/Mon.*02:59/);
  assert.match(tourClock('Inglewood',last),/Sun.*23:59/);
});

test('a local tour shortlist reads only recognised tournament ids',()=>{
  for(const input of [null,'bad','{}','[12,null,false]']) assert.deepEqual(readTourFavourites(input),[]);
  assert.deepEqual(readTourFavourites('["charleston-2027","charleston-2027","other"]'),['charleston-2027']);
});

test('January events use each host’s own dates and switch off at local midnight',()=>{
  const events=upcomingTournaments('2026-12-19','oceania');
  assert.deepEqual(events.map(t=>t.city).sort(),['Adelaide','Auckland','Brisbane','Canberra','Hobart','Melbourne','Perth','Sydney']);
  assert.deepEqual(events.filter(t=>t.name.startsWith('United Cup')).map(t=>[t.city,t.start,t.end]),[
    ['Perth','2027-01-01','2027-01-06'],['Sydney','2027-01-02','2027-01-10']]);
  const auckland=(time:string)=>upcomingTournaments(Date.parse(time),'oceania').some(t=>t.city==='Auckland');
  assert.ok(auckland('2027-01-16T10:59:59Z'));
  assert.ok(!auckland('2027-01-16T11:00:00Z'));
});

test('venue sessions respect date changes, half hours and invalid or ambiguous times',()=>{
  const city=(name:string)=>tournaments.find(t=>t.city===name)!;
  assert.match(sessionInLondon(city('Auckland'),'2027-01-04','11:00')!,/3 Jan.*22:00/);
  assert.match(sessionInLondon(city('Adelaide'),'2027-01-11','11:00')!,/11 Jan.*00:30/);
  assert.equal(sessionInLondon(city('Perth'),'2027-01-07','09:00'),null);
  assert.equal(sessionInLondon(city('Perth'),'2027-01-03','24:01'),null);
  const us={...city('New York'),start:'2027-01-01',end:'2027-12-31'};
  assert.equal(sessionInLondon(us,'2027-02-29','10:00'),null);
  assert.equal(sessionInLondon(us,'2027-03-14','02:30'),null);
  assert.equal(sessionInLondon(us,'2027-11-07','01:30'),null);
});

test('Gulf stops include both Doha and Dubai draws and use each host clock',()=>{
  const gulf=upcomingTournaments('2026-12-19','gulf');
  assert.deepEqual(gulf.map(t=>t.id),['abu-dhabi-2027','doha-wta-2027','dubai-wta-2027','doha-atp-2027','dubai-atp-2027']);
  assert.match(sessionInLondon(gulf[1],'2027-02-08','19:00')!,/16:00/);
  assert.match(sessionInLondon(gulf[2],'2027-02-15','19:00')!,/15:00/);
  assert.equal(gulf[3].venue,gulf[1].venue);
  assert.deepEqual(gulf[3].sessions?.['2027-02-18'],['15:00','19:30']);
  assert.equal(londonStartLabel(gulf[3],'2027-02-20','18:00'),'15:00');
  assert.equal(gulf[3].directory?.order,'https://www.atpqataropen.com/order-of-play');
  assert.deepEqual(upcomingTournaments('2027-02-21','gulf').map(t=>t.id),['dubai-atp-2027']);
});

test('published venue starts fall inside the draw and convert to London time',()=>{
  const events=tournaments.filter(t=>t.sessions);
  assert.deepEqual(upcomingTournaments('2026-12-19','sessions').map(t=>t.id).sort(),events.map(t=>t.id).sort());
  const barcelona=events.find(t=>t.city==='Barcelona')!;
  const geneva=events.find(t=>t.city==='Geneva')!;
  assert.deepEqual(barcelona.sessions!['2027-04-15'],['11:00','19:30']);
  assert.match(sessionInLondon(barcelona,'2027-04-15','19:30')!,/18:30/);
  assert.deepEqual(geneva.sessions!['2027-05-22'],['12:30','15:00']);
  assert.match(sessionInLondon(geneva,'2027-05-22','15:00')!,/14:00/);
  assert.deepEqual(events.map(t=>t.id).sort(),['barcelona-2027','brisbane-2027','canberra-2027','charleston-2027','dallas-2027','delray-2027','doha-atp-2027','dubai-atp-2027','dubai-wta-2027','geneva-2027','hobart-2027','hong-kong-atp-2027','houston-2027','indian-wells-2027','kitzbuhel-atp-2027','kitzbuhel-wta-2027','libema-2027','montpellier-2027','munich-2027','rio-2027','rotterdam-2027','united-cup-perth-2027','united-cup-sydney-2027']);
  for(const event of events){
    assert.ok(event.start && event.end);
    for(const [day,times] of Object.entries(event.sessions!)){
      assert.ok(day>=event.start && day<=event.end);
      assert.deepEqual(times,[...new Set(times)].sort());
      for(const time of times)assert.ok(sessionInLondon(event,day,time));
    }
  }
  const rio=events.find(t=>t.id==='rio-2027')!;
  assert.ok(rio.end);
  assert.match(sessionInLondon(rio,rio.end,rio.sessions![rio.end][0])!,/21 Feb.*20:30/);
});

test('US clay week connects the announced players and the Charleston session starts',()=>{
  const diary=upcomingTournaments('2026-12-22');
  const pair=searchTournaments(diary,'US clay week');
  assert.deepEqual(pair.map(t=>t.city),['Charleston','Houston']);
  const [charleston,houston]=pair;
  assert.deepEqual(charleston.entries,['Jessica Pegula','Iva Jovic','Emma Navarro']);
  assert.deepEqual(houston.entries,['Tommy Paul','Frances Tiafoe','Learner Tien']);
  assert.deepEqual(searchTournaments(diary,'Iva Jovic').map(t=>t.city),['Auckland','Melbourne','Charleston']);
  assert.deepEqual(searchTournaments(diary,'Tommy Paul').map(t=>t.city),['Auckland','Melbourne','Houston']);
  assert.equal(Object.values(charleston.sessions!).flat().length,14);
  assert.equal(londonStartLabel(charleston,'2027-03-27','11:00'),'15:00');
  assert.equal(londonStartLabel(charleston,'2027-03-28','11:00'),'16:00');
  assert.equal(londonStartLabel(charleston,'2027-04-02','18:00'),'23:00');
  assert.deepEqual(charleston.sessions!['2027-04-04'],['11:00']);
});

test('US starts reflect the British clock change and next-day sessions',()=>{
  const houston=tournaments.find(t=>t.city==='Houston')!;
  const delray=tournaments.find(t=>t.city==='Delray Beach')!;
  assert.equal(londonStartLabel(delray,'2027-02-17','18:00'),'23:00');
  assert.equal(londonStartLabel(houston,'2027-03-27','11:00'),'16:00');
  assert.equal(londonStartLabel(houston,'2027-03-28','11:00'),'17:00');
  assert.equal(londonStartLabel(houston,'2027-03-30','18:00'),'00:00 +1 day');
  assert.match(sessionInLondon(houston,'2027-03-30','18:00')!,/31 Mar.*00:00/);
});

test('Mexican WTA dates support accent-free search, draw links and London overnight starts',()=>{
  const events=upcomingTournaments('2026-12-20','north');
  const women=searchTournaments(events,'mexico wta');
  assert.deepEqual(women.map(t=>[t.city,t.start,t.end]),[
    ['Mérida','2027-02-22','2027-02-28'],['Monterrey','2027-08-22','2027-08-28'],['Guadalajara','2027-09-12','2027-09-18'],
  ]);
  assert.deepEqual(searchTournaments(events,'merida'),[women[0]]);
  assert.deepEqual(searchTournaments(events,'Zapopan'),[women[2]]);
  for(const [i,event] of women.entries()){
    assert.equal(wtaLinks(event)?.draws,event.source+'draws/');
    assert.equal(wtaLinks(event)?.players,event.source+'player-list/');
    assert.match(sessionInLondon(event,event.start!,'19:00')!,[/23 Feb.*01:00/,/23 Aug.*02:00/,/13 Sep.*02:00/][i]);
  }
});

test('North American diary covers both Canadian draws and both Mexican time zones',()=>{
  const events=upcomingTournaments('2026-12-19','north');
  assert.equal(events.length,18);
  const [acapulco,cabo,montreal,toronto]=events.filter(t=>t.country!=='USA'&&!wtaLinks(t));
  assert.deepEqual([acapulco,cabo,montreal,toronto].map(t=>[t.id,t.start,t.end]),[
    ['acapulco-2027','2027-02-20','2027-02-27'],
    ['los-cabos-2027','2027-07-24','2027-07-31'],
    ['montreal-2027','2027-07-31','2027-08-12'],
    ['toronto-2027','2027-07-31','2027-08-12'],
  ]);
  assert.match(sessionInLondon(acapulco,acapulco.start!,'19:30')!,/21 Feb.*01:30/);
  assert.match(sessionInLondon(cabo,cabo.start!,'19:30')!,/25 Jul.*03:30/);
  for(const event of [montreal,toronto])assert.match(sessionInLondon(event,event.end!,'19:30')!,/13 Aug.*00:30/);
  assert.deepEqual(searchTournaments(events,'Montreal wta'),[montreal]);
  assert.deepEqual(searchTournaments(events,'NATIONAL bank'),[montreal,toronto]);
  assert.deepEqual(searchTournaments(events,'stadium Sobeys'),[toronto]);
  assert.deepEqual(searchTournaments(events,'Grass'),[]);
  assert.deepEqual(searchTournaments(events,' '),events);
});

test('player lists cover both Hong Kong visits and Rotterdam’s published indoor sessions',()=>{
  const lists=upcomingTournaments('2026-12-21','players');
  assert.deepEqual(lists,upcomingTournaments('2026-12-21').filter(t=>t.directory||wtaLinks(t)));
  const [winter,autumn]=lists.filter(t=>t.city==='Hong Kong');
  assert.match(winter.directory!.draws!,/main-draw-singles/);
  assert.match(wtaLinks(autumn)!.players,/1074\/hong-kong/);
  assert.equal(londonStartLabel(winter,'2027-01-08','13:30'),'05:30');
  const ahoy=lists.find(t=>t.city==='Rotterdam')!;
  assert.deepEqual(ahoy.sessions?.['2027-02-13'],['13:00','19:30']);
  assert.equal(londonStartLabel(ahoy,'2027-02-13','19:30'),'18:30');
});

test('East Asia keeps simultaneous tournaments distinct and uses each venue clock',()=>{
  const events=upcomingTournaments('2026-12-19','asia');
  const byId=(id:string)=>events.find(e=>e.id===id+'-2027')!;
  assert.deepEqual(events.map(e=>e.city),['Hong Kong','Seoul','Chengdu','Hangzhou','Beijing','Beijing','Tokyo','Shanghai','Wuhan','Osaka','Tokyo','Hong Kong']);
  assert.deepEqual(upcomingTournaments('2027-10-06','asia').map(e=>e.city),['Beijing','Shanghai','Wuhan','Osaka','Tokyo','Hong Kong']);
  const instant=Date.parse('2027-10-05T15:00:00Z');
  const active=upcomingTournaments(instant,'asia');
  assert.ok(active.includes(byId('beijing'))&&active.includes(byId('beijing-wta'))&&!active.includes(byId('tokyo')));
  assert.match(sessionInLondon(byId('tokyo'),'2027-10-02','19:00')!,/11:00/);
  assert.match(sessionInLondon(byId('beijing'),'2027-10-02','19:00')!,/12:00/);
  assert.equal(londonStartLabel(byId('tokyo-wta'),'2027-10-30','19:00'),'11:00');
  assert.equal(londonStartLabel(byId('tokyo-wta'),'2027-10-31','19:00'),'10:00');
  assert.equal(londonStartLabel(byId('hong-kong'),'2027-11-01','19:00'),'11:00');
  assert.equal(upcomingTournaments('2027-11-08','asia').length,0);
});

test('WTA draws and player lists belong to the right edition and tour',()=>{
  const east=upcomingTournaments('2026-12-20','asia');
  const wta=east.filter(t=>wtaLinks(t));
  assert.deepEqual(wta.map(t=>[t.city,t.start,t.end]),[
    ['Seoul','2027-09-20','2027-09-26'],['Beijing','2027-09-29','2027-10-10'],
    ['Wuhan','2027-10-11','2027-10-17'],['Osaka','2027-10-18','2027-10-24'],
    ['Tokyo','2027-10-25','2027-10-31'],['Hong Kong','2027-11-01','2027-11-07'],
  ]);
  for(const event of east){
    if(event.category.startsWith('ATP'))assert.equal(wtaLinks(event),null);
    else assert.deepEqual(wtaLinks(event),{players:event.source+'player-list/',draws:event.source+'draws/'});
  }
});

test('indoor winter stops list match starts and link announced singles players',()=>{
  const stops=upcomingTournaments('2026-12-22');
  const [arena,ahoy,dallas]=upcomingTournaments('2026-12-22','indoor');
  assert.equal(ahoy.entries?.length,7);
  assert.deepEqual(searchTournaments(stops,'Felix Auger Aliassime').map(t=>t.city),['Perth','Melbourne','Rotterdam']);
  assert.deepEqual(searchTournaments(stops,'Tallon Griekspoor').map(t=>t.city),['Melbourne','Rotterdam']);
  assert.equal(Object.values(arena.sessions!).flat().length,9);
  assert.equal(londonStartLabel(arena,arena.end!,'15:00'),'14:00');
  assert.equal(Object.values(dallas.sessions!).flat().length,15);
  assert.deepEqual(nextTourSession(dallas,Date.parse('2027-02-12T18:01Z')),{date:'2027-02-12',time:'19:00'});
  assert.match(sessionInLondon(dallas,'2027-02-12','19:00')!,/13 Feb.*01:00/);
});

test('indoor events have separate Paris draws and respect local clocks over the European change',()=>{
  const indoor=upcomingTournaments('2026-12-19','indoor');
  assert.deepEqual(indoor.map(t=>t.city),['Montpellier','Rotterdam','Frisco','Rouen','Inglewood','Stockholm','Basel','Vienna','Paris']);
  assert.deepEqual(searchTournaments(indoor,'indoor clay').map(t=>t.id),['rouen-2027']);
  const europe=indoor.filter(t=>tournamentRegion(t)==='europe'&&t.surface==='Hard');
  assert.deepEqual(europe.map(t=>[t.start,t.end]),[
    ['2027-01-31','2027-02-07'],['2027-02-06','2027-02-14'],['2027-10-18','2027-10-24'],['2027-10-25','2027-10-31'],
    ['2027-10-25','2027-10-31'],['2027-11-01','2027-11-07'],
  ]);
  for(const stop of europe)assert.match(sessionInLondon(stop,stop.end!,'19:30')!,/18:30/);
  assert.equal(sessionInLondon(europe.find(t=>t.city==='Vienna')!,'2027-10-31','02:30'),null);
  assert.deepEqual(searchTournaments(tournaments,'Paris indoor').map(t=>t.id),['paris-masters-2027']);
  assert.deepEqual(upcomingTournaments('2027-11-01','indoor').map(t=>t.id),['paris-masters-2027']);
  assert.deepEqual(upcomingTournaments('2027-11-08','indoor'),[]);
});
