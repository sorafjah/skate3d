import * as THREE from 'three';
import * as W from './world.js';
import { makeSkater } from './skater.js';
import * as A from './audio.js';
const { bend, vcMat, CH, RAMP_L, RAMP_H, RAMP_W, rampY, railY } = W, sfx = A.sfx;
const $ = i => document.getElementById(i), clamp = (v, a, b) => Math.min(b, Math.max(a, v)), lerp = (a, b, t) => a + (b - a) * t, ease = (r, dt) => 1 - Math.exp(-r * dt);
const TOUCH = matchMedia('(pointer:coarse)').matches; if (TOUCH) document.body.classList.add('touch');
const CALM = matchMedia('(prefers-reduced-motion:reduce)').matches;

// ===== 手ざわりの調整値 =====
const K = {
  v0: 13, v1: 25, vLen: 1500,           // 速さ：はじめ→最高、上がりきるまでの距離のめやす
  gUp: 26, gDown: 37, gCut: 62,         // 上昇は軽く、落下は速く、早く離すと低いジャンプ
  jump: 8.9, buffer: .14, coyote: .1,   // 先行入力と、ふちから落ちた直後のゆうよ
  steer: 14, stop: 11, air: 7, half: 4.25,
};

// ===== 描画 =====
const canvas = $('c'), renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFShadowMap;
const scene = new THREE.Scene(), cam = new THREE.PerspectiveCamera(60, 1, .1, 900); scene.fog = new THREE.Fog('#bfe3ea', 70, 215);
const hemi = new THREE.HemisphereLight('#dff3ff', '#d8b98a', 1.7), sun = new THREE.DirectionalLight('#fff0d0', 2.7);
sun.position.set(16, 27, 9); sun.target.position.set(0, 0, -16); sun.castShadow = true; sun.shadow.mapSize.set(TOUCH ? 1024 : 2048, TOUCH ? 1024 : 2048);
Object.assign(sun.shadow.camera, { left: -20, right: 20, top: 34, bottom: -26, near: 1, far: 75 }); sun.shadow.bias = -.0008; sun.shadow.normalBias = .04;
scene.add(hemi, sun, sun.target);
let pr = Math.min(devicePixelRatio || 1, 2), portrait = false;
function resize() { renderer.setPixelRatio(pr); renderer.setSize(innerWidth, innerHeight, false); cam.aspect = innerWidth / innerHeight; portrait = cam.aspect < .9; }
addEventListener('resize', resize); resize();

// 空：昼→夕方→あさやけ と進むにつれて変わる
const SKY = [
  { top: '#2f9fd0', mid: '#8fd3e8', low: '#dff3ee', sun: '#fff0d0', hs: '#dff3ff', hg: '#d8b98a', sea: '#1c9aa6', deep: '#0f6f8f', s: 2.7, h: 1.7 },
  { top: '#4d7fb5', mid: '#f3b489', low: '#ffdca3', sun: '#ffc68a', hs: '#ffe3cc', hg: '#d09a78', sea: '#3f97a0', deep: '#2f6b8c', s: 2.7, h: 1.5 },
  { top: '#5a5fa8', mid: '#e59aa8', low: '#ffd0b0', sun: '#ffb9a0', hs: '#e6d6ff', hg: '#b98a94', sea: '#5a86ad', deep: '#46558f', s: 2.2, h: 1.6 },
].map(o => Object.fromEntries(Object.entries(o).map(([k, v]) => [k, typeof v === 'string' ? new THREE.Color(v) : v])));
const su = { top: { value: new THREE.Color() }, mid: { value: new THREE.Color() }, low: { value: new THREE.Color() } };
const sky = new THREE.Mesh(new THREE.SphereGeometry(700, 32, 20), new THREE.ShaderMaterial({ side: THREE.BackSide, depthWrite: false, fog: false, uniforms: su,
  vertexShader: 'varying vec3 p;void main(){p=normalize(position);gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
  fragmentShader: `varying vec3 p;uniform vec3 top,mid,low;void main(){vec3 n=normalize(p);float h=n.y;vec3 c=mix(low,mid,smoothstep(-.06,.16,h));c=mix(c,top,smoothstep(.1,.62,h));
  float s=dot(n,normalize(vec3(.42,.2,-1.)));c=mix(c,vec3(1.,.96,.82),smoothstep(.9955,.9968,s));c+=vec3(.35,.25,.12)*pow(max(s,0.),28.)*.6;gl_FragColor=vec4(c,1.);
  #include <colorspace_fragment>
  }` })); sky.renderOrder = -2; scene.add(sky);
const cloudMat = new THREE.MeshLambertMaterial({ color: '#fff', emissive: '#fff', emissiveIntensity: .35, fog: false }), clouds = new THREE.Group();
{ const r = W.rng(8); for (let i = 0; i < 11; i++) { const o = [], n = 4 + (r() * 3 | 0); for (let k = 0; k < n; k++) o.push(W.part(W.ball(1, 14), '#fff', (k - n / 2) * 11, r() * 3, r() * 5, 0, 0, 0, 10 + r() * 6, 6 + (1 - Math.abs(k - n / 2) / n * 2) * 8, 8)); const m = new THREE.Mesh(W.merge(o), cloudMat); m.position.set(-420 + i * 84 + r() * 30, 78 + r() * 95, -430 - r() * 80); clouds.add(m); } scene.add(clouds); }
const isl = new THREE.Group(), islMat = new THREE.MeshBasicMaterial({ color: '#7fb9c4', fog: false });
for (const [x, w, h] of [[150, 60, 26], [225, 42, 17], [330, 90, 34], [95, 24, 9]]) { const m = new THREE.Mesh(W.ball(1, 24), islMat); m.scale.set(w, h, 12); m.position.set(x, 0, -420); isl.add(m); } scene.add(isl);

