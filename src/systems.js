// systems.js — gameplay systems for the Hogwarts open-world game.
// Spells + spell FX, duelling AI, potions/ingredients, shop catalogue,
// Quidditch match logic, relationships, save games and money helpers.
//
// Everything here is real, playable logic. Pure-logic parts (catalogues,
// DuelAI, Relationships, money, saves) run headless in Node; the FX and
// Quidditch classes only touch THREE objects (no DOM), so they can also be
// constructed with a null scene for tests — meshes are still built, they are
// simply not added to a scene graph.

import * as THREE from '../vendor/three.module.min.js';

// ---------------------------------------------------------------------------
// Small helpers
// ---------------------------------------------------------------------------

const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
const rand = (rng, lo, hi) => lo + rng() * (hi - lo);

/** Accept a THREE.Vector3, an {x,y,z} object, or an [x,y,z] array. */
export function toVec3(v, fallback = null) {
  if (v instanceof THREE.Vector3) return v.clone();
  if (Array.isArray(v)) return new THREE.Vector3(v[0] || 0, v[1] || 0, v[2] || 0);
  if (v && typeof v === 'object') return new THREE.Vector3(v.x || 0, v.y || 0, v.z || 0);
  return fallback ? fallback.clone() : new THREE.Vector3();
}

/** Deterministic RNG (mulberry32) — inject into AI/match for repeatable tests. */
export function seededRng(seed = 1) {
  let a = seed >>> 0;
  return function () {
    a |= 0; a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// ---------------------------------------------------------------------------
// Spells
// ---------------------------------------------------------------------------
// type: 'attack' | 'defense' | 'utility' | 'heal' | 'stealth' | 'light'
// power: 0-100 rough strength (damage / effect magnitude).
// cooldown / mana are consumed by whatever casts; SpellFX only renders.

export const SPELLS = [
  { id: 'lumos', name: 'Lumos', incantation: 'Lumos', color: 0xfff2b0, icon: '✦', type: 'light', power: 5, cooldown: 0.3, mana: 1, description: 'Lights the tip of your wand like a torch. Essential in dark corridors and the Forbidden Forest.' },
  { id: 'nox', name: 'Nox', incantation: 'Nox', color: 0x334155, icon: '☾', type: 'light', power: 0, cooldown: 0.3, mana: 0, description: 'Extinguishes the light from your wand tip, cancelling Lumos.' },
  { id: 'wingardium-leviosa', name: 'Levitation Charm', incantation: 'Wingardium Leviosa', color: 0xfde68a, icon: '🪶', type: 'utility', power: 20, cooldown: 1.0, mana: 6, description: 'Makes objects float and drift where you guide them. Swish and flick.', unlockQuest: 'charms-lesson-1' },
  { id: 'expelliarmus', name: 'Disarming Charm', incantation: 'Expelliarmus', color: 0xef4444, icon: '✋', type: 'attack', power: 35, cooldown: 1.2, mana: 8, description: 'Blasts the wand — or whatever they are holding — out of your opponent\'s hand.', unlockQuest: 'duelling-club-1' },
  { id: 'stupefy', name: 'Stunning Spell', incantation: 'Stupefy', color: 0xf43f5e, icon: '💥', type: 'attack', power: 55, cooldown: 1.6, mana: 12, description: 'A jet of red light that stuns the target unconscious.', unlockQuest: 'duelling-club-2' },
  { id: 'protego', name: 'Shield Charm', incantation: 'Protego', color: 0x7dd3fc, icon: '🛡', type: 'defense', power: 45, cooldown: 2.0, mana: 10, description: 'Conjures a magical shield that deflects minor jinxes and hexes.', unlockQuest: 'defence-lesson-1' },
  { id: 'expecto-patronum', name: 'Patronus Charm', incantation: 'Expecto Patronum', color: 0xe0f2fe, icon: '🦌', type: 'defense', power: 80, cooldown: 8.0, mana: 30, description: 'Summons a guardian of pure light, shaped by your happiest memory. The only defence against Dementors.', unlockQuest: 'patronus-lesson' },
  { id: 'alohomora', name: 'Unlocking Charm', incantation: 'Alohomora', color: 0xfacc15, icon: '🗝', type: 'utility', power: 15, cooldown: 1.5, mana: 5, description: 'Unlocks doors and padlocks that are not protected by stronger magic.', unlockQuest: 'charms-lesson-2' },
  { id: 'accio', name: 'Summoning Charm', incantation: 'Accio', color: 0xa5b4fc, icon: '🧲', type: 'utility', power: 25, cooldown: 1.0, mana: 6, description: 'Summons an object straight to your hand, even from across the room.', unlockQuest: 'charms-lesson-3' },
  { id: 'reparo', name: 'Mending Charm', incantation: 'Reparo', color: 0x86efac, icon: '🔧', type: 'utility', power: 20, cooldown: 2.0, mana: 7, description: 'Repairs broken objects — cracked glasses, torn pages, smashed trophies.' },
  { id: 'riddikulus', name: 'Boggart-Banishing Spell', incantation: 'Riddikulus', color: 0xf9a8d4, icon: '🤡', type: 'defense', power: 30, cooldown: 2.5, mana: 9, description: 'Forces a Boggart into a ridiculous shape; laughter finishes it off.', unlockQuest: 'defence-lesson-boggart' },
  { id: 'petrificus-totalus', name: 'Full Body-Bind Curse', incantation: 'Petrificus Totalus', color: 0xc4b5fd, icon: '🧊', type: 'attack', power: 60, cooldown: 4.0, mana: 16, description: 'Temporarily paralyses the target rigid as a board. They can still see and hear.', unlockQuest: 'duelling-club-3' },
  { id: 'incendio', name: 'Fire-Making Spell', incantation: 'Incendio', color: 0xf97316, icon: '🔥', type: 'attack', power: 65, cooldown: 2.2, mana: 14, description: 'Conjures a jet of flame. Lights fires, burns obstacles, discourages Devil\'s Snare.', unlockQuest: 'charms-lesson-fire' },
  { id: 'aguamenti', name: 'Water-Making Spell', incantation: 'Aguamenti', color: 0x38bdf8, icon: '💧', type: 'utility', power: 30, cooldown: 1.8, mana: 8, description: 'Produces a clean jet of water from your wand tip. Puts out fires Incendio started.' },
  { id: 'glacius', name: 'Freezing Charm', incantation: 'Glacius', color: 0xa5f3fc, icon: '❄', type: 'attack', power: 50, cooldown: 2.4, mana: 13, description: 'Freezes the target in ice and chills flames to nothing.', unlockQuest: 'charms-lesson-ice' },
  { id: 'diffindo', name: 'Severing Charm', incantation: 'Diffindo', color: 0xe2e8f0, icon: '✂', type: 'attack', power: 58, cooldown: 1.4, mana: 11, description: 'Cuts and tears with precision — ropes, cloth, and anything you point it at.' },
  { id: 'protego-maxima', name: 'Protego Maxima', incantation: 'Protego Maxima', color: 0x60a5fa, icon: '🏰', type: 'defense', power: 85, cooldown: 6.0, mana: 26, description: 'A stronger, wider shield that can hold back serious curses and falling debris.', unlockQuest: 'defence-lesson-advanced' },
  { id: 'episkey', name: 'Episkey', incantation: 'Episkey', color: 0x4ade80, icon: '✚', type: 'heal', power: 40, cooldown: 3.0, mana: 12, description: 'Heals minor injuries — broken noses, split lips, bruises — with a crack and a rush of warmth.' },
  { id: 'disillusionment', name: 'Disillusionment Charm', incantation: 'Disillusionment', color: 0x94a3b8, icon: '👁', type: 'stealth', power: 55, cooldown: 10.0, mana: 20, description: 'Makes you take on the colour and texture of whatever is behind you, like a chameleon.', unlockQuest: 'stealth-lesson' },
  { id: 'reducto', name: 'Reductor Curse', incantation: 'Reducto', color: 0xfb923c, icon: '🧨', type: 'attack', power: 78, cooldown: 3.2, mana: 18, description: 'Blasts solid objects into pieces. The duellist\'s answer to a locked, barred door.', unlockQuest: 'duelling-club-4' },
  { id: 'levicorpus', name: 'Levicorpus', incantation: 'Levicorpus', color: 0xfbbf24, icon: '🙃', type: 'attack', power: 45, cooldown: 2.8, mana: 13, description: 'Hoists the target into the air by one ankle, dangling upside down.' },
  { id: 'finite-incantatem', name: 'Finite Incantatem', incantation: 'Finite Incantatem', color: 0xf8fafc, icon: '∅', type: 'defense', power: 50, cooldown: 3.5, mana: 12, description: 'Ends ongoing spell effects in the area — jinxes, charms and hexes unravel.' },
  { id: 'rennervate', name: 'Reviving Spell', incantation: 'Rennervate', color: 0xfde047, icon: '⚡', type: 'heal', power: 60, cooldown: 5.0, mana: 18, description: 'Revives a stunned or unconscious person, bringing them round in seconds.', unlockQuest: 'healing-lesson' },
  { id: 'orchideous', name: 'Orchideous', incantation: 'Orchideous', color: 0xec4899, icon: '🌸', type: 'utility', power: 5, cooldown: 1.0, mana: 3, description: 'Conjures a bouquet of fresh flowers from your wand tip.' },
  { id: 'avis', name: 'Bird-Conjuring Charm', incantation: 'Avis', color: 0x93c5fd, icon: '🐦', type: 'utility', power: 18, cooldown: 3.0, mana: 10, description: 'Conjures a flock of small birds that burst from your wand with a bang.' },
  { id: 'serpensortia', name: 'Serpensortia', incantation: 'Serpensortia', color: 0x22c55e, icon: '🐍', type: 'attack', power: 52, cooldown: 4.5, mana: 17, description: 'Conjures a live serpent that slithers toward your opponent. A classic duelling-club trick.', unlockQuest: 'duelling-club-snake' },
];

const SPELL_BY_ID = new Map(SPELLS.map((s) => [s.id, s]));
export function getSpell(idOrSpell) {
  if (!idOrSpell) return null;
  if (typeof idOrSpell === 'object') return idOrSpell;
  return SPELL_BY_ID.get(idOrSpell) || null;
}

// ---------------------------------------------------------------------------
// SpellFX — projectiles, beams, shields, particles, Lumos light, Patronus
// ---------------------------------------------------------------------------
// cast(spell, fromPos, dir, opts):
//   spell   — a SPELLS entry or its id string
//   fromPos — Vector3 / {x,y,z} / [x,y,z] (wand tip)
//   dir     — aim direction (need not be normalised); may be null for
//             self-targeted spells (Lumos, Protego, Episkey, ...)
//   opts    — { speed, range, gravity, targetPos, targetRadius, onHit,
//               duration, scale, beam }
//   onHit(pos, spell) fires when a projectile/beam reaches its target, the
//   ground (y <= opts.groundY, default 0), or the end of its range.
// update(dt) advances everything and returns the hits that landed this frame
// as [{spell, pos}] (onHit callbacks fire too).

const BEAM_SPELLS = new Set(['expelliarmus', 'diffindo', 'finite-incantatem']);
const PROJECTILE_SPEED = { attack: 26, utility: 18, defense: 20, heal: 14, stealth: 16, light: 20 };

export class SpellFX {
  constructor(scene = null) {
    this.scene = scene;
    this.group = new THREE.Group();
    this.group.name = 'spell-fx';
    if (scene) scene.add(this.group);

    this.projectiles = []; // {mesh, light, trail, vel, spell, life, maxLife, onHit, targetPos, targetRadius, groundY, gravity}
    this.bursts = [];      // {points, vel:Float32Array, life, maxLife, gravity}
    this.effects = [];     // {object, life, maxLife, update(t, dt), fadeMats:[...]}
    this.time = 0;

    // Attachable Lumos light: add fx.lumosLight to the player/wand, or call
    // setLumos(true, pos) and it lives in the FX group at that position.
    this.lumosLight = new THREE.PointLight(0xfff2b0, 0, 14, 1.6);
    this.lumosLight.name = 'lumos-light';
    this.lumosOn = false;
    this._lumosGlow = new THREE.Mesh(
      new THREE.SphereGeometry(0.09, 12, 10),
      new THREE.MeshBasicMaterial({ color: 0xfff7cc, transparent: true, opacity: 0.95 }),
    );
    this._lumosGlow.visible = false;
    this.lumosLight.add(this._lumosGlow);
  }

  /** Turn the Lumos light on/off. If pos is given and the light has no
   *  parent yet, it is parked in the FX group at pos. */
  setLumos(on, pos = null) {
    this.lumosOn = !!on;
    this.lumosLight.intensity = on ? 2.4 : 0;
    this._lumosGlow.visible = !!on;
    if (on && !this.lumosLight.parent) this.group.add(this.lumosLight);
    if (pos) this.lumosLight.position.copy(toVec3(pos));
    return this.lumosOn;
  }

  cast(spellInput, fromPos, dir = null, opts = {}) {
    const spell = getSpell(spellInput);
    if (!spell) return null;
    const from = toVec3(fromPos);
    const aim = dir ? toVec3(dir) : new THREE.Vector3(0, 0, -1);
    if (aim.lengthSq() < 1e-8) aim.set(0, 0, -1);
    aim.normalize();
    const color = new THREE.Color(spell.color);

    // --- light spells -----------------------------------------------------
    if (spell.id === 'lumos') { this.setLumos(true, from); this._burst(from, color, 14, 1.2, 0.5, 0.4); return { spell, kind: 'light' }; }
    if (spell.id === 'nox') { this.setLumos(false); this._burst(from, color, 8, 0.8, 0.4, 0); return { spell, kind: 'light' }; }

    // --- patronus ----------------------------------------------------------
    if (spell.id === 'expecto-patronum') {
      const p = this.patronus(from, aim, opts);
      return { spell, kind: 'patronus', object: p };
    }

    // --- shields -----------------------------------------------------------
    if (spell.type === 'defense') {
      const radius = (spell.id === 'protego-maxima' ? 2.6 : 1.7) * (opts.scale || 1);
      const mat = new THREE.MeshBasicMaterial({
        color, transparent: true, opacity: 0.28, side: THREE.DoubleSide,
        depthWrite: false, blending: THREE.AdditiveBlending,
      });
      const shield = new THREE.Mesh(new THREE.SphereGeometry(radius, 24, 16), mat);
      const rim = new THREE.Mesh(
        new THREE.SphereGeometry(radius * 1.001, 12, 8),
        new THREE.MeshBasicMaterial({ color, wireframe: true, transparent: true, opacity: 0.35, depthWrite: false, blending: THREE.AdditiveBlending }),
      );
      shield.add(rim);
      shield.position.copy(from).addScaledVector(aim, radius * 0.35);
      const light = new THREE.PointLight(spell.color, 1.2, radius * 4, 1.8);
      shield.add(light);
      this.group.add(shield);
      const duration = opts.duration ?? (spell.id === 'protego-maxima' ? 5 : 3);
      this.effects.push({
        object: shield, life: duration, maxLife: duration, fadeMats: [mat, rim.material],
        update: (t) => { const s = 1 + Math.sin(t * 6) * 0.03; shield.scale.setScalar(s); },
      });
      this._burst(shield.position, color, 22, 2.2, 0.6, 0);
      if (opts.onHit) opts.onHit(shield.position.clone(), spell);
      return { spell, kind: 'shield', object: shield };
    }

    // --- heal / stealth: effect centred on the caster ----------------------
    if (spell.type === 'heal' || spell.type === 'stealth') {
      const rising = spell.type === 'heal';
      this._burst(from.clone().add(new THREE.Vector3(0, 0.4, 0)), color, 42, 1.6, 1.1, rising ? -1.6 : 0.3);
      const ringMat = new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.5, side: THREE.DoubleSide, depthWrite: false, blending: THREE.AdditiveBlending });
      const ring = new THREE.Mesh(new THREE.TorusGeometry(0.85, 0.045, 8, 40), ringMat);
      ring.rotation.x = Math.PI / 2;
      ring.position.copy(from).add(new THREE.Vector3(0, 0.15, 0));
      this.group.add(ring);
      const duration = opts.duration ?? 1.4;
      this.effects.push({
        object: ring, life: duration, maxLife: duration, fadeMats: [ringMat],
        update: (t, dt) => { ring.position.y += dt * (rising ? 1.5 : 0.5); ring.scale.setScalar(1 + t * 0.5); },
      });
      if (opts.onHit) opts.onHit(from.clone(), spell);
      return { spell, kind: spell.type, object: ring };
    }

    // --- conjurations that read as bursts (flowers / birds / snake) --------
    if (spell.id === 'orchideous' || spell.id === 'avis' || spell.id === 'serpensortia') {
      const at = from.clone().addScaledVector(aim, 1.2);
      this._burst(at, color, spell.id === 'avis' ? 60 : 36, 3.2, 1.2, spell.id === 'avis' ? -0.8 : 2.5);
      if (opts.onHit) opts.onHit(at, spell);
      return { spell, kind: 'burst' };
    }

    // --- beams --------------------------------------------------------------
    if (opts.beam || BEAM_SPELLS.has(spell.id)) {
      const range = opts.range ?? 22;
      let end = from.clone().addScaledVector(aim, range);
      let hitPos = null;
      if (opts.targetPos) {
        const tp = toVec3(opts.targetPos);
        const along = tp.clone().sub(from).dot(aim);
        const closest = from.clone().addScaledVector(aim, clamp(along, 0, range));
        if (along > 0 && along <= range && closest.distanceTo(tp) <= (opts.targetRadius ?? 1.1)) {
          end = tp.clone(); hitPos = tp.clone();
        }
      }
      const len = Math.max(0.1, from.distanceTo(end));
      const mat = new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.85, depthWrite: false, blending: THREE.AdditiveBlending });
      const beam = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.02, len, 8, 1, true), mat);
      beam.position.copy(from).lerp(end, 0.5);
      beam.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), aim);
      const glow = new THREE.PointLight(spell.color, 1.6, 7, 1.8);
      glow.position.copy(end);
      this.group.add(beam, glow);
      const duration = opts.duration ?? 0.22;
      this.effects.push({
        object: beam, extra: glow, life: duration, maxLife: duration, fadeMats: [mat],
        update: () => {},
      });
      this._burst(end, color, 26, 2.6, 0.55, 1.5);
      if (hitPos && opts.onHit) opts.onHit(hitPos, spell);
      return { spell, kind: 'beam', object: beam, hit: hitPos };
    }

    // --- projectiles (attack / utility) --------------------------------------
    const speed = opts.speed ?? PROJECTILE_SPEED[spell.type] ?? 22;
    const range = opts.range ?? 34;
    const core = new THREE.Mesh(
      new THREE.SphereGeometry(0.13 * (opts.scale || 1), 14, 10),
      new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.95 }),
    );
    const halo = new THREE.Mesh(
      new THREE.SphereGeometry(0.3 * (opts.scale || 1), 14, 10),
      new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.3, depthWrite: false, blending: THREE.AdditiveBlending }),
    );
    core.add(halo);
    core.position.copy(from);
    const light = new THREE.PointLight(spell.color, 1.8, 8, 1.8);
    core.add(light);

    // Trail: a fading line through the last N positions.
    const TRAIL = 22;
    const trailPos = new Float32Array(TRAIL * 3);
    for (let i = 0; i < TRAIL; i++) { trailPos[i * 3] = from.x; trailPos[i * 3 + 1] = from.y; trailPos[i * 3 + 2] = from.z; }
    const trailGeo = new THREE.BufferGeometry();
    trailGeo.setAttribute('position', new THREE.BufferAttribute(trailPos, 3));
    const trail = new THREE.Line(trailGeo, new THREE.LineBasicMaterial({ color, transparent: true, opacity: 0.65, blending: THREE.AdditiveBlending, depthWrite: false }));

    this.group.add(core, trail);
    const proj = {
      mesh: core, trail, spell,
      vel: aim.clone().multiplyScalar(speed),
      life: range / speed, maxLife: range / speed,
      gravity: opts.gravity ?? (spell.id === 'incendio' || spell.id === 'aguamenti' ? 3.5 : 0.6),
      onHit: opts.onHit || null,
      targetPos: opts.targetPos ? toVec3(opts.targetPos) : null,
      targetRadius: opts.targetRadius ?? 1.1,
      groundY: opts.groundY ?? 0,
      trailTimer: 0,
    };
    this.projectiles.push(proj);
    this._burst(from, color, 10, 1.4, 0.35, 0);
    return { spell, kind: 'projectile', projectile: proj };
  }

  /** Glowing stag-like Patronus that gallops forward and circles back.
   *  Returns the THREE.Group; it animates/fades via update(). */
  patronus(pos, dir = null, opts = {}) {
    const start = toVec3(pos);
    const heading = dir ? toVec3(dir) : new THREE.Vector3(0, 0, -1);
    heading.y = 0;
    if (heading.lengthSq() < 1e-8) heading.set(0, 0, -1);
    heading.normalize();

    const mat = new THREE.MeshBasicMaterial({
      color: 0xdbeafe, transparent: true, opacity: 0.75,
      depthWrite: false, blending: THREE.AdditiveBlending,
    });
    const stag = new THREE.Group();
    const body = new THREE.Mesh(new THREE.SphereGeometry(0.55, 18, 12), mat);
    body.scale.set(1.5, 0.95, 0.8);
    body.position.y = 1.15;
    const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.26, 0.85, 10), mat);
    neck.position.set(0.78, 1.55, 0); neck.rotation.z = -0.7;
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.27, 14, 10), mat);
    head.scale.set(1.35, 0.9, 0.8);
    head.position.set(1.12, 1.92, 0);
    const muzzle = new THREE.Mesh(new THREE.ConeGeometry(0.13, 0.42, 10), mat);
    muzzle.rotation.z = -Math.PI / 2;
    muzzle.position.set(1.48, 1.86, 0);
    stag.add(body, neck, head, muzzle);
    // Antlers: branching cylinders.
    for (const side of [-1, 1]) {
      const antler = new THREE.Group();
      const main = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.04, 0.85, 6), mat);
      main.position.y = 0.4; main.rotation.z = 0.45;
      antler.add(main);
      for (let i = 0; i < 3; i++) {
        const tine = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.025, 0.4, 6), mat);
        tine.position.set(-0.1 - i * 0.14, 0.32 + i * 0.2, side * 0.05);
        tine.rotation.z = -0.5; tine.rotation.x = side * 0.5;
        antler.add(tine);
      }
      antler.position.set(1.02, 2.1, side * 0.14);
      antler.rotation.x = side * 0.35;
      stag.add(antler);
    }
    // Legs pivot at the shoulder/hip so the gallop reads properly.
    const legs = [];
    for (const [lx, lz] of [[0.55, 0.26], [0.55, -0.26], [-0.6, 0.26], [-0.6, -0.26]]) {
      const pivot = new THREE.Group();
      pivot.position.set(lx, 1.0, lz);
      const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.045, 1.0, 8), mat);
      leg.position.y = -0.5;
      pivot.add(leg);
      stag.add(pivot);
      legs.push(pivot);
    }
    const tail = new THREE.Mesh(new THREE.ConeGeometry(0.12, 0.5, 8), mat);
    tail.position.set(-0.9, 1.3, 0); tail.rotation.z = 2.2;
    stag.add(tail);
    const light = new THREE.PointLight(0xbfdbfe, 3.2, 16, 1.6);
    light.position.y = 1.4;
    stag.add(light);

    stag.position.copy(start);
    stag.rotation.y = Math.atan2(-heading.z, heading.x);
    this.group.add(stag);

    const duration = opts.duration ?? 9;
    const speed = opts.speed ?? 7.5;
    let travelled = 0;
    const origin = start.clone();
    this.effects.push({
      object: stag, life: duration, maxLife: duration, fadeMats: [mat],
      update: (t, dt) => {
        travelled += speed * dt;
        // Gallop out, curve in a wide circle around the caster, stay aloft.
        const ang = travelled / 9;
        const r = Math.min(9, travelled);
        const px = origin.x + heading.x * Math.sin(ang) * r + -heading.z * (1 - Math.cos(ang)) * r;
        const pz = origin.z + heading.z * Math.sin(ang) * r + heading.x * (1 - Math.cos(ang)) * r;
        const prev = stag.position.clone();
        stag.position.set(px, origin.y + 0.35 + Math.abs(Math.sin(t * 7)) * 0.28, pz);
        const move = stag.position.clone().sub(prev);
        if (move.lengthSq() > 1e-6) stag.rotation.y = Math.atan2(-move.z, move.x);
        const swing = Math.sin(t * 11) * 0.85;
        legs[0].rotation.z = swing; legs[1].rotation.z = swing * 0.9;
        legs[2].rotation.z = -swing; legs[3].rotation.z = -swing * 0.9;
        body.position.y = 1.15 + Math.sin(t * 11) * 0.07;
        if (Math.random() < 0.5) {
          this._burst(stag.position.clone().add(new THREE.Vector3(0, 1, 0)),
            new THREE.Color(0xbfdbfe), 2, 0.7, 0.7, -0.4);
        }
      },
    });
    this._burst(start.clone().add(new THREE.Vector3(0, 1.2, 0)), new THREE.Color(0xdbeafe), 60, 3.4, 1.0, -0.5);
    return stag;
  }

  /** Particle burst. gravity > 0 falls, < 0 rises. */
  _burst(pos, color, count = 24, speed = 2.4, life = 0.7, gravity = 2.5) {
    const positions = new Float32Array(count * 3);
    const vel = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) {
      positions[i * 3] = pos.x; positions[i * 3 + 1] = pos.y; positions[i * 3 + 2] = pos.z;
      const theta = Math.random() * Math.PI * 2;
      const phi = Math.acos(2 * Math.random() - 1);
      const s = speed * (0.25 + Math.random() * 0.75);
      vel[i * 3] = Math.sin(phi) * Math.cos(theta) * s;
      vel[i * 3 + 1] = Math.cos(phi) * s;
      vel[i * 3 + 2] = Math.sin(phi) * Math.sin(theta) * s;
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    const mat = new THREE.PointsMaterial({
      color, size: 0.11, transparent: true, opacity: 0.95,
      depthWrite: false, blending: THREE.AdditiveBlending, sizeAttenuation: true,
    });
    const points = new THREE.Points(geo, mat);
    this.group.add(points);
    this.bursts.push({ points, vel, life, maxLife: life, gravity });
    return points;
  }

  /** Advance all FX. Returns hits landed this frame: [{spell, pos}]. */
  update(dt) {
    if (!(dt > 0)) return [];
    this.time += dt;
    const hits = [];

    // Projectiles
    for (let i = this.projectiles.length - 1; i >= 0; i--) {
      const p = this.projectiles[i];
      p.life -= dt;
      p.vel.y -= p.gravity * dt;
      p.mesh.position.addScaledVector(p.vel, dt);
      // shift trail
      const attr = p.trail.geometry.getAttribute('position');
      const arr = attr.array;
      arr.copyWithin(3, 0, arr.length - 3);
      arr[0] = p.mesh.position.x; arr[1] = p.mesh.position.y; arr[2] = p.mesh.position.z;
      attr.needsUpdate = true;
      p.trailTimer -= dt;
      if (p.trailTimer <= 0) {
        p.trailTimer = 0.03;
        this._burst(p.mesh.position, new THREE.Color(p.spell.color), 2, 0.35, 0.4, 0);
      }
      const pos = p.mesh.position;
      const hitTarget = p.targetPos && pos.distanceTo(p.targetPos) <= p.targetRadius;
      const hitGround = pos.y <= p.groundY;
      if (hitTarget || hitGround || p.life <= 0) {
        const hitPos = pos.clone();
        if (hitGround && !hitTarget) hitPos.y = p.groundY;
        this._burst(hitPos, new THREE.Color(p.spell.color), 34, 3.4, 0.7, 3);
        hits.push({ spell: p.spell, pos: hitPos });
        if (p.onHit) p.onHit(hitPos.clone(), p.spell);
        this.group.remove(p.mesh, p.trail);
        p.mesh.geometry.dispose(); p.trail.geometry.dispose();
        this.projectiles.splice(i, 1);
      }
    }

    // Particle bursts
    for (let i = this.bursts.length - 1; i >= 0; i--) {
      const b = this.bursts[i];
      b.life -= dt;
      const attr = b.points.geometry.getAttribute('position');
      const arr = attr.array;
      for (let j = 0; j < arr.length; j += 3) {
        b.vel[j + 1] -= b.gravity * dt;
        arr[j] += b.vel[j] * dt;
        arr[j + 1] += b.vel[j + 1] * dt;
        arr[j + 2] += b.vel[j + 2] * dt;
      }
      attr.needsUpdate = true;
      b.points.material.opacity = 0.95 * clamp(b.life / b.maxLife, 0, 1);
      if (b.life <= 0) {
        this.group.remove(b.points);
        b.points.geometry.dispose(); b.points.material.dispose();
        this.bursts.splice(i, 1);
      }
    }

    // Timed effects (shields, beams, rings, patronus)
    for (let i = this.effects.length - 1; i >= 0; i--) {
      const e = this.effects[i];
      e.life -= dt;
      const age = e.maxLife - e.life;
      if (e.update) e.update(age, dt);
      const fadeIn = clamp(age / 0.15, 0, 1);
      const fadeOut = clamp(e.life / Math.min(0.6, e.maxLife * 0.4), 0, 1);
      for (const m of e.fadeMats || []) {
        if (m.userData.baseOpacity === undefined) m.userData.baseOpacity = m.opacity;
        m.opacity = m.userData.baseOpacity * Math.min(fadeIn, fadeOut);
      }
      if (e.life <= 0) {
        this.group.remove(e.object);
        if (e.extra) this.group.remove(e.extra);
        this.effects.splice(i, 1);
      }
    }

    // Lumos flicker, like a real flame-lit wand tip.
    if (this.lumosOn) this.lumosLight.intensity = 2.4 + Math.sin(this.time * 11) * 0.18 + Math.sin(this.time * 23.7) * 0.1;
    return hits;
  }

  /** Remove every live effect (scene change, duel reset, ...). */
  clear() {
    for (const p of this.projectiles) this.group.remove(p.mesh, p.trail);
    for (const b of this.bursts) this.group.remove(b.points);
    for (const e of this.effects) { this.group.remove(e.object); if (e.extra) this.group.remove(e.extra); }
    this.projectiles.length = 0; this.bursts.length = 0; this.effects.length = 0;
    this.setLumos(false);
  }
}

