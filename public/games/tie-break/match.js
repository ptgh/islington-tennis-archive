// Singles scoring is independent of animation and of the six practice drills.
import { matchWinner, serverForPoint } from './rules.js';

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

function wonGame(m, i, extra) {
  const n = m.points[i] + extra;
  return n >= (inTieBreak(m) ? 7 : 4) && n - m.points[1-i] >= 2;
}
function wonSet(m, i) {
  return inTieBreak(m) || (m.games[i] >= 5 && m.games[i] > m.games[1-i]);
}
function wonMatch(m, i) {
  return m.format !== 'three' || m.sets.some(pair => pair[i] > pair[1-i]);
}
export function pressure(m) {
  const i = m.points[0] > m.points[1] ? 0 : 1;
  if (wonGame(m, i, 1)) {
    const what = wonSet(m, i) ? wonMatch(m, i) ? 'Match' : 'Set' : server(m) === i ? 'Game' : 'Break';
    return what + ' point · ' + (i ? 'Rival' : 'You');
  }
  if (!inTieBreak(m) && m.points[0] >= 3 && m.points[0] === m.points[1]) return 'Deuce';
  return '';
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
  volley: { time:.79, bounce:.58, carry:.55 },
};