const seaU = { uBend: bend, uT: { value: 0 }, uD: { value: 0 }, a: { value: new THREE.Color() }, b: { value: new THREE.Color() }, f: { value: scene.fog.color } };
const seaG = new THREE.PlaneGeometry(420, 270, 30, 60); seaG.rotateX(-Math.PI / 2); seaG.translate(224, -3.35, -115);
const sea = new THREE.Mesh(seaG, new THREE.ShaderMaterial({ uniforms: seaU,
  vertexShader: 'uniform vec2 uBend;varying vec3 w;varying float d;void main(){vec4 p=modelMatrix*vec4(position,1.);w=p.xyz;float b=max(0.,-p.z);p.xy+=uBend*b*b;p=viewMatrix*p;d=-p.z;gl_Position=projectionMatrix*p;}',
  fragmentShader: `uniform float uT,uD;uniform vec3 a,b,f;varying vec3 w;varying float d;void main(){vec2 q=vec2(w.x,w.z-uD);
  float shore=w.x-20.5-sin(q.y*.13)*1.3-sin(q.y*.31+1.)*.6-sin(uT*.8)*.9;vec3 c=mix(a*1.25,a,smoothstep(0.,14.,shore));c=mix(c,b,smoothstep(14.,120.,shore));
  float k=sin(q.x*.55+sin(q.y*.23+uT*.7)*2.2+uT*.9)*sin(q.y*.62+sin(q.x*.31-uT*.5)*2.);c+=vec3(.6)*smoothstep(.86,.95,k)*(1.-smoothstep(60.,150.,d));
  c=mix(c,vec3(1.),(1.-smoothstep(.3,.75,abs(shore)))*.9+(1.-smoothstep(.1,.3,abs(shore-3.-sin(q.y*.4)*.6)))*.5);c=mix(c,f,smoothstep(70.,225.,d));gl_FragColor=vec4(c,1.);
  #include <colorspace_fragment>
  }` })); sea.frustumCulled = false; scene.add(sea);
function setSky(d) {
  const t = d / 700, i = Math.floor(t) % 3, a = SKY[i], b = SKY[(i + 1) % 3], k = THREE.MathUtils.smoothstep(t % 1, .55, 1), c = (o, n) => o.copy(a[n]).lerp(b[n], k);
  c(su.top.value, 'top'); c(su.mid.value, 'mid'); c(su.low.value, 'low'); c(sun.color, 'sun'); c(hemi.color, 'hs'); c(hemi.groundColor, 'hg'); c(seaU.a.value, 'sea'); c(seaU.b.value, 'deep');
  scene.fog.color.copy(su.low.value).lerp(su.mid.value, .4); sun.intensity = lerp(a.s, b.s, k); hemi.intensity = lerp(a.h, b.h, k); islMat.color.copy(su.mid.value).lerp(seaU.b.value, .35); cloudMat.color.copy(sun.color);
}

// 道と町なみ（40mずつ使い回す）
const roadTex = W.roadTexture(), roadG = new THREE.PlaneGeometry(9.7, 260, 6, 104); roadG.rotateX(-Math.PI / 2); roadG.translate(0, 0, -110);
const road = new THREE.Mesh(roadG, W.bendy(new THREE.MeshLambertMaterial({ map: roadTex }))); road.receiveShadow = true; road.frustumCulled = false; scene.add(road);
const world = new THREE.Group(); scene.add(world);
const NCH = 7, chunkM = []; for (let i = 0; i < NCH; i++) { const m = new THREE.Mesh(W.buildChunk(i), vcMat); m.castShadow = m.receiveShadow = true; m.frustumCulled = false; world.add(m); chunkM.push(m); }
function placeChunks(d) { const a = Math.floor((d - 24) / CH); for (let i = 0; i < NCH; i++) { const n = a + i; chunkM[((n % NCH) + NCH) % NCH].position.z = -n * CH; } }

// 粒
const NP = 140, pMesh = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(1, 0), W.bendy(new THREE.MeshBasicMaterial()), NP), parts = []; pMesh.frustumCulled = false; scene.add(pMesh);
const m4 = new THREE.Matrix4(), v3 = new THREE.Vector3(), qt = new THREE.Quaternion(), s3 = new THREE.Vector3(), col = new THREE.Color(); let pi = 0;
for (let i = 0; i < NP; i++) { parts.push({ l: 0 }); pMesh.setColorAt(i, col.set('#fff')); }
function puff(n, x, y, z, o) { for (let i = 0; i < n; i++) { const p = parts[pi], R = () => Math.random() - .5; Object.assign(p, { x: x + R() * (o.sx || .3), y, z: z + R() * .4, vx: R() * o.v, vy: Math.random() * o.up, vz: R() * o.v + (o.vz || 0), g: o.g, l: o.l * (.6 + Math.random() * .6), m: o.l, s: o.s * (.6 + Math.random() * .8), drag: o.drag || 0 }); pMesh.setColorAt(pi, col.set(o.c[i % o.c.length])); pi = (pi + 1) % NP; } pMesh.instanceColor.needsUpdate = true; }
const NS = 26, streak = new THREE.InstancedMesh(new THREE.BoxGeometry(.018, .018, 1), new THREE.MeshBasicMaterial({ color: '#fff', transparent: true, opacity: 0, depthWrite: false }), NS), sd = []; streak.frustumCulled = false; scene.add(streak);
for (let i = 0; i < NS; i++) { const a = i / NS * Math.PI * 2; sd.push({ x: Math.cos(a) * (3.4 + i % 4), y: 1.6 + Math.sin(a) * 2.6, z: -Math.random() * 45 }); if (sd[i].y < .3) sd[i].y = .3 + Math.random(); }

// レモン
const lemons = [], NL = 110, lMesh = new THREE.InstancedMesh(W.lemonGeo(), W.bendy(new THREE.MeshLambertMaterial({ vertexColors: true, emissive: '#7a5a00', emissiveIntensity: .55 })), NL); lMesh.frustumCulled = false; lMesh.castShadow = true; world.add(lMesh);

