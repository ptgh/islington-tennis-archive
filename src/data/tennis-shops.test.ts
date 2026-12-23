import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import * as THREE from 'three';
import { guideAnswer, suggestions } from './guideAnswers.ts';
import { mappedServices, matchingServices } from './hub.ts';
import { venues } from './venues.ts';
import { projectPoint } from '../scene/courtGeometry.ts';
import { boroughBounds, boroughGeography, containsPoint, courtPicker, otherCourtPins, westernLimit, type BoroughCell } from '../scene/boroughGeometry.ts';
import { createBoroughMaterials, createBoroughTile } from '../scene/createBoroughTile.ts';

const wigmore = 'wigmore-sports', york = 'all-things-tennis-regents';

test('Gear and Ask find the same shops with or without punctuation', () => {
  for (const [phrase, id] of [['All things tennis regents park', york], ['Wigmore Street', wigmore], ['York Bridge', york]]) {
    assert.deepEqual(matchingServices('gear', { search: phrase, level: '' }).map(s => s.id), [id]);
  }
  const answer = guideAnswer('is all things tennis regents park on this map');
  assert.deepEqual(answer?.shopIds, [york]);
  assert.match(answer!.text, /^Yes\..*York Bridge/);
  assert.deepEqual(guideAnswer('Show me All Things Tennis at Regent’s Park, please')?.shopIds, [york]);
  assert.deepEqual(guideAnswer('Where is the tennis shop in Regents Park?')?.shopIds, [york]);
  assert.deepEqual(guideAnswer('Are Wigmore Sports and All Things Tennis on the map?')?.shopIds, [wigmore, york]);
  assert.match(guideAnswer('Where is Wigmore Sports?')!.text, /39 Wigmore Street/);
  assert.ok(!guideAnswer('tennis shops')!.shopIds!.includes('sweet-spot-stringer'));
  for (const q of ['Is Wigmore Sports open?', 'Wigmore Sports and an unknown shop', 'Can I hire a racquet at Regent’s Park?']) {
    assert.equal(guideAnswer(q), undefined);
  }
});

test('all four suggested questions have relevant answers without the online guide', () => {
  assert.equal(suggestions.length, 4);
  const topics = [/Spa Fields.*Free play/, /Islington Tennis Centre.*indoor/, /Union Chapel.*Estorick/, /Play together.*partner/];
  suggestions.forEach((question, i) => assert.match(guideAnswer(question)!.text, topics[i]));
});

test('each shop pin reaches its host footprint and the correct Blender frontage', () => {
  const materials = createBoroughMaterials();
  try {
    for (const [id, hostId, name] of [[wigmore, -22326400, 'Wigmore Sports'], [york, 26841454, 'All Things Tennis']] as const) {
      const shop = mappedServices.find(s => s.id === id)!;
      const [x, z] = projectPoint(shop.lng, shop.lat);
      assert.ok(x >= westernLimit(z) && x <= boroughBounds.maxX && z >= boroughBounds.minZ && z <= boroughBounds.maxZ);
      if (id === wigmore) assert.equal(westernLimit(z), boroughBounds.minX);
      else assert.ok(x < boroughBounds.minX);
      const size = boroughGeography.cellSize;
      const cell = boroughGeography.cells.find(c => c.id === Math.floor(x / size) + '_' + Math.floor(z / size))!;
      const data: BoroughCell = JSON.parse(fs.readFileSync('public/' + cell.url, 'utf8'));
      const host = data.buildings.find(b => b.id === hostId)!;
      assert.ok(containsPoint(x, z, host.points) && !host.holes?.some(h => containsPoint(x, z, h)));
      const tile = createBoroughTile({ buildings: [host], roads: [], parks: [], trees: [], railways: [], water: [] }, materials);
      try {
        const front = tile.root.getObjectByName(name) as THREE.InstancedMesh;
        assert.equal(front.count, 1);
        const matrix = new THREE.Matrix4();
        front.getMatrixAt(0, matrix);
        const normal = new THREE.Vector3(0, 0, 1).transformDirection(matrix);
        assert.ok(id === wigmore ? normal.z < -.9 : normal.x > .9);
        const terrace = tile.root.getObjectByName('York Bridge veranda') as THREE.InstancedMesh | undefined;
        assert.equal(terrace?.count ?? 0, id === york ? 4 : 0);
      } finally { tile.dispose(); }
    }
  } finally { materials.dispose(); }
});

test('all twelve Regent’s Park courts remain reachable and individually selectable', () => {
  const site = otherCourtPins.find(p => p.id === 'regents-park')!;
  const pick = courtPicker(venues);
  assert.equal(site.courts.length, 12);
  for (const c of site.courts) {
    assert.ok(c.x >= westernLimit(c.z));
    const hit = pick(c.x, c.z);
    assert.equal(hit?.id, site.id);
    assert.equal(hit?.courtId, c.id);
  }
});