// ---------------------------------------------------------------------------
// DuelAI — humanlike enemy caster
// ---------------------------------------------------------------------------
// def: { skill 0..1 (reaction speed / block chance), aggression 0..1,
//        defense 0..1, preferredRange, rng (injectable, default Math.random) }
// update(dt, ctx {dist, playerCasting, healthFrac?}) returns one of
// 'cast' | 'block' | 'dodge' | 'advance' | 'retreat' | null per call.
// Timing is deliberately human: reactions take 180-500ms, casts come in
// uneven bursts with pauses, and the duellist repositions between exchanges.

export class DuelAI {
  constructor(def = {}) {
    this.skill = clamp(def.skill ?? 0.5, 0, 1);
    this.aggression = clamp(def.aggression ?? 0.5, 0, 1);
    this.defense = clamp(def.defense ?? 0.5, 0, 1);
    this.preferredRange = def.preferredRange ?? 13;
    this.rng = def.rng || Math.random;
    this.state = 'idle'; // idle | reacting | recovering | stunned
    this.reset();
  }

  reset() {
    this.state = 'idle';
    this.castTimer = rand(this.rng, 0.7, 1.6);   // first cast isn't instant
    this.pendingReaction = null;                  // {action, at}
    this.recoverTimer = 0;
    this.moveTimer = 0;
    this.time = 0;
    this.wasPlayerCasting = false;
    this.castsMade = 0;
    this.blocksMade = 0;
    this.dodgesMade = 0;
  }