// ===== 自分 =====
const sk = makeSkater(); scene.add(sk.root);
const blob = new THREE.Mesh(new THREE.CircleGeometry(.5, 24), new THREE.MeshBasicMaterial({ color: '#1d2c3a', transparent: true, opacity: .35, depthWrite: false })); blob.rotation.x = -Math.PI / 2; blob.scale.set(.7, 1.25, 1); scene.add(blob);
const KIND = W.obstacleKinds(), rampG = W.rampGeo();

// ===== ゲームの状態 =====
let mode = 'title', best = 0; try { best = +localStorage.getItem('shiokaze-best') || 0; } catch (e) { }
let G, obs = [], rnd = Math.random;
const P = {};
function reset() {
  obs.forEach(o => world.remove(o.m)); obs = []; lemons.length = 0;
  G = { d: 0, v: 9, t: 0, bonus: 0, lemonPts: 0, lem: 0, lemChain: 0, lemT: 0, hearts: 3, combo: 1, comboT: 0, inv: 0, stop: 0, shake: 0, next: 46, last: '', overT: 0, dead: false, endD: 0, grp: 0, done: new Set(), log: [] };
  Object.assign(P, { x: 0, y: 0, vx: 0, vy: 0, ground: true, rail: null, onRamp: null, launched: false, coyote: 0, buf: 0, trick: null, crouch: .25, cv: 0, pitch: 0, lift: 0, arms: .2, spin: 0, air: 0, peak: 0, fall: 0, grindAcc: 0 });
  camS.x = 0; camS.y = 0; camS.dip = 0; camS.dv = 0; hud(true);
}
const score = () => Math.floor(G.d) + G.lemonPts + G.bonus;
const vAt = d => K.v0 + (K.v1 - K.v0) * (1 - Math.exp(-d / K.vLen));

// ===== 入力 =====
const keys = { l: false, r: false }; let lastDir = 0, held = false, axT = 0;
const axis = () => axT || (keys.l && keys.r ? lastDir : keys.l ? -1 : keys.r ? 1 : 0);
const press = () => { held = true; P.buf = K.buffer; };
const MAP = { ArrowLeft: 'l', KeyA: 'l', ArrowRight: 'r', KeyD: 'r' }, JUMP = ['Space', 'ArrowUp', 'KeyW'];
addEventListener('keydown', e => {
  if (e.ctrlKey || e.metaKey || e.altKey) return;
  const k = MAP[e.code], go = e.code === 'Space' || e.code === 'Enter';
  if (k || JUMP.includes(e.code) || e.code === 'ArrowDown') e.preventDefault();
  if (k) { if (!keys[k]) lastDir = k === 'l' ? -1 : 1; keys[k] = true; }
  if (e.repeat) return;
  if (mode === 'title' && go) { e.preventDefault(); start(); } else if (mode === 'over' && go) { e.preventDefault(); if (overAt > .35) start(); }
  else if (mode === 'pause' && (go || e.code === 'KeyP' || e.code === 'Escape')) { e.preventDefault(); resume(); }
  else if (mode === 'play') { if (JUMP.includes(e.code)) press(); else if (e.code === 'KeyP' || e.code === 'Escape') pause(); }
  if (e.code === 'KeyM') mute();
});
addEventListener('keyup', e => { const k = MAP[e.code]; if (k) keys[k] = false; if (JUMP.includes(e.code)) held = false; });
let sid = null, sx0 = 0, jid = null; const stick = $('stick'), knob = stick.firstElementChild;
canvas.addEventListener('pointerdown', e => {
  if (mode !== 'play') return; e.preventDefault(); A.init();
  if (e.pointerType === 'mouse') { jid = e.pointerId; press(); return; }
  if (e.clientX < innerWidth / 2 && sid === null) { sid = e.pointerId; sx0 = e.clientX; stick.style.cssText = `display:block;left:${e.clientX}px;top:${e.clientY}px`; knob.style.transform = ''; $('padL').classList.add('gone'); }
  else { jid = e.pointerId; press(); $('padR').classList.add('gone'); }
});
addEventListener('pointermove', e => { if (e.pointerId !== sid) return; let dx = e.clientX - sx0; if (Math.abs(dx) > 42) { sx0 = e.clientX - Math.sign(dx) * 42; dx = Math.sign(dx) * 42; stick.style.left = sx0 + 'px'; } axT = Math.abs(dx) < 5 ? 0 : clamp(dx / 30, -1, 1); knob.style.transform = `translateX(${dx * .7}px)`; });
const up = e => { if (e.pointerId === sid) { sid = null; axT = 0; stick.style.display = 'none'; } if (e.pointerId === jid) { jid = null; held = false; } };
addEventListener('pointerup', up); addEventListener('pointercancel', up);
const clearIn = () => { keys.l = keys.r = held = false; axT = 0; sid = jid = null; stick.style.display = 'none'; };
addEventListener('blur', () => { clearIn(); if (mode === 'play') pause(); }); document.addEventListener('visibilitychange', () => { if (document.hidden && mode === 'play') pause(); });
addEventListener('contextmenu', e => e.preventDefault());

