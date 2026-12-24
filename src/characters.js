// characters.js — procedural character models, animation and NPC management.
// Convention: model origin at the ground between the feet, character faces +Z.
// All geometry/materials/textures are cached and shared between characters;
// only the wand-tip glow and name label use per-character materials.

import * as THREE from '../vendor/three.module.min.js';
import { CHARACTERS, HOUSES } from './data.js';

/* ------------------------------------------------------------------ caches */

const geoCache = new Map();
const matCache = new Map();
const texCache = new Map();

function cachedGeo(key, make) {
  let g = geoCache.get(key);
  if (!g) { g = make(); geoCache.set(key, g); }
  return g;
}
const unitSphere = () => cachedGeo('sphere', () => new THREE.SphereGeometry(1, 20, 14));
const unitSphereLow = () => cachedGeo('sphereLow', () => new THREE.SphereGeometry(1, 12, 9));
const unitBox = () => cachedGeo('box', () => new THREE.BoxGeometry(1, 1, 1));
const unitCyl = () => cachedGeo('cyl', () => new THREE.CylinderGeometry(1, 1, 1, 14));
const unitCone = () => cachedGeo('cone', () => new THREE.ConeGeometry(1, 1, 14));

function taperedCyl(rTop, rBottom, h, seg = 16, open = false, thetaStart = 0, thetaLength = Math.PI * 2) {
  const key = `tc|${rTop.toFixed(3)}|${rBottom.toFixed(3)}|${h.toFixed(3)}|${seg}|${open}|${thetaStart.toFixed(2)}|${thetaLength.toFixed(2)}`;
  return cachedGeo(key, () => new THREE.CylinderGeometry(rTop, rBottom, h, seg, 1, open, thetaStart, thetaLength));
}
function torusGeo(r, tube, arc = Math.PI * 2) {
  const key = `tor|${r.toFixed(3)}|${tube.toFixed(3)}|${arc.toFixed(2)}`;
  return cachedGeo(key, () => new THREE.TorusGeometry(r, tube, 10, 28, arc));
}
function sphereCap(thetaLength) {
  const key = `cap|${thetaLength.toFixed(2)}`;
  return cachedGeo(key, () => new THREE.SphereGeometry(1, 20, 12, 0, Math.PI * 2, 0, thetaLength));
}

function makeCanvas(w, h, draw) {
  if (typeof document === 'undefined') return null; // headless smoke tests
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  draw(c.getContext('2d'), w, h);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

function robeTexture(base, accent) {
  const key = `robe|${base}|${accent}`;
  if (!texCache.has(key)) {
    texCache.set(key, makeCanvas(256, 256, (ctx, w, h) => {
      ctx.fillStyle = base; ctx.fillRect(0, 0, w, h);
      // vertical fold shading
      for (let x = 0; x < w; x += 16) {
        ctx.fillStyle = 'rgba(0,0,0,0.16)'; ctx.fillRect(x, 0, 5, h);
        ctx.fillStyle = 'rgba(255,255,255,0.05)'; ctx.fillRect(x + 8, 0, 4, h);
      }
      // fabric speckle (deterministic)
      let seed = 42;
      const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
      ctx.fillStyle = 'rgba(255,255,255,0.06)';
      for (let i = 0; i < 900; i++) ctx.fillRect(rnd() * w, rnd() * h, 1.5, 1.5);
      // hem trim
      ctx.fillStyle = accent; ctx.fillRect(0, h - 26, w, 14);
      ctx.fillStyle = 'rgba(255,215,130,0.85)'; ctx.fillRect(0, h - 32, w, 4);
    }));
    const t = texCache.get(key);
    if (t) { t.wrapS = THREE.RepeatWrapping; t.repeat.set(2, 1); }
  }
  return texCache.get(key);
}

function stripeTexture(primary, secondary, stripeW = 22) {
  const key = `stripe|${primary}|${secondary}|${stripeW}`;
  if (!texCache.has(key)) {
    texCache.set(key, makeCanvas(128, 128, (ctx, w, h) => {
      ctx.fillStyle = primary; ctx.fillRect(0, 0, w, h);
      ctx.fillStyle = secondary;
      for (let x = -h; x < w + h; x += stripeW * 2) {
        ctx.beginPath();
        ctx.moveTo(x, h); ctx.lineTo(x + stripeW, h);
        ctx.lineTo(x + stripeW + h, 0); ctx.lineTo(x + h, 0);
        ctx.closePath(); ctx.fill();
      }
    }));
    const t = texCache.get(key);
    if (t) { t.wrapS = t.wrapT = THREE.RepeatWrapping; }
  }
  return texCache.get(key);
}

function material(color, opts = {}) {
  const key = JSON.stringify([color, opts.rough ?? 0.85, opts.metal ?? 0,
    opts.emissive ?? null, opts.ei ?? 0, opts.opacity ?? 1, opts.mapKey ?? null,
    opts.side ?? 0, opts.flat ?? false]);
  let m = matCache.get(key);
  if (!m) {
    m = new THREE.MeshStandardMaterial({
      color: opts.map ? '#ffffff' : color,
      map: opts.map || null,
      roughness: opts.rough ?? 0.85,
      metalness: opts.metal ?? 0,
      emissive: opts.emissive || '#000000',
      emissiveIntensity: opts.ei ?? 0,
      transparent: (opts.opacity ?? 1) < 1,
      opacity: opts.opacity ?? 1,
      side: opts.side ?? THREE.FrontSide,
      flatShading: !!opts.flat,
      depthWrite: (opts.opacity ?? 1) >= 0.9,
    });
    matCache.set(key, m);
  }
  return m;
}

/* ------------------------------------------------------------- small utils */

function hashCode(str) {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 16777619); }
  return (h >>> 0) / 4294967295;
}
function seeded(str) {
  let s = Math.floor(hashCode(str) * 2147483646) + 1;
  return () => ((s = (s * 16807) % 2147483647) / 2147483647);
}
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const lerp = (a, b, t) => a + (b - a) * t;
function angleLerp(a, b, t) {
  let d = (b - a) % (Math.PI * 2);
  if (d > Math.PI) d -= Math.PI * 2;
  if (d < -Math.PI) d += Math.PI * 2;
  return a + d * t;
}

const EYE_COLORS = {
  harry: '#2e7d4f', ron: '#3a5a8c', hermione: '#5a3a22', draco: '#8a94a0',
  luna: '#7a8a9a', neville: '#4a3220', ginny: '#6b4a2b', fred: '#4a3a28',
  george: '#4a3a28', dumbledore: '#3a5a8c', snape: '#14100c', mcgonagall: '#3a4a3a',
  hagrid: '#2c1c10', lupin: '#6b5138', sirius: '#5a6068', bellatrix: '#241a20',
  voldemort: '#c01818', dobby: '#2e7d4f', nick: '#8fa3c0', peeves: '#241a3a',
};
const FEMALE = new Set(['hermione', 'luna', 'ginny', 'mcgonagall', 'bellatrix']);
const STUDENTS = new Set(['harry', 'ron', 'hermione', 'draco', 'luna', 'neville', 'ginny', 'fred', 'george']);

/* ---------------------------------------------------------- model building */