  /** Call when this duellist is hit: brief stun, then a wary pause. */
  notifyHit(power = 40) {
    this.state = 'stunned';
    this.recoverTimer = clamp(power / 90, 0.35, 1.4);
    this.pendingReaction = null;
    this.castTimer = Math.max(this.castTimer, this.recoverTimer + rand(this.rng, 0.4, 1.0));
  }

  _reactionDelay() {
    // Skilled duellists react in ~180ms; novices need up to half a second.
    return rand(this.rng, 0.18, 0.5) * (1.25 - this.skill * 0.7);
  }

  _nextCastDelay() {
    const base = rand(this.rng, 1.1, 2.9);
    const aggressionFactor = 1.35 - this.aggression * 0.85;
    // Occasional long "thinking" pause, like a human re-planning.
    const think = this.rng() < 0.16 ? rand(this.rng, 0.8, 1.8) : 0;
    return base * aggressionFactor + think;
  }

  update(dt, ctx = {}) {
    if (!(dt > 0)) return null;
    this.time += dt;
    const dist = ctx.dist ?? this.preferredRange;
    const playerCasting = !!ctx.playerCasting;

    if (this.state === 'stunned') {
      this.recoverTimer -= dt;
      if (this.recoverTimer <= 0) this.state = 'idle';
      this.wasPlayerCasting = playerCasting;
      return null;
    }

    // Rising edge: the player just started casting — decide a reaction,
    // but only land it after a human reaction delay.
    if (playerCasting && !this.wasPlayerCasting && !this.pendingReaction) {
      const roll = this.rng();
      const blockChance = 0.25 + this.defense * 0.55 + this.skill * 0.15;
      const dodgeChance = 0.12 + this.skill * 0.3;
      let action = null;
      if (roll < blockChance) action = 'block';
      else if (roll < blockChance + dodgeChance) action = 'dodge';
      // else: caught flat-footed — no reaction at all.
      if (action) this.pendingReaction = { action, at: this.time + this._reactionDelay() };
    }
    this.wasPlayerCasting = playerCasting;

    if (this.pendingReaction && this.time >= this.pendingReaction.at) {
      const { action } = this.pendingReaction;
      this.pendingReaction = null;
      if (action === 'block') this.blocksMade++; else this.dodgesMade++;
      // Defending costs tempo: the next cast comes a little later.
      this.castTimer = Math.max(this.castTimer, rand(this.rng, 0.35, 0.9));
      return action;
    }

    // Movement decisions, re-evaluated a few times a second, not every frame.
    this.moveTimer -= dt;
    if (this.moveTimer <= 0) {
      this.moveTimer = rand(this.rng, 0.45, 0.95);
      const tooFar = dist > this.preferredRange + 5;
      const tooClose = dist < Math.max(3.5, this.preferredRange - 7);
      const hurt = (ctx.healthFrac ?? 1) < 0.3;
      if (tooFar && this.rng() < 0.85) return 'advance';
      if (tooClose && this.rng() < (hurt ? 0.9 : 0.65)) return 'retreat';
      if (hurt && dist < this.preferredRange && this.rng() < 0.4) return 'retreat';
      // Random sidestep to stay a moving target.
      if (this.rng() < 0.10 + this.skill * 0.12) { this.dodgesMade++; return 'dodge'; }
    }

    // Casting cadence. Out of range = hold fire and close in instead.
    this.castTimer -= dt;
    if (this.castTimer <= 0) {
      if (dist > this.preferredRange + 9) {
        this.castTimer = 0.4;
        return 'advance';
      }
      this.castTimer = this._nextCastDelay();
      this.castsMade++;
      return 'cast';
    }
    return null;
  }
}

