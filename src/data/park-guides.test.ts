import test from 'node:test';
import assert from 'node:assert/strict';
import { parkGuides, parkGuide } from './parkGuides.ts';
import { otherCourtSites } from './otherCourts.ts';
import { venues } from './venues.ts';
import { hubServices } from './hub.ts';

test('nearby park bookings use named mapped courts and stay separate from Better venues',()=>{
  assert.equal(parkGuide('parliament-hill-school'),undefined);
  assert.equal(new Set(parkGuides.map(p=>p.id)).size,3);
  for(const p of parkGuides){
    const site=otherCourtSites.find(s=>s.id===p.id);
    assert.equal(site?.name,p.name);
    assert.ok(site?.courtIds.length);
    assert.ok(!venues.some(v=>v.id===p.id));
    assert.equal(parkGuide(p.id),p);
    assert.match(p.booking,/^https:\/\/clubspark\.lta\.org\.uk\/[^/]+\/Booking\/BookBy(Date|Court)$/i);
    for(const url of [p.info,p.players.url,p.lessons.url]){
      assert.ok(['https://clubspark.lta.org.uk','https://www.hackneytennis.co.uk'].includes(new URL(url).origin));
    }
  }
  const park=parkGuide('clissold-park')!;
  const shop=hubServices.find(s=>s.id===park.shopId);
  assert.equal(shop?.kind,'gear');
  assert.ok(shop?.sources.some(s=>s.url===park.info));
});
