let ac, out, roll, rollG, rollF, grindG, windG, muted = false;
const T = () => ac.currentTime;
function noiseBuf() { const b = ac.createBuffer(1, ac.sampleRate * 2, ac.sampleRate), d = b.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; return b; }
let nb;
function loop(type, f, q) { const s = ac.createBufferSource(); s.buffer = nb; s.loop = true; const fl = ac.createBiquadFilter(); fl.type = type; fl.frequency.value = f; fl.Q.value = q; const g = ac.createGain(); g.gain.value = 0; s.connect(fl).connect(g).connect(out); s.start(); return [s, fl, g]; }
export function init() {
  if (ac) { if (ac.state !== 'running') ac.resume(); return; }
  const A = window.AudioContext || window.webkitAudioContext; if (!A) return;
  try {
    ac = new A(); out = ac.createGain(); out.gain.value = muted ? 0 : .8;
    const c = ac.createDynamicsCompressor(); out.connect(c).connect(ac.destination); nb = noiseBuf();
    [roll, rollF, rollG] = loop('bandpass', 260, .7); [, , grindG] = loop('bandpass', 3100, 5); [, , windG] = loop('highpass', 1800, .3);
  } catch (e) { ac = null; }
}
export const setMute = m => { muted = m; if (ac) out.gain.setTargetAtTime(m ? 0 : .8, T(), .02); };
export function ride(speed, ground, grind, on) {
  if (!ac) return; const t = T();
  rollG.gain.setTargetAtTime(on && ground ? .16 + speed * .006 : 0, t, ground ? .03 : .015);
  rollF.frequency.setTargetAtTime(170 + speed * 14, t, .05); roll.playbackRate.setTargetAtTime(.6 + speed * .028, t, .05);
  grindG.gain.setTargetAtTime(on && grind ? .3 : 0, t, .02); windG.gain.setTargetAtTime(on ? Math.max(0, speed - 12) * .0022 : 0, t, .1);
}
function tone(f0, f1, d, v, type = 'sine', at = 0) { if (!ac) return; const t = T() + at, o = ac.createOscillator(), g = ac.createGain(); o.type = type; o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(f1, t + d); g.gain.setValueAtTime(.0001, t); g.gain.linearRampToValueAtTime(v, t + .004); g.gain.exponentialRampToValueAtTime(.0008, t + d); o.connect(g).connect(out); o.start(t); o.stop(t + d + .02); }
function hiss(f, d, v, q = 1, type = 'bandpass') { if (!ac) return; const t = T(), s = ac.createBufferSource(); s.buffer = nb; const fl = ac.createBiquadFilter(), g = ac.createGain(); fl.type = type; fl.frequency.value = f; fl.Q.value = q; g.gain.setValueAtTime(v, t); g.gain.exponentialRampToValueAtTime(.0008, t + d); s.connect(fl).connect(g).connect(out); s.start(t, Math.random()); s.stop(t + d + .02); }
const SC = [0, 2, 4, 7, 9, 12, 14, 16, 19, 21, 24];
export const sfx = {
  jump() { hiss(1500, .07, .7, 1.2); tone(240, 90, .09, .4, 'triangle'); },
  land(p) { hiss(420, .13, .35 + p * .5, .8); tone(130, 48, .16, .35 + p * .4); },
  trick() { hiss(2400, .18, .22, 2); },
  good(c) { [0, 4, 7].forEach((n, i) => tone(523 * 2 ** ((n + c * 2) / 12), 523 * 2 ** ((n + c * 2) / 12), .22, .12, 'triangle', i * .045)); },
  lemon(n) { const f = 660 * 2 ** (SC[Math.min(n, 10)] / 12); tone(f, f, .16, .15, 'triangle'); tone(f * 2, f * 2, .09, .06); },
  near() { hiss(900, .22, .4, 1.5); },
  mount() { tone(1900, 1500, .12, .16, 'square'); hiss(3800, .09, .4, 3); },
  crash() { hiss(700, .3, 1, .5, 'lowpass'); tone(170, 40, .3, .6, 'square'); },
  over() { [392, 330, 262].forEach((f, i) => tone(f, f * .98, .3, .16, 'triangle', .25 + i * .17)); },
  heart() { [523, 659, 784, 1046].forEach((f, i) => tone(f, f, .2, .14, 'triangle', i * .07)); },
};
