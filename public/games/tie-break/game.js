// Adapted from Pixel Plays by Amir Mushich (MIT). See LICENSE.txt and README.md.
import { MAP_EDGE, serverForPoint, matchWinner, targetIsIn, pointerTarget, shotRange, serveRange, placementLabel, dragTarget, moveDrag, canQueueReturn, volleyContact,
  drillTargets, practiceFocus, retryRing, retryGuide, targetRadius, hitsTarget, targetCorrection, moveAim, padAim } from './rules.js';
import { newMatch, server, award, pointCall, pointLabels, scoreColumns, inTieBreak, pressure, opponents, shots, collectionPlan, matchConditions, shotWeather, hitsMatchNet } from './match.js';
import { movePlayer, inReach, contactDepth, forehandSide, recoveryPace, receivingStance, assistedReturn, prepareReturn } from './footwork.js';
import { connectPad } from './gamepad.js';
import { courtSound } from './courtSound.js';
import { intervals } from './intervals.js';
import { pointReplay } from './replay.js';

const life = intervals();
const still = matchMedia('(prefers-reduced-motion: reduce)');

const COURT_X = 11, COURT_Y = 4.6, SERVICE_X = 6, APRON_X = 13.2, APRON_Y = 8.4;
// Match the actual mapped enclosure while keeping the same canvas and
// playing coordinates. Report the clay corners, without the grass margin.
const aspect = Number(new URLSearchParams(location.search).get('aspect'));
const onMap = aspect >= 1 && aspect <= 3;
if (onMap) {
  const halfWidth = (APRON_X + APRON_Y) / (1 + aspect);
  courtScale.x = halfWidth * aspect / APRON_X;
  courtScale.y = halfWidth / APRON_Y;
  document.documentElement.classList.add('on-map');
}
const diagonalSpan = (project(APRON_X, -APRON_Y, 0).sx - project(-APRON_X, APRON_Y, 0).sx) / W;
const localScale = {...courtScale};

const NET_Y = 5.2, NET_Z = 1.03, FENCE_X = -13.4, FENCE_Y = -8.8, FENCE_Z = 3.2;
const GRAVITY = 14, BALL_R = .22, BOUNCE_UP = .7, BOUNCE_ALONG = .55;
// Wait and recover behind the line. The actual bounce still draws the
// receiver forward for short balls and the approach takes them to net.
const BASE_X = COURT_X + .8, REACH_X = 1.3, REACH_Y = .45;
const SLOW_T = 1.25, FAST_T = .72, SLOW_WINDOW = .7, FAST_WINDOW = .42, PACE_RALLY = 14;
const SHOT_X = 7.2, SERVE_X = 4.4;
const TOSS_VZ = 7.2;
const BOT_REACH = .8, PLAYER_SPEED = 16;

const TEAM = [
  { shirt: [240, 234, 218], stripe: [188, 60, 44], legs: [236, 230, 214], hair: [38, 28, 24], skin: [222, 170, 132], racket: [150, 42, 34] },
  { shirt: [40, 72, 110], stripe: [226, 228, 224], legs: [30, 48, 76], hair: [120, 112, 104], skin: [196, 146, 110], racket: [24, 36, 56] },
];
const CROWD = [
  { x: 1.8, shirt: [214, 170, 62], stripe: [214, 170, 62], legs: [70, 64, 60], hair: [60, 44, 34], skin: [222, 170, 132] },
  { x: 3.3, shirt: [96, 132, 112], stripe: [226, 228, 214], legs: [48, 47, 58], hair: [150, 142, 130], skin: [196, 146, 110] },
  { x: 4.3, shirt: [168, 88, 104], stripe: [168, 88, 104], legs: [84, 72, 58], hair: [34, 28, 26], skin: [214, 164, 128] },
  { x: 7.7, shirt: [70, 96, 138], stripe: [240, 234, 218], legs: [60, 58, 64], hair: [92, 62, 40], skin: [222, 170, 132] },
  { x: 9.4, shirt: [226, 222, 208], stripe: [226, 222, 208], legs: [54, 74, 92], hair: [46, 36, 30], skin: [190, 140, 104] },
];
const BALL_COLOR = [216, 236, 72];
const CLAY_TONES = [[172, 90, 58], [181, 97, 62], [190, 104, 67], [199, 112, 73]];
const CLAY = [190, 104, 67], DIRT = [132, 100, 72], LINE = rgb(246, 238, 220);
const KIND_CLAY = 1, KIND_DIRT = 2;

function groundColor(x, y, ix, iy, i) {
  const fine = hash(ix, iy), ax = Math.abs(x), ay = Math.abs(y);
  if (onMap) {
    // Follow the apron all the way to its corners, with a short irregular verge.
    const edge = Math.max(ax / APRON_X, ay / APRON_Y);
    if (edge > MAP_EDGE || edge > MAP_EDGE - .025 * (fine + noise(x * 1.3, y * 1.3))) return 0;
  } else {
    const edge = Math.pow(Math.pow(ax / 16.2, 4) + Math.pow(ay / 11, 4), .25);
    const rough = edge + (noise(x * 1.3, y * 1.3) - .5) * .1;
    if (rough > 1.04 || (rough > .94 && fine < (rough - .94) / .1)) return 0;
  }
  if (ax <= APRON_X && ay <= APRON_Y) {
    kinds[i] = KIND_CLAY;
    const baseline = Math.abs(ax - COURT_X) < .09 && ay <= COURT_Y + .09;
    const sideline = Math.abs(ay - COURT_Y) < .09 && ax <= COURT_X;
    const service = Math.abs(ax - SERVICE_X) < .07 && ay <= COURT_Y;
    const centre = ay < .07 && ax <= SERVICE_X;
    if ((baseline || sideline || service || centre) && fine > .07) return LINE;
    // the baselines wear pale where players run, and the rest stays in close tones so dither never reads as a checkerboard
    const wear = Math.max(0, 1 - Math.abs(ax - BASE_X) / 1.4) * Math.max(0, 1 - ay / 6) * .34;
    const v = .46 + (noise(x * .6, y * .7) - .5) * .6 + wear + Math.sin(y * 4 + noise(x * .3, y) * 3) * .04;
    if (fine > .985) return rampOf(CLAY)[4];
    return rgb(...CLAY_TONES[clamp(Math.floor(v * 4 + (bayerAt(ix, iy) - .5) * .6), 0, 3)]);
  }
  const dirt = Math.max(ax - APRON_X, ay - APRON_Y);
  if (dirt < (.2 + noise(x * 2.2, y * 2.2) * .8) * (onMap ? .35 : 1)) {
    kinds[i] = KIND_DIRT;
    return rampOf(DIRT)[clamp(Math.floor(1.5 + (.25 + noise(x * 3, y * 3) * .6) * 2.4 + (bayerAt(ix, iy) - .5) * .9), 1, 4)];
  }
  kinds[i] = KIND_GRASS;
  const t = noise(x * .9, y * .9) * 1.15 + (fine - .5) * .55 - .08;
  return rgb(...GRASS[clamp(Math.floor(t * 4.2), 0, 3)]);
}
function fence(x0, y0, x1, y1) {
  const wire = rgb(116, 122, 116), steel = [92, 96, 94];
  const len = Math.hypot(x1 - x0, y1 - y0);
  for (let a = 0; a <= len; a += .035) for (let z = 0; z <= FENCE_Z; z += .035) {
    const f = (a + z) * 1.5, g = (a - z) * 1.5;
    if (f - Math.floor(f) > .11 && g - Math.floor(g) > .11) continue;
    const t = a / len;
    plot(lerp(x0, x1, t), lerp(y0, y1, t), z, wire);
  }
  for (let a = 0; a <= len + .01; a += 4) {
    const t = a / len, x = lerp(x0, x1, t), y = lerp(y0, y1, t);
    box(x - .07, y - .07, 0, x + .07, y + .07, FENCE_Z, steel, a | 0);
    castShadow(x, y, 1.2, .1);
  }
  capsule([x0, y0, FENCE_Z], [x1, y1, FENCE_Z], .05, .05, () => steel, 'solid');
}
function bake() {
  zb.fill(-1e9);
  pix.fill(rgb(255, 255, 255));
  for (let iy = 0; iy < H; iy++) for (let ix = 0; ix < W; ix++) {
    const g = unproject(ix + .5, iy + .5), i = iy * W + ix, c = groundColor(g.x, g.y, ix, iy, i);
    if (!c) continue;
    pix[i] = c; ground[i] = 1;
    zb[i] = project(g.x, g.y, 0).d;
  }
  growGrass();
  groundZ.set(zb);

  growTree(onMap ? -14 : -15, 2.6, .9, 300);
  growTree(3, onMap ? -9 : -10.3, .8, 260, 500);
  fence(FENCE_X, FENCE_Y, 13.2, FENCE_Y);
  fence(FENCE_X, FENCE_Y, FENCE_X, 8.4);

  // net: a mesh of single pixels under a white tape, so the ball stays visible behind it
  const netWire = rgb(58, 60, 62), tape = rgb(248, 244, 232);
  for (let y = -NET_Y; y <= NET_Y; y += .03) for (let z = .02; z <= NET_Z; z += .03) {
    const top = z > NET_Z - .13, f = y * 2.8, g = z * 3.4;
    if (top) plot(0, y, z, tape);
    else if (f - Math.floor(f) < .2 || g - Math.floor(g) < .24) plot(0, y, z, netWire);
  }
  for (const y of [-NET_Y, NET_Y]) box(-.08, y - .08, 0, .08, y + .08, NET_Z + .1, [44, 58, 54], y | 0);
  for (let y = -NET_Y; y <= NET_Y; y += .15) castShadow(0, y, .75, .09, 1, .5);

  // umpire on a high chair beside the net
  const chair = [130, 92, 56], chairDark = [96, 68, 44];
  for (const [x, y] of [[-.45, -7.1], [.45, -7.1], [-.45, -6.2], [.45, -6.2]]) box(x - .06, y - .06, 0, x + .06, y + .06, 1.7, chairDark, x * 5 | 0);
  box(-.55, -7.2, 1.7, .55, -6.1, 1.8, chair, 2);
  for (let z = .5; z < 1.7; z += .45) box(-.45, -6.2, z, .45, -6.14, z + .06, chairDark, 3);
  pendingShadows.length = 0;
  figure(0, -6.7, Math.PI / 2, { z: 1.8, scale: .85, armR: .4, armL: .3, stance: .04 }, { shirt: [60, 74, 74], stripe: [60, 74, 74], legs: [44, 44, 52], hair: [160, 152, 140], skin: [212, 166, 130] }, dynamicAdd);
  for (let z = 0; z < 1.8; z += .3) castShadow(0, -6.65, z, .45);

  // bench, bags and a basket of spare balls on the far side
  const seat = [156, 112, 66];
  box(-9.4, -8.5, .6, -5.2, -7.9, .72, seat, 7);
  box(-9.4, -8.55, .9, -5.2, -8.45, 1.45, [132, 92, 54], 8);
  for (const x of [-9.2, -5.5]) box(x, -8.45, 0, x + .14, -7.95, .6, [60, 56, 54], 9);
  for (let x = -9.2; x <= -5.4; x += .3) castShadow(x, -8.2, .66, .28);
  box(-8.6, -8.3, .72, -7.5, -7.95, 1.05, [64, 104, 92], 10);
  capsule([-6.2, -8.2, .8], [-6.2, -8.2, 1.25], .13, .1, () => [226, 226, 218], 'gloss');
  box(-3.9, -8.4, 0, -3, -7.6, .7, [120, 124, 118], 11);
  castShadow(-3.45, -8, .4, .55);
  for (let k = 0; k < 9; k++) sphere(-3.75 + hash(k, 3) * .6, -8.25 + hash(k, 4) * .5, .78, BALL_R * .85, BALL_COLOR, 'gloss');
  flushShadows();
  bakeOcclusion();
  staticShadow.set(shadowMask);
  applyShadows(groundZ);

  pristinePix.set(pix);
  bakedPix.set(pix);
  bakedZ.set(zb);
}
const pristinePix = new Uint32Array(W * H);

/* ---------- game state ---------- */
let challenge = new URLSearchParams(location.search).get('drill');
const withMatches = new URLSearchParams(location.search).get('play') === 'match';
const embeddedCourt = withMatches && window.parent !== window;
const venue = document.getElementById('venue');
const conditions = document.getElementById('conditions');
const camera = document.getElementById('camera'), replays = document.getElementById('replays');
const aimGuide = document.getElementById('aim-guide');
const locator = document.getElementById('locator'), replayBar = document.querySelector('#replay-bar i');
const replay = pointReplay();
let closeUp = false, autoReplay = !matchMedia('(prefers-reduced-motion: reduce)').matches;
const query = new URLSearchParams(location.search);
const floodlit = query.get('lit') === '1';
const home = new URLSearchParams(location.search).get('venue');
if (query.get('court')) venue.options[0].textContent = query.get('court');
if (home && [...venue.options].some(o => o.value === home && home !== 'local')) {
  venue.value = home;
  venue.options[0].remove();
}
document.documentElement.classList.toggle('with-matches', withMatches);
let targets = drillTargets(challenge);
const G = {
  manual: false, twoPlayer: false, showAim: false, format: 'set', level: 'club', match: null, classic: !withMatches,
  venue: venue.value, collection: null, grass: new URLSearchParams(location.search).get('surface') === 'grass',
  conditions: matchConditions(venue.value,floodlit,query.get('conditions')),
  serve: 'drive', rush: false, attack: false,
  drill: ['serve','return','plus','receive','change','volley'].includes(challenge) ? [] : null,
  follow: false,
  bounce: null, landings: [], misses: [], previousMisses: [], focus: undefined, shotTarget: null, paused: false, returns: 0, best: readBest(), autoServe: false, queuedHit: false,
  phase: 'serve-wait', score: [0, 0], first: 0, server: 0, faults: 0, side: 1, rally: 0, longest: 0,
  ball: null, lastBounce: null, timer: 0, time: 0, status: '', clap: 0, spark: 0, sparkAt: null, dust: [],
  who: [
    { hand: 'left', x: BASE_X, y: 0, shot: 'drive', aimPoint: null, swing: -1, serving: false, moved: 0, dir: Math.PI },
    { hand: 'right', x: -BASE_X, y: 0, shot: 'drive', aimPoint: null, swing: -1, serving: false, moved: 0, dir: 0, stretch: 0, react: 0, tx: -BASE_X, ty: 0 },
  ],
};