// ---------------------------------------------------------------------------
// Potions & ingredients
// ---------------------------------------------------------------------------

export const INGREDIENTS = [
  { id: 'fluxweed', name: 'Fluxweed', where: 'Greenhouse Three, picked at full moon' },
  { id: 'knotgrass', name: 'Knotgrass', where: 'Lakeshore path, damp ground' },
  { id: 'lacewing-flies', name: 'Lacewing Flies', where: 'Stewed in the Potions storeroom; wild near the lake reeds' },
  { id: 'leeches', name: 'Leeches', where: 'Black Lake shallows' },
  { id: 'bicorn-horn', name: 'Powdered Bicorn Horn', where: 'Hogsmeade apothecary, expensive' },
  { id: 'boomslang-skin', name: 'Shredded Boomslang Skin', where: 'Snape\'s private stores — good luck' },
  { id: 'valerian-sprigs', name: 'Valerian Sprigs', where: 'Herbology beds behind Greenhouse Two' },
  { id: 'mistletoe-berries', name: 'Mistletoe Berries', where: 'Forbidden Forest edge, winter only' },
  { id: 'standard-ingredient', name: 'Standard Ingredient', where: 'Any apothecary; the base of half the textbook' },
  { id: 'unicorn-horn', name: 'Powdered Unicorn Horn', where: 'Hogsmeade apothecary; shed naturally, never taken' },
  { id: 'moonstone', name: 'Powdered Moonstone', where: 'Astronomy Tower stores' },
  { id: 'porcupine-quills', name: 'Porcupine Quills', where: 'Potions storeroom shelves' },
  { id: 'snake-fangs', name: 'Snake Fangs', where: 'Apothecary jars, crushed before use' },
  { id: 'horned-slugs', name: 'Horned Slugs', where: 'Under stones by the greenhouses after rain' },
  { id: 'bezoar', name: 'Bezoar', where: 'Goat stomach stone; storeroom, or a very unlucky goat' },
  { id: 'ginger-root', name: 'Ginger Root', where: 'Kitchens garden patch' },
  { id: 'armadillo-bile', name: 'Armadillo Bile', where: 'Apothecary, top shelf' },
  { id: 'scarab-beetles', name: 'Scarab Beetles', where: 'Hogsmeade apothecary, ground to powder' },
];

