import { diagonalStep } from './rules.js';

const bound = (n,min,max) => Math.max(min,Math.min(max,n));

// Court x points towards the near baseline. Convert screen directions to court
// coordinates before applying acceleration, so diagonal input never runs faster.
export function movePlayer(p, right, down, baseline, sprint, servingSide, dt, end = 1, camera) {
  const speed = (servingSide ? 4 : sprint ? 9.8 : 7.3) / Math.max(1,Math.hypot(right,down));
  // Follow the same screen axes as the aiming stick. Before the toss the
  // server can only shuffle along the baseline, regardless of camera tilt.
  const [x,y] = baseline ? [down,-right] :
    camera && !servingSide ? diagonalStep(right,down,1,camera) :
    [(down+right)*Math.SQRT1_2,(down-right)*Math.SQRT1_2];
  const dx = (servingSide ? 0 : x*speed)-p.vx, dy = y*speed-p.vy;
  const factor = Math.min(1,(right || down ? 62 : 94)*dt / (Math.hypot(dx,dy) || 1));
  p.vx += dx*factor;
  p.vy += dy*factor;
  const nextX = p.x+p.vx*dt, nextY = p.y+p.vy*dt;
  p.x = end*bound(end*nextX,1.1,12.55);
  p.y = servingSide ? servingSide*bound(servingSide*nextY,.5,4.45) : bound(nextY,-6.1,6.1);
  if (nextX !== p.x) p.vx = 0;
  if (nextY !== p.y) p.vy = 0;
  p.moved = Math.hypot(p.vx,p.vy);
}

// Court y on the racquet side. Turning to face the other end and
// switching hands each reverse this axis independently.
export function forehandSide(player,end) {
  return player.hand === 'right' ? -end : end;
}

// Impact starts at .35 on the half-second match swing. On a high toss
// the front toe lands 190 ms later. Let it take the weight before running.
export function recoveryPace(player) {
  if (player.swing < 0) return 1;
  if (player.serving && player.contact.z > 2.54) return bound((player.swing-.73)/.25,0,1);
  return bound((player.swing-.38)/.27,0,1);
}

export const contactDepth = .72;
export function receivingStance(player, contact, end, volley) {
  const forehand = forehandSide(player,end);
  const wing = (contact.y-player.y)*forehand < 0 ? -1 : 1;
  return {
    tx: contact.x + end*(volley ? .82 : contactDepth),
    ty: contact.y - forehand*wing*(volley ? .56 : wing > 0 ? .94 : .84),
  };
}

// Mirror depth for the far player. A player at net can intercept a drive,
// but must let a serve bounce. A lob above the outstretched arm sails through.
export function inReach(p,b,end = 1) {
  const ahead = (p.x-b.x)*end;
  if (end*b.x <= 0 || b.z < .31 || b.z > 2.38 || ahead < -.32) return false;
  if (!b.landed && (b.kind === 'serve' || p.x*end > 7)) return false;
  return Math.hypot((ahead-.42)/.77,(p.y-b.y)/1.42) <= 1;
}

// Let a manual player set the racquet before the ball arrives. Sample only
// the short preparation window. The live contact test still decides the hit.
export function prepareReturn(p,b,end,gravity,radius) {
  const bounce = b.landed ? Infinity : Math.max(0,b.T-b.t);
  const ball = {kind:b.kind,landed:b.landed,x:0,y:0,z:0};
  const receiver = {x:p.x,y:p.y};
  // Match the 150 Hz game clock so successive previews point to the
  // same contact tick throughout the whole 0.46 s shoulder turn.
  for (let n=0;n<=70;n++) {
    const t = n/150;
    if (t >= bounce) {
      const dt = t-bounce;
      ball.landed = true;
      ball.x = b.land.x + b.v2x*dt;
      ball.y = b.land.y + b.v2y*dt;
      ball.z = radius + ((gravity*bounce-b.vz)*b.rebound-.5*gravity*dt)*dt;
    } else {
      ball.x = b.x + b.vx*t;
      ball.y = b.y + (b.vy + (b.landed ? 0 : .5*b.acceleration*t))*t;
      ball.z = b.z + (b.vz-.5*gravity*t)*t;
    }
    // Anticipate the current stride, including on a diagonal chase.
    // Recheck every tick so braking or reversing releases the stretch.
    if (n && (p.vx || p.vy)) {
      const lead = Math.min(t,.38);
      receiver.x = end*bound(end*(p.x+(p.vx || 0)*lead),1.1,12.55);
      receiver.y = bound(p.y+(p.vy || 0)*lead,-6.1,6.1);
    }
    if (inReach(receiver,ball,end)) return {...ball,at:b.t+t,volley:!ball.landed};
  }
}

// A queued groundstroke can still connect on a final recovery step. A
// volley has one interception instant, but a passing ball still has to land.
export function assistedReturn(p,b,queued) {
  if (!b.volley && !b.landed) return 'wait';
  if (!b.volley && b.t > b.wE) return 'miss';
  if (b.t < (b.meet?.at ?? b.wS+.12)) return 'wait';
  if (queued && Math.hypot(p.tx-p.x,p.ty-p.y) <= (b.volley ? .95 : 1.05) && inReach(p,b)) return 'hit';
  return b.volley ? 'passed' : 'wait';
}