const nodes = {
  s: [document.getElementById('s0'), document.getElementById('s1')],
  d: [document.getElementById('d0'), document.getElementById('d1')],
  status: document.getElementById('status'),
};
const retry = document.getElementById('retry');
const switchDrill = document.getElementById('switch');
const plan = document.getElementById('plan');
plan.hidden = !onMap || window.parent === window;
const changing = () => !!G.drill && challenge === 'change';
const returning = () => !!G.drill && (challenge === 'return' || challenge === 'receive' || changing());
const volleying = () => !!G.drill && challenge === 'volley';
const plusOne = () => !!G.drill && (challenge === 'plus' || challenge === 'receive' || changing() || volleying());
// The returner plays shots two and four. The server plays one and three.
const canAimFollow = () => G.follow && G.phase === 'rally' && G.rally < (returning() ? 4 : 3);
function currentTarget() {
  const index = G.drill.length - (G.phase === 'point-end' || G.phase === 'over' ? 1 : 0);
  return G.follow ? targets[index].follow : targets[index];
}
const marks = targets.map(() => document.getElementById('marks').appendChild(document.createElement('i')));
const selectors = Array.from(document.querySelectorAll('[data-shot]'));
const approach = document.getElementById('approach');
const format = document.getElementById('format'), opponent = document.getElementById('opponent');
if (embeddedCourt) format.querySelector('[value="classic"]').remove();
const movement = document.getElementById('movement');
const run = document.getElementById('run');
const heldKeys = new Set();
const padRun = [null,null];
let touchRun, pads = [null,null], pairing = false, padLost = false;
let aimDrag = null;
let aimNudge = null;
const hasBoth = () => !pads.includes(null);
const endOf = i => i ? -1 : 1;
const playerNames = () => G.twoPlayer ? ['P1','P2'] : ['You','Rival'];
const victory = i => G.twoPlayer ? playerNames()[i] + ' wins' : i ? 'Rival wins' : 'You win';
function releaseFeet() {
  aimDrag = null;
  aimNudge = null;
  padRun.fill(null);
  touchRun = null;
  heldKeys.clear();
  run.firstElementChild.style.transform = '';
  for (const p of G.who) p.vx = p.vy = p.moved = 0;
}
function footwork(dt,i=0) {
  const p = G.who[i];
  const side = choosingServe(i) ? G.side : 0;
  const key = code => Number(!G.twoPlayer && heldKeys.has(code));
  const {mx,my,sprint} = (!G.twoPlayer && touchRun) || padRun[i] || {
    mx:key('KeyD')-key('KeyA'), my:key('KeyS')-key('KeyW'), sprint:key('ShiftLeft')||key('ShiftRight')
  };
  movePlayer(p,mx,my,G.baseline,sprint,side,dt,endOf(i),courtRenderer && G.match && projection);
  if (side) G.ball.y = p.y-forehandSide(p,endOf(i))*.42;
}
const choosingServe = (i=0) => G.phase === 'serve-wait' && G.server === i;
const receivingServe = () => embeddedCourt && G.match && !G.twoPlayer && G.server === 1 &&
  (G.phase === 'serve-wait' || G.phase === 'toss');
const canAimAhead = () => receivingServe() ||
  (embeddedCourt && G.match && !G.twoPlayer && G.phase === 'rally' && G.ball.by === 0 && !G.ball.hit);
const currentShot = i => choosingServe(i) ? G.serve : G.who[i].shot;
const shotLabel = (key,serve) => serve && key === 'drive' ? 'Flat' : serve && key === 'topspin' ? 'Kick' : key[0].toUpperCase()+key.slice(1);
const showCourt = () => !!G.match && G.venue !== 'local';
const stadium = () => showCourt() && G.venue !== 'indoor';
function renderShots() {
  if (!G.match) return;
  const serve = choosingServe();
  for (const button of selectors) {
    const key = button.dataset.shot;
    button.hidden = serve && (key === 'lob' || key === 'drop');
    button.textContent = shotLabel(key,serve);
    button.setAttribute('aria-pressed', String(key === currentShot(0)));
  }
  if (G.twoPlayer) {
    for (const i of [0,1]) document.getElementById('shot'+i).textContent = shotLabel(currentShot(i),choosingServe(i));
  }
  approach.hidden = G.manual;
  document.documentElement.classList.toggle('manual',G.manual);
  approach.setAttribute('aria-pressed', String(G.rush));
  approach.textContent = G.rush ? 'Stay back' : 'Rush net';
}
function setLine(m) {
  const sets = m.sets.map(pair => pair.join('–'));
  if (m.winner === null) sets.push(m.games.join('–'));
  return sets.join(sets.length > 3 ? ' ' : ' · ');
}
function renderHud() {
  document.documentElement.classList.toggle('full', !!G.match);
  if (!G.match) document.documentElement.classList.remove('manual');
  document.documentElement.classList.toggle('pixel', G.classic);
  document.getElementById('options').textContent = G.classic ? '3D match' : 'Match';
  document.documentElement.classList.toggle('paired', G.twoPlayer);
  const names = playerNames();
  document.querySelectorAll('.team span').forEach((el,i)=>el.textContent=names[i]);
  document.querySelectorAll('#match-stats thead th:not(:first-child)').forEach((el,i)=>el.textContent=names[i]);
  renderShots();
  document.documentElement.classList.toggle('drill', !!G.drill);
  document.documentElement.classList.toggle('returns', returning());
  document.documentElement.classList.toggle('plus-one', plusOne());
  document.documentElement.classList.toggle('change', changing());
  document.documentElement.classList.toggle('volley', volleying());
  document.documentElement.classList.toggle('drill-done', !!G.drill && G.phase === 'over');
  const misses = G.drill?.filter(hit => !hit).length;
  const canRetry = G.phase === 'over' && !!misses;
  document.documentElement.classList.toggle('can-retry', canRetry);
  if (canRetry) retry.textContent = misses === 1 ? 'Retry miss' : 'Retry misses';
  const restartLabel = G.drill ? 'Restart challenge' : G.match ? 'Restart match' : 'Restart tie-break';
  const restartButton = document.getElementById('restart');
  restartButton.setAttribute('aria-label', restartLabel);
  restartButton.title = restartLabel;
  if (G.drill) {
    const count = G.drill.length;
    document.getElementById('attempt').textContent = (plusOne() ? 'Pair ' : returning() ? 'Return ' : 'Serve ') + Math.min(count + (G.phase === 'point-end' ? 0 : 1), targets.length) + ' / ' + targets.length;
    document.getElementById('hits').textContent = (plusOne() ? 'Won ' : 'Hits ') + G.drill.filter(Boolean).length;
    marks.forEach((mark, i) => {
      mark.hidden = i >= targets.length;
      mark.className = i >= count ? '' : G.drill[i] ? 'hit' : 'miss';
      mark.textContent = i >= count ? '' : G.drill[i] ? '✓' : '×';
    });
    switchDrill.textContent = returning() ? 'Six serves' : 'Six returns';
    return;
  }
  document.getElementById('rally-count').textContent = G.rally;
  document.getElementById('best').textContent = G.best;
  let labels = G.match ? pointLabels(G.match) : G.score;
  document.getElementById('scoreboard').setAttribute('aria-label', G.match ? 'Match score' : 'Tie-break score');
  if (G.match) {
    const m = G.match;
    const line = document.getElementById('sets');
    if (m.winner !== null) {
      line.textContent = m.sets.length > 1 ? 'Final · ' + setLine(m) : 'Final';
      if (m.format === 'set') labels = m.sets[0].map(String);
      if (m.sets.length > 1) labels = [0,1].map(i=>String(m.sets.filter(pair=>pair[i]>pair[1-i]).length));
    } else line.textContent = m.format === 'tie-break' ? 'Tie-break' :
      (inTieBreak(m) ? 'Tie-break' : 'Set ' + (m.sets.length+1)) + ' · ' + setLine(m);
  }
  G.labels = labels;
  for (let t = 0; t < 2; t++) {
    if (nodes.s[t].textContent !== String(labels[t])) nodes.s[t].textContent = labels[t];
    nodes.d[t].classList.toggle('on', G.server === t && G.phase !== 'over');
  }
}
function setStatus(text) {
  if (text === G.status) return;
  G.status = text;
}
const totalPoints = () => G.drill ? G.drill.length : G.score[0] + G.score[1];
const pace = () => clamp(G.rally / PACE_RALLY, 0, 1);
const botSpeed = () => G.match ? opponents[G.level].speed : 4.2;

