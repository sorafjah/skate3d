import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';

export const bend = { value: new THREE.Vector2() };
const BEND = `
  vec4 mvPosition = vec4( transformed, 1.0 );
  #ifdef USE_INSTANCING
    mvPosition = instanceMatrix * mvPosition;
  #endif
  mvPosition = modelMatrix * mvPosition;
  float bd = max( 0.0, -mvPosition.z );
  mvPosition.xy += uBend * bd * bd;
  mvPosition = viewMatrix * mvPosition;
  gl_Position = projectionMatrix * mvPosition;`;
// 道のカーブと坂は「見た目だけ」曲げる。当たり判定はまっすぐのまま
export function bendy(m) {
  m.onBeforeCompile = s => {
    s.uniforms.uBend = bend;
    s.vertexShader = 'uniform vec2 uBend;\n' + s.vertexShader.replace('#include <project_vertex>', BEND);
  };
  return m;
}
export const vcMat = bendy(new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide }));

const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), E = new THREE.Euler(), C = new THREE.Color();
export function part(g, color, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0, sx = 1, sy = 1, sz = 1) {
  g = g.index ? g.toNonIndexed() : g.clone();
  for (const k of Object.keys(g.attributes)) if (k !== 'position' && k !== 'normal') g.deleteAttribute(k);
  M.compose(new THREE.Vector3(x, y, z), Q.setFromEuler(E.set(rx, ry, rz)), new THREE.Vector3(sx, sy, sz));
  g.applyMatrix4(M);
  const n = g.attributes.position.count, a = new Float32Array(n * 3);
  C.set(color);
  for (let i = 0; i < n; i++) { a[i * 3] = C.r; a[i * 3 + 1] = C.g; a[i * 3 + 2] = C.b; }
  g.setAttribute('color', new THREE.BufferAttribute(a, 3));
  return g;
}
export const merge = l => mergeGeometries(l);
export const box = (w, h, d) => new THREE.BoxGeometry(w, h, d);
export const rbox = (w, h, d, r = .08) => new RoundedBoxGeometry(w, h, d, 2, r);
export const cyl = (a, b, h, n = 12) => new THREE.CylinderGeometry(a, b, h, n);
export const ball = (r, n = 14) => new THREE.SphereGeometry(r, n, Math.max(6, n * .7 | 0));

