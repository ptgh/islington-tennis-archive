// Standard Gamepad layout. Poll independently so Start also resumes a paused match.
export function stick(pad) {
  const down = i => pad.buttons[i]?.pressed;
  const dx = Number(!!down(15))-Number(!!down(14)), dy = Number(!!down(13))-Number(!!down(12));
  if (dx || dy) return [dx*.55,dy*.55];
  const [x=0,y=0] = pad.axes, radius = Math.hypot(x,y);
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

export function connectPad(play, unplug) {
  let index = -1, previous = [], request = 0, last = 0, active = false;
  const pads = () => {
    try { return Array.from(navigator.getGamepads?.() || []).filter(p=>p?.connected && p.mapping==='standard'); }
    catch { return []; }
  };
  function poll(time) {
    request = 0;
    const all = pads(), pad = all.find(p=>p.index===index) || all[0];
    if (index >= 0 && pad?.index !== index && active) { active = false; unplug(); }
    if (!pad) { index = -1; return; }
    const held = pad.buttons.map(b=>b.pressed);
    const pressed = id => held[id] && !previous[id];
    const changed = index !== pad.index;
    index = pad.index;
    request = requestAnimationFrame(poll);
    if (!document.hidden && document.hasFocus() && !changed) {
      const [x,y] = stick(pad);
      const panel = document.querySelector('dialog[open]');
      if (held.some((_,i)=>pressed(i)) || x || y) {
        active = true;
        document.documentElement.dataset.keyboard = '';
        if (panel) menuInput(panel,pressed);
        else play(pressed,x,y,Math.min(.05,(time-last)/1000));
      }
    }
    last = time;
    previous = held;
  }
  function start() { if (!request) request = requestAnimationFrame(poll); }
  window.addEventListener('gamepadconnected',start);
  window.addEventListener('pagehide',()=>cancelAnimationFrame(request));
  if (pads().length) start();
}