// ===== 画面 =====
const show = id => ['title', 'pause', 'over'].forEach(i => $(i).classList.toggle('on', i === id));
function start() { A.init(); clearIn(); reset(); mode = 'play'; document.body.classList.add('play'); show(''); document.activeElement?.blur?.(); }
function pause() { if (G.dead) return; mode = 'pause'; show('pause'); A.ride(0, 0, 0, false); }
function resume() { A.init(); clearIn(); mode = 'play'; show(''); document.activeElement?.blur?.(); }
let overAt = 0;
function gameOver() {
  mode = 'over'; overAt = 0; const s = score(), nb = s > best && s > 0; if (nb) { best = s; try { localStorage.setItem('shiokaze-best', s); } catch (e) { } }
  $('fin').textContent = s.toLocaleString(); $('nb').textContent = nb ? '最高記録です！' : ''; $('r1').textContent = Math.floor(G.d).toLocaleString() + ' m'; $('r2').textContent = `${G.lem}こ　${G.lemonPts.toLocaleString()}`; $('r3').textContent = G.bonus.toLocaleString(); $('r4').textContent = best.toLocaleString();
  document.body.classList.remove('play'); show('over');
}
$('start').onclick = $('again').onclick = start; $('resume').onclick = resume; $('pz').onclick = pause;
let muted = false; const SPK = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.200" stroke-linecap="round" stroke-linejoin="round"><path d="M4 9.500h3.500L12 5.500v13l-4.500-4H4z" fill="currentColor"/>';
function mute(v) { muted = v ?? !muted; A.setMute(muted); $('mute').innerHTML = SPK + (muted ? '<path d="M16 9.500l5 5M21 9.500l-5 5"/></svg>' : '<path d="M15.500 9c1.500 1.800 1.500 4.200 0 6M18.500 6.500c3 3.200 3 7.800 0 11"/></svg>'); }
$('mute').onclick = e => { mute(); e.currentTarget.blur(); }; mute(false);
$('hearts').innerHTML = '<svg viewBox="0 0 24 24"><path d="M12 21C5 15.500 2.500 12 2.500 8.300 2.500 5.400 4.700 3.500 7.200 3.500c2 0 3.800 1.100 4.800 3 1-1.900 2.800-3 4.800-3 2.500 0 4.700 1.900 4.700 4.800C21.500 12 19 15.500 12 21z" fill="#e5484d" stroke="#fff9ea" stroke-width="1.600"/></svg>'.repeat(3);
let hs = 0, hBump = 0, cache = {};
const put = (id, v) => { if (cache[id] !== v) { cache[id] = v; $(id).textContent = v; } };
function hud(force, dt = 0) {
  const s = score(); hs = force || s < hs ? s : Math.min(s, hs + Math.max(1, (s - hs) * ease(16, dt))); if (mode !== 'play') hs = s;
  put('score', Math.floor(hs).toLocaleString()); put('dist', Math.floor(G.d) + ' m'); put('lemN', String(G.lem));
  hBump *= Math.exp(-9 * dt); $('score').style.transform = `scale(${1 + hBump * .22})`;
  if (cache.h !== G.hearts) { cache.h = G.hearts;[...$('hearts').children].forEach((e, i) => e.classList.toggle('off', i >= G.hearts)); }
  $('combo').classList.toggle('on', G.combo > 1); if (G.combo > 1) { put('cx', 'コンボ ×' + G.combo); $('cb').style.transform = `scaleX(${clamp(G.comboT / 4.5, 0, 1)})`; }
}
function pop(t, n, bad) { const e = document.createElement('div'); e.className = 'pop ink' + (bad ? ' bad' : ''); e.textContent = t; if (n) { const m = document.createElement('em'); m.textContent = '+' + n; e.append(m); } const p = $('pops'); while (p.children.length > 1) p.firstChild.remove(); if (p.firstChild) p.firstChild.style.top = '1.35em'; p.append(e); e.onanimationend = () => e.remove(); }
// わざの得点。今の倍率をかけてから、倍率を1つ上げる（最大5）
function award(name, base) { const n = base * G.combo; G.bonus += n; G.log.push([name, base, G.combo]); pop(name, n); G.combo = Math.min(5, G.combo + 1); G.comboT = 4.5; hBump = 1; sfx.good(G.combo - 1); }

// ===== コースづくり =====
function add(kind, x, s, grp, ry = 0) { const k = KIND[kind], m = new THREE.Mesh(k.g[rnd() * k.g.length | 0], vcMat); m.castShadow = m.receiveShadow = true; m.frustumCulled = false; m.position.set(x, 0, -s); m.rotation.y = ry; world.add(m); obs.push({ kind, k, x, s, m, hx: k.hx, hz: k.hz, h: k.h, grp, len: k.hz }); }
function addRail(x, s, len) { const m = new THREE.Mesh(W.railGeo(len), vcMat); m.castShadow = true; m.frustumCulled = false; m.position.set(x, 0, -s); world.add(m); obs.push({ kind: 'rail', x, s, len, m }); }
function addRamp(x, s) { const m = new THREE.Mesh(rampG, vcMat); m.castShadow = m.receiveShadow = true; m.frustumCulled = false; m.position.set(x, 0, -s); world.add(m); obs.push({ kind: 'ramp', x, s, len: RAMP_L, m }); }
const lem = (x, y, s) => lemons.push({ x, y, s, got: 0 });
const arc = (x, s, v, n = 5) => { for (let i = 0; i < n; i++) { const t = (i / (n - 1) - .5) * .56; lem(x, .75 + 1.25 * (1 - (t / .33) ** 2), s + t * v); } };
const pick = a => a[rnd() * a.length | 0], LANE = [-2.9, 0, 2.9];
const PAT = {
  low(s, v, g) { const x = pick(LANE); add(pick(['cone', 'barrier', 'planter']), x, s, g); arc(x, s, v); if (s > 250) { const o = pick(LANE.filter(l => l !== x)); add('boxes', o, s, g); } return 0; },
  gate(s, v, g) { const free = pick(LANE); for (const x of LANE) if (x !== free) add(pick(['boxes', 'car']), x + (rnd() - .5) * .3, s, g); for (let i = 0; i < 5; i++) lem(free, .75, s - 4 + i * 2); return 2; },
  hurdle(s, v, g) { for (const x of [-3.5, -1.17, 1.17, 3.5]) add('barrier', x, s, g); arc(pick([-2.3, 0, 2.3]), s, v); return 0; },
  rail(s, v, g) { const x = pick([-2.4, 0, 2.4]), len = pick([13, 17]); addRail(x, s, len); for (let i = 0; i < 6; i++) lem(x, 1.45, s + 3 + i * (len - 4) / 5); for (const l of [-3.3, 0, 3.3]) if (Math.abs(l - x) > 1.6 && rnd() < .8) add(pick(['cone', 'planter', 'boxes']), l, s + len * .55, g); return len; },
  ramp(s, v, g) { const x = pick([-2.6, 0, 2.6]); addRamp(x, s); const vy = launch(v), T = vy / K.gUp; for (let i = 0; i < 6; i++) { const t = T * 1.75 * (i + .6) / 6; lem(x, RAMP_H + .7 + vy * t - (t < T ? K.gUp : K.gUp * 1.12) * t * t / 2, s + RAMP_L + t * v); }
    const c = s + RAMP_L + v * T * .95; add('car', x, c, g); const o = pick(LANE.filter(l => Math.abs(l - x) > 2)); if (s > 350) add('boxes', o, c, g); return RAMP_L + v * T * 1.4; },
  slalom(s, v, g) { const f = pick([-1, 1]), st = v * .62; for (let i = 0; i < 4; i++) { const x = f * (i % 2 ? -1 : 1); add('cone', x * 1.7, s + i * st, g + i * .1); add('cone', x * 3.1, s + i * st, g + i * .1); add('cone', x * .5, s + i * st, g + i * .1); lem(-x * 1.9, .75, s + i * st); lem(-x * 1.9, .75, s + i * st + 1.6); } return st * 3; },
  wave(s) { const f = pick([-1, 1]); for (let i = 0; i < 10; i++) lem(Math.sin(i * .62) * 2.9 * f, .75, s + i * 2.2); return 22; },
  zig(s, v, g) { const f = pick([-1, 1]), st = v * 1.0; add('car', f * 2.4, s, g); add('boxes', f * .4, s, g); add('car', -f * 2.4, s + st, g + .1); add('boxes', -f * .4, s + st, g + .1); lem(-f * 2.6, .75, s); lem(f * 2.6, .75, s + st); lem(0, .75, s + st / 2); return st; },
};
const launch = v => Math.min(12.4, 6.4 + v * .3);
function spawn() {
  while (G.next < G.d + 200) {
    const s = G.next, v = vAt(s), n = ++G.grp;
    let list = s < 60 ? ['wave'] : s < 95 ? ['low'] : s < 130 ? ['ramp'] : s < 175 ? ['rail'] : ['low', 'low', 'gate', 'gate', 'hurdle', 'rail', 'rail', 'ramp', 'ramp', 'wave', 'slalom']; if (s > 450) list = list.concat('zig', 'zig', 'hurdle', 'slalom');
    let p; do p = pick(list); while (list.length > 1 && p === G.last); G.last = p;
    G.next = s + PAT[p](s, v, n) + v * lerp(1.75, 1.2, clamp(s / 2200, 0, 1));
  }
}