export const POTIONS = [
  { id: 'polyjuice', name: 'Polyjuice Potion', ingredients: ['fluxweed', 'knotgrass', 'lacewing-flies', 'leeches', 'bicorn-horn', 'boomslang-skin'], effect: 'transform', description: 'Transforms you into another person for one hour. Tastes like overcooked cabbage.', color: 0x6b7c3a },
  { id: 'felix-felicis', name: 'Felix Felicis', ingredients: ['standard-ingredient', 'moonstone', 'valerian-sprigs'], effect: 'luck', description: 'Liquid luck. Everything you attempt turns golden for a few hours. Banned in exams and Quidditch.', color: 0xfbbf24 },
  { id: 'draught-of-living-death', name: 'Draught of Living Death', ingredients: ['valerian-sprigs', 'standard-ingredient'], effect: 'sleep', description: 'A sleeping potion so powerful the drinker appears dead. Handle with extreme care.', color: 0x9db2c8 },
  { id: 'cure-for-boils', name: 'Cure for Boils', ingredients: ['snake-fangs', 'horned-slugs', 'porcupine-quills'], effect: 'heal-skin', description: 'First-year staple. Removes boils — take the cauldron off the fire before adding quills.', color: 0x3b82f6 },
  { id: 'wiggenweld', name: 'Wiggenweld Potion', ingredients: ['standard-ingredient', 'valerian-sprigs'], effect: 'heal', description: 'Restores health and can wake someone from a magically induced sleep.', color: 0x22c55e },
  { id: 'forgetfulness', name: 'Forgetfulness Potion', ingredients: ['valerian-sprigs', 'mistletoe-berries', 'standard-ingredient'], effect: 'forget', description: 'Makes the drinker forgetful. Not to be confused with a Memory Charm.', color: 0xf59e0b },
  { id: 'antidote-common-poisons', name: 'Antidote to Common Poisons', ingredients: ['bezoar', 'standard-ingredient', 'unicorn-horn', 'mistletoe-berries'], effect: 'antidote', description: 'Cures most ordinary poisons. A bezoar alone will do in a pinch.', color: 0x14b8a6 },
  { id: 'pepperup', name: 'Pepperup Potion', ingredients: ['ginger-root', 'standard-ingredient'], effect: 'cure-cold', description: 'Cures the common cold instantly. Steam pours from your ears for hours afterwards.', color: 0xef4444 },
  { id: 'wit-sharpening', name: 'Wit-Sharpening Potion', ingredients: ['ginger-root', 'armadillo-bile', 'scarab-beetles'], effect: 'focus', description: 'Sharpens the mind; muddled thoughts clear like fog burning off.', color: 0xa855f7 },
  { id: 'shrinking-solution', name: 'Shrinking Solution', ingredients: ['leeches', 'valerian-sprigs', 'standard-ingredient'], effect: 'shrink', description: 'Shrinks living things back to a younger, smaller form. Acid-green and dangerous if brewed wrong.', color: 0x84cc16 },
  { id: 'strengthening-solution', name: 'Strengthening Solution', ingredients: ['standard-ingredient', 'snake-fangs'], effect: 'strength', description: 'Grants the drinker great physical strength for a short time.', color: 0xdc2626 },
  { id: 'amortentia', name: 'Amortentia', ingredients: ['moonstone', 'valerian-sprigs', 'standard-ingredient'], effect: 'love', description: 'The most powerful love potion in the world. Smells different to everyone — of whatever attracts them most.', color: 0xec4899 },
];

const POTION_BY_ID = new Map(POTIONS.map((p) => [p.id, p]));
const INGREDIENT_BY_ID = new Map(INGREDIENTS.map((i) => [i.id, i]));
export const getPotion = (id) => POTION_BY_ID.get(id) || null;
export const getIngredient = (id) => INGREDIENT_BY_ID.get(id) || null;

/** Normalise an inventory (array of ids, {id: count}, or Map) to a count Map. */
function inventoryCounts(inventory) {
  const counts = new Map();
  if (!inventory) return counts;
  if (inventory instanceof Map) {
    for (const [id, n] of inventory) counts.set(id, (counts.get(id) || 0) + (Number(n) || 0));
  } else if (Array.isArray(inventory)) {
    for (const entry of inventory) {
      const id = typeof entry === 'string' ? entry : entry?.id;
      const n = typeof entry === 'object' && entry ? (entry.count ?? 1) : 1;
      if (id) counts.set(id, (counts.get(id) || 0) + n);
    }
  } else if (typeof inventory === 'object') {
    for (const [id, n] of Object.entries(inventory)) counts.set(id, (counts.get(id) || 0) + (Number(n) || 0));
  }
  return counts;
}

/**
 * Can this potion be brewed from this inventory?
 * Returns { ok, missing: [ingredientIds], potion } — missing lists each
 * ingredient you are short of (duplicates in a recipe need duplicates held).
 * Does not consume anything; the caller deducts on success.
 */
export function brewPotion(id, inventory) {
  const potion = getPotion(id);
  if (!potion) return { ok: false, missing: [], potion: null, error: `unknown potion: ${id}` };
  const counts = inventoryCounts(inventory);
  const missing = [];
  for (const ing of potion.ingredients) {
    const have = counts.get(ing) || 0;
    if (have > 0) counts.set(ing, have - 1);
    else missing.push(ing);
  }
  return { ok: missing.length === 0, missing, potion };
}

// ---------------------------------------------------------------------------
// Shop catalogue (Hogsmeade & Diagon Alley staples)
// ---------------------------------------------------------------------------
// price is in Galleons (fractions allowed: 0.5 G = 8 Sickles 15 Knuts-ish;
// formatMoney handles the conversion exactly).

export const SHOP_ITEMS = [
  { id: 'nimbus-2000', name: 'Nimbus Two Thousand', price: 120, kind: 'broom', description: 'Mahogany handle, hand-numbered, tail of neat twigs. Turns on a Knut.', effect: 'fly-speed-3' },
  { id: 'nimbus-2001', name: 'Nimbus Two Thousand and One', price: 185, kind: 'broom', description: 'Sleek black and silver, faster than the 2000. The Slytherin team standard.', effect: 'fly-speed-4' },
  { id: 'firebolt', name: 'Firebolt', price: 450, kind: 'broom', description: 'Ash handle, birch twigs, goblin-made ironwork. 0 to 150 mph in ten seconds.', effect: 'fly-speed-5' },
  { id: 'cleansweep-11', name: 'Cleansweep Eleven', price: 55, kind: 'broom', description: 'A solid, honest broom. Not glamorous, never lets you down.', effect: 'fly-speed-2' },
  { id: 'school-robe', name: 'Plain Work Robe (Black)', price: 12, kind: 'robe', description: 'Standard Hogwarts uniform robe with house crest.', effect: 'uniform' },
  { id: 'dress-robe', name: 'Dress Robes', price: 38, kind: 'robe', description: 'For the Yule Ball and other formal occasions. No lace unless you insist.', effect: 'formal' },
  { id: 'winter-cloak', name: 'Winter Cloak, Silver Fastenings', price: 24, kind: 'robe', description: 'Thick wool, warm as a hug from Hagrid. Essential for Hogsmeade in December.', effect: 'warmth' },
  { id: 'chocolate-frog', name: 'Chocolate Frog', price: 0.35, kind: 'sweet', description: '70% Croakoa. Comes with a collectible Famous Witches and Wizards card. Catch it before it hops.', effect: 'heal-small+card' },
  { id: 'berty-botts', name: 'Bertie Bott\'s Every Flavour Beans', price: 0.3, kind: 'sweet', description: 'Every flavour means every flavour. Earwax is in there. So is vomit.', effect: 'random-flavour' },
  { id: 'fizzing-whizzbee', name: 'Fizzing Whizzbee', price: 0.25, kind: 'sweet', description: 'Sherbet balls that make you levitate a few inches off the ground.', effect: 'levitate-brief' },
  { id: 'sugar-quill', name: 'Sugar Quill', price: 0.2, kind: 'sweet', description: 'Looks like a real quill; suck the end in class and nobody can tell.', effect: 'heal-tiny' },
  { id: 'droobles', name: 'Drooble\'s Best Blowing Gum', price: 0.15, kind: 'sweet', description: 'Blows bluebell-coloured bubbles that refuse to pop for days.', effect: 'bubbles' },
  { id: 'dungbomb', name: 'Dungbomb', price: 1.5, kind: 'joke', description: 'Filch\'s nemesis. The smell lingers for a week.', effect: 'stink-cloud' },
  { id: 'skiving-snackbox', name: 'Skiving Snackbox', price: 6, kind: 'joke', description: 'Fever Fudge, Puking Pastilles, Nosebleed Nougat — with the antidote half included. Weasleys\' Wizard Wheezes.', effect: 'fake-illness' },
  { id: 'extendable-ears', name: 'Extendable Ears', price: 4, kind: 'joke', description: 'Flesh-coloured strings that let you hear conversations rooms away.', effect: 'eavesdrop' },
  { id: 'decoy-detonator', name: 'Decoy Detonator', price: 5, kind: 'joke', description: 'Scuttles off and explodes noisily when you need a diversion.', effect: 'distraction' },
  { id: 'standard-book-of-spells-1', name: 'The Standard Book of Spells, Grade 1', price: 9, kind: 'book', description: 'Miranda Goshawk\'s classic. Wingardium Leviosa is chapter seven.', effect: 'learn-charms-1' },
  { id: 'fantastic-beasts', name: 'Fantastic Beasts and Where to Find Them', price: 11, kind: 'book', description: 'Newt Scamander\'s field guide to magical creatures, X to XXXXX.', effect: 'beast-lore' },
  { id: 'quidditch-through-ages', name: 'Quidditch Through the Ages', price: 10, kind: 'book', description: 'Kennilworthy Whisp on the history of the game, from Queerditch Marsh to the World Cup.', effect: 'quidditch-lore' },
  { id: 'advanced-potion-making', name: 'Advanced Potion-Making', price: 14, kind: 'book', description: 'Libatius Borage. Check the margins — a previous owner may have improved the recipes.', effect: 'learn-potions-advanced' },
  { id: 'wiggenweld-bottled', name: 'Wiggenweld Potion (bottled)', price: 7, kind: 'potion', description: 'Ready-brewed healing potion in a stoppered vial.', effect: 'heal' },
  { id: 'pepperup-bottled', name: 'Pepperup Potion (bottled)', price: 5, kind: 'potion', description: 'Cures colds; ears steam for hours. Madam Pomfrey approved.', effect: 'cure-cold' },
  { id: 'holly-wand', name: 'Holly Wand, Phoenix Feather, 11 inches', price: 7, kind: 'wand', description: 'Nice and supple. The wand chooses the wizard, of course.', effect: 'wand' },
  { id: 'vine-wand', name: 'Vine Wand, Dragon Heartstring, 10¾ inches', price: 7, kind: 'wand', description: 'Unusually sensitive to its owner\'s moods; excellent for charms work.', effect: 'wand-charms' },
  { id: 'hawthorn-wand', name: 'Hawthorn Wand, Unicorn Hair, 10 inches', price: 7, kind: 'wand', description: 'Reasonably springy. Hawthorn wands suit complex, conflicted magic.', effect: 'wand-duelling' },
];

const SHOP_BY_ID = new Map(SHOP_ITEMS.map((i) => [i.id, i]));
export const getShopItem = (id) => SHOP_BY_ID.get(id) || null;

