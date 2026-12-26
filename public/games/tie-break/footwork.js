// Court x points towards the near baseline. Convert screen directions to court
// coordinates before applying acceleration, so diagonal input never runs faster.
export function movePlayer(p, right, down, baseline, sprint, servingSide, dt) {
  const speed = (servingSide ? 4 : sprint ? 9.8 : 7.3) / Math.max(1,Math.hypot(right,down));
  const x = baseline ? down : (down+right)*Math.SQRT1_2;
  const y = baseline ? -right : (down-right)*Math.SQRT1_2;
  const dx = (servingSide ? 0 : x*speed)-p.vx, dy = y*speed-p.vy;
  const factor = Math.min(1,(right || down ? 62 : 94)*dt / (Math.hypot(dx,dy) || 1));
  p.vx += dx*factor;
  p.vy += dy*factor;
  const bound = (n,min,max) => Math.max(min,Math.min(max,n));
  const nextX = p.x+p.vx*dt, nextY = p.y+p.vy*dt;
  p.x = bound(nextX,1.1,12.55);
  p.y = servingSide ? servingSide*bound(servingSide*nextY,.5,4.45) : bound(nextY,-6.1,6.1);
  if (nextX !== p.x) p.vx = 0;
  if (nextY !== p.y) p.vy = 0;
  p.moved = Math.hypot(p.vx,p.vy);
}

// The incoming ball travels in +x. A player at net can intercept a drive,
// but must let a serve bounce. A lob above the outstretched arm sails through.
export function inReach(p,b) {
  if (b.x <= 0 || b.z < .31 || b.z > 2.38 || b.x > p.x+.32) return false;
  if (!b.landed && (b.kind === 'serve' || p.x > 7)) return false;
  return Math.hypot((p.x-b.x-.5)/1.12,(p.y-b.y)/1.57) <= 1;
}
