// Singles scoring is independent of animation and of the six practice drills.
import { serverForPoint } from './rules.js';

// The indoor hall is a separate illustration. Local games stay attached
// to the selected outdoor pitch, including its own recorded lighting flag.
export function matchConditions(venue, lit, value) {
  if (venue === 'indoor') return 'indoor';
  if (value === 'lights' && venue === 'local' && lit) return value;
  return ['cloud','breeze','rain','delay'].includes(value) ? value : 'clear';
}

// Pick the wind at contact so the landing marker and both receivers read
// the same flight. Longer, higher shots carry further in the crosswind.
export function shotWeather(conditions, duration, serve) {
  const drift = conditions === 'breeze' ? -Math.min(serve ? .1 : .45, .145*duration**2) : 0;
  return {drift, acceleration:2*drift/(duration*duration), bounce:conditions === 'rain' ? .93 : 1};
}

// The tape sags at the centre and rises towards each post. Judge the
// same ball in both cameras, regardless of the small-screen visibility aid.
export function hitsMatchNet(y, height) {
  return Math.abs(y) <= 6.12 && height < .96 + .022*Math.abs(y) + .047;
}

export function newMatch(format, first) {
  return {
    format, first, sets: [], games: [0,0], points: [0,0], winner: null,
    stats: ['points', 'aces', 'doubleFaults', 'winners', 'volleys', 'firstServes', 'servicePoints']
      .reduce((stats, key) => ({...stats, [key]:[0,0]}), {}),
  };
}

export const inTieBreak = m => m.format === 'tie-break' || m.games.every(g => g === 6);
export const server = m => inTieBreak(m) ? serverForPoint(m.first, m.points[0]+m.points[1]) : m.first;
export function pointLabels(m) {
  if (inTieBreak(m)) return m.points.map(String);
  return m.points.map((p,i) => p < 3 ? ['0','15','30'][p] : p > 3 && p > m.points[1-i] ? 'Ad' : '40');
}

// The last game resets both counters. Keep its completed set on the scorecard.
export function scoreColumns(m) {
  if (m.format === 'tie-break') return [['Points',m.points]];
  const sets = m.sets.slice();
  if (m.winner === null) sets.push(m.games);
  const columns = sets.map((games,i) => [m.format === 'set' ? 'Games' : String(i+1),games]);
  if (m.winner === null) columns.push([inTieBreak(m) ? 'TB' : sets.length > 2 ? 'Pts' : 'Points',pointLabels(m)]);
  return columns;
}

function wonGame(m, i, extra) {
  const n = m.points[i] + extra;
  return n >= (inTieBreak(m) ? 7 : 4) && n - m.points[1-i] >= 2;
}
function wonSet(m, i) {
  return inTieBreak(m) || (m.games[i] >= 5 && m.games[i] > m.games[1-i]);
}
function wonMatch(m, i) {
  const needed = m.format === 'five' ? 3 : m.format === 'three' ? 2 : 1;
  return 1 + m.sets.filter(pair => pair[i] > pair[1-i]).length >= needed;
}
export function pressure(m, names = ['You','Rival']) {
  const i = m.points[0] > m.points[1] ? 0 : 1;
  if (wonGame(m, i, 1)) {
    const what = wonSet(m, i) ? wonMatch(m, i) ? 'Match' : 'Set' : server(m) === i ? 'Game' : 'Break';
    return what + ' point · ' + names[i];
  }
  if (!inTieBreak(m) && m.points[0] >= 3 && m.points[0] === m.points[1]) return 'Deuce';
  return '';
}

// The score belongs to the winner, but a missed return or fault belongs to the other player.
export function pointCall(result, winner, reason, names = ['You','Rival']) {
  const name = names[winner];
  const call = name + (name === 'You' ? ' win' : ' wins') + ' the ' + result.toLowerCase();
  if (reason === 'ace') return call + ' · Ace';
  const error = {missed:'missed', net:'hit the net', out:'hit it out', 'double fault':'double-faulted'}[reason];
  return error ? call + ' · ' + names[1-winner] + ' ' + error : call;
}

// The first tie-break server receives in the first game of the next set.
export function award(m, winner, reason, faults) {
  if (m.winner !== null) return;
  const serving = server(m);
  m.stats.points[winner]++;
  m.stats.servicePoints[serving]++;
  if (!faults) m.stats.firstServes[serving]++;
  if (reason === 'ace') m.stats.aces[winner]++;
  if (reason === 'double fault') m.stats.doubleFaults[serving]++;
  if (reason === 'winner' || reason === 'missed') m.stats.winners[winner]++;
  m.points[winner]++;
  if (!wonGame(m, winner, 0)) return 'Point';
  if (m.format === 'tie-break') { m.winner = winner; return 'Match'; }
  const set = wonSet(m, winner);
  m.points = [0,0];
  m.games[winner]++;
  m.first = 1 - m.first;
  if (!set) return 'Game';
  const match = wonMatch(m, winner);
  m.sets.push(m.games);
  m.games = [0,0];
  if (!match) return 'Set';
  m.winner = winner;
  return 'Match';
}

export const opponents = {
  social: { speed:4.1, reaction:.19, pace:1.12, error:1.3, reach:.72, net:.12 },
  club:   { speed:5.2, reaction:.13, pace:1, error:.82, reach:.82, net:.38 },
  expert: { speed:6.25, reaction:.08, pace:.86, error:.5, reach:.95, net:.65 },
};

// Flight time sets the arc. Spin also changes the rebound and the amount
// of speed retained after landing. A lob can clear an approaching opponent.
export const shots = {
  drive: { time:.91, bounce:.69, carry:.64 },
  topspin: { time:1.03, bounce:.82, carry:.55 },
  slice: { time:1.08, bounce:.52, carry:.52 },
  lob: { time:1.42, bounce:.61, carry:.38 },
  drop: { time:1.03, bounce:.47, carry:.28 },
  smash: { time:.68, bounce:.78, carry:.69 },
  volley: { time:.79, bounce:.58, carry:.55 },
};

// Keep one destination for the actual ball and the runner. A net ball stays
// on the same side of the tape. Deep balls roll out towards a back stop.
export function collectionPlan(ball) {
  const end = Math.sign(ball.x) || (ball.by ? -1 : 1);
  const net = Math.abs(ball.x) < 5.6;
  const x = end * (net ? Math.max(.94,Math.abs(ball.x)) : Math.min(13.8,Math.abs(ball.x)+Math.abs(ball.vx)*.46));
  const y = Math.max(-7.6,Math.min(7.6,ball.y+ball.vy*.43));
  const side = net ? -end : (Math.sign(y) || -end);
  const distance = Math.hypot(x-(net ? end*.62 : end*14.8),y-side*(net ? 6.84 : 5.2));
  return { x,y,end,side,net, duration:2.45+.18*distance };
}