// ---------------------------------------------------------------------------
// Quidditch
// ---------------------------------------------------------------------------
// new QuidditchMatch(scene, center, { hoops, rng, opponentScoring })
//   center — pitch centre (Vector3 / {x,y,z}); balls fly around it.
//   hoops  — [{ position|pos|Vector3, radius?, team? }] the hoops the PLAYER
//            scores through. A thrown quaffle passing within `radius`
//            (default 1.6) of a hoop centre scores 10 points.
// start(role) — 'chaser' | 'seeker' | 'beater' | 'keeper'.
// update(dt, playerPos, playerVel) -> events: string[] drawn from
//   'snitch-caught' (+150, match ends), 'goal' (+10), 'opponent-goal',
//   'bludger-hit', 'quaffle-caught', 'match-end'.
// throwQuaffle(dir, power?) / grabQuaffle() manage the quaffle.
// score = { player, opponent }; state = 'idle'|'playing'|'ended'.

export const QUIDDITCH_ROLES = ['chaser', 'seeker', 'beater', 'keeper'];

export class QuidditchMatch {
  constructor(scene = null, center = null, opts = {}) {
    this.scene = scene;
    this.center = toVec3(center);
    this.rng = opts.rng || Math.random;
    this.opponentScoring = opts.opponentScoring ?? true;
    this.hoops = (opts.hoops || []).map((h) => ({
      position: toVec3(h.position || h.pos || h),
      radius: h.radius ?? 1.6,
      team: h.team || 'opponent',
    }));
    this.score = { player: 0, opponent: 0 };
    this.state = 'idle';
    this.role = 'chaser';
    this.elapsed = 0;
    this.group = new THREE.Group();
    this.group.name = 'quidditch';
    if (scene) scene.add(this.group);

    const ball = (radius, color, roughness = 0.55) => new THREE.Mesh(
      new THREE.SphereGeometry(radius, 20, 14),
      new THREE.MeshStandardMaterial({ color, roughness, metalness: 0.15 }),
    );
    // Quaffle: red, slightly squashed, with grip seams.
    this.quaffle = ball(0.32, 0x9b2226, 0.8);
    this.quaffle.scale.y = 0.92;
    // Bludgers: iron-dark and angry.
    this.bludgers = [ball(0.26, 0x2b2d42, 0.35), ball(0.26, 0x2b2d42, 0.35)];
    // Snitch: walnut-sized gold with fluttering silver wings.
    this.snitch = new THREE.Group();
    const snitchBody = new THREE.Mesh(
      new THREE.SphereGeometry(0.11, 16, 12),
      new THREE.MeshStandardMaterial({ color: 0xf6c453, metalness: 0.95, roughness: 0.18, emissive: 0x664d03 }),
    );
    this.snitch.add(snitchBody);
    this._snitchWings = [];
    const wingMat = new THREE.MeshBasicMaterial({ color: 0xe8edf5, transparent: true, opacity: 0.75, side: THREE.DoubleSide });
    for (const side of [-1, 1]) {
      const wing = new THREE.Mesh(new THREE.PlaneGeometry(0.34, 0.13), wingMat);
      wing.position.x = side * 0.2;
      const pivot = new THREE.Group();
      pivot.add(wing);
      this.snitch.add(pivot);
      this._snitchWings.push(pivot);
    }
    const snitchLight = new THREE.PointLight(0xf6c453, 0.7, 5, 1.8);
    this.snitch.add(snitchLight);
    this.group.add(this.quaffle, ...this.bludgers, this.snitch);

    this._resetBalls();
  }

  _resetBalls() {
    const c = this.center;
    this.quafflePos = c.clone().add(new THREE.Vector3(0, 6, 0));
    this.quaffleVel = new THREE.Vector3();
    this.quaffleHeld = false;
    this.quaffleThrown = false;
    this.bludgerState = this.bludgers.map((_, i) => ({
      pos: c.clone().add(new THREE.Vector3(i === 0 ? -14 : 14, 9 + i * 3, i === 0 ? 8 : -8)),
      vel: new THREE.Vector3(),
      hitCooldown: 0,
      wanderSeed: this.rng() * 100,
    }));
    this.snitchPos = c.clone().add(new THREE.Vector3(10, 12, -6));
    this.snitchVel = new THREE.Vector3(4, 1, 0);
    this.snitchWaypoint = this._snitchWaypoint();
    this.snitchCaught = false;
    this._opponentTimer = rand(this.rng, 26, 42);
    this._syncMeshes(0);
  }

  _snitchWaypoint() {
    // Snitches roam the whole pitch: a long oval around the centre.
    const a = this.rng() * Math.PI * 2;
    return this.center.clone().add(new THREE.Vector3(
      Math.cos(a) * rand(this.rng, 18, 46),
      rand(this.rng, 4, 22),
      Math.sin(a) * rand(this.rng, 10, 26),
    ));
  }

  _syncMeshes(t) {
    this.quaffle.position.copy(this.quafflePos);
    this.bludgers.forEach((m, i) => m.position.copy(this.bludgerState[i].pos));
    this.snitch.position.copy(this.snitchPos);
    const flap = Math.sin(t * 46) * 0.9;
    if (this._snitchWings[0]) this._snitchWings[0].rotation.z = flap;
    if (this._snitchWings[1]) this._snitchWings[1].rotation.z = -flap;
  }

  start(role = 'chaser') {
    this.role = QUIDDITCH_ROLES.includes(role) ? role : 'chaser';
    this.score = { player: 0, opponent: 0 };
    this.elapsed = 0;
    this.state = 'playing';
    this._resetBalls();
    return this.state;
  }

  /** Player takes possession (call when close enough, or it auto-catches). */
  grabQuaffle() {
    if (this.state !== 'playing') return false;
    this.quaffleHeld = true;
    this.quaffleThrown = false;
    this.quaffleVel.set(0, 0, 0);
    return true;
  }

  /** Throw the quaffle. dir need not be normalised; power ~ m/s. */
  throwQuaffle(dir, power = 17) {
    if (this.state !== 'playing') return false;
    const aim = toVec3(dir);
    if (aim.lengthSq() < 1e-8) return false;
    aim.normalize();
    this.quaffleHeld = false;
    this.quaffleThrown = true;
    this.quaffleVel.copy(aim).multiplyScalar(power);
    this.quaffleVel.y += power * 0.12; // a little loft, like a real throw
    return true;
  }

  update(dt, playerPos = null, playerVel = null) {
    const events = [];
    if (!(dt > 0) || this.state !== 'playing') return events;
    this.elapsed += dt;
    const player = playerPos ? toVec3(playerPos) : this.center.clone();
    const pVel = playerVel ? toVec3(playerVel) : new THREE.Vector3();

    // --- Snitch: evasive flight -------------------------------------------
    if (!this.snitchCaught) {
      const toPlayer = this.snitchPos.clone().sub(player);
      const distToPlayer = toPlayer.length();
      const desired = new THREE.Vector3();
      if (distToPlayer < 9) {
        // Flee: hard away from the seeker, with a jinking wobble.
        desired.copy(toPlayer.normalize()).multiplyScalar(13.5);
        desired.x += Math.sin(this.elapsed * 5.1) * 4;
        desired.y += Math.sin(this.elapsed * 7.3) * 3.2 + 1.2;
        desired.z += Math.cos(this.elapsed * 4.3) * 4;
        if (this.rng() < dt * 0.7) this.snitchWaypoint = this._snitchWaypoint();
      } else {
        const toWp = this.snitchWaypoint.clone().sub(this.snitchPos);
        if (toWp.length() < 3) this.snitchWaypoint = this._snitchWaypoint();
        desired.copy(toWp.normalize()).multiplyScalar(8.5);
        desired.y += Math.sin(this.elapsed * 3.7) * 1.6;
      }
      // Steer (limited turn rate = catchable by a good seeker, barely).
      const steer = desired.sub(this.snitchVel).clampLength(0, 26 * dt);
      this.snitchVel.add(steer).clampLength(0, 15);
      this.snitchPos.addScaledVector(this.snitchVel, dt);
      // Stay over the pitch and off the grass.
      const rel = this.snitchPos.clone().sub(this.center);
      rel.x = clamp(rel.x, -55, 55); rel.z = clamp(rel.z, -34, 34);
      rel.y = clamp(rel.y, 2.5, 30);
      this.snitchPos.copy(this.center).add(rel);

      const catchRadius = this.role === 'seeker' ? 1.9 : 1.2;
      if (distToPlayer <= catchRadius) {
        this.snitchCaught = true;
        this.score.player += 150;
        this.state = 'ended';
        events.push('snitch-caught', 'match-end');
      }
    }

    // --- Bludgers: hunt the player, wander between attacks -----------------
    for (const b of this.bludgerState) {
      b.hitCooldown = Math.max(0, b.hitCooldown - dt);
      const toPlayer = player.clone().sub(b.pos);
      const d = toPlayer.length();
      const desired = d < 42
        ? toPlayer.normalize().multiplyScalar(11.5)
        : new THREE.Vector3(Math.sin(this.elapsed * 0.7 + b.wanderSeed), 0.2, Math.cos(this.elapsed * 0.6 + b.wanderSeed)).multiplyScalar(6);
      // Lead the target a little, like a beater with good aim.
      if (d < 42) desired.addScaledVector(pVel, 0.35);
      b.vel.add(desired.sub(b.vel).clampLength(0, 17 * dt)).clampLength(0, 13.5);
      b.pos.addScaledVector(b.vel, dt);
      if (b.pos.y < this.center.y + 1) { b.pos.y = this.center.y + 1; b.vel.y = Math.abs(b.vel.y); }
      if (d <= 1.25 && b.hitCooldown <= 0) {
        b.hitCooldown = 2.6;
        // Bounce away after the hit so it doesn't multi-trigger.
        b.vel.copy(b.pos.clone().sub(player).normalize().multiplyScalar(9));
        b.vel.y += 3;
        events.push('bludger-hit');
      }
    }

    // --- Quaffle --------------------------------------------------------------
    if (this.quaffleHeld) {
      this.quafflePos.copy(player).add(new THREE.Vector3(0, 0.35, 0));
      this.quaffleVel.copy(pVel);
    } else {
      this.quaffleVel.y -= 7.5 * dt; // gentler than Earth gravity: broom-height play
      this.quaffleVel.multiplyScalar(Math.max(0, 1 - 0.12 * dt));
      const prev = this.quafflePos.clone();
      this.quafflePos.addScaledVector(this.quaffleVel, dt);
      if (this.quaffleThrown) {
        for (const hoop of this.hoops) {
          // Score if the flight segment passes through the hoop circle.
          const seg = this.quafflePos.clone().sub(prev);
          const lenSq = seg.lengthSq();
          const t = lenSq > 0 ? clamp(hoop.position.clone().sub(prev).dot(seg) / lenSq, 0, 1) : 0;
          const closest = prev.clone().addScaledVector(seg, t);
          if (closest.distanceTo(hoop.position) <= hoop.radius) {
            this.score.player += 10;
            events.push('goal');
            this.quaffleThrown = false;
            // Reset to centre for the next play.
            this.quafflePos.copy(this.center).add(new THREE.Vector3(0, 6, 0));
            this.quaffleVel.set(0, 0, 0);
            break;
          }
        }
      }
      const floor = this.center.y + 0.4;
      if (this.quafflePos.y < floor) {
        this.quafflePos.y = floor;
        this.quaffleVel.y *= -0.45;
        this.quaffleVel.x *= 0.7; this.quaffleVel.z *= 0.7;
        this.quaffleThrown = false;
      }
      if (!this.quaffleThrown && this.quafflePos.distanceTo(player) <= 1.5) {
        this.grabQuaffle();
        events.push('quaffle-caught');
      }
    }

    // --- Opposition scoring (abstract chasers; keepers blunt it) -------------
    if (this.opponentScoring && this.state === 'playing') {
      this._opponentTimer -= dt;
      if (this._opponentTimer <= 0) {
        const chance = this.role === 'keeper' ? 0.35 : 0.72;
        if (this.rng() < chance) {
          this.score.opponent += 10;
          events.push('opponent-goal');
        }
        this._opponentTimer = rand(this.rng, 26, 44);
      }
    }

    this._syncMeshes(this.elapsed);
    return events;
  }
}

