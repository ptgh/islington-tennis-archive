import test from 'node:test';
import assert from 'node:assert/strict';
import { hubServices, matchingServices, mappedServices, servicesForVenue } from './hub.ts';
import { centreCoaches } from './centre.ts';
import { venues } from './venues.ts';
import { busRoutes } from './busRoutes.ts';

test('coaching providers resolve to existing courts, including both centre options',()=>{
  for(const service of hubServices.filter(s=>s.kind==='coaching')){
    assert.ok(service.venueId);
    assert.ok(venues.some(v=>v.id===service.venueId),service.name);
  }
  const profiles=servicesForVenue('islington-tennis-centre').filter(s=>s.registeredCoach);
  assert.deepEqual(profiles.map(p=>p.phone).sort(),centreCoaches.map(c=>c.phone).sort());
  assert.ok(servicesForVenue('islington-tennis-centre').some(s=>s.id==='better-courses'));
  assert.equal(servicesForVenue('tufnell-park').length,0);
});

test('collection services never become shop pins and mapped shops have addresses',()=>{
  assert.ok(!mappedServices.some(s=>s.id==='sweet-spot-stringer'));
  for(const service of mappedServices){
    assert.ok(service.address);
    assert.ok(service.lat>51.50&&service.lat<51.60);
    assert.ok(service.lng>-.17&&service.lng<-.06);
  }
});

test('hub handoffs remain sourced external links',()=>{
  assert.equal(new Set(hubServices.map(s=>s.id)).size,hubServices.length);
  for(const service of hubServices){
    assert.equal(new URL(service.url).protocol,'https:');
    assert.ok(service.sources.length>0);
    assert.ok(service.note);
  }
});

test('bus paths can be rendered without invalid coordinates or duplicate segments',()=>{
  assert.equal(new Set(busRoutes.map(r=>r.id)).size,busRoutes.length);
  for(const route of busRoutes){
    assert.equal(new URL(route.url).hostname,'tfl.gov.uk');
    assert.ok(route.points.length>=2);
    route.points.forEach(([lng,lat],i)=>{
      assert.ok(Number.isFinite(lng)&&Number.isFinite(lat));
      assert.ok(lng>=-.17&&lng<=-.06&&lat>=51.51&&lat<=51.60);
      if(i)assert.notDeepEqual(route.points[i],route.points[i-1]);
    });
  }
});

test('map services and directory narrow together by name, venue and skill',()=>{
  const hire=matchingServices('gear',{search:'  HIRE ',level:''});
  assert.deepEqual(hire.map(s=>s.id),['centre-racquet-hire','hackney-tennis-shop','all-things-tennis-regents']);
  assert.ok(mappedServices.some(s=>s.id===hire[0].id));
  const filter={search:'Gorman',level:'beginner'};
  assert.equal(matchingServices('coaching',filter).length,1);
  assert.equal(matchingServices('coaching',filter,'highbury-fields').length,0);
  assert.equal(matchingServices('coaching',{...filter,level:'advanced'}).length,0);
});

test('coaching focus includes all-ages coaches without assigning unsupported specialisms',()=>{
  const focus=(level:string)=>matchingServices('coaching',{search:'',level}).map(s=>s.name);
  for(const level of ['beginner','advanced','intermediate','junior']){
    assert.ok(focus(level).includes('Mukember Musa'));
  }
  assert.deepEqual(focus('disability'),['David Vellala']);
  assert.ok(!focus('advanced').includes('Scott Gorman'));
});
