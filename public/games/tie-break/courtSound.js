// Original isolated effects. Each strip holds several strikes or bounces,
// with the transient just inside the start of each slot. Decode on opt-in.
export function courtSound(context) {
  const bank = new Map();
  const playing = new Set();
  const last = new Map();
  async function load(name) {
    const response = await fetch(new URL('./audio/'+name+'.mp3', import.meta.url));
    if (!response.ok) return;
    const take = await context.decodeAudioData(await response.arrayBuffer());
    if (context.state !== 'closed') bank.set(name,take);
  }
  for (const name of ['strike','bounce','applause']) load(name).catch(() => {});
  function track(source) {
    playing.add(source);
    source.onended = () => playing.delete(source);
  }
  function clear() {
    for (const source of playing) source.stop();
    playing.clear();
  }
  function play(kind, intensity, game) {
    const stadium = game.venue !== 'local';
    const grass = stadium || game.grass;
    const applause = kind === 'point';
    if (applause && (!stadium || game.faults >= 2)) return;
    const hit = kind === 'serve' || kind === 'hit';
    const name = applause ? 'applause' : hit ? 'strike' : 'bounce';
    const buffer = bank.get(name);
    if (!buffer) return false;
    const b = game.ball, now = context.currentTime;
    const source = context.createBufferSource(), gain = context.createGain();
    const filter = context.createBiquadFilter(), pan = context.createStereoPanner?.();
    source.buffer = buffer;
    const count = hit ? 4 : 3;
    const take = ((last.get(name) ?? 0) + 1 + Math.floor(Math.random()*(count-1))) % count;
    last.set(name,take);
    const slot = hit ? .34 : .32;
    const speed = Math.min(1,Math.hypot(b.vx,b.vy)/26);
    const net = kind === 'net';
    const rate = (applause ? 1 : hit ? .87 + speed*.19 : net ? .51 : grass ? .65 : .8) + (Math.random()-.5)*.07;
    source.playbackRate.value = rate;
    const level = applause ? (game.clap > 1.5 ? .56 : .34)
      : hit ? (.68+.6*speed)*(b.by ? .76 : 1) : net ? .22 : intensity*(grass ? .47 : .7);
    filter.type = 'lowpass';
    filter.frequency.value = applause ? 13000 : hit ? 7600 + speed*6200 : net ? 830 : grass ? 1400 : 2950;
    if (pan) pan.pan.value = applause ? 0 : Math.max(-.55, Math.min(.55, (game.baseline ? 0 : b.x*.029)-b.y*.05));
    const t = now + (applause ? .13 : 0);
    const duration = applause ? Math.min(buffer.duration/rate, game.clap) : (slot-.005)/rate;
    gain.gain.setValueAtTime(level,t);
    gain.gain.setValueAtTime(level,t+duration*(applause ? .46 : .8));
    gain.gain.linearRampToValueAtTime(0,t+duration);
    source.connect(filter);
    if (pan) filter.connect(pan);
    (pan || filter).connect(gain);
    gain.connect(context.destination);
    source.start(t,applause ? 0 : slot*take);
    source.stop(t+duration);
    track(source);
    return true;
  }
  return { play, clear, track };
}