// ===== 1コマぶんの動き =====
function step(dt) {
  G.t += dt;
  if (G.dead) { G.overT += dt; G.v = Math.max(0, G.v - 13 * dt); world_d(G.v * dt, true); P.vy -= 24 * dt; P.y += P.vy * dt; if (P.y < 0) { P.y = 0; if (P.vy < -3) puff(6, P.x, .1, 0, DUST); P.vy *= -.42; } P.x = clamp(P.x + P.vx * dt, -K.half, K.half); P.vx *= Math.exp(-2 * dt); P.spin += G.v * .55 * dt; if (G.overT > 1.35) gameOver(); return; }
  const vt = vAt(G.d); G.v += clamp(vt - G.v, -6 * dt, (G.v < vt - 2 ? 7 : 2) * dt);
  const ds = G.v * dt; world_d(ds);
  G.inv = Math.max(0, G.inv - dt); P.buf = Math.max(0, P.buf - dt);
  if (G.comboT > 0 && !P.rail && (G.comboT -= dt) <= 0) G.combo = 1; if (G.lemT > 0 && (G.lemT -= dt) <= 0) G.lemChain = 0;
  // 左右
  const ax = axis(), tgt = ax * (7.2 + G.v * .1), turn = ax * P.vx < 0 ? 1.45 : 1;
  if (!P.rail) { P.vx += (tgt - P.vx) * ease((P.ground ? (ax ? K.steer : K.stop) : (ax ? K.air : 2.5)) * turn, dt); P.x += P.vx * dt; if (Math.abs(P.x) > K.half) { P.x = Math.sign(P.x) * K.half; P.vx = 0; } }
  // 足もとの高さ
  let floor = 0, onRamp = null;
  for (const o of obs) {
    const u = G.d - o.s;
    if (o.kind === 'ramp') { if (u >= 0 && u <= RAMP_L && Math.abs(P.x - o.x) < RAMP_W / 2 + .12) { const h = rampY(u); if (P.y > h - .4) { if (h > floor) { floor = h; onRamp = o; } } else { const sg = Math.sign(P.x - o.x) || 1; P.x = o.x + sg * (RAMP_W / 2 + .13); } } }
    else if (o.k?.car && !o.fly && Math.abs(P.x - o.x) < o.hx + .12 && Math.abs(u) < o.hz && P.y > o.h - .32 && P.vy <= 0) floor = Math.max(floor, o.h);
    else if (o.kind === 'rail' && P.rail !== o && u >= 0 && u < o.len - .3) { const h = railY(u, o.len), dx = P.x - o.x; if (Math.abs(dx) < .62 && P.vy <= 0 && P.y < h + .16 && P.y > h - .36) mount(o); else if (Math.abs(dx) < .28 && P.y < h - .36) P.x = o.x + (Math.sign(dx) || 1) * .29; }
  }
  if (P.rail) {
    const o = P.rail, u = G.d - o.s; P.x += (o.x - P.x) * ease(22, dt); P.vx = 0; P.y = railY(u, o.len); P.grindAcc += ds; G.comboT = Math.max(G.comboT, 1.5);
    if (Math.random() < dt * 70) puff(1, P.x, P.y + .03, .3, SPARK);
    if (P.buf > 0) { endGrind(); jump(1); P.vx = ax * 6; } else if (u >= o.len) { endGrind(); P.ground = false; P.vy = 1.6; P.launched = true; P.peak = P.y; }
  } else if (P.ground) {
    if (P.onRamp && !onRamp && P.y > .5) { P.ground = false; P.vy = launch(G.v); P.launched = true; P.y += P.vy * dt; P.peak = P.y; P.cv -= 7; sfx.jump(); if (!G.done.has(P.onRamp)) { G.done.add(P.onRamp); award('ビッグジャンプ', 20); } if (P.buf > 0) { P.vy += 1.2; P.buf = 0; } }
    else if (floor < P.y - .06 && !onRamp) { P.ground = false; P.coyote = K.coyote; P.vy = 0; P.peak = P.y; }
    else { P.y = floor; if (P.buf > 0) jump(); }
  } else {
    P.air += dt; P.coyote -= dt;
    if (P.buf > 0) {
      if (P.coyote > 0) jump(); else {
        const tl = (P.vy + Math.sqrt(Math.max(0, P.vy * P.vy + 2 * K.gDown * P.y))) / K.gDown; // 着地までの時間。まにあう時だけトリックを出す
        if (!P.trick && tl > .27) { P.trick = { t: 0, T: Math.min(.4, tl - .05), k: G.log.filter(l => TR.includes(l[0])).length % 3 }; P.buf = 0; sfx.trick(); }
      }
    }
    P.vy -= (P.vy > 0 ? (!held && !P.launched ? K.gCut : K.gUp) : K.gDown) * dt; P.y += P.vy * dt; P.peak = Math.max(P.peak, P.y);
    if (P.y <= floor && P.vy <= 0) land(floor);
  }
  P.onRamp = P.ground ? onRamp : null;
  if (P.trick && (P.trick.t += dt) >= P.trick.T) { const k = P.trick.k; P.trick = null; award(TR[k], 50); }
  // ぶつかる・よける・とびこえる
  for (const o of obs) {
    if (!o.k || o.hit) continue; const u = G.d - o.s, dx = Math.abs(P.x - o.x) - o.hx;
    if (Math.abs(u) < o.hz + .28) {
      if (dx < .2 && P.y < o.h - (o.k.car ? .32 : .16) && G.inv <= 0) { crash(o); break; }
      if (dx < .2) o.over = true; o.min = Math.min(o.min ?? 9, dx);
    } else if (u > 0 && !o.past) {
      o.past = true; if (G.inv > 0) continue;
      if (o.over && !G.done.has(o.grp)) { G.done.add(o.grp); award('とびこえ', 20); } else if (!o.over && o.k.tall && o.min < .5 && !G.done.has(o.grp)) { G.done.add(o.grp); award('ギリギリ', 30); sfx.near(); }
    }
  }
  for (const l of lemons) if (!l.got && Math.abs(l.s - G.d) < .95 && Math.abs(l.x - P.x) < .85 && Math.abs(l.y - P.y - .85) < 1.15) {
    l.got = 1; G.lem++; G.lemonPts += 10; hBump = Math.max(hBump, .35); sfx.lemon(G.lemChain++); G.lemT = 1; puff(5, l.x, l.y, 0, { v: 3, up: 3, g: 6, l: .35, s: .07, c: ['#ffd63a', '#fff6c2'], vz: -G.v * .6 });
    if (G.lem % 30 === 0 && G.hearts < 3) { G.hearts++; pop('ハート回復'); sfx.heart(); }
  }
}
const TR = ['キックフリップ', 'ショービット', '360スピン'], DUST = { v: 3, up: 1.8, g: 3, l: .4, s: .11, c: ['#efe6d2', '#d9cfba'], vz: 3, sx: .5, drag: 3 }, SPARK = { v: 2.4, up: 3, g: 12, l: .3, s: .035, c: ['#ffd63a', '#ffffff', '#ff9d2e'], vz: 7 };
function world_d(ds) { G.d += ds; }
function jump(rail) { P.vy = K.jump; P.ground = false; P.buf = 0; P.coyote = 0; P.air = 0; P.launched = false; P.peak = P.y; P.cv = -9; sfx.jump(); if (!rail) puff(5, P.x, P.y + .06, .3, DUST); }
function land(f) { const p = clamp((P.peak - f) / 3.2, 0, 1); P.y = f; P.vy = 0; P.ground = true; P.launched = false; P.cv += 4.5 + p * 9; camS.dv -= .8 + p * 2.6; if (P.trick) P.trick = null; sfx.land(p); puff(5 + p * 12 | 0, P.x, f + .06, .1, DUST); P.air = 0; }
function mount(o) { if (P.trick) { const k = P.trick.k; P.trick = null; award(TR[k], 50); } P.rail = o; P.ground = false; P.vy = 0; P.launched = false; P.grindAcc = 0; P.cv += 4; sfx.mount(); puff(8, P.x, P.y, 0, SPARK); }
function endGrind() { const m = P.grindAcc; P.rail = null; if (m > 2) award('グラインド', Math.round(m) * 5); }
function crash(o) {
  o.hit = true; G.hearts--; G.combo = 1; G.comboT = 0; G.stop = .07; G.shake = 1; sfx.crash(); P.trick = null;
  puff(16, P.x, .8, -.4, { v: 7, up: 5, g: 11, l: .6, s: .09, c: ['#fff9ea', '#ffd63a', '#e98a15'] });
  if (o.k.car) { P.vy = 9.6; P.ground = false; P.launched = true; P.peak = P.y; o.shake = 1; } else o.fly = { vx: (o.x - P.x) * 4 + (Math.random() - .5) * 3, vy: 6 + Math.random() * 2, vz: G.v * 1.15 + 3, r: 5 + Math.random() * 5 };
  if (G.hearts <= 0) { G.dead = true; G.endD = G.d; P.spin = 0; P.vy = 7.5; P.vx *= .5; P.rail = null; sfx.over(); $('combo').classList.remove('on'); G.v *= .75; } else { G.v *= .5; G.inv = 1.7; pop('いたっ！', 0, true); }
}

