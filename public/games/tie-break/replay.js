// Just over three seconds at the game's 150 simulation steps per second.
// Keep poses, not video or a second copy of the match and its side effects.
export function pointReplay() {
  const frames = new Array(480);
  let count = 0, next = 0, clip = null;
  const at = i => frames[(next - count + i + frames.length) % frames.length];
  function reset() {
    count = next = 0;
    clip = null;
  }
  function record({time,phase,who,ball,queuedHit,lastBounce}) {
    // A strike replaces contact, land and meet. Keep those immutable
    // references so the rig recognises one continuous follow-through.
    const frame = frames[next] ??= {who:[{},{}],ball:{}};
    frame.time = time;
    frame.phase = phase;
    frame.queuedHit = queuedHit;
    frame.lastBounce = lastBounce;
    for (const [i,p] of who.entries()) {
      const {hand,x,y,vx,vy,swing,serving,moved,stroke,shot,contact} = p;
      Object.assign(frame.who[i],{hand,x,y,vx,vy,swing,serving,moved,stroke,shot,contact});
    }
    const {x,y,z,by,held,t,T,wS,tc,landed,land,volley,meet,preview,strikeAt} = ball;
    Object.assign(frame.ball,{x,y,z,by,held,t,T,wS,tc,landed,land,volley,meet,preview,strikeAt});
    next = (next+1) % frames.length;
    count = Math.min(frames.length,count+1);
  }
  function begin(twoPlayer = false) {
    if (count < 2) return false;
    const last = at(count-1);
    const strike = last.time-last.ball.t;
    const start = Math.max(at(0).time,strike-.52);
    if (!(last.time > start)) return false;
    // In a power serve the second tap can precede the automatic strike.
    // Replay the toss towards that actual instant, even on an early tap.
    for (let i=count-2;i>=0 && at(i).time>=start;i--) {
      const frame=at(i);
      if (frame.phase==='toss') frame.ball.strikeAt=frame.ball.t+strike-frame.time;
      // The computer decides at impact. In the close-up, show the
      // take-back for that stroke while preserving human input as played.
      if (!twoPlayer && last.ball.by===1 && frame.phase==='rally' && frame.ball.by===0) {
        frame.who[1].shot=last.who[1].stroke;
      }
    }
    // Leave a point-ending bounce visible long enough to present it.
    const hold = last.lastBounce?.time===last.time ? .095 : 0;
    clip = {start, end:last.time, hold, time:start, strike, hitter:last.ball.by, index:0};
    return true;
  }
  function advance(dt) {
    clip.time += dt*.5;
    return clip.time < clip.end+clip.hold;
  }
  function sample() {
    while (clip.index+1 < count && at(clip.index+1).time <= clip.time) {
      // Keep the exact strings-on-ball pose for one 30 Hz display frame
      // at half speed, even if the display skipped over that tick.
      const current = at(clip.index);
      if (current.ball.t === 0 && clip.time-current.time < .8*.5/30) break;
      clip.index++;
    }
    const progress = Math.min(1,(clip.time-clip.start)/(clip.end-clip.start));
    // Cut to the baseline in time to see the bounce, even on a net error.
    const close = clip.time < clip.strike+Math.min(.23,(clip.end-clip.strike)*.48);
    return {frame:at(clip.index),progress,focus:close ? clip.hitter : null};
  }
  return {record,begin,advance,sample,reset,get active(){return !!clip;}};
}