export function createCharacterModel(def) {
  const ghost = !!def.ghost;
  const s = (def.height || 1.7) / 1.7;                 // overall scale
  const bw = def.buildScale || 1;                      // build width factor
  const hs = def.headScale || 1;
  const rnd = seeded(def.id);
  const house = HOUSES[def.house] || HOUSES.none;
  // accept CSS strings or hex numbers (custom-character defs use numbers)
  const css = (v, fallback) => typeof v === 'number'
    ? `#${v.toString(16).padStart(6, '0')}` : (v || fallback);
  const C = {
    skin: css(def.colors?.skin, '#f0c8a0'),
    hair: css(def.colors?.hair, '#3a2a1c'),
    robe: css(def.colors?.robe, '#23232b'),
    accent: css(def.colors?.accent, house.colors.secondary),
  };
  const wandColor = css(def.wandColor, '#6b4a2b');

  // material factory honouring ghost translucency
  const M = (color, opts = {}) => ghost
    ? material(color, { ...opts, opacity: 0.48, emissive: color, ei: 0.28, side: THREE.DoubleSide })
    : material(color, opts);

  const skinMat = M(C.skin, { rough: 0.62 });
  const hairMat = M(C.hair, { rough: 0.92 });
  const robeTex = robeTexture(C.robe, C.accent);
  const robeMat = M(C.robe, { map: robeTex, mapKey: `robe|${C.robe}|${C.accent}`, rough: 0.94 });
  const robeSideMat = M(C.robe, { map: robeTex, mapKey: `robe|${C.robe}|${C.accent}`, rough: 0.94, side: THREE.DoubleSide });
  const accentMat = M(C.accent, { rough: 0.8 });
  const darkMat = M('#23232b', { rough: 0.9 });
  const shoeMat = M(def.id === 'hagrid' ? '#3a2818' : '#1c1a1e', { rough: 0.55 });

  function add(parent, geo, mat, x = 0, y = 0, z = 0, sx = 1, sy = 1, sz = 1, rx = 0, ry = 0, rz = 0) {
    const m = new THREE.Mesh(geo, mat);
    m.position.set(x, y, z);
    m.scale.set(sx, sy, sz);
    m.rotation.set(rx, ry, rz);
    m.castShadow = !ghost;
    parent.add(m);
    return m;
  }
  const ball = (p, mat, x, y, z, sx, sy = sx, sz = sx) => add(p, unitSphere(), mat, x, y, z, sx, sy, sz);
  const ballLow = (p, mat, x, y, z, sx, sy = sx, sz = sx) => add(p, unitSphereLow(), mat, x, y, z, sx, sy, sz);
  const box = (p, mat, x, y, z, sx, sy, sz, rx = 0, ry = 0, rz = 0) =>
    add(p, unitBox(), mat, x, y, z, sx, sy, sz, rx, ry, rz);
  // limb segment hanging down -Y from its pivot
  const limb = (p, mat, len, rTop, rBottom) =>
    add(p, taperedCyl(rTop, rBottom, len, 12), mat, 0, -len / 2, 0);

  /* dimensions (metres, ground = 0) */
  const hipY = 0.86 * s;
  const waistY = 1.02 * s;
  const shoulderY = 1.38 * s;
  const neckY = 1.46 * s;
  const headR = 0.125 * s * hs;
  const headCY = neckY + headR * 0.92;
  const thighLen = 0.42 * s;
  const shinLen = hipY - thighLen - 0.06 * s;
  const upperArmLen = 0.30 * s;
  const forearmLen = 0.28 * s;
  const shoulderX = 0.215 * s * bw;
  const torsoRX = 0.205 * s * bw;
  const torsoRZ = torsoRX * 0.72;

  const root = new THREE.Group();
  root.name = `character-${def.id}`;
  const body = new THREE.Group();          // pitches around the hips (fly/swim/sleep)
  body.position.y = hipY;
  root.add(body);
  const rig = new THREE.Group();           // ground-coordinate space
  rig.position.y = -hipY;
  body.add(rig);

  /* ---------------------------------------------------------- torso */
  const torso = new THREE.Group();
  torso.position.y = hipY;
  rig.add(torso);
  const torsoMeshes = new THREE.Group();   // breathing scale applies here only
  torso.add(torsoMeshes);
  const ty = (y) => y - hipY;              // ground Y -> torso-local Y

  // robe body: tapered, flattened front-to-back
  add(torsoMeshes, taperedCyl(torsoRX * 0.92, torsoRX * 1.18, shoulderY - hipY + 0.10 * s, 18),
    robeMat, 0, ty((hipY + shoulderY) / 2), 0, 1, 1, 0.72);
  // shoulders / chest cap
  ball(torsoMeshes, robeMat, 0, ty(shoulderY - 0.02 * s), 0, torsoRX * 1.02, 0.13 * s, torsoRZ * 1.02);
  // belt / waist sash
  add(torsoMeshes, unitCyl(), def.id === 'dobby' ? M('#8a6a42') : accentMat,
    0, ty(waistY), 0, torsoRX * 1.14, 0.055 * s, torsoRZ * 1.14);
  if (def.id === 'bellatrix') { // corset lacing
    for (let i = 0; i < 4; i++) {
      box(torsoMeshes, M('#c0c0c8', { metal: 0.6, rough: 0.4 }),
        0, ty(waistY + (0.05 + i * 0.07) * s), torsoRZ * 1.02, 0.07 * s, 0.012 * s, 0.012 * s, 0, 0, i % 2 ? 0.5 : -0.5);
    }
  }

  const isStudent = STUDENTS.has(def.id) || def.id === 'custom' || /student/i.test(def.role || '');
  if (isStudent) {
    // white shirt V + striped house tie + crest
    box(torsoMeshes, M('#e8e6df', { rough: 0.9 }), 0, ty(shoulderY - 0.10 * s), torsoRZ * 0.96,
      0.13 * s, 0.24 * s, 0.02 * s, -0.08);
    const tieTex = stripeTexture(house.colors.primary, house.colors.secondary);
    const tieMat = M(house.colors.primary, { map: tieTex, mapKey: `tie|${def.house}`, rough: 0.85 });
    box(torsoMeshes, tieMat, 0, ty(shoulderY - 0.05 * s), torsoRZ * 1.0, 0.05 * s, 0.055 * s, 0.025 * s); // knot
    box(torsoMeshes, tieMat, 0, ty(shoulderY - 0.24 * s), torsoRZ * 1.02, 0.055 * s, 0.34 * s, 0.018 * s, -0.05);
    // house crest disc on left chest
    add(torsoMeshes, unitCyl(), accentMat, -torsoRX * 0.55, ty(shoulderY - 0.13 * s), torsoRZ * 0.92,
      0.038 * s, 0.014 * s, 0.038 * s, Math.PI / 2);
    add(torsoMeshes, unitCyl(), M(house.colors.primary), -torsoRX * 0.55, ty(shoulderY - 0.13 * s), torsoRZ * 0.97,
      0.026 * s, 0.016 * s, 0.026 * s, Math.PI / 2);
  } else if (def.id !== 'dobby' && def.id !== 'voldemort' && def.id !== 'peeves') {
    // robe front placket + buttons for staff / adults
    box(torsoMeshes, accentMat, 0, ty((waistY + shoulderY) / 2), torsoRZ * 1.0,
      0.035 * s, (shoulderY - waistY) * 0.92, 0.016 * s, -0.04);
    for (let i = 0; i < 3; i++) {
      ballLow(torsoMeshes, M('#d3a625', { metal: 0.7, rough: 0.35 }),
        0, ty(waistY + (0.08 + i * 0.13) * s), torsoRZ * 1.06, 0.016 * s);
    }
  }
  // collar trim ring
  add(torsoMeshes, torusGeo(0.105 * s * bw, 0.028 * s), accentMat,
    0, ty(neckY - 0.03 * s), 0, 1, 1, 0.85, Math.PI / 2);

  if (def.scarf) {
    const scarfTex = stripeTexture(house.colors.primary, house.colors.secondary, 34);
    const scarfMat = M(house.colors.primary, { map: scarfTex, mapKey: `scarf|${def.house}`, rough: 0.95 });
    add(torsoMeshes, torusGeo(0.115 * s, 0.045 * s), scarfMat, 0, ty(neckY - 0.01 * s), 0, 1, 1, 0.9, Math.PI / 2);
    box(torsoMeshes, scarfMat, 0.09 * s, ty(shoulderY - 0.22 * s), torsoRZ * 1.05, 0.09 * s, 0.42 * s, 0.025 * s, -0.06, 0, 0.08);
    box(torsoMeshes, scarfMat, 0.09 * s, ty(shoulderY - 0.45 * s), torsoRZ * 1.08, 0.09 * s, 0.05 * s, 0.02 * s); // fringe band
  }
  if (def.id === 'peeves') { // orange bow tie
    const bowMat = M('#e07a1e', { rough: 0.8 });
    add(torsoMeshes, unitCone(), bowMat, -0.07 * s, ty(neckY - 0.04 * s), torsoRZ * 0.95, 0.055 * s, 0.11 * s, 0.04 * s, 0, 0, Math.PI / 2);
    add(torsoMeshes, unitCone(), bowMat, 0.07 * s, ty(neckY - 0.04 * s), torsoRZ * 0.95, 0.055 * s, 0.11 * s, 0.04 * s, 0, 0, -Math.PI / 2);
    ballLow(torsoMeshes, bowMat, 0, ty(neckY - 0.04 * s), torsoRZ * 1.02, 0.028 * s);
  }
  if (def.id === 'nick') { // Elizabethan ruff collar
    const ruffMat = M('#e8ecf4', { rough: 0.9 });
    add(torsoMeshes, torusGeo(0.13 * s, 0.035 * s), ruffMat, 0, ty(neckY - 0.02 * s), 0, 1, 1, 0.9, Math.PI / 2);
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * Math.PI * 2;
      ballLow(torsoMeshes, ruffMat, Math.cos(a) * 0.145 * s, ty(neckY - 0.02 * s) + Math.sin(i * 2.4) * 0.012 * s,
        Math.sin(a) * 0.125 * s, 0.032 * s);
    }
  }

  /* ------------------------------------------------- robe skirt / cloak */
  const cloak = new THREE.Group();
  cloak.position.y = waistY;
  rig.add(cloak);
  const skirtLen = (def.id === 'snape' || def.id === 'voldemort' || def.id === 'dumbledore')
    ? waistY - 0.04 * s : waistY - 0.30 * s;
  const gap = FEMALE.has(def.id) ? 0.7 : 1.45;   // front opening so legs show
  const skirtGeo = taperedCyl(torsoRX * 1.12, torsoRX * (FEMALE.has(def.id) ? 1.75 : 1.55),
    skirtLen, 20, true, gap / 2, Math.PI * 2 - gap);
  add(cloak, skirtGeo, robeSideMat, 0, -skirtLen / 2, 0, 1, 1, 0.8);
  // accent hem band following the same arc
  const hemR = torsoRX * (FEMALE.has(def.id) ? 1.75 : 1.55);
  add(cloak, taperedCyl(hemR * 0.99, hemR * 1.01, 0.05 * s, 20, true, gap / 2, Math.PI * 2 - gap),
    M(C.accent, { side: THREE.DoubleSide }), 0, -skirtLen + 0.025 * s, 0, 1, 1, 0.8);
  if (def.id === 'hagrid') { // big coat pockets + fur collar
    box(cloak, M('#3a2818'), -torsoRX * 0.95, -0.22 * s, torsoRZ * 0.75, 0.16 * s, 0.18 * s, 0.05 * s, 0, 0.5);
    box(cloak, M('#3a2818'), torsoRX * 0.95, -0.22 * s, torsoRZ * 0.75, 0.16 * s, 0.18 * s, 0.05 * s, 0, -0.5);
    add(torsoMeshes, torusGeo(0.17 * s, 0.07 * s), M('#5a4230', { rough: 1 }), 0, ty(neckY - 0.05 * s), 0, 1, 1, 0.85, Math.PI / 2);
  }

  /* ---------------------------------------------------------- legs */
  function makeLeg(side) { // side: -1 left(-X), +1 right(+X)
    const hip = new THREE.Group();
    hip.position.set(side * 0.105 * s * bw, hipY, 0);
    rig.add(hip);
    const trouserMat = ghost ? robeMat : M(FEMALE.has(def.id) ? '#2e2e38' : '#2b2b33', { rough: 0.92 });
    limb(hip, trouserMat, thighLen, 0.085 * s * bw, 0.062 * s * bw);
    const knee = new THREE.Group();
    knee.position.y = -thighLen;
    hip.add(knee);
    limb(knee, def.id === 'dobby' ? skinMat : trouserMat, shinLen, 0.058 * s * bw, 0.042 * s * bw);
    // shoe (or bare foot for Dobby, nothing for ghosts)
    if (def.id === 'dobby') {
      ball(knee, skinMat, 0, -shinLen - 0.02 * s, 0.05 * s, 0.05 * s, 0.035 * s, 0.11 * s);
      for (let i = -1; i <= 1; i++) ballLow(knee, skinMat, i * 0.035 * s, -shinLen - 0.035 * s, 0.15 * s, 0.018 * s);
    } else if (!ghost) {
      box(knee, shoeMat, 0, -shinLen - 0.03 * s, 0.045 * s, 0.095 * s * bw, 0.06 * s, 0.24 * s);
      ball(knee, shoeMat, 0, -shinLen - 0.035 * s, 0.16 * s, 0.048 * s * bw, 0.04 * s, 0.06 * s); // toe cap
      box(knee, shoeMat, 0, -shinLen - 0.045 * s, -0.03 * s, 0.09 * s * bw, 0.03 * s, 0.07 * s);   // heel
    }
    return { hip, knee };
  }
  const legL = makeLeg(-1);
  const legR = makeLeg(1);
  let ghostTail = null;
  if (ghost) {
    legL.hip.visible = legR.hip.visible = false;
    ghostTail = new THREE.Group();
    ghostTail.position.y = hipY;
    rig.add(ghostTail);
    add(ghostTail, unitCone(), robeSideMat, 0, -0.34 * s, 0, torsoRX * 1.25, 0.72 * s, torsoRZ * 1.25, Math.PI);
    for (let i = 0; i < 3; i++) {
      ballLow(ghostTail, robeSideMat, (i - 1) * 0.09 * s, -0.68 * s - (i % 2) * 0.05 * s, 0, 0.055 * s);
    }
  }

  /* ---------------------------------------------------------- arms + wand */
  function makeArm(side) {
    const shoulder = new THREE.Group();
    shoulder.position.set(side * shoulderX, ty(shoulderY - 0.03 * s), 0);
    torso.add(shoulder);
    ball(shoulder, robeMat, 0, 0, 0, 0.085 * s * bw); // shoulder pad
    limb(shoulder, robeMat, upperArmLen, 0.068 * s * bw, 0.055 * s * bw);
    const elbow = new THREE.Group();
    elbow.position.y = -upperArmLen;
    shoulder.add(elbow);
    // flared robe sleeve over the forearm
    const flare = (def.id === 'snape' || def.id === 'voldemort' || def.id === 'dumbledore') ? 0.105 : 0.082;
    limb(elbow, robeMat, forearmLen * 0.82, 0.052 * s * bw, flare * s * bw);
    add(elbow, torusGeo(flare * s * bw * 0.96, 0.014 * s), accentMat, 0, -forearmLen * 0.82, 0, 1, 1, 1, Math.PI / 2);
    // hand
    const handY = -forearmLen - 0.02 * s;
    const fingerLen = def.id === 'voldemort' ? 1.5 : 1;
    ball(elbow, skinMat, 0, handY, 0.01 * s, 0.042 * s, 0.055 * s * fingerLen, 0.045 * s);
    return { shoulder, elbow, handY };
  }
  const armL = makeArm(-1);
  const armR = makeArm(1);

  // wand in the right hand, pivot at the grip
  const wand = new THREE.Group();
  wand.position.set(0, armR.handY, 0.03 * s);
  armR.elbow.add(wand);
  const wandLen = 0.34 * s;
  add(wand, taperedCyl(0.006 * s, 0.013 * s, wandLen, 8), M(wandColor, { rough: 0.6 }),
    0, wandLen / 2 - 0.05 * s, 0);
  add(wand, unitCyl(), M('#3a2a1c', { rough: 0.7 }), 0, -0.035 * s, 0, 0.016 * s, 0.09 * s, 0.016 * s); // handle
  const wandTipMat = new THREE.MeshStandardMaterial({
    color: C.accent, emissive: C.accent, emissiveIntensity: 0.6, roughness: 0.3,
    transparent: ghost, opacity: ghost ? 0.6 : 1,
  });
  const wandTip = add(wand, unitSphereLow(), wandTipMat, 0, wandLen - 0.05 * s, 0, 0.016 * s);
  wandTip.castShadow = false;
  if (def.id === 'dobby' || ghost) wand.visible = false; // part exists, not held

  /* ---------------------------------------------------------- head & face */
  const head = new THREE.Group();
  head.position.y = ty(neckY);
  torso.add(head);
  add(head, unitCyl(), skinMat, 0, 0.02 * s, 0, 0.05 * s * bw, 0.12 * s, 0.05 * s * bw); // neck
  const face = new THREE.Group();
  face.position.y = headCY - neckY;
  head.add(face);

  ball(face, skinMat, 0, 0, 0, headR * 0.92, headR * 1.05, headR * 0.96);            // skull
  ball(face, skinMat, 0, -headR * 0.55, headR * 0.18, headR * 0.68, headR * 0.62, headR * 0.7); // jaw/chin
  if (def.id === 'hagrid' || def.build === 'stocky') {
    ball(face, skinMat, -headR * 0.55, -headR * 0.35, headR * 0.45, headR * 0.42);   // cheeks
    ball(face, skinMat, headR * 0.55, -headR * 0.35, headR * 0.45, headR * 0.42);
  }

  // ears
  if (def.ears === 'huge') { // Dobby
    for (const side of [-1, 1]) {
      const ear = add(face, unitCone(), skinMat, side * headR * 1.55, headR * 0.25, 0,
        headR * 0.55, headR * 2.5, headR * 0.22, 0, 0, side * -1.85);
      ear.rotation.x = 0.15;
      add(face, unitCone(), M('#d9a0a8', { rough: 0.7 }), side * headR * 1.5, headR * 0.22, headR * 0.14,
        headR * 0.34, headR * 1.9, headR * 0.1, 0, 0, side * -1.85);
    }
  } else {
    ball(face, skinMat, -headR * 0.92, -headR * 0.05, 0, headR * 0.16, headR * 0.26, headR * 0.2);
    ball(face, skinMat, headR * 0.92, -headR * 0.05, 0, headR * 0.16, headR * 0.26, headR * 0.2);
  }

  // eyes
  const eyeColor = EYE_COLORS[def.id] || '#4a3220';
  const eyeScale = def.id === 'dobby' ? 1.9 : def.id === 'luna' ? 1.25 : 1;
  function makeEye(side) {
    const eye = new THREE.Group();
    eye.position.set(side * headR * 0.36, headR * 0.08, headR * 0.84);
    face.add(eye);
    ballLow(eye, M('#f4f1ea', { rough: 0.35 }), 0, 0, 0,
      headR * 0.17 * eyeScale, headR * 0.2 * eyeScale, headR * 0.1);
    ballLow(eye, M(eyeColor, { rough: 0.3, emissive: def.id === 'voldemort' ? '#c01818' : null, ei: 0.7 }),
      0, 0, headR * 0.075, headR * 0.095 * eyeScale, headR * 0.12 * eyeScale, headR * 0.05);
    ballLow(eye, M('#0c0a08', { rough: 0.25 }), 0, 0, headR * 0.11,
      headR * 0.045 * eyeScale, headR * 0.06 * eyeScale, headR * 0.03);
    ballLow(eye, M('#ffffff', { emissive: '#ffffff', ei: 0.8 }), headR * 0.04, headR * 0.05, headR * 0.12, headR * 0.025);
    return eye;
  }
  const eyeL = makeEye(-1);
  const eyeR = makeEye(1);

  // brows
  const browTilt = { snape: 0.55, voldemort: 0.4, bellatrix: 0.45, draco: 0.3, mcgonagall: 0.25, luna: -0.15, peeves: 0.35 }[def.id] ?? 0.08;
  if (def.hairStyle !== 'bald' || def.id === 'peeves') {
    for (const side of [-1, 1]) {
      box(face, hairMat, side * headR * 0.37, headR * 0.38, headR * 0.86,
        headR * 0.42, headR * 0.09, headR * 0.08, 0, side * -0.15, side * browTilt);
    }
  }

  // nose
  if (def.nose === 'slit') { // Voldemort
    ballLow(face, M('#8a8578'), -headR * 0.09, -headR * 0.18, headR * 0.94, headR * 0.05, headR * 0.1, headR * 0.04);
    ballLow(face, M('#8a8578'), headR * 0.09, -headR * 0.18, headR * 0.94, headR * 0.05, headR * 0.1, headR * 0.04);
  } else if (def.nose === 'long') { // Dobby
    add(face, unitCone(), skinMat, 0, -headR * 0.22, headR * 1.25, headR * 0.22, headR * 1.15, headR * 0.22, Math.PI / 2 + 0.25);
  } else {
    const noseSize = def.id === 'snape' ? 1.45 : def.id === 'hagrid' ? 1.25 : 1;
    ball(face, skinMat, 0, -headR * 0.16, headR * 0.92, headR * 0.16 * noseSize, headR * 0.26 * noseSize, headR * 0.2 * noseSize);
    ballLow(face, skinMat, 0, -headR * 0.34, headR * 0.9, headR * 0.2 * noseSize, headR * 0.1, headR * 0.14);
  }

  // mouth
  const mouthMat = M(def.id === 'voldemort' ? '#7a6a62' : '#9a5a52', { rough: 0.7 });
  if (def.id === 'peeves') { // wide grin with teeth
    add(face, torusGeo(headR * 0.42, headR * 0.07, Math.PI), mouthMat, 0, -headR * 0.42, headR * 0.82, 1, 0.8, 1, 0, 0, Math.PI);
    box(face, M('#f4f1ea'), 0, -headR * 0.5, headR * 0.86, headR * 0.55, headR * 0.16, headR * 0.06);
  } else if (['snape', 'mcgonagall', 'voldemort', 'draco'].includes(def.id)) { // thin line
    box(face, mouthMat, 0, -headR * 0.52, headR * 0.88, headR * (def.id === 'voldemort' ? 0.55 : 0.4), headR * 0.055, headR * 0.05);
  } else {
    add(face, torusGeo(headR * 0.3, headR * 0.055, Math.PI), mouthMat, 0, -headR * 0.44, headR * 0.84, 1, 0.75, 1, 0, 0, Math.PI);
  }

  // blush + freckles
  if (FEMALE.has(def.id) || def.id === 'harry') {
    const blush = M('#e89a8a', { opacity: 0.35, rough: 1 });
    ballLow(face, blush, -headR * 0.55, -headR * 0.32, headR * 0.72, headR * 0.2, headR * 0.13, headR * 0.08);
    ballLow(face, blush, headR * 0.55, -headR * 0.32, headR * 0.72, headR * 0.2, headR * 0.13, headR * 0.08);
  }
  if (['ron', 'ginny', 'fred', 'george'].includes(def.id)) {
    const freckle = M('#a86a42', { rough: 1 });
    for (let i = 0; i < 9; i++) {
      const fx = (rnd() - 0.5) * headR * 1.1;
      ballLow(face, freckle, fx, -headR * (0.28 + rnd() * 0.18), headR * (0.88 - Math.abs(fx) * 0.25), headR * 0.028);
    }
  }

  // Harry's lightning scar
  if (def.scar) {
    const scarMat = M('#8a4a3a', { emissive: '#5e2a1e', ei: 0.35, rough: 0.8 });
    const sx = headR * 0.34, sy = headR * 0.72, sz = headR * 0.88;
    box(face, scarMat, sx, sy, sz, headR * 0.07, headR * 0.34, headR * 0.03, -0.15, 0, 0.5);
    box(face, scarMat, sx - headR * 0.1, sy - headR * 0.2, sz + headR * 0.02, headR * 0.07, headR * 0.3, headR * 0.03, -0.15, 0, -0.45);
    box(face, scarMat, sx - headR * 0.02, sy - headR * 0.42, sz + headR * 0.03, headR * 0.07, headR * 0.26, headR * 0.03, -0.15, 0, 0.5);
  }

  // glasses
  if (def.glasses) {
    const frameMat = M(def.id === 'dumbledore' ? '#c9a227' : '#1c1a1e', { metal: 0.5, rough: 0.4 });
    const halfMoon = def.id === 'dumbledore';
    for (const side of [-1, 1]) {
      add(face, torusGeo(headR * 0.27, headR * 0.035, halfMoon ? Math.PI : Math.PI * 2), frameMat,
        side * headR * 0.37, headR * 0.06, headR * 0.95, 1, def.id === 'mcgonagall' ? 0.82 : 1, 1,
        0, 0, halfMoon ? Math.PI : 0);
      box(face, frameMat, side * headR * 0.78, headR * 0.14, headR * 0.45, headR * 0.05, headR * 0.05, headR * 0.95, 0, side * 0.18);
    }
    box(face, frameMat, 0, headR * 0.16, headR * 0.95, headR * 0.24, headR * 0.05, headR * 0.05);
  }

  /* ---------------------------------------------------------- hair */
  const hairCap = (thetaLen, scaleMul = 1.06, tilt = -0.38, yOff = 0.1) => {
    const m = add(face, sphereCap(thetaLen), hairMat, 0, headR * yOff, -headR * 0.06,
      headR * 0.98 * scaleMul, headR * 1.1 * scaleMul, headR * 1.0 * scaleMul, tilt);
    m.material = ghost ? hairMat : material(C.hair, { rough: 0.92, side: THREE.DoubleSide });
    return m;
  };
  const strand = (x, y, z, w, len, rz = 0, rx = 0) =>
    box(face, hairMat, x, y, z, w, len, w * 0.55, rx, 0, rz);

  switch (def.hairStyle) {
    case 'messy': { // Harry
      hairCap(1.85, 1.08);
      for (let i = 0; i < 9; i++) {
        const a = rnd() * Math.PI * 2, r = headR * (0.25 + rnd() * 0.55);
        add(face, unitCone(), hairMat, Math.cos(a) * r, headR * (0.95 + rnd() * 0.25), Math.sin(a) * r - headR * 0.1,
          headR * 0.2, headR * (0.5 + rnd() * 0.45), headR * 0.2, (rnd() - 0.5) * 1.1, 0, (rnd() - 0.5) * 1.1);
      }
      strand(-headR * 0.5, headR * 0.62, headR * 0.72, headR * 0.3, headR * 0.55, 0.25, 0.2); // fringe tufts
      strand(headR * 0.45, headR * 0.66, headR * 0.7, headR * 0.28, headR * 0.5, -0.2, 0.2);
      break;
    }
    case 'short': {
      hairCap(1.7, 1.05);
      if (def.id === 'ron' || def.id === 'fred' || def.id === 'george') {
        strand(0, headR * 0.78, headR * 0.68, headR * 0.85, headR * 0.4, 0.06, 0.35); // fringe sweep
      }
      break;
    }
    case 'bushy': { // Hermione: big volume all round
      hairCap(2.15, 1.3, -0.25, 0.05);
      for (let i = 0; i < 10; i++) {
        const a = (i / 10) * Math.PI * 2;
        if (Math.sin(a) > 0.75) continue; // keep the face clear
        ballLow(face, hairMat, Math.cos(a) * headR * 1.02, -headR * (0.15 + rnd() * 0.75),
          Math.sin(a) * headR * 0.95, headR * (0.42 + rnd() * 0.2));
      }
      box(face, hairMat, 0, -headR * 1.15, -headR * 0.72, headR * 1.7, headR * 1.9, headR * 0.6, 0.12); // back mass
      break;
    }
    case 'slick': { // Draco: swept straight back
      hairCap(1.55, 1.03, -0.62, 0.14);
      box(face, hairMat, 0, headR * 0.55, -headR * 0.72, headR * 1.25, headR * 0.85, headR * 0.5, 0.45);
      strand(-headR * 0.82, -headR * 0.1, headR * 0.25, headR * 0.22, headR * 0.7);
      strand(headR * 0.82, -headR * 0.1, headR * 0.25, headR * 0.22, headR * 0.7);
      break;
    }
    case 'long': { // Luna / Ginny / Sirius / Dumbledore
      hairCap(1.9, 1.08);
      const backLen = def.id === 'dumbledore' ? headR * 4.6 : headR * 3.4;
      box(face, hairMat, 0, -backLen / 2 + headR * 0.4, -headR * 0.82, headR * 1.55, backLen, headR * 0.45, 0.06);
      strand(-headR * 0.88, -headR * 1.15, headR * 0.3, headR * 0.34, headR * 2.5, 0.05);
      strand(headR * 0.88, -headR * 1.15, headR * 0.3, headR * 0.34, headR * 2.5, -0.05);
      if (def.id === 'luna') { // radish earrings
        ballLow(face, M('#c94a6e'), -headR * 0.95, -headR * 0.55, headR * 0.15, headR * 0.13);
        ballLow(face, M('#c94a6e'), headR * 0.95, -headR * 0.55, headR * 0.15, headR * 0.13);
      }
      break;
    }
    case 'bun': { // McGonagall
      hairCap(1.6, 1.04, -0.45, 0.12);
      ball(face, hairMat, 0, headR * 0.78, -headR * 0.78, headR * 0.48);
      add(face, torusGeo(headR * 0.4, headR * 0.07), accentMat, 0, headR * 0.78, -headR * 0.82, 1, 1, 1, 0.5);
      break;
    }
    case 'curtains': { // Snape: greasy curtains framing the face
      hairCap(1.8, 1.05, -0.3, 0.1);
      strand(-headR * 0.86, -headR * 0.85, headR * 0.42, headR * 0.42, headR * 2.3, 0.04);
      strand(headR * 0.86, -headR * 0.85, headR * 0.42, headR * 0.42, headR * 2.3, -0.04);
      box(face, hairMat, 0, -headR * 0.9, -headR * 0.8, headR * 1.5, headR * 2.4, headR * 0.4, 0.05);
      strand(0, headR * 0.82, headR * 0.6, headR * 0.9, headR * 0.45, 0, 0.3); // centre-part fringe
      break;
    }
    case 'wild': { // Hagrid / Bellatrix: untamed mane
      hairCap(2.2, 1.32, -0.2, 0.02);
      for (let i = 0; i < 12; i++) {
        const a = (i / 12) * Math.PI * 2;
        if (Math.sin(a) > 0.8) continue;
        const len = headR * (1.1 + rnd() * 1.3);
        add(face, unitCone(), hairMat, Math.cos(a) * headR * 1.05, -len / 2 + headR * 0.35,
          Math.sin(a) * headR * 0.95, headR * 0.34, len, headR * 0.34, Math.PI + (rnd() - 0.5) * 0.5, 0, (rnd() - 0.5) * 0.5);
      }
      box(face, hairMat, 0, -headR * 1.3, -headR * 0.85, headR * 1.9, headR * 2.6, headR * 0.65, 0.1);
      break;
    }
    case 'wig': { // Nick: powdered curls
      hairCap(1.75, 1.1, -0.35, 0.1);
      for (const side of [-1, 1]) {
        for (let i = 0; i < 3; i++) {
          ballLow(face, hairMat, side * headR * 0.95, headR * (0.25 - i * 0.42), -headR * 0.1, headR * 0.3);
        }
      }
      break;
    }
    case 'bald':
    default:
      if (def.id === 'dobby') { // a few wisps
        for (let i = 0; i < 3; i++) {
          add(face, unitCone(), M('#8a7a68'), (i - 1) * headR * 0.3, headR * 1.12, -headR * 0.1,
            headR * 0.05, headR * 0.5, headR * 0.05, (rnd() - 0.5) * 0.8, 0, (rnd() - 0.5) * 0.8);
        }
      }
      break;
  }

  /* ---------------------------------------------------------- beard */
  if (def.beard) {
    if (def.beardStyle === 'long') { // Dumbledore: to the waist, tucked in belt
      ball(face, hairMat, 0, -headR * 0.75, headR * 0.55, headR * 0.85, headR * 0.8, headR * 0.6);
      add(face, unitCone(), hairMat, 0, -headR * 2.6, headR * 0.95, headR * 0.95, headR * 4.4, headR * 0.5, Math.PI - 0.1);
      ball(face, hairMat, -headR * 0.32, -headR * 0.5, headR * 0.88, headR * 0.36, headR * 0.16, headR * 0.18); // moustache
      ball(face, hairMat, headR * 0.32, -headR * 0.5, headR * 0.88, headR * 0.36, headR * 0.16, headR * 0.18);
    } else if (def.beardStyle === 'big') { // Hagrid: hides most of the face
      ball(face, hairMat, 0, -headR * 1.0, headR * 0.42, headR * 1.25, headR * 1.15, headR * 0.8);
      add(face, unitCone(), hairMat, 0, -headR * 2.1, headR * 0.75, headR * 1.2, headR * 2.4, headR * 0.8, Math.PI - 0.08);
      ball(face, hairMat, -headR * 0.4, -headR * 0.42, headR * 0.95, headR * 0.45, headR * 0.2, headR * 0.22);
      ball(face, hairMat, headR * 0.4, -headR * 0.42, headR * 0.95, headR * 0.45, headR * 0.2, headR * 0.22);
    } else if (def.beardStyle === 'goatee') { // Nick
      add(face, unitCone(), hairMat, 0, -headR * 1.05, headR * 0.62, headR * 0.4, headR * 0.95, headR * 0.3, Math.PI - 0.15);
      ball(face, hairMat, -headR * 0.3, -headR * 0.48, headR * 0.86, headR * 0.34, headR * 0.13, headR * 0.16);
      ball(face, hairMat, headR * 0.3, -headR * 0.48, headR * 0.86, headR * 0.34, headR * 0.13, headR * 0.16);
    } else { // short beard / stubble (Sirius, Lupin)
      const stubble = def.id === 'lupin' ? M('#8a7a68', { rough: 1 }) : hairMat;
      ball(face, stubble, 0, -headR * 0.68, headR * 0.42, headR * 0.8, headR * 0.72, headR * 0.72);
      ball(face, skinMat, 0, -headR * 0.5, headR * 0.72, headR * 0.42, headR * 0.3, headR * 0.4); // mouth window
      if (def.id === 'lupin') { // facial scars
        box(face, M('#c9a0a0'), -headR * 0.45, -headR * 0.1, headR * 0.82, headR * 0.05, headR * 0.55, headR * 0.03, 0, 0, 0.4);
        box(face, M('#c9a0a0'), headR * 0.5, headR * 0.25, headR * 0.8, headR * 0.05, headR * 0.4, headR * 0.03, 0, 0, -0.5);
      }
    }
  }

  /* ---------------------------------------------------------- hats */
  let hatTop = headCY + headR * 1.15;
  if (def.hat === 'pointed') {
    const hatMat = M(def.id === 'mcgonagall' ? '#14532d' : '#3b2a5e', { rough: 0.9, side: THREE.DoubleSide });
    const hat = new THREE.Group();
    hat.position.set(0, headR * 0.82, -headR * 0.08);
    hat.rotation.z = def.id === 'dumbledore' ? 0.1 : 0.04;
    face.add(hat);
    add(hat, unitCyl(), hatMat, 0, 0, 0, headR * 1.95, 0.025 * s, headR * 1.95);       // brim
    add(hat, taperedCyl(headR * 0.32, headR * 1.02, headR * 2.6, 16, true), hatMat, 0, headR * 1.3, 0);
    add(hat, unitCone(), hatMat, headR * 0.42, headR * 2.85, 0, headR * 0.34, headR * 1.15, headR * 0.34, 0, 0, -0.75); // bent tip
    add(hat, torusGeo(headR * 1.0, headR * 0.12), accentMat, 0, headR * 0.22, 0, 1, 1, 1, Math.PI / 2); // hat band
    if (def.id === 'dumbledore') ballLow(hat, M('#d3a625', { metal: 0.7, rough: 0.3 }), 0, headR * 0.22, headR * 1.05, headR * 0.16);
    hatTop = headCY + headR * 3.6;
  } else if (def.hat === 'jester') { // Peeves
    const hat = new THREE.Group();
    hat.position.y = headR * 0.8;
    face.add(hat);
    const jesterMats = [M('#c01818'), M('#d3a625'), M('#2a623d')];
    add(hat, taperedCyl(headR * 0.85, headR * 1.05, headR * 0.55, 14, true), M('#5e2a6e', { side: THREE.DoubleSide }), 0, headR * 0.2, 0);
    [[-1, 0.3], [1, 0.3], [0, -1]].forEach(([dx, dz], i) => {
      const tipX = dx * headR * 1.25, tipZ = dz * headR * 1.05;
      add(hat, unitCone(), jesterMats[i], dx * headR * 0.6, headR * 0.75, dz * headR * 0.5,
        headR * 0.42, headR * 1.5, headR * 0.42, dz * 0.9, 0, dx * -0.95);
      ballLow(hat, M('#d3a625', { metal: 0.8, rough: 0.25 }), tipX, headR * 0.55, tipZ, headR * 0.17); // bell
    });
    hatTop = headCY + headR * 2.2;
  }

  root.userData.def = def;
  root.userData.parts = {
    body, rig, torso, torsoMeshes, head, face, eyeL, eyeR,
    armL: armL.shoulder, armR: armR.shoulder,
    elbowL: armL.elbow, elbowR: armR.elbow,
    legL: legL.hip, legR: legR.hip, kneeL: legL.knee, kneeR: legR.knee,
    cloak, wand, wandTip, ghostTail,
  };
  root.userData.dims = { s, hipY, waistY, shoulderY, neckY, headR, thighLen, shinLen, hatTop };
  root.userData.anim = {
    phase: rnd() * Math.PI * 2, time: rnd() * 10, mode: 'idle',
    pose: {}, bodyY: 0, blinkOffset: rnd() * 3.7,
  };
  for (let i = 0; i < 24; i++) animateCharacter(root, { mode: 'idle', speed: 0 }, i / 60, 1 / 60); // settle into idle
  return root;
}