// ---------------------------------------------------------------------------
// Relationships
// ---------------------------------------------------------------------------
// Values run -100 (nemesis) .. +100 (best friend). add() records the reason
// in a short history so dialogue can reference why someone likes you.

const RELATIONSHIP_LABELS = [
  [-100, 'nemesis'], [-60, 'rival'], [-30, 'unfriendly'], [-10, 'stranger'],
  [10, 'acquaintance'], [30, 'friend'], [55, 'close friend'], [80, 'best friend'],
];
export function relationshipLabel(value) {
  let label = 'stranger';
  for (const [min, name] of RELATIONSHIP_LABELS) if (value >= min) label = name;
  return label;
}

export class Relationships {
  constructor(initial = null) {
    this._people = new Map(); // id -> {id, value, history:[{delta, reason, at}]}
    if (initial) for (const [id, value] of Object.entries(initial)) this.add(id, value, 'initial');
  }

  _entry(id) {
    if (!this._people.has(id)) this._people.set(id, { id, value: 0, history: [] });
    return this._people.get(id);
  }

  /** {id, value, label} — unknown people are strangers at 0. */
  get(id) {
    const e = this._people.get(id);
    const value = e ? e.value : 0;
    return { id, value, label: relationshipLabel(value) };
  }

  getValue(id) { return this.get(id).value; }
  getLabel(id) { return this.get(id).label; }

  /** Adjust standing; returns the updated {id, value, label}. */
  add(id, delta, reason = '') {
    const e = this._entry(id);
    e.value = clamp(e.value + (Number(delta) || 0), -100, 100);
    e.history.push({ delta: Number(delta) || 0, reason, at: Date.now() });
    if (e.history.length > 40) e.history.splice(0, e.history.length - 40);
    return this.get(id);
  }

  set(id, value) {
    const e = this._entry(id);
    e.value = clamp(Number(value) || 0, -100, 100);
    return this.get(id);
  }

  history(id) {
    const e = this._people.get(id);
    return e ? [...e.history] : [];
  }

  /** Everyone known, warmest first: [{id, value, label}]. */
  all() {
    return [...this._people.values()]
      .map((e) => ({ id: e.id, value: e.value, label: relationshipLabel(e.value) }))
      .sort((a, b) => b.value - a.value);
  }

  toJSON() {
    const out = {};
    for (const e of this._people.values()) out[e.id] = e.value;
    return out;
  }

  static fromJSON(data) { return new Relationships(data || {}); }
}

// ---------------------------------------------------------------------------
// Money — 1 Galleon = 17 Sickles, 1 Sickle = 29 Knuts (493 Knuts/Galleon)
// ---------------------------------------------------------------------------

export const KNUTS_PER_SICKLE = 29;
export const SICKLES_PER_GALLEON = 17;
export const KNUTS_PER_GALLEON = KNUTS_PER_SICKLE * SICKLES_PER_GALLEON; // 493

export function toKnuts(galleons) {
  return Math.round((Number(galleons) || 0) * KNUTS_PER_GALLEON);
}
export function fromKnuts(knuts) {
  return (Number(knuts) || 0) / KNUTS_PER_GALLEON;
}

/** formatMoney(2.5) -> "2 Galleons 8 Sickles 14 Knuts" (exact conversion). */
export function formatMoney(galleons) {
  const totalKnuts = toKnuts(galleons);
  const sign = totalKnuts < 0 ? '-' : '';
  let rest = Math.abs(totalKnuts);
  const g = Math.floor(rest / KNUTS_PER_GALLEON); rest -= g * KNUTS_PER_GALLEON;
  const s = Math.floor(rest / KNUTS_PER_SICKLE); rest -= s * KNUTS_PER_SICKLE;
  return `${sign}${g} Galleons ${s} Sickles ${rest} Knuts`;
}

/** Pure: returns the new balance (in Galleons). Amounts may be fractional. */
export function earn(balance, amount) {
  return fromKnuts(toKnuts(balance) + toKnuts(Math.abs(Number(amount) || 0)));
}

/** Pure: returns the new balance, or null if the purse can't cover it. */
export function spend(balance, amount) {
  const cost = toKnuts(Math.abs(Number(amount) || 0));
  const have = toKnuts(balance);
  if (cost > have) return null;
  return fromKnuts(have - cost);
}

export function canAfford(balance, amount) {
  return toKnuts(balance) >= toKnuts(Math.abs(Number(amount) || 0));
}

// ---------------------------------------------------------------------------
// Save games — localStorage 'hogwarts-save-<slot>', in-memory fallback
// ---------------------------------------------------------------------------
// saveGame(slot, state) -> { ok, slot, timestamp, summary }
// loadGame(slot)        -> { slot, timestamp, summary, state } | null
// listSaves()           -> [{ slot, timestamp, summary }] newest first
// deleteSave(slot)      -> boolean (was there a save?)

const SAVE_PREFIX = 'hogwarts-save-';
const memorySaves = new Map();

function storage() {
  try {
    if (typeof localStorage !== 'undefined' && localStorage) {
      const probe = '__hogwarts_probe__';
      localStorage.setItem(probe, '1');
      localStorage.removeItem(probe);
      return localStorage;
    }
  } catch { /* private mode / Node: fall through to memory */ }
  return null;
}

function summarise(state) {
  if (!state || typeof state !== 'object') return 'Empty save';
  if (typeof state.summary === 'string' && state.summary) return state.summary;
  const bits = [];
  const name = state.playerName || state.player?.name || state.name;
  if (name) bits.push(String(name));
  const level = state.level ?? state.player?.level;
  if (level !== undefined) bits.push(`Level ${level}`);
  const house = state.house || state.player?.house;
  if (house) bits.push(String(house));
  const quest = state.currentQuest || state.quest?.title || state.quest;
  if (quest) bits.push(typeof quest === 'string' ? quest : 'On a quest');
  const gold = state.galleons ?? state.money ?? state.player?.galleons;
  if (gold !== undefined) bits.push(formatMoney(gold));
  return bits.length ? bits.join(' · ') : 'Saved game';
}

export function saveGame(slot, state) {
  const record = {
    slot: String(slot),
    timestamp: Date.now(),
    summary: summarise(state),
    state: state ?? null,
  };
  const json = JSON.stringify(record);
  const store = storage();
  if (store) store.setItem(SAVE_PREFIX + record.slot, json);
  else memorySaves.set(record.slot, json);
  return { ok: true, slot: record.slot, timestamp: record.timestamp, summary: record.summary };
}

export function loadGame(slot) {
  const key = String(slot);
  const store = storage();
  const json = store ? store.getItem(SAVE_PREFIX + key) : memorySaves.get(key);
  if (!json) return null;
  try {
    const record = JSON.parse(json);
    if (!record || typeof record !== 'object' || !('state' in record)) return null;
    return record;
  } catch {
    return null; // corrupt save reads as no save, never throws into gameplay
  }
}

export function listSaves() {
  const out = [];
  const store = storage();
  const read = (slot, json) => {
    try {
      const r = JSON.parse(json);
      out.push({ slot, timestamp: r.timestamp || 0, summary: r.summary || 'Saved game' });
    } catch { /* skip corrupt entries */ }
  };
  if (store) {
    for (let i = 0; i < store.length; i++) {
      const key = store.key(i);
      if (key && key.startsWith(SAVE_PREFIX)) read(key.slice(SAVE_PREFIX.length), store.getItem(key));
    }
  } else {
    for (const [slot, json] of memorySaves) read(slot, json);
  }
  return out.sort((a, b) => b.timestamp - a.timestamp);
}

export function deleteSave(slot) {
  const key = String(slot);
  const store = storage();
  if (store) {
    const existed = store.getItem(SAVE_PREFIX + key) !== null;
    store.removeItem(SAVE_PREFIX + key);
    return existed;
  }
  return memorySaves.delete(key);
}

// ---------------------------------------------------------------------------
// Self-test — exercises every system headlessly.
// Returns { passed: number, failed: string[] }.
// ---------------------------------------------------------------------------