/* ---------- points ---------- */
function startPoint() {
  aimDrag = null;
  aimNudge = null;
  const n = totalPoints();
  G.collection = null;
  G.bounce = null;
  G.follow = false;
  G.server = G.drill ? (returning() ? 1 : 0) : G.match ? server(G.match) : serverForPoint(G.first, n);
  if (G.drill || G.twoPlayer || embeddedCourt) for (const p of G.who) p.aimPoint = null;
  const odd = G.match ? (G.match.points[0]+G.match.points[1])%2 : n%2;
  G.side = G.drill ? targets[n].side : (odd ? -1 : 1) * (G.match && G.server ? -1 : 1);
  G.attack = false;
  G.serve = 'drive';
  G.faults = 0;
  G.contactHint = '';
  G.rally = 0; G.returns = 0;
  readyServe();
  renderHud();
}
function readyServe() {
  G.lastBounce = null;
  replay.reset();
  for (const p of G.who) p.vx = p.vy = p.moved = 0;
  const srv = G.who[G.server], rcv = G.who[1 - G.server], sign = G.server === 0 ? 1 : -1;
  srv.x = sign * (COURT_X + .4); srv.y = G.side * 1.6; srv.swing = -1; srv.serving = true;
  rcv.x = -sign * BASE_X; rcv.y = -G.side * 3; rcv.swing = -1; rcv.serving = false;
  rcv.tx = rcv.x; rcv.ty = rcv.y;
  G.ball = { x: srv.x - sign * .45, y: srv.y - forehandSide(srv,sign) * .42, z: 1.15, vx: 0, vy: 0, vz: 0, held: true, by: G.server };
  // The solo player may already be aiming a groundstroke when the fault
  // is called. Restore only the placement locked at the first toss.
  if (G.faults && embeddedCourt && !G.twoPlayer && G.server === 0 && G.shotTarget?.serve) {
    srv.aimPoint = { x:G.shotTarget.x, y:G.shotTarget.y };
  }
  G.phase = 'serve-wait'; G.autoServe = G.queuedHit = false; G.shotTarget = null;
  G.timer = 0;
  if (G.twoPlayer) setStatus(playerNames()[G.server] + (G.faults ? ' · Second serve' : ' to serve'));
  else if (G.server === 0) setStatus(G.faults ? 'second serve · tap to toss' : 'tap to toss');
  else setStatus(G.faults ? 'rival: second serve' : 'rival to serve');
  if (G.faults) G.serve = 'topspin';
  srv.stroke = G.serve;
  renderShots();
}
function toss() {
  G.ball.held = false;
  G.ball.vz = TOSS_VZ;
  G.ball.strikeAt = G.server && !G.twoPlayer ? .55 : .62;
  // Release from the free hand and meet the toss over the hitting shoulder.
  if (G.match || G.drill) G.ball.vy = forehandSide(G.who[G.server],endOf(G.server))*1.05;
  G.ball.t = 0;
  G.phase = 'toss';
  G.who[G.server].stroke = G.serve;
  renderShots();
  setStatus('');
}
function strike(by, x, y, T, kind, style = 'drive') {
  const b = G.ball, hitter = G.who[by];
  hitter.contact = { x:b.x, y:b.y, z:b.z };
  const vx = (x - b.x) / T, vy = (y - b.y) / T, vz = (BALL_R - b.z + .5 * GRAVITY * T * T) / T;
  const grass = stadium() || (G.venue === 'local' && G.grass);
  const { drift, acceleration, bounce } = shotWeather(G.match ? G.conditions : 'clear',T,kind === 'serve');
  const rebound = G.match ? shots[style].bounce * (grass ? .9 : 1) * bounce : BOUNCE_UP;
  const carry = G.match ? shots[style].carry * (grass ? 1.1 : 1) : BOUNCE_ALONG;
  const up = (GRAVITY * T - vz) * rebound, after = up / GRAVITY * 1.15;
  const shot = {
    x: b.x, y: b.y, z: b.z, vx, vy, vz, acceleration, by, kind, t: 0, T, land: { x, y:y+drift }, landed: false, held: false,
    tc: T + after, after, v2x: vx * carry, v2y: (vy+acceleration*T) * carry, judged: false, hit: false, style, rebound, carry,
  };
  const wide = 2 * .8 * up / GRAVITY;
  const W = Math.min(lerp(SLOW_WINDOW, FAST_WINDOW, pace()), wide);
  shot.wS = shot.tc - W / 2; shot.wE = shot.tc + W / 2;
  if (G.match) {
    // Take deep drives on the rise, before the contact point runs out
    // of court behind the baseline. Keep the receiver inside the apron.
    const room = (12.55-contactDepth-Math.abs(x)) / Math.abs(shot.v2x);
    if (room > 0) {
      shot.tc = Math.min(shot.tc,T+room);
      shot.wS = Math.max(T,Math.min(shot.wS,shot.tc-.08));
      shot.wE = Math.min(shot.wE,T+room+.08);
    }
    if (kind === 'volley') G.match.stats.volleys[by]++;
    const receiver = G.who[1-by];
    const pressing = by === 0 ? G.attack : !G.manual && G.rush;
    // A serve must bounce. A high lob can push an attacker back again.
    if (pressing && kind !== 'serve' && Math.abs(receiver.x) < 6.8) {
      const c = volleyContact({...shot, x:by ? b.x : -b.x, vx:by ? vx : -vx});
      const height = b.z + vz*c.at - .5*GRAVITY*c.at*c.at;
      if (c.at > 0 && c.at < T && height < 2.4) {
        shot.volley = true;
        shot.wS = shot.wE = shot.tc = c.at;
      }
    }
    // The feet and backswing anticipate the same instant as the queued
    // return. Don't run backwards chasing the ball after the bounce.
    if (!G.twoPlayer && (by===0 || !G.manual)) {
      const at = by===0 || shot.volley ? shot.tc : Math.min(shot.wS+.12,shot.tc);
      const c = shot.volley ? {x:b.x+vx*at,y:b.y+vy*at+.5*acceleration*at*at} : ballAt(shot,at);
      const dt = shot.volley ? at : at-T;
      const z = (shot.volley ? b.z+vz*dt : BALL_R+up*dt)-.5*GRAVITY*dt*dt;
      shot.meet = {...c,z,at};
      Object.assign(receiver,receivingStance(receiver,c,endOf(1-by),shot.volley));
    }
  }
  G.ball = shot;
  if (by === 0 || (!returning() && !G.follow)) G.queuedHit = false;
  G.autoServe = false;
  hitter.stroke = kind === 'volley' && style !== 'smash' ? 'volley' : style;
  hitter.swing = .35; hitter.serving = kind === 'serve';
  G.spark = .09; G.sparkAt = { x: b.x, y: b.y, z: b.z };
  G.rally++;
  G.longest = Math.max(G.longest, G.rally);
  if (!G.drill && by === 0 && kind !== 'serve') { G.returns++; if (G.returns > G.best) { G.best = G.returns; saveBest(G.best); } }
  renderHud();
  G.phase = 'rally';
  sound(kind === 'serve' ? 'serve' : 'hit', .4 + pace() * .6);
  // A power serve or a late tap can strike between simulation ticks.
  if (courtRenderer && G.match && autoReplay) replay.record(G);
  if (G.twoPlayer) return;
  if (by === 0) planBot();
  else if (!G.match) {
    const me = G.who[0], c = volleying() ? volleyContact(shot) : ballAt(shot, shot.wS);
    if (volleying()) {
      shot.wS = shot.wE = c.at;
      // The volley meets the ball with the racquet extended in front.
      me.tx = c.x + 1.65; me.ty = c.y + .55;
    } else {
      me.tx = c.x + REACH_X; me.ty = c.y + REACH_Y;
    }
  }
}
function ballAt(b, t) {
  return { x: b.land.x + b.v2x * (t - b.T), y: b.land.y + b.v2y * (t - b.T) };
}
// the rival sets off after a beat and decides from how far it had to run how good its reply can be
function planBot() {
  const b = G.ball, bot = G.who[1];
  if (!G.match) {
    const c = ballAt(b,b.tc);
    bot.tx = c.x - REACH_X; bot.ty = c.y - REACH_Y;
  }
  bot.react = G.match ? opponents[G.level].reaction : .1;
  const d = Math.hypot(bot.tx - bot.x, bot.ty - bot.y);
  bot.stretch = d / (botSpeed() * Math.max(.2, b.tc - .1));
  // Set the high take-back for a stretched slice before the ball arrives.
  // The final choice (including a defensive lob) still happens at contact.
  bot.shot = G.match && !b.volley && bot.stretch > .88 ? 'slice' : 'drive';
}
function botReturn() {
  const bot = G.who[1], b = G.ball, gap = Math.hypot(bot.tx - bot.x, bot.ty - bot.y);
  b.hit = true;
  // After a successful first shot the partner feeds a repeatable ball.
  if (G.follow && volleying()) return strike(1, 6.7, G.side * 1.45, .94, 'rally');
  // Crosscourt to line needs a second ball on the same wing as the serve.
  if (G.follow) return strike(1, 7.8, G.side * (changing() ? -2.5 : 1.9), 1.28, 'rally');
  const rival = G.match && opponents[G.level];
  if (gap > (rival ? rival.reach : BOT_REACH) || (rival && !inReach(bot,b,-1))) {
    if (b.landed) pointEnd(0, G.match && b.kind === 'serve' ? 'ace' : 'winner');
    return;
  }
  const s = clamp(bot.stretch, 0, 1), miss = (.02 + .26 * s * s * s + pace() * .03) * (rival ? rival.error : 1);
  const T = lerp(SLOW_T, FAST_T, pace());
  if (Math.random() < miss) {
    const kind = Math.random();
    if (kind < .35) return strike(1, 2, b.y * .4, .7, 'rally');
    if (kind < .7) return strike(1, 12.4, (Math.random() - .5) * 6, Math.max(T, 1), 'rally');
    return strike(1, lerp(5, 9, Math.random()), (Math.random() < .5 ? -1 : 1) * (5.2 + Math.random() * 1.6), T, 'rally');
  }
  const side = G.who[0].y > 0 ? -1 : 1;
  if (rival) {
    G.attack = b.volley || (s < .91 && Math.random() < rival.net);
    const lob = (G.manual || G.rush) && G.who[0].x < 6 && Math.random() < .35;
    const style = lob ? 'lob' : b.volley ? 'volley' : bot.shot === 'slice' ? 'slice' : Math.random()<.55 ? 'topspin' : 'drive';
    const flight = shots[style].time * rival.pace + .09*s - .09*pace();
    const width = s > .88 ? Math.random()*3-1.5 : side * lerp(2.5,4.25,Math.random());
    return strike(1,lob ? 9.35 : lerp(5.6,8.7,Math.random()),width,flight,b.volley?'volley':'rally',style);
  }
  if (s < .55) strike(1, lerp(6.5, 8.2, Math.random()), side * (2.8 + Math.random() * 1.5), Math.max(FAST_T - .06, T - .06), 'rally');
  else strike(1, lerp(6.5, 8.2, Math.random()), (Math.random() - .5) * 3.6, T + .15, 'rally');
}
// The pointer marks an actual landing spot, independent of swing timing.
function selectedTarget(serve = false, i = 0) {
  // Re-centre for the short keyboard window between a serve and the return.
  const start = G.follow ? { x: -8.4, y: 0 } : { x: -SHOT_X, y: G.twoPlayer && !serve ? 0 : -G.side * 2.3 };
  const target = pointerTarget(G.who[i].aimPoint ?? start, serve, G.side, G.match && G.who[i].shot);
  target.x *= endOf(i);
  return target;
}
function aim() {
  if (G.match && G.phase === 'rally' && G.ball.hit) return null;
  // A receiver can line up the return before the serve, but only an
  // intentional placement or stroke choice shows a target.
  if (receivingServe()) return G.who[0].aimPoint || G.ball.aimAhead ? selectedTarget() : null;
  if (canAimFollow()) return G.queuedHit ? G.shotTarget : selectedTarget();
  if (returning() && (G.phase === 'serve-wait' || G.phase === 'toss' || (G.phase === 'rally' && G.ball.by === 1))) {
    return G.queuedHit ? G.shotTarget : selectedTarget();
  }
  if (G.phase === 'toss') return G.shotTarget;
  if (G.phase === 'serve-wait') return G.twoPlayer || G.server === 0 ? selectedTarget(true,G.server) : null;
  if (G.drill) return null;
  if (G.phase === 'rally') return G.queuedHit ? G.shotTarget : selectedTarget(false,G.twoPlayer ? 1-G.ball.by : 0);
  return null;
}
function adjustableTarget(i, adjustReturn) {
  if (aimDrag) return;
  if (G.phase === 'toss' && !returning() && !receivingServe()) return;
  if (G.queuedHit && !(adjustReturn && G.match && G.phase === 'rally' && G.ball.by !== i)) return;
  const target = receivingServe() ? selectedTarget() : aim();
  if (!G.match || !target || target.serve || G.queuedHit) return target;
  return {...target,style:G.who[i].shot,previewDepth:G.who[i].aimPoint?.x ?? -SHOT_X};
}
// Each strike clears the preview by creating a new ball. A stroke choice
// previews its depth without replacing the player's original placement.
function chooseReturnShot(i, style) {
  G.who[i].shot = style;
  if (canAimAhead()) G.ball.aimAhead = true;
}
function rememberAim(i, spot) {
  G.who[i].aimPoint = spot;
  if (canAimAhead()) G.ball.aimAhead = true;
}
function setAim(i, spot) {
  if (G.phase==='serve-wait') life.skip();
  rememberAim(i,spot);
  // Keep the return's original stroke and queue time until contact.
  if (G.queuedHit) {
    G.shotTarget.x = spot.x * endOf(i);
    G.shotTarget.y = spot.y;
  }
}
// A key or stick has no held pointer. Show the same placement guides
// briefly, ending on the toss, a new strike or a switch to touch/mouse.
function nudgeAim(i, spot) {
  setAim(i, spot);
  if (G.match && !G.twoPlayer) aimNudge = {ball:G.ball, until:G.time+1.2};
}
function adjustingAim() {
  if (G.paused || replay.active) return false;
  if (aimDrag) return aimDrag.ball === G.ball;
  return aimNudge?.ball === G.ball && G.time < aimNudge.until &&
    (G.phase === 'serve-wait' || G.phase === 'rally' || receivingServe());
}
function activeRetry() {
  if (!G.previousMisses.length || G.queuedHit || G.autoServe || !aim()) return;
  return retryGuide(G.previousMisses, targets[G.drill.length], G.follow);
}
function isIn(target) { return targetIsIn(target, G.side, COURT_Y); }
function returnShot(target,by=0) {
  if (volleying()) return strike(0, target.x, target.y, .68 - target.x * .014, 'volley');
  if (G.match) {
    const volley = G.ball.volley;
    const style = volley && target.style === 'drive' ? (G.manual && G.ball.z > 1.75 ? 'smash' : 'volley') : target.style;
    const flight = shots[style].time + (11-Math.abs(target.x))*.031 - pace()*.095;
    // Plant the feet and time the swing for pace. A stretched running
    // return floats a little longer, giving the opponent time to recover.
    const adjustment = G.manual ? clamp((G.who[by].moved-3)*.014 + (G.ball.t-target.queuedAt-.2)*.12,-.065,.15) : 0;
    if (G.manual) {
      G.contactAt = G.time;
      G.contactHint = style === 'smash' ? 'Overhead smash' : volley ? 'Volley' : adjustment < -.025 ? 'Clean strike' : adjustment > .105 ? 'Stretched return' : 'Return';
    }
    return strike(by,target.x,target.y,flight+adjustment,volley?'volley':'rally',style);
  }
  // Short placements need more arc to clear the net; deep shots travel faster.
  strike(0, target.x, target.y, lerp(SLOW_T, FAST_T, pace()) + (11 + target.x) * .035, 'rally');
}
function tap(point,i=0) {
  if (G.paused) { setPaused(false); return; }
  life.skip();
  if (replay.active) return finishReplay(true);
  if (audio?.state !== 'running') ensureAudio();
  if (G.phase === 'over') {
    if (G.timer > .5) resetMatch(G.drill ? retryRing(G.misses, point) : undefined);
    return;
  }
  if (G.phase === 'point-end') { if (G.timer > .4) { effects?.clear(); startPoint(); } return; }
  if (G.match && G.phase === 'toss' && G.server === i && G.ball.t > .14) {
    // Optional second tap at the apex. Early contact is lower and can
    // clip the net, so leaving the toss alone remains a safe serve.
    G.shotTarget.power = true;
    return playerServe(G.shotTarget);
  }
  if (returning() && G.phase === 'serve-wait') return toss();
  if (returning() && G.phase === 'toss' && !G.queuedHit) {
    G.shotTarget = selectedTarget();
    G.queuedHit = true;
    return;
  }
  if (choosingServe(i)) {
    // Touch releases the pointer before the toss finishes. Lock the chosen spot now.
    G.shotTarget = selectedTarget(true,i);
    if (G.match) G.shotTarget.style = G.serve;
    // A serve spot is too short for the next groundstroke.
    if (embeddedCourt && G.match && !G.twoPlayer) G.who[i].aimPoint = null;
    G.autoServe = true;
    return toss();
  }
  const b = G.ball;
  // A tap just after the first bounce can set up the second shot early.
  if (canAimFollow() && b.by === 0 && !G.queuedHit) {
    G.shotTarget = selectedTarget();
    G.queuedHit = true;
    return;
  }
  if (G.phase === 'rally' && b.by !== i && !b.hit && !G.queuedHit) {
    G.shotTarget = selectedTarget(false,i);
    if (G.match) {
      G.shotTarget.style = G.who[i].shot;
      G.who[i].stroke = G.shotTarget.style;
    }
    if (G.manual) {
      G.shotTarget.queuedAt = b.t;
      G.queuedHit = true;
      return;
    }
    if (G.match) {
      const action = assistedReturn(G.who[0],b,true);
      if (action === 'hit') return returnShot(G.shotTarget);
      G.queuedHit = action === 'wait';
      return;
    }
    if (b.t >= b.wS && b.t <= b.wE) return returnShot(G.shotTarget);
    if (canQueueReturn(G.phase, b)) G.queuedHit = true;
  }
}
let previousScore;
function pointEnd(winner, text, impact=text) {
  if (G.phase === 'point-end' || G.phase === 'over') return;
  if (returning() || plusOne()) {
    G.bounce = null;
    return finishAttempt(false, text === 'net' ? 'Into the net' : volleying() ? 'Aim sooner to volley' : 'Tap earlier to return');
  }
  G.score[winner]++;
  const [a, b] = G.score;
  G.timer = 0;
  if (winner === 0 && G.rally > 2 || text === 'winner') G.clap = 1.4;
  const before = G.match && {...G.match, games:G.match.games.slice(), sets:G.match.sets.slice()};
  const result = G.match && award(G.match, winner, text, G.faults);
  life.finish(G, impact, result);
  if (stadium()) {
    G.collection = collectionPlan(G.ball);
    G.clap = result === 'Match' ? 3.8 : result !== 'Point' || G.rally >= 6 ? 2.65 : 1.45;
  }
  sound('point', winner === 0 ? 1 : .4);
  if (G.match ? result === 'Match' : matchWinner([a, b]) !== null) {
    G.phase = 'over';
    G.clap = 2.4;
    setStatus(victory(winner));
    if (courtRenderer && G.match) {
      previousScore = before;
      return; // Rules are final. Reveal the result after the handshake.
    }
  } else {
    G.phase = 'point-end';
    setStatus(G.match ? pointCall(result, winner, text, playerNames()) : text);
  }
  renderHud();
}
function scoreBounce(ball, legal) {
  const target = currentTarget();
  G.bounce = { x: ball.x, y: ball.y };
  const hit = legal && hitsTarget(ball, target);
  if (hit && target.follow) {
    G.follow = true;
    G.who[0].aimPoint = G.shotTarget = null;
    rings[G.drill.length] = makeRing(target.follow);
    return;
  }
  finishAttempt(hit, targetCorrection(ball, target));
}
function finishAttempt(hit, correction) {
  // Record which shot failed before advancing to the next pair.
  if (!hit) G.misses.push({target: currentTarget(), attempt: targets[G.drill.length], point: G.bounce, correction});
  G.landings.push(G.bounce);
  G.drill.push(hit);
  G.timer = 0;
  G.phase = G.drill.length === targets.length ? 'over' : 'point-end';
  if (hit) { G.clap = 1.2; sound('point', 1); }
  if (G.phase === 'over') G.focus = practiceFocus(G.misses.map(miss => miss.target.label));
  const result = plusOne() ? (targets.length === 1 ? ' pair won' : ' pairs won') : ' on target';
  setStatus(G.phase === 'over' ? G.drill.filter(Boolean).length + ' of ' + targets.length + result
    : hit ? 'On target' : correction);
  renderHud();
}
function fault(text) {
  if (G.drill) return finishAttempt(false, text === 'net' ? 'Into the net' : 'Fault');
  G.faults++;
  if (G.faults >= 2) return pointEnd(1 - G.server, 'double fault', text);
  life.finish(G,text);
  G.phase = 'fault-wait';
  G.timer = 0;
  setStatus(text);
  if (G.classic) sound('net', .5);
}
function resetMatch(round) {
  previousScore = null;
  replay.reset();
  effects?.clear();
  if (G.drill) {
    targets = round ?? drillTargets(challenge);
    rings = targets.map(makeRing);
    G.drill = [];
  }
  G.landings = [];
  G.previousMisses = round ? G.misses : [];
  G.misses = [];
  G.focus = undefined;
  G.score = [0, 0];
  G.first = 1 - G.first;
  G.match = !G.drill && !G.classic ? newMatch(G.format,G.first) : null;
  if (G.match) life.reset(G);
  for (const p of G.who) p.shot = 'drive';
  G.rush = false;
  fitCourt();
  G.longest = 0;
  G.returns = 0; G.dust = []; G.spark = G.clap = 0;
  bakedPix.set(pristinePix);
  startPoint();
}