// ===== 見た目の更新 =====
const camS = { x: 0, y: 0, dip: 0, dv: 0, fov: 60, roll: 0, vx: 0 }, ps = { crouch: 0, lift: 0, pitch: 0, roll: 0, yaw: 0, arms: 0, twist: 0, sway: 0, look: 0, boardUp: 0 };
let wheel = 0, T0 = 0, lean = 0, yaw = 0;
function visual(dt) {
  T0 += dt; const d = G.d, v = G.v;
  // カーブと坂。足もとでは必ずゼロ
  bend.value.set(Math.sin(d * .0052) * .0017 + Math.sin(d * .0117) * .0007, -.0009 + Math.sin(d * .0071 + 1) * .0009);
  world.position.z = d; roadTex.offset.y = (d / 20) % 1; placeChunks(d); setSky(d); seaU.uT.value = T0; seaU.uD.value = d;
  isl.position.set(-bend.value.x * -26000, -22 + bend.value.y * 9000 * .6, 0); clouds.position.x = bend.value.x * 22000 + Math.sin(T0 * .01) * 20;
  for (let i = obs.length - 1; i >= 0; i--) {
    const o = obs[i]; if (o.fly) { const f = o.fly; f.vy -= 20 * dt; o.m.position.x += f.vx * dt; o.m.position.y = Math.max(0, o.m.position.y + f.vy * dt); if (o.m.position.y === 0 && f.vy < 0) { f.vy *= -.4; f.vz *= .7; f.r *= .6; } o.m.position.z -= f.vz * dt; f.vz *= Math.exp(-.7 * dt); o.m.rotation.x -= f.r * dt; o.m.rotation.y += f.r * .5 * dt; }
    if (o.shake) { o.shake *= Math.exp(-5 * dt); o.m.rotation.z = Math.sin(T0 * 45) * .07 * o.shake; }
    if (d - o.s > (o.len || 0) + 12 && -o.m.position.z < d - 8) { world.remove(o.m); G.done.delete(o); obs.splice(i, 1); }
  }
  while (lemons.length && lemons[0].s < d - 12) lemons.shift();
  let n = 0; qt.setFromEuler(new THREE.Euler(0, T0 * 3.2, .3)); for (const l of lemons) { if (n >= NL) break; if (l.got) { l.got += dt * 8; if (l.got > 2) continue; } const s = l.got ? 1 + (l.got - 1) * .5 - Math.max(0, l.got - 1.5) * 3 : clamp(1 - (d - l.s - .9) / 1.1, 0, 1); if (s <= 0) continue; m4.compose(v3.set(l.x, l.y + Math.sin(T0 * 4 + l.s) * .07 + (l.got ? (l.got - 1) * .6 : 0), -l.s), qt, s3.setScalar(Math.max(.01, s))); lMesh.setMatrixAt(n++, m4); } lMesh.count = n; lMesh.instanceMatrix.needsUpdate = true;
  // からだ：ばねで沈みこみ、着地と踏み切りの重さを出す
  const ax = mode === 'play' && !G.dead ? axis() : 0, h = Math.min(dt, .033);
  const want = P.rail ? .5 : P.ground ? .24 + Math.abs(lean) * .5 + clamp((v - 13) / 60, 0, .2) : P.vy > 0 ? .3 : .12;
  for (let i = 0; i < 2; i++) { P.cv += ((want - P.crouch) * 210 - P.cv * 17) * h / 2; P.crouch = clamp(P.crouch + P.cv * h / 2, -.1, 1); }
  lean += ((P.rail ? 0 : P.vx / 9.5) - lean) * ease(15, dt); yaw += ((P.rail ? 0 : -P.vx / (v + 7) * 1.25) - yaw) * ease(18, dt);
  const airK = P.ground || P.rail ? 0 : 1; P.pitch += ((P.onRamp ? .42 : airK ? clamp(P.vy * .062, -.2, .52) : 0) - P.pitch) * ease(P.ground ? 22 : 13, dt);
  P.lift += ((P.trick ? .2 : 0) - P.lift) * ease(22, dt); P.arms += ((airK ? 1 : P.rail ? .85 : .25 + Math.abs(lean) * .5) - P.arms) * ease(10, dt);
  let roll = 0, by = 0, bodyY = 0; if (P.trick) { const t = P.trick.t / P.trick.T, e = t * t * (3 - 2 * t) * Math.PI * 2; if (P.trick.k === 0) roll = e; else if (P.trick.k === 1) by = e; else bodyY = e; }
  if (P.rail) by = Math.sin(T0 * 9) * .05; wheel += v * dt / .058 * (P.ground ? 1 : .6);
  Object.assign(ps, { crouch: P.crouch + airK * .22, lift: P.lift, pitch: P.pitch, roll, yaw: by, arms: P.arms, twist: lean * .25, sway: lean + (P.rail ? Math.sin(T0 * 11) * .25 : 0), look: airK * .12, boardUp: airK * .1 }); sk.pose(ps, wheel % 6.283);
  sk.root.position.set(P.x, P.y, 0); sk.tilt.rotation.set(0, yaw + bodyY, -lean * .42, 'YXZ'); sk.tilt.position.set(0, 0, 0); sk.board.visible = true;
  // 転倒：腰を中心に前へ一回転して、あおむけで止まる。板は先にころがっていく
  if (sk.board.parent !== (G.dead ? sk.root : sk.tilt)) (G.dead ? sk.root : sk.tilt).add(sk.board);
  if (G.dead) { const t = clamp(G.overT / .95, 0, 1), e = 1 - (1 - t) ** 2, a = e * Math.PI * 1.5, c = lerp(.8, .24, e); sk.tilt.rotation.set(-a, .3 * e, 0, 'YXZ'); v3.set(0, .8, 0).applyEuler(sk.tilt.rotation); sk.tilt.position.set(-v3.x, c - v3.y, -v3.z);
    sk.board.position.set((P.x > 0 ? -1.3 : 1.3) * e, .13 - .02 * e + Math.abs(Math.sin(t * 6.28)) * .7 * (1 - t) - P.y, -2.2 * e); sk.board.rotation.set(0, e * 5, e * Math.PI * 3); }
  sk.root.visible = !(G.inv > 0 && G.inv < 1.55 && mode === 'play' && Math.floor(G.inv * 14) % 2 === 0);
  let fl = 0; for (const o of obs) { const u = d - o.s; if (o.kind === 'ramp' && u > 0 && u < RAMP_L && Math.abs(P.x - o.x) < 1.5) fl = rampY(u); if (o.k?.car && Math.abs(u) < o.hz && Math.abs(P.x - o.x) < o.hx && P.y > 1) fl = o.h; }
  const hgt = Math.max(0, P.y - fl); blob.position.set(P.x, fl + .025, 0); blob.material.opacity = .4 / (1 + hgt * .5); blob.scale.set(.6 + hgt * .12, 1.1 + hgt * .1, 1); blob.visible = !P.onRamp;
  // 粒と風
  for (let i = 0; i < NP; i++) { const p = parts[i]; if (p.l > 0) { p.l -= dt; p.vy -= p.g * dt; p.x += p.vx * dt; p.y = Math.max(.02, p.y + p.vy * dt); p.z += (p.vz + v * .75) * dt; m4.compose(v3.set(p.x, p.y, p.z), qt, s3.setScalar(p.s * Math.max(.01, p.l / p.m))); } else m4.makeScale(0, 0, 0); pMesh.setMatrixAt(i, m4); } pMesh.instanceMatrix.needsUpdate = true;
  if (P.ground && Math.abs(lean) > .72 && Math.random() < dt * 34 && mode === 'play') puff(1, P.x - Math.sign(lean) * .12, P.y + .04, .4, { ...DUST, l: .28, s: .07 });
  const so = clamp((v - 15) / 12, 0, 1) * .42; streak.material.opacity = CALM ? 0 : so; streak.visible = so > .01; if (streak.visible) { sd.forEach((s, i) => { s.z += v * 1.7 * dt; if (s.z > 6) s.z -= 50; m4.makeScale(1, 1, v * .11); m4.setPosition(s.x, s.y, s.z); streak.setMatrixAt(i, m4); }); streak.instanceMatrix.needsUpdate = true; }
  // カメラ：横は少し遅れて、上下はゆるく追う
  camS.x += (P.x * .74 - camS.x) * ease(9, dt); camS.vx += (P.vx - camS.vx) * ease(6, dt); camS.y += (P.y - camS.y) * ease(P.y > camS.y ? 6 : 9, dt);
  camS.dv += (-camS.dip * 190 - camS.dv * 17) * h; camS.dip += camS.dv * h; G.shake *= Math.exp(-6.5 * dt); camS.roll += (-lean * .035 - camS.roll) * ease(7, dt);
  const sp = clamp((v - 11) / 14, 0, 1), base = portrait ? clamp(2 * Math.atan(Math.tan(.43) / cam.aspect) * 57.3, 60, 78) : 56, fv = base + sp * (portrait ? 7 : 15) + (airK ? 2 : 0); camS.fov += (fv - camS.fov) * ease(4, dt);
  const sh = CALM ? .15 : 1, q = G.shake * G.shake * .28 * sh, back = (portrait ? 6 : 5.3) - sp * .35, high = portrait ? 3.5 : 2.75;
  if (mode === 'title') { const a = .75 + Math.sin(T0 * .22) * .14, R = portrait ? 6.6 : 5.2; cam.position.set(P.x + Math.sin(a) * R, portrait ? 1.9 : 1.5, Math.cos(a) * R); cam.fov = portrait ? 62 : 50; cam.lookAt(P.x, portrait ? .35 : .95, 0); if (!portrait) cam.rotateY(clamp(cam.aspect * .11, .1, .26)); }
  else { cam.position.set(camS.x + Math.sin(T0 * 61) * q, high + camS.y * .62 + camS.dip * .22 + Math.sin(T0 * 73) * q, back); cam.lookAt(camS.x * .93 + camS.vx * .07, .95 + camS.y * .5 + camS.dip * .1, -5.5); cam.rotateZ(camS.roll * sh); cam.fov = camS.fov; }
  cam.updateProjectionMatrix(); sky.position.copy(cam.position);
  A.ride(v, P.ground, !!P.rail, mode === 'play' && !G.dead); hud(false, dt);
}

