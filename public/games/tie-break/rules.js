// Islington Tennis additions to the MIT-licensed Pixel Plays adaptation.
// Maximum extent of the grassy fringe relative to the clay in map mode.
export const MAP_EDGE = 1.08;
export function serverForPoint(first, points) { return (first + Math.floor((points + 1) / 2)) % 2; }
export function matchWinner([you, rival]) {
  return Math.max(you, rival) >= 7 && Math.abs(you - rival) >= 2 ? (you > rival ? 0 : 1) : null;
}
export function targetIsIn(target, side, courtWidth = 4.6) {
  return Math.abs(target.y) <= courtWidth && (!target.serve || Math.sign(target.y) === -side);
}
// The on-court highlight uses the same limits as placement.
const dropRange = {deep:-4.6, short:-2.8, width:7.9};
const lobRange = {deep:-9.8, short:-7.5, width:7.9};
const centreLine = .8, wideLine = 3.8;
export const serveRange = {deep:-5.2, short:-3.4, width:wideLine-centreLine, offset:(wideLine+centreLine)/2};
export function shotRange(style) {
  return style === 'drop' ? dropRange : style === 'lob' ? lobRange : undefined;
}
// Describe the spot under the marker, even when a thumb hides it.
// Serve lanes mirror at deuce/ad. Only name a wing from behind the player.
export function placementLabel({x,y,serve}, baseline) {
  if (serve) {
    const lane = Math.abs(y) - serveRange.offset;
    return lane < -serveRange.width/6 ? 'Down the T' : lane > serveRange.width/6 ? 'Wide' : 'Body';
  }
  const depth = x <= lobRange.short ? 'Deep' : x >= dropRange.deep ? 'Short' : 'Mid-court';
  if (!baseline) return depth;
  return depth + (Math.abs(y) <= dropRange.width/6 ? ' centre' : y > 0 ? ' left' : ' right');
}
// A little margin keeps mouse and touch placement forgiving at the lines.
export function pointerTarget(point, serve, side, style) {
  const x = Number.isFinite(point.x) ? point.x : -7.2;
  const y = Number.isFinite(point.y) ? point.y : 0;
  const range = serve ? serveRange : shotRange(style);
  const deep = range?.deep ?? -9.8;
  const short = range?.short ?? -2.8;
  return {
    x: Math.max(deep, Math.min(short, x)),
    y: serve ? -side * Math.max(centreLine, Math.min(wideLine, -side * y)) : Math.max(-3.95, Math.min(3.95, y)),
    serve,
  };
}
// A far-court drag points directly at the ground. Relative drags move
// at half speed with the target clear of the player's thumb.
export function dragTarget(start, point, target, side, fine = false) {
  // The inset maps 29 units onto as little as a thumb's width. On the
  // three short depth ranges, four pixels should move at most one fine
  // arrow step. Keep the full lateral range reachable from the inset.
  const narrow = target.serve || target.style === 'lob' || target.style === 'drop';
  const depth = (narrow || fine) && start.touchHeight ? Math.min(.5, start.touchHeight / 29 * .05) : .5;
  return pointerTarget(start.x < 0 && !start.relative ? point : {
    x: target.x + (point.x - start.x) * depth,
    y: target.y + (point.y - start.y) * (fine ? depth : .5),
  }, target.serve, side, target.style);
}
// Fractional canvas coordinates can turn a 3px gesture into 2.999992px.
// Allow for that rounding without rounding the actual placement.
const DRAG_THRESHOLD = 3 - .0001;