/* ---------- physics ---------- */
function markClay(x, y) {
  const p = project(x, y, 0);
  for (let dy = -1; dy <= 1; dy++) for (let dx = -2; dx <= 2; dx++) {
    if (Math.abs(dx) === 2 && dy) continue;
    const ix = (p.sx | 0) + dx, iy = (p.sy | 0) + dy;
    if (ix < 0 || iy < 0 || ix >= W || iy >= H) continue;
    const i = iy * W + ix;
    if (kinds[i] !== KIND_CLAY || bakedPix[i] === LINE) continue;
    const c = bakedPix[i];
    bakedPix[i] = rgb((c & 255) * .88, (c >> 8 & 255) * .84, (c >> 16 & 255) * .82);
  }
}
function land(b) {
  b.landed = true;
  if (!embeddedCourt) markClay(b.x, b.y);
  sound('bounce', .7);
  for (let k = 0; k < 6; k++) G.dust.push({ x: b.x, y: b.y, z: .1, vx: (Math.random() - .5) * 2.4 + b.vx * .06, vy: (Math.random() - .5) * 2.4 + b.vy * .06, vz: 1 + Math.random() * 1.4, life: .32 });
  if (b.judged || G.phase !== 'rally') return;
  life.bounce(G,b);
  if (G.match) G.lastBounce = {x:b.x, y:b.y, time:G.time};
  b.judged = true;
  const far = b.by === 0 ? b.x < 0 : b.x > 0;
  if (b.kind === 'serve') {
    const inBox = far && Math.abs(b.x) <= SERVICE_X && Math.abs(b.y) <= COURT_Y && Math.sign(b.y) === -G.side;
    if (G.drill && !returning()) return scoreBounce(b, inBox);
    if (!inBox) fault('fault');
    // Keep the controller's aim for a second serve, but start the rally centrally.
    else if (G.twoPlayer) G.who[b.by].aimPoint = null;
    return;
  }
  if ((returning() || G.follow) && b.by === 0) return scoreBounce(b, far && Math.abs(b.x) <= COURT_X && Math.abs(b.y) <= COURT_Y);
  if (!far) return pointEnd(1 - b.by, G.match || b.by === 0 ? 'net' : 'rival netted it');
  if (Math.abs(b.x) > COURT_X || Math.abs(b.y) > COURT_Y) return pointEnd(1 - b.by, G.match || b.by === 0 ? 'out' : 'rival hit it out');
  // Neither side wins a passing shot until the untouched ball lands in.
  if (b.hit) pointEnd(b.by, b.by === 0 ? 'winner' : 'missed');
}
function stepBall(b, dt) {
  if (b.held) return;
  const px = b.x, py = b.y, pz = b.z;
  b.x += b.vx * dt; b.y += b.vy * dt;
  if (b.acceleration && !b.landed && !b.judged) {
    b.y += .5 * b.acceleration * dt * dt;
    b.vy += b.acceleration * dt;
  }
  b.z += b.vz * dt - .5 * GRAVITY * dt * dt;
  b.vz -= GRAVITY * dt;
  const crossing = px < 0 ? b.x >= 0 : px > 0 && b.x <= 0;
  const fraction = crossing ? px / (px-b.x) : 0;
  if (crossing && (G.match ? hitsMatchNet(lerp(py,b.y,fraction),lerp(pz,b.z,fraction)) :
      b.z < NET_Z + BALL_R && Math.abs(b.y) < NET_Y)) {
    b.x = px; b.vx *= -.08; b.vy *= .3; b.vz = Math.min(b.vz, 0);
    sound('net', .8);
    if (G.phase === 'rally') {
      b.judged = true;
      if (b.kind === 'serve') fault('net');
      else pointEnd(1 - b.by, G.match || b.by === 0 ? 'net' : 'rival netted it');
    }
  }
  if (G.manual && G.phase === 'rally' && (G.twoPlayer || b.by === 1) && b.landed &&
      (b.z <= BALL_R || Math.abs(b.x) > APRON_X || Math.abs(b.y) > APRON_Y)) {
    b.hit = true;
    return pointEnd(b.by,b.kind === 'serve' ? 'ace' : G.twoPlayer ? 'winner' : 'missed');
  }
  if (b.z <= BALL_R) {
    b.z = BALL_R;
    if (!b.landed && b.T) {
      // Judge the calculated first contact, not a fraction of a step later.
      if ((G.match || (G.drill && b.by === 0)) && !b.judged && G.phase === 'rally') {
        b.x = b.land.x;
        b.y = b.land.y;
      }
      land(b);
      b.vz = -b.vz * b.rebound; b.vx *= b.carry; b.vy *= b.carry;
    } else if (b.vz < -1) {
      b.vz *= -BOUNCE_UP; b.vx *= .8; b.vy *= .8;
      sound('bounce', .3);
    } else {
      b.vz = 0;
      const sp = Math.hypot(b.vx, b.vy), next = Math.max(0, sp - 5 * dt);
      if (sp > 0) { b.vx *= next / sp; b.vy *= next / sp; }
    }
  }
  if (Math.abs(b.x) > APRON_X) { b.x = Math.sign(b.x) * APRON_X; b.vx *= -.25; }
  if (Math.abs(b.y) > APRON_Y) { b.y = Math.sign(b.y) * APRON_Y; b.vy *= -.25; }
}
function moveTo(p, tx, ty, speed, dt) {
  const dx = tx - p.x, dy = ty - p.y, d = Math.hypot(dx, dy);
  if (G.match) {
    // Push off after the follow-through and shorten the final steps.
    speed *= recoveryPace(p);
    speed = Math.min(speed,Math.sqrt(88*d));
  }
  const step = Math.min(d, speed * dt);
  if (d > .001) { p.x += dx / d * step; p.y += dy / d * step; }
  p.moved = dt > 0 && d > .001 ? step / dt : 0;
  p.vx = p.moved * dx / (d || 1);
  p.vy = p.moved * dy / (d || 1);
}
function playerServe(target) {
  if (!G.match) return strike(0,target.x,target.y,.86,'serve');
  const {x,y,style,power} = target;
  const flat = style === 'drive';
  const flight = style === 'topspin' ? .92 : flat ? .76 : .83;
  // The assisted target leaves .8 units inside the box. Flat power serves
  // can miss at the edges, especially when struck before the toss peaks.
  const timing = Math.abs(G.ball.t - TOSS_VZ / GRAVITY);
  const risk = (flat ? .38 : .14) + (power ? .54 + 1.8*timing : 0);
  const error = () => (Math.random()-.5)*2*risk;
  strike(G.server,x+error(),y+error(),flight-(power ? .17 : 0),'serve',style);
}
function update(dt) {
  G.time += dt;
  G.clap = Math.max(0, G.clap - dt);
  G.spark = Math.max(0, G.spark - dt);
  G.timer += dt;
  const b = G.ball, me = G.who[0], bot = G.who[1];
  for (const p of G.who) if (p.swing >= 0) { p.swing += dt / (G.match ? .5 : .3); if (p.swing >= 1) { p.swing = -1; p.serving = false; } }
  for (const d of G.dust) { d.x += d.vx * dt; d.y += d.vy * dt; d.z += d.vz * dt; d.vz -= 7 * dt; d.life -= dt; }
  if (G.dust.length) G.dust = G.dust.filter(d => d.life > 0 && d.z > 0);

  if (G.phase === 'serve-wait') {
    if (G.manual) footwork(dt);
    if (G.twoPlayer) footwork(dt,1);
    else if (G.server === 1 && !returning() && G.timer > .85) toss();
  } else if (G.phase === 'toss') {
    const srv = G.who[G.server];
    srv.moved = srv.vx = srv.vy = 0;
    if (G.manual && (G.twoPlayer || G.server)) footwork(dt,1-G.server);
    b.t += dt;
    if (G.autoServe && b.t >= b.strikeAt) {
      playerServe(G.shotTarget);
    } else if (!G.twoPlayer && G.server === 1 && b.t >= b.strikeAt) {
      // Practise both sides against the same legal feed, without random faults.
      if (returning()) return strike(1, SERVE_X, -G.side * 2.5, .9, 'serve');
      const fails = Math.random() < (G.faults ? .03 : .14);
      const y = fails ? -G.side * (5.2 + Math.random()) : -G.side * lerp(.9, 3.9, Math.random());
      strike(1, SERVE_X, y, G.match ? .82*opponents[G.level].pace : .82, 'serve',G.faults?'topspin':'drive');
    } else if (b.z < 1.15 && b.vz < 0) {
      readyServe(); // an unhit toss is caught and costs nothing
    }
  } else if (G.phase === 'rally' && b) {
    b.t += dt;
    if (G.manual) footwork(dt);
    if (G.twoPlayer) footwork(dt,1);
    if (G.manual && (G.twoPlayer || b.by === 1) && !b.hit) {
      if (!G.twoPlayer) moveTo(bot, G.attack ? -4.2 : -BASE_X, bot.y * .3, G.attack ? botSpeed() : 2.6, dt);
      const receiver = 1-b.by;
      if (G.queuedHit && inReach(G.who[receiver],b,endOf(receiver))) {
        b.volley = !b.landed;
        return returnShot(G.shotTarget,receiver);
      }
    } else if (b.by === 1 && !b.hit) {
      if (G.match) {
        const action = assistedReturn(me,b,G.queuedHit);
        if (action === 'hit') return returnShot(G.shotTarget);
        if (action === 'passed') b.hit = true;
        if (action === 'miss') return pointEnd(1, b.kind === 'serve' ? 'ace' : 'missed');
      } else if (volleying() && b.t >= b.wS) {
        return G.queuedHit ? returnShot(G.shotTarget) : pointEnd(1, 'missed');
      } else if (G.queuedHit && b.t >= b.wS+.12) {
        return returnShot(G.shotTarget);
      }
      if (!G.match && b.t >= b.wS) { me.tx = b.x + REACH_X; me.ty = b.y + REACH_Y; }
      if (b.meet && b.t > b.meet.at) me.tx = Math.min(12.55,b.x+contactDepth);
      const left = b.wS - b.t;
      const speed = G.match ? 8.6 : PLAYER_SPEED;
      moveTo(me, me.tx, me.ty, left > .02 ? Math.min(speed, Math.hypot(me.tx - me.x, me.ty - me.y) / left) : speed, dt);
      moveTo(bot, G.attack ? -4.2 : -BASE_X, bot.y * .3, G.attack ? botSpeed() : 2.6, dt);
      if (!G.match && b.landed && b.t > b.wE) {
        b.hit = true;
        return pointEnd(1, b.kind === 'serve' ? 'ace' : 'missed');
      }
    } else if (b.by === 0 && !b.hit) {
      if (volleying()) moveTo(me, b.kind === 'serve' ? 5.3 : 3.7, 0, 6, dt);
      else if (!G.manual) moveTo(me, G.rush ? 4.2 : BASE_X, 0, 6, dt);
      if (b.t < bot.react) bot.moved = 0;
      else moveTo(bot, bot.tx, bot.ty, plusOne() ? 6 : botSpeed(), dt);
      if ((b.landed || b.volley) && b.t >= b.tc) botReturn();
    }
  } else if (G.phase === 'fault-wait') {
    if (G.timer > .95) readyServe();
    me.moved = bot.moved = 0;
  } else {
    moveTo(me, me.x, me.y, 0, dt);
    bot.moved = 0;
    if (G.phase === 'point-end' && G.timer > (G.collection?.duration ?? 1.7)) startPoint();
  }
  if (G.match && G.ball !== b) return; // The new flight still has t = 0.
  if (G.ball && !G.ball.held && !G.collection) for (let k = 0; k < 4; k++) {
    stepBall(G.ball, dt / 4);
    if (G.collection) break;
  }
}