let slow = 0, fc = 0;
export function tick(dt) {
  if (mode === 'pause') return;
  if (mode === 'over') overAt += dt;
  if (mode === 'title') { G.v = 9; G.d += G.v * dt; P.vx = Math.sin(T0 * .9) * 2.2; P.x = Math.sin(T0 * .9 - 1.57) * 1; }
  if (mode === 'play') { let t = dt; if (G.stop > 0) { G.stop -= dt; t = dt * .08; } spawn(); const n = Math.ceil(t / (1 / 120)); for (let i = 0; i < n && mode === 'play'; i++) step(t / n); }
  visual(dt);
}
let last = 0, manual = location.hash === '#test';
function frame(t) {
  requestAnimationFrame(frame); const raw = (t - last) / 1000; last = t; if (manual) return; const dt = clamp(raw, .001, .05); tick(dt); renderer.render(scene, cam);
  // 重い端末では解像度を少し下げて、なめらかさを優先する
  if (raw < .2) { slow += raw; if (++fc === 60) { if (slow / 60 > .0225 && pr > .8) { pr = Math.max(.8, pr * .82); resize(); } fc = 0; slow = 0; } }
}
reset(); G.d = 6;
if (manual) window.__t = { tick, render: () => renderer.render(scene, cam), K, P, axis, seed: n => { rnd = W.rng(n); }, info: () => renderer.info.render, get G() { return G; }, get obs() { return obs; }, get lemons() { return lemons; }, get mode() { return mode; }, score };
requestAnimationFrame(t => { last = t; frame(t); });
