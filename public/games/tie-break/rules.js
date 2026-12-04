// Islington Tennis additions to the MIT-licensed Pixel Plays adaptation.
export const PACES = Object.freeze({
  relaxed: { speed: .8, botSpeed: 2.8 },
  club: { speed: 1, botSpeed: 3.6 },
  quick: { speed: 1.12, botSpeed: 4.5 },
});
export function serverForPoint(first, points) { return (first + Math.floor((points + 1) / 2)) % 2; }
export function matchWinner([you, rival]) {
  return Math.max(you, rival) >= 7 && Math.abs(you - rival) >= 2 ? (you > rival ? 0 : 1) : null;
}
export function targetIsIn(target, side, courtWidth = 4.6) {
  return Math.abs(target.y) <= courtWidth && (!target.serve || Math.sign(target.y) === -side);
}
// The relaxed pace keeps a valid return inside the sidelines, leaving timing as placement.
export function comfortableTarget(y, pace) { return pace === 'relaxed' ? Math.max(-3.95,Math.min(3.95,y)) : y; }
export function canQueueReturn(phase, ball) {
  return phase === 'rally' && !!ball && ball.by === 1 && !ball.hit && ball.t < ball.wS && ball.wS - ball.t <= .2;
}