/* --------------------------------------------------------------- animation */

// Joint sign conventions: arm/leg rotation.x negative swings the limb forward,
// elbow negative bends the forearm forward, knee positive bends the shin back,
// torso/body rotation.x positive leans/pitches forward, cloak positive flares back.
export function animateCharacter(model, state = {}, t = 0, dt = 1 / 60) {
  const P = model.userData.parts;
  const D = model.userData.dims;
  const A = model.userData.anim;
  if (!P || !A) return;
  const mode = state.mode || 'idle';
  const speed = state.speed ?? (mode === 'run' ? 3.2 : mode === 'walk' ? 1.4 : 0);
  const step = clamp(dt, 0, 0.05);
  A.time += step;
  const time = t || A.time;
  const s = D.s;

  // advance the locomotion cycle by distance-ish, so stride matches speed
  if (mode === 'walk' || mode === 'run') A.phase += step * (3.4 + speed * 2.1);
  else if (mode === 'swim') A.phase += step * 5.2;
  else if (mode === 'duel' || mode === 'celebrate') A.phase += step * 6.5;
  else A.phase += step * 2.2;
  const ph = A.phase;
  const sin = Math.sin(ph), cos = Math.cos(ph);
  const breathe = Math.sin(time * (mode === 'sleep' ? 0.9 : 1.7) + A.blinkOffset);

  // target pose: [rotX, rotY, rotZ] per joint, plus body height offset
  const T = {
    body: [0, 0, 0], torso: [0.02, 0, 0], head: [0, 0, model.userData.def.id === 'nick' ? 0.09 : 0],
    armL: [0, 0, -0.13], armR: [0, 0, 0.13],
    elbowL: [-0.22, 0, 0], elbowR: [-0.22, 0, 0],
    legL: [0, 0, -0.03], legR: [0, 0, 0.03],
    kneeL: [0.05, 0, 0], kneeR: [0.05, 0, 0],
    cloak: [0.04, 0, 0], wand: [1.15, 0, 0.12],
  };
  let bodyY = 0;
  let wandGlow = 0.55;

  switch (mode) {
    case 'walk':
    case 'run': {
      const run = mode === 'run';
      const amp = run ? 0.95 : clamp(0.35 + speed * 0.28, 0.4, 0.75);
      T.legL[0] = -sin * amp;
      T.legR[0] = sin * amp;
      T.kneeL[0] = 0.12 + Math.max(0, -cos) * (run ? 1.25 : 0.75);
      T.kneeR[0] = 0.12 + Math.max(0, cos) * (run ? 1.25 : 0.75);
      T.armL[0] = sin * amp * 0.75;
      T.armR[0] = -sin * amp * 0.75;
      T.elbowL[0] = run ? -1.05 - sin * 0.25 : -0.4 - Math.max(0, sin) * 0.3;
      T.elbowR[0] = run ? -1.05 + sin * 0.25 : -0.4 - Math.max(0, -sin) * 0.3;
      T.torso[0] = run ? 0.24 : 0.07;
      T.torso[1] = sin * 0.09;
      T.head[0] = run ? -0.14 : 0.02;
      T.cloak[0] = (run ? 0.55 : 0.16) + Math.abs(cos) * 0.1;
      T.cloak[2] = sin * 0.07;
      bodyY = Math.abs(Math.cos(ph)) * (run ? 0.075 : 0.035) * s;
      break;
    }
    case 'cast': {
      const flourish = Math.sin(time * 7.5);
      T.armR = [-2.35 + flourish * 0.28, 0, 0.35 + Math.cos(time * 7.5) * 0.22];
      T.elbowR = [-0.35 + flourish * 0.3, 0, 0];
      T.armL = [0.55, 0, -0.55];
      T.elbowL = [-0.5, 0, 0];
      T.torso = [0.1, -0.32 + flourish * 0.08, 0];
      T.head = [-0.18, -0.15, 0];
      T.legL = [-0.28, 0, -0.14];
      T.legR = [0.34, 0, 0.14];
      T.kneeL = [0.4, 0, 0]; T.kneeR = [0.25, 0, 0];
      T.cloak = [0.3 + flourish * 0.08, 0, 0.1];
      T.wand = [0.5 + flourish * 0.5, 0, Math.cos(time * 7.5) * 0.6];
      bodyY = -0.045 * s + Math.abs(flourish) * 0.02 * s;
      wandGlow = 2.4 + flourish * 1.1;
      break;
    }
    case 'duel': {
      const bounce = Math.abs(Math.sin(ph));
      T.armR = [-1.45 + Math.sin(ph * 0.5) * 0.18, 0, 0.12];
      T.elbowR = [-0.28 + Math.max(0, Math.sin(ph * 0.5)) * 0.4, 0, 0];
      T.armL = [-0.7, 0, -0.65];
      T.elbowL = [-1.15, 0, 0];
      T.torso = [0.16, -0.38, 0];
      T.head = [-0.05, 0.3, 0];
      T.legL = [-0.42, 0, -0.2];
      T.legR = [0.42, 0, 0.2];
      T.kneeL = [0.55, 0, 0]; T.kneeR = [0.55, 0, 0];
      T.cloak = [0.35, 0, sin * 0.08];
      T.wand = [0.75, 0, Math.sin(ph * 0.5) * 0.25];
      bodyY = (-0.09 + bounce * 0.035) * s;
      wandGlow = 1.7 + Math.sin(ph * 0.5) * 0.7;
      break;
    }
    case 'sit': {
      T.legL = [-1.48, 0, -0.09];
      T.legR = [-1.48, 0, 0.09];
      T.kneeL = [1.48, 0, 0]; T.kneeR = [1.48, 0, 0];
      T.armL = [-0.42, 0, -0.2];
      T.armR = [-0.42, 0, 0.2];
      T.elbowL = [-0.55, 0, 0]; T.elbowR = [-0.55, 0, 0];
      T.torso = [0.1 + breathe * 0.015, 0, 0];
      T.head = [0.12 + Math.sin(time * 0.4 + A.blinkOffset) * 0.08, Math.sin(time * 0.3) * 0.25, 0];
      T.cloak = [0.28, 0, 0];
      bodyY = (D.shinLen + 0.07 * s) - D.hipY; // hips drop to chair height
      break;
    }
    case 'fly': { // seated broom pose, pitched forward
      T.body = [0.82 + Math.sin(time * 2.1) * 0.05, 0, Math.sin(time * 1.3) * 0.07];
      T.legL = [-0.85, 0, -0.34];
      T.legR = [-0.85, 0, 0.34];
      T.kneeL = [1.25, 0, 0]; T.kneeR = [1.25, 0, 0];
      T.armL = [-1.0, 0, -0.28];
      T.armR = [-1.0, 0, 0.28];
      T.elbowL = [-0.35, 0, 0]; T.elbowR = [-0.35, 0, 0];
      T.torso = [0.22, 0, 0];
      T.head = [-0.78, Math.sin(time * 0.7) * 0.2, 0];
      T.cloak = [1.05 + Math.sin(time * 9) * 0.14, 0, Math.sin(time * 7.3) * 0.12];
      T.wand = [1.5, 0, 0];
      bodyY = 0.5 * s + Math.sin(time * 2.1) * 0.05 * s;
      break;
    }
    case 'swim': {
      T.body = [1.32, 0, Math.sin(ph) * 0.12];
      T.armL = [-Math.PI + ph % (Math.PI * 2), 0, -0.35];
      T.armR = [-Math.PI + ((ph + Math.PI) % (Math.PI * 2)), 0, 0.35];
      T.elbowL = [-0.5 + Math.sin(ph) * 0.4, 0, 0];
      T.elbowR = [-0.5 - Math.sin(ph) * 0.4, 0, 0];
      T.legL = [Math.sin(ph * 2) * 0.4, 0, -0.06];
      T.legR = [-Math.sin(ph * 2) * 0.4, 0, 0.06];
      T.kneeL = [0.3 + Math.max(0, Math.cos(ph * 2)) * 0.4, 0, 0];
      T.kneeR = [0.3 + Math.max(0, -Math.cos(ph * 2)) * 0.4, 0, 0];
      T.head = [-1.05, Math.sin(ph) * 0.35, 0];
      T.cloak = [0.5 + Math.sin(ph * 2) * 0.15, 0, 0];
      bodyY = 0.34 * s + Math.sin(ph) * 0.04 * s;
      break;
    }
    case 'sleep': {
      T.body = [-1.48, 0, 0.04];
      T.armL = [-0.25, 0, -0.4];
      T.armR = [-0.55, 0, 0.45];
      T.elbowL = [-0.7, 0, 0]; T.elbowR = [-1.0, 0, 0];
      T.legL = [-0.06, 0, -0.05];
      T.legR = [0.1, 0, 0.08];
      T.kneeL = [0.12, 0, 0]; T.kneeR = [0.3, 0, 0];
      T.head = [0.08, 0.35, 0.12];
      T.cloak = [0.06, 0, 0];
      bodyY = 0.26 * s - D.hipY;
      break;
    }
    case 'hurt': {
      const shake = Math.sin(time * 34) * 0.05;
      T.body = [-0.22 + shake, 0, shake * 1.6];
      T.torso = [-0.18, 0.25, 0.12];
      T.head = [0.42, 0, 0.18];
      T.armL = [-1.7 + shake * 3, 0, -0.85];
      T.armR = [-1.25 - shake * 3, 0, 0.95];
      T.elbowL = [-0.9, 0, 0]; T.elbowR = [-0.6, 0, 0];
      T.legL = [-0.3, 0, -0.16];
      T.legR = [0.38, 0, 0.18];
      T.kneeL = [0.45, 0, 0]; T.kneeR = [0.35, 0, 0];
      T.cloak = [0.45, 0, 0.15];
      bodyY = -0.07 * s;
      wandGlow = 1.2;
      break;
    }
    case 'celebrate': {
      const jump = Math.abs(Math.sin(ph));
      T.armL = [-2.85 + Math.sin(ph * 2) * 0.3, 0, -0.45];
      T.armR = [-2.85 - Math.sin(ph * 2) * 0.3, 0, 0.45];
      T.elbowL = [-0.35 + Math.cos(ph * 2) * 0.3, 0, 0];
      T.elbowR = [-0.35 - Math.cos(ph * 2) * 0.3, 0, 0];
      T.legL = [-jump * 0.35, 0, -0.14];
      T.legR = [jump * 0.3, 0, 0.14];
      T.kneeL = [0.25 + jump * 0.5, 0, 0];
      T.kneeR = [0.25 + (1 - jump) * 0.5, 0, 0];
      T.torso = [-0.08, Math.sin(ph) * 0.22, 0];
      T.head = [-0.32, 0, Math.sin(ph) * 0.1];
      T.cloak = [0.4 + jump * 0.25, 0, Math.sin(ph) * 0.14];
      T.wand = [0.4, 0, Math.sin(ph * 2) * 0.5];
      bodyY = jump * 0.16 * s;
      wandGlow = 1.9 + jump;
      break;
    }
    case 'idle':
    default: {
      const sway = Math.sin(time * 0.9 + A.blinkOffset);
      T.armL = [sway * 0.06, 0, -0.13 - breathe * 0.02];
      T.armR = [-sway * 0.06, 0, 0.13 + breathe * 0.02];
      T.elbowL = [-0.24 - breathe * 0.04, 0, 0];
      T.elbowR = [-0.24 - breathe * 0.04, 0, 0];
      T.torso = [0.02 + breathe * 0.018, sway * 0.04, sway * 0.015];
      T.head = [Math.sin(time * 0.55 + A.blinkOffset) * 0.07,
        Math.sin(time * 0.32 + A.blinkOffset * 2) * 0.38,
        (model.userData.def.id === 'nick' ? 0.09 : 0) + Math.sin(time * 0.45) * 0.03];
      T.legL = [0, 0, -0.035];
      T.legR = [0.04, 0, 0.05];
      T.kneeL = [0.04, 0, 0]; T.kneeR = [0.09, 0, 0];
      T.cloak = [0.05 + Math.sin(time * 1.25 + A.blinkOffset) * 0.045, 0, sway * 0.035];
      bodyY = breathe * 0.006 * s;
      break;
    }
  }

  // damp every joint toward its target (fast for locomotion, soft otherwise)
  const rate = (mode === 'walk' || mode === 'run' || mode === 'swim') ? 26 : 11;
  const k = 1 - Math.exp(-rate * Math.max(step, 0.001));
  const joints = {
    body: P.body, torso: P.torso, head: P.head,
    armL: P.armL, armR: P.armR, elbowL: P.elbowL, elbowR: P.elbowR,
    legL: P.legL, legR: P.legR, kneeL: P.kneeL, kneeR: P.kneeR,
    cloak: P.cloak, wand: P.wand,
  };
  for (const name of Object.keys(joints)) {
    const obj = joints[name];
    const cur = A.pose[name] || (A.pose[name] = [obj.rotation.x, obj.rotation.y, obj.rotation.z]);
    const tgt = T[name];
    for (let i = 0; i < 3; i++) {
      // swim arms rotate continuously: take the short way round
      cur[i] = (mode === 'swim' && (name === 'armL' || name === 'armR') && i === 0)
        ? angleLerp(cur[i], tgt[i], Math.min(1, k * 1.6))
        : lerp(cur[i], tgt[i], k);
    }
    obj.rotation.set(cur[0], cur[1], cur[2]);
  }
  A.bodyY = lerp(A.bodyY, bodyY, 1 - Math.exp(-14 * Math.max(step, 0.001)));
  P.body.position.y = D.hipY + A.bodyY;

  // breathing chest + ghost-tail / cloak secondary motion
  const chest = 1 + breathe * (mode === 'sleep' ? 0.035 : 0.02);
  P.torsoMeshes.scale.set(chest, 1, chest);
  if (P.ghostTail) {
    P.ghostTail.rotation.x = Math.sin(time * 2.2 + A.blinkOffset) * 0.12;
    P.ghostTail.rotation.z = Math.cos(time * 1.8 + A.blinkOffset) * 0.1;
  }

  // blinking (eyes shut while sleeping)
  let eyeY = 1;
  if (mode === 'sleep') eyeY = 0.08;
  else {
    const cyc = (time + A.blinkOffset) % 3.7;
    if (cyc < 0.14) eyeY = 0.12 + Math.abs(cyc - 0.07) / 0.07 * 0.88;
  }
  P.eyeL.scale.y = eyeY;
  P.eyeR.scale.y = eyeY;

  // wand-tip glow
  if (P.wandTip) {
    const pulse = 1 + Math.max(0, wandGlow - 0.55) * 0.55;
    P.wandTip.scale.setScalar(0.016 * s * pulse);
    P.wandTip.material.emissiveIntensity = wandGlow;
  }
  A.mode = mode;
}

