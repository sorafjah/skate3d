import * as THREE from 'three';
import { bendy, vcMat, part, merge, rbox, cyl, ball } from './world.js';
const V = (x, y, z) => new THREE.Vector3(x, y, z), UP = V(0, 1, 0);
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));

function seg(parent, r0, r1, len, color) {
  // a→b に伸びる丸い棒。端は球でつなぐ
  const g = merge([part(cyl(r1, r0, len, 12), color, 0, len / 2, 0), part(ball(r0, 12), color), part(ball(r1, 12), color, 0, len, 0)]);
  const m = new THREE.Mesh(g, vcMat); m.castShadow = true; m.frustumCulled = false; parent.add(m);
  const d = V(0, 0, 0);
  return (a, b) => { m.position.copy(a); d.subVectors(b, a); const l = d.length(); m.scale.set(1, l / len, 1); m.quaternion.setFromUnitVectors(UP, d.divideScalar(l || 1)); };
}
const _d = V(), _p = V();
function knee(a, b, l, pole, out) { // 2本の骨の曲がる位置
  _d.subVectors(b, a); const len = Math.min(_d.length(), l * 2 - .002); _d.normalize();
  _p.copy(pole).addScaledVector(_d, -pole.dot(_d)).normalize();
  return out.copy(a).lerp(b, .5).addScaledVector(_p, Math.sqrt(Math.max(0, l * l - len * len / 4)));
}
export function makeSkater() {
  const root = new THREE.Group(), tilt = new THREE.Group(), board = new THREE.Group(); root.add(tilt); tilt.add(board);
  const deck = [part(rbox(.3, .035, .74, .015), '#e98a15'), part(rbox(.285, .035, .24, .015), '#e98a15', 0, .035, -.46, .33), part(rbox(.285, .035, .24, .015), '#e98a15', 0, .035, .46, -.33),
    part(rbox(.27, .012, .72, .005), '#2b3640', 0, .02, 0), part(rbox(.255, .012, .21, .005), '#2b3640', 0, .056, -.46, .33), part(rbox(.255, .012, .21, .005), '#2b3640', 0, .056, .46, -.33),
    part(rbox(.12, .012, .5, .005), '#fff9ea', 0, -.019, 0)];
  for (const z of [-.27, .27]) deck.push(part(cyl(.022, .022, .26, 8), '#d9dfe2', 0, -.07, z, 0, 0, Math.PI / 2), part(rbox(.09, .06, .11, .02), '#c4ccd0', 0, -.04, z));
  const dm = new THREE.Mesh(merge(deck), vcMat); dm.castShadow = true; dm.frustumCulled = false; board.add(dm);
  const wg = merge([part(cyl(.058, .058, .06, 14), '#fff9ea', 0, 0, 0, 0, 0, Math.PI / 2), part(cyl(.026, .026, .064, 6), '#12808c', 0, 0, 0, 0, 0, Math.PI / 2)]), wheels = [];
  for (const x of [-.12, .12]) for (const z of [-.27, .27]) { const w = new THREE.Mesh(wg, vcMat); w.position.set(x, -.07, z); w.frustumCulled = false; board.add(w); wheels.push(w); }

  const SK = '#f2b48c', HOOD = '#e5484d', PT = '#24466b', L = .43;
  const th = [0, 1].map(() => seg(tilt, .105, .082, L, PT)), sh = [0, 1].map(() => seg(tilt, .082, .07, L, PT));
  const ua = [0, 1].map(() => seg(tilt, .075, .064, .27, HOOD)), fa = [0, 1].map(() => seg(tilt, .064, .052, .26, HOOD));
  const shoe = merge([part(rbox(.27, .09, .125, .04), '#fff9ea', .035, .045, 0), part(rbox(.28, .03, .13, .012), '#e5484d', .035, .012, 0)]);
  const shoes = [0, 1].map(() => { const m = new THREE.Mesh(shoe, vcMat); m.castShadow = true; m.frustumCulled = false; tilt.add(m); return m; });
  const hands = [0, 1].map(() => { const m = new THREE.Mesh(part(ball(.062, 10), SK), vcMat); m.castShadow = true; m.frustumCulled = false; tilt.add(m); return m; });
  const torso = new THREE.Mesh(merge([part(new THREE.CapsuleGeometry(.17, .27, 6, 16), HOOD, 0, .27, 0, 0, 0, 0, .82, 1, 1.08), part(cyl(.165, .165, .07, 16), '#b93338', 0, .06, 0, 0, 0, 0, .82, 1, 1.04),
    part(new THREE.TorusGeometry(.1, .05, 8, 14), '#c93a40', -.03, .53, 0, Math.PI / 2 - .2, 0, 0), part(rbox(.1, .26, .2, .05), '#ffd63a', -.15, .3, 0)]), vcMat);
  torso.castShadow = true; torso.frustumCulled = false; tilt.add(torso);
  const hh = [part(ball(.15, 18), SK, 0, .13, 0, 0, 0, 0, .95, 1.06, .98), part(cyl(.055, .06, .1, 10), SK, 0, -.01, 0), part(ball(.03, 8), SK, 0, .12, -.15)];
  hh.push(part(new THREE.SphereGeometry(.172, 20, 10, 0, 6.3, 0, 1.75), '#12808c', 0, .15, .008), part(rbox(.06, .02, .3, .01), '#ffd63a', 0, .318, .01), part(rbox(.26, .02, .1, .01), '#0d6670', 0, .18, -.19, .12));
  hh.push(part(ball(.13, 12), '#4b3226', 0, .08, .05)); for (const x of [-.055, .055]) hh.push(part(ball(.02, 8), '#22303a', x, .14, -.142));
  const head = new THREE.Mesh(merge(hh), vcMat); head.castShadow = true; head.frustumCulled = false; tilt.add(head);

  const f = [V(), V()], hip = V(), hipS = V(), ch = V(), k = V(), sho = V(), hd = [V(), V()], el = V(), pole = V(1, 0, 0), ePole = V(), q = new THREE.Quaternion(), e = new THREE.Euler();
  /* s: crouch 0-1, lift(足のたたみ), pitch, roll, yaw(板), arms 0-1, twist, off(板が足から離れる量), spin */
  function pose(s, spin) {
    board.position.set(0, .13 + s.boardUp, 0); board.rotation.set(s.pitch, s.yaw, s.roll, 'YXZ');
    wheels.forEach(w => w.rotation.x = -spin);
    const sp = Math.sin(s.pitch);
    for (let i = 0; i < 2; i++) { const z = i ? .27 : -.27; f[i].set(-.02, .155 + s.boardUp * .85 + s.lift - z * sp, z * (1 + s.lift * .2)); shoes[i].position.copy(f[i]); shoes[i].rotation.set(s.pitch, i ? -.05 : .35, 0); f[i].y += .1; }
    const c = clamp(s.crouch, -.12, 1.05);
    hip.set(-.05 - c * .14, .155 + .1 + .82 - c * .42 + s.lift * .55 + s.boardUp * .6, s.sway * .12);
    const lean = .2 + c * .62;
    ch.set(hip.x + Math.sin(lean) * .5, hip.y + Math.cos(lean) * .5, hip.z - .04);
    for (let i = 0; i < 2; i++) { hipS.set(hip.x, hip.y, hip.z + (i ? .09 : -.09)); pole.set(1, .12, i ? .35 : -.35); knee(hipS, f[i], L, pole, k); th[i](hipS, k); sh[i](k, f[i]); }
    torso.position.copy(hip); e.set(0, s.twist, -lean, 'YZX'); torso.quaternion.setFromEuler(e);
    head.position.copy(ch).add(_p.set(.05, .06, -.03)); head.rotation.set(-.02 + s.look, -.35 * s.sway * .4, 0);
    for (let i = 0; i < 2; i++) {
      const sg = i ? 1 : -1; sho.set(ch.x - .05, ch.y - .06, ch.z + sg * .19);
      hd[i].set(sho.x + .14 + (i ? -.08 : .08), sho.y - .3 + s.arms * (i ? .42 : .34) - s.sway * sg * .16, sho.z + sg * (.27 + s.arms * .16));
      ePole.set(-.5, -1, 0); knee(sho, hd[i], .27, ePole, el); ua[i](sho, el); fa[i](el, hd[i]); hands[i].position.copy(hd[i]);
    }
  }
  return { root, tilt, board, pose };
}