// Discard overtravel on engaged axes so a thumb coming back from
// a corner moves the target on the first inward pixel. Keep the
// original stroke, input surface and drag mode until the finger lifts.
export function moveDrag(drag, point, side, pointer, baseline = false, previewDepth) {
  const previousY = drag.y;
  // Only the baseline and the inset put court depth along the screen's
  // vertical axis. In the diagonal view a straight drag steers both axes.
  const aligned = baseline || drag.start.touchHeight;
  if (pointer) {
    // A tap can report a small diagonal wobble either before or at lift.
    // Use the same threshold for both, keeping every move once engaged.
    let {clientX:x,clientY:y} = pointer;
    const lifting = pointer.pointerType === 'touch' && pointer.type === 'pointerup';
    // A held axis still measures intent from touchdown. On release it
    // must also move far enough from the last actual finger position.
    const held = lifting && drag.heldPointer;
    const across = Math.abs(x-drag.x)>=DRAG_THRESHOLD && (!held || Math.abs(x-held.x)>=DRAG_THRESHOLD);
    const along = Math.abs(y-drag.y)>=DRAG_THRESHOLD && (!held || Math.abs(y-held.y)>=DRAG_THRESHOLD);
    if ((drag.still || lifting) && !across && !along) {
      // A tap can drift just shy of the threshold before lifting.
      // Remember that sample without moving the touchdown anchor.
      if (drag.still) drag.heldPointer = {x,y};
      return;
    }
    if (drag.still) {
      drag.thumb = drag.start.touchHeight ? {
        x:drag.x, y:drag.y, start:{...drag.start,relative:true}, target:{...drag.target},
      } : undefined;
      // Wait for each screen axis separately on a straight court.
      // Relative inset drags already soften small movements via thumb.
      const fineInset = drag.thumb && (drag.start.x >= 0 || drag.start.relative);
      drag.holdWidth = drag.holdDepth = aligned && !fineInset;
    }
    drag.holdWidth &&= !across;
    drag.holdDepth &&= !along;
    drag.heldPointer = drag.holdWidth || drag.holdDepth ? {x,y} : undefined;
    // Relative drags advance their origin on every move. Direct drags
    // keep the original half of the court, so steady the quiet axis
    // against the last point under the thumb instead of touchdown.
    if (lifting || drag.holdWidth || drag.holdDepth) {
      // A quick tap can lift before the first move. Anchor it at the
      // press, or at the new touch position after a phone rotation.
      const last = drag.still ? drag.start : drag.lastPoint ?? drag.start;
      if (drag.holdWidth || (lifting && aligned && !across)) {
        x = drag.x;
        point = {...point,y:last.y};
      } else if (drag.holdDepth || (lifting && aligned && !along)) {
        y = drag.y;
        point = {...point,x:last.x};
      }
    }
    drag.still = false;
    drag.x = x;
    drag.y = y;
  }
  const {start,target} = drag;
  const relative = start.relative || start.x >= 0;
  const thumb = relative && drag.thumb;
  // Restart depth at the new stroke's preview, preserving the width anchor.
  if (thumb && target.style !== thumb.target.style) {
    thumb.y = previousY;
    thumb.start.x = start.x;
    thumb.target = {...target,y:thumb.target.y};
  }
  // Measure fine adjustments from touchdown. Using a clipped position as
  // the origin would pull a straight drag off the line after a wobble.
  const spot = thumb ? dragTarget(thumb.start,point,thumb.target,side,true)
                     : dragTarget(start,point,target,side);
  if (relative) {
    if (thumb) {
      // Once an axis engages, follow each movement for immediate reversals.
      const full = dragTarget(thumb.start,point,thumb.target,side);
      thumb.across ||= Math.abs(drag.x-thumb.x)>=DRAG_THRESHOLD;
      thumb.along ||= Math.abs(drag.y-thumb.y)>=DRAG_THRESHOLD;
      if (thumb.across) {
        spot.y = thumb.target.y = full.y;
        thumb.start.y = point.y;
      }
      if (thumb.along) {
        spot.x = thumb.target.x = full.x;
        thumb.start.x = point.x;
      }
      if (thumb.across && thumb.along) drag.thumb = undefined;
    }
    drag.start = {...point,relative:true};
  }
  if (aligned) drag.lastPoint = point;
  // Compare against the last visible depth even on a direct drag. Moving
  // sideways across a clipped lob or drop mustn't erase the drive behind it.
  // Only relative drags move the pointer origin along with the spot.
  if (relative || Number.isFinite(previewDepth)) drag.target = {...target,...spot};
  return keepPreviewDepth(spot,target,previewDepth,1);
}
function keepPreviewDepth(spot,target,depth,end) {
  // Controller targets are in world coordinates. Saved depth is relative to the hitter.
  return spot.x === target.x*end && Number.isFinite(depth) && shotRange(target.style)
    ? {...spot,x:depth} : spot;
}
// A click anywhere during the incoming flight readies exactly one return.
export function canQueueReturn(phase, ball) {
  return phase === 'rally' && !!ball && ball.by === 1 && !ball.hit && ball.t < ball.wS;
}

// Meet the approaching feed between the service line and net, before its bounce.
export function volleyContact({ x, y, vx, vy }) {
  const at = (2.8 - x) / vx;
  return { x: 2.8, y: y + vy * at, at };
}