/* ---------- drawing ---------- */
function poseOf(p, ready) {
  const running = p.moved > 1.2;
  const stride = running ? .16 + Math.sin(G.time * 15) * .2 : .2;
  const base = { crouch: running ? .2 : .28, lean: running ? .24 : .18, stance: stride, armL: .55, armR: .5 };
  if (volleying() && p === G.who[0] && G.follow && G.phase === 'rally') {
    // Set the racquet as the return comes back, then punch through the ball.
    if (G.ball.by === 1) return { pose: { ...base, armR: 1.04, armL: .8 }, twist: .08 };
    if (G.ball.kind === 'volley' && p.swing >= 0) {
      const t = ease(p.swing);
      return { pose: { ...base, armR: lerp(1.04, 1.42, t), armL: .65 }, twist: lerp(.08, -.14, t) };
    }
  }
  let twist = 0;
  if (p.swing >= 0) {
    const t = ease(p.swing);
    if (p.serving) return { pose: { crouch: .05, lean: lerp(-.1, .4, t), stance: .22, armR: lerp(3.5, .7, t), armL: lerp(2.4, .2, t) }, twist: lerp(.4, -.3, t) };
    twist = lerp(.95, -.8, t);
    return { pose: { ...base, crouch: .34, armR: lerp(-2, 2.6, t), armL: lerp(.9, .2, t) }, twist };
  }
  if (p.serving) {
    const up = G.phase === 'toss' ? 1 : 0;
    return { pose: { crouch: up * .12, lean: 0, stance: .22, armR: up ? 3.6 : .4, armL: up ? 2.8 : .75 }, twist: up * .45 };
  }
  if (ready) return { pose: { ...base, crouch: .36, armR: -2, armL: .9 }, twist: .9 };
  return { pose: base, twist: 0 };
}
function drawPlayer(i) {
  const p = G.who[i], b = G.ball;
  const ready = b && !b.held && !b.hit && b.by === 1 - i && G.phase === 'rally' && b.t > (i === 0 ? b.wS : b.tc - .28) - .08;
  const { pose, twist } = poseOf(p, ready);
  const lateral = p.hand === 'left' ? -1 : 1;
  const yaw = p.dir - twist * lateral;
  pose.lateral = lateral;
  const hand = figure(p.x, p.y, yaw, pose, TEAM[i], dynamicAdd);
  const a = (pose.armR || 0) + .18, fx = Math.cos(yaw), fy = Math.sin(yaw);
  const dx = fx * Math.sin(a) - fy * .2*lateral, dy = fy * Math.sin(a) + fx * .2*lateral, dz = -Math.cos(a);
  const neck = [hand[0] + dx * .32, hand[1] + dy * .32, hand[2] + dz * .32];
  const head = [hand[0] + dx * .66, hand[1] + dy * .66, hand[2] + dz * .66];
  dynamicAdd(hand, neck, .05, .05, () => TEAM[i].racket);
  dynamicAdd(head, head, .22, .22, () => TEAM[i].racket);
  sphere(head[0], head[1], head[2] + .04, .13, [236, 228, 200], 'solid');
}
function drawCrowd() {
  const b = G.ball, cx = b ? b.x : 0, cy = b ? b.y : 0, clapping = G.clap > 0;
  CROWD.forEach((c, k) => {
    // heads follow the ball in coarse steps, like a crowd at a real match
    const yaw = Math.round(Math.atan2(cy + 8.1, cx - c.x) / .35) * .35;
    const beat = clapping && Math.floor(G.time * 9 + k * 1.6) % 2;
    figure(c.x, -8.1, yaw, { scale: .85, stance: .06, armR: clapping ? (beat ? 1.5 : 1.15) : .1, armL: clapping ? (beat ? 1.5 : 1.15) : .12 }, c, dynamicAdd);
  });
}
function drawTarget(t) {
  const p = project(t.x, t.y, 0), ok = isIn(t), rx = 8, ry = 4;
  const ring = [], outer = [];
  for (let a = 0; a < 6.283; a += .12) {
    ring.push([p.sx + Math.cos(a) * rx, p.sy + Math.sin(a) * ry], [p.sx + Math.cos(a) * (rx - 1), p.sy + Math.sin(a) * (ry - 1)]);
    outer.push([p.sx + Math.cos(a) * (rx + 1), p.sy + Math.sin(a) * (ry + 1)]);
  }
  // yellow on black means in, black on white means out: red would vanish into the clay
  drawDots(outer, ok ? INK : PAPER);
  drawDots(ring, ok ? SIGNAL : INK);
  drawDots([[p.sx, p.sy], [p.sx - 1, p.sy], [p.sx + 1, p.sy], [p.sx, p.sy - 1], [p.sx, p.sy + 1]], ok ? SIGNAL : INK);
}
// Draw onto the clay before the players and the ball, in court coordinates.
function makeRing(target) {
  const edge = [], band = [];
  for (let i = 0; i < 96; i++) {
    const angle = i * Math.PI / 48;
    for (const offset of [-.11, 0, .11]) {
      const radius = targetRadius + offset;
      const p = project(target.x + radius * Math.cos(angle), target.y + radius * Math.sin(angle), 0);
      (offset > 0 ? edge : band).push([p.sx, p.sy]);
    }
  }
  return { edge, band };
}
let rings = targets.map(makeRing);
let courtRenderer;
let localElevation = Math.PI/6;
let portraitElevation = Math.PI/4;
const stage = document.getElementById('stage');
const projection = { width:W, height:H, ox:OX, oy:OY, scale:S, ...courtScale, ballRadius:BALL_R, baseline:false, redraw:draw };
function fitCourt() {
  if (aimDrag) aimDrag.rebase = true;
  const tracking = !!(courtRenderer && G.match && closeUp);
  const broadcast = tracking || replay.active;
  const immersive = broadcast || !!(courtRenderer && G.match && document.documentElement.classList.contains('expanded'));
  document.documentElement.classList.toggle('close-up',tracking);
  document.documentElement.classList.toggle('replaying',replay.active);
  if (canvas.dataset.broadcast !== String(broadcast)) canvas.dataset.broadcast = String(broadcast);
  document.documentElement.classList.toggle('immersive',immersive);
  canvas.dataset.immersive = String(immersive);
  projection.immersive = immersive;
  const show = !!courtRenderer && showCourt();
  document.documentElement.classList.toggle('stadium',show || broadcast);
  Object.assign(courtScale,show || immersive ? {x:1,y:1} : localScale);
  // In portrait, look straight down the court. Keep the archive and drills
  // on their original diagonal grid, including the hand-painted markers.
  const baseline = !!(courtRenderer && G.match && (immersive || (show ? innerHeight>innerWidth : stage.clientHeight > stage.clientWidth*.94)));
  const width = baseline ? 2*APRON_Y*courtScale.y+(show ? 1.9 : 1.4) : W;
  const local = courtRenderer && G.match && !show && !immersive;
  projection.elevation = baseline ? (local ? portraitElevation : Math.PI/4) : (local ? localElevation : Math.PI/6);
  const sine = Math.sin(projection.elevation);
  const height = baseline ? 2*sine*APRON_X*courtScale.x+3.6 : H;
  G.baseline = baseline;
  // Bring the court forward while leaving room for the far toss.
  // A steep roof-clearing view needs more vertical room. Scale the map
  // and the pointer along with the projected court.
  const diagonalScale = show ? S*1.42 : Math.min(S,(H-OY-1)*Math.SQRT2/((APRON_X+APRON_Y)*sine));
  if (canvas.dataset.elevation !== String(projection.elevation)) canvas.dataset.elevation = String(projection.elevation);
  Object.assign(projection,{...courtScale,baseline,width,height,ox:width/2,oy:baseline ? height/2+.8 : OY,scale:baseline ? 1 : diagonalScale});
  canvas.dataset.baseline = String(baseline);
  canvas.dataset.span = baseline ? 2*APRON_Y*courtScale.y/width : diagonalSpan*diagonalScale/S;
  canvas.dataset.netY = projection.oy/height;
  if (immersive) {
    canvas.style.width = canvas.style.height = '100%';
    return;
  }
  if (!baseline) return fit();
  const scale = Math.min(stage.clientWidth/width, stage.clientHeight/height);
  canvas.style.width = width*scale+'px';
  canvas.style.height = height*scale+'px';
}
window.attachCourt = (drawCourt, elevation = Math.PI/6, portrait = Math.PI/4) => {
  if (!drawCourt) replay.reset();
  courtRenderer = drawCourt;
  localElevation = elevation;
  portraitElevation = portrait;
  document.documentElement.classList.toggle('has-models', !!drawCourt);
  fitCourt();
  return projection;
};
function drawLocator(target,range,adjusting) {
  function place(id,point) {
    const el = document.getElementById(id);
    el.style.display = point ? '' : 'none';
    if (point) el.setAttribute('transform','translate('+(-point.y*10)+' '+(point.x*10)+')');
  }
  place('near',G.who[0]);
  place('far',G.who[1]);
  place('flight',G.ball);
  // As on the main court, show just the predicted bounce until the
  // player deliberately aims the next return during the outgoing shot.
  const outgoing = !G.twoPlayer && G.phase === 'rally' && G.ball.by === 0;
  const sight = outgoing && !G.ball.aimAhead ? null : target;
  place('sight',sight);
  // Keep the direction readable behind a thumb, ending just outside
  // the aim ring. Stop drawing as soon as a strike replaces the ball.
  const line = document.getElementById('aim-line');
  if (sight && adjusting) {
    const player = G.who[0], dx = sight.x-player.x, dy = sight.y-player.y;
    const gap = 1.3/Math.hypot(dx,dy);
    line.setAttribute('d',`M${-player.y*10} ${player.x*10} L${(dy*gap-sight.y)*10} ${(sight.x-dx*gap)*10}`);
    line.style.display = '';
  } else line.style.display = 'none';
  const strip = document.getElementById('shot-range');
  if (sight && range && (!G.queuedHit || adjusting)) {
    strip.setAttribute('x',Math.sign(sight.y)*(range.offset ?? 0)*-10-range.width*5);
    strip.setAttribute('y',(sight.x<0 ? range.deep : -range.short)*10);
    strip.setAttribute('width',range.width*10);
    strip.setAttribute('height',(range.short-range.deep)*10);
    strip.style.display = '';
  } else strip.style.display = 'none';
  place('service-box',target?.serve && !range && G.phase==='serve-wait' && {x:3*Math.sign(target.x),y:2.3*Math.sign(target.y)});
  place('bounce',G.phase==='rally' && !G.ball.landed && !G.ball.volley && G.ball.land);
}
let drawnBall;
function draw() {
  drawnBall = G.ball;
  // The host supplies the court. Never paint the standalone game while
  // its 3D replacement is loading or being detached.
  if (embeddedCourt && !courtRenderer) return renderControls();
  const models = courtRenderer && !G.classic;
  if (courtRenderer) {
    const clip = replay.active ? replay.sample() : null;
    const target = G.drill || clip ? null : aim();
    const adjusting = adjustingAim();
    // Show the full service box at rest, then the reachable strip while
    // placing the serve. Both cameras use the same limits as pointerTarget.
    const range = G.match && target && (target.serve
      ? adjusting && G.phase==='serve-wait' && serveRange
      : shotRange(G.queuedHit ? target.style : G.who[G.twoPlayer ? 1-G.ball.by : 0].shot));
    projection.focus = clip ? clip.focus : G.match && closeUp ? 0 : null;
    projection.replay = !!clip;
    if (clip) replayBar.style.transform = 'scaleX('+clip.progress+')';
    else if (projection.focus !== null) drawLocator(target,range,adjusting);
    // Display the recorded motion with the awarded score. No second
    // physics update, crowd cue, ball collection or scoring event.
    const details = !clip && G.match ? life.sample(G,still.matches) : null;
    projection.details = details;
    if (previousScore && !clip && !details?.closing) {
      previousScore=null;
      renderHud();
    }
    const display = previousScore ? {...G,match:previousScore} : G;
    courtRenderer(clip ? {...display,...clip.frame,collection:null,clap:0,timer:0} : display,
      range ? {...target,range} : target, !!G.classic, adjusting);
    if (!clip && models && G.match) parkSound(projection.park?.cue);
  }
  if (models && !G.drill) {
    // The pixel surface is now just the input target. Clear it once on
    // entry, without uploading a second image on every 3D frame.
    if (!canvas.classList.contains('input-only')) {
      ctx.clearRect(0,0,W,H);
      canvas.classList.add('input-only');
    }
    return renderControls();
  }
  canvas.classList.remove('input-only');
  if (models) pix.fill(0);
  else { pix.set(bakedPix); zb.set(bakedZ); }
  if (G.drill) {
    const review = G.phase === 'over';
    const current = G.drill.length - (G.phase === 'point-end' ? 1 : 0);
    for (let i = 0; i < targets.length; i++) {
      if (review ? G.drill[i] : i !== current) continue;
      drawDots(rings[i].edge, INK);
      drawDots(rings[i].band, G.drill[i] === false ? rgb(255, 196, 110) : rgb(152, 255, 210));
    }
  }
  if (!models) drawPixels();
  // Project the previous landing and a dotted line to the edge of the
  // current ring. A late swing or net error has no landing to show.
  drawMarkers(models);
  if (!models) {
    // Only empty backdrop pixels are transparent. Preserve white court lines.
    for (let i = 0; i < pix.length; i++) if (zb[i] < -1e8 && pix[i] === PAPER) pix[i] = 0;
  }
  ctx.putImageData(image, 0, 0);
  renderControls();
}
function drawPixels() {
  pendingShadows.length = 0;
  drawCrowd();
  drawPlayer(1);
  drawPlayer(0);
  const b = G.ball;
  if (b) {
    sphere(b.x, b.y, b.z, BALL_R, BALL_COLOR, 'gloss');
    castShadow(b.x, b.y, b.z - BALL_R, BALL_R * .96, 1, 0);
    if (b.z < BALL_R + .3) castShadow(b.x, b.y, 0, BALL_R * .8, 2, 0);
  }
  const windT = STILL ? 0 : Math.floor(G.time * WIND_FPS) / WIND_FPS;
  drawLeaves(windT);
  drawTufts(windT);
  flushShadows();
  applyShadows(bakedZ);
  shadeEdges();
  const dust = G.dust.map(d => { const q = project(d.x, d.y, d.z); return [q.sx, q.sy]; });
  drawDots(dust, rgb(224, 170, 130));
  if (G.spark > 0 && G.sparkAt) {
    const q = project(G.sparkAt.x, G.sparkAt.y, G.sparkAt.z), dots = [];
    for (const r of [3, 4]) dots.push([q.sx - r, q.sy], [q.sx + r, q.sy], [q.sx, q.sy - r], [q.sx, q.sy + r]);
    drawDots(dots, PAPER);
  }
}
function drawMarkers(models) {
  const retryShot = activeRetry();
  if (retryShot?.point) {
    const {point, target} = retryShot;
    const from = project(point.x, point.y, 0), to = project(target.x, target.y, 0);
    const dx = to.sx - from.sx, dy = to.sy - from.sy, pixels = Math.hypot(dx, dy);
    const distance = Math.hypot(target.x - point.x, target.y - point.y);
    const dots = [];
    for (let i = 5; i < pixels * (1 - (targetRadius + .3) / distance); i += 4) {
      dots.push([from.sx + i * dx / pixels, from.sy + i * dy / pixels]);
    }
    drawDots(dots, PAPER);
    drawBounce(point, rgb(255,190,107));
  }
  // Keep the first-bounce marker readable under the tree shadows.
  if (G.drill && G.phase === 'over') G.landings.forEach((point,i) => {
    if (point) drawBounce(point, G.drill[i] ? rgb(186,255,206) : rgb(255,190,107));
  });
  else if (G.bounce) drawBounce(G.bounce, PAPER);
  function drawBounce(point, colour) {
    const {sx, sy} = project(point.x, point.y, 0);
    drawDots([[sx-1,sy-1],[sx+1,sy-1],[sx-1,sy+1],[sx+1,sy+1],[sx-2,sy],[sx+2,sy],[sx,sy-2],[sx,sy+2]], INK);
    drawDots([[sx,sy],[sx-1,sy],[sx+1,sy],[sx,sy-1],[sx,sy+1]], colour);
  }
  const target = aim();
  if (target && !G.drill) { if (!models) drawTarget(target); }
  else if (target && (G.who[0].aimPoint || G.phase === 'toss' || !coarsePointer.matches)) {
    const { sx: x, sy: y } = project(target.x, target.y, 0);
    drawDots([[x-3,y], [x+3,y], [x,y-3], [x,y+3]], INK);
    drawDots([[x,y], [x-1,y], [x+1,y], [x,y+1], [x,y-1], [x-2,y], [x+2,y], [x,y+2], [x,y-2]], SIGNAL);
  }
}