/* ------------------------------------------------------------- name labels */

export function createNameLabel(def) {
  const house = HOUSES[def.house] || HOUSES.none;
  const tex = makeCanvas(512, 128, (ctx, w, h) => {
    ctx.clearRect(0, 0, w, h);
    const r = 34, x = 6, y = 14, bw2 = w - 12, bh = h - 28;
    ctx.beginPath();
    ctx.roundRect(x, y, bw2, bh, r);
    ctx.fillStyle = 'rgba(12,12,20,0.72)';
    ctx.fill();
    ctx.lineWidth = 5;
    ctx.strokeStyle = house.colors.secondary;
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(52, h / 2, 17, 0, Math.PI * 2);
    ctx.fillStyle = house.colors.primary;
    ctx.fill();
    ctx.lineWidth = 4;
    ctx.strokeStyle = house.colors.secondary;
    ctx.stroke();
    ctx.textAlign = 'center';
    ctx.fillStyle = '#ffffff';
    let fontSize = 46;
    ctx.font = `bold ${fontSize}px Georgia, serif`;
    while (ctx.measureText(def.name).width > w - 150 && fontSize > 24) {
      fontSize -= 2;
      ctx.font = `bold ${fontSize}px Georgia, serif`;
    }
    ctx.fillText(def.name, w / 2 + 26, h / 2 + fontSize * 0.36);
  });
  const mat = new THREE.SpriteMaterial({
    map: tex, transparent: true, depthWrite: false,
  });
  const sprite = new THREE.Sprite(mat);
  const scale = clamp((def.height || 1.7) / 1.7, 0.8, 1.3);
  sprite.scale.set(1.75 * scale, 0.4375 * scale, 1);
  sprite.name = `label-${def.id}`;
  return sprite;
}