export function rng(seed) { let s = seed >>> 0; return () => { s = s + 0x6D2B79F5 | 0; let t = Math.imul(s ^ s >>> 15, 1 | s); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }

function leaf(len, w, droop) {
  const v = [], n = 5, P = i => { const t = i / n; return [len * t, .35 * Math.sin(t * 2.4) - droop * t * t, w * Math.sin(Math.PI * Math.min(1, t * .9 + .1))]; };
  for (let i = 0; i < n; i++) {
    const [x0, y0, w0] = P(i), [x1, y1, w1] = P(i + 1);
    for (const s of [1, -1]) {
      const a = [x0, y0, 0], b = [x1, y1, 0], c = [x1, y1 - w1 * .45, s * w1], d = [x0, y0 - w0 * .45, s * w0];
      s > 0 ? v.push(...a, ...d, ...c, ...a, ...c, ...b) : v.push(...a, ...c, ...d, ...a, ...b, ...c);
    }
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(v, 3)); g.computeVertexNormals(); return g;
}
function palm(out, x, z, r) {
  const h = 5.4 + r() * 1.6, tilt = (r() - .3) * .16, n = 6; let px = x, py = 0;
  for (let i = 0; i < n; i++) {
    const a = tilt * i * .6, sh = h / n;
    out.push(part(cyl(.13 - i * .008, .17 - i * .009, sh * 1.04, 8), i % 2 ? '#a9835c' : '#9a7450', px + Math.sin(a) * sh / 2, py + sh / 2, z, 0, 0, -a));
    px += Math.sin(a) * sh; py += Math.cos(a) * sh;
  }
  const o = r() * 6;
  for (let i = 0; i < 9; i++) out.push(part(leaf(2.3 + r() * .5, .34, 1.5 + (i % 3) * .55), ['#3f9a55', '#55ae5b', '#2f8650'][i % 3], px, py, z, 0, o + i * Math.PI * 2 / 9, 0));
  out.push(part(ball(.24, 8), '#7d5a3a', px, py - .08, z));
}
const WALLS = ['#fff1d6', '#f7c9a9', '#bfe0dc', '#fbe3a2', '#f4f1ea', '#e9a98f', '#cfe3b8'];
const ROOFS = ['#c65b41', '#d9764c', '#3f7f8a', '#8b5a4a'];
const AWN = ['#e5484d', '#12808c', '#e98a15', '#2f8650'];

export const CH = 40;
export function buildChunk(seed) {
  const r = rng(seed * 977 + 13), o = [], L = CH;
  const mid = -L / 2;
  // 歩道とふち石
  o.push(part(box(3.2, .16, L), '#d9cdb8', -6.5, .08, mid), part(box(2.4, .16, L), '#d9cdb8', 6.1, .08, mid));
  for (const x of [-4.84, 4.84]) for (let i = 0; i < 20; i++) o.push(part(box(.18, .2, 1.96), i % 2 ? '#f6f1e4' : '#e6dcc8', x, .1, -i * 2 - 1));
  for (let i = 0; i < 20; i++) o.push(part(box(3.1, .012, .05), '#bfb198', -6.5, .165, -i * 2), part(box(2.3, .012, .05), '#bfb198', 6.1, .165, -i * 2));
  // 家ならび（左）
  let z = 0;
  while (z > -L + 1) {
    let w = 7 + r() * 5; if (-z + w > L - 5) w = L + z;
    const h = 3.6 + (r() * 3 | 0) * 2.5, d = 7, col = WALLS[r() * WALLS.length | 0], roof = ROOFS[r() * ROOFS.length | 0];
    const set = r() * 1.2, X = -8.1 - set, cz = z - w / 2, W = w - .5;
    o.push(part(box(d, h, W), col, X - d / 2, h / 2, cz));
    if (r() < .6) { // 切妻屋根
      const s = new THREE.Shape(); s.moveTo(-W / 2 - .35, 0); s.lineTo(W / 2 + .35, 0); s.lineTo(0, 2 + r()); s.closePath();
      const g = new THREE.ExtrudeGeometry(s, { depth: d + .8, bevelEnabled: false });
      o.push(part(g, roof, X - d - .4, h, cz, 0, Math.PI / 2, 0));
    } else o.push(part(box(d + .4, .35, W + .4), roof, X - d / 2, h + .17, cz), part(box(1.5, 1.1, 1.5), '#e8e2d4', X - 3, h + .9, cz + 1));
    const fl = Math.round((h - 3.6) / 2.5);
    for (let f = 1; f <= fl; f++) for (let k = 0, n = Math.floor(W / 2.4); k < n; k++) {
      const wz = cz + (k - (n - 1) / 2) * 2.3, wy = 1.8 + f * 2.5;
      o.push(part(box(.14, 1.35, 1.15), '#fffdf5', X + .03, wy, wz), part(box(.16, 1.1, .9), '#4f8ea3', X + .05, wy, wz));
      if (r() < .3) o.push(part(box(.4, .28, 1.2), '#b2603f', X + .2, wy - .85, wz), part(ball(.26, 7), '#e5628a', X + .28, wy - .6, wz - .3), part(ball(.28, 7), '#4e9d57', X + .24, wy - .62, wz + .25));
    }
    // 店先
    o.push(part(box(.14, 2.1, W * .55), '#4f8ea3', X + .04, 1.35, cz - W * .14), part(box(.16, 2.3, 1.1), roof, X + .04, 1.25, cz + W * .33));
    const ac = AWN[r() * AWN.length | 0], na = Math.max(4, Math.round(W * .62 / .6));
    for (let k = 0; k < na; k++) o.push(part(box(1.5, .07, .6), k % 2 ? '#fff9ea' : ac, X + .72, 2.72, cz - W * .14 + (k - (na - 1) / 2) * .6, 0, 0, -.32));
    if (r() < .6) o.push(part(rbox(.7, .55, .7), '#b2603f', X + .75, .42, cz + W * .1), part(ball(.5, 9), '#4e9d57', X + .75, 1, cz + W * .1));
    z -= w;
  }
  // 裏の山
  for (let i = 0; i < 4; i++) o.push(part(ball(1, 12), ['#6fae6a', '#83bb70', '#5d9f66'][i % 3], -34 - r() * 14, -2, -5 - i * 10 - r() * 4, 0, 0, 0, 15 + r() * 5, 13 + r() * 9, 11 + r() * 5));
  o.push(part(box(40, .2, L), '#86b56b', -28, 0, mid));
  // 海がわ：防波堤・砂浜・ヤシ
  o.push(part(box(.45, .75, L), '#f1e8d6', 7.5, .375, mid), part(box(.6, .12, L), '#fffaf0', 7.5, .8, mid));
  const sand = new THREE.PlaneGeometry(17, L); o.push(part(sand, '#f2dba4', 15.6, -2.2, mid, -Math.PI / 2, .16, 0));
  o.push(part(box(.4, 3, L), '#cbbd9f', 7.6, -1.2, mid));
  for (let i = 0; i < 3; i++) palm(o, 6.6, -6 - i * 13.33, r);
  for (let i = 0; i < 2; i++) {
    const x = -5.3, zz = -14 - i * 20; // 街灯
    o.push(part(cyl(.06, .09, 4.4, 8), '#2f6370', x, 2.3, zz), part(box(1.1, .07, .07), '#2f6370', x + .5, 4.45, zz), part(ball(.2, 10), '#fff4c4', x + 1, 4.32, zz));
  }
  for (let i = 0; i < 3; i++) if (r() < .75) {
    const x = 11 + r() * 5, zz = -r() * L, y = -1.6 - (x - 11) * .17, c = AWN[r() * 4 | 0];
    o.push(part(cyl(.04, .04, 2.2, 6), '#fff', x, y + 1, zz));
    for (let k = 0; k < 8; k++) o.push(part(new THREE.ConeGeometry(1.4, .6, 1, 1, true, 0, Math.PI / 4), k % 2 ? '#fff9ea' : c, x, y + 2.1, zz, 0, k * Math.PI / 4, 0));
    o.push(part(box(.8, .06, 1.8), c, x + 1.6, y - .1, zz));
  }
  if (seed % 3 === 1) { // 旗のかざり
    for (const zz of [-10, -30]) {
      o.push(part(cyl(.06, .08, 5.6, 8), '#fff9ea', -5.1, 2.8, zz), part(cyl(.06, .08, 5.6, 8), '#fff9ea', 5.1, 2.8, zz));
      for (let k = 0; k < 14; k++) {
        const t = (k + .5) / 14, y = 5.5 - Math.sin(Math.PI * t) * .9, x = -5.1 + 10.2 * t;
        const s = new THREE.Shape(); s.moveTo(-.28, 0); s.lineTo(.28, 0); s.lineTo(0, -.6);
        o.push(part(new THREE.ShapeGeometry(s), ['#e5484d', '#ffd63a', '#12808c', '#fff9ea'][k % 4], x, y, zz, 0, 0, Math.cos(Math.PI * t) * -.25), part(box(.75, .02, .02), '#fff9ea', x, y, zz, 0, 0, -Math.cos(Math.PI * t) * .27));
      }
    }
  }
  const g = merge(o); g.computeBoundingSphere(); return g;
}

export function roadTexture() {
  const c = document.createElement('canvas'); c.width = 512; c.height = 1024; const x = c.getContext('2d'), r = rng(5);
  x.fillStyle = '#6f7d88'; x.fillRect(0, 0, 512, 1024);
  for (let i = 0; i < 9000; i++) { const v = 95 + r() * 60; x.fillStyle = `rgba(${v},${v + 12},${v + 22},.35)`; x.fillRect(r() * 512, r() * 1024, 2, 3); }
  for (let i = 0; i < 7; i++) { x.fillStyle = `rgba(${r() < .5 ? '60,72,84' : '140,152,160'},.16)`; x.fillRect(r() * 430, r() * 860, 50 + r() * 120, 60 + r() * 130); }
  x.strokeStyle = 'rgba(50,60,72,.4)'; x.lineWidth = 2;
  for (let i = 0; i < 5; i++) { let a = r() * 512, b = r() * 900; x.beginPath(); x.moveTo(a, b); for (let k = 0; k < 7; k++) x.lineTo(a += (r() - .5) * 50, b += r() * 22); x.stroke(); }
  x.fillStyle = '#f4efe0'; x.fillRect(16, 0, 9, 1024); x.fillRect(487, 0, 9, 1024);
  x.fillStyle = '#ffdf6b'; for (let i = 0; i < 4; i++) x.fillRect(251, i * 256 + 30, 10, 130);
  x.fillStyle = '#57646f'; x.beginPath(); x.ellipse(370, 500, 24, 38, 0, 0, 7); x.fill(); x.strokeStyle = '#8c99a3'; x.lineWidth = 3; x.stroke();
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(1, 13); t.anisotropy = 8; return t;
}

// ---- 障害物 ----
function car(col) {
  const o = [part(rbox(1.75, .55, 3.7, .16), col, 0, .55, 0), part(rbox(1.52, .62, 2.05, .2), col, 0, 1.03, .2)];
  o.push(part(rbox(1.56, .4, 1.55, .08), '#2c5566', 0, 1.02, .2), part(rbox(1.3, .42, 2.1, .08), '#2c5566', 0, 1.01, .2));
  for (const x of [-.8, .8]) for (const z of [-1.15, 1.15]) o.push(part(cyl(.32, .32, .22, 16), '#27323b', x, .32, z, 0, 0, Math.PI / 2), part(cyl(.17, .17, .24, 10), '#e9e6dd', x, .32, z, 0, 0, Math.PI / 2));
  for (const x of [-.62, .62]) o.push(part(rbox(.3, .16, .08, .03), '#e5484d', x, .66, 1.84), part(rbox(.3, .2, .08, .03), '#fff7d0', x, .64, -1.84));
  o.push(part(rbox(1.7, .16, .12, .05), '#f3efe4', 0, .38, 1.86), part(box(.5, .17, .03), '#fff', 0, .6, 1.86));
  return merge(o);
}
function boxes() {
  const o = [], B = (w, h, d, x, y, z, ry, c) => { o.push(part(rbox(w, h, d, .03), c, x, y, z, 0, ry), part(box(w * .16, h + .012, d + .012), '#efd9a8', x, y, z, 0, ry)); };
  B(.92, .8, .9, -.42, .4, 0, .06, '#c58f55'); B(.85, .75, .85, .48, .38, .05, -.12, '#b97f47'); B(.95, .72, .85, -.1, 1.15, 0, .16, '#cf9b60'); B(.65, .55, .6, .05, 1.78, 0, -.25, '#c08950');
  return merge(o);
}
function barrier() {
  const o = [];
  for (const y of [.72, .38]) { for (let i = 0; i < 6; i++) o.push(part(box(.32, .22, .07), i % 2 ? '#fff9ea' : '#e5484d', -.8 + i * .32, y, 0)); }
  for (const x of [-.78, .78]) o.push(part(box(.08, .9, .07), '#f0b62a', x, .43, .13, -.28), part(box(.08, .9, .07), '#f0b62a', x, .43, -.13, .28));
  return merge(o);
}
const cone = () => merge([part(rbox(.56, .06, .56, .02), '#d63c2e', 0, .03, 0), part(cyl(.05, .21, .64, 16), '#ee4a33', 0, .36, 0), part(cyl(.105, .15, .17, 16), '#fff9ea', 0, .4, 0, 0, 0, 0, 1.06, 1, 1.06)]);
const planter = () => merge([part(rbox(1.7, .42, .6, .06), '#a8623f', 0, .21, 0), ...[-.6, -.2, .2, .6].map((x, i) => part(ball(.25, 9), i % 2 ? '#4e9d57' : '#5fb064', x, .48, 0)), ...[-.62, -.3, .05, .38, .66].map((x, i) => part(ball(.09, 7), ['#fff', '#ff86a8', '#ffd63a'][i % 3], x, .68, .1 - (i % 2) * .2))]);
export const RAIL_IN = 1.8, RAIL_H = .62;
export const railY = (u, len) => u < RAIL_IN ? RAIL_H * (u / RAIL_IN) : RAIL_H;
function rail(len) {
  const a = Math.atan2(RAIL_H, RAIL_IN), o = [], c = '#ffd63a';
  o.push(part(rbox(.14, .1, len - RAIL_IN, .03), c, 0, RAIL_H - .05, -(RAIL_IN + len) / 2), part(rbox(.14, .1, Math.hypot(RAIL_H, RAIL_IN) + .05, .03), c, 0, RAIL_H / 2 - .05, -RAIL_IN / 2, a));
  for (let z = RAIL_IN; z <= len - .1; z += 2.4) o.push(part(box(.09, RAIL_H - .05, .09), '#c88f10', 0, RAIL_H / 2, -z), part(box(.5, .04, .3), '#c88f10', 0, .02, -z));
  return merge(o);
}
export const RAMP_L = 3.6, RAMP_H = 1.15, RAMP_W = 3;
export const rampY = u => RAMP_H * Math.pow(Math.min(1, Math.max(0, u / RAMP_L)), 1.45);
function ramp() {
  const s = new THREE.Shape(); s.moveTo(0, 0); for (let i = 1; i <= 10; i++) s.lineTo(RAMP_L * i / 10, rampY(RAMP_L * i / 10)); s.lineTo(RAMP_L, 0);
  const o = [part(new THREE.ExtrudeGeometry(s, { depth: RAMP_W, bevelEnabled: false }), '#12808c', -RAMP_W / 2, 0, 0, 0, Math.PI / 2, 0)];
  // 上向き矢印
  for (const u of [.9, 1.7, 2.5]) for (const k of [-1, 1]) { const sl = Math.atan2(rampY(u + .1) - rampY(u - .1), .2); o.push(part(box(.9, .02, .22), '#ffd63a', k * .36, rampY(u) + .03, -u, sl, k * -.6, 0)); }
  o.push(part(cyl(.05, .05, RAMP_W, 8), '#fff9ea', 0, RAMP_H - .02, -RAMP_L, 0, 0, Math.PI / 2));
  return merge(o);
}
export function obstacleKinds() {
  return {
    cone: { g: [cone()], hx: .2, hz: .2, h: .62 }, barrier: { g: [barrier()], hx: .95, hz: .2, h: .84 }, planter: { g: [planter()], hx: .85, hz: .3, h: .72 },
    boxes: { g: [boxes()], hx: .85, hz: .45, h: 2.05, tall: 1 }, car: { g: [car('#e98a15'), car('#4a9fb5'), car('#f4efe2')], hx: .87, hz: 1.85, h: 1.34, tall: 1, car: 1 },
  };
}
const railG = {}; export const railGeo = l => railG[l] ||= rail(l);
export const rampGeo = ramp;
export const lemonGeo = () => { const g = merge([part(ball(.25, 14), '#ffd61f', 0, 0, 0, 0, 0, 0, 1, 1.18, 1), part(ball(.08, 8), '#ffd61f', 0, .3, 0), part(ball(.07, 8), '#f2bd0a', 0, -.31, 0), part(ball(.12, 8), '#3f9a55', .11, .38, 0, 0, 0, -.5, 1.3, .3, .7)]); return g; };