export function runSystemsSelfTest() {
  const failed = [];
  let passed = 0;
  const check = (name, cond) => { if (cond) passed++; else failed.push(name); };

  // Spells catalogue
  check('spells: at least 24', SPELLS.length >= 24);
  const required = ['lumos', 'nox', 'wingardium-leviosa', 'expelliarmus', 'stupefy', 'protego',
    'expecto-patronum', 'alohomora', 'accio', 'reparo', 'riddikulus', 'petrificus-totalus',
    'incendio', 'aguamenti', 'glacius', 'diffindo', 'protego-maxima', 'episkey',
    'disillusionment', 'reducto', 'levicorpus', 'finite-incantatem', 'rennervate',
    'orchideous', 'avis', 'serpensortia'];
  check('spells: all required present', required.every((id) => getSpell(id)));
  check('spells: unique ids', new Set(SPELLS.map((s) => s.id)).size === SPELLS.length);
  check('spells: fields complete', SPELLS.every((s) =>
    s.name && s.incantation && typeof s.color === 'number' && s.icon &&
    ['attack', 'defense', 'utility', 'heal', 'stealth', 'light'].includes(s.type) &&
    s.power >= 0 && s.cooldown >= 0 && s.mana >= 0 && s.description));

  // SpellFX (headless: null scene, real THREE objects)
  const fx = new SpellFX(null);
  check('fx: lumos light exists', fx.lumosLight instanceof THREE.PointLight);
  fx.cast('lumos', { x: 0, y: 2, z: 0 });
  check('fx: lumos turns on', fx.lumosOn && fx.lumosLight.intensity > 0);
  fx.cast('nox', { x: 0, y: 2, z: 0 });
  check('fx: nox turns off', !fx.lumosOn && fx.lumosLight.intensity === 0);
  let hitPos = null;
  const castResult = fx.cast('stupefy', { x: 0, y: 2, z: 0 }, { x: 0, y: 0, z: -1 },
    { targetPos: { x: 0, y: 2, z: -10 }, targetRadius: 1.2, onHit: (pos) => { hitPos = pos; } });
  check('fx: projectile spawned', !!castResult && fx.projectiles.length === 1);
  let frameHits = [];
  for (let i = 0; i < 120 && !hitPos; i++) frameHits = fx.update(1 / 30);
  check('fx: projectile hits target + callback', !!hitPos && Math.abs(hitPos.z + 10) < 1.6);
  check('fx: update returns hits', Array.isArray(frameHits));
  const shield = fx.cast('protego', { x: 0, y: 1.6, z: 0 }, { x: 0, y: 0, z: -1 });
  check('fx: shield spawned', shield?.kind === 'shield' && fx.effects.length > 0);
  const patronus = fx.patronus({ x: 0, y: 0, z: 0 });
  check('fx: patronus built', patronus instanceof THREE.Group && patronus.children.length >= 6);
  fx.update(0.5);
  check('fx: patronus gallops (moved)', patronus.position.length() > 0.1);
  check('fx: unknown spell is null', fx.cast('avada-kedavra', { x: 0, y: 0, z: 0 }) === null);
  fx.clear();
  check('fx: clear empties', fx.projectiles.length === 0 && fx.effects.length === 0);

  // DuelAI
  const ai = new DuelAI({ skill: 0.8, aggression: 0.7, defense: 0.8, rng: seededRng(42) });
  const actions = new Set();
  let firstActionAt = null;
  for (let t = 0; t < 30; t += 1 / 30) {
    const a = ai.update(1 / 30, { dist: 12, playerCasting: Math.floor(t) % 3 === 0 });
    if (a) { actions.add(a); if (firstActionAt === null) firstActionAt = t; }
  }
  check('duel: produces actions', actions.size >= 2);
  check('duel: only valid actions', [...actions].every((a) =>
    ['cast', 'block', 'dodge', 'advance', 'retreat'].includes(a)));
  check('duel: casts happen', ai.castsMade > 0);
  check('duel: reacts to player casts', ai.blocksMade + ai.dodgesMade > 0);
  const farAi = new DuelAI({ rng: seededRng(7) });
  let advanced = false;
  for (let t = 0; t < 5 && !advanced; t += 1 / 30) {
    if (farAi.update(1 / 30, { dist: 40, playerCasting: false }) === 'advance') advanced = true;
  }
  check('duel: advances when far away', advanced);
  ai.notifyHit(60);
  check('duel: stunned after hit returns null', ai.update(0.05, { dist: 10, playerCasting: false }) === null);

  // Potions & ingredients
  check('potions: at least 10', POTIONS.length >= 10);
  check('ingredients: at least 14', INGREDIENTS.length >= 14);
  check('potions: recipes use real ingredients',
    POTIONS.every((p) => p.ingredients.every((i) => getIngredient(i))));
  const fullKit = ['fluxweed', 'knotgrass', 'lacewing-flies', 'leeches', 'bicorn-horn', 'boomslang-skin'];
  check('brew: full kit succeeds', brewPotion('polyjuice', fullKit).ok);
  const short = brewPotion('polyjuice', fullKit.slice(0, 4));
  check('brew: missing reported', !short.ok && short.missing.includes('bicorn-horn') && short.missing.includes('boomslang-skin'));
  check('brew: object inventory works', brewPotion('wiggenweld', { 'standard-ingredient': 1, 'valerian-sprigs': 2 }).ok);
  check('brew: unknown potion fails cleanly', brewPotion('nope', []).ok === false);

  // Shop
  check('shop: at least 20 items', SHOP_ITEMS.length >= 20);
  check('shop: kinds valid', SHOP_ITEMS.every((i) =>
    ['broom', 'robe', 'sweet', 'joke', 'book', 'potion', 'wand'].includes(i.kind) && i.price > 0));
  check('shop: brooms and wands stocked',
    SHOP_ITEMS.some((i) => i.kind === 'broom') && SHOP_ITEMS.some((i) => i.kind === 'wand'));

  // Quidditch (headless)
  const match = new QuidditchMatch(null, { x: 0, y: 10, z: 0 }, {
    hoops: [{ position: { x: 0, y: 16, z: -30 }, radius: 2 }],
    rng: seededRng(99), opponentScoring: false,
  });
  check('quidditch: balls built', !!match.quaffle && match.bludgers.length === 2 && !!match.snitch);
  match.start('chaser');
  check('quidditch: match playing', match.state === 'playing' && match.score.player === 0);
  match.quafflePos.set(0, 16, -20);
  check('quidditch: throw accepted', match.throwQuaffle({ x: 0, y: 0.06, z: -1 }, 20));
  let goalSeen = false;
  for (let i = 0; i < 90 && !goalSeen; i++) {
    if (match.update(1 / 30, { x: 40, y: 16, z: 20 }).includes('goal')) goalSeen = true;
  }
  check('quidditch: goal scored through hoop', goalSeen && match.score.player === 10);
  // Bludger eventually reaches a stationary player.
  let bludgerHit = false;
  for (let i = 0; i < 60 * 12 && !bludgerHit; i++) {
    if (match.update(1 / 30, { x: 0, y: 16, z: 0 }).includes('bludger-hit')) bludgerHit = true;
  }
  check('quidditch: bludger hunts player', bludgerHit);
  // Seeker standing on the snitch catches it.
  match.start('seeker');
  match.snitchPos.set(5, 16, 5);
  const catchEvents = match.update(1 / 30, { x: 5, y: 16, z: 5 });
  check('quidditch: snitch catch +150 and ends',
    catchEvents.includes('snitch-caught') && match.score.player === 150 && match.state === 'ended');

  // Relationships
  const rel = new Relationships();
  check('rel: stranger by default', rel.get('ron').label === 'stranger' && rel.get('ron').value === 0);
  rel.add('ron', 45, 'shared a compartment on the train');
  check('rel: friend after +45', rel.get('ron').label === 'friend');
  rel.add('ron', 60, 'fought a troll together');
  check('rel: clamps at 100, best friend', rel.get('ron').value === 100 && rel.get('ron').label === 'best friend');
  rel.add('draco', -50, 'insulted your family');
  check('rel: rival at -50', rel.get('draco').label === 'rival');
  check('rel: all() sorted warmest first', rel.all()[0].id === 'ron' && rel.all().length === 2);
  check('rel: history kept', rel.history('ron').length === 2);

  // Money
  check('money: format exact', formatMoney(1) === '1 Galleons 0 Sickles 0 Knuts');
  check('money: 17 sickles = 1 galleon', toKnuts(1) === 493 && formatMoney(fromKnuts(17 * 29)) === '1 Galleons 0 Sickles 0 Knuts');
  check('money: fractional conversion', formatMoney(0.5) === '0 Galleons 8 Sickles 15 Knuts' || toKnuts(0.5) === 247);
  check('money: earn adds', Math.abs(earn(10, 2.5) - 12.5) < 0.01);
  check('money: spend subtracts', Math.abs(spend(10, 3) - 7) < 0.01);
  check('money: overspend is null', spend(2, 5) === null && !canAfford(2, 5) && canAfford(5, 2));

  // Saves (localStorage in browser, in-memory fallback in Node)
  const slot = '__selftest__';
  deleteSave(slot);
  const saved = saveGame(slot, { playerName: 'Test Witch', level: 3, house: 'Ravenclaw', currentQuest: 'First Charms lesson', galleons: 12 });
  check('save: saveGame ok + summary', saved.ok && saved.summary.includes('Test Witch'));
  const loaded = loadGame(slot);
  check('save: load round-trips state', loaded?.state?.playerName === 'Test Witch' && loaded.state.level === 3);
  check('save: timestamp present', typeof loaded?.timestamp === 'number' && loaded.timestamp > 0);
  check('save: listed', listSaves().some((s) => s.slot === slot));
  check('save: delete works', deleteSave(slot) === true && loadGame(slot) === null);
  check('save: missing slot is null', loadGame('__never_saved__') === null);

  return { passed, failed };
}