/* -------------------------------------------------------------- NPC manager */

function schedulePlace(def, hour) {
  for (const entry of def.schedule || []) {
    if (entry.to > entry.from) {
      if (hour >= entry.from && hour < entry.to) return entry.place;
    } else if (hour >= entry.from || hour < entry.to) return entry.place;
  }
  return def.schedule?.[0]?.place || 'courtyard';
}

export class NPCManager {
  /**
   * @param {THREE.Scene} scene
   * @param {object} [world] optional; if it exposes getGroundHeight(x,z)
   *   (or groundHeightAt / heightAt) NPCs follow the terrain.
   */
  constructor(scene, world = null) {
    this.scene = scene;
    this.world = world;
    this.npcs = new Map();       // id -> npc record
    this.playerId = null;
    this.placePositions = {};
  }

  groundY(x, z, fallback = 0) {
    const w = this.world;
    const fn = w && (w.getGroundHeight || w.groundHeightAt || w.getHeightAt || w.heightAt);
    if (typeof fn === 'function') {
      const y = fn.call(w, x, z);
      if (Number.isFinite(y)) return y;
    }
    return fallback;
  }

  /**
   * Create an NPC model for every character (so setPlayerCharacter can hide
   * whichever one the player picks, and switching characters just works).
   * @param {Object<string, THREE.Vector3>} placePositions
   */
  spawnAll(placePositions = {}) {
    this.placePositions = placePositions;
    const perPlace = new Map();
    for (const def of CHARACTERS) {
      if (this.npcs.has(def.id)) continue;
      const model = createCharacterModel(def);
      const label = createNameLabel(def);
      label.position.y = model.userData.dims.hatTop + 0.34;
      model.add(label);

      const place = schedulePlace(def, 10);
      const centre = this.placeVec(place) || new THREE.Vector3();
      const idx = perPlace.get(place) || 0;
      perPlace.set(place, idx + 1);
      const angle = idx * 2.39996 + hashCode(def.id) * 1.5;   // golden-angle spread
      const radius = 1.1 + (idx % 4) * 0.85;
      const offset = new THREE.Vector3(Math.cos(angle) * radius, 0, Math.sin(angle) * radius);
      model.position.copy(centre).add(offset);
      model.position.y = this.groundY(model.position.x, model.position.z, centre.y);
      model.rotation.y = hashCode(def.id + 'rot') * Math.PI * 2;
      if (def.id === this.playerId) model.visible = false;
      this.scene.add(model);

      this.npcs.set(def.id, {
        def, model, label, offset,
        place,
        wanderTarget: null,
        waitTimer: hashCode(def.id + 'wait') * 4,
        mode: 'idle', speed: 0,
        targetYaw: model.rotation.y,
      });
    }
    return this.npcs.size;
  }