/* ---------- input ---------- */
function steer(event) {
  const rect = run.getBoundingClientRect();
  const x = event.clientX-rect.left-rect.width/2, y = event.clientY-rect.top-rect.height/2;
  // Rest a thumb near centre without creeping. Ease back into small steps
  // and reach full speed at the same travel as before.
  const distance = Math.hypot(x,y), neutral = event.pointerType === 'touch' ? rect.width*.06 : 0;
  const scale = clamp((distance-neutral)/(rect.width*.34-neutral),0,1)/(distance || 1);
  touchRun = {id:event.pointerId,mx:x*scale,my:y*scale,sprint:distance>=rect.width*.4};
  run.firstElementChild.style.transform = 'translate('+touchRun.mx*rect.width*.27+'px,'+touchRun.my*rect.width*.27+'px)';
}
run.addEventListener('pointerdown',event=>{
  if (touchRun || G.paused || replay.active) return;
  run.setPointerCapture(event.pointerId);
  steer(event);
});
// A second touch can have implicit capture too. Only the steering thumb
// can move or release the pad while the other hand aims.
run.addEventListener('pointermove',event=>{if(touchRun?.id === event.pointerId && !G.paused) steer(event);});
run.addEventListener('lostpointercapture',event=>{
  if (touchRun?.id !== event.pointerId) return;
  touchRun=null;
  run.firstElementChild.style.transform='';
});
document.addEventListener('keyup',event=>heldKeys.delete(event.code));
function courtPoint(event) {
  const rect = canvas.getBoundingClientRect();
  if (closeUp && G.match && courtRenderer) {
    const box = locator.getBoundingClientRect();
    const u = (event.clientX-box.left)/box.width, v = (event.clientY-box.top)/box.height;
    // Keep one scale for the whole drag, even if it leaves the inset.
    const inset = aimDrag && !aimDrag.rebase ? aimDrag.start.inset : u>=0 && u<=1 && v>=0 && v<=1;
    // Allow six CSS pixels for a thumb near the net on small insets.
    // Cap the margin short of the nearest legal drop shot.
    return inset
      ? {x:(v-.5)*29,y:(.5-u)*16,inset:true,netMargin:clamp(6*29/box.height,1,2),
         touchHeight:event.pointerType === 'touch' ? box.height : undefined}
      : {x:-11+11*(event.clientY-rect.top)/rect.height,y:4.6-9.2*(event.clientX-rect.left)/rect.width};
  }
  if (projection.immersive && projection.pick) {
    return projection.pick(event.clientX,event.clientY);
  }
  const sx = (event.clientX-rect.left)*projection.width/rect.width;
  const sy = (event.clientY-rect.top)*projection.height/rect.height;
  return projection.baseline
    ? { x:(sy-projection.oy)/Math.sin(projection.elevation)/courtScale.x, y:(projection.ox-sx)/courtScale.y }
    : unproject(OX+(sx-OX)*S/projection.scale,OY+(sy-OY)*S/projection.scale*SIN/Math.sin(projection.elevation));
}
function pointAt(event) {
  if (G.twoPlayer || replay.active) return;
  if (embeddedCourt && G.match) {
    // A press to resume is not a new placement. Ignore its travel until
    // release too, while still allowing mouse hover between strokes.
    if (G.paused || (G.phase === 'toss' && !G.server)) return;
    if (!aimDrag && event.type === 'pointermove' && event.buttons) return;
  }
  const point = courtPoint(event);
  if (!aimDrag) aimNudge = null;
  if (aimDrag) {
    const {target,ball} = aimDrag;
    if (ball !== G.ball || G.paused || G.ball.hit) return;
    if (aimDrag.preview) {
      if (G.queuedHit || !(receivingServe() || G.phase === 'rally')) return;
      // A drop or lob moves the preview into a different depth range.
      // Continue from the visible spot, leaving any queued swing alone.
      const style = G.who[0].shot;
      if (target.style !== style) Object.assign(target,selectedTarget(),{style});
    } else if (!target.serve && (!G.queuedHit || G.phase !== 'rally')) return;
    // Rotating the phone can move the entire court under a held finger.
    // Keep the chosen spot on release, or fine-tune from the new position.
    if (aimDrag.rebase) {
      Object.assign(aimDrag, {start:{...point,relative:true}, target:{...target,...aim()},
        rebase:false, still:true, heldPointer:undefined, x:event.clientX, y:event.clientY});
      return;
    }
    const previewDepth = aimDrag.preview ? G.who[0].aimPoint?.x ?? -SHOT_X : undefined;
    const spot = moveDrag(aimDrag,point,G.side,event,projection.baseline,previewDepth);
    if (spot) setAim(0,spot);
  } else if (embeddedCourt && G.match && event.pointerType === 'touch' && (!closeUp || point.inset) &&
      point.x < 0 && point.x >= -(point.netMargin ?? 1)) {
    // A thumb on the net can land just beyond it. Keep that strip in
    // fine-aim mode. Even the shortest direct target is 2.8 units away.
    point.relative = true;
  } else if (!embeddedCourt || !G.match || point.x < 0) {
    // Crossing the near court to choose a shot mustn't pull aim into the net.
    rememberAim(0,point);
  }
  return point;
}
canvas.addEventListener('pointermove', event => {
  if (aimDrag ? event.pointerId !== aimDrag.id : !event.isPrimary && !touchRun) return;
  pointAt(event);
  if (G.paused || manualClock) draw();
});
canvas.addEventListener('pointerleave', () => {
  if (!G.twoPlayer && !(embeddedCourt && G.match)) G.who[0].aimPoint = null;
});
canvas.addEventListener('pointerdown', e => {
  // A second finger can hit while the first one is steering.
  if (G.twoPlayer || aimDrag || e.button !== 0 || (!e.isPrimary && !touchRun)) return;
  if (G.match && !G.paused && (G.phase==='serve-wait' || G.phase==='over')) life.skip();
  e.preventDefault();
  canvas.focus({ preventScroll: true });
  const start = pointAt(e);
  const adjustable = embeddedCourt && G.match && !G.paused && !!start;
  const serve = adjustable && choosingServe();
  const incoming = adjustable && G.phase === 'rally' && G.ball.by === 1 && !G.ball.hit;
  // On the near half a thumb can steer the next placement without
  // covering the target. This gesture never queues a swing and the
  // ball identity check above ends it as soon as the rival strikes.
  const preview = adjustable && canAimAhead();
  // Show the starting spot on touch, before the thumb moves far enough
  // to adjust the placement.
  if (preview && e.pointerType === 'touch') G.ball.aimAhead = true;
  // A fresh press can correct a return after the first drag ended. Only
  // the first press starts the swing, even when the ball arrives mid-drag.
  if (incoming && G.queuedHit) setAim(0,dragTarget(start,start,G.shotTarget,G.side));
  else if (!serve) tap(G.who[0].aimPoint);
  if (serve || preview || (incoming && G.queuedHit)) {
    const target = preview ? {...selectedTarget(), style:G.who[0].shot} : serve ? selectedTarget(true) : {...G.shotTarget};
    aimDrag = { id:e.pointerId, start, ball:G.ball, target, preview,
      still:e.pointerType === 'touch', x:e.clientX, y:e.clientY };
    canvas.setPointerCapture(e.pointerId);
  }
  draw();
});
canvas.addEventListener('pointerup', e => {
  const aiming = aimDrag?.id === e.pointerId;
  if (aiming) pointAt(e);
  // Touch release may grant permission even when pointerdown did not.
  // A serve already resumes audio inside tap().
  if (aiming && aimDrag.target.serve && choosingServe() && !G.paused) tap();
  else if (!muted && audio?.state !== 'running') ensureAudio();
  if (!aiming) return;
  aimDrag = null;
  draw();
});
canvas.addEventListener('lostpointercapture', e => {
  if (aimDrag?.id === e.pointerId) aimDrag = null;
});
document.addEventListener('pointerdown', () => { delete document.documentElement.dataset.keyboard; });
document.addEventListener('keydown', e => {
  if (e.key === 'Tab') document.documentElement.dataset.keyboard = '';
  if (e.ctrlKey || e.altKey || e.metaKey || document.querySelector('dialog[open]')) return;
  if (e.key === 'Escape' && !document.fullscreenElement && window.parent !== window) {
    e.preventDefault();
    if (document.documentElement.classList.contains('expanded')) fullscreen();
    else window.parent.postMessage({ type: 'islington-tennis:close-game' }, location.origin);
  }
  if (e.target.closest('select, input')) return;
  if (e.key.toLowerCase() === 'p' && !e.repeat) { e.preventDefault(); setPaused(!G.paused); }
  if (e.key.toLowerCase() === 'f' && !e.repeat) { e.preventDefault(); fullscreen(); }
  if (replay.active) {
    if (!e.target.closest('button, a') && (e.key === ' ' || e.key === 'Enter')) {
      e.preventDefault();
      if (!e.repeat) { tap(); draw(); }
    }
    return;
  }
  if (e.key.toLowerCase() === 'c' && !e.repeat && G.match && courtRenderer) {
    e.preventDefault();
    closeUp = !closeUp;
    fitCourt();
    draw();
  }
  if (G.twoPlayer || e.target.closest('button, a')) return;
  if (G.manual && !G.paused && /^(Key[WASD]|ShiftLeft|ShiftRight)$/.test(e.code)) {
    e.preventDefault();
    heldKeys.add(e.code);
    return;
  }
  if (G.match && !G.paused && !e.repeat && /^[1-5v]$/i.test(e.key)) {
    const button = e.key.toLowerCase()==='v' ? approach : selectors[Number(e.key)-1];
    if (!button.hidden) { e.preventDefault(); button.click(); }
    return;
  }
  if (G.drill && G.phase === 'over' && !G.paused && !e.repeat && /^[1-6]$/.test(e.key)) {
    const index = Number(e.key) - 1;
    if (G.drill[index] === false) { e.preventDefault(); restart([targets[index]]); }
    return;
  }
  if (e.key.startsWith('Arrow') && !G.paused) {
    const target = adjustableTarget(0,true);
    if (target) {
      e.preventDefault();
      // Keep the same fine step before and after a swing is queued.
      const fine = G.match && !e.repeat;
      nudgeAim(0,moveAim(target,e.key,G.side,fine,courtRenderer && G.match && !G.baseline && projection));
      draw();
    }
  }
  if (e.key === ' ' || e.key === 'Enter') { e.preventDefault(); if (!e.repeat) { tap(); draw(); } }
});

/* ---------- sound ---------- */
let audio = null, muted = true, noiseBuffer = null, effects = null;
let previewBounce = false, ownsPlayback = false;
let soundStart = null;
function clearSoundStart() {
  clearTimeout(soundStart);
  soundStart = null;
}
function mediaPlayback(enable) {
  // Use the media channel only for explicitly enabled game audio. Some
  // phones silence default Web Audio even with media volume turned up.
  if (!enable && !ownsPlayback) return;
  try {
    const session = navigator.audioSession;
    if (enable && session?.type === 'auto') {
      session.type = 'playback';
      ownsPlayback = true;
    } else if (!enable && ownsPlayback) {
      if (session?.type === 'playback') session.type = 'auto';
      ownsPlayback = false;
    }
  } catch { /* Optional API. Keep Web Audio available. */ }
}
function updateSound() {
  // Stay muted until the first explicit request succeeds. Court touches
  // can recover an interrupted session, but cannot opt in after a failure.
  if (previewBounce && audio?.state === 'running' && !G.paused) muted = false;
  const active = !muted && !G.paused && audio?.state === 'running';
  const retry = (previewBounce || !muted) && !G.paused && !active;
  if (!retry || audio?.state === 'closed') clearSoundStart();
  const label = soundStart !== null ? 'Starting…' : retry ? 'Retry sound' : muted ? 'Turn sound on' : 'Turn sound off';
  muteButton.setAttribute('aria-label', label);
  muteButton.title = label;
  muteButton.querySelector('span').textContent = retry ? label : muted ? 'Sound off' : G.paused ? 'Paused' : 'Sound on';
  muteButton.setAttribute('aria-pressed', String(!muted && !retry));
  mediaPlayback(active);
  if (active && previewBounce) {
    previewBounce = false;
    sound('bounce', .55);
  }
}
function ensureAudio(preview = false) {
  if (G.paused || (muted && !preview)) return;
  if (preview) previewBounce = true;
  let opening;
  try {
    if (!audio || audio.state === 'closed') {
      const AC = window.AudioContext || window.webkitAudioContext;
      opening = new AC();
      noiseBuffer = opening.createBuffer(1, opening.sampleRate / 4, opening.sampleRate);
      const data = noiseBuffer.getChannelData(0);
      for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
      effects = courtSound(opening);
      audio = opening;
      audio.onstatechange = updateSound;
    }
    // Resume inside the gesture, including a newly suspended context and
    // Safari's interrupted state. A blocked request can stay pending.
    const resumed = audio.resume();
    if (preview && audio.state !== 'running') {
      // Don't prompt for a retry while the phone is opening its audio
      // session. Bound the wait and ignore a previous tap's completion.
      clearSoundStart();
      const finish = () => {
        if (soundStart !== timer) return;
        clearSoundStart();
        updateSound();
      };
      const timer = setTimeout(finish, 900);
      soundStart = timer;
      resumed.then(finish, finish);
    } else resumed.then(updateSound, updateSound);
  } catch {
    clearSoundStart();
    // Discard partial setup rather than exposing a running but silent context.
    if (opening && opening !== audio) opening.close().catch(() => {});
  }
  updateSound();
}
function suspendSound() {
  previewBounce = false;
  effects?.clear();
  if (audio && audio.state !== 'closed') audio.suspend().catch(() => {});
  updateSound();
}
function burst(at, length, level, freq) {
  const src = audio.createBufferSource(), gain = audio.createGain(), filter = audio.createBiquadFilter();
  src.buffer = noiseBuffer;
  filter.type = 'bandpass'; filter.frequency.value = freq; filter.Q.value = .8;
  gain.gain.setValueAtTime(level, at);
  gain.gain.exponentialRampToValueAtTime(.0005, at + length);
  src.connect(filter).connect(gain).connect(audio.destination);
  src.start(at); src.stop(at + length + .01);
  effects.track(src);
}
// Quiet, non-musical calls use the existing effects bus. Record the
// edge even when muted so a later unmute cannot replay a past visit.
let previousCue, lastOwl = -Infinity, lastRustle = -Infinity;
function parkSound(cue) {
  if (cue === previousCue) return;
  previousCue = cue;
  if (!cue || muted || G.paused || audio?.state !== 'running') return;
  const now = audio.currentTime;
  if (cue === 'leaves' || cue === 'wings') {
    if (cue === 'leaves' && G.time - lastRustle < 24) return;
    lastRustle = G.time;
    const leaves = cue === 'leaves';
    for (let i=0;i<(leaves?9:5);i++) {
      burst(now+i*(leaves?.116:.068),leaves?.21:.082,leaves?.013:.034,
        leaves?2800+620*Math.sin(i*4):910+i*160);
    }
    return;
  }
  if (cue === 'owl') {
    if (G.time-lastOwl < 520) return;
    lastOwl = G.time;
  }
  const cat=cue==='cat', owl=cue==='owl';
  const length=cat?.54:owl?.71:.136;
  const osc=audio.createOscillator(), vol=audio.createGain();
  osc.type=cat?'triangle':'sine';
  osc.frequency.setValueAtTime(cat?508:owl?361:2860,now);
  osc.frequency.exponentialRampToValueAtTime(cat?782:owl?426:3880,now+length*.31);
  osc.frequency.exponentialRampToValueAtTime(cat?463:owl?337:2390,now+length);
  vol.gain.setValueAtTime(0,now);
  vol.gain.linearRampToValueAtTime(cat?.023:owl?.026:.009,now+length*.19);
  vol.gain.exponentialRampToValueAtTime(.0001,now+length);
  osc.connect(vol).connect(audio.destination);
  osc.start(now); osc.stop(now+length+.01); effects.track(osc);
}
function sound(kind, amount = .6) {
  if (muted || G.paused || audio?.state !== 'running') return;
  // Use the existing impact synthesis while the clips load or if decoding
  // fails. Keep the 3D game's venue-specific applause rules.
  if (!G.classic) {
    try { if (effects.play(kind,amount,G)) return; }
    catch { /* A failed clip must not interrupt play. */ }
    if (kind === 'point') return;
  }
  const now = audio.currentTime;
  if (kind === 'point' && amount > .6) {
    for (let k = 0; k < 9; k++) burst(now + .05 + k * .09 + Math.random() * .05, .05, .05 + Math.random() * .05, 1500 + Math.random() * 1200);
  }
  const spec = {
    hit: [520, 170, .07, .2 * amount + .1, 'square'],
    serve: [640, 150, .09, .32, 'square'],
    bounce: [190, 90, .07, .22 * amount + .03, 'sine'],
    net: [130, 70, .12, .22 * amount, 'triangle'],
    point: [660, 880, .16, .07, 'triangle'],
  }[kind];
  if (kind === 'hit' || kind === 'serve') burst(now, .03, .12, 2600);
  const gain = audio.createGain(), osc = audio.createOscillator();
  osc.type = spec[4];
  osc.frequency.setValueAtTime(spec[0], now);
  osc.frequency.exponentialRampToValueAtTime(spec[1], now + spec[2]);
  gain.gain.setValueAtTime(spec[3], now);
  gain.gain.exponentialRampToValueAtTime(.0005, now + spec[2]);
  osc.connect(gain).connect(audio.destination);
  osc.start(now); osc.stop(now + spec[2] + .01);
  effects.track(osc);
}
const muteButton = document.getElementById('mute');
muteButton.addEventListener('click', event => {
  if (G.paused) {
    muted = !muted;
    updateSound();
  } else if (!muted && audio?.state === 'running') {
    muted = true;
    suspendSound();
  } else ensureAudio(true);
  // Keep arrows and Space on the court after a tap or click. Keyboard
  // activation has zero click detail and should leave focus on Sound.
  if (event.detail > 0 && embeddedCourt && G.match && !G.twoPlayer && !G.paused) canvas.focus({preventScroll:true});
});