// Each placement gets one serve from either side. Score at the bounce,
// using the same radius as the ring painted onto the court.
export const serveTargets = [
  { label: 'Wide', x: -4, y: -3.5 },
  { label: 'Down the T', x: -5, y: 1 },
  { label: 'Body', x: -4.6, y: -2.3 },
  { label: 'Wide', x: -4, y: 3.5 },
  { label: 'Down the T', x: -5, y: -1 },
  { label: 'Body', x: -4.6, y: 2.3 },
];
// Feeds alternate between negative and positive y. Mirror the two wings.
export const returnTargets = [
  { label: 'Crosscourt', x: -8.4, y: 3 },
  { label: 'Crosscourt', x: -8.4, y: -3 },
  { label: 'Down the line', x: -9, y: -3 },
  { label: 'Down the line', x: -9, y: 3 },
  { label: 'Deep middle', x: -9.6, y: 0 },
  { label: 'Deep middle', x: -9.6, y: 0 },
];
// Carry the original feed side with each shot. Two missed targets can be on
// the same wing, even when their landing points coincide in the middle.
export function drillTargets(challenge) {
  if (challenge === 'volley') {
    return [
      { label: 'Deep volley', x: -8.4, width: 2.4 },
      { label: 'Angled volley', x: -5.2, width: 3.4 },
      { label: 'Middle volley', x: -7.2, width: 0 },
    ].flatMap(({label, x, width}) => [1, -1].map(side => ({
      label: 'Wide', x: -4.4, y: -3.5 * side, side,
      follow: { label, x, y: width * side, side },
    })));
  }
  if (challenge === 'change') {
    // Play the same two shots from both wings, first with room to spare,
    // then deeper and finally closer to the sideline.
    return [[-7.6, 2.5], [-9.5, 1.8], [-9.5, 3.65]].flatMap(([x, width]) =>
      [1, -1].map(side => ({
        label: 'Crosscourt', x, y: width * side, side,
        follow: { label: 'Down the line', x, y: -width * side, side },
      })));
  }
  return (challenge === 'return' || challenge === 'receive' ? returnTargets : serveTargets)
    .map((target, i) => {
      const side = i % 2 ? -1 : 1;
      // Return deep, then change direction into the shorter open lane.
      // Split the two middle returns left and right on the next shot.
      if (challenge === 'receive') {
        const lane = target.y ? -Math.sign(target.y) : side;
        return { ...target, side, follow: { label: 'Open lane', x: -6.7, y: 3 * lane, side } };
      }
      if (challenge !== 'plus') return { ...target, side };
      // Open up the opposite lane with a wide serve, change sides after
      // the T, and play deep through the middle after a body serve.
      const lane = target.label === 'Body' ? 0 : target.label === 'Wide' ? 3 * side : -3 * side;
      const follow = { label: lane ? 'Deep corner' : 'Deep middle', x: lane ? -8.8 : -9.4, y: lane, side };
      return { ...target, side, follow };
    });
}
// A round has at most six attempts. When tied, suggest the first miss.
export function practiceFocus(misses) {
  let best = 0, focus;
  for (const label of misses) {
    const count = misses.filter(item => item === label).length;
    if (count > best) { best = count; focus = label; }
  }
  return focus;
}
export const targetRadius = .88;
// The same deep ring can follow several different serves. Replay each missed
// pair from its own side. A little picking tolerance leaves scoring unchanged.
export function retryRing(misses, point) {
  if (!point) return;
  let closest, distance = targetRadius + .45;
  for (const {target} of misses) {
    const d = Math.hypot(point.x - target.x, point.y - target.y);
    if (d < distance) { closest = target; distance = d; }
  }
  if (closest) return misses.filter(({target}) => target.x === closest.x && target.y === closest.y)
    .map(({attempt}) => attempt);
}

// Retry rounds reuse the original attempts. Identical rings can belong to
// different feeds, and a second-shot miss must wait for that shot to come up.
export function retryGuide(misses, attempt, follow) {
  const shot = follow ? attempt.follow : attempt;
  return misses.find(miss => miss.attempt === attempt && miss.target === shot);
}

export function hitsTarget(landing, target) {
  return Math.hypot(landing.x - target.x, landing.y - target.y) <= targetRadius;
}

// Suggest one adjustment along the court's axes, using the actual first bounce.
export function targetCorrection(landing, target) {
  const dx = landing.x - target.x, dy = landing.y - target.y;
  if (Math.abs(dx) >= Math.abs(dy)) return dx > 0 ? 'Aim deeper' : 'Aim shorter';
  return dy > 0 ? 'Aim right' : 'Aim left';
}

export function moveAim(point, key, side, fine = false, diagonal) {
  const step = fine ? .2 : .6;
  const x = key === 'ArrowLeft' ? -1 : key === 'ArrowRight' ? 1 : 0;
  const y = key === 'ArrowUp' ? -1 : key === 'ArrowDown' ? 1 : 0;
  const [dx,dy] = diagonal ? diagonalStep(x,y,step,diagonal) : [y*step,-x*step];
  const spot = pointerTarget({ x: point.x + dx, y: point.y + dy }, point.serve, side, point.style);
  return keepPreviewDepth(spot,point,point.previewDepth,1);
}

// Undo the diagonal camera's elevation and the mapped court's stretch.
// Normalise after unprojection to retain the original stick deflection.
export function diagonalStep(x,y,distance,diagonal) {
  const v = y / Math.sin(diagonal.elevation);
  const along = (v + x) / diagonal.x, across = (v - x) / diagonal.y;
  const scale = distance * Math.hypot(x,y) / (Math.hypot(along,across) || 1);
  return [along * scale, across * scale];
}

export function padAim(point, x, y, dt, side, end, diagonal) {
  let dx = y * (point.serve ? 4 : 9), dy = -x * 10;
  if (diagonal) [dx,dy] = diagonalStep(x,y,point.serve ? 6 : 9.5,diagonal);
  // Aim is stored in the receiver's half-relative coordinates at either end.
  const spot = pointerTarget({x:(point.x + dx*dt)*end, y:point.y + dy*dt}, point.serve, side, point.style);
  return keepPreviewDepth(spot,point,point.previewDepth,end);
}