  placeVec(placeId) {
    const p = this.placePositions[placeId];
    if (!p) return null;
    return new THREE.Vector3(p.x || 0, p.y || 0, p.z || 0);
  }

  /** Hide the player's own character from the NPC crowd (shows the old one). */
  setPlayerCharacter(id) {
    if (this.playerId && this.npcs.has(this.playerId)) {
      this.npcs.get(this.playerId).model.visible = true;
    }
    this.playerId = id || null;
    if (id && this.npcs.has(id)) this.npcs.get(id).model.visible = false;
  }

  /** Array of NPC records {def, model, label, mode, speed, place, ...}. */
  get list() { return [...this.npcs.values()]; }

  getNPC(id) {
    const npc = this.npcs.get(id);
    return npc ? { def: npc.def, model: npc.model, distance: 0 } : null;
  }

  /** Nearest visible NPC to `pos` within `radius`, or null. */
  nearestNPC(pos, radius = 3) {
    if (!pos) return null;
    let best = null;
    for (const npc of this.npcs.values()) {
      if (!npc.model.visible || npc.def.id === this.playerId) continue;
      const distance = npc.model.position.distanceTo(pos);
      if (distance <= radius && (!best || distance < best.distance)) {
        best = { def: npc.def, model: npc.model, distance };
      }
    }
    return best;
  }