/* ---------- site controls and lifecycle ---------- */
const pauseButton = document.getElementById('pause');
const bestKey = 'islington-tennis:mini-tennis-best';
// Called during G initialisation, before the later const declarations run.
function readBest() { try { const n = Number(localStorage.getItem('islington-tennis:mini-tennis-best')); return Number.isSafeInteger(n) && n >= 0 ? n : 0; } catch { return 0; } }
function saveBest(n) { try { localStorage.setItem(bestKey, String(n)); } catch { /* Play remains available without storage. */ } }
const coarsePointer = matchMedia('(pointer: coarse)');
let usingPad = false;
document.addEventListener('pointerdown',()=>{ usingPad = false; });
document.addEventListener('keydown',()=>{ usingPad = false; });
function renderControls() {
  let hint = G.status;
  const placing = adjustingAim() &&
    (G.showAim || G.level === 'social' || closeUp);
  if (G.paused && G.twoPlayer && !hasBoth()) hint = 'Paused · Reconnect ' + playerNames().filter((_,i)=>pads[i]===null).join(' and ') + ' to play';
  else if (G.paused && G.conditions === 'delay') hint = usingPad || G.twoPlayer ? 'Rain delay · Press Start for dry play' : 'Rain delay · Resume for dry play';
  else if (G.paused) hint = usingPad || G.twoPlayer ? 'Paused · Press Start to resume' : 'Paused · Select Resume to continue';
  else if (replay.active) hint = G.status;
  else if (G.drill) {
    if (canAimFollow()) {
      hint = G.queuedHit ? (volleying() ? 'Volley ready' : 'Next shot ready') : currentTarget().label + (coarsePointer.matches ? ' · Tap the new ring' : ' · Click the new ring or use arrows + Space');
    } else if (returning() && G.phase === 'serve-wait') {
      const pattern = changing() ? 'Crosscourt then down the line' : (plusOne() ? 'Return + 1 · ' : '') + targets[G.drill.length].label;
      hint = pattern + (coarsePointer.matches ? ' · Tap to receive' : ' · Click or press Space to receive');
    } else if (returning() && (G.phase === 'toss' || (G.phase === 'rally' && G.ball.by === 1))) {
      hint = G.queuedHit ? 'Return ready' : 'Aim for the mint ring · ' + (coarsePointer.matches ? 'Tap to return' : 'Click or press Space');
    } else if (G.phase === 'serve-wait') hint = (volleying() ? 'Serve & volley · ' : plusOne() ? 'Serve + 1 · ' : '') + targets[G.drill.length].label +
      (coarsePointer.matches ? ' · Tap the mint ring' : ' · Click the ring or use arrows + Space');
    const retryShot = activeRetry();
    if (retryShot) {
      const receive = returning() && G.phase === 'serve-wait';
      const action = coarsePointer.matches ? (receive ? 'Tap to receive' : 'Tap the ring')
        : (receive ? 'Click or Space to receive' : 'Click the ring or use arrows + Space');
      hint = retryShot.correction + ' · ' + action;
    }
    if (G.phase === 'over') {
      if (!G.focus) hint += ' · Select the court for all six';
      else hint += ' · Focus · ' + G.focus + (coarsePointer.matches ? ' · Tap a ring to retry' : ' · Click a ring to retry');
    }
  }
  else if (G.match && G.phase === 'serve-wait') {
    const situation = pressure(G.match,playerNames());
    const action = G.twoPlayer ? G.status + ' · A / ✕' : G.server ? (G.faults ? 'Rival’s second serve' : 'Rival to serve') :
      (G.faults ? 'Second serve · ' : '') + (usingPad ? 'A / ✕ to serve' : aimDrag ? 'Release to serve' :
        placing ? 'Space to serve' :
        coarsePointer.matches ? 'Tap or drag to serve' : 'Click, drag or press Space to serve');
    const sameServer = G.twoPlayer && situation.endsWith(' · ' + playerNames()[G.server]);
    const lane = placing && !situation && !G.faults && (choosingServe() || receivingServe())
      ? placementLabel(selectedTarget(choosingServe()),projection.baseline) + ' · ' : '';
    hint = sameServer ? situation + (G.faults ? ' · Second serve' : '') + ' · A / ✕ to serve' :
      situation ? situation + ' · ' + action : lane + action;
  } else if (G.match && G.phase === 'toss') {
    if (G.twoPlayer) hint = playerNames()[G.server] + ' · Hit again for power';
    else if (G.server) hint = placing && receivingServe()
      ? placementLabel(selectedTarget(),projection.baseline) + ' · Wait for serve'
      : 'Aim now · Hit after the serve';
    else hint = 'Hit again at the top for power';
  } else if (G.match && G.phase === 'rally') {
    hint = G.ball.by === 0 ? (G.rush ? 'Moving to the net' : 'Choose your next shot') :
      G.queuedHit ? (G.ball.volley ? 'Volley ready' : shotLabel(G.shotTarget.style) + ' queued') :
      (usingPad ? 'Aim and press A / ✕' : coarsePointer.matches ? 'Tap or drag' : 'Aim and hit') + (G.ball.volley ? ' to volley' : ' to return');
  } else if (G.phase === 'serve-wait' && G.server === 0) {
    const action = coarsePointer.matches ? 'Tap the court' : 'Click the court or press Space';
    hint = G.faults ? 'Second serve · ' + action : action + ' to serve';
  } else if (G.phase === 'over') hint += G.match ? (usingPad || G.twoPlayer ? ' · View for stats · A / ✕ for rematch' : ' · Match for stats · Tap for rematch') : ' · Select the court to play again';
  else if (G.phase === 'rally' && G.rally === 1) hint = 'Aim on the far side to return the ball';
  if (G.match && G.manual && !G.paused && G.phase === 'rally') {
    if (G.twoPlayer) {
      const receiver = playerNames()[1-G.ball.by];
      hint = receiver + (G.queuedHit ? ' · Swing ready · Get in reach' : ' · Aim and hit to return');
      if (!G.queuedHit && G.contactHint && G.time-G.contactAt < .43) hint = playerNames()[G.ball.by] + ' · ' + G.contactHint;
    } else if (G.queuedHit) hint = shotLabel(G.shotTarget.style) + ' queued · Get in reach';
    else if (G.ball.by === 0 && G.contactHint && G.time-G.contactAt < .58) hint = G.ball.style==='smash' ? G.contactHint : G.contactHint + ' · ' + (G.ball.style==='volley'?'Drive':G.ball.style);
    else if (G.ball.by === 0) hint = usingPad ? 'Left stick to move · RB to sprint' : coarsePointer.matches ? 'Drag the stick to move' : 'WASD to move · Shift to sprint';
    else hint = usingPad ? 'Right stick to aim · RT to hit' : coarsePointer.matches ? 'Move and tap to hit' : 'Move and press Space to hit';
  }
  if (G.match && !G.paused && !replay.active && G.phase === 'rally') {
    if (G.ball.hit) hint = 'Watching the bounce';
    else if (!G.twoPlayer && G.queuedHit && G.shotTarget.style !== currentShot(0)) {
      hint = shotLabel(G.shotTarget.style) + ' queued · ' + shotLabel(currentShot(0)) + ' next';
    } else if (placing && !G.manual && !G.rush) {
      if (canAimAhead()) {
        hint = shotLabel(currentShot(0)) + ' · ' + placementLabel(selectedTarget(),projection.baseline);
      } else if (G.queuedHit) {
        hint += ' · ' + placementLabel(G.shotTarget,projection.baseline);
      } else if (G.ball.by === 1) {
        hint = placementLabel(selectedTarget(),projection.baseline) + (usingPad ? ' · A / ✕' : ' · Space') + (G.ball.volley ? ' to volley' : ' to hit');
      }
    }
  }
  if (G.match && !G.paused && G.conditions === 'breeze' && hint.length < 33 &&
      (G.phase === 'serve-wait' || G.phase === 'rally')) hint += ' · Wind →';
  if (previousScore && !G.paused) hint = '';
  if (nodes.status.textContent !== hint) nodes.status.textContent = hint;
}
let raf = 0, last = 0, accumulator = 0, manualClock = false;
function schedule() { if (!raf && !G.paused && !document.hidden && !manualClock) { last = performance.now(); raf = requestAnimationFrame(frame); } }
function setPaused(value) {
  if (!value && G.twoPlayer && !hasBoth()) return;
  if (!value && G.conditions === 'delay') G.conditions = 'clear';
  if (value) releaseFeet();
  G.paused = value; pauseButton.setAttribute('aria-label', value ? 'Resume play' : 'Pause play'); pauseButton.title = value ? 'Resume play' : 'Pause play'; pauseButton.setAttribute('aria-pressed', String(value));
  pauseButton.querySelector('span').textContent = value ? 'Resume' : 'Pause';
  canvas.setAttribute('aria-label', value ? 'Mini tennis paused' : 'Mini tennis court');
  if (raf) cancelAnimationFrame(raf); raf = 0; accumulator = 0; renderControls();
  if (value) suspendSound(); else { if (!muted) ensureAudio(); schedule(); }
}
function finishReplay(skip) {
  if (skip) life.skip();
  replay.reset();
  if (skip && G.phase === 'point-end') {
    effects?.clear();
    startPoint();
  }
  fitCourt();
}
document.getElementById('skip').addEventListener('click',()=>{
  if (!replay.active) return;
  finishReplay(true);
  canvas.focus({preventScroll:true});
  draw();
});
function tick(dt) {
  const step = dt*.8;
  if (replay.active) {
    if (!replay.advance(step)) finishReplay(false);
    return;
  }
  const playing = G.phase === 'toss' || G.phase === 'rally';
  update(step);
  if (courtRenderer && G.manual && G.match && G.phase === 'rally' && (G.twoPlayer || G.ball.by===1)) {
    const receiver = 1-G.ball.by;
    G.ball.preview = prepareReturn(G.who[receiver],G.ball,endOf(receiver),GRAVITY,BALL_R);
  }
  if (!courtRenderer || !G.match || !autoReplay) return;
  if ((playing || G.phase === 'toss') && !(G.phase === 'rally' && G.ball.t === 0)) replay.record(G);
  // Give the point call a beat before cutting to the final shot.
  if ((G.phase === 'point-end' || G.phase === 'over') &&
      G.timer >= .32 && replay.begin(G.twoPlayer)) {
    releaseFeet();
    fitCourt();
  }
}
function frame(now) {
  raf = 0;
  if (document.hidden || G.paused || manualClock) return;
  accumulator += Math.min(.05, (now - last) / 1000); last = now;
  // Keep the original map cadence. Full view draws live rallies at up to 60 Hz.
  const active = replay.active || projection.immersive && (G.phase === 'rally' || G.phase === 'toss' || G.manual);
  if (accumulator >= 1 / (active ? 60 : 30)) {
    // Present the contact frame even if a strike falls between displays.
    // The next frame consumes the remaining time at the same tick rate.
    while (accumulator >= 1 / 120) {
      if (G.match && G.ball !== drawnBall && G.ball.t === 0 && G.phase === 'rally') break;
      tick(1 / 120);
      accumulator -= 1 / 120;
    }
    draw();
  }
  raf = requestAnimationFrame(frame);
}
function restart(round) { G.first = 1; resetMatch(round); if (!document.hidden) setPaused(G.conditions === 'delay'); draw(); }
function fullscreen() {
  if (window.parent !== window && document.documentElement.classList.contains('on-map')) {
    window.parent.postMessage({type:'islington-tennis:resize-game'}, location.origin);
    return;
  }
  const change = document.fullscreenElement ? document.exitFullscreen?.() : document.documentElement.requestFullscreen?.();
  change?.catch(() => {});
}
document.documentElement.classList.toggle('standalone', window.parent === window);
pauseButton.addEventListener('click', () => {
  setPaused(!G.paused);
  if (!G.paused) canvas.focus({preventScroll:true});
});
// Opening instructions must not cost a point or resume an already paused game.
function showPanel(id) {
  const panel = document.getElementById(id);
  const wasPaused = G.paused;
  padLost = false;
  setPaused(true);
  panel.returnValue = '';
  panel.addEventListener('close', () => {
    if (id === 'setup') {
      document.getElementById('options').setAttribute('aria-expanded','false');
      window.frameElement?.classList.remove('match-centre-open');
    }
    const apply = panel.returnValue === 'new';
    const keepScore = apply && settingsOnly();
    if (apply) {
      if (!aimGuide.disabled) G.showAim = aimGuide.checked;
      G.conditions = format.value === 'classic' ? 'clear' : matchConditions(venue.value,floodlit,conditions.value);
      if (!camera.disabled) {
        closeUp = camera.value === 'close';
        autoReplay = replays.value === 'slow';
        if (!autoReplay) replay.reset();
      }
    }
    if (apply && !keepScore) {
      G.twoPlayer = pairing;
      G.manual = G.twoPlayer || (!movement.disabled && movement.value === 'manual');
      G.format = format.value;
      G.level = opponent.value;
      G.venue = venue.value;
      G.classic = G.format === 'classic';
      G.who[0].aimPoint = null;
      restart();
    } else if (panel.returnValue === 'restart') restart();
    else {
      if (keepScore && !G.twoPlayer && (movement.value === 'manual') !== G.manual) {
        G.manual = movement.value === 'manual';
        G.rush = false;
        G.queuedHit = false;
        // An assisted volley interception belongs to the old stance.
        if (G.ball.by === 1) G.ball.volley = false;
        renderShots();
      }
      if (keepScore) { fitCourt(); draw(); }
      if (G.conditions === 'delay') setPaused(true);
      else if (!padLost && !wasPaused && !document.hidden && document.hasFocus()) setPaused(false);
      else renderControls();
    }
    canvas.focus({preventScroll:true});
  }, {once:true});
  panel.showModal();
  if (id === 'setup') window.frameElement?.classList.add('match-centre-open');
  if (usingPad && id === 'setup') panel.querySelector('select:enabled')?.focus();
  else panel.scrollTop = 0;
}
document.getElementById('help').addEventListener('click', () => showPanel('guide'));
selectors.forEach(button => button.addEventListener('click', () => {
  if (choosingServe()) G.serve = button.dataset.shot;
  else chooseReturnShot(0,button.dataset.shot);
  renderShots();
  canvas.focus({preventScroll:true});
  draw();
}));
approach.addEventListener('click', () => {
  G.rush = !G.rush;
  renderShots();
  canvas.focus({preventScroll:true});
});
function settingsOnly() {
  const viewChange = (camera.value === 'close') !== closeUp || (replays.value === 'slow') !== autoReplay ||
    (!aimGuide.disabled && aimGuide.checked !== G.showAim);
  return G.twoPlayer === pairing && !!G.match && format.value === G.format && opponent.value === G.level &&
    venue.value === G.venue && (viewChange || G.phase !== 'over' &&
      (conditions.value !== G.conditions || (!pairing && (movement.value === 'manual') !== G.manual)));
}
const players = document.querySelectorAll('#players button');
players.forEach((button,i)=>button.addEventListener('click',()=>{
  pairing = i === 1;
  showFormat();
}));
function showFormat() {
  const classic = format.value === 'classic';
  if (classic) pairing = false;
  venue.disabled = classic;
  camera.disabled = replays.disabled = classic || !courtRenderer;
  document.getElementById('views').hidden = camera.disabled;
  aimGuide.disabled = camera.disabled || camera.value === 'close' || pairing || opponent.value === 'social';
  aimGuide.closest('label').hidden = aimGuide.disabled;
  const indoor = venue.value === 'indoor';
  conditions.disabled = classic || indoor || !courtRenderer;
  conditions.closest('label').hidden = classic || !courtRenderer;
  venue.querySelector('[value=indoor]').disabled = !courtRenderer;
  for (const option of conditions.options) {
    option.hidden = option.disabled = option.value !== matchConditions(venue.value,floodlit,option.value);
  }
  conditions.value = matchConditions(venue.value,floodlit,conditions.value);
  players[1].disabled = classic;
  players.forEach((button,i)=>button.setAttribute('aria-pressed',String(i === Number(pairing))));
  for (const select of [opponent,movement]) {
    select.disabled = classic || pairing;
    select.closest('label').hidden = pairing;
  }
  document.getElementById('controllers').hidden = !pairing;
  document.querySelector('#controllers p').textContent = hasBoth()
    ? 'P1 wears green at the near end. P2 wears coral at the far end.'
    : 'Press a button on each of two standard gamepads to play on this screen.';
  document.querySelectorAll('#controllers span').forEach((el,i)=>{
    const ready = pads[i] !== null;
    el.classList.toggle('ready',ready);
    el.textContent = 'P' + (i+1) + (ready ? ' connected' : ' waiting');
  });
  document.getElementById('movement-guide').hidden = movement.disabled || movement.value !== 'manual';
  document.getElementById('reset-note').textContent = settingsOnly() ? 'Apply changes and keep the current score.' : 'New matches reset the score and keep your best rally.';
  const start = document.querySelector('#setup button[value=new]');
  start.disabled = pairing && !hasBoth();
  start.textContent = classic ? 'Play archive' : settingsOnly() ? 'Apply changes' : 'Start match';
}
for (const field of [format,venue,opponent,movement,conditions,camera,replays,aimGuide]) field.addEventListener('change',showFormat);
function showScorecard(m, finished) {
  // Capture the match being played. Editing the form only previews the next setup.
  const names = playerNames();
  const columns = m ? scoreColumns(m) : [['Points',G.score]];
  const table = document.querySelector('#summary table');
  table.replaceChildren();
  const heading = table.createTHead().insertRow();
  const title = !m ? 'Archive' : m.format === 'tie-break' ? 'Tie-break' :
    m.format === 'set' ? 'One set' : m.format === 'three' ? 'Best of 3' : 'Best of 5';
  for (const label of [title,...columns.map(([label])=>label)]) {
    const th = document.createElement('th');
    th.textContent = label;
    heading.append(th);
  }
  const body = table.createTBody();
  names.forEach((name,i)=>{
    const row = body.insertRow();
    const th = document.createElement('th');
    th.scope = 'row';
    th.textContent = name;
    row.append(th);
    for (const [,values] of columns) row.insertCell().textContent = values[i];
  });
  const service = document.getElementById('service');
  const serving = m ? server(m) : serverForPoint(G.first,totalPoints());
  service.textContent = finished ? 'Final' : names[serving] + ' serving';
  service.classList.toggle('serving',!finished);
  document.getElementById('longest').textContent = G.longest;
  document.querySelector('#match-location span').textContent = m ? venue.selectedOptions[0].textContent : 'Pixel archive';
}
const setup = document.getElementById('setup'), statsToggle = document.getElementById('stats-toggle');
function showStats(open) {
  setup.classList.toggle('stats-open',open);
  statsToggle.textContent = open ? 'Setup' : 'Stats';
  setup.scrollTop = 0;
}
statsToggle.addEventListener('click',()=>showStats(!setup.classList.contains('stats-open')));
document.getElementById('options').addEventListener('click', () => {
  showStats(false);
  document.getElementById('options').setAttribute('aria-expanded','true');
  pairing = G.twoPlayer;
  if (!G.twoPlayer) movement.value = G.manual ? 'manual' : 'assisted';
  venue.value = G.venue;
  conditions.value = G.conditions;
  camera.value = closeUp ? 'close' : 'court';
  aimGuide.checked = G.showAim;
  replays.value = autoReplay ? 'slow' : 'off';
  format.value = G.format;
  opponent.value = G.level;
  showFormat();
  const m = G.match;
  const finished = G.phase === 'over';
  const won = m ? m.winner === 0 : G.score[0] > G.score[1];
  document.getElementById('setup-heading').textContent = finished ? victory(won ? 0 : 1) : 'Match centre';
  showScorecard(m,finished);
  const stats = document.getElementById('stats');
  stats.replaceChildren();
  const row = (label, values) => {
    const tr = document.createElement('tr');
    const title = document.createElement('th');
    title.textContent = label;
    tr.append(title);
    for (const value of values) tr.insertCell().textContent = value;
    stats.append(tr);
  };
  row('Points won', G.score);
  if (m) {
    row('First serves in',m.stats.servicePoints.map((n,i)=>n ? Math.round(100*m.stats.firstServes[i]/n)+'%' : '–'));
    row('Aces',m.stats.aces);
    row('Double faults',m.stats.doubleFaults);
    row('Winners',m.stats.winners);
    row('Volleys played',m.stats.volleys);
  }
  showPanel('setup');
});
retry.addEventListener('click', () => {
  if (!G.drill || G.phase !== 'over') return;
  const missed = G.misses.map(miss => miss.attempt);
  if (missed.length) restart(missed);
  canvas.focus({preventScroll:true});
});
switchDrill.addEventListener('click', () => {
  challenge = returning() ? 'serve' : 'return';
  restart();
  canvas.focus({preventScroll:true});
});
plan.addEventListener('click', () => {
  if (!plan.hidden && G.drill && G.phase === 'over') {
    window.parent.postMessage({type:'islington-tennis:plan-practice', drill:challenge, focus:G.focus}, location.origin);
  }
});
document.getElementById('match').addEventListener('click', () => {
  G.drill = null;
  G.format = 'tie-break';
  G.who[0].aimPoint = null;
  restart();
  canvas.focus({preventScroll:true});
});
document.getElementById('restart').addEventListener('click', () => {
  if (G.phase !== 'over' && (totalPoints() || G.phase !== 'serve-wait' || G.faults)) showPanel('confirm');
  else { restart(); canvas.focus({preventScroll:true}); }
});
document.addEventListener('visibilitychange', () => { if (document.hidden) setPaused(true); });
if (withMatches) connectPad((i,pressed,x,y,dt,sticks) => {
  usingPad = true;
  if (pressed(11) && G.match) { fullscreen(); return true; }
  if (pressed(9)) { pauseButton.click(); return true; }
  if (pressed(8) && !G.drill) { document.getElementById('options').click(); return true; }
  if (G.paused) {
    if (pressed(0)) { pauseButton.click(); return true; }
    return;
  }
  if (replay.active) {
    if (pressed(0) || pressed(7)) { tap(); draw(); return true; }
    return;
  }
  const active = !G.twoPlayer || (G.phase === 'rally' ? G.ball.by !== i : G.server === i);
  if (G.match) {
    const pick = pressed(2) ? (currentShot(i)==='topspin' ? 'drive' : 'topspin') :
      pressed(1) ? 'slice' : pressed(3) ? 'lob' : pressed(4) ? 'drop' : null;
    if (pick && !(active && G.queuedHit && G.twoPlayer)) {
      if (!choosingServe(i)) chooseReturnShot(i,pick);
      else if (pick !== 'lob' && pick !== 'drop') G.serve = pick;
      renderShots();
    }
    if (G.manual) {
      padRun[i] = sticks.mx || sticks.my ? sticks : null;
      x = sticks.rx;
      y = sticks.ry;
    } else if (pressed(5)) approach.click();
  }
  const target = active && (x || y) && adjustableTarget(i,sticks.hitting);
  if (target) {
    const diagonal = G.match && !G.baseline && projection;
    nudgeAim(i,padAim(target,x,y,dt,G.side,endOf(i),diagonal));
  }
  const hit = pressed(0) || (G.match && pressed(7));
  const between = G.phase === 'point-end' || G.phase === 'over';
  if (hit && (active || between)) tap(undefined,i);
  if (manualClock) draw();
  return hit && between;
}, () => G.twoPlayer, (next,old) => {
  pads = next;
  document.documentElement.classList.toggle('has-pads',pads.some(index=>index!==null));
  const lost = old.some((index,i)=>index!==null && index!==pads[i] && (G.twoPlayer || (!i && usingPad)));
  if (lost && G.phase !== 'over') {
    padLost = true;
    setPaused(true);
    usingPad = G.twoPlayer;
  }
  if (document.getElementById('setup').open) showFormat();
  renderControls();
});
window.addEventListener('blur', () => {
  releaseFeet();
  // Sizing the embedded court keeps play in the same page; leaving the page pauses it.
  try { if (window.parent !== window && window.parent.document.hasFocus()) return; } catch { /* Other origins cannot share focus state. */ }
  if (G.phase !== 'over' || replay.active) setPaused(true);
});
window.addEventListener('pagehide', () => {
  setPaused(true);
  if (audio && audio.state !== 'closed') audio.close().catch(() => {});
});
document.addEventListener('courtviewchange',()=>{fitCourt();draw();});
// Switching back to a local pitch can resize the iframe but leave the
// stage the same size once the broadcast padding has gone.
const courtSize = new ResizeObserver(fitCourt);
courtSize.observe(stage);
courtSize.observe(document.documentElement);
document.addEventListener('fullscreenchange', fitCourt);
if (!G.drill && !G.classic) {
  G.match = newMatch(G.format,G.first);
  life.reset(G);
}
fit();
if (!embeddedCourt) bake();
startPoint(); draw(); schedule();
window.render_game_to_text = () => JSON.stringify({
  coordinates: 'Court centre is (0,0); x goes from far (-) to near (+), y is across court, z is height.',
  mode: G.drill ? challenge + '-drill' : G.match?.format ?? 'tie-break', phase: G.phase, queuedHit: G.queuedHit, paused: G.paused, muted, time: +G.time.toFixed(3),
  camera: projection.focus == null ? 'court' : 'close', showAim:G.showAim, autoReplay:!!(courtRenderer && G.match && autoReplay),
  replay: replay.active ? {speed:.5,progress:replay.sample().progress,focus:projection.focus,ball:replay.sample().frame.ball} : null,
  manual:G.manual, twoPlayer:G.twoPlayer, pads, shots:[currentShot(0),currentShot(1)], immersive:!!projection.immersive, speed:+G.who[0].moved.toFixed(2),
  view: courtRenderer && !G.classic ? '3D' : embeddedCourt ? 'loading' : 'pixel', match: G.match, opponent: G.twoPlayer ? 'local' : G.level,
  venue: showCourt() ? G.venue : 'local', conditions:G.match ? G.conditions : null, collection: G.collection && {...G.collection,elapsed:G.timer},
  shot: currentShot(0), rush:G.rush, hint:nodes.status.textContent,
  drill: G.drill && { attempts: G.drill, landings: G.landings, focus: G.focus, total: targets.length, bounce: G.bounce, retry: activeRetry(), target: currentTarget(), follow: G.follow, radius: targetRadius },
  score: G.score, server: G.twoPlayer ? playerNames()[G.server] : G.server === 0 ? 'you' : 'rival', faults: G.faults, rally: G.rally, returns: G.returns, best: G.best, status: G.status,
  ball: G.ball && Object.fromEntries(['x','y','z','t','wS','wE','by','held','landed','style','volley','kind'].map(key => [key, typeof G.ball[key] === 'number' ? +G.ball[key].toFixed(3) : G.ball[key]])),
  shotTarget: G.shotTarget, landing:G.ball?.land, target: aim(), targetIn: aim() ? isIn(aim()) : null,
  details:projection.details, park:projection.park, light:projection.light,
  players: G.who.map(p => ({ hand: p.hand, x: +p.x.toFixed(2), y: +p.y.toFixed(2) })),
});
window.advanceTime = ms => {
  manualClock = true; cancelAnimationFrame(raf); raf = 0;
  if (!G.paused && !document.hidden && Number.isFinite(ms) && ms > 0) {
    let remaining = Math.min(ms / 1000, 10);
    while (remaining > 0) { const dt = Math.min(1 / 120, remaining); tick(dt); remaining -= dt; }
  }
  draw();
};
