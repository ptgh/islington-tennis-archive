// Standard Gamepad layout. Poll independently so Start also resumes a paused match.
export function stick(pad, offset=0) {
  const down = i => pad.buttons[i]?.pressed;
  const dx = Number(!!down(15))-Number(!!down(14)), dy = Number(!!down(13))-Number(!!down(12));
  if (dx || dy) return [dx*.55,dy*.55];
  return analog(pad,offset);
}

function analog(pad,offset) {
  const x = pad.axes[offset] || 0, y = pad.axes[offset+1] || 0, radius = Math.hypot(x,y);
  if (radius < .18) return [0,0];
  const gain = Math.min(1,(radius-.18)/.82)**1.4 / radius;
  return [x*gain,y*gain];
}

export function menuInput(panel, pressed) {
  const items = [...panel.querySelectorAll('select:enabled,button:enabled')];
  const step = Number(pressed(13))-Number(pressed(12));
  const item = document.activeElement;
  if (pressed(1) || pressed(8) || pressed(9)) return panel.close();
  if (step && panel.id === 'guide') return panel.scrollBy(0,step*panel.clientHeight*.75);
  if (step) {
    const index = items.indexOf(item);
    return items[(index+step+items.length)%items.length].focus();
  }
  if (item?.tagName === 'SELECT') {
    const direction = Number(pressed(15) || pressed(0))-Number(pressed(14));
    if (direction) {
      const choices = [...item.options].filter(o=>!o.disabled);
      const index = choices.indexOf(item.selectedOptions[0]);
      item.value = choices[(index+direction+choices.length)%choices.length].value;
      item.dispatchEvent(new Event('change'));
    }
  } else if (pressed(0) && items.includes(item)) item.click();
}

// Bind browser indices to ends of the court. A remaining pad must never
// become its opponent when the other player disconnects mid-rally.
export function assignPads(indices, previous, paired) {
  const next = previous.map(index => indices.includes(index) ? index : null);
  if (!paired && next[0] === null) next.reverse();
  for (const index of indices) {
    const free = next.indexOf(null);
    if (free < 0) break;
    if (!next.includes(index)) next[free] = index;
  }
  return next;
}

export function connectPad(play, paired, onChange) {
  let indices = [null,null], request = 0, last = 0;
  const previous = [[],[]], moving = [false,false];
  const pads = () => {
    try { return Array.from(navigator.getGamepads?.() || []).filter(p=>p?.connected && p.mapping==='standard'); }
    catch { return []; }
  };
  function poll(time) {
    request = 0;
    const all = pads(), both = paired();
    const next = assignPads(all.map(p=>p.index),indices,both);
    const changed = next.map((index,i)=>index!==indices[i]);
    if (changed.some(Boolean)) onChange(next,indices);
    indices = next;
    if (!all.length) return;
    request = requestAnimationFrame(poll);
    const panel = document.querySelector('dialog[open]');
    const focused = !document.hidden && document.hasFocus();
    let handled = false;
    for (const [i,index] of indices.entries()) {
      const pad = all.find(p=>p.index===index);
      if (!pad) continue;
      const held = pad.buttons.map(b=>b.pressed);
      const old = previous[i];
      previous[i] = held;
      if (!focused || changed[i] || handled || (i && !both)) continue;
      const pressed = id => held[id] && !old[id];
      const [x,y] = stick(pad), [rx,ry] = stick(pad,2), [mx,my] = analog(pad,0);
      const wasMoving = moving[i];
      moving[i] = !!(mx || my);
      const edge = held.some((_,j)=>pressed(j));
      if (!edge && !(x || y || rx || ry || wasMoving)) continue;
      document.documentElement.dataset.keyboard = '';
      if (panel) {
        if (edge) { menuInput(panel,pressed); handled = true; }
      } else {
        // A menu/pause button changes the whole screen. Consume its frame
        // once, while still sampling both players' button edges.
        handled = !!play(i,pressed,x,y,Math.min(.05,(time-last)/1000),{mx,my,rx,ry,sprint:held[5],hitting:held[0]||held[7]});
      }
    }
    last = time;
  }
  function start() { if (!request) request = requestAnimationFrame(poll); }
  window.addEventListener('gamepadconnected',start);
  window.addEventListener('pagehide',()=>cancelAnimationFrame(request));
  if (pads().length) start();
}