  /**
   * @param {number} dt seconds
   * @param {number} t elapsed seconds
   * @param {object|number} [env] { hour } (0-24) or a bare hour number
   * @param {THREE.Vector3} [playerPos]
   */
  update(dt, t = 0, env = null, playerPos = null) {
    const step = clamp(dt, 0, 0.05);
    const hour = typeof env === 'number' ? env
      : (env?.hour ?? env?.timeOfDay ?? env?.time ?? 10);
    const list = [...this.npcs.values()];

    for (const npc of list) {
      const { def, model } = npc;
      if (!model.visible) continue;
      const pos = model.position;
      const desiredPlace = schedulePlace(def, hour);
      const centre = this.placeVec(desiredPlace);
      let mode = 'idle';
      let speed = 0;
      let moveTarget = null;

      const distToPlayer = playerPos ? pos.distanceTo(playerPos) : Infinity;
      npc.label.visible = distToPlayer < 38;

      if (centre) {
        const home = centre.clone().add(npc.offset);
        let distHome = Math.hypot(home.x - pos.x, home.z - pos.z);
        if (distHome > 180 && distToPlayer > 45) {
          // schedule jump across the map while nobody is watching: relocate
          // instead of running through lakes and mountains for minutes
          pos.x = home.x; pos.z = home.z;
          npc.place = desiredPlace;
          npc.wanderTarget = null;
          distHome = 0;
        }
        if (desiredPlace !== npc.place || distHome > 14) {
          // schedule change / far from where they should be: travel there
          npc.place = desiredPlace;
          npc.wanderTarget = null;
          moveTarget = home;
          speed = distHome > 55 ? 3.1 : 1.45;
          mode = distHome > 55 ? 'run' : 'walk';
          if (distHome < 1.2) { moveTarget = null; mode = 'idle'; speed = 0; }
        } else {
          // at their place: wander a little, pause, wander again
          npc.waitTimer -= step;
          if (npc.wanderTarget) {
            const d = Math.hypot(npc.wanderTarget.x - pos.x, npc.wanderTarget.z - pos.z);
            if (d < 0.45) { npc.wanderTarget = null; npc.waitTimer = 2.5 + Math.random() * 5; }
            else { moveTarget = npc.wanderTarget; speed = 0.85; mode = 'walk'; }
          } else if (npc.waitTimer <= 0) {
            const a = Math.random() * Math.PI * 2;
            const r = 1.5 + Math.random() * 3.6;
            npc.wanderTarget = new THREE.Vector3(centre.x + Math.cos(a) * r, centre.y, centre.z + Math.sin(a) * r);
          }
        }
      }

      // face the player and stop when they are close enough to talk
      if (distToPlayer < 3.6) {
        moveTarget = null;
        mode = 'idle';
        speed = 0;
        npc.targetYaw = Math.atan2(playerPos.x - pos.x, playerPos.z - pos.z);
      }

      if (moveTarget) {
        const dx = moveTarget.x - pos.x;
        const dz = moveTarget.z - pos.z;
        const dist = Math.hypot(dx, dz);
        if (dist > 0.05) {
          const stride = speed * clamp(def.height / 1.7, 0.75, 1.25);
          const advance = Math.min(dist, stride * step);
          pos.x += (dx / dist) * advance;
          pos.z += (dz / dist) * advance;
          npc.targetYaw = Math.atan2(dx, dz);
          speed = stride;
        }
      }

      // gentle separation so NPCs do not stand inside each other
      for (const other of list) {
        if (other === npc || !other.model.visible) continue;
        const dx = pos.x - other.model.position.x;
        const dz = pos.z - other.model.position.z;
        const d2 = dx * dx + dz * dz;
        if (d2 > 0.0001 && d2 < 0.55 * 0.55) {
          const d = Math.sqrt(d2);
          const push = (0.55 - d) * 0.5 * Math.min(1, step * 6);
          pos.x += (dx / d) * push;
          pos.z += (dz / d) * push;
        }
      }

      // ground following (ghosts hover)
      const hover = def.ghost ? 0.32 + Math.sin(t * 1.9 + hashCode(def.id) * 9) * 0.07 : 0;
      let targetY = this.groundY(pos.x, pos.z, centre ? centre.y : pos.y) + hover;
      if (npc.place === 'lake' && centre) {
        targetY = Math.max(targetY, centre.y - 1.2 + hover); // wade at shore level, never under water
      }
      pos.y = lerp(pos.y, targetY, 1 - Math.exp(-8 * Math.max(step, 0.001)));

      model.rotation.y = angleLerp(model.rotation.y, npc.targetYaw, 1 - Math.exp(-7 * Math.max(step, 0.001)));
      npc.mode = mode;
      npc.speed = speed;
      animateCharacter(model, { mode, speed }, t, step);
    }
  }

  removeAll() {
    for (const npc of this.npcs.values()) {
      this.scene.remove(npc.model);
      npc.label.material.map?.dispose();
      npc.label.material.dispose();
      npc.model.userData.parts.wandTip?.material.dispose();
    }
    this.npcs.clear();
  }
}
