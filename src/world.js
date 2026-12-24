// world.js — Hogwarts open world: castle, grounds, lake, forest, Hogsmeade,
// Quidditch pitch, station, and furnished interiors reached through teleport doors.
// Three.js r160, ES modules, no CDN. English only.
// Layout: castle near origin on a plateau (y=8), courtyard to the south (+z),
// Black Lake south-east, Forbidden Forest north/west, Quidditch pitch north-east,
// Hogsmeade south-west, station south. Interiors live on a grid at x>=650, floor y=0,
// so groundHeightAt() can tell interior ground from exterior terrain.
import * as THREE from '../vendor/three.module.min.js';

export function buildWorld(scene, opts = {}) {
  const shadows = opts.shadows !== false;
  const density = opts.density || 1; // scale for trees / grass / particles
  const group = new THREE.Group();
  group.name = 'hogwarts-world';
  scene.add(group);

  // ---------- deterministic RNG ----------
  let seed = (opts.seed || 20261224) >>> 0;
  const rng = () => { seed |= 0; seed = (seed + 0x6D2B79F5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  const rr = (a, b) => a + rng() * (b - a);
  const pick = (arr) => arr[Math.floor(rng() * arr.length) % arr.length];
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const lerp = (a, b, t) => a + (b - a) * t;
  const smooth = (a, b, v) => { const t = clamp((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };

  // ---------- registries returned to the game ----------
  const colliders = [];
  const zones = [];
  const doors = [];
  const interactables = [];
  const anim = {
    flames: [], fireLights: [], paintings: [], banners: [], owls: [], clouds: [],
    mist: [], boats: [], tentacles: [], clockHands: [], steam: [], smoke: [],
    staircase: null, fountainJets: [], spider: null, trainLamp: null,
  };
  function addCollider(cx, cy, cz, w, h, d) {
    colliders.push({ min: new THREE.Vector3(cx - w / 2, cy - h / 2, cz - d / 2), max: new THREE.Vector3(cx + w / 2, cy + h / 2, cz + d / 2) });
  }
  function colliderFor(x, y, z, w, h, d, ry = 0) {
    const c = Math.abs(Math.cos(ry)), s = Math.abs(Math.sin(ry));
    addCollider(x, y, z, w * c + d * s, h, w * s + d * c);
  }
  const addZone = (id, name, x, y, z, radius) => zones.push({ id, name, center: new THREE.Vector3(x, y, z), radius });
  const addDoor = (id, name, x, y, z, tx, ty, tz, label) => doors.push({
    id, name, position: new THREE.Vector3(x, y, z), target: new THREE.Vector3(tx, ty, tz), label: label || name,
  });
  const addInteract = (id, name, x, y, z, radius, kind) => interactables.push({
    id, name, position: new THREE.Vector3(x, y, z), radius, kind,
  });

  // ---------- procedural canvas textures ----------
  const hasDom = typeof document !== 'undefined' && document.createElement;
  function canvasTex(w, h, draw, rx = 1, ry = 1) {
    if (!hasDom) {
      const data = new Uint8Array([200, 200, 200, 255]);
      const t = new THREE.DataTexture(data, 1, 1); t.needsUpdate = true; return t;
    }
    const c = document.createElement('canvas'); c.width = w; c.height = h;
    draw(c.getContext('2d'), w, h);
    const t = new THREE.CanvasTexture(c);
    t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(rx, ry);
    t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
    return t;
  }
  let tSeed = 987654321;
  const trnd = () => { tSeed = (Math.imul(tSeed, 1103515245) + 12345) & 0x7fffffff; return tSeed / 0x7fffffff; };
  function speckle(g, w, h, n, cols, aMax = 0.16, sMax = 3) {
    for (let i = 0; i < n; i++) {
      g.globalAlpha = trnd() * aMax; g.fillStyle = cols[Math.floor(trnd() * cols.length)];
      g.fillRect(trnd() * w, trnd() * h, 1 + trnd() * sMax, 1 + trnd() * sMax);
    }
    g.globalAlpha = 1;
  }
  const stoneDraw = (base, dark, light) => (g, w, h) => {
    g.fillStyle = base; g.fillRect(0, 0, w, h);
    const bh = h / 8, bw = w / 4;
    for (let row = 0; row < 8; row++) {
      const off = (row % 2) * bw / 2;
      for (let col = -1; col < 5; col++) {
        const v = (trnd() - 0.5) * 26;
        g.fillStyle = `rgb(${base[0] + v | 0},${base[1] + v | 0},${base[2] + v * 0.8 | 0})`;
        g.fillRect(col * bw + off + 2, row * bh + 2, bw - 4, bh - 4);
        g.fillStyle = light; g.globalAlpha = 0.25; g.fillRect(col * bw + off + 2, row * bh + 2, bw - 4, 3); g.globalAlpha = 1;
      }
    }
    g.strokeStyle = dark; g.lineWidth = 3;
    for (let row = 0; row <= 8; row++) { g.beginPath(); g.moveTo(0, row * bh); g.lineTo(w, row * bh); g.stroke(); }
    speckle(g, w, h, 900, ['#000000', '#ffffff', '#5a5348']);
  };
  const texStone = canvasTex(256, 256, stoneDraw([138, 130, 116], '#4c463c', '#cfc6b2'), 3, 2);
  const texStoneDark = canvasTex(256, 256, stoneDraw([96, 94, 92], '#33322f', '#8f8c84'), 3, 2);
  const texStoneWarm = canvasTex(256, 256, stoneDraw([152, 132, 104], '#5d4c36', '#e2cda6'), 3, 2);
  const woodDraw = (base, dark) => (g, w, h) => {
    g.fillStyle = base; g.fillRect(0, 0, w, h);
    const pw = w / 6;
    for (let i = 0; i < 6; i++) {
      g.globalAlpha = 0.12 + trnd() * 0.15; g.fillStyle = trnd() > 0.5 ? '#000000' : '#ffffff';
      g.fillRect(i * pw, 0, pw, h); g.globalAlpha = 1;
      g.strokeStyle = dark; g.lineWidth = 2; g.strokeRect(i * pw + 1, -2, pw - 2, h + 4);
      for (let k = 0; k < 7; k++) {
        g.globalAlpha = 0.18; g.strokeStyle = dark; g.lineWidth = 1;
        g.beginPath(); const x = i * pw + 3 + trnd() * (pw - 6);
        g.moveTo(x, 0); g.bezierCurveTo(x + 3, h * 0.3, x - 3, h * 0.6, x + 2, h); g.stroke(); g.globalAlpha = 1;
      }
    }
    speckle(g, w, h, 250, ['#000000', '#ffe9c4'], 0.1);
  };
  const texWood = canvasTex(256, 256, woodDraw('#7a5636', '#4a331e'), 2, 2);
  const texWoodDark = canvasTex(256, 256, woodDraw('#4e3822', '#2c1e10'), 2, 2);
  const texWoodFloor = canvasTex(256, 256, woodDraw('#8a6a42', '#5a4226'), 6, 6);
  const roofDraw = (base, dark) => (g, w, h) => {
    g.fillStyle = base; g.fillRect(0, 0, w, h);
    const rh = h / 10, rw = w / 8;
    for (let row = 0; row < 10; row++) for (let col = -1; col < 9; col++) {
      const off = (row % 2) * rw / 2, v = (trnd() - 0.5) * 30;
      g.fillStyle = `rgba(${v > 0 ? 255 : 0},${v > 0 ? 255 : 0},${v > 0 ? 255 : 0},${Math.abs(v) / 160})`;
      g.fillRect(col * rw + off, row * rh, rw - 2, rh - 2);
    }
    g.strokeStyle = dark; g.lineWidth = 2;
    for (let row = 0; row <= 10; row++) { g.beginPath(); g.moveTo(0, row * rh); g.lineTo(w, row * rh); g.stroke(); }
    speckle(g, w, h, 400, ['#000000', '#ffffff'], 0.12);
  };
  const texRoof = canvasTex(256, 256, roofDraw('#3d4657', '#232a36'), 3, 3);
  const texRoofRed = canvasTex(256, 256, roofDraw('#7a4034', '#4c271e'), 3, 3);
  const texRoofThatch = canvasTex(256, 256, (g, w, h) => {
    g.fillStyle = '#8a713f'; g.fillRect(0, 0, w, h);
    for (let i = 0; i < 2600; i++) {
      g.globalAlpha = 0.25 + trnd() * 0.4; g.strokeStyle = pick(['#6b5527', '#a8894e', '#c2a35e', '#57431e']);
      const x = trnd() * w, y = trnd() * h; g.beginPath(); g.moveTo(x, y); g.lineTo(x + (trnd() - 0.5) * 6, y + 14 + trnd() * 20); g.stroke();
    }
    g.globalAlpha = 1;
  }, 3, 2);
  const texGrass = canvasTex(256, 256, (g, w, h) => {
    g.fillStyle = '#4a7a34'; g.fillRect(0, 0, w, h);
    for (let i = 0; i < 3200; i++) {
      g.globalAlpha = 0.3 + trnd() * 0.5; g.strokeStyle = pick(['#38602a', '#5c9440', '#6fae4c', '#2e5224', '#86b85e']);
      const x = trnd() * w, y = trnd() * h; g.beginPath(); g.moveTo(x, y); g.lineTo(x + (trnd() - 0.5) * 4, y - 3 - trnd() * 5); g.stroke();
    }
    g.globalAlpha = 1; speckle(g, w, h, 200, ['#7a6a42', '#2e4a22'], 0.15, 5);
  }, 90, 90);
  const texDirt = canvasTex(256, 256, (g, w, h) => {
    g.fillStyle = '#8a7350'; g.fillRect(0, 0, w, h);
    speckle(g, w, h, 2400, ['#6e5a3c', '#a68c60', '#5a4a30', '#bfa678'], 0.35, 4);
    for (let i = 0; i < 60; i++) { g.globalAlpha = 0.5; g.fillStyle = '#9a958c'; g.beginPath(); g.ellipse(trnd() * w, trnd() * h, 2 + trnd() * 5, 1.5 + trnd() * 3, trnd() * 3, 0, 7); g.fill(); }
    g.globalAlpha = 1;
  }, 1, 8);
  const texCobble = canvasTex(256, 256, (g, w, h) => {
    g.fillStyle = '#55504a'; g.fillRect(0, 0, w, h);
    for (let row = 0; row < 8; row++) for (let col = 0; col < 8; col++) {
      const v = (trnd() - 0.5) * 36;
      g.fillStyle = `rgb(${122 + v | 0},${116 + v | 0},${106 + v | 0})`;
      g.beginPath(); g.ellipse(col * 32 + 16 + (row % 2) * 8 - 4, row * 32 + 16, 14, 12, 0, 0, 7); g.fill();
      g.globalAlpha = 0.25; g.fillStyle = '#ffffff'; g.beginPath(); g.ellipse(col * 32 + 11, row * 32 + 10, 6, 4, -0.6, 0, 7); g.fill(); g.globalAlpha = 1;
    }
    speckle(g, w, h, 500, ['#000000', '#ffffff'], 0.1);
  }, 4, 10);
  const texChecker = canvasTex(256, 256, (g, w, h) => {
    for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) {
      g.fillStyle = (i + j) % 2 ? '#2e2c30' : '#ddd6c4'; g.fillRect(i * 64, j * 64, 64, 64);
    }
    speckle(g, w, h, 700, ['#8a8474', '#4a463e'], 0.14, 3);
  }, 8, 8);
  const texPlaster = canvasTex(256, 256, (g, w, h) => {
    g.fillStyle = '#c9b694'; g.fillRect(0, 0, w, h);
    speckle(g, w, h, 1600, ['#b39d76', '#e4d4ae', '#9a845e'], 0.2, 5);
  }, 3, 2);
  function windowTexDraw(glow, frame) {
    return (g, w, h) => {
      g.clearRect(0, 0, w, h);
      g.fillStyle = frame;
      g.beginPath(); g.moveTo(6, h); g.lineTo(6, h * 0.32); g.quadraticCurveTo(w / 2, -h * 0.08, w - 6, h * 0.32); g.lineTo(w - 6, h); g.closePath(); g.fill();
      const grad = g.createLinearGradient(0, 0, 0, h);
      grad.addColorStop(0, glow[0]); grad.addColorStop(0.6, glow[1]); grad.addColorStop(1, glow[2]);
      g.fillStyle = grad;
      g.beginPath(); g.moveTo(14, h - 4); g.lineTo(14, h * 0.34); g.quadraticCurveTo(w / 2, h * 0.02, w - 14, h * 0.34); g.lineTo(w - 14, h - 4); g.closePath(); g.fill();
      g.strokeStyle = frame; g.lineWidth = 5;
      g.beginPath(); g.moveTo(w / 2, h * 0.06); g.lineTo(w / 2, h); g.stroke();
      for (const fy of [0.38, 0.58, 0.78]) { g.beginPath(); g.moveTo(12, h * fy); g.lineTo(w - 12, h * fy); g.stroke(); }
      g.globalAlpha = 0.35; g.fillStyle = '#ffffff';
      g.beginPath(); g.moveTo(w * 0.2, h); g.lineTo(w * 0.45, h * 0.15); g.lineTo(w * 0.58, h * 0.15); g.lineTo(w * 0.34, h); g.closePath(); g.fill();
      g.globalAlpha = 1;
    };
  }
  const texWindowWarm = canvasTex(96, 160, windowTexDraw(['#ffe9b0', '#ffb84e', '#e07f22'], '#3a2e20'));
  const texWindowBlue = canvasTex(96, 160, windowTexDraw(['#cfe6ff', '#7fa8d8', '#3d5a86'], '#2c3440'));
  const texWindowGreen = canvasTex(96, 160, windowTexDraw(['#b8ffd8', '#4ec98a', '#1e6e4c'], '#20382c'));
  function signTex(title, sub, bg = '#3d2a18', fg = '#f2d492') {
    return canvasTex(512, 160, (g, w, h) => {
      g.fillStyle = bg; g.fillRect(0, 0, w, h);
      speckle(g, w, h, 500, ['#000000', '#ffffff'], 0.08, 4);
      g.strokeStyle = fg; g.lineWidth = 5; g.strokeRect(10, 10, w - 20, h - 20);
      g.lineWidth = 1.5; g.strokeRect(20, 20, w - 40, h - 40);
      g.fillStyle = fg; g.textAlign = 'center'; g.textBaseline = 'middle';
      let size = 58; g.font = `bold ${size}px Georgia, serif`;
      while (g.measureText(title).width > w - 70 && size > 22) { size -= 4; g.font = `bold ${size}px Georgia, serif`; }
      g.fillText(title, w / 2, sub ? h * 0.38 : h * 0.52);
      if (sub) { g.font = 'italic 30px Georgia, serif'; g.globalAlpha = 0.9; g.fillText(sub, w / 2, h * 0.72); g.globalAlpha = 1; }
    });
  }
  function paintingTex(hue, kind) {
    return canvasTex(192, 256, (g, w, h) => {
      const grad = g.createLinearGradient(0, 0, 0, h);
      grad.addColorStop(0, `hsl(${hue},42%,${kind === 'landscape' ? 52 : 30}%)`);
      grad.addColorStop(1, `hsl(${hue + 24},48%,14%)`);
      g.fillStyle = grad; g.fillRect(0, 0, w, h);
      if (kind === 'landscape') {
        g.fillStyle = `hsl(${hue + 40},30%,72%)`; g.beginPath(); g.arc(w * 0.74, h * 0.2, 17, 0, 7); g.fill();
        g.fillStyle = `hsl(${hue},36%,26%)`;
        g.beginPath(); g.moveTo(0, h * 0.72); g.lineTo(w * 0.34, h * 0.4); g.lineTo(w * 0.58, h * 0.66); g.lineTo(w * 0.8, h * 0.46); g.lineTo(w, h * 0.7); g.lineTo(w, h); g.lineTo(0, h); g.fill();
        g.fillStyle = '#241d16';
        g.fillRect(w * 0.44, h * 0.5, 12, 34); g.beginPath(); g.moveTo(w * 0.44 - 4, h * 0.5); g.lineTo(w * 0.44 + 6, h * 0.4); g.lineTo(w * 0.44 + 16, h * 0.5); g.fill();
        g.fillStyle = '#ffd98a'; g.fillRect(w * 0.44 + 4, h * 0.56, 4, 6);
      } else {
        g.fillStyle = `hsl(${hue},30%,20%)`; g.beginPath(); g.ellipse(w / 2, h * 0.52, w * 0.36, h * 0.4, 0, 0, 7); g.fill();
        g.fillStyle = `hsl(${hue + 180},34%,${24 + trnd() * 18}%)`;
        g.beginPath(); g.moveTo(w * 0.2, h); g.quadraticCurveTo(w / 2, h * 0.52, w * 0.8, h); g.closePath(); g.fill();
        g.fillStyle = '#e8c39a'; g.beginPath(); g.ellipse(w / 2, h * 0.4, w * 0.15, h * 0.13, 0, 0, 7); g.fill();
        g.fillStyle = `hsl(${hue + 30},40%,${16 + trnd() * 14}%)`;
        g.beginPath(); g.ellipse(w / 2, h * 0.3, w * 0.17, h * 0.09, 0, Math.PI, 0); g.fill();
        g.fillRect(w * 0.31, h * 0.3, 7, h * 0.2); g.fillRect(w * 0.66, h * 0.3, 7, h * 0.2);
        g.fillStyle = '#2c2018';
        g.beginPath(); g.arc(w * 0.45, h * 0.4, 2.6, 0, 7); g.arc(w * 0.55, h * 0.4, 2.6, 0, 7); g.fill();
        g.strokeStyle = '#9a6248'; g.lineWidth = 2.4;
        g.beginPath(); g.arc(w / 2, h * 0.455, 8, 0.25, Math.PI - 0.25); g.stroke();
        g.fillStyle = '#f2d492'; g.beginPath(); g.arc(w / 2, h * 0.62, 6, 0, 7); g.fill();
      }
      g.strokeStyle = 'rgba(242,212,146,0.85)'; g.lineWidth = 4; g.strokeRect(5, 5, w - 10, h - 10);
      speckle(g, w, h, 260, ['#000000', '#fff2cf'], 0.1, 3);
    });
  }
  function bannerTex(bg, fg, letter, motto) {
    return canvasTex(192, 320, (g, w, h) => {
      g.fillStyle = bg; g.fillRect(0, 0, w, h);
      g.fillStyle = fg; g.globalAlpha = 0.9;
      g.fillRect(0, 0, w, 14); g.fillRect(0, h - 42, w, 10);
      g.globalAlpha = 1; g.strokeStyle = fg; g.lineWidth = 5; g.strokeRect(10, 10, w - 20, h - 20);
      g.beginPath(); g.moveTo(w / 2, 52); g.lineTo(w - 42, 78); g.lineTo(w - 42, 168);
      g.quadraticCurveTo(w / 2, 222, 42, 168); g.lineTo(42, 78); g.closePath();
      g.fillStyle = 'rgba(0,0,0,0.28)'; g.fill(); g.stroke();
      g.fillStyle = fg; g.textAlign = 'center';
      g.font = 'bold 104px Georgia, serif'; g.fillText(letter, w / 2, 176);
      g.font = 'bold 25px Georgia, serif';
      const words = motto.split(' ');
      words.forEach((word, i) => g.fillText(word, w / 2, 248 + i * 30));
      speckle(g, w, h, 300, ['#000000'], 0.12, 3);
    });
  }
  function boardTex(title, lines) {
    return canvasTex(512, 320, (g, w, h) => {
      g.fillStyle = '#24382e'; g.fillRect(0, 0, w, h);
      speckle(g, w, h, 900, ['#ffffff'], 0.05, 4);
      g.fillStyle = '#f4ecd8'; g.textAlign = 'center';
      g.font = 'bold 44px Georgia, serif'; g.fillText(title, w / 2, 62);
      g.strokeStyle = 'rgba(244,236,216,0.7)'; g.lineWidth = 2;
      g.beginPath(); g.moveTo(70, 84); g.lineTo(w - 70, 84); g.stroke();
      g.font = '30px Georgia, serif'; g.textAlign = 'left';
      lines.forEach((ln, i) => g.fillText(ln, 64, 132 + i * 42));
    });
  }
  const texClock = canvasTex(256, 256, (g, w, h) => {
    g.fillStyle = '#1d2430'; g.fillRect(0, 0, w, h);
    g.fillStyle = '#e9dfc4'; g.beginPath(); g.arc(128, 128, 112, 0, 7); g.fill();
    g.strokeStyle = '#8a6a2e'; g.lineWidth = 10; g.beginPath(); g.arc(128, 128, 108, 0, 7); g.stroke();
    g.fillStyle = '#2c2418'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.font = 'bold 34px Georgia, serif';
    const numerals = ['XII', 'I', 'II', 'III', 'IIII', 'V', 'VI', 'VII', 'VIII', 'IX', 'X', 'XI'];
    numerals.forEach((n, i) => { const a = i / 12 * Math.PI * 2 - Math.PI / 2; g.fillText(n, 128 + Math.cos(a) * 82, 128 + Math.sin(a) * 82); });
    g.fillStyle = '#8a6a2e'; g.beginPath(); g.arc(128, 128, 9, 0, 7); g.fill();
  });
  const texSprite = canvasTex(64, 64, (g, w, h) => {
    const grad = g.createRadialGradient(32, 32, 2, 32, 32, 30);
    grad.addColorStop(0, 'rgba(255,255,255,1)'); grad.addColorStop(0.5, 'rgba(255,255,255,0.55)'); grad.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = grad; g.fillRect(0, 0, w, h);
  });
  const texWeb = canvasTex(256, 256, (g, w, h) => {
    g.clearRect(0, 0, w, h); g.strokeStyle = 'rgba(235,240,245,0.8)'; g.lineWidth = 1.6;
    const cx = 128, cy = 128;
    for (let i = 0; i < 12; i++) { const a = i / 12 * Math.PI * 2; g.beginPath(); g.moveTo(cx, cy); g.lineTo(cx + Math.cos(a) * 128, cy + Math.sin(a) * 128); g.stroke(); }
    for (let r = 18; r < 130; r += 18) {
      g.beginPath();
      for (let i = 0; i <= 12; i++) { const a = i / 12 * Math.PI * 2; const x = cx + Math.cos(a) * r, y = cy + Math.sin(a) * r * 0.92 + 4; i ? g.lineTo(x, y) : g.moveTo(x, y); }
      g.stroke();
    }
  });
  function stripesTex(a, b) {
    return canvasTex(256, 256, (g, w, h) => {
      for (let i = 0; i < 8; i++) { g.fillStyle = i % 2 ? a : b; g.fillRect(i * 32, 0, 32, h); }
      speckle(g, w, h, 400, ['#000000', '#ffffff'], 0.08, 3);
    }, 2, 1);
  }

  // ---------- materials ----------
  const std = (o) => new THREE.MeshStandardMaterial(o);
  const matStone = std({ map: texStone, roughness: 0.95 });
  const matStoneDark = std({ map: texStoneDark, roughness: 0.97 });
  const matStoneWarm = std({ map: texStoneWarm, roughness: 0.95 });
  const matPlaster = std({ map: texPlaster, roughness: 0.92 });
  const matWood = std({ map: texWood, roughness: 0.85 });
  const matWoodDark = std({ map: texWoodDark, roughness: 0.88 });
  const matWoodFloor = std({ map: texWoodFloor, roughness: 0.8 });
  const matRoof = std({ map: texRoof, roughness: 0.9 });
  const matRoofRed = std({ map: texRoofRed, roughness: 0.9 });
  const matThatch = std({ map: texRoofThatch, roughness: 1 });
  const matDirt = std({ map: texDirt, roughness: 1, polygonOffset: true, polygonOffsetFactor: -2 });
  const matCobble = std({ map: texCobble, roughness: 0.95, polygonOffset: true, polygonOffsetFactor: -2 });
  const matChecker = std({ map: texChecker, roughness: 0.55 });
  const matGold = std({ color: 0xc9a227, roughness: 0.32, metalness: 0.85 });
  const matIron = std({ color: 0x2c2e33, roughness: 0.55, metalness: 0.7 });
  const matGlass = std({ color: 0x9fd4e8, roughness: 0.12, metalness: 0.1, transparent: true, opacity: 0.32, side: THREE.DoubleSide });
  const matLamp = std({ color: 0xffd98a, emissive: 0xffa63e, emissiveIntensity: 0.7, roughness: 0.4 });
  const matFlame = std({ color: 0xffc46b, emissive: 0xff7b1c, emissiveIntensity: 2.4, roughness: 0.6 });
  const matFlameCore = std({ color: 0xfff2c4, emissive: 0xffd76b, emissiveIntensity: 3.0, roughness: 0.6 });
  const matWindowWarm = std({ map: texWindowWarm, emissive: 0xffb84e, emissiveMap: texWindowWarm, emissiveIntensity: 0.55, transparent: true, alphaTest: 0.08, roughness: 0.4 });
  const matWindowBlue = std({ map: texWindowBlue, emissive: 0x6f9fd0, emissiveMap: texWindowBlue, emissiveIntensity: 0.35, transparent: true, alphaTest: 0.08, roughness: 0.4 });
  const matWindowGreen = std({ map: texWindowGreen, emissive: 0x2e9e6b, emissiveMap: texWindowGreen, emissiveIntensity: 0.5, transparent: true, alphaTest: 0.08, roughness: 0.4 });
  const tintCache = new Map();
  function tinted(base, color) {
    const key = base.uuid + color;
    if (!tintCache.has(key)) { const m = base.clone(); m.color = new THREE.Color(color); tintCache.set(key, m); }
    return tintCache.get(key);
  }
  const ambient = new THREE.AmbientLight(0xfff2dd, 0.32);
  group.add(ambient);
  const hemi = new THREE.HemisphereLight(0xbdd6f2, 0x4a5a3a, 0.28);
  group.add(hemi);

  // ---------- merged-geometry batch (vertex-coloured primitives) ----------
  const _m4 = new THREE.Matrix4(), _q = new THREE.Quaternion(), _e = new THREE.Euler(), _v = new THREE.Vector3(), _s = new THREE.Vector3(), _col = new THREE.Color();
  class GeoBatch {
    constructor() { this.items = []; }
    add(geom, x, y, z, color, sx = 1, sy = 1, sz = 1, rx = 0, ry = 0, rz = 0) {
      this.items.push({ geom, x, y, z, color, sx, sy, sz, rx, ry, rz }); return this;
    }
    box(w, h, d, x, y, z, color, ry = 0, rx = 0, rz = 0) { return this.add(GeoBatch.boxGeom, x, y, z, color, w, h, d, rx, ry, rz); }
    cyl(r, h, x, y, z, color, ry = 0, rx = 0, rz = 0, seg = 10) { return this.add(GeoBatch.cylGeom(seg), x, y, z, color, r, h, r, rx, ry, rz); }
    cone(r, h, x, y, z, color, ry = 0, rx = 0, rz = 0, seg = 10) { return this.add(GeoBatch.coneGeom(seg), x, y, z, color, r, h, r, rx, ry, rz); }
    sphere(r, x, y, z, color, sx = 1, sy = 1, sz = 1, ry = 0) { return this.add(GeoBatch.sphereGeom, x, y, z, color, r * sx, r * sy, r * sz, 0, ry, 0); }
    torus(r, tube, x, y, z, color, rx = 0, ry = 0, rz = 0) {
      const g = new THREE.TorusGeometry(r, tube, 8, 28);
      return this.add(g, x, y, z, color, 1, 1, 1, rx, ry, rz);
    }
    prism(w, h, d, x, y, z, color, ry = 0) { return this.add(prismGeometry(1, 1, 1), x, y, z, color, w, h, d, 0, ry, 0); }
    buildGeometry() {
      let vTotal = 0, iTotal = 0;
      const prepared = this.items.map((it) => {
        const g = it.geom;
        vTotal += g.attributes.position.count;
        iTotal += g.index ? g.index.count : g.attributes.position.count;
        return { it, g };
      });
      const pos = new Float32Array(vTotal * 3), nor = new Float32Array(vTotal * 3);
      const uv = new Float32Array(vTotal * 2), col = new Float32Array(vTotal * 3);
      const idx = new Uint32Array(iTotal);
      let vOff = 0, iOff = 0;
      for (const { it, g } of prepared) {
        _e.set(it.rx, it.ry, it.rz); _q.setFromEuler(_e);
        _m4.compose(_v.set(it.x, it.y, it.z), _q, _s.set(it.sx, it.sy, it.sz));
        const e = _m4.elements;
        const nm = new THREE.Matrix3().getNormalMatrix(_m4).elements;
        const gp = g.attributes.position.array, gn = g.attributes.normal.array;
        const count = g.attributes.position.count;
        _col.set(it.color);
        for (let i = 0; i < count; i++) {
          const px = gp[i * 3], py = gp[i * 3 + 1], pz = gp[i * 3 + 2];
          const o3 = (vOff + i) * 3;
          pos[o3] = e[0] * px + e[4] * py + e[8] * pz + e[12];
          pos[o3 + 1] = e[1] * px + e[5] * py + e[9] * pz + e[13];
          pos[o3 + 2] = e[2] * px + e[6] * py + e[10] * pz + e[14];
          const nx = gn[i * 3], ny = gn[i * 3 + 1], nz = gn[i * 3 + 2];
          let tx = nm[0] * nx + nm[3] * ny + nm[6] * nz;
          let ty = nm[1] * nx + nm[4] * ny + nm[7] * nz;
          let tz = nm[2] * nx + nm[5] * ny + nm[8] * nz;
          const il = 1 / (Math.hypot(tx, ty, tz) || 1);
          nor[o3] = tx * il; nor[o3 + 1] = ty * il; nor[o3 + 2] = tz * il;
          col[o3] = _col.r; col[o3 + 1] = _col.g; col[o3 + 2] = _col.b;
        }
        if (g.attributes.uv) uv.set(g.attributes.uv.array, vOff * 2);
        if (g.index) { for (let i = 0; i < g.index.count; i++) idx[iOff + i] = g.index.array[i] + vOff; iOff += g.index.count; }
        else { for (let i = 0; i < count; i++) idx[iOff + i] = i + vOff; iOff += count; }
        vOff += count;
      }
      const out = new THREE.BufferGeometry();
      out.setAttribute('position', new THREE.BufferAttribute(pos, 3));
      out.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
      out.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
      out.setAttribute('color', new THREE.BufferAttribute(col, 3));
      out.setIndex(new THREE.BufferAttribute(idx, 1));
      out.computeBoundingSphere();
      return out;
    }
    buildMesh(material, cast = true, receive = true) {
      const mesh = new THREE.Mesh(this.buildGeometry(), material || GeoBatch.material);
      mesh.castShadow = cast && shadows; mesh.receiveShadow = receive;
      return mesh;
    }
    buildChunked(parent, cell = 160) {
      const cells = new Map();
      for (const it of this.items) {
        const key = Math.floor(it.x / cell) + ':' + Math.floor(it.z / cell);
        if (!cells.has(key)) cells.set(key, []);
        cells.get(key).push(it);
      }
      let built = 0;
      for (const items of cells.values()) {
        const sub = new GeoBatch();
        sub.items = items;
        const mesh = sub.buildMesh(null, false, true);
        mesh.name = 'world-batch';
        parent.add(mesh);
        built++;
      }
      return built;
    }
  }
  GeoBatch.boxGeom = new THREE.BoxGeometry(1, 1, 1);
  GeoBatch.sphereGeom = new THREE.SphereGeometry(1, 9, 7);
  GeoBatch._cyl = new Map(); GeoBatch._cone = new Map();
  GeoBatch.cylGeom = (seg) => { if (!GeoBatch._cyl.has(seg)) GeoBatch._cyl.set(seg, new THREE.CylinderGeometry(1, 1, 1, seg)); return GeoBatch._cyl.get(seg); };
  GeoBatch.coneGeom = (seg) => { if (!GeoBatch._cone.has(seg)) GeoBatch._cone.set(seg, new THREE.ConeGeometry(1, 1, seg)); return GeoBatch._cone.get(seg); };
  GeoBatch.material = std({ vertexColors: true, roughness: 0.88, metalness: 0.04 });
  const batch = new GeoBatch(); // all static coloured primitives, one draw call

  function prismGeometry(w, h, d) {
    // Gable roof: ridge along z, base centred at origin, apex at +h/2.
    const x = w / 2, y = h / 2, z = d / 2;
    const A = [-x, -y, -z], B = [x, -y, -z], C = [0, y, -z], D = [-x, -y, z], E = [x, -y, z], F = [0, y, z];
    const tris = [
      A, C, B, D, E, F,           // gable ends
      A, D, F, A, F, C,           // left slope
      B, C, F, B, F, E,           // right slope
      A, B, E, A, E, D,           // underside
    ];
    const posArr = [], uvArr = [];
    tris.forEach((p, i) => { posArr.push(p[0], p[1], p[2]); uvArr.push((i % 3) * 0.5, Math.floor(i / 3) % 2); });
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(posArr), 3));
    g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(uvArr), 2));
    g.computeVertexNormals();
    return g;
  }

  // ---------- small building helpers ----------
  function M(geom, mat, x, y, z, o = {}) {
    const mesh = new THREE.Mesh(geom, mat);
    mesh.position.set(x, y, z);
    if (o.rx) mesh.rotation.x = o.rx;
    if (o.ry) mesh.rotation.y = o.ry;
    if (o.rz) mesh.rotation.z = o.rz;
    if (o.scale) mesh.scale.set(o.scale[0], o.scale[1], o.scale[2]);
    mesh.castShadow = shadows && o.cast !== false;
    mesh.receiveShadow = o.receive !== false;
    (o.parent || group).add(mesh);
    if (o.collider) colliderFor(x, y, z, o.collider[0], o.collider[1], o.collider[2], o.ry || 0);
    return mesh;
  }
  const B = (w, h, d, x, y, z, mat, o = {}) => M(new THREE.BoxGeometry(w, h, d), mat, x, y, z, o);
  const CY = (rt, rb, h, seg, x, y, z, mat, o = {}) => M(new THREE.CylinderGeometry(rt, rb, h, seg), mat, x, y, z, o);
  const CO = (r, h, seg, x, y, z, mat, o = {}) => M(new THREE.ConeGeometry(r, h, seg), mat, x, y, z, o);
  const SP = (r, x, y, z, mat, o = {}) => M(new THREE.SphereGeometry(r, o.seg || 14, o.seg2 || 10), mat, x, y, z, o);
  // batch shortcuts with optional collider
  function bx(w, h, d, x, y, z, color, o = {}) {
    batch.box(w, h, d, x, y, z, color, o.ry || 0, o.rx || 0, o.rz || 0);
    if (o.collider) colliderFor(x, y, z, w, h, d, o.ry || 0);
  }
  function bc(r, h, x, y, z, color, o = {}) {
    batch.cyl(r, h, x, y, z, color, o.ry || 0, o.rx || 0, o.rz || 0, o.seg || 10);
    if (o.collider) addCollider(x, y, z, r * 2, h, r * 2);
  }
  function bcone(r, h, x, y, z, color, o = {}) { batch.cone(r, h, x, y, z, color, o.ry || 0, o.rx || 0, o.rz || 0, o.seg || 10); }
  function bsph(r, x, y, z, color, o = {}) {
    batch.sphere(r, x, y, z, color, o.sx || 1, o.sy || 1, o.sz || 1, o.ry || 0);
    if (o.collider) addCollider(x, y, z, r * 2 * (o.sx || 1), r * 2 * (o.sy || 1), r * 2 * (o.sz || 1));
  }
  // rotate a local offset (dx,dz) by ry and add to a centre
  function L(cx, cz, ry, dx, dz) {
    const c = Math.cos(ry), s = Math.sin(ry);
    return [cx + dx * c + dz * s, cz - dx * s + dz * c];
  }

  // instanced collections filled during the build, realised at the end
  const bookInst = [], candleInst = [], windowInst = [], windowBlueInst = [], windowGreenInst = [];
  const treeSpots = [], rockSpots = [], grassSpots = [], flowerSpots = [], sleeperSpots = [], postSpots = [];
  function windowsRow(cx, cy, cz, ry, count, spacing, w = 1.4, h = 2.6, kind = 'warm') {
    const list = kind === 'blue' ? windowBlueInst : kind === 'green' ? windowGreenInst : windowInst;
    for (let i = 0; i < count; i++) {
      const dx = (i - (count - 1) / 2) * spacing;
      const [x, z] = L(cx, cz, ry, dx, 0);
      list.push({ x, y: cy, z, ry, w, h });
    }
  }
  function signPlane(title, sub, x, y, z, ry, w = 4.4, bg, fg, parent) {
    const mat = std({ map: signTex(title, sub, bg, fg), roughness: 0.85 });
    const g = new THREE.Group(); g.position.set(x, y, z); g.rotation.y = ry;
    const p1 = new THREE.Mesh(new THREE.PlaneGeometry(w, w * 0.3125), mat);
    p1.position.z = 0.06; p1.castShadow = shadows;
    const p2 = p1.clone(); p2.rotation.y = Math.PI; p2.position.z = -0.06;
    if (!parent) bx(w + 0.15, w * 0.3125 + 0.15, 0.09, x, y, z, 0x4e3a26, { ry });
    g.add(p1, p2); (parent || group).add(g);
    return g;
  }
  function doorVisual(x, y, z, ry, w = 1.8, h = 3.1, color = 0x4a3220) {
    const [fx, fz] = L(x, z, ry, 0, 0.1);
    bx(w + 0.5, h + 0.45, 0.24, x, y + (h + 0.45) / 2, z, 0x6b5a42, { ry });
    bx(w, h, 0.16, fx, y + h / 2, fz, color, { ry });
    bx(w * 0.44, h * 0.72, 0.06, ...(() => { const [px, pz] = L(x, z, ry, -w * 0.24, 0.2); return [px, y + h * 0.52, pz]; })(), 0x3a2818, { ry });
    bx(w * 0.44, h * 0.72, 0.06, ...(() => { const [px, pz] = L(x, z, ry, w * 0.24, 0.2); return [px, y + h * 0.52, pz]; })(), 0x3a2818, { ry });
    const [kx, kz] = L(x, z, ry, w * 0.36, 0.3);
    bsph(0.09, kx, y + h * 0.48, kz, 0xc9a227);
    const [ax, az] = L(x, z, ry, 0, 0.12);
    bcone(w * 0.72, 0.7, ax, y + h + 0.75, az, 0x6b5a42, { ry, seg: 4 });
  }
  function torch(x, y, z, ry = 0, withLight = false, lightColor = 0xff9a3e) {
    const [tx, tz] = L(x, z, ry, 0, 0.34);
    bc(0.05, 0.85, tx, y, tz, 0x2c2e33, { rx: 0.35, ry });
    bcone(0.17, 0.3, tx, y + 0.42, tz, 0x3a3d42, { seg: 8 });
    const flame = CO(0.17, 0.62, 8, tx, y + 0.78, tz, matFlame, { cast: false, receive: false });
    const core = CO(0.09, 0.4, 8, tx, y + 0.72, tz, matFlameCore, { cast: false, receive: false });
    anim.flames.push({ mesh: flame, core, phase: rng() * 9, base: 1 });
    if (withLight) {
      const pl = new THREE.PointLight(lightColor, 14, 20, 1.8);
      pl.position.set(tx, y + 1, tz); group.add(pl);
      anim.fireLights.push({ light: pl, base: 14, phase: rng() * 9 });
    }
    return flame;
  }
  function lampPost(x, z, baseY) {
    bc(0.09, 3.4, x, baseY + 1.7, z, 0x23262b, { seg: 8, collider: true });
    bcone(0.42, 0.4, x, baseY + 3.85, z, 0x23262b, { seg: 6 });
    SP(0.27, x, baseY + 3.45, z, matLamp, { cast: false });
    bx(0.55, 0.08, 0.55, x, baseY + 3.12, z, 0x23262b);
  }
  function painting(x, y, z, ry, w = 1.5, h = 2.1, kind = 'portrait') {
    const hue = Math.floor(rr(0, 360));
    const mat = std({ map: paintingTex(hue, kind), emissive: 0xffffff, emissiveMap: null, emissiveIntensity: 0, roughness: 0.75 });
    mat.emissiveMap = mat.map;
    const [px, pz] = L(x, z, ry, 0, 0.09);
    bx(w + 0.24, h + 0.24, 0.1, x, y, z, pick([0x8a6a2e, 0x5d4426, 0xa8823c]), { ry });
    M(new THREE.PlaneGeometry(w, h), mat, px, y, pz, { ry, cast: false });
    anim.paintings.push({ mat, phase: rng() * 9 });
    return mat;
  }
  function banner(x, y, z, ry, bg, fg, letter, motto, w = 1.7, h = 2.9) {
    const mat = std({ map: bannerTex(bg, fg, letter, motto), side: THREE.DoubleSide, roughness: 0.95 });
    const geom = new THREE.PlaneGeometry(w, h, 1, 6);
    geom.translate(0, -h / 2, 0);
    const mesh = M(geom, mat, x, y, z, { ry, cast: false });
    const [rx2, rz2] = [x, z];
    bc(0.045, w + 0.5, rx2, y + 0.05, rz2, 0x8a6a2e, { rz: Math.PI / 2, ry });
    anim.banners.push({ mesh, phase: rng() * 9, baseRy: ry });
    return mesh;
  }
  const HOUSES = {
    gryffindor: { name: 'Gryffindor', bg: '#7a1f24', fg: '#e8b64c', letter: 'G', motto: 'BRAVE AT HEART', color: 0x7a1f24, accent: 0xe8b64c },
    slytherin: { name: 'Slytherin', bg: '#173d2c', fg: '#c8cdd2', letter: 'S', motto: 'CUNNING AND AMBITION', color: 0x1e5c40, accent: 0xc8cdd2 },
    ravenclaw: { name: 'Ravenclaw', bg: '#1d3557', fg: '#c9973f', letter: 'R', motto: 'WIT BEYOND MEASURE', color: 0x24466e, accent: 0xc9973f },
    hufflepuff: { name: 'Hufflepuff', bg: '#d9a82e', fg: '#2c2418', letter: 'H', motto: 'LOYAL AND TRUE', color: 0xd9a82e, accent: 0x2c2418 },
  };

  // ---------- layout constants & interior room grid ----------
  const CASTLE_Y = 8;
  const LAKE = { x: 215, z: 135, r: 100 };
  const waterLevel = -0.5;
  const HOGSMEADE = { x: -280, z: 175 };
  const QUIDDITCH = { x: 235, z: -155 };
  const STATION = { x: -170, z: 262 };
  const HAGRID = { x: 104, z: 100 };
  const ROOM_DEFS = [
    ['greatHall', 'Great Hall', 46, 27, 13], ['entranceHall', 'Entrance Hall', 32, 25, 14],
    ['potions', 'Potions Classroom', 25, 19, 7], ['charms', 'Charms Classroom', 25, 19, 8],
    ['transfiguration', 'Transfiguration Classroom', 25, 19, 8], ['dada', 'Defence Against the Dark Arts', 27, 19, 8],
    ['herbology', 'Herbology Greenhouse', 32, 17, 9], ['library', 'Library', 42, 27, 10],
    ['gryffindor', 'Gryffindor Common Room', 27, 21, 8], ['slytherin', 'Slytherin Common Room', 27, 21, 7],
    ['ravenclaw', 'Ravenclaw Common Room', 27, 21, 9], ['hufflepuff', 'Hufflepuff Common Room', 25, 21, 7],
    ['hospital', 'Hospital Wing', 34, 19, 8], ['headmaster', "Headmaster's Office", 21, 21, 9],
    ['owlery', 'Owlery', 19, 19, 12], ['kitchens', 'Hogwarts Kitchens', 38, 23, 8],
    ['roomRequirement', 'Room of Requirement', 29, 23, 9], ['chamber', 'Chamber of Secrets', 21, 54, 12],
    ['threeBroomsticks', 'The Three Broomsticks', 25, 19, 7], ['honeydukes', 'Honeydukes', 21, 17, 6.5],
    ['zonkos', "Zonko's Joke Shop", 21, 17, 6.5], ['hogsHead', "The Hog's Head", 21, 17, 6.5],
    ['hagridHut', "Hagrid's Hut", 15, 15, 6],
  ];
  const rooms = {};
  ROOM_DEFS.forEach(([id, name, w, d, h], i) => {
    const cx = 700 + (i % 5) * 130, cz = -260 + Math.floor(i / 5) * 130;
    rooms[id] = {
      id, name, w, d, h, cx, cz,
      entrance: new THREE.Vector3(cx, 0.2, cz + d / 2 - 3.6),
      doorPos: new THREE.Vector3(cx, 0.2, cz + d / 2 - 1.1),
    };
  });
  const roomReturns = {}; // roomId -> {x,y,z,name,label} for its back door
  function linkToRoom(id, name, x, y, z, roomId, label, returnPos, returnName) {
    const r = rooms[roomId];
    addDoor(id, name, x, y, z, r.entrance.x, r.entrance.y, r.entrance.z, label || ('Enter ' + r.name));
    if (returnPos && !roomReturns[roomId]) {
      roomReturns[roomId] = { x: returnPos[0], y: returnPos[1], z: returnPos[2], name: returnName || 'Leave ' + r.name };
    }
  }

  // ---------- terrain ----------
  const FLATS = [
    { x: 0, z: -5, r: 108, h: CASTLE_Y }, { x: 0, z: 72, r: 58, h: CASTLE_Y },
    { x: HOGSMEADE.x, z: HOGSMEADE.z, r: 102, h: 2 }, { x: STATION.x, z: STATION.z + 12, r: 62, h: 0 },
    { x: QUIDDITCH.x, z: QUIDDITCH.z, r: 98, h: 4 }, { x: HAGRID.x, z: HAGRID.z, r: 32, h: 2.5 },
    { x: -120, z: -250, r: 34, h: 6 }, { x: -185, z: -95, r: 30, h: 5 },
  ];
  function groundHeightAt(x, z) {
    if (x > 560) return 0; // interior grid floor
    const d = Math.hypot(x, z);
    const amp = smooth(115, 400, d);
    let h = 2 + amp * (Math.sin(x * 0.011 + 1.7) * 7 + Math.cos(z * 0.013 - 0.6) * 6 + Math.sin((x + z) * 0.006) * 5);
    h += smooth(360, 540, d) * 42; // rising rim toward the mountains
    if (z < -140) h += smooth(-140, -340, z) * 9; // forest rises to the north
    // Black Lake basin
    const dl = Math.hypot(x - LAKE.x, z - LAKE.z);
    if (dl < 175) {
      const lakeH = -5 + smooth(58, 118, dl) * 7.5;
      h = lerp(lakeH, h, smooth(118, 175, dl));
    }
    for (const f of FLATS) {
      const fd = Math.hypot(x - f.x, z - f.z);
      if (fd < f.r) h = lerp(h, f.h, smooth(f.r, f.r * 0.52, fd));
    }
    return h;
  }
  const gy = groundHeightAt;
  {
    const SIZE = 1150, SEG = 168;
    const geom = new THREE.PlaneGeometry(SIZE, SIZE, SEG, SEG);
    geom.rotateX(-Math.PI / 2);
    const pos = geom.attributes.position;
    const colors = new Float32Array(pos.count * 3);
    const cGrass = new THREE.Color(0xffffff), cDark = new THREE.Color(0x5d7a52);
    const cSand = new THREE.Color(0xd8c49a), cRock = new THREE.Color(0x8d8d90), cMud = new THREE.Color(0x7a6a4e);
    const tmpC = new THREE.Color();
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i), z = pos.getZ(i);
      const h = gy(x, z);
      pos.setY(i, h);
      const slope = Math.abs(gy(x + 4, z) - h) + Math.abs(gy(x, z + 4) - h);
      const dl = Math.hypot(x - LAKE.x, z - LAKE.z);
      const n = 0.82 + 0.36 * Math.abs(Math.sin(x * 0.35 + z * 0.21) * Math.cos(z * 0.3 - x * 0.12));
      tmpC.copy(cGrass).multiplyScalar(n);
      if (z < -130 || x < -190) tmpC.lerp(cDark, 0.55); // forest floor
      if (dl < 122 && h < 1.6) tmpC.lerp(cSand, smooth(1.6, -0.2, h) * 0.9);
      if (h < waterLevel + 0.4 && dl < 118) tmpC.lerp(cMud, 0.6);
      if (slope > 1.5 || h > 26) tmpC.lerp(cRock, clamp((slope - 1.2) * 0.5 + smooth(26, 48, h), 0, 0.9));
      colors[i * 3] = tmpC.r; colors[i * 3 + 1] = tmpC.g; colors[i * 3 + 2] = tmpC.b;
    }
    geom.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    geom.computeVertexNormals();
    const ground = new THREE.Mesh(geom, std({ map: texGrass, vertexColors: true, roughness: 1 }));
    ground.receiveShadow = true; ground.name = 'grounds';
    group.add(ground);
  }
  // paths as terrain-hugging ribbons
  const PATHS = [
    [[0, 92], [-14, 140], [-52, 188], [-108, 232], [STATION.x + 6, STATION.z - 4]],
    [[STATION.x - 4, STATION.z - 6], [-228, 232], [-262, 214], [HOGSMEADE.x, 222]],
    [[26, 84], [62, 92], [HAGRID.x - 12, HAGRID.z - 2], [126, 116]],
    [[44, 30], [104, -18], [164, -82], [QUIDDITCH.x - 62, QUIDDITCH.z + 18]],
    [[-30, 40], [-72, -6], [-104, -66], [-122, -132]],
    [[0, 92], [10, 150], [26, 214], [18, 292]],
    [[HOGSMEADE.x, 118], [HOGSMEADE.x, 232]],
  ];
  function ribbon(points, width, mat, yOff = 0.07, uvScale = 0.14) {
    const pts = [];
    for (let i = 0; i < points.length - 1; i++) {
      const [x1, z1] = points[i], [x2, z2] = points[i + 1];
      const len = Math.hypot(x2 - x1, z2 - z1), steps = Math.max(1, Math.ceil(len / 5));
      for (let s = 0; s < steps; s++) pts.push([lerp(x1, x2, s / steps), lerp(z1, z2, s / steps)]);
    }
    pts.push(points[points.length - 1]);
    const posArr = [], uvArr = [], idx = [];
    let dist = 0;
    pts.forEach(([x, z], i) => {
      const [nx, nz] = pts[Math.min(i + 1, pts.length - 1)], [px, pz] = pts[Math.max(i - 1, 0)];
      let dx = nx - px, dz = nz - pz; const dl = Math.hypot(dx, dz) || 1; dx /= dl; dz /= dl;
      if (i) dist += Math.hypot(x - pts[i - 1][0], z - pts[i - 1][1]);
      const ox = -dz * width / 2, oz = dx * width / 2;
      posArr.push(x - ox, gy(x - ox, z - oz) + yOff, z - oz, x + ox, gy(x + ox, z + oz) + yOff, z + oz);
      uvArr.push(0, dist * uvScale, 1, dist * uvScale);
      if (i) { const a = (i - 1) * 2; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
    });
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(posArr), 3));
    g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(uvArr), 2));
    g.setIndex(idx); g.computeVertexNormals();
    const mesh = new THREE.Mesh(g, mat);
    mesh.receiveShadow = true; group.add(mesh);
    return mesh;
  }
  PATHS.forEach((p, i) => ribbon(p, i === 6 ? 9 : 4.2, i === 6 ? matCobble : matDirt));
  // stream running from the lake toward the south fields
  ribbon([[128, 158], [92, 196], [58, 238], [34, 300], [30, 380]], 5.5,
    std({ color: 0x2e6e8e, roughness: 0.25, transparent: true, opacity: 0.8, polygonOffset: true, polygonOffsetFactor: -1 }), 0.1, 0.1);
  function distToPaths(x, z) {
    let best = 1e9;
    for (const p of PATHS) for (let i = 0; i < p.length - 1; i++) {
      const [x1, z1] = p[i], [x2, z2] = p[i + 1];
      const dx = x2 - x1, dz = z2 - z1, len2 = dx * dx + dz * dz || 1;
      const t = clamp(((x - x1) * dx + (z - z1) * dz) / len2, 0, 1);
      best = Math.min(best, Math.hypot(x - (x1 + dx * t), z - (z1 + dz * t)));
    }
    return best;
  }
  function isClear(x, z, pad = 0) {
    if (Math.hypot(x, z + 5) < 96 + pad) return false;
    if (Math.hypot(x - LAKE.x, z - LAKE.z) < 116 + pad) return false;
    if (Math.hypot((x - QUIDDITCH.x) / 1.25, z - QUIDDITCH.z) < 66 + pad) return false;
    if (Math.hypot(x - HOGSMEADE.x, z - HOGSMEADE.z) < 92 + pad) return false;
    if (Math.abs(x - STATION.x) < 78 + pad && Math.abs(z - (STATION.z + 14)) < 34 + pad) return false;
    if (Math.hypot(x - HAGRID.x, z - HAGRID.z) < 26 + pad) return false;
    if (distToPaths(x, z) < 6.5 + pad) return false;
    return true;
  }

  // ---------- generic building / tower helpers ----------
  function merlonsRect(cx, cz, w, d, y, ry, color = 0x7d7668) {
    const step = 1.7;
    const nx = Math.max(2, Math.floor(w / step)), nz = Math.max(2, Math.floor(d / step));
    for (let i = 0; i <= nx; i++) {
      const dx = -w / 2 + (i / nx) * w;
      for (const dz of [-d / 2, d / 2]) { const [x, z] = L(cx, cz, ry, dx, dz); bx(0.95, 0.85, 0.4, x, y, z, color, { ry }); }
    }
    for (let i = 1; i < nz; i++) {
      const dz = -d / 2 + (i / nz) * d;
      for (const dx of [-w / 2, w / 2]) { const [x, z] = L(cx, cz, ry, dx, dz); bx(0.4, 0.85, 0.95, x, y, z, color, { ry }); }
    }
  }
  function building(o) {
    const ry = o.ry || 0, baseY = o.baseY !== undefined ? o.baseY : gy(o.x, o.z);
    const w = o.w, d = o.d, h = o.h, roofH = o.roofH || Math.min(w, d) * 0.42;
    bx(w + 1.4, 3.2, d + 1.4, o.x, baseY - 1.2, o.z, 0x6e675c, { ry }); // foundation
    B(w, h, d, o.x, baseY + h / 2, o.z, o.wallMat || matPlaster, { ry, collider: [w, h, d] });
    // timber framing
    const trim = o.trim || 0x4a3826;
    for (const [dx, dz] of [[-w / 2, -d / 2], [w / 2, -d / 2], [-w / 2, d / 2], [w / 2, d / 2]]) {
      const [x, z] = L(o.x, o.z, ry, dx, dz); bx(0.42, h, 0.42, x, baseY + h / 2, z, trim, { ry });
    }
    for (const fy of [0.06, 0.52, 0.97]) {
      const [fx, fz] = L(o.x, o.z, ry, 0, d / 2 + 0.06);
      bx(w, 0.34, 0.14, fx, baseY + h * fy, fz, trim, { ry });
      const [bx2, bz2] = L(o.x, o.z, ry, 0, -d / 2 - 0.06);
      bx(w, 0.34, 0.14, bx2, baseY + h * fy, bz2, trim, { ry });
    }
    // roof
    if (o.roofType === 'cone') {
      CO(Math.max(w, d) * 0.74, roofH, 10, o.x, baseY + h + roofH / 2, o.z, o.roofMat || matRoof, { ry });
    } else if (o.roofType !== 'flat') {
      M(prismGeometry(w + 1.5, roofH, d + 1.5), o.roofMat || matRoofRed, o.x, baseY + h + roofH / 2 - 0.05, o.z,
        { ry: ry + (o.ridgeX ? Math.PI / 2 : 0) });
      // gable infill triangles are part of the prism; add finial
      const [fx, fz] = L(o.x, o.z, ry, 0, d / 2 + 0.4);
      bcone(0.22, 0.9, fx, baseY + h + roofH + 0.2, fz, trim, { seg: 6 });
    } else {
      bx(w + 0.8, 0.5, d + 0.8, o.x, baseY + h + 0.2, o.z, 0x6e675c, { ry });
      merlonsRect(o.x, o.z, w + 0.5, d + 0.5, baseY + h + 0.85, ry);
    }
    if (o.chimney !== false) {
      const [cx2, cz2] = L(o.x, o.z, ry, w * 0.28, -d * 0.1);
      bx(0.95, roofH + 2.2, 0.95, cx2, baseY + h + roofH * 0.55, cz2, 0x8a5a48, { ry });
      bx(1.25, 0.3, 1.25, cx2, baseY + h + roofH * 0.55 + (roofH + 2.2) / 2, cz2, 0x6e675c, { ry });
      if (o.smoke) anim.smoke.push(new THREE.Vector3(cx2, baseY + h + roofH * 0.55 + (roofH + 2.2) / 2 + 0.3, cz2));
    }
    // windows: front (+z local), back and sides
    const floors = o.floors || Math.max(1, Math.round(h / 3));
    const cols = Math.max(2, Math.floor(w / 3.1));
    for (let f = 0; f < floors; f++) {
      const wy = baseY + 2.1 + f * ((h - 2.4) / Math.max(1, floors - 0.4));
      for (let i = 0; i < cols; i++) {
        const dx = (i - (cols - 1) / 2) * (w / cols);
        if (f === 0 && Math.abs(dx - (o.doorDx || 0)) < 1.7) continue;
        const [x, z] = L(o.x, o.z, ry, dx, d / 2 + 0.07);
        windowInst.push({ x, y: wy, z, ry, w: 1.15, h: 1.9 });
        if (o.shutters) {
          for (const s of [-0.85, 0.85]) { const [sx, sz] = L(o.x, o.z, ry, dx + s, d / 2 + 0.05); bx(0.5, 1.9, 0.08, sx, wy, sz, o.shutters, { ry }); }
        }
        if (f === 0 && o.flowerBoxes) {
          const [fx, fz] = L(o.x, o.z, ry, dx, d / 2 + 0.32);
          bx(1.4, 0.34, 0.4, fx, wy - 1.1, fz, 0x5d4426, { ry });
          for (let k = 0; k < 4; k++) { const [px, pz] = L(o.x, o.z, ry, dx - 0.5 + k * 0.34, d / 2 + 0.32); bsph(0.17, px, wy - 0.86, pz, pick([0xc23b4e, 0xe8b64c, 0xe8e2f2, 0x7a4ec9])); }
        }
        const [bx3, bz3] = L(o.x, o.z, ry, dx, -d / 2 - 0.07);
        windowInst.push({ x: bx3, y: wy, z: bz3, ry: ry + Math.PI, w: 1.15, h: 1.9 });
      }
      const sideCols = Math.max(1, Math.floor(d / 3.4));
      for (let i = 0; i < sideCols; i++) {
        const dz = (i - (sideCols - 1) / 2) * (d / sideCols);
        const [x1, z1] = L(o.x, o.z, ry, w / 2 + 0.07, dz);
        windowInst.push({ x: x1, y: wy, z: z1, ry: ry + Math.PI / 2, w: 1.05, h: 1.8 });
        const [x2, z2] = L(o.x, o.z, ry, -w / 2 - 0.07, dz);
        windowInst.push({ x: x2, y: wy, z: z2, ry: ry - Math.PI / 2, w: 1.05, h: 1.8 });
      }
    }
    // door + porch + sign
    const doorDx = o.doorDx || 0;
    const [doorX, doorZ] = L(o.x, o.z, ry, doorDx, d / 2 + 0.1);
    doorVisual(doorX, baseY, doorZ, ry, o.doorW || 1.7, o.doorH || 2.9, o.doorColor || 0x4a3220);
    const [stepX, stepZ] = L(o.x, o.z, ry, doorDx, d / 2 + 0.75);
    bx(2.4, 0.32, 1.3, stepX, baseY + 0.05, stepZ, 0x7d7668, { ry });
    if (o.porch) {
      for (const s of [-1.7, 1.7]) { const [px, pz] = L(o.x, o.z, ry, doorDx + s, d / 2 + 1.7); bc(0.11, 3.1, px, baseY + 1.55, pz, trim, { seg: 8 }); }
      const [px, pz] = L(o.x, o.z, ry, doorDx, d / 2 + 0.95);
      M(prismGeometry(4.4, 1.1, 2.4), o.roofMat || matRoofRed, px, baseY + 3.55, pz, { ry });
    }
    if (o.sign) {
      const [sx, sz] = L(o.x, o.z, ry, doorDx, d / 2 + 0.42);
      signPlane(o.sign, o.signSub || '', sx, baseY + (o.signY || h - 0.75), sz, ry, Math.min(w * 0.86, 7.5), o.signBg, o.signFg);
    }
    const [frontX, frontZ] = L(o.x, o.z, ry, doorDx, d / 2 + 2.6);
    return { baseY, doorX, doorZ, frontX, frontZ, ry };
  }
  function tower(x, z, r, h, baseY, o = {}) {
    CY(r * 0.92, r, h, 14, x, baseY + h / 2, z, o.mat || matStone, { collider: [r * 1.8, h, r * 1.8] });
    CY(r * 1.08, r * 1.12, 1.1, 14, x, baseY + h - 0.4, z, o.mat || matStoneDark);
    const roofH = o.roofH || r * 1.9;
    if (o.flat) {
      CY(r * 1.02, r * 1.02, 0.5, 14, x, baseY + h + 0.25, z, matStoneDark);
      const n = Math.floor(r * 4.4);
      for (let i = 0; i < n; i++) {
        const a = (i / n) * Math.PI * 2;
        bx(0.8, 0.85, 0.38, x + Math.cos(a) * r * 0.98, baseY + h + 0.9, z + Math.sin(a) * r * 0.98, 0x7d7668, { ry: -a });
      }
    } else {
      CO(r * 1.28, roofH, 14, x, baseY + h + roofH / 2, z, o.roofMat || matRoof);
      bcone(0.16, 1.6, x, baseY + h + roofH + 0.6, z, 0xc9a227, { seg: 6 });
      bsph(0.3, x, baseY + h + roofH + 0.15, z, 0xc9a227);
    }
    const levels = o.levels || Math.max(2, Math.floor(h / 7));
    for (let lv = 0; lv < levels; lv++) {
      const wy = baseY + 4 + lv * ((h - 6) / Math.max(1, levels - 0.5));
      const count = o.windowsPerLevel || 4;
      for (let i = 0; i < count; i++) {
        const a = (i / count) * Math.PI * 2 + lv * 0.5 + (o.phase || 0);
        const dx = Math.cos(a), dz = Math.sin(a);
        const list = o.windowKind === 'blue' ? windowBlueInst : windowInst;
        list.push({ x: x + dx * (r * 0.96 + 0.08), y: wy, z: z + dz * (r * 0.96 + 0.08), ry: Math.atan2(dx, dz), w: o.winW || 1.1, h: o.winH || 2.2 });
      }
    }
    return { topY: baseY + h + (o.flat ? 0.5 : roofH) };
  }
  function fenceRun(x1, z1, x2, z2, color = 0x5d4a30) {
    const len = Math.hypot(x2 - x1, z2 - z1), n = Math.max(1, Math.round(len / 2.4));
    const ry = Math.atan2(x2 - x1, z2 - z1);
    for (let i = 0; i <= n; i++) {
      const x = lerp(x1, x2, i / n), z = lerp(z1, z2, i / n);
      postSpots.push({ x, y: gy(x, z) + 0.55, z, ry, s: 1 });
    }
    for (const fy of [0.45, 0.95]) {
      const mx = (x1 + x2) / 2, mz = (z1 + z2) / 2;
      bx(0.09, 0.14, len, mx, gy(mx, mz) + fy, mz, color, { ry });
    }
  }

  // ---------- mountains & clouds ----------
  {
    const geom = new THREE.ConeGeometry(1, 1, 7, 5);
    geom.translate(0, 0.5, 0);
    const pos = geom.attributes.position;
    const colors = new Float32Array(pos.count * 3);
    const cRock = new THREE.Color(0x5d6068), cSnow = new THREE.Color(0xf2f5f8), cPine = new THREE.Color(0x39503c), tc = new THREE.Color();
    for (let i = 0; i < pos.count; i++) {
      const y = pos.getY(i);
      tc.copy(cPine).lerp(cRock, smooth(0.25, 0.62, y)).lerp(cSnow, smooth(0.68, 0.9, y));
      const n = 0.85 + 0.3 * Math.abs(Math.sin(pos.getX(i) * 21 + pos.getZ(i) * 17));
      colors[i * 3] = tc.r * n; colors[i * 3 + 1] = tc.g * n; colors[i * 3 + 2] = tc.b * n;
    }
    geom.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    const mat = std({ vertexColors: true, roughness: 1, flatShading: true });
    const count = 34;
    const inst = new THREE.InstancedMesh(geom, mat, count);
    for (let i = 0; i < count; i++) {
      const a = (i / count) * Math.PI * 2 + rr(-0.06, 0.06);
      const rad = rr(455, 535);
      const x = Math.cos(a) * rad, z = Math.sin(a) * rad;
      const hgt = rr(85, 185) * (z < -200 ? 1.25 : 1);
      _e.set(0, rr(0, Math.PI * 2), 0); _q.setFromEuler(_e);
      _m4.compose(_v.set(x, gy(x, z) - 14, z), _q, _s.set(rr(85, 150), hgt, rr(85, 150)));
      inst.setMatrixAt(i, _m4);
    }
    inst.instanceMatrix.needsUpdate = true;
    group.add(inst);
    const cloudMat = new THREE.SpriteMaterial({ map: texSprite, color: 0xffffff, transparent: true, opacity: 0.5, depthWrite: false });
    anim.cloudMat = cloudMat;
    for (let i = 0; i < 34; i++) {
      const sp = new THREE.Sprite(cloudMat);
      const a = rr(0, Math.PI * 2), rad = rr(60, 430);
      sp.position.set(Math.cos(a) * rad, rr(112, 165), Math.sin(a) * rad);
      const s = rr(55, 135); sp.scale.set(s, s * 0.32, 1);
      group.add(sp);
      anim.clouds.push({ sp, speed: rr(0.7, 1.8) });
    }
  }

  // ---------- Black Lake ----------
  const waterUniforms = { uTime: { value: 0 }, uNight: { value: 0 } };
  {
    const waterMat = new THREE.ShaderMaterial({
      uniforms: waterUniforms, transparent: true, depthWrite: false,
      vertexShader: `varying vec3 vW; uniform float uTime;
        void main(){ vec4 wp = modelMatrix * vec4(position,1.0);
          wp.y += sin(uTime*1.4 + wp.x*0.16 + wp.z*0.11)*0.055;
          vW = wp.xyz; gl_Position = projectionMatrix * viewMatrix * wp; }`,
      fragmentShader: `varying vec3 vW; uniform float uTime; uniform float uNight;
        void main(){
          float r1 = sin(vW.x*0.55 + uTime*1.5) * sin(vW.z*0.48 - uTime*1.15);
          float r2 = sin((vW.x+vW.z)*0.21 - uTime*0.8);
          float ripple = r1*0.5 + r2*0.5;
          vec3 deep = mix(vec3(0.035,0.14,0.20), vec3(0.012,0.045,0.085), uNight);
          vec3 shallow = mix(vec3(0.13,0.38,0.44), vec3(0.05,0.13,0.20), uNight);
          vec3 col = mix(deep, shallow, 0.5 + ripple*0.42);
          vec3 viewDir = normalize(cameraPosition - vW);
          float fres = pow(1.0 - max(viewDir.y, 0.0), 2.2);
          col += fres * mix(vec3(0.30,0.38,0.44), vec3(0.10,0.13,0.22), uNight);
          float sparkle = smoothstep(0.92, 1.0, sin(vW.x*3.1 + uTime*2.6) * sin(vW.z*2.7 - uTime*2.1));
          col += sparkle * mix(0.35, 0.12, uNight);
          gl_FragColor = vec4(col, 0.9);
        }`,
    });
    const water = new THREE.Mesh(new THREE.CircleGeometry(LAKE.r + 4, 72), waterMat);
    water.rotation.x = -Math.PI / 2;
    water.position.set(LAKE.x, waterLevel, LAKE.z);
    water.renderOrder = 2; water.name = 'black-lake';
    group.add(water);
    anim.waterMat = waterMat;
    // sandy shore ring
    const sand = new THREE.Mesh(new THREE.RingGeometry(LAKE.r - 14, LAKE.r + 20, 72),
      std({ color: 0xcbb489, roughness: 1, polygonOffset: true, polygonOffsetFactor: -1 }));
    sand.rotation.x = -Math.PI / 2;
    sand.position.set(LAKE.x, waterLevel + 0.06, LAKE.z);
    sand.receiveShadow = true; group.add(sand);
    addZone('lake', 'The Black Lake', LAKE.x, waterLevel + 1, LAKE.z, LAKE.r + 18);
    // shore rocks + reeds
    for (let i = 0; i < 90; i++) {
      const a = rr(0, Math.PI * 2), rad = LAKE.r + rr(-4, 13);
      const x = LAKE.x + Math.cos(a) * rad, z = LAKE.z + Math.sin(a) * rad;
      rockSpots.push({ x, y: Math.max(gy(x, z), waterLevel) + 0.1, z, s: rr(0.35, 1.5) });
    }
    for (let i = 0; i < 240 * density; i++) {
      const a = rr(0, Math.PI * 2), rad = LAKE.r + rr(-6, 4);
      const x = LAKE.x + Math.cos(a) * rad, z = LAKE.z + Math.sin(a) * rad;
      grassSpots.push({ x, y: waterLevel + 0.1, z, s: rr(1.4, 2.6), color: pick([0x4a7a3a, 0x5d8a42, 0x7a9a4e]) });
    }
    // dock + boats on the west shore
    const dockX = LAKE.x - LAKE.r + 2, dockZ = LAKE.z - 14;
    for (let i = 0; i < 9; i++) bx(2.6, 0.18, 1.05, dockX + i * 1.12, waterLevel + 0.85, dockZ, i % 2 ? 0x6e5136 : 0x7d5f3e);
    for (const [px, pz] of [[dockX, dockZ - 1.1], [dockX, dockZ + 1.1], [dockX + 8.6, dockZ - 1.1], [dockX + 8.6, dockZ + 1.1]]) {
      bc(0.14, 2.4, px, waterLevel + 0.1, pz, 0x4e3a26, { seg: 8 });
    }
    lampPost(dockX - 1.6, dockZ + 2.2, gy(dockX - 1.6, dockZ + 2.2));
    addInteract('lake-dock', 'Boat Dock', dockX + 4, waterLevel + 1.2, dockZ, 4.5, 'dock');
    function boat(x, z, ry, withLantern) {
      const g = new THREE.Group(); g.position.set(x, waterLevel + 0.32, z); g.rotation.y = ry;
      const hull = new THREE.Mesh(prismGeometry(1.9, 0.85, 4.6), matWoodDark);
      hull.rotation.z = Math.PI; hull.castShadow = shadows; g.add(hull);
      const rim = new THREE.Mesh(new THREE.BoxGeometry(2.0, 0.14, 4.4), matWood); rim.position.y = 0.42; g.add(rim);
      for (const bz of [-1.2, 0.2, 1.4]) {
        const bench = new THREE.Mesh(new THREE.BoxGeometry(1.7, 0.1, 0.42), matWood);
        bench.position.set(0, 0.34, bz); g.add(bench);
      }
      const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 1.7, 6), matWoodDark);
      mast.position.set(0, 1.1, 1.9); g.add(mast);
      if (withLantern) {
        const lamp = new THREE.Mesh(new THREE.SphereGeometry(0.17, 10, 8), matLamp);
        lamp.position.set(0, 1.95, 1.9); g.add(lamp);
      }
      group.add(g);
      anim.boats.push({ g, baseY: waterLevel + 0.32, phase: rng() * 9 });
      return g;
    }
    boat(dockX + 6.5, dockZ + 3.4, 0.25, true);
    boat(dockX + 3.5, dockZ - 3.6, -0.15, false);
    boat(LAKE.x - 28, LAKE.z + 34, 0.9, true);
    addInteract('lake-boat', 'Enchanted Boat', dockX + 6.5, waterLevel + 1, dockZ + 3.4, 3.4, 'boat');
    // giant squid tentacles
    const squidMat = std({ color: 0x6e4a7a, roughness: 0.55 });
    for (let i = 0; i < 4; i++) {
      const bx0 = LAKE.x - 18 + i * 11, bz0 = LAKE.z - 6 + (i % 2) * 15;
      const pts = [
        new THREE.Vector3(0, -1.5, 0), new THREE.Vector3(0.8, 1.6, 0.4),
        new THREE.Vector3(2.0, 3.6, 0.2), new THREE.Vector3(3.4, 4.4, -0.6), new THREE.Vector3(4.4, 3.4, -1.2),
      ];
      const tube = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 20, 0.42 - i * 0.05, 8), squidMat);
      tube.castShadow = shadows;
      const pivot = new THREE.Group(); pivot.position.set(bx0, waterLevel, bz0);
      pivot.rotation.y = i * 1.7; pivot.add(tube); group.add(pivot);
      anim.tentacles.push({ pivot, phase: i * 1.9 });
    }
    addInteract('giant-squid', 'The Giant Squid', LAKE.x - 8, waterLevel + 2, LAKE.z, 14, 'creature');
  }

  // ---------- Forbidden Forest & scattered nature ----------
  const eyeSpots = [], mushroomSpots = [];
  {
    let placed = 0, guard = 0;
    const target = Math.round(640 * density);
    while (placed < target && guard++ < target * 14) {
      let x, z;
      const mode = rng();
      if (mode < 0.55) { x = rr(-390, 230); z = rr(-400, -148); }        // north forest
      else if (mode < 0.8) { x = rr(-400, -185); z = rr(-160, 90); }    // west forest
      else { x = rr(120, 390); z = rr(-120, 60); }                      // east woods
      if (Math.hypot(x - QUIDDITCH.x, z - QUIDDITCH.z) < 92) continue;
      if (Math.hypot(x, z) > 430) continue;
      if (distToPaths(x, z) < 7) continue;
      treeSpots.push({ x, y: gy(x, z) - 0.25, z, s: rr(0.85, 1.85), ry: rr(0, Math.PI * 2), dark: true });
      placed++;
    }
    placed = 0; guard = 0;
    while (placed < 170 * density && guard++ < 4000) {
      const x = rr(-380, 400), z = rr(-330, 390);
      if (!isClear(x, z, 4) || Math.hypot(x, z) > 440) continue;
      treeSpots.push({ x, y: gy(x, z) - 0.25, z, s: rr(0.7, 1.35), ry: rr(0, Math.PI * 2), dark: false });
      placed++;
    }
    // trees framing the courtyard approach and village edge
    for (const [x, z] of [[-34, 118], [36, 124], [-44, 66], [46, 58], [-320, 108], [-238, 104], [-332, 238], [-228, 246], [86, 132], [72, 66]]) {
      treeSpots.push({ x, y: gy(x, z) - 0.25, z, s: rr(1.0, 1.4), ry: rr(0, 6), dark: false });
    }
    addZone('forest', 'The Forbidden Forest', -90, gy(-90, -230) + 2, -230, 165);
    addZone('forest-edge', 'Edge of the Forbidden Forest', -118, gy(-118, -138) + 2, -138, 42);
    // glowing eyes deep in the trees
    for (let i = 0; i < 46; i++) {
      const t = treeSpots[Math.floor(rng() * treeSpots.length)];
      if (!t || !t.dark) continue;
      const a = rr(0, Math.PI * 2);
      eyeSpots.push({ x: t.x + Math.cos(a) * 2.2, y: t.y + rr(1.4, 2.6), z: t.z + Math.sin(a) * 2.2, a });
    }
    // glowing mushrooms
    for (let i = 0; i < 130 * density; i++) {
      const t = treeSpots[Math.floor(rng() * treeSpots.length)];
      if (!t) continue;
      const x = t.x + rr(-3, 3), z = t.z + rr(-3, 3);
      mushroomSpots.push({ x, y: gy(x, z), z, s: rr(0.6, 1.5) });
    }
    addInteract('forest-mushrooms', 'Glowing Mushrooms', -112, gy(-112, -152) + 0.6, -152, 4, 'ingredient');
    // mist sheets over forest and lake
    const mistMat = new THREE.MeshBasicMaterial({ color: 0xe8eef2, transparent: true, opacity: 0.1, depthWrite: false, side: THREE.DoubleSide });
    anim.mistMat = mistMat;
    for (let i = 0; i < 26; i++) {
      const inForest = i < 18;
      const x = inForest ? rr(-320, 160) : LAKE.x + rr(-70, 70);
      const z = inForest ? rr(-360, -150) : LAKE.z + rr(-60, 60);
      const m = new THREE.Mesh(new THREE.PlaneGeometry(rr(46, 90), rr(20, 38)), mistMat);
      m.rotation.x = -Math.PI / 2; m.rotation.z = rr(0, Math.PI);
      m.position.set(x, (inForest ? gy(x, z) : waterLevel) + rr(2.2, 5), z);
      m.renderOrder = 3; group.add(m);
      anim.mist.push({ m, baseX: x, phase: rng() * 9, speed: rr(0.4, 1.1) });
    }
    // acromantula hollow: webs, egg sacs, one very large spider
    const hollow = { x: -120, z: -250 };
    for (let i = 0; i < 7; i++) {
      const a = (i / 7) * Math.PI * 2;
      const wx = hollow.x + Math.cos(a) * rr(9, 15), wz = hollow.z + Math.sin(a) * rr(9, 15);
      const web = new THREE.Mesh(new THREE.PlaneGeometry(rr(6, 10), rr(6, 10)),
        std({ map: texWeb, transparent: true, opacity: 0.75, side: THREE.DoubleSide, depthWrite: false, roughness: 1 }));
      web.position.set(wx, gy(wx, wz) + rr(2.6, 4.4), wz);
      web.rotation.y = rr(0, Math.PI); web.renderOrder = 2;
      group.add(web);
    }
    for (let i = 0; i < 9; i++) {
      const x = hollow.x + rr(-11, 11), z = hollow.z + rr(-11, 11);
      bsph(rr(0.5, 0.95), x, gy(x, z) + 0.5, z, 0xd8d2c2, { sy: 1.2 });
    }
    {
      const g = new THREE.Group();
      const hy = gy(hollow.x, hollow.z);
      g.position.set(hollow.x, hy + 1.9, hollow.z); g.rotation.y = 0.7;
      const spiderMat = std({ color: 0x2e2620, roughness: 0.9 });
      const abdomen = new THREE.Mesh(new THREE.SphereGeometry(1.55, 14, 10), spiderMat);
      abdomen.scale.set(1, 0.88, 1.25); abdomen.position.z = -1.5; abdomen.castShadow = shadows; g.add(abdomen);
      const head = new THREE.Mesh(new THREE.SphereGeometry(0.92, 14, 10), spiderMat);
      head.position.z = 0.9; head.castShadow = shadows; g.add(head);
      const eyeMat = std({ color: 0xff2e2e, emissive: 0xcc1111, emissiveIntensity: 1.6 });
      for (let i = 0; i < 6; i++) {
        const eye = new THREE.Mesh(new THREE.SphereGeometry(0.11, 8, 6), eyeMat);
        eye.position.set(-0.42 + (i % 3) * 0.42, 0.28 - Math.floor(i / 3) * 0.3, 1.72); g.add(eye);
      }
      for (const side of [-1, 1]) {
        const fang = new THREE.Mesh(new THREE.ConeGeometry(0.13, 0.85, 6), std({ color: 0xe8e0cc, roughness: 0.5 }));
        fang.position.set(side * 0.36, -0.55, 1.65); fang.rotation.x = Math.PI * 0.82; g.add(fang);
        for (let leg = 0; leg < 4; leg++) {
          const upper = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.09, 3.4, 6), spiderMat);
          upper.position.set(side * 1.9, 0.75, 0.9 - leg * 0.85);
          upper.rotation.z = side * 1.05; upper.rotation.y = side * (leg - 1.5) * 0.34;
          upper.castShadow = shadows; g.add(upper);
          const lower = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.045, 3.1, 6), spiderMat);
          lower.position.set(side * 3.55, -0.75, 0.9 - leg * 0.85 + side * (leg - 1.5) * 0.5);
          lower.rotation.z = side * 0.32; lower.castShadow = shadows; g.add(lower);
        }
      }
      group.add(g);
      anim.spider = { g, baseY: hy + 1.9 };
      addCollider(hollow.x, hy + 1.6, hollow.z, 4.6, 3.4, 5.2);
      addInteract('acromantula', 'Acromantula Hollow', hollow.x, hy + 1.6, hollow.z, 8, 'creature');
      addZone('acromantula-hollow', 'Acromantula Hollow', hollow.x, hy + 2, hollow.z, 26);
    }
    // unicorn clearing with standing stones
    const clearing = { x: -185, z: -95 };
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2;
      const x = clearing.x + Math.cos(a) * 11, z = clearing.z + Math.sin(a) * 11;
      bx(1.5, rr(2.6, 4.2), 0.9, x, gy(x, z) + 1.6, z, 0x7d7f7a, { ry: -a, rz: rr(-0.07, 0.07), collider: true });
    }
    {
      const g = new THREE.Group();
      const cy0 = gy(clearing.x, clearing.z);
      g.position.set(clearing.x, cy0, clearing.z); g.rotation.y = -0.6;
      const white = std({ color: 0xf2eee6, roughness: 0.65 });
      const body = new THREE.Mesh(new THREE.SphereGeometry(1, 16, 12), white);
      body.scale.set(0.72, 0.78, 1.45); body.position.y = 1.85; body.castShadow = shadows; g.add(body);
      const neck = new THREE.Group(); neck.position.set(0, 2.3, 1.25); g.add(neck);
      const neckMesh = new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.44, 1.5, 10), white);
      neckMesh.position.y = 0.55; neckMesh.rotation.x = 0.5; neckMesh.castShadow = shadows; neck.add(neckMesh);
      const headM = new THREE.Mesh(new THREE.SphereGeometry(0.42, 12, 10), white);
      headM.scale.set(0.72, 0.85, 1.5); headM.position.set(0, 1.25, 0.55); headM.castShadow = shadows; neck.add(headM);
      const horn = new THREE.Mesh(new THREE.ConeGeometry(0.09, 0.95, 8),
        std({ color: 0xf6e3a8, emissive: 0xc9a227, emissiveIntensity: 0.55, roughness: 0.3 }));
      horn.position.set(0, 1.78, 0.78); horn.rotation.x = 0.65; neck.add(horn);
      const maneMat = std({ color: 0xd8cfc0, roughness: 0.9 });
      for (let i = 0; i < 5; i++) {
        const tuft = new THREE.Mesh(new THREE.ConeGeometry(0.2, 0.85, 6), maneMat);
        tuft.position.set(0, 1.5 - i * 0.3, 0.18 - i * 0.17); tuft.rotation.x = 2.6; neck.add(tuft);
      }
      for (const [lx, lz] of [[-0.42, 0.95], [0.42, 0.95], [-0.42, -1.0], [0.42, -1.0]]) {
        const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.09, 1.85, 8), white);
        leg.position.set(lx, 0.92, lz); leg.castShadow = shadows; g.add(leg);
        const hoof = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.15, 0.18, 8), matGold);
        hoof.position.set(lx, 0.09, lz); g.add(hoof);
      }
      const tail = new THREE.Mesh(new THREE.ConeGeometry(0.3, 1.7, 8), maneMat);
      tail.position.set(0, 1.85, -1.6); tail.rotation.x = 2.85; g.add(tail);
      group.add(g);
      anim.unicornNeck = neck;
      addCollider(clearing.x, cy0 + 1.6, clearing.z, 2.2, 3.2, 3.6);
      addInteract('unicorn', 'A Unicorn', clearing.x, cy0 + 1.8, clearing.z, 6, 'creature');
      addZone('unicorn-clearing', 'Unicorn Clearing', clearing.x, cy0 + 2, clearing.z, 24);
    }
    // scattered rocks, grass and flowers
    for (let i = 0; i < 260; i++) {
      const x = rr(-420, 420), z = rr(-420, 420);
      if (Math.hypot(x, z) > 450 || !isClear(x, z, -6)) continue;
      rockSpots.push({ x, y: gy(x, z) + 0.05, z, s: rr(0.3, 2.1) });
    }
    for (let i = 0; i < 1100 * density; i++) {
      const a = rr(0, Math.PI * 2), rad = Math.pow(rng(), 0.6) * 330;
      const x = Math.cos(a) * rad, z = Math.sin(a) * rad + 30;
      if (Math.hypot(x - LAKE.x, z - LAKE.z) < LAKE.r - 2) continue;
      if (Math.hypot(x, z + 5) < 62) continue;
      grassSpots.push({ x, y: gy(x, z), z, s: rr(0.7, 1.5), color: pick([0x4f8a38, 0x5f9c40, 0x3f7a30, 0x74ac4c]) });
    }
    for (let i = 0; i < 300 * density; i++) {
      const a = rr(0, Math.PI * 2), rad = 70 + Math.pow(rng(), 0.7) * 240;
      const x = Math.cos(a) * rad, z = Math.sin(a) * rad + 40;
      if (!isClear(x, z, -4)) continue;
      flowerSpots.push({ x, y: gy(x, z) + 0.32, z, s: rr(0.7, 1.3), color: pick([0xe85d75, 0xf2d492, 0xffffff, 0x9a6ee8, 0xe88a3e]) });
    }
  }

  // ---------- Quidditch pitch ----------
  {
    const cx = QUIDDITCH.x, cz = QUIDDITCH.z, baseY = gy(cx, cz);
    const pitch = new THREE.Mesh(new THREE.CircleGeometry(52, 56),
      std({ color: 0x3f7a30, roughness: 1, polygonOffset: true, polygonOffsetFactor: -2 }));
    pitch.rotation.x = -Math.PI / 2; pitch.scale.set(1.35, 1, 1);
    pitch.position.set(cx, baseY + 0.08, cz); pitch.receiveShadow = true; group.add(pitch);
    const lineMat = std({ color: 0xf4f2ea, roughness: 0.8, polygonOffset: true, polygonOffsetFactor: -3 });
    const boundary = new THREE.Mesh(new THREE.TorusGeometry(50, 0.22, 6, 72), lineMat);
    boundary.rotation.x = Math.PI / 2; boundary.scale.set(1.35, 1, 1);
    boundary.position.set(cx, baseY + 0.14, cz); group.add(boundary);
    const centre = new THREE.Mesh(new THREE.TorusGeometry(7, 0.2, 6, 40), lineMat);
    centre.rotation.x = Math.PI / 2; centre.position.set(cx, baseY + 0.14, cz); group.add(centre);
    bx(0.4, 0.06, 96, cx, baseY + 0.13, cz, 0xf4f2ea);
    // goal hoops, three at each end
    for (const endSign of [-1, 1]) {
      const hx = cx + endSign * 58;
      [[-13, 11], [0, 15], [13, 11]].forEach(([dz, hh]) => {
        bc(0.22, hh, hx, baseY + hh / 2, cz + dz, 0xc9a227, { seg: 10, collider: true });
        const hoop = new THREE.Mesh(new THREE.TorusGeometry(2.1, 0.17, 10, 32), matGold);
        hoop.position.set(hx, baseY + hh + 1.6, cz + dz);
        hoop.rotation.y = Math.PI / 2; hoop.castShadow = shadows; group.add(hoop);
        bsph(0.5, hx, baseY + 0.4, cz + dz, 0x6e675c, { sy: 0.6 });
      });
    }
    // four house stands
    const standDefs = [
      { dx: 0, dz: -62, ry: 0, house: HOUSES.gryffindor }, { dx: 0, dz: 62, ry: Math.PI, house: HOUSES.slytherin },
      { dx: -82, dz: 0, ry: Math.PI / 2, house: HOUSES.ravenclaw }, { dx: 82, dz: 0, ry: -Math.PI / 2, house: HOUSES.hufflepuff },
    ];
    for (const sd of standDefs) {
      const sx = cx + sd.dx, sz = cz + sd.dz, sy = gy(sx, sz);
      const stripeMat = std({ map: stripesTex(sd.house.bg, '#e8e2d2'), roughness: 0.9, side: THREE.DoubleSide });
      bx(30, 3, 10, sx, sy + 1.5, sz, 0x6e5136, { ry: sd.ry, collider: true });
      for (let tier = 0; tier < 5; tier++) {
        const [tx, tz] = L(sx, sz, sd.ry, 0, -3.4 + tier * 1.55);
        bx(28, 0.55, 1.5, tx, sy + 3.4 + tier * 1.05, tz, tier % 2 ? sd.house.color : 0x8a6a42, { ry: sd.ry });
      }
      for (const px of [-14, -7, 0, 7, 14]) {
        const [x, z] = L(sx, sz, sd.ry, px, 4.4);
        bc(0.16, 11, x, sy + 5.5, z, 0x4e3a26, { seg: 8 });
      }
      const [rx2, rz2] = L(sx, sz, sd.ry, 0, 0.4);
      M(prismGeometry(32, 4.6, 13), stripeMat, rx2, sy + 12.6, rz2, { ry: sd.ry + Math.PI / 2 });
      const [banX, banZ] = L(sx, sz, sd.ry, 0, -5.3);
      banner(banX, sy + 10.6, banZ, sd.ry + Math.PI, sd.house.bg, sd.house.fg, sd.house.letter, sd.house.name.toUpperCase(), 3.2, 5.2);
      signPlane(sd.house.name + ' Stand', '', sx, sy + 8.6, sz, sd.ry + Math.PI, 8, sd.house.bg, sd.house.fg);
    }
    // changing tents, broom rack, ball chest
    for (const [dx, dz, col] of [[-30, 52, '#7a1f24'], [30, 52, '#1e5c40']]) {
      const tx = cx + dx, tz = cz + dz, ty = gy(tx, tz);
      M(prismGeometry(9, 5.5, 8), std({ map: stripesTex(col, '#e8e2d2'), roughness: 0.95 }), tx, ty + 2.75, tz, {});
      bx(8.6, 2.6, 7.6, tx, ty + 1.3, tz, 0xe4dcc8, { collider: true });
      doorVisual(tx, ty, tz - 3.9, Math.PI, 1.6, 2.6, 0x5d4426);
    }
    addZone('quidditch', 'Quidditch Pitch', cx, baseY + 2, cz, 78);
    addInteract('quidditch-pitch', 'Quidditch Pitch', cx, baseY + 1.4, cz, 10, 'quidditch');
  }

  // ---------- furniture & prop helpers (shared by grounds and interiors) ----------
  const C_WOOD = 0x6e5136, C_WOOD_D = 0x4e3a26, C_WOOD_L = 0x8a6a42, C_STONE = 0x8a8378;
  const C_GOLD = 0xc9a227, C_IRON = 0x2c2e33, C_PARCH = 0xe8dcc0;
  function piece(x, z, y, ry, dx, dy, dz, w, h, d, color, o = {}) {
    const [px, pz] = L(x, z, ry, dx, dz);
    bx(w, h, d, px, y + dy, pz, color, { ry: ry + (o.ry || 0), rx: o.rx || 0, rz: o.rz || 0, collider: o.collider });
    return [px, pz];
  }
  function pcyl(x, z, y, ry, dx, dy, dz, r, h, color, o = {}) {
    const [px, pz] = L(x, z, ry, dx, dz);
    bc(r, h, px, y + dy, pz, color, { ry: ry + (o.ry || 0), rx: o.rx || 0, rz: o.rz || 0, seg: o.seg || 10, collider: o.collider });
    return [px, pz];
  }
  function psph(x, z, y, ry, dx, dy, dz, r, color, o = {}) {
    const [px, pz] = L(x, z, ry, dx, dz);
    bsph(r, px, y + dy, pz, color, o);
    return [px, pz];
  }
  function table(x, z, y, w, d, ry = 0, color = C_WOOD, o = {}) {
    piece(x, z, y, ry, 0, 0.78, 0, w, 0.13, d, color);
    piece(x, z, y, ry, 0, 0.64, 0, w - 0.3, 0.16, d - 0.3, C_WOOD_D);
    for (const [dx, dz] of [[-w / 2 + 0.28, -d / 2 + 0.28], [w / 2 - 0.28, -d / 2 + 0.28], [-w / 2 + 0.28, d / 2 - 0.28], [w / 2 - 0.28, d / 2 - 0.28]]) {
      pcyl(x, z, y, ry, dx, 0.36, dz, 0.09, 0.72, C_WOOD_D, { seg: 8 });
    }
    if (o.collider !== false) colliderFor(x, y + 0.45, z, w, 0.95, d, ry);
  }
  function bench(x, z, y, len, ry = 0, color = C_WOOD) {
    piece(x, z, y, ry, 0, 0.46, 0, len, 0.1, 0.42, color);
    for (const dx of [-len / 2 + 0.4, len / 2 - 0.4]) piece(x, z, y, ry, dx, 0.21, 0, 0.16, 0.42, 0.36, C_WOOD_D);
    colliderFor(x, y + 0.3, z, len, 0.6, 0.45, ry);
  }
  function chair(x, z, y, ry = 0, color = C_WOOD, cushion = null) {
    piece(x, z, y, ry, 0, 0.47, 0, 0.52, 0.09, 0.5, cushion || color);
    piece(x, z, y, ry, 0, 0.92, -0.24, 0.52, 0.85, 0.08, color);
    piece(x, z, y, ry, 0, 1.02, -0.2, 0.4, 0.5, 0.05, cushion || C_WOOD_L);
    for (const [dx, dz] of [[-0.21, -0.2], [0.21, -0.2], [-0.21, 0.2], [0.21, 0.2]]) {
      pcyl(x, z, y, ry, dx, 0.23, dz, 0.035, 0.46, C_WOOD_D, { seg: 6 });
    }
  }
  function armchair(x, z, y, ry = 0, color = 0x7a2e35) {
    piece(x, z, y, ry, 0, 0.42, 0, 0.95, 0.5, 0.9, color, { collider: true });
    piece(x, z, y, ry, 0, 0.95, -0.38, 0.95, 1.05, 0.24, color);
    piece(x, z, y, ry, -0.52, 0.72, 0.02, 0.24, 0.62, 0.85, color);
    piece(x, z, y, ry, 0.52, 0.72, 0.02, 0.24, 0.62, 0.85, color);
    piece(x, z, y, ry, 0, 0.68, 0.08, 0.78, 0.16, 0.66, 0xe8dcc0);
  }
  function sofa(x, z, y, ry = 0, color = 0x33526e, len = 2.4) {
    piece(x, z, y, ry, 0, 0.42, 0, len, 0.52, 1.0, color, { collider: true });
    piece(x, z, y, ry, 0, 0.98, -0.42, len, 1.1, 0.26, color);
    piece(x, z, y, ry, -len / 2 - 0.05, 0.74, 0, 0.28, 0.68, 1.0, color);
    piece(x, z, y, ry, len / 2 + 0.05, 0.74, 0, 0.28, 0.68, 1.0, color);
    const n = Math.max(2, Math.round(len / 0.85));
    for (let i = 0; i < n; i++) {
      const dx = (i - (n - 1) / 2) * (len / n);
      piece(x, z, y, ry, dx, 0.7, 0.1, len / n - 0.1, 0.15, 0.72, i % 2 ? 0xe8dcc0 : color);
    }
  }
  function rug(x, z, y, w, d, color, ry = 0, accent = C_GOLD) {
    piece(x, z, y, ry, 0, 0.035, 0, w, 0.07, d, color);
    piece(x, z, y, ry, 0, 0.075, 0, w - 0.7, 0.02, d - 0.7, accent);
    piece(x, z, y, ry, 0, 0.085, 0, w - 1.3, 0.02, d - 1.3, color);
  }
  const BOOK_COLORS = [0x7a1f24, 0x1e5c40, 0x24466e, 0x6e4a1e, 0x4a2e6e, 0x8a5a2e, 0x2e5a6e, 0x9a3b2e, 0x3d5a2e, 0xc9a227, 0x5d2e3d, 0x2c3e50];
  function bookshelf(x, z, y, ry = 0, w = 3.2, h = 3.4, o = {}) {
    const depth = o.depth || 0.55, frame = o.color || C_WOOD_D;
    piece(x, z, y, ry, -w / 2 + 0.09, h / 2, 0, 0.18, h, depth, frame);
    piece(x, z, y, ry, w / 2 - 0.09, h / 2, 0, 0.18, h, depth, frame);
    piece(x, z, y, ry, 0, h - 0.09, 0, w, 0.18, depth, frame);
    piece(x, z, y, ry, 0, 0.12, 0, w, 0.24, depth, frame);
    piece(x, z, y, ry, 0, h / 2, -depth / 2 + 0.05, w, h, 0.08, 0x3a2a1a);
    piece(x, z, y, ry, 0, h + 0.14, 0, w + 0.3, 0.16, depth + 0.22, frame);
    const shelves = o.shelves || Math.max(3, Math.floor(h / 0.78));
    for (let s = 0; s < shelves; s++) {
      const sy = 0.28 + s * ((h - 0.55) / shelves);
      if (s > 0) piece(x, z, y, ry, 0, sy - 0.05, 0, w - 0.2, 0.09, depth - 0.06, frame);
      if (o.books === false) continue;
      let dx = -w / 2 + 0.32;
      while (dx < w / 2 - 0.42) {
        if (rng() < 0.07) { dx += rr(0.18, 0.4); continue; }
        const bw = rr(0.07, 0.15), bh = rr(0.42, 0.62);
        const [px, pz] = L(x, z, ry, dx + bw / 2, 0.03);
        bookInst.push({ x: px, y: y + sy + bh / 2, z: pz, ry, rz: rng() < 0.05 ? 0.16 : 0, sx: bw, sy: bh, sz: rr(0.3, 0.4), color: pick(BOOK_COLORS) });
        dx += bw + 0.012;
      }
    }
    colliderFor(x, y + h / 2, z, w, h, depth + 0.15, ry);
  }
  function shelfProducts(x, z, y, ry = 0, w = 3.2, h = 3.0, palette = BOOK_COLORS) {
    bookshelf(x, z, y, ry, w, h, { books: false, shelves: 4 });
    for (let s = 0; s < 4; s++) {
      const sy = y + 0.32 + s * ((h - 0.55) / 4);
      let dx = -w / 2 + 0.45;
      while (dx < w / 2 - 0.4) {
        const kind = rng();
        if (kind < 0.45) {
          const bw = rr(0.3, 0.52);
          piece(x, z, 0, ry, dx + bw / 2, sy + 0.24, 0.02, bw, 0.48, 0.34, pick(palette), { ry: rr(-0.05, 0.05) });
          dx += bw + 0.1;
        } else if (kind < 0.8) {
          pcyl(x, z, 0, ry, dx + 0.16, sy + 0.22, 0.02, 0.15, 0.44, pick(palette), { seg: 10 });
          pcyl(x, z, 0, ry, dx + 0.16, sy + 0.48, 0.02, 0.1, 0.08, C_GOLD, { seg: 10 });
          dx += 0.42;
        } else {
          psph(x, z, 0, ry, dx + 0.2, sy + 0.22, 0.02, 0.2, pick(palette));
          dx += 0.5;
        }
      }
    }
  }
  function bed(x, z, y, ry = 0, blanket = 0x7a1f24, fourPoster = false) {
    piece(x, z, y, ry, 0, 0.32, 0, 1.35, 0.4, 2.5, C_WOOD_D, { collider: true });
    piece(x, z, y, ry, 0, 0.62, 0, 1.24, 0.24, 2.36, 0xf2eee2);
    piece(x, z, y, ry, 0, 0.72, 0.42, 1.28, 0.16, 1.6, blanket);
    piece(x, z, y, ry, 0, 0.78, -0.92, 0.85, 0.18, 0.5, 0xffffff);
    piece(x, z, y, ry, 0, 0.85, -1.28, 1.4, 1.5, 0.14, C_WOOD_D);
    piece(x, z, y, ry, 0, 0.55, 1.28, 1.4, 0.9, 0.14, C_WOOD_D);
    if (fourPoster) {
      for (const [dx, dz] of [[-0.64, -1.22], [0.64, -1.22], [-0.64, 1.22], [0.64, 1.22]]) {
        pcyl(x, z, y, ry, dx, 1.35, dz, 0.06, 2.7, C_WOOD_D, { seg: 8 });
        psph(x, z, y, ry, dx, 2.78, dz, 0.1, C_GOLD);
      }
      piece(x, z, y, ry, 0, 2.66, 0, 1.45, 0.1, 2.6, blanket);
      piece(x, z, y, ry, -0.66, 1.7, -0.6, 0.06, 1.9, 1.2, blanket);
      piece(x, z, y, ry, 0.66, 1.7, -0.6, 0.06, 1.9, 1.2, blanket);
    }
  }
  function chest(x, z, y, ry = 0, o = {}) {
    piece(x, z, y, ry, 0, 0.34, 0, 1.25, 0.68, 0.72, o.color || 0x5d4026, { collider: true });
    const [lx, lz] = L(x, z, ry, 0, 0);
    batch.prism(1.3, 0.42, 0.78, lx, y + 0.88, lz, o.color || 0x4e3420, ry + Math.PI / 2);
    for (const dx of [-0.42, 0.42]) piece(x, z, y, ry, dx, 0.55, 0, 0.13, 1.02, 0.78, C_GOLD);
    piece(x, z, y, ry, 0, 0.62, 0.4, 0.24, 0.34, 0.08, C_GOLD);
    psph(x, z, y, ry, 0, 0.52, 0.46, 0.09, 0x8a6a2e);
    if (o.id) addInteract(o.id, o.name || 'Treasure Chest', x, y + 0.8, z, o.radius || 2.6, o.kind || 'chest');
  }
  function cauldron(x, z, y, s = 1, liquid = 0x3ec96b, o = {}) {
    bsph(0.55 * s, x, y + 0.52 * s, z, 0x1f2126, { sy: 0.82, collider: o.collider !== false });
    batch.torus(0.46 * s, 0.07 * s, x, y + 0.88 * s, z, C_IRON, Math.PI / 2);
    const brew = new THREE.Mesh(new THREE.CircleGeometry(0.43 * s, 22),
      std({ color: liquid, emissive: liquid, emissiveIntensity: 0.75, roughness: 0.25 }));
    brew.rotation.x = -Math.PI / 2; brew.position.set(x, y + 0.87 * s, z); group.add(brew);
    anim.flames.push({ mesh: brew, core: null, phase: rng() * 9, base: 1, brew: true });
    for (let i = 0; i < 3; i++) {
      const a = (i / 3) * Math.PI * 2;
      bc(0.06 * s, 0.42 * s, x + Math.cos(a) * 0.38 * s, y + 0.18 * s, z + Math.sin(a) * 0.38 * s, C_IRON, { seg: 6 });
    }
    if (o.fire) {
      for (let i = 0; i < 3; i++) bc(0.07, 0.8, x + rr(-0.2, 0.2), y + 0.1, z + rr(-0.2, 0.2), 0x3a2818, { rz: Math.PI / 2, ry: i * 1.05, seg: 6 });
      const f1 = CO(0.3 * s, 0.75 * s, 8, x, y + 0.42 * s, z, matFlame, { cast: false });
      const f2 = CO(0.17 * s, 0.5 * s, 8, x, y + 0.38 * s, z, matFlameCore, { cast: false });
      anim.flames.push({ mesh: f1, core: f2, phase: rng() * 9, base: 1 });
    }
    for (let i = 0; i < 4; i++) bsph(rr(0.05, 0.11) * s, x + rr(-0.3, 0.3) * s, y + 0.92 * s, z + rr(-0.3, 0.3) * s, liquid);
  }
  function plant(x, z, y, s = 1, leaf = 0x3f7a30, pot = 0x9a5a3e, flowers = false) {
    bc(0.34 * s, 0.55 * s, x, y + 0.28 * s, z, pot, { seg: 10, collider: s > 1.1 });
    bc(0.4 * s, 0.12 * s, x, y + 0.58 * s, z, pot, { seg: 10 });
    bc(0.07 * s, 0.7 * s, x, y + 0.9 * s, z, 0x4e5a2e, { seg: 6 });
    bsph(0.55 * s, x, y + 1.45 * s, z, leaf, { sy: 1.15 });
    bsph(0.4 * s, x + 0.36 * s, y + 1.2 * s, z + 0.14 * s, leaf);
    bsph(0.38 * s, x - 0.34 * s, y + 1.28 * s, z - 0.12 * s, leaf);
    if (flowers) for (let i = 0; i < 6; i++) {
      const a = rr(0, Math.PI * 2);
      bsph(0.09 * s, x + Math.cos(a) * 0.5 * s, y + rr(1.2, 1.8) * s, z + Math.sin(a) * 0.5 * s, pick([0xe85d75, 0xf2d492, 0xffffff, 0x9a6ee8]));
    }
  }
  function barrel(x, z, y, s = 1) {
    bc(0.44 * s, 1.0 * s, x, y + 0.5 * s, z, 0x6e5136, { seg: 12, collider: true });
    for (const fy of [0.18, 0.82]) batch.torus(0.45 * s, 0.035 * s, x, y + fy * s, z, C_IRON, Math.PI / 2);
    bc(0.4 * s, 0.06 * s, x, y + 1.02 * s, z, 0x8a6a42, { seg: 12 });
  }
  function crate(x, z, y, s = 0.9, ry = 0) {
    bx(s, s, s, x, y + s / 2, z, 0x8a6a42, { ry, collider: true });
    bx(s + 0.06, 0.12, s + 0.06, x, y + s * 0.5, z, 0x6e5136, { ry });
    bx(s + 0.06, 0.12, 0.14, x, y + s - 0.06, z, 0x6e5136, { ry });
  }
  function statue(x, z, y, ry = 0, s = 1, color = 0x9a958c, o = {}) {
    piece(x, z, y, ry, 0, 0.5 * s, 0, 1.1 * s, 1.0 * s, 1.1 * s, 0x7d7668, { collider: true });
    const [cx2, cz2] = L(x, z, ry, 0, 0);
    bcone(0.62 * s, 2.1 * s, cx2, y + (1.0 + 1.05) * s, cz2, color, { seg: 12 });
    pcyl(x, z, y, ry, 0, 3.25 * s, 0, 0.34 * s, 0.75 * s, color, { seg: 10 });
    psph(x, z, y, ry, 0, 3.95 * s, 0, 0.3 * s, color);
    if (o.hat) { const [hx, hz] = L(x, z, ry, 0, 0); bcone(0.52 * s, 1.0 * s, hx, y + 4.55 * s, hz, color, { seg: 12 }); }
    if (o.beard) { const [bx2, bz2] = L(x, z, ry, 0, 0.3 * s); bcone(0.26 * s, 0.95 * s, bx2, y + 3.35 * s, bz2, color, { seg: 8, rx: Math.PI }); }
    pcyl(x, z, y, ry, -0.55 * s, 3.05 * s, 0.18 * s, 0.11 * s, 1.15 * s, color, { seg: 8, rz: 0.7, rx: -0.5 });
    pcyl(x, z, y, ry, 0.55 * s, 3.05 * s, 0.18 * s, 0.11 * s, 1.15 * s, color, { seg: 8, rz: -0.7, rx: -0.5 });
    if (o.book) piece(x, z, y, ry, 0, 2.85 * s, 0.52 * s, 0.62 * s, 0.16 * s, 0.46 * s, color, { rx: -0.5 });
    if (o.sword) {
      piece(x, z, y, ry, 0.62 * s, 2.2 * s, 0.42 * s, 0.09 * s, 1.7 * s, 0.2 * s, 0xb8bcc2);
      piece(x, z, y, ry, 0.62 * s, 3.0 * s, 0.42 * s, 0.42 * s, 0.09 * s, 0.24 * s, C_GOLD);
    }
  }
  function armor(x, z, y, ry = 0, plume = 0x9a2e35) {
    pcyl(x, z, y, ry, 0, 0.12, 0, 0.42, 0.24, C_WOOD_D, { seg: 10, collider: true });
    pcyl(x, z, y, ry, -0.16, 0.68, 0, 0.11, 0.95, 0x9aa0a8, { seg: 8 });
    pcyl(x, z, y, ry, 0.16, 0.68, 0, 0.11, 0.95, 0x9aa0a8, { seg: 8 });
    pcyl(x, z, y, ry, 0, 1.52, 0, 0.34, 0.85, 0xb0b6be, { seg: 12 });
    psph(x, z, y, ry, 0, 2.22, 0, 0.27, 0xb0b6be, { sy: 1.2 });
    piece(x, z, y, ry, 0, 2.18, 0.24, 0.3, 0.07, 0.06, 0x1c1e22);
    const [px, pz] = L(x, z, ry, 0, -0.05);
    bcone(0.16, 0.62, px, y + 2.72, pz, plume, { seg: 8, rx: 0.5 });
    pcyl(x, z, y, ry, -0.46, 1.45, 0.05, 0.09, 0.95, 0x9aa0a8, { seg: 8, rz: 0.22 });
    pcyl(x, z, y, ry, 0.46, 1.45, 0.05, 0.09, 0.95, 0x9aa0a8, { seg: 8, rz: -0.22 });
    piece(x, z, y, ry, -0.58, 1.25, 0.3, 0.52, 0.85, 0.08, plume);
    piece(x, z, y, ry, -0.58, 1.25, 0.36, 0.14, 0.6, 0.04, C_GOLD);
    piece(x, z, y, ry, 0.58, 1.05, 0.28, 0.07, 1.25, 0.16, 0xc8ccd2);
  }
  function blackboard(x, z, y, ry, title, lines, w = 4.6) {
    piece(x, z, y, ry, 0, 0, 0, w + 0.3, 2.5, 0.14, C_WOOD_D);
    const [px, pz] = L(x, z, ry, 0, 0.1);
    M(new THREE.PlaneGeometry(w, 2.25), std({ map: boardTex(title, lines), roughness: 0.9 }), px, y, pz, { ry, cast: false });
    piece(x, z, y, ry, 0, -1.36, 0.16, w * 0.7, 0.08, 0.22, C_WOOD);
  }
  function fireplace(x, z, y, ry = 0, w = 2.6, o = {}) {
    piece(x, z, y, ry, 0, 1.5, -0.25, w + 0.7, 3.0, 0.7, 0x6e675c, { collider: true });
    piece(x, z, y, ry, 0, 3.6, -0.3, w * 0.72, 1.6, 0.6, 0x7d7668);
    piece(x, z, y, ry, 0, 0.95, 0.12, w * 0.62, 1.7, 0.3, 0x14100c);
    piece(x, z, y, ry, 0, 2.02, 0.18, w + 1.0, 0.18, 0.85, C_WOOD_D);
    piece(x, z, y, ry, 0, 0.07, 0.55, w + 0.9, 0.14, 1.15, 0x5d574e);
    const [fx, fz] = L(x, z, ry, 0, 0.22);
    for (let i = 0; i < 3; i++) bc(0.09, 0.95, fx + rr(-0.18, 0.18), y + 0.24, fz, 0x3a2818, { rz: Math.PI / 2, ry: ry + i * 0.9, seg: 7 });
    const f1 = CO(0.42, 1.15, 9, fx, y + 0.82, fz, matFlame, { cast: false });
    const f2 = CO(0.24, 0.8, 9, fx, y + 0.72, fz, matFlameCore, { cast: false });
    anim.flames.push({ mesh: f1, core: f2, phase: rng() * 9, base: 1 });
    if (o.light) {
      const [lx, lz] = L(x, z, ry, 0, 1.1);
      const pl = new THREE.PointLight(0xff9a3e, 16, 22, 1.8);
      pl.position.set(lx, y + 1.4, lz); group.add(pl);
      anim.fireLights.push({ light: pl, base: 16, phase: rng() * 9 });
    }
    candleInst.push({ x: fx - w * 0.38, y: y + 2.28, z: fz, s: 1 }, { x: fx + w * 0.38, y: y + 2.28, z: fz, s: 1 });
  }
  function candelabra(x, z, y, h = 1.7, count = 3) {
    bc(0.3, 0.1, x, y + 0.05, z, C_GOLD, { seg: 10 });
    bc(0.05, h, x, y + h / 2, z, C_GOLD, { seg: 8, collider: true });
    for (let i = 0; i < count; i++) {
      const dx = count === 1 ? 0 : (i - (count - 1) / 2) * 0.42;
      if (dx) bx(Math.abs(dx) * 2, 0.05, 0.05, x, y + h - 0.12, z, C_GOLD);
      candleInst.push({ x: x + dx, y: y + h + 0.12 - Math.abs(dx) * 0.18, z, s: 1 });
    }
  }
  function chandelier(x, y, z, ceilingY, r = 1.5, count = 10) {
    batch.torus(r, 0.07, x, y, z, C_GOLD, Math.PI / 2);
    bc(0.035, ceilingY - y, x, (ceilingY + y) / 2, z, C_IRON, { seg: 6 });
    for (let i = 0; i < count; i++) {
      const a = (i / count) * Math.PI * 2;
      candleInst.push({ x: x + Math.cos(a) * r, y: y + 0.22, z: z + Math.sin(a) * r, s: 1 });
      bsph(0.07, x + Math.cos(a + 0.3) * r, y - 0.24, z + Math.sin(a + 0.3) * r, 0xd8ecf6);
    }
    bsph(0.2, x, y - 0.35, z, C_GOLD);
  }
  function counter(x, z, y, w, ry = 0, color = C_WOOD_D) {
    piece(x, z, y, ry, 0, 0.55, 0, w, 1.1, 0.85, color, { collider: true });
    piece(x, z, y, ry, 0, 1.16, 0, w + 0.3, 0.12, 1.05, C_WOOD_L);
    for (let i = 0; i < Math.floor(w / 0.9); i++) {
      const dx = -w / 2 + 0.55 + i * 0.9;
      piece(x, z, y, ry, dx, 0.55, 0.46, 0.62, 0.78, 0.05, C_WOOD);
    }
  }
  function stackBooks(x, z, y, n = 4, ry = 0) {
    let cy = y;
    for (let i = 0; i < n; i++) {
      const bh = rr(0.09, 0.15);
      bx(rr(0.42, 0.58), bh, rr(0.3, 0.42), x + rr(-0.04, 0.04), cy + bh / 2, z + rr(-0.04, 0.04), pick(BOOK_COLORS), { ry: ry + rr(-0.22, 0.22) });
      cy += bh;
    }
    return cy;
  }
  function bottlesRow(x, z, y, ry, w, n = 7) {
    for (let i = 0; i < n; i++) {
      const dx = (i - (n - 1) / 2) * (w / Math.max(1, n - 0.4));
      const col = pick([0x3ec96b, 0x3e8ac9, 0xc93e5d, 0xe8b64c, 0x7a4ec9, 0x2ec9b8]);
      pcyl(x, z, y, ry, dx, 0.2, 0, 0.11, 0.4, col, { seg: 9 });
      pcyl(x, z, y, ry, dx, 0.47, 0, 0.045, 0.16, col, { seg: 7 });
      pcyl(x, z, y, ry, dx, 0.58, 0, 0.05, 0.07, 0xc9a86a, { seg: 7 });
    }
  }
  function owlFigure(x, z, y, ry = 0, s = 1, color = 0x8a6a4a) {
    psph(x, z, y, ry, 0, 0.42 * s, 0, 0.34 * s, color, { sy: 1.25 });
    psph(x, z, y, ry, 0, 0.42 * s, 0.2 * s, 0.26 * s, 0xe8dcc0, { sy: 1.2, sz: 0.55 });
    psph(x, z, y, ry, 0, 0.88 * s, 0.05 * s, 0.27 * s, color);
    psph(x, z, y, ry, -0.11 * s, 0.9 * s, 0.27 * s, 0.11 * s, 0xf2ead6, { sz: 0.4 });
    psph(x, z, y, ry, 0.11 * s, 0.9 * s, 0.27 * s, 0.11 * s, 0xf2ead6, { sz: 0.4 });
    psph(x, z, y, ry, -0.11 * s, 0.9 * s, 0.34 * s, 0.05 * s, 0x1c140c);
    psph(x, z, y, ry, 0.11 * s, 0.9 * s, 0.34 * s, 0.05 * s, 0x1c140c);
    const [bx2, bz2] = L(x, z, ry, 0, 0.34 * s);
    bcone(0.06 * s, 0.14 * s, bx2, y + 0.78 * s, bz2, 0xe8a63e, { seg: 6, rx: Math.PI * 0.72 });
    for (const side of [-1, 1]) {
      const [tx, tz] = L(x, z, ry, side * 0.2 * s, 0);
      bcone(0.09 * s, 0.26 * s, tx, y + 1.14 * s, tz, color, { seg: 6, rz: -side * 0.35 });
      psph(x, z, y, ry, side * 0.34 * s, 0.48 * s, -0.05 * s, 0.3 * s, color, { sx: 0.38, sy: 1.15, sz: 0.8 });
    }
  }
  function perch(x, z, y, len, ry = 0, h = 1.5) {
    for (const dx of [-len / 2, len / 2]) pcyl(x, z, y, ry, dx, h / 2, 0, 0.06, h, C_WOOD_D, { seg: 7 });
    pcyl(x, z, y, ry, 0, h, 0, 0.055, len + 0.3, C_WOOD, { seg: 7, rz: Math.PI / 2 });
    colliderFor(x, y + h / 2, z, len, h, 0.3, ry);
  }
  function broom(x, z, y, ry = 0, lean = 0.28) {
    const [hx, hz] = L(x, z, ry, 0, 0);
    bc(0.035, 1.55, hx, y + 0.95, hz, 0x7a4a26, { seg: 7, rx: lean, ry });
    const [tx, tz] = L(x, z, ry, 0, -Math.sin(lean) * 0.85);
    bcone(0.17, 0.62, tx, y + 0.32, tz, 0xc2a35e, { seg: 9, rx: Math.PI + lean * 0.6 });
    bc(0.09, 0.14, tx, y + 0.58, tz, 0x8a2e35, { seg: 8 });
  }
  function broomRack(x, z, y, ry = 0, id = null, name = 'Broom Rack') {
    piece(x, z, y, ry, -1.5, 0.75, 0, 0.14, 1.5, 0.5, C_WOOD_D, { collider: true });
    piece(x, z, y, ry, 1.5, 0.75, 0, 0.14, 1.5, 0.5, C_WOOD_D);
    piece(x, z, y, ry, 0, 1.42, 0, 3.2, 0.12, 0.42, C_WOOD_D);
    piece(x, z, y, ry, 0, 0.18, 0.16, 3.2, 0.1, 0.6, C_WOOD);
    for (let i = 0; i < 5; i++) {
      const [bx2, bz2] = L(x, z, ry, -1.15 + i * 0.58, 0.3);
      broom(bx2, bz2, y + 0.1, ry, 0.34);
    }
    if (id) addInteract(id, name, x, y + 1, z, 3.2, 'broom');
  }
  function noticeBoard(x, z, y, ry = 0, id = 'notice-board') {
    for (const dx of [-1.15, 1.15]) pcyl(x, z, y, ry, dx, 1.05, 0, 0.08, 2.1, C_WOOD_D, { seg: 8, collider: true });
    piece(x, z, y, ry, 0, 1.95, 0, 2.7, 1.7, 0.12, C_WOOD_D);
    const [px, pz] = L(x, z, ry, 0, 0.09);
    M(new THREE.PlaneGeometry(2.45, 1.48),
      std({ map: boardTex('NOTICE BOARD', ['Quidditch tryouts: Saturday', 'Hogsmeade weekend: sign up', 'Lost: one very rude toad', 'Library closes at nine']), roughness: 0.92 }),
      px, y + 1.95, pz, { ry, cast: false });
    const [rx2, rz2] = L(x, z, ry, 0, 0.1);
    M(prismGeometry(3.0, 0.55, 0.7), matRoofRed, rx2, y + 3.05, rz2, { ry });
    if (id) addInteract(id, 'Notice Board', x, y + 1.8, z, 3.2, 'notice');
  }
  function globe(x, z, y, s = 1) {
    bc(0.3 * s, 0.12, x, y + 0.06, z, C_WOOD_D, { seg: 10, collider: true });
    bc(0.06 * s, 0.75 * s, x, y + 0.45 * s, z, C_GOLD, { seg: 8 });
    bsph(0.52 * s, x, y + 1.25 * s, z, 0x2e6e9e);
    for (let i = 0; i < 7; i++) {
      const a = rr(0, Math.PI * 2), b = rr(-0.9, 0.9);
      bsph(rr(0.13, 0.24) * s, x + Math.cos(a) * Math.cos(b) * 0.5 * s, y + (1.25 + Math.sin(b) * 0.5) * s, z + Math.sin(a) * Math.cos(b) * 0.5 * s, 0x4a8a3e, { sy: 0.55 });
    }
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.58 * s, 0.03 * s, 6, 30), matGold);
    ring.position.set(x, y + 1.25 * s, z); ring.rotation.x = 1.15; group.add(ring);
  }
  function telescope(x, z, y, ry = 0) {
    for (let i = 0; i < 3; i++) {
      const a = ry + (i / 3) * Math.PI * 2;
      bc(0.045, 1.35, x + Math.cos(a) * 0.34, y + 0.62, z + Math.sin(a) * 0.34, C_WOOD_D, { seg: 6, rz: Math.cos(a) * 0.42, rx: -Math.sin(a) * 0.42 });
    }
    const [tx, tz] = L(x, z, ry, 0, 0.25);
    bc(0.14, 1.9, tx, y + 1.55, tz, 0xb08a3e, { seg: 12, rx: Math.PI / 2 - 0.62, ry, collider: true });
    const [ex, ez] = L(x, z, ry, 0, -0.55);
    bc(0.07, 0.5, ex, y + 1.12, ez, 0x8a6a2e, { seg: 9, rx: Math.PI / 2 - 0.62, ry });
  }
  function hourglass(x, z, y, sandColor, s = 1) {
    pcyl(x, z, y, 0, 0, 0.06 * s, 0, 0.34 * s, 0.12 * s, C_WOOD_D, { seg: 10 });
    pcyl(x, z, y, 0, 0, 1.14 * s, 0, 0.34 * s, 0.12 * s, C_WOOD_D, { seg: 10 });
    for (let i = 0; i < 3; i++) {
      const a = (i / 3) * Math.PI * 2;
      bc(0.035 * s, 1.05 * s, x + Math.cos(a) * 0.3 * s, y + 0.6 * s, z + Math.sin(a) * 0.3 * s, C_GOLD, { seg: 6 });
    }
    bcone(0.26 * s, 0.5 * s, x, y + 0.82 * s, z, 0xcfe0e8, { seg: 12, rx: Math.PI });
    bcone(0.26 * s, 0.5 * s, x, y + 0.38 * s, z, 0xcfe0e8, { seg: 12 });
    bcone(0.19 * s, 0.34 * s, x, y + 0.3 * s, z, sandColor, { seg: 10 });
  }
  function cabinet(x, z, y, ry = 0, w = 1.7, h = 2.7, color = 0x3d2c1c) {
    piece(x, z, y, ry, 0, h / 2, 0, w, h, 0.72, color, { collider: true });
    piece(x, z, y, ry, 0, h + 0.1, 0, w + 0.24, 0.2, 0.86, C_WOOD_D);
    for (const dx of [-w / 4, w / 4]) {
      piece(x, z, y, ry, dx, h * 0.52, 0.39, w * 0.4, h * 0.78, 0.06, 0x2e2014);
      psph(x, z, y, ry, dx > 0 ? 0.1 : -0.1, h * 0.5, 0.46, 0.06, C_GOLD);
    }
  }
  function cage(x, z, y, s = 1, animal = 0x8a6a4a) {
    pcyl(x, z, y, 0, 0, 0.08, 0, 0.5 * s, 0.16, C_WOOD_D, { seg: 12, collider: true });
    for (let i = 0; i < 10; i++) {
      const a = (i / 10) * Math.PI * 2;
      bc(0.025 * s, 0.95 * s, x + Math.cos(a) * 0.46 * s, y + 0.62 * s, z + Math.sin(a) * 0.46 * s, C_GOLD, { seg: 5 });
    }
    batch.torus(0.47 * s, 0.035 * s, x, y + 1.1 * s, z, C_GOLD, Math.PI / 2);
    bsph(0.3 * s, x, y + 0.42 * s, z, animal, { sy: 0.9 });
    bsph(0.19 * s, x, y + 0.74 * s, z + 0.12 * s, animal);
    bsph(0.05 * s, x - 0.09 * s, y + 0.78 * s, z + 0.28 * s, 0x1c140c);
    bsph(0.05 * s, x + 0.09 * s, y + 0.78 * s, z + 0.28 * s, 0x1c140c);
  }
  function skeleton(x, z, y, ry = 0) {
    pcyl(x, z, y, ry, 0, 0.1, 0, 0.42, 0.2, C_WOOD_D, { seg: 10, collider: true });
    pcyl(x, z, y, ry, 0, 1.15, -0.12, 0.045, 2.1, C_IRON, { seg: 6 });
    const bone = 0xe4dcc4;
    psph(x, z, y, ry, 0, 2.42, 0, 0.27, bone, { sy: 1.18 });
    piece(x, z, y, ry, 0, 2.16, 0.1, 0.3, 0.18, 0.24, bone);
    psph(x, z, y, ry, -0.11, 2.46, 0.23, 0.075, 0x1c1a16);
    psph(x, z, y, ry, 0.11, 2.46, 0.23, 0.075, 0x1c1a16);
    pcyl(x, z, y, ry, 0, 1.78, 0, 0.055, 0.85, bone, { seg: 7 });
    for (let i = 0; i < 4; i++) {
      const [rx2, rz2] = L(x, z, ry, 0, 0.02);
      batch.torus(0.34 - i * 0.035, 0.035, rx2, y + 2.02 - i * 0.19, rz2, bone, Math.PI / 2.25, ry, 0);
    }
    piece(x, z, y, ry, 0, 1.24, 0, 0.44, 0.2, 0.24, bone);
    for (const side of [-1, 1]) {
      pcyl(x, z, y, ry, side * 0.48, 1.78, 0, 0.045, 0.78, bone, { seg: 6, rz: side * 0.28 });
      pcyl(x, z, y, ry, side * 0.6, 1.08, 0.05, 0.04, 0.7, bone, { seg: 6, rz: side * 0.12 });
      pcyl(x, z, y, ry, side * 0.18, 0.78, 0, 0.055, 0.82, bone, { seg: 6 });
      pcyl(x, z, y, ry, side * 0.18, 0.2, 0, 0.045, 0.4, bone, { seg: 6 });
    }
  }
  function sortingHat(x, z, y) {
    bc(0.52, 0.09, x, y + 0.05, z, 0x5d4630, { seg: 14 });
    bcone(0.4, 0.95, x, y + 0.55, z, 0x6e5236, { seg: 12, rz: 0.14 });
    bsph(0.17, x + 0.22, y + 1.0, z, 0x6e5236, { sy: 1.3 });
    bx(0.34, 0.06, 0.06, x, y + 0.42, z + 0.36, 0x2e2014);
    bsph(0.055, x - 0.14, y + 0.62, z + 0.33, 0x2e2014);
    bsph(0.055, x + 0.14, y + 0.62, z + 0.33, 0x2e2014);
  }
  function phoenix(x, z, y, ry = 0) {
    perch(x, z, y, 1.1, ry, 1.45);
    const py = y + 1.45;
    psph(x, z, py, ry, 0, 0.48, 0, 0.36, 0xc94a1e, { sy: 1.25 });
    psph(x, z, py, ry, 0, 0.42, 0.2, 0.27, 0xe8862e, { sy: 1.15, sz: 0.6 });
    psph(x, z, py, ry, 0, 1.02, 0.08, 0.24, 0xd85a24);
    const [bx2, bz2] = L(x, z, ry, 0, 0.36);
    bcone(0.09, 0.34, bx2, py + 0.98, bz2, 0xe8b64c, { seg: 7, rx: Math.PI * 0.62 });
    for (let i = 0; i < 3; i++) {
      const [tx, tz] = L(x, z, ry, (i - 1) * 0.13, -0.3);
      bcone(0.11, 1.25, tx, py + 0.02, tz, i === 1 ? 0xe8b64c : 0xc94a1e, { seg: 7, rx: Math.PI + 0.42, rz: (i - 1) * 0.22 });
    }
    for (const side of [-1, 1]) {
      psph(x, z, py, ry, side * 0.4, 0.55, -0.06, 0.36, 0xb83e18, { sx: 0.34, sy: 1.2, sz: 0.85 });
      const [cx2, cz2] = L(x, z, ry, side * 0.1, 0.02);
      bcone(0.07, 0.42, cx2, py + 1.32, cz2, 0xe8862e, { seg: 6, rz: -side * 0.4 });
    }
  }
  function candyJar(x, z, y, color, s = 1) {
    const jar = CY(0.3 * s, 0.34 * s, 0.72 * s, 14, x, y + 0.36 * s, z, matGlass, { cast: false });
    jar.renderOrder = 3;
    for (let i = 0; i < 7; i++) bsph(0.11 * s, x + rr(-0.16, 0.16) * s, y + rr(0.14, 0.55) * s, z + rr(-0.16, 0.16) * s, color);
    bc(0.32 * s, 0.09 * s, x, y + 0.77 * s, z, C_GOLD, { seg: 14 });
  }
  function roundTable(x, z, y, r = 0.85, color = C_WOOD) {
    bc(r, 0.1, x, y + 0.76, z, color, { seg: 18, collider: true });
    bc(0.09, 0.72, x, y + 0.36, z, C_WOOD_D, { seg: 8 });
    bc(r * 0.55, 0.08, x, y + 0.04, z, C_WOOD_D, { seg: 14 });
  }
  function mug(x, z, y, color = 0xb8a888) {
    bc(0.09, 0.16, x, y + 0.08, z, color, { seg: 10 });
    bc(0.085, 0.03, x, y + 0.17, z, 0xf2e6c8, { seg: 10 });
  }

  // ---------- Hagrid's hut & pumpkin patch ----------
  {
    const hx = HAGRID.x, hz = HAGRID.z, hy = gy(hx, hz);
    CY(5.6, 6.1, 4.6, 16, hx, hy + 2.3, hz, matStoneWarm, { collider: [11, 4.6, 11] });
    CO(7.6, 4.8, 16, hx, hy + 4.6 + 2.4, hz, matThatch);
    CY(0.55, 0.65, 3.4, 10, hx + 3.1, hy + 7.4, hz - 1.6, matStoneDark);
    anim.smoke.push(new THREE.Vector3(hx + 3.1, hy + 9.3, hz - 1.6));
    doorVisual(hx - 5.85, hy, hz, -Math.PI / 2, 1.9, 3.2, 0x4e3420);
    signPlane("Hagrid's Hut", 'Keeper of Keys and Grounds', hx - 6.15, hy + 3.9, hz, -Math.PI / 2, 4.6);
    for (const a of [0.6, 1.5, 2.6, 3.8, 5.1]) {
      const dx = Math.cos(a), dz = Math.sin(a);
      windowInst.push({ x: hx + dx * 5.85, y: hy + 2.7, z: hz + dz * 5.85, ry: Math.atan2(dx, dz), w: 1.25, h: 1.7 });
    }
    // porch, wood pile, barrels, scarecrow
    bx(3.4, 0.24, 5.2, hx - 7.2, hy + 0.12, hz, 0x7d7668);
    for (const dz of [-2.3, 2.3]) bc(0.12, 3.0, hx - 8.6, hy + 1.5, hz + dz, C_WOOD_D, { seg: 8 });
    M(prismGeometry(5.6, 1.1, 3.2), matThatch, hx - 7.4, hy + 3.4, hz, { ry: Math.PI / 2 });
    for (let i = 0; i < 9; i++) {
      bc(0.17, 1.5, hx + 4.6 + (i % 3) * 0.38, hy + 0.2 + Math.floor(i / 3) * 0.36, hz + 5.4, 0x6e5136, { rz: Math.PI / 2, seg: 8 });
    }
    barrel(hx - 6.8, hz + 3.6, hy); barrel(hx - 6.1, hz + 4.6, hy, 0.85); crate(hx - 7.4, hz - 3.8, hy, 1.0, 0.3);
    const scx = hx + 15, scz = hz + 13, scy = gy(scx, scz);
    bc(0.07, 2.3, scx, scy + 1.15, scz, C_WOOD_D, { seg: 7, collider: true });
    bx(1.7, 0.1, 0.1, scx, scy + 1.72, scz, C_WOOD_D, { ry: 0.4 });
    bsph(0.34, scx, scy + 2.25, scz, 0xd88a2e);
    bcone(0.55, 0.5, scx, scy + 2.62, scz, 0xc2a35e, { seg: 10 });
    bx(0.85, 1.05, 0.42, scx, scy + 1.35, scz, 0x5d6e3a, { ry: 0.4 });
    // pumpkin patch
    fenceRun(hx + 8, hz + 7, hx + 24, hz + 7);
    fenceRun(hx + 24, hz + 7, hx + 24, hz + 21);
    fenceRun(hx + 24, hz + 21, hx + 8, hz + 21);
    fenceRun(hx + 8, hz + 21, hx + 8, hz + 12);
    for (let i = 0; i < 26; i++) {
      const x = hx + rr(9.5, 22.5), z = hz + rr(8.5, 19.5), s = rr(0.35, 0.95);
      bsph(s, x, gy(x, z) + s * 0.72, z, pick([0xd86e1e, 0xe8862e, 0xc95d16]), { sy: 0.82 });
      bc(0.06, 0.3, x, gy(x, z) + s * 1.55, z, 0x4a6e2e, { seg: 6, rz: 0.3 });
      bsph(0.5, x + rr(-0.8, 0.8), gy(x, z) + 0.16, z + rr(-0.8, 0.8), 0x4a7a34, { sy: 0.32 });
    }
    for (let row = 0; row < 3; row++) {
      for (let i = 0; i < 6; i++) {
        const x = hx - 2 + i * 2.2, z = hz + 11 + row * 2.4;
        plant(x, z, gy(x, z), rr(0.7, 1.0), pick([0x4a8a34, 0x6ea63e, 0x3f7a4a]), 0x6e5136, rng() < 0.4);
      }
    }
    lampPost(hx - 9.5, hz - 3.4, gy(hx - 9.5, hz - 3.4));
    addZone('hagrid-hut', "Hagrid's Hut", hx, hy + 2, hz, 30);
    linkToRoom('door-hagrid-hut', "Hagrid's Hut", hx - 7.6, hy + 0.2, hz, 'hagridHut', "Enter Hagrid's Hut",
      [hx - 9.2, hy + 0.2, hz], "Leave Hagrid's Hut");
    addInteract('pumpkin-patch', 'Pumpkin Patch', hx + 16, gy(hx + 16, hz + 14) + 0.8, hz + 14, 6, 'ingredient');
    addInteract('hagrid-garden', "Hagrid's Garden", hx + 3, gy(hx + 3, hz + 13) + 0.8, hz + 13, 5, 'ingredient');
    // Quidditch broom rack + ball chest (pitch built earlier)
    const qx = QUIDDITCH.x - 22, qz = QUIDDITCH.z + 44;
    broomRack(qx, qz, gy(qx, qz), 0.3, 'quidditch-brooms', 'Quidditch Broom Rack');
    chest(QUIDDITCH.x + 18, QUIDDITCH.z + 42, gy(QUIDDITCH.x + 18, QUIDDITCH.z + 42), -0.4,
      { id: 'quidditch-balls', name: 'Quidditch Ball Chest', kind: 'quidditch' });
    bsph(0.34, QUIDDITCH.x + 19.6, gy(QUIDDITCH.x + 19.6, QUIDDITCH.z + 42) + 0.34, QUIDDITCH.z + 42, 0x9a2e35);
    bsph(0.2, QUIDDITCH.x + 16.6, gy(QUIDDITCH.x + 16.6, QUIDDITCH.z + 43.4) + 0.2, QUIDDITCH.z + 43.4, 0x2c2e33);
    bsph(0.14, QUIDDITCH.x + 20.4, gy(QUIDDITCH.x + 20.4, QUIDDITCH.z + 40.8) + 0.5, QUIDDITCH.z + 40.8, 0xf2d492);
  }

  // ---------- Hogsmeade station & the Hogwarts Express ----------
  {
    const sx = STATION.x, sz = STATION.z;
    const st = building({
      x: sx - 16, z: sz - 12, ry: 0, w: 24, d: 11, h: 7.5, baseY: 0, wallMat: matStoneWarm,
      roofMat: matRoof, roofH: 4.4, floors: 2, porch: true, sign: 'Hogsmeade Station',
      signSub: 'Hogwarts Express', signY: 6.4, smoke: true, flowerBoxes: true, shutters: 0x7a1f24,
    });
    addZone('station', 'Hogsmeade Station', sx, 2, sz + 8, 52);
    addInteract('station-ticket-office', 'Ticket Office', st.frontX, 1.6, st.frontZ, 3.4, 'shop');
    // platform + canopy
    bx(88, 1.1, 7.5, sx - 4, 0.55, sz + 12.5, 0x8d877c, { collider: true });
    bx(88, 0.22, 7.9, sx - 4, 1.18, sz + 12.5, 0xa39c8e);
    for (let i = 0; i < 8; i++) {
      const px = sx - 42 + i * 11;
      bc(0.14, 4.6, px, 3.4, sz + 9.6, C_IRON, { seg: 8 });
      bc(0.14, 4.6, px, 3.4, sz + 15.2, C_IRON, { seg: 8 });
    }
    M(prismGeometry(90, 1.9, 8.6), matRoofRed, sx - 4, 6.55, sz + 12.4, { ry: Math.PI / 2 });
    signPlane('Platform 9¾', 'Hogwarts Express', sx - 4, 4.9, sz + 16.9, 0, 8.5, '#5d1f24', '#f2d492');
    for (let i = 0; i < 5; i++) bench(sx - 34 + i * 15, sz + 10.6, 1.3, 3.2, 0);
    lampPost(sx - 44, sz + 15.6, 1.3); lampPost(sx + 36, sz + 15.6, 1.3);
    crate(sx + 30, sz + 11, 1.3, 1.0, 0.2); crate(sx + 31.2, sz + 11.2, 1.3, 0.8, -0.3);
    barrel(sx - 40, sz + 11, 1.3); chest(sx + 24, sz + 10.8, 1.3, 0.15, { id: 'station-trunk', name: 'Student Trunk' });
    // track: ballast ribbon, sleepers, rails following the terrain
    const trackZ = sz + 22;
    ribbon([[-340, trackZ], [-200, trackZ], [sx, trackZ], [-40, trackZ], [40, trackZ]], 4.6, matDirt, 0.1, 0.2);
    for (let x = -338; x < 40; x += 1.15) sleeperSpots.push({ x, y: gy(x, trackZ) + 0.16, z: trackZ });
    for (const dz of [-0.75, 0.75]) {
      for (let x = -338; x < 38; x += 9.5) {
        const y1 = gy(x, trackZ), y2 = gy(x + 9.5, trackZ);
        bx(9.6, 0.16, 0.14, x + 4.75, (y1 + y2) / 2 + 0.34, trackZ + dz, 0x8d929c, { rz: Math.atan2(y2 - y1, 9.5) });
      }
    }
    // the train itself (parked, steaming gently)
    const train = new THREE.Group();
    train.position.set(sx + 34, 0.42, trackZ);
    group.add(train);
    const locoRed = std({ color: 0x7a1f24, roughness: 0.42, metalness: 0.35 });
    const locoBlack = std({ color: 0x1c1e22, roughness: 0.5, metalness: 0.4 });
    const brass = std({ color: 0xb08a3e, roughness: 0.3, metalness: 0.85 });
    function trainBox(w, h, d, x, y, z, mat) {
      const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
      m.position.set(x, y, z); m.castShadow = shadows; m.receiveShadow = true; train.add(m); return m;
    }
    function wheel(x, z, r) {
      const m = new THREE.Mesh(new THREE.CylinderGeometry(r, r, 0.22, 18), locoBlack);
      m.rotation.x = Math.PI / 2; m.position.set(x, r, z); m.castShadow = shadows; train.add(m);
      const hub = new THREE.Mesh(new THREE.CylinderGeometry(r * 0.34, r * 0.34, 0.28, 10), locoRed);
      hub.rotation.x = Math.PI / 2; hub.position.set(x, r, z); train.add(hub);
    }
    // locomotive
    const boiler = new THREE.Mesh(new THREE.CylinderGeometry(1.05, 1.05, 6.4, 18), locoBlack);
    boiler.rotation.z = Math.PI / 2; boiler.position.set(3.4, 2.15, 0); boiler.castShadow = shadows; train.add(boiler);
    const nose = new THREE.Mesh(new THREE.SphereGeometry(1.05, 16, 12), locoBlack);
    nose.scale.set(0.55, 1, 1); nose.position.set(6.6, 2.15, 0); train.add(nose);
    trainBox(7.6, 0.5, 2.5, 2.6, 1.05, 0, locoRed);
    trainBox(2.7, 2.9, 2.6, -1.7, 2.75, 0, locoRed); // cab
    trainBox(3.1, 0.3, 3.0, -1.7, 4.35, 0, locoBlack);
    for (const dz of [-1.32, 1.32]) {
      const win = new THREE.Mesh(new THREE.PlaneGeometry(1.15, 1.05), matWindowWarm);
      win.position.set(-1.7, 3.35, dz); win.rotation.y = dz > 0 ? 0 : Math.PI; train.add(win);
    }
    const chimney = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.26, 1.5, 12), locoBlack);
    chimney.position.set(5.7, 3.85, 0); chimney.castShadow = shadows; train.add(chimney);
    anim.steam.push(new THREE.Vector3(sx + 34 + 5.7, 0.42 + 4.7, trackZ));
    for (const [dx, r] of [[3.6, 0.52], [1.9, 0.42]]) {
      const dome = new THREE.Mesh(new THREE.SphereGeometry(r, 14, 10), brass);
      dome.position.set(dx, 3.25, 0); train.add(dome);
    }
    const lampMesh = new THREE.Mesh(new THREE.SphereGeometry(0.3, 12, 10), matLamp);
    lampMesh.position.set(7.35, 2.5, 0); train.add(lampMesh);
    const trainLight = new THREE.PointLight(0xffc46b, 10, 26, 1.8);
    trainLight.position.set(7.8, 2.5, 0); train.add(trainLight);
    anim.trainLamp = { light: trainLight, base: 10 };
    const cow = new THREE.Mesh(prismGeometry(2.5, 1.5, 1.7), locoRed);
    cow.rotation.z = -Math.PI / 2.4; cow.position.set(7.15, 0.75, 0); cow.castShadow = shadows; train.add(cow);
    for (const [wx, wr] of [[5.6, 0.55], [3.2, 0.95], [0.9, 0.95], [-1.6, 0.7]]) { wheel(wx, -1.05, wr); wheel(wx, 1.05, wr); }
    // tender
    trainBox(4.6, 1.9, 2.55, -5.9, 1.95, 0, locoRed);
    trainBox(4.9, 0.35, 2.8, -5.9, 1.0, 0, locoBlack);
    for (let i = 0; i < 12; i++) {
      const coal = new THREE.Mesh(new THREE.SphereGeometry(rr(0.3, 0.55), 8, 6), locoBlack);
      coal.position.set(-5.9 + rr(-1.8, 1.8), 2.95, rr(-0.85, 0.85)); coal.scale.y = 0.6; train.add(coal);
    }
    signPlane('Hogwarts Express', '', sx + 34 - 5.9, 2.35, trackZ + 1.42, 0, 4.6, '#5d1f24', '#f2d492');
    for (const wx of [-7.4, -4.4]) { wheel(wx, -1.05, 0.62); wheel(wx, 1.05, 0.62); }
    // carriages
    const carriageMat = std({ color: 0x6e2430, roughness: 0.5, metalness: 0.2 });
    for (let c = 0; c < 3; c++) {
      const cx0 = -14.5 - c * 12.4;
      trainBox(11.4, 2.7, 2.7, cx0, 2.35, 0, carriageMat);
      trainBox(11.7, 0.4, 2.95, cx0, 3.9, 0, locoBlack);
      const roofCurve = new THREE.Mesh(new THREE.CylinderGeometry(1.55, 1.55, 11.5, 14, 1, false, 0, Math.PI), locoBlack);
      roofCurve.rotation.z = Math.PI / 2; roofCurve.rotation.y = Math.PI / 2;
      roofCurve.scale.set(1, 1, 0.42); roofCurve.position.set(cx0, 4.08, 0); train.add(roofCurve);
      trainBox(11.4, 0.5, 2.5, cx0, 0.85, 0, locoBlack);
      for (const dz of [-1.37, 1.37]) {
        for (let i = 0; i < 6; i++) {
          const win = new THREE.Mesh(new THREE.PlaneGeometry(1.15, 1.25), matWindowWarm);
          win.position.set(cx0 - 4.4 + i * 1.78, 2.72, dz);
          win.rotation.y = dz > 0 ? 0 : Math.PI; train.add(win);
        }
        const stripe = new THREE.Mesh(new THREE.BoxGeometry(11.42, 0.16, 0.04), brass);
        stripe.position.set(cx0, 1.78, dz); train.add(stripe);
      }
      for (const wx of [cx0 - 4.2, cx0 - 2.6, cx0 + 2.6, cx0 + 4.2]) { wheel(wx, -1.05, 0.58); wheel(wx, 1.05, 0.58); }
    }
    addCollider(sx + 34 - 12, 2.4, trackZ, 62, 4.8, 3.4);
    addInteract('hogwarts-express', 'The Hogwarts Express', sx + 30, 2.4, trackZ - 3.4, 9, 'train');
    fenceRun(sx - 52, sz + 30, sx + 46, sz + 30);
  }

  // ---------- Hogsmeade village ----------
  {
    const vx = HOGSMEADE.x;
    addZone('hogsmeade', 'Hogsmeade Village', vx, 3, HOGSMEADE.z, 82);
    const shops = [
      // side: -1 west (faces east), +1 east (faces west); z along the street
      { side: -1, z: 104, name: "Ceridwen's Cauldrons", sub: 'All sizes, self-stirring', w: 15, d: 12, h: 7, wall: tinted(matPlaster, 0xb8c4a8), roof: matRoof, trim: 0x33503a, shutters: 0x33503a },
      { side: -1, z: 128, name: 'The Three Broomsticks', sub: 'Butterbeer served here', w: 19, d: 14, h: 9.5, wall: matStoneWarm, roof: matRoofRed, trim: 0x4e3420, room: 'threeBroomsticks', porch: true, smoke: true, signBg: '#4e3420' },
      { side: -1, z: 152, name: 'Honeydukes', sub: 'Sweets for every taste', w: 16, d: 12, h: 7.5, wall: tinted(matPlaster, 0xf0c8d8), roof: std({ map: texRoof, color: 0x7ab8a0, roughness: 0.9 }), trim: 0x2e7a5c, room: 'honeydukes', shutters: 0x2e7a5c, flowerBoxes: true, signBg: '#2e7a5c', signFg: '#ffe9f2' },
      { side: -1, z: 176, name: "Scrivenshaft's", sub: 'Quills, ink and parchment', w: 15, d: 12, h: 8, wall: tinted(matPlaster, 0xd8c8a8), roof: matRoof, trim: 0x4a3a5c, shutters: 0x4a3a5c },
      { side: -1, z: 200, name: 'Gladrags Wizardwear', sub: 'Robes for all occasions', w: 16, d: 12, h: 8.5, wall: tinted(matPlaster, 0xc8b8e0), roof: matRoofRed, trim: 0x5c2e6e, shutters: 0x5c2e6e, flowerBoxes: true },
      { side: -1, z: 224, name: "Madam Puddifoot's", sub: 'Tea shop', w: 14, d: 11, h: 6.5, wall: tinted(matPlaster, 0xf2d8e2), roof: matThatch, trim: 0x9a4a6e, shutters: 0x9a4a6e, flowerBoxes: true, smoke: true },
      { side: 1, z: 104, name: 'Ollivanders', sub: 'Fine wands since 382 BC', w: 14, d: 12, h: 8, wall: matStoneDark, roof: matRoof, trim: 0x2c2418, shutters: 0x2c2418 },
      { side: 1, z: 128, name: "Zonko's Joke Shop", sub: 'Tricks, jokes and mayhem', w: 16, d: 12, h: 7.5, wall: tinted(matPlaster, 0xf2c48a), roof: std({ map: texRoof, color: 0xb86ee8, roughness: 0.9 }), trim: 0xe86e1e, room: 'zonkos', shutters: 0xe86e1e, signBg: '#e86e1e', signFg: '#fff2d8' },
      { side: 1, z: 152, name: "The Hog's Head", sub: 'Rooms and refreshments', w: 16, d: 13, h: 8, wall: matStoneDark, roof: matThatch, trim: 0x33291e, room: 'hogsHead', smoke: true, signBg: '#2c2418' },
      { side: 1, z: 176, name: 'Dervish and Banges', sub: 'Magical equipment repaired', w: 15, d: 12, h: 7.5, wall: tinted(matPlaster, 0xb8c8d8), roof: matRoof, trim: 0x2e4a6e, shutters: 0x2e4a6e },
      { side: 1, z: 200, name: 'Tomes and Scrolls', sub: 'Books old and new', w: 15, d: 12, h: 8.5, wall: tinted(matPlaster, 0xd8b89a), roof: matRoofRed, trim: 0x6e3a1e, shutters: 0x6e3a1e },
      { side: 1, z: 224, name: 'Hogsmeade Post Office', sub: 'Owls for every delivery', w: 16, d: 12, h: 7, wall: tinted(matPlaster, 0xe8e0c8), roof: matRoof, trim: 0x7a1f24, shutters: 0x7a1f24, flowerBoxes: true },
    ];
    for (const s of shops) {
      const ry = s.side < 0 ? Math.PI / 2 : -Math.PI / 2;
      const bx0 = vx + s.side * (6.2 + s.d / 2);
      const info = building({
        x: bx0, z: s.z, ry, w: s.w, d: s.d, h: s.h, baseY: gy(bx0, s.z),
        wallMat: s.wall, roofMat: s.roof, roofH: s.d * 0.46, floors: Math.max(2, Math.round(s.h / 3.4)),
        trim: s.trim, shutters: s.shutters, flowerBoxes: s.flowerBoxes, porch: s.porch, smoke: s.smoke,
        sign: s.name, signSub: s.sub, signBg: s.signBg, signFg: s.signFg,
      });
      const slug = s.name.toLowerCase().replace(/[^a-z]+/g, '-').replace(/^-|-$/g, '');
      if (s.room) {
        linkToRoom('door-' + slug, s.name, info.frontX, info.baseY + 0.2, info.frontZ, s.room,
          'Enter ' + s.name, [info.frontX, info.baseY + 0.2, info.frontZ + 3.2], 'Leave ' + s.name);
      } else {
        addInteract('shop-' + slug, s.name, info.frontX, info.baseY + 1.6, info.frontZ, 3.6, 'shop');
      }
      // barrels, crates and a hanging lantern by every shopfront
      const [cx2, cz2] = L(bx0, s.z, ry, -s.w / 2 + 1.6, s.d / 2 + 1.5);
      if (rng() < 0.8) barrel(cx2, cz2, gy(cx2, cz2), rr(0.85, 1.05));
      const [kx, kz] = L(bx0, s.z, ry, s.w / 2 - 1.7, s.d / 2 + 1.4);
      if (rng() < 0.7) crate(kx, kz, gy(kx, kz), rr(0.8, 1.05), rr(0, 0.6));
    }
    // street lamps, benches, well, signpost
    for (let i = 0; i < 7; i++) {
      const z = 104 + i * 21, x = vx + (i % 2 ? 5.4 : -5.4);
      lampPost(x, z, gy(x, z));
    }
    bench(vx - 5.6, 164, gy(vx - 5.6, 164), 2.6, Math.PI / 2);
    bench(vx + 5.6, 188, gy(vx + 5.6, 188), 2.6, -Math.PI / 2);
    {
      const wx = vx + 9.5, wz = 188, wy = gy(wx, wz);
      CY(1.5, 1.65, 1.1, 12, wx, wy + 0.55, wz, matStone, { collider: [3.1, 1.1, 3.1] });
      const wellWater = new THREE.Mesh(new THREE.CircleGeometry(1.3, 20),
        std({ color: 0x1e4a5e, roughness: 0.2, emissive: 0x0e2e3e, emissiveIntensity: 0.5 }));
      wellWater.rotation.x = -Math.PI / 2; wellWater.position.set(wx, wy + 0.92, wz); group.add(wellWater);
      for (const dx of [-1.45, 1.45]) bc(0.1, 2.6, wx + dx, wy + 1.3, wz, C_WOOD_D, { seg: 8 });
      M(prismGeometry(3.8, 1.2, 2.6), matRoofRed, wx, wy + 3.15, wz, { ry: Math.PI / 2 });
      bc(0.07, 2.9, wx, wy + 2.35, wz, C_WOOD, { seg: 7, rz: Math.PI / 2 });
      bc(0.26, 0.42, wx, wy + 1.55, wz, 0x6e5136, { seg: 10 });
      addInteract('village-well', 'Village Well', wx, wy + 1.2, wz, 3.2, 'well');
    }
    {
      const px = vx + 6.4, pz = 240, py = gy(px, pz);
      bc(0.11, 3.6, px, py + 1.8, pz, C_WOOD_D, { seg: 8, collider: true });
      signPlane('Hogsmeade', '', px, py + 3.35, pz, 0.5, 3.4);
      signPlane('Hogwarts Castle', '', px, py + 2.65, pz, 2.2, 3.4);
      signPlane('The Shrieking Shack', '', px, py + 1.95, pz, -0.9, 3.4);
    }
    // The Shrieking Shack on its hill
    const shx = -342, shz = 92, shy = gy(shx, shz);
    const shack = building({
      x: shx, z: shz, ry: 0.55, w: 15, d: 12, h: 8.5, baseY: shy,
      wallMat: tinted(matWoodDark, 0x8a7a68), roofMat: matThatch, roofH: 5, floors: 2,
      trim: 0x2c2418, chimney: true, sign: 'The Shrieking Shack', signSub: 'Keep out', signY: 7.2,
    });
    for (let i = 0; i < 7; i++) {
      const [bx2, bz2] = L(shx, shz, 0.55, rr(-6, 6), 6.25);
      bx(rr(1.6, 2.6), 0.34, 0.1, bx2, shy + rr(1.6, 6.4), bz2, 0x5d4a34, { ry: 0.55, rz: rr(-0.5, 0.5) });
    }
    fenceRun(shx - 14, shz + 13, shx + 13, shz + 16, 0x4a3a28);
    fenceRun(shx + 13, shz + 16, shx + 15, shz - 11, 0x4a3a28);
    for (let i = 0; i < 5; i++) {
      const x = shx + rr(-17, 17), z = shz + rr(-15, 17);
      if (Math.hypot(x - shx, z - shz) < 10) continue;
      const ty = gy(x, z);
      bc(0.24, 4.6, x, ty + 2.3, z, 0x3d342a, { seg: 7, rz: rr(-0.12, 0.12), collider: true });
      for (let b = 0; b < 4; b++) {
        bc(0.07, rr(1.8, 2.8), x + rr(-0.9, 0.9), ty + rr(3.6, 5.2), z + rr(-0.9, 0.9), 0x3d342a,
          { seg: 5, rz: rr(-1.1, 1.1), rx: rr(-0.7, 0.7) });
      }
    }
    addZone('shrieking-shack', 'The Shrieking Shack', shx, shy + 2, shz, 34);
    addInteract('shrieking-shack-door', 'The Shrieking Shack (boarded up)', shack.frontX, shy + 1.6, shack.frontZ, 3.6, 'locked');
    chest(shx + 11, shz + 12, gy(shx + 11, shz + 12), 0.8, { id: 'shack-chest', name: 'Weathered Chest' });
  }

  // ---------- the castle ----------
  function roofBlock(cx, cz, w, d, topY, roofH, mat, ridgeX = false) {
    if (ridgeX) M(prismGeometry(d + 1.6, roofH, w + 1.6), mat, cx, topY + roofH / 2 - 0.05, cz, { ry: Math.PI / 2 });
    else M(prismGeometry(w + 1.6, roofH, d + 1.6), mat, cx, topY + roofH / 2 - 0.05, cz, {});
    bx(w + 0.7, 0.55, d + 0.7, cx, topY + 0.1, cz, 0x6e675c);
  }
  function castleBlock(cx, cz, w, d, h, o = {}) {
    B(w, h, d, cx, CASTLE_Y + h / 2, cz, o.mat || matStone, { collider: [w, h + 6, d] });
    bx(w + 2, 4, d + 2, cx, CASTLE_Y - 1.4, cz, 0x6e675c);
    roofBlock(cx, cz, w, d, CASTLE_Y + h, o.roofH || 9, o.roofMat || matRoof, o.ridgeX);
    merlonsRect(cx, cz, w + 0.4, d + 0.4, CASTLE_Y + h + 0.75, 0);
    // buttresses on the long faces
    const n = Math.max(3, Math.floor((o.ridgeX ? w : d) / 11));
    for (let i = 0; i <= n; i++) {
      const t = -0.5 + i / n;
      if (o.ridgeX) {
        bx(1.5, h * 0.82, 1.6, cx + t * w, CASTLE_Y + h * 0.41, cz + d / 2 + 0.55, 0x7d7668, { rx: 0.06 });
        bx(1.5, h * 0.82, 1.6, cx + t * w, CASTLE_Y + h * 0.41, cz - d / 2 - 0.55, 0x7d7668, { rx: -0.06 });
      } else {
        bx(1.6, h * 0.82, 1.5, cx + w / 2 + 0.55, CASTLE_Y + h * 0.41, cz + t * d, 0x7d7668, { rz: -0.06 });
        bx(1.6, h * 0.82, 1.5, cx - w / 2 - 0.55, CASTLE_Y + h * 0.41, cz + t * d, 0x7d7668, { rz: 0.06 });
      }
    }
    return { topY: CASTLE_Y + h };
  }
  function wingedBoar(x, z, y, ry, s = 1) {
    piece(x, z, y, ry, 0, 0.75 * s, 0, 1.5 * s, 1.5 * s, 1.5 * s, 0x7d7668, { collider: true });
    psph(x, z, y, ry, 0, 2.05 * s, 0, 0.72 * s, 0x8d877c, { sz: 1.35, sy: 0.95 });
    psph(x, z, y, ry, 0, 2.3 * s, 0.95 * s, 0.42 * s, 0x8d877c);
    pcyl(x, z, y, ry, 0, 2.18 * s, 1.32 * s, 0.2 * s, 0.42 * s, 0x7d7668, { seg: 9, rx: Math.PI / 2 });
    for (const side of [-1, 1]) {
      const [ex, ez] = L(x, z, ry, side * 0.34 * s, 0.82 * s);
      bcone(0.13 * s, 0.42 * s, ex, y + 2.72 * s, ez, 0x7d7668, { seg: 6, rz: -side * 0.4 });
      const [tx, tz] = L(x, z, ry, side * 0.24 * s, 1.3 * s);
      bcone(0.07 * s, 0.34 * s, tx, y + 2.02 * s, tz, 0xe8e2d2, { seg: 6, rx: -0.5 });
      piece(x, z, y, ry, side * 0.78 * s, 2.75 * s, -0.25 * s, 0.16 * s, 1.7 * s, 0.95 * s, 0x9a958c, { rz: -side * 0.62, rx: 0.25 });
      pcyl(x, z, y, ry, side * 0.4 * s, 1.62 * s, 0.55 * s, 0.13 * s, 0.75 * s, 0x7d7668, { seg: 7 });
      pcyl(x, z, y, ry, side * 0.4 * s, 1.62 * s, -0.6 * s, 0.13 * s, 0.75 * s, 0x7d7668, { seg: 7 });
    }
  }
  {
    addZone('castle', 'Hogwarts Castle', 0, CASTLE_Y + 4, -8, 92);
    addZone('courtyard', 'The Courtyard', -2, CASTLE_Y + 2, 54, 48);
    // main keep, wings, north range
    castleBlock(0, -18, 76, 52, 30, { ridgeX: true, roofH: 11 });
    castleBlock(52, 18, 30, 58, 24, { roofH: 10 });                    // Great Hall wing
    castleBlock(-52, -2, 28, 64, 24, { roofH: 9.5 });                  // west classrooms wing
    castleBlock(0, -52, 66, 24, 26, { ridgeX: true, roofH: 9, mat: matStoneDark }); // north range
    castleBlock(-30, 22, 20, 26, 18, { roofH: 7, mat: matStoneWarm }); // south-west annex
    // towers
    tower(-40, -46, 6.5, 42, CASTLE_Y, { roofH: 15 });
    tower(40, -46, 6.5, 44, CASTLE_Y, { roofH: 15, windowKind: 'blue' });
    tower(-40, 10, 6, 38, CASTLE_Y, { roofH: 14 });
    tower(38, 12, 5.6, 36, CASTLE_Y, { roofH: 13 });
    tower(-66, 30, 5.4, 34, CASTLE_Y, { roofH: 13 });
    tower(67, 47, 5.6, 36, CASTLE_Y, { roofH: 14 });
    tower(67, -11, 5.4, 34, CASTLE_Y, { roofH: 13 });
    tower(-66, -34, 5.8, 40, CASTLE_Y, { roofH: 14 });
    tower(-34, -40, 7.2, 50, CASTLE_Y, { roofH: 17 });                 // Gryffindor Tower
    tower(30, -44, 7.2, 52, CASTLE_Y, { roofH: 17, windowKind: 'blue' }); // Ravenclaw Tower
    tower(16, -30, 5.2, 44, CASTLE_Y, { roofH: 15 });
    tower(-18, -34, 4.8, 40, CASTLE_Y, { roofH: 14 });
    // Astronomy Tower: flat top, dome and telescope
    const astro = tower(-8, -26, 8.6, 56, CASTLE_Y, { flat: true, levels: 7, windowsPerLevel: 5 });
    CY(4.6, 5.2, 3.4, 14, -8, astro.topY + 1.7, -26, matStoneDark);
    SP(4.7, -8, astro.topY + 3.3, -26, matRoof, { scale: [1, 0.72, 1] });
    bcone(0.2, 2.6, -8, astro.topY + 7.6, -26, C_GOLD, { seg: 6 });
    telescope(-3.4, -21.5, astro.topY + 0.5, 0.8);
    addZone('astronomy-tower', 'Astronomy Tower', -8, astro.topY + 2, -26, 16);
    // Clock Tower with a working face
    tower(34, 2, 6.4, 44, CASTLE_Y, { roofH: 16, levels: 5 });
    {
      const clockY = CASTLE_Y + 36, clockZ = 2 + 6.55;
      const face = M(new THREE.CircleGeometry(3.1, 36), std({ map: texClock, roughness: 0.7 }), 34, clockY, clockZ, { cast: false });
      face.name = 'clock-face';
      const ring = new THREE.Mesh(new THREE.TorusGeometry(3.15, 0.22, 8, 40), matGold);
      ring.position.set(34, clockY, clockZ); group.add(ring);
      const hourPivot = new THREE.Group(); hourPivot.position.set(34, clockY, clockZ + 0.16); group.add(hourPivot);
      const hourHand = new THREE.Mesh(new THREE.BoxGeometry(0.3, 1.7, 0.08), matIron);
      hourHand.position.y = 0.7; hourPivot.add(hourHand);
      const minPivot = new THREE.Group(); minPivot.position.set(34, clockY, clockZ + 0.24); group.add(minPivot);
      const minHand = new THREE.Mesh(new THREE.BoxGeometry(0.2, 2.5, 0.08), matIron);
      minHand.position.y = 1.05; minPivot.add(minHand);
      anim.clockHands.push({ hourPivot, minPivot });
    }
    // windows across the facades
    for (const fy of [7, 13, 19, 25]) windowsRow(0, CASTLE_Y + fy, 8.12, 0, 13, 5.5, 1.7, 3.6);
    for (const fy of [8, 15, 22]) windowsRow(0, CASTLE_Y + fy, -44.12, Math.PI, 12, 5.8, 1.6, 3.4);
    for (const fy of [9, 16, 22]) windowsRow(0, CASTLE_Y + fy, -64.12, Math.PI, 10, 6, 1.6, 3.4, 'blue');
    // Great Hall tall windows
    for (let i = 0; i < 7; i++) windowInst.push({ x: 67.12, y: CASTLE_Y + 12.5, z: -4 + i * 7.4, ry: Math.PI / 2, w: 2.7, h: 12 });
    for (let i = 0; i < 4; i++) windowInst.push({ x: 36.88, y: CASTLE_Y + 12.5, z: 20 + i * 7.4, ry: -Math.PI / 2, w: 2.7, h: 12 });
    for (let i = 0; i < 3; i++) windowInst.push({ x: 43 + i * 9, y: CASTLE_Y + 12.5, z: 47.12, ry: 0, w: 2.9, h: 12.5 });
    // west wing windows
    for (const fy of [7, 13, 19]) {
      for (let i = 0; i < 8; i++) windowInst.push({ x: -66.12, y: CASTLE_Y + fy, z: -28 + i * 8, ry: -Math.PI / 2, w: 1.7, h: 3.4 });
      windowsRow(-52, CASTLE_Y + fy, 30.12, 0, 4, 5.6, 1.7, 3.4);
      for (let i = 0; i < 5; i++) windowInst.push({ x: -37.88, y: CASTLE_Y + fy, z: -20 + i * 11, ry: Math.PI / 2, w: 1.6, h: 3.2 });
    }
    // roof spires and chimneys
    for (const [x, z, y] of [[-26, -18, 49], [24, -18, 49], [52, 2, 42], [52, 34, 42], [-52, -20, 41], [-52, 16, 41], [0, -52, 43]]) {
      bc(0.55, 3.2, x, CASTLE_Y + y - 8 + 1.2, z, 0x7d7668, { seg: 8 });
      bcone(1.15, 3.6, x, CASTLE_Y + y - 8 + 4.4, z, 0x3d4657, { seg: 8 });
      bsph(0.24, x, CASTLE_Y + y - 8 + 6.4, z, C_GOLD);
    }
    for (const [x, z] of [[-14, -40], [20, -58], [-58, 8]]) {
      bx(1.3, 4.6, 1.3, x, CASTLE_Y + 34, z, 0x8a5a48);
      anim.smoke.push(new THREE.Vector3(x, CASTLE_Y + 36.6, z));
    }
    // grand entrance
    doorVisual(0, CASTLE_Y, 8.25, 0, 4.4, 6.4, 0x3d2a18);
    {
      const arch = new THREE.Mesh(new THREE.TorusGeometry(3.4, 0.55, 10, 28, Math.PI), matStoneDark);
      arch.position.set(0, CASTLE_Y + 6.2, 8.45); arch.castShadow = shadows; group.add(arch);
      bx(1.1, 6.4, 1.0, -3.35, CASTLE_Y + 3.2, 8.45, 0x6e675c, { collider: true });
      bx(1.1, 6.4, 1.0, 3.35, CASTLE_Y + 3.2, 8.45, 0x6e675c, { collider: true });
      for (let i = 0; i < 4; i++) bx(9 - i * 0.7, 0.34, 1.15, 0, CASTLE_Y + 0.12 + i * 0.05, 10.6 + i * 1.05, 0x8d877c);
    }
    signPlane('Hogwarts', 'School of Witchcraft and Wizardry', 0, CASTLE_Y + 11.4, 8.55, 0, 15, '#2c2418', '#f2d492');
    wingedBoar(-7.2, 14.5, CASTLE_Y, 0, 1.15);
    wingedBoar(7.2, 14.5, CASTLE_Y, 0, 1.15);
    torch(-4.6, CASTLE_Y + 3.4, 8.5, 0, false);
    torch(4.6, CASTLE_Y + 3.4, 8.5, 0, false);
    for (const house of [HOUSES.gryffindor, HOUSES.slytherin, HOUSES.ravenclaw, HOUSES.hufflepuff]) {
      const idx = [HOUSES.gryffindor, HOUSES.slytherin, HOUSES.ravenclaw, HOUSES.hufflepuff].indexOf(house);
      banner(-16.5 + idx * 11, CASTLE_Y + 17.5, 8.45, 0, house.bg, house.fg, house.letter, house.name.toUpperCase(), 2.6, 5.4);
    }
    linkToRoom('door-castle-entrance', 'Hogwarts Entrance', 0, CASTLE_Y + 0.2, 12.6, 'entranceHall',
      'Enter Hogwarts Castle', [0, CASTLE_Y + 0.2, 16], 'Leave the Castle');
    // Great Hall side door, kitchens door, Gryffindor Tower door
    doorVisual(36.8, CASTLE_Y, 38, -Math.PI / 2, 2.4, 4.2, 0x4a3220);
    signPlane('Great Hall', '', 36.55, CASTLE_Y + 5.3, 38, -Math.PI / 2, 4.6);
    linkToRoom('door-great-hall-side', 'Great Hall', 34.2, CASTLE_Y + 0.2, 38, 'greatHall', 'Enter the Great Hall', null);
    doorVisual(-44, CASTLE_Y, 30.25, 0, 1.9, 3.1, 0x4e3420);
    signPlane('Kitchens', 'Tickle the pear', -44, CASTLE_Y + 4.1, 30.55, 0, 3.8);
    linkToRoom('door-kitchens', 'Hogwarts Kitchens', -44, CASTLE_Y + 0.2, 33.2, 'kitchens',
      'Enter the Kitchens', [-44, CASTLE_Y + 0.2, 36], 'Leave the Kitchens');
    doorVisual(-34, CASTLE_Y, -64.25, Math.PI, 2.0, 3.4, 0x5d1f24);
    signPlane('Gryffindor Tower', '', -34, CASTLE_Y + 4.5, -64.55, Math.PI, 5.2, '#7a1f24', '#e8b64c');
    linkToRoom('door-gryffindor-tower', 'Gryffindor Tower', -34, CASTLE_Y + 0.2, -67.2, 'gryffindor',
      'Enter Gryffindor Common Room', null);
    // courtyard paving, fountain, cloisters
    bx(76, 0.16, 84, -2, CASTLE_Y + 0.02, 52, 0x8d877c);
    {
      const pave = M(new THREE.PlaneGeometry(76, 84), matCobble, -2, CASTLE_Y + 0.12, 52, { rx: -Math.PI / 2, cast: false });
      pave.name = 'courtyard-paving';
    }
    {
      const fx = -2, fz = 54;
      CY(4.4, 4.8, 1.15, 20, fx, CASTLE_Y + 0.58, fz, matStone, { collider: [8.8, 1.3, 8.8] });
      const fwater = new THREE.Mesh(new THREE.CircleGeometry(4.0, 28),
        std({ color: 0x2e7a9e, roughness: 0.15, emissive: 0x14405e, emissiveIntensity: 0.55, transparent: true, opacity: 0.92 }));
      fwater.rotation.x = -Math.PI / 2; fwater.position.set(fx, CASTLE_Y + 1.02, fz); group.add(fwater);
      anim.fountainWater = fwater;
      bc(0.42, 2.6, fx, CASTLE_Y + 2.2, fz, 0x8d877c, { seg: 12 });
      CY(1.7, 0.8, 0.55, 16, fx, CASTLE_Y + 3.65, fz, matStone);
      bc(0.2, 1.1, fx, CASTLE_Y + 4.4, fz, 0x8d877c, { seg: 10 });
      bsph(0.42, fx, CASTLE_Y + 5.25, fz, C_GOLD);
      const jetMat = std({ color: 0xbfe2f2, transparent: true, opacity: 0.5, roughness: 0.1, depthWrite: false });
      for (let i = 0; i < 8; i++) {
        const a = (i / 8) * Math.PI * 2;
        const jet = CO(0.16, 2.5, 7, fx + Math.cos(a) * 1.55, CASTLE_Y + 2.7, fz + Math.sin(a) * 1.55, jetMat,
          { cast: false, rz: Math.cos(a) * 0.55, rx: -Math.sin(a) * 0.55 });
        jet.renderOrder = 3;
        anim.fountainJets.push({ mesh: jet, phase: i * 0.8 });
      }
      const centreJet = CO(0.3, 2.1, 8, fx, CASTLE_Y + 5.9, fz, jetMat, { cast: false });
      centreJet.renderOrder = 3;
      anim.fountainJets.push({ mesh: centreJet, phase: 0 });
      addInteract('courtyard-fountain', 'Courtyard Fountain', fx, CASTLE_Y + 1.4, fz, 6, 'fountain');
    }
    // cloister colonnades along the west and east edges of the courtyard
    for (const sideX of [-33, 31]) {
      for (let i = 0; i < 8; i++) {
        const cz = 20 + i * 9.5;
        bc(0.34, 5.4, sideX, CASTLE_Y + 2.7, cz, 0x8d877c, { seg: 10, collider: true });
        bc(0.52, 0.5, sideX, CASTLE_Y + 5.55, cz, 0x7d7668, { seg: 10 });
        if (i < 7) {
          const arch = new THREE.Mesh(new THREE.TorusGeometry(4.55, 0.34, 8, 22, Math.PI), matStone);
          arch.position.set(sideX, CASTLE_Y + 5.7, cz + 4.75);
          arch.rotation.y = Math.PI / 2; arch.castShadow = shadows; group.add(arch);
        }
      }
      M(prismGeometry(5.6, 1.7, 72), matRoof, sideX, CASTLE_Y + 8.6, 53, {});
      bx(5.2, 0.4, 72, sideX, CASTLE_Y + 7.65, 53, 0x6e675c);
    }
    // hedges, benches, statues, planters
    for (const [x, z, w, d] of [[-20, 30, 12, 2], [16, 30, 12, 2], [-20, 78, 12, 2], [16, 78, 12, 2], [-24, 54, 2, 16], [20, 54, 2, 16]]) {
      bx(w, 1.25, d, x, CASTLE_Y + 0.62, z, 0x2e5c2a, { collider: true });
      const n = Math.floor(Math.max(w, d) / 2);
      for (let i = 0; i < n; i++) {
        const t = n === 1 ? 0 : -0.5 + i / (n - 1);
        bsph(0.95, x + (w > d ? t * (w - 2) : 0), CASTLE_Y + 1.45, z + (d > w ? t * (d - 2) : 0), pick([0x35682e, 0x2e5c2a, 0x3f7a34]), { sy: 0.8 });
      }
    }
    bench(-14, 44, CASTLE_Y + 0.12, 3.4, 0.5); bench(10, 64, CASTLE_Y + 0.12, 3.4, -0.5);
    bench(-14, 64, CASTLE_Y + 0.12, 3.4, -0.5); bench(10, 44, CASTLE_Y + 0.12, 3.4, 0.5);
    statue(-27, 18, CASTLE_Y, 0.4, 0.95, 0x9a958c, { hat: true, beard: true, book: true });
    statue(23, 18, CASTLE_Y, -0.4, 0.95, 0x9a958c, { sword: true });
    statue(-27, 88, CASTLE_Y, 2.7, 0.95, 0x8d877c, { book: true });
    statue(23, 88, CASTLE_Y, -2.7, 0.95, 0x8d877c, { hat: true });
    noticeBoard(11.5, 19, CASTLE_Y, -0.35, 'courtyard-notice-board');
    broomRack(-25, 36, CASTLE_Y, Math.PI / 2, 'courtyard-brooms', 'Courtyard Broom Rack');
    chest(-28.5, 70, CASTLE_Y, 0.9, { id: 'courtyard-chest', name: 'Hidden Chest' });
    for (const [x, z] of [[-12, 24], [8, 24], [-12, 84], [8, 84]]) {
      plant(x, z, CASTLE_Y, 1.25, 0x3f7a34, 0x7d7668, true);
    }
    addInteract('courtyard-planter', 'Herb Planter', -12, CASTLE_Y + 1.2, 24, 3, 'ingredient');
    // duelling practice dummy
    {
      const dx = 24, dz = 72;
      bc(0.5, 0.24, dx, CASTLE_Y + 0.12, dz, C_WOOD_D, { seg: 10, collider: true });
      bc(0.09, 1.9, dx, CASTLE_Y + 1.1, dz, C_WOOD_D, { seg: 8 });
      bsph(0.34, dx, CASTLE_Y + 2.25, dz, 0xc2a35e);
      bx(0.85, 1.05, 0.5, dx, CASTLE_Y + 1.55, dz, 0x9a7a4a, { ry: 0.3 });
      bx(1.5, 0.14, 0.14, dx, CASTLE_Y + 1.9, dz, 0xc2a35e, { ry: 0.3 });
      addInteract('duelling-dummy', 'Duelling Practice Dummy', dx, CASTLE_Y + 1.6, dz, 3.4, 'training');
    }
    lampPost(-18, 40, CASTLE_Y); lampPost(14, 40, CASTLE_Y);
    lampPost(-18, 68, CASTLE_Y); lampPost(14, 68, CASTLE_Y);
    // south gate and grounds wall
    for (const [x1, x2] of [[-52, -7], [7, 52]]) {
      const mx = (x1 + x2) / 2, len = Math.abs(x2 - x1);
      B(len, 4.6, 1.6, mx, CASTLE_Y + 2.3, 95, matStone, { collider: [len, 4.6, 1.6] });
      merlonsRect(mx, 95, len, 1.7, CASTLE_Y + 5.05, 0);
    }
    tower(-7.5, 95, 3.1, 11, CASTLE_Y, { roofH: 6.5, levels: 2, windowsPerLevel: 3 });
    tower(7.5, 95, 3.1, 11, CASTLE_Y, { roofH: 6.5, levels: 2, windowsPerLevel: 3 });
    wingedBoar(-7.5, 95, CASTLE_Y + 14.6, 0, 0.8);
    wingedBoar(7.5, 95, CASTLE_Y + 14.6, 0, 0.8);
    signPlane('Hogwarts', '', 0, CASTLE_Y + 9.6, 95.4, 0, 8.5, '#2c2418', '#f2d492');
    bx(15.5, 0.5, 0.5, 0, CASTLE_Y + 8.2, 95, 0x4e3a26);
    for (const side of [-1, 1]) {
      const gate = new THREE.Group();
      gate.position.set(side * 5.6, CASTLE_Y, 95);
      gate.rotation.y = side * -0.85;
      for (let i = 0; i < 7; i++) {
        const bar = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 4.4, 6), matIron);
        bar.position.set(side * (0.5 + i * 0.78), 2.2, 0); gate.add(bar);
        const spike = new THREE.Mesh(new THREE.ConeGeometry(0.1, 0.4, 6), matIron);
        spike.position.set(side * (0.5 + i * 0.78), 4.6, 0); gate.add(spike);
      }
      for (const fy of [0.7, 2.4, 4.1]) {
        const rail = new THREE.Mesh(new THREE.BoxGeometry(5.6, 0.12, 0.08), matIron);
        rail.position.set(side * 2.8, fy, 0); gate.add(rail);
      }
      group.add(gate);
    }
    addInteract('castle-gate', 'Hogwarts Gates', 0, CASTLE_Y + 2, 95, 6, 'gate');
    // Owlery tower, west of the castle
    {
      const ox = -82, oz = -50, oy = gy(ox, oz);
      const top = tower(ox, oz, 6.2, 34, oy, { flat: true, levels: 5, windowsPerLevel: 4, mat: matStoneDark });
      for (let i = 0; i < 8; i++) {
        const a = (i / 8) * Math.PI * 2;
        bc(0.3, 4.6, ox + Math.cos(a) * 5.6, top.topY + 2.3, oz + Math.sin(a) * 5.6, 0x7d7668, { seg: 8 });
        if (i % 2 === 0) owlFigure(ox + Math.cos(a) * 5.6, oz + Math.sin(a) * 5.6, top.topY + 4.6, Math.atan2(Math.cos(a), Math.sin(a)), 0.85, pick([0x8a6a4a, 0xb8a888, 0x5d4a34]));
      }
      CO(8.2, 6.4, 14, ox, top.topY + 7.8, oz, matRoof);
      bcone(0.18, 2.0, ox, top.topY + 11.8, oz, C_GOLD, { seg: 6 });
      doorVisual(ox, oy, oz + 6.35, 0, 2.0, 3.4, 0x4e3420);
      signPlane('Owlery', '', ox, oy + 4.6, oz + 6.6, 0, 4.2);
      linkToRoom('door-owlery', 'Owlery', ox, oy + 0.2, oz + 9.2, 'owlery', 'Enter the Owlery',
        [ox, oy + 0.2, oz + 12], 'Leave the Owlery');
      addZone('owlery-tower', 'Owlery Tower', ox, oy + 8, oz, 24);
      addInteract('owlery-perch', 'Owl Perch', ox + 4, oy + 1.6, oz + 7, 3.4, 'owl');
      perch(ox + 4, oz + 7, oy, 2.6, 0.4, 1.5);
      owlFigure(ox + 3.4, oz + 7, oy + 1.5, 0.4, 1, 0xb8a888);
      owlFigure(ox + 4.7, oz + 7, oy + 1.5, 0.2, 0.9, 0x6e5236);
    }
    // Herbology greenhouses, west of the courtyard
    {
      const gx = -86, gz = 30, gy0 = gy(gx, gz);
      bx(30, 1.6, 15, gx, gy0 + 0.4, gz, 0x7d7668, { collider: true });
      const glass = B(28, 5.4, 13, gx, gy0 + 3.9, gz, matGlass, { cast: false, collider: [28, 5.4, 13] });
      glass.renderOrder = 3;
      const roofGlass = M(prismGeometry(14.6, 4.6, 29.6), matGlass, gx, gy0 + 8.9, gz, { ry: Math.PI / 2, cast: false });
      roofGlass.renderOrder = 3;
      for (let i = 0; i <= 10; i++) {
        const x = gx - 14 + i * 2.8;
        bx(0.18, 5.6, 0.18, x, gy0 + 3.9, gz + 6.55, 0x33503a);
        bx(0.18, 5.6, 0.18, x, gy0 + 3.9, gz - 6.55, 0x33503a);
        bx(0.16, 0.16, 13.4, x, gy0 + 6.65, gz, 0x33503a);
      }
      for (const dz of [-6.55, 6.55]) bx(28.4, 0.24, 0.24, gx, gy0 + 6.65, gz + dz, 0x33503a);
      bx(29.8, 0.24, 0.24, gx, gy0 + 11.15, gz, 0x33503a);
      for (let i = 0; i < 14; i++) {
        const x = gx - 12 + (i % 7) * 4, z = gz - 3.6 + Math.floor(i / 7) * 7.2;
        plant(x, z, gy0 + 1.2, rr(1.2, 1.9), pick([0x3f8a34, 0x5da63e, 0x2e7a4a, 0x7ab84e]), 0x9a5a3e, rng() < 0.5);
      }
      doorVisual(gx + 8, gy0, gz + 6.7, 0, 2.2, 3.6, 0x2e5c40);
      signPlane('Herbology Greenhouses', 'Mind the Mandrakes', gx, gy0 + 7.6, gz + 7.0, 0, 9, '#1e4630', '#d8f2c8');
      linkToRoom('door-greenhouse', 'Herbology Greenhouse', gx + 8, gy0 + 0.2, gz + 9.6, 'herbology',
        'Enter the Greenhouse', [gx + 8, gy0 + 0.2, gz + 12.6], 'Leave the Greenhouse');
      addZone('greenhouses', 'Herbology Greenhouses', gx, gy0 + 3, gz, 30);
      addInteract('greenhouse-plants', 'Greenhouse Plants', gx - 10, gy0 + 2.2, gz + 8.6, 4, 'ingredient');
      for (let i = 0; i < 5; i++) plant(gx - 13 + i * 2.6, gz + 9.4, gy(gx - 13 + i * 2.6, gz + 9.4), 1.05, 0x4a8a34, 0x9a5a3e, i % 2 === 0);
    }
  }

  // ---------- interior room shell ----------
  anim.floatCandles = [];
  function roomShell(id, o = {}) {
    const R = rooms[id], { cx, cz, w, d, h } = R;
    const X = (dx) => cx + dx, Z = (dz) => cz + dz;
    B(w + 3, 0.5, d + 3, cx, -0.26, cz, o.floorMat || matWoodFloor, { cast: false });
    const wallMat = o.wallMat || matStone;
    B(w + 3, h, 1, cx, h / 2, cz - d / 2 - 0.5, wallMat, { cast: false, collider: [w + 3, h, 1] });
    B(w + 3, h, 1, cx, h / 2, cz + d / 2 + 0.5, wallMat, { cast: false, collider: [w + 3, h, 1] });
    B(1, h, d + 3, cx - w / 2 - 0.5, h / 2, cz, wallMat, { cast: false, collider: [1, h, d + 3] });
    B(1, h, d + 3, cx + w / 2 + 0.5, h / 2, cz, wallMat, { cast: false, collider: [1, h, d + 3] });
    B(w + 3, 0.5, d + 3, cx, h + 0.26, cz, o.ceilMat || matWoodDark, { cast: false });
    if (o.beams !== false) {
      const n = Math.max(2, Math.floor(d / 4.5));
      for (let i = 0; i <= n; i++) bx(w, 0.42, 0.5, cx, h - 0.32, cz - d / 2 + (i / n) * d, o.beamColor || 0x3d2c1c);
    }
    const wains = o.wainscot !== undefined ? o.wainscot : 0x4e3a26;
    if (wains) {
      bx(w, 1.3, 0.14, cx, 0.65, cz - d / 2 + 0.07, wains);
      bx(w, 1.3, 0.14, cx, 0.65, cz + d / 2 - 0.07, wains);
      bx(0.14, 1.3, d, cx - w / 2 + 0.07, 0.65, cz, wains);
      bx(0.14, 1.3, d, cx + w / 2 - 0.07, 0.65, cz, wains);
    }
    if (o.pillars) {
      const n = Math.max(2, Math.floor(d / 7));
      for (let i = 0; i <= n; i++) {
        const dz = -d / 2 + 2 + (i / n) * (d - 4);
        for (const dx of [-w / 2 + 0.75, w / 2 - 0.75]) {
          bc(0.42, h, X(dx), h / 2, Z(dz), o.pillarColor || 0x7d7668, { seg: 10, collider: true });
          bx(1.15, 0.5, 1.15, X(dx), h - 0.55, Z(dz), o.pillarColor || 0x7d7668);
          bx(1.15, 0.6, 1.15, X(dx), 0.3, Z(dz), o.pillarColor || 0x7d7668);
        }
      }
    }
    // windows on chosen walls, glowing from inside
    const winKind = o.windowKind || 'warm';
    const winList = winKind === 'blue' ? windowBlueInst : winKind === 'green' ? windowGreenInst : windowInst;
    const winH = o.windowH || Math.min(4.6, h * 0.52), winW = o.windowW || 1.9;
    const winY = o.windowY || h * 0.58;
    const walls = o.windows || ['north'];
    for (const wall of walls) {
      const along = (wall === 'north' || wall === 'south') ? w : d;
      const count = o.windowCount || Math.max(2, Math.floor(along / 6.5));
      for (let i = 0; i < count; i++) {
        const t = count === 1 ? 0 : -0.5 + i / (count - 1);
        if (wall === 'north') winList.push({ x: X(t * (w - 7)), y: winY, z: cz - d / 2 + 0.08, ry: 0, w: winW, h: winH });
        if (wall === 'south') winList.push({ x: X(t * (w - 7)), y: winY, z: cz + d / 2 - 0.08, ry: Math.PI, w: winW, h: winH });
        if (wall === 'east') winList.push({ x: cx + w / 2 - 0.08, y: winY, z: Z(t * (d - 7)), ry: -Math.PI / 2, w: winW, h: winH });
        if (wall === 'west') winList.push({ x: cx - w / 2 + 0.08, y: winY, z: Z(t * (d - 7)), ry: Math.PI / 2, w: winW, h: winH });
      }
    }
    if (o.paintings) {
      const n = o.paintings;
      for (let i = 0; i < n; i++) {
        const t = n === 1 ? 0 : -0.5 + i / (n - 1);
        painting(cx - w / 2 + 0.12, h * 0.55, Z(t * (d - 8)), Math.PI / 2, rr(1.3, 1.9), rr(1.8, 2.6), rng() < 0.3 ? 'landscape' : 'portrait');
        painting(cx + w / 2 - 0.12, h * 0.55, Z(-t * (d - 8)), -Math.PI / 2, rr(1.3, 1.9), rr(1.8, 2.6), rng() < 0.3 ? 'landscape' : 'portrait');
      }
    }
    if (o.torches !== false) {
      for (const [dx, dz, ry] of [[-w / 2 + 0.3, -d / 4, Math.PI / 2], [w / 2 - 0.3, -d / 4, -Math.PI / 2],
        [-w / 2 + 0.3, d / 4, Math.PI / 2], [w / 2 - 0.3, d / 4, -Math.PI / 2]]) {
        torch(X(dx), Math.min(3.4, h * 0.45), Z(dz), ry, false);
      }
    }
    if (o.chandeliers) {
      for (let i = 0; i < o.chandeliers; i++) {
        const dz = o.chandeliers === 1 ? 0 : -d / 4 + (i / (o.chandeliers - 1)) * (d / 2);
        chandelier(cx, h - 2.1, Z(dz), h, Math.min(2.1, w * 0.09), 12);
      }
    }
    if (o.rug) rug(cx, cz, 0.01, o.rug[0], o.rug[1], o.rug[2], 0, o.rug[3] || C_GOLD);
    // entrance door on the south wall + back-door teleport
    doorVisual(cx, 0, cz + d / 2 - 0.18, Math.PI, 2.1, 3.4, o.doorColor || 0x4a3220);
    signPlane(R.name, '', cx, Math.min(h - 0.9, 4.6), cz + d / 2 - 0.42, Math.PI, Math.min(w * 0.5, 8), o.signBg, o.signFg);
    const ret = roomReturns[id] || { x: 0, y: CASTLE_Y + 0.2, z: 18, name: 'Leave ' + R.name };
    addDoor('door-leave-' + id, ret.name, R.doorPos.x, R.doorPos.y, R.doorPos.z, ret.x, ret.y, ret.z, ret.name);
    addZone('room-' + id, R.name, cx, 2, cz, Math.max(w, d) / 2 + 5);
    return { ...R, X, Z };
  }
  function hubDoor(R, dx, dz, ry, roomId, signTitle, signBg, signFg) {
    const x = R.X(dx), z = R.Z(dz);
    const [vx, vz] = L(x, z, ry, 0, -0.85);
    doorVisual(vx, 0, vz, ry, 2.0, 3.4);
    const [sx, sz] = L(x, z, ry, 0, -0.55);
    signPlane(signTitle, '', sx, 4.35, sz, ry, Math.min(6.4, signTitle.length * 0.42 + 1.6), signBg, signFg);
    const [rx2, rz2] = L(x, z, ry, 0, 3.4);
    linkToRoom('door-hub-' + roomId, rooms[roomId].name, x, 0.2, z, roomId,
      'Enter ' + rooms[roomId].name, [rx2, 0.2, rz2], 'Back to the Entrance Hall');
  }
  function starCeiling(R, y, baseColor = 0x101a33) {
    const plane = M(new THREE.PlaneGeometry(R.w, R.d), std({ color: baseColor, roughness: 1 }), R.cx, y, R.cz, { rx: Math.PI / 2, cast: false, receive: false });
    plane.name = 'enchanted-ceiling';
    const n = 420, pos = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) {
      pos[i * 3] = R.cx + rr(-R.w / 2 + 1, R.w / 2 - 1);
      pos[i * 3 + 1] = y - rr(0.05, 0.5);
      pos[i * 3 + 2] = R.cz + rr(-R.d / 2 + 1, R.d / 2 - 1);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    const stars = new THREE.Points(g, new THREE.PointsMaterial({
      color: 0xfff2cf, size: 0.16, map: texSprite, transparent: true, opacity: 0.95, depthWrite: false,
    }));
    group.add(stars);
    const moon = new THREE.Sprite(new THREE.SpriteMaterial({ map: texSprite, color: 0xf6ecd2, transparent: true, opacity: 0.95, depthWrite: false }));
    moon.position.set(R.X(R.w * 0.3), y - 0.6, R.Z(-R.d * 0.28));
    moon.scale.set(4.2, 4.2, 1); group.add(moon);
  }
  function deskRows(R, rows, cols, dzStart, o = {}) {
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        const dx = (c - (cols - 1) / 2) * (o.spacingX || 3.4) + (o.dxOff || 0);
        const dz = dzStart + r * (o.spacingZ || 3.1);
        const x = R.X(dx), z = R.Z(dz);
        table(x, z, 0, 1.7, 0.95, 0, o.color || C_WOOD);
        chair(x, z + 0.95, 0, Math.PI, C_WOOD_D, o.cushion);
        if (rng() < 0.75) stackBooks(x + rr(-0.45, 0.45), z + rr(-0.2, 0.2), 0.85, Math.floor(rr(1, 4)));
        if (rng() < 0.5) bx(0.55, 0.03, 0.42, x + rr(-0.4, 0.4), 0.87, z, C_PARCH, { ry: rr(-0.4, 0.4) });
        if (rng() < 0.35) candleInst.push({ x: x + 0.62, y: 1.02, z: z - 0.28, s: 0.85 });
        if (o.prop) o.prop(x, z, r, c);
      }
    }
  }
  function teacherDesk(R, dz, o = {}) {
    const x = R.cx, z = R.Z(dz);
    table(x, z, 0, 3.4, 1.4, 0, C_WOOD_D);
    chair(x, z - 1.25, 0, 0, C_WOOD_D, o.cushion || 0x5d2e35);
    stackBooks(x - 1.15, z, 0.85, 4);
    candleInst.push({ x: x + 1.35, y: 1.02, z: z - 0.3, s: 1.1 });
    bx(0.8, 0.04, 0.55, x + 0.25, 0.87, z + 0.1, C_PARCH, { ry: 0.15 });
    bsph(0.14, x + 1.0, 0.98, z + 0.35, 0xc23b4e); // apple for the teacher
    if (o.globe) globe(R.X(-R.w / 2 + 2.4), R.Z(dz), 0, 1.15);
    if (o.id) addInteract(o.id, o.name || "Teacher's Desk", x, 1.2, z, 3, 'desk');
  }

  // ----- Entrance Hall & Grand Staircase (built first: it links every room) -----
  {
    const R = roomShell('entranceHall', {
      floorMat: matChecker, wallMat: matStone, windows: ['north'], windowKind: 'blue',
      windowH: 7.5, windowW: 2.6, windowY: 8.6, paintings: 4, chandeliers: 3, pillars: true,
      rug: [7, 19, 0x7a1f24, 0xe8b64c],
    });
    // grand staircase to a landing on the north wall
    for (let i = 0; i < 15; i++) {
      const stepY = (i + 1) * 0.42, stepZ = R.Z(-2.6 - i * 0.62);
      bx(11, stepY, 0.72, R.cx, stepY / 2, stepZ, i % 2 ? 0x8d877c : 0x9a958c);
      bx(7, 0.09, 0.66, R.cx, stepY + 0.03, stepZ, 0x7a1f24);
    }
    addCollider(R.cx, 2.6, R.Z(-7.2), 11, 5.2, 9.6);
    bx(17, 0.6, 3.4, R.cx, 6.55, R.Z(-11.2), 0x8d877c, { collider: true });
    for (const side of [-1, 1]) {
      for (let i = 0; i < 9; i++) {
        bc(0.09, 1.05, R.X(side * 5.35), 0.8 + i * 0.68, R.Z(-2.8 - i * 1.02), C_WOOD_D, { seg: 7 });
      }
      bx(0.16, 0.16, 10.4, R.X(side * 5.35), 3.9, R.Z(-6.9), C_WOOD_D, { rx: 0.6 });
      statue(R.X(side * 6.8), R.Z(-1.6), 0, side * -0.25, 0.8, 0x9a958c, { sword: side > 0, book: side < 0 });
    }
    for (let i = 0; i < 12; i++) bc(0.07, 1.0, R.X(-7.7 + i * 1.4), 7.35, R.Z(-9.7), C_WOOD_D, { seg: 6 });
    bx(16.6, 0.14, 0.14, R.cx, 7.9, R.Z(-9.7), C_WOOD_D);
    doorVisual(R.X(-5.5), 6.85, R.Z(-12.3), 0, 2.0, 3.4);
    doorVisual(R.X(5.5), 6.85, R.Z(-12.3), 0, 2.0, 3.4);
    painting(R.cx, 10.6, R.Z(-12.35), 0, 4.6, 3.4, 'landscape');
    // the moving staircase: a flight that swings between landings
    {
      const pivot = new THREE.Group();
      pivot.position.set(R.X(10.5), 6.4, R.Z(-10.5));
      const flight = new GeoBatch();
      for (let i = 0; i < 13; i++) {
        flight.box(2.6, 0.34, 0.85, 0, -0.45 - i * 0.48, 1.2 + i * 0.82, i % 2 ? 0x8d877c : 0x9a958c);
        flight.box(1.8, 0.07, 0.78, 0, -0.25 - i * 0.48, 1.2 + i * 0.82, 0x24466e);
      }
      for (const side of [-1, 1]) {
        for (let i = 0; i < 7; i++) flight.cyl(0.07, 1.0, side * 1.22, 0.1 - i * 0.96, 1.4 + i * 1.64, 0x4e3a26, 0, 0, 0, 7);
        flight.box(0.13, 0.13, 11.6, side * 1.22, -2.15, 6.1, 0x4e3a26, 0, 0.545, 0);
      }
      const flightMesh = flight.buildMesh();
      pivot.add(flightMesh);
      group.add(pivot);
      anim.staircase = pivot;
      addInteract('moving-staircase', 'The Moving Staircase', R.X(10.5), 3.4, R.Z(-4), 6, 'staircase');
    }
    // house point hourglasses along the west wall
    const houseList = [HOUSES.gryffindor, HOUSES.slytherin, HOUSES.ravenclaw, HOUSES.hufflepuff];
    houseList.forEach((house, i) => {
      const x = R.X(-R.w / 2 + 1.9), z = R.Z(-7.5 + i * 3.4);
      bx(1.15, 1.0, 1.15, x, 0.5, z, 0x6e675c, { collider: true });
      hourglass(x, z, 1.0, house.color, 1.5);
      signPlane(house.name, '', x + 0.75, 3.15, z, Math.PI / 2, 3.1, house.bg, house.fg);
    });
    addInteract('house-points', 'House Point Hourglasses', R.X(-R.w / 2 + 2.6), 1.8, R.Z(-2.4), 4.5, 'house-points');
    armor(R.X(R.w / 2 - 1.8), R.Z(1.5), 0, -Math.PI / 2, 0x24466e);
    armor(R.X(-R.w / 2 + 1.8), R.Z(9.8), 0, Math.PI / 2, 0x7a1f24);
    noticeBoard(R.X(8.5), R.Z(10.6), 0, Math.PI, 'entrance-notice-board');
    chest(R.X(-9), R.Z(10.8), 0, 0.2, { id: 'entrance-chest', name: 'Old Trunk' });
    bench(R.X(-8), R.Z(4), 0, 4.2, Math.PI / 2);
    bench(R.X(8), R.Z(4), 0, 4.2, Math.PI / 2);
    candelabra(R.X(-6.5), R.Z(10.8), 0, 2.0, 3);
    candelabra(R.X(6.5), R.Z(10.8), 0, 2.0, 3);
    // doors to the rest of the castle
    hubDoor(R, R.w / 2 - 2.1, -6, -Math.PI / 2, 'greatHall', 'Great Hall');
    hubDoor(R, R.w / 2 - 2.1, -1, -Math.PI / 2, 'library', 'Library');
    hubDoor(R, R.w / 2 - 2.1, 4, -Math.PI / 2, 'charms', 'Charms');
    hubDoor(R, R.w / 2 - 2.1, 9, -Math.PI / 2, 'transfiguration', 'Transfiguration');
    hubDoor(R, -R.w / 2 + 2.1, 1.5, Math.PI / 2, 'potions', 'Potions Dungeon', '#173d2c', '#c8f2d8');
    hubDoor(R, -R.w / 2 + 2.1, 6.5, Math.PI / 2, 'dada', 'Defence Against the Dark Arts');
    hubDoor(R, -7.5, R.d / 2 - 2.1, Math.PI, 'gryffindor', 'Gryffindor', HOUSES.gryffindor.bg, HOUSES.gryffindor.fg);
    hubDoor(R, 7.5, R.d / 2 - 2.1, Math.PI, 'slytherin', 'Slytherin', HOUSES.slytherin.bg, HOUSES.slytherin.fg);
    hubDoor(R, -12, R.d / 2 - 2.1, Math.PI, 'ravenclaw', 'Ravenclaw', HOUSES.ravenclaw.bg, HOUSES.ravenclaw.fg);
    hubDoor(R, 12, R.d / 2 - 2.1, Math.PI, 'hufflepuff', 'Hufflepuff', HOUSES.hufflepuff.bg, HOUSES.hufflepuff.fg);
    hubDoor(R, R.w / 2 - 2.1, -10.5, -Math.PI / 2, 'hospital', 'Hospital Wing');
    hubDoor(R, -R.w / 2 + 2.1, -10.5, Math.PI / 2, 'headmaster', "Headmaster's Office");
    hubDoor(R, -R.w / 2 + 2.1, -5.5, Math.PI / 2, 'roomRequirement', 'Room of Requirement');
    hubDoor(R, R.w / 2 - 2.1, 11.4, -Math.PI / 2, 'chamber', 'Chamber of Secrets', '#173d2c', '#b8ffd8');
    // the Fat Lady guards the Gryffindor door
    painting(R.X(-7.5), 2.6, R.Z(R.d / 2 - 0.14), Math.PI, 1.7, 2.4, 'portrait');
    addInteract('fat-lady', 'The Fat Lady', R.X(-7.5), 2.2, R.Z(R.d / 2 - 1.6), 3, 'painting');
  }

  // ----- Great Hall -----
  {
    const R = roomShell('greatHall', {
      floorMat: matWoodFloor, wallMat: matStone, windows: ['east', 'west'], windowH: 8.6, windowW: 2.7,
      windowY: 6.8, windowCount: 6, paintings: 0, chandeliers: 0, pillars: true, beams: false,
      ceilMat: std({ color: 0x101a33, roughness: 1 }), rug: [34, 20, 0x5d2e35, 0xc9a227],
    });
    starCeiling(R, R.h - 0.15);
    const houseList = [HOUSES.gryffindor, HOUSES.hufflepuff, HOUSES.ravenclaw, HOUSES.slytherin];
    houseList.forEach((house, i) => {
      const dx = -13.5 + i * 9, x = R.X(dx);
      table(x, R.Z(0.5), 0, 2.3, 17.5, 0, C_WOOD);
      bench(x - 1.75, R.Z(0.5), 0, 17, Math.PI / 2);
      bench(x + 1.75, R.Z(0.5), 0, 17, Math.PI / 2);
      bx(1.5, 0.05, 16.8, x, 0.87, R.Z(0.5), house.color);
      for (let p = 0; p < 14; p++) {
        const pz = R.Z(-7.4 + p * 1.22);
        bc(0.24, 0.045, x - 0.62, 0.92, pz, 0xd8b84c, { seg: 12 });
        bc(0.24, 0.045, x + 0.62, 0.92, pz, 0xd8b84c, { seg: 12 });
        if (p % 2 === 0) {
          bc(0.09, 0.2, x, 1.0, pz, 0xc9a227, { seg: 9 });
          bsph(0.13, x, 1.14, pz, pick([0xc23b4e, 0xe8862e, 0x7ab84e, 0xf2d492]));
        }
      }
      for (let bIdx = 0; bIdx < 3; bIdx++) {
        banner(x, R.h - 0.4, R.Z(-7 + bIdx * 7), 0, house.bg, house.fg, house.letter, house.name.toUpperCase(), 2.2, 4.6);
      }
      signPlane(house.name + ' Table', '', x, 3.1, R.Z(10.6), Math.PI, 4.6, house.bg, house.fg);
    });
    // high table and staff chairs
    table(R.cx, R.Z(-10.6), 0, 19, 2.1, 0, C_WOOD_D);
    for (let i = 0; i < 9; i++) {
      const dx = -8 + i * 2;
      if (i === 4) {
        piece(R.cx, R.Z(-12), 0, 0, 0, 1.5, 0, 1.5, 3.0, 0.3, 0x5d1f24);
        piece(R.cx, R.Z(-12), 0, 0, 0, 3.25, 0, 1.1, 0.6, 0.24, C_GOLD);
        chair(R.cx, R.Z(-11.9), 0, 0, C_WOOD_D, 0x7a1f24);
      } else chair(R.X(dx), R.Z(-11.9), 0, 0, C_WOOD_D, pick([0x33526e, 0x2e5c40, 0x5d2e35]));
      bc(0.24, 0.045, R.X(dx), 0.92, R.Z(-10.6), 0xd8b84c, { seg: 12 });
    }
    // golden owl lectern
    bc(0.16, 1.5, R.cx, 0.75, R.Z(-8.2), C_GOLD, { seg: 10, collider: true });
    owlFigure(R.cx, R.Z(-8.2), 1.5, 0, 1.15, 0xb08a3e);
    addInteract('great-hall-feast', 'The Feast Tables', R.cx, 1.3, R.Z(0.5), 7, 'feast');
    addInteract('high-table', 'The High Table', R.cx, 1.3, R.Z(-10.6), 5, 'feast');
    fireplace(R.X(-R.w / 2 + 0.9), R.Z(0), 0, Math.PI / 2, 3.6, { light: true });
    fireplace(R.X(R.w / 2 - 0.9), R.Z(0), 0, -Math.PI / 2, 3.6, { light: true });
    armor(R.X(-19), R.Z(11), 0, Math.PI, 0x7a1f24);
    armor(R.X(19), R.Z(11), 0, Math.PI, 0x1e5c40);
    painting(R.X(-12), 5.4, R.Z(R.d / 2 - 0.14), Math.PI, 2.6, 3.6, 'landscape');
    painting(R.X(12), 5.4, R.Z(R.d / 2 - 0.14), Math.PI, 2.6, 3.6, 'portrait');
    banner(R.cx, R.h - 0.4, R.Z(-12.6), 0, '#2c2418', '#f2d492', 'H', 'HOGWARTS', 3.4, 5.6);
    // floating candles under the enchanted ceiling
    for (let i = 0; i < 150; i++) {
      anim.floatCandles.push({
        x: R.cx + rr(-R.w / 2 + 3, R.w / 2 - 3),
        y: rr(5.2, 9.6),
        z: R.Z(rr(-R.d / 2 + 2.5, R.d / 2 - 2.5)),
        phase: rng() * 9, s: rr(0.85, 1.35),
      });
    }
  }

  // ----- classrooms -----
  {
    const R = roomShell('potions', {
      floorMat: matStoneDark, wallMat: matStoneDark, windows: ['north'], windowKind: 'green',
      windowH: 2.6, windowY: 5.2, paintings: 2, chandeliers: 1, wainscot: 0x24382c,
      rug: [13, 11, 0x1e4630, 0x9ab8a2],
    });
    blackboard(R.cx, R.Z(-R.d / 2 + 0.22), 3.1, 0, 'POTIONS', ['1. Crush the snake fangs', '2. Stir clockwise, thrice', '3. Mind the fumes', 'Homework: twelve inches']);
    teacherDesk(R, -R.d / 2 + 2.6, { id: 'potions-teacher-desk', name: "Professor Snape's Desk", cushion: 0x1e4630 });
    deskRows(R, 3, 4, -3.4, {
      color: 0x3d4a3a, cushion: 0x2e5c40,
      prop: (x, z) => { if (rng() < 0.7) cauldron(x + 0.45, z - 0.1, 0.85, 0.42, pick([0x3ec96b, 0x7a4ec9, 0x3e8ac9]), { collider: false }); },
    });
    for (const dx of [-R.w / 2 + 1.6, R.w / 2 - 1.6]) {
      shelfProducts(R.X(dx), R.Z(-3), 0, dx < 0 ? Math.PI / 2 : -Math.PI / 2, 7.5, 3.6,
        [0x3ec96b, 0x7a4ec9, 0xc93e5d, 0xe8b64c, 0x2ec9b8, 0x3e8ac9]);
    }
    const benchX = R.X(-7.5), benchZ = R.Z(6.8);
    table(benchX, benchZ, 0, 5.2, 1.5, 0, 0x3d4a3a);
    cauldron(benchX - 1.6, benchZ, 0.85, 0.75, 0x3ec96b, { collider: false });
    bottlesRow(benchX + 1.3, benchZ - 0.35, 0.85, 0, 2.4, 6);
    stackBooks(benchX + 2.1, benchZ + 0.3, 0.85, 3);
    addInteract('potion-bench', 'Potion Brewing Bench', benchX, 1.4, benchZ, 3.6, 'potion');
    cauldron(R.X(8.6), R.Z(6.6), 0, 1.5, 0x7a4ec9, { fire: true });
    barrel(R.X(10.6), R.Z(-7.6), 0); barrel(R.X(9.4), R.Z(-8.2), 0, 0.85);
    chest(R.X(-10.4), R.Z(-7.8), 0, 0.4, { id: 'potions-ingredients', name: 'Ingredient Cupboard', kind: 'ingredient' });
    plant(R.X(10.8), R.Z(2), 0, 1.2, 0x2e7a4a, 0x3d4a3a, false);
    torch(R.X(-R.w / 2 + 0.4), 3.2, R.Z(6), Math.PI / 2, false, 0x5dd88a);
  }
  {
    const R = roomShell('charms', {
      floorMat: matWoodFloor, wallMat: tinted(matPlaster, 0xd8e2ee), windows: ['north', 'east'],
      windowKind: 'blue', paintings: 3, chandeliers: 2, rug: [14, 11, 0x33526e, 0xc9973f],
    });
    blackboard(R.cx, R.Z(-R.d / 2 + 0.22), 3.2, 0, 'CHARMS', ['Wingardium Leviosa', 'Swish and flick!', 'Mind your pronunciation', 'Feathers on desks, please']);
    teacherDesk(R, -R.d / 2 + 2.6, { globe: true, cushion: 0x33526e });
    deskRows(R, 3, 4, -3.2, {
      cushion: 0x33526e,
      prop: (x, z) => { const f = CO(0.09, 0.62, 7, x - 0.4, 1.12, z, std({ color: 0xf6f2e8, roughness: 0.9 }), { cast: false, rz: 0.7 }); f.scale.z = 0.4; },
    });
    for (let i = 0; i < 8; i++) {
      const x = R.X(-9 + (i % 4) * 2.2), z = R.Z(6.4 + Math.floor(i / 4) * 1.9);
      bx(1.5, 0.42, 1.5, x, 0.21, z, pick([0xc23b4e, 0x33526e, 0xe8b64c, 0x2e7a5c, 0x7a4ec9]), { ry: rr(-0.3, 0.3), collider: true });
    }
    addInteract('charms-cushions', 'Levitation Cushions', R.X(-5.7), 0.8, R.Z(7.2), 4, 'training');
    bookshelf(R.X(R.w / 2 - 1.5), R.Z(3), 0, -Math.PI / 2, 6.5, 3.6);
    plant(R.X(-10.8), R.Z(-7.4), 0, 1.5, 0x4a8a34, 0x33526e, true);
    chest(R.X(10.6), R.Z(-7.8), 0, -0.3, { id: 'charms-chest', name: 'Charms Practice Chest' });
    stackBooks(R.X(7.8), R.Z(7.6), 0, 7);
  }
  {
    const R = roomShell('transfiguration', {
      floorMat: matWoodFloor, wallMat: tinted(matPlaster, 0xe2d4c2), windows: ['north', 'west'],
      paintings: 3, chandeliers: 2, rug: [14, 11, 0x6e2430, 0x2e5c40],
    });
    blackboard(R.cx, R.Z(-R.d / 2 + 0.22), 3.2, 0, 'TRANSFIGURATION', ['Matchstick to needle', 'Visualise the change', 'No foolish wand-waving', 'Homework: chapter four']);
    teacherDesk(R, -R.d / 2 + 2.6, { cushion: 0x6e2430 });
    // a cat statue on the teacher's desk, watching
    statue(R.X(2.6), R.Z(-R.d / 2 + 2.6), 0.85, 0.4, 0.22, 0x6e6258, {});
    deskRows(R, 3, 4, -3.2, {
      cushion: 0x6e2430,
      prop: (x, z) => { bc(0.09, 0.24, x - 0.45, 0.97, z, C_GOLD, { seg: 9 }); bsph(0.11, x - 0.45, 1.14, z, 0xd8b84c); },
    });
    cage(R.X(-9.6), R.Z(5.6), 0, 1.25, 0xb8a888);
    cage(R.X(-7.2), R.Z(6.8), 0, 1.0, 0x5d4a34);
    cage(R.X(9.4), R.Z(6.2), 0, 1.15, 0xe8e2d2);
    addInteract('transfiguration-cages', 'Practice Animals', R.X(-8.4), 1.1, R.Z(6.2), 3.6, 'creature');
    bookshelf(R.X(-R.w / 2 + 1.5), R.Z(-2), 0, Math.PI / 2, 7, 3.8);
    hourglass(R.X(10.4), R.Z(-7.6), 0, 0x6e2430, 1.6);
    chest(R.X(10.6), R.Z(1.5), 0, -Math.PI / 2, { id: 'transfiguration-chest', name: 'Transfiguration Props' });
  }
  {
    const R = roomShell('dada', {
      floorMat: matWoodDark, wallMat: tinted(matStone, 0x9a8d7a), windows: ['north'], windowKind: 'blue',
      paintings: 3, chandeliers: 2, rug: [15, 12, 0x3d2c4a, 0xc9a227],
    });
    blackboard(R.cx, R.Z(-R.d / 2 + 0.22), 3.2, 0, 'DEFENCE', ['Expelliarmus!', 'Constant vigilance', 'Shield charms, page 112', 'No hexing in the corridor']);
    teacherDesk(R, -R.d / 2 + 2.6, { cushion: 0x3d2c4a });
    // duelling platform down the middle
    bx(3.4, 0.85, 10.5, R.cx, 0.43, R.Z(0.2), 0x4e3a5c, { collider: true });
    bx(3.7, 0.14, 10.8, R.cx, 0.92, R.Z(0.2), 0x6e4a7a);
    for (const dz of [-4.2, 4.8]) {
      const ring = new THREE.Mesh(new THREE.TorusGeometry(1.05, 0.07, 7, 28), matGold);
      ring.rotation.x = Math.PI / 2; ring.position.set(R.cx, 1.02, R.Z(dz)); group.add(ring);
    }
    addInteract('duelling-platform', 'Duelling Platform', R.cx, 1.4, R.Z(0.2), 5, 'training');
    deskRows(R, 3, 2, -3.4, { dxOff: -7.6, spacingX: 3.6, cushion: 0x3d2c4a });
    deskRows(R, 3, 2, -3.4, { dxOff: 7.6, spacingX: 3.6, cushion: 0x3d2c4a });
    skeleton(R.X(-10.6), R.Z(-7.2), 0, 0.7);
    cabinet(R.X(10.8), R.Z(-6.8), 0, -Math.PI / 2, 2.2, 3.2, 0x2c1e30);
    bottlesRow(R.X(10.8), R.Z(-6.8), 3.35, -Math.PI / 2, 1.8, 5);
    addInteract('dada-cabinet', 'Dark Artefacts Cabinet', R.X(10.2), 1.8, R.Z(-6.8), 3.2, 'cabinet');
    armor(R.X(-10.8), R.Z(7.4), 0, Math.PI * 0.8, 0x3d2c4a);
    chest(R.X(10.4), R.Z(7.6), 0, -0.5, { id: 'dada-chest', name: 'Boggart Chest', kind: 'creature' });
    // dragon skull mounted over the board
    psph(R.cx, 5.6, R.Z(-R.d / 2 + 0.7), 0, 0, 0, 0, 0.62, 0xe4dcc4, { sz: 1.5, sy: 0.85 });
    for (const side of [-1, 1]) {
      const [hx, hz] = [R.X(side * 0.55), R.Z(-R.d / 2 + 0.5)];
      bcone(0.13, 1.15, hx, 6.15, hz, 0xd8cfb8, { seg: 7, rz: side * 0.85, rx: -0.4 });
    }
  }
  {
    const R = roomShell('herbology', {
      floorMat: matDirt, wallMat: matStoneWarm, windows: ['north', 'east', 'west'], windowKind: 'green',
      windowH: 5.4, windowY: 4.6, paintings: 0, chandeliers: 0, beams: false,
      ceilMat: matGlass, wainscot: 0x33503a, rug: null,
    });
    blackboard(R.cx, R.Z(-R.d / 2 + 0.22), 3.0, 0, 'HERBOLOGY', ['Mandrake: earmuffs on!', 'Devil\'s Snare hates light', 'Water the Flutterby bushes', 'Gloves at all times']);
    teacherDesk(R, -R.d / 2 + 2.4, { cushion: 0x2e7a4a });
    for (let row = 0; row < 3; row++) {
      const dz = -2.6 + row * 3.6;
      table(R.X(-6.4), R.Z(dz), 0, 10.5, 1.7, 0, 0x5d6e3a);
      table(R.X(6.4), R.Z(dz), 0, 10.5, 1.7, 0, 0x5d6e3a);
      for (let i = 0; i < 6; i++) {
        const dx = -10.6 + i * 1.85;
        plant(R.X(dx), R.Z(dz + rr(-0.35, 0.35)), 0.85, rr(0.65, 1.0), pick([0x3f8a34, 0x6ea63e, 0x2e7a4a, 0x8a4ec9]), 0x9a5a3e, rng() < 0.45);
        plant(R.X(-dx), R.Z(dz + rr(-0.35, 0.35)), 0.85, rr(0.65, 1.0), pick([0x3f8a34, 0x5da63e, 0x2e7a4a, 0xc95d8a]), 0x9a5a3e, rng() < 0.45);
      }
    }
    addInteract('mandrakes', 'Potted Mandrakes', R.X(-6.4), 1.5, R.Z(1), 4.5, 'ingredient');
    addInteract('herbology-plants', 'Magical Plants', R.X(6.4), 1.5, R.Z(4.6), 4.5, 'ingredient');
    for (const [dx, dz] of [[-13.8, 6.4], [13.8, 6.4], [-13.8, -6.2], [13.8, -6.2]]) {
      plant(R.X(dx), R.Z(dz), 0, rr(1.7, 2.2), 0x2e7a3a, 0x7d5a3e, true);
    }
    barrel(R.X(-13.6), R.Z(0), 0, 1.15); barrel(R.X(13.6), R.Z(0), 0, 1.15);
    chest(R.X(12.8), R.Z(-6.6), 0, -0.4, { id: 'herbology-seeds', name: 'Seed Chest', kind: 'ingredient' });
    // watering cans and tool bench
    table(R.X(0), R.Z(6.1), 0, 4.6, 1.2, 0, 0x5d6e3a);
    for (let i = 0; i < 3; i++) {
      const x = R.X(-1.6 + i * 1.6);
      bc(0.3, 0.5, x, 1.1, R.Z(6.1), pick([0x2e7a8a, 0x8a2e35, 0xe8b64c]), { seg: 12 });
      bc(0.05, 0.7, x + 0.42, 1.18, R.Z(6.1), 0x8d929c, { seg: 6, rz: 1.05 });
    }
  }

  // ----- Library -----
  {
    const R = roomShell('library', {
      floorMat: matWoodFloor, wallMat: tinted(matStone, 0xb8a888), windows: ['north'], windowKind: 'blue',
      windowH: 6.4, windowY: 6.2, paintings: 3, chandeliers: 3, pillars: true,
      rug: [26, 16, 0x24466e, 0xc9973f],
    });
    // shelf stacks with aisles
    for (const dx of [-15, -9.5, 9.5, 15]) {
      bookshelf(R.X(dx), R.Z(-5.5), 0, Math.PI / 2, 11, 4.6, { shelves: 6 });
      bookshelf(R.X(dx), R.Z(4.5), 0, Math.PI / 2, 8, 4.6, { shelves: 6 });
    }
    bookshelf(R.X(-4.5), R.Z(-9.5), 0, 0, 9, 4.6, { shelves: 6 });
    bookshelf(R.X(4.5), R.Z(-9.5), 0, 0, 9, 4.6, { shelves: 6 });
    // reading tables with green lamps
    for (const [dx, dz] of [[-6.2, 1.5], [6.2, 1.5], [-6.2, 8], [6.2, 8], [0, -3.5]]) {
      table(R.X(dx), R.Z(dz), 0, 4.6, 1.9, 0, C_WOOD_D);
      for (const cdx of [-1.6, 0, 1.6]) {
        chair(R.X(dx + cdx), R.Z(dz + 1.55), 0, Math.PI, C_WOOD_D, 0x1e5c40);
        chair(R.X(dx + cdx), R.Z(dz - 1.55), 0, 0, C_WOOD_D, 0x1e5c40);
      }
      for (const ldx of [-1.5, 1.5]) {
        bc(0.05, 0.62, R.X(dx + ldx), 1.16, R.Z(dz), C_GOLD, { seg: 7 });
        bcone(0.34, 0.34, R.X(dx + ldx), 1.58, R.Z(dz), 0x1e7a4c, { seg: 12 });
        bsph(0.11, R.X(dx + ldx), 1.42, R.Z(dz), 0xffe9b0);
      }
      stackBooks(R.X(dx), R.Z(dz + 0.4), 0.85, 3);
      bx(0.7, 0.04, 0.5, R.X(dx - 0.6), 0.87, R.Z(dz - 0.4), C_PARCH, { ry: 0.2 });
    }
    addInteract('library-reading', 'Reading Tables', R.cx, 1.3, R.Z(1.5), 5, 'book');
    globe(R.X(0), R.Z(9.8), 0, 1.5);
    // restricted section behind a barred gate at the north end
    for (let i = 0; i < 13; i++) {
      bc(0.045, 3.6, R.X(-6 + i), 1.8, R.Z(-11.6), C_IRON, { seg: 6, collider: i % 3 === 0 });
      bcone(0.09, 0.34, R.X(-6 + i), 3.78, R.Z(-11.6), C_GOLD, { seg: 6 });
    }
    bx(12.6, 0.16, 0.12, R.cx, 3.55, R.Z(-11.6), C_IRON);
    bx(12.6, 0.16, 0.12, R.cx, 0.35, R.Z(-11.6), C_IRON);
    signPlane('Restricted Section', 'Signed note required', R.cx, 4.5, R.Z(-11.5), 0, 6.4, '#3d1420', '#e8b6c2');
    bookshelf(R.X(-3.4), R.Z(-12.6), 0, 0, 6, 4.2, { shelves: 5 });
    bookshelf(R.X(3.4), R.Z(-12.6), 0, 0, 6, 4.2, { shelves: 5 });
    addInteract('restricted-section', 'Restricted Section', R.cx, 1.8, R.Z(-11), 4.2, 'book');
    // rolling ladder, armchairs, madam's desk
    for (const side of [-0.35, 0.35]) bx(0.09, 5.2, 0.09, R.X(13.6), 2.5, R.Z(-1 + side), C_WOOD, { rz: 0.24 });
    for (let i = 0; i < 8; i++) bc(0.04, 0.78, R.X(13.6) - Math.sin(0.24) * (i * 0.62 - 2.1), 0.45 + i * 0.62, R.Z(-1), C_WOOD_L, { seg: 6, rx: Math.PI / 2 });
    armchair(R.X(-18), R.Z(10.5), 0, 2.6, 0x24466e);
    armchair(R.X(18), R.Z(10.5), 0, -2.6, 0x24466e);
    fireplace(R.X(-R.w / 2 + 0.9), R.Z(10.5), 0, Math.PI / 2, 3.0, {});
    table(R.X(15.5), R.Z(11), 0, 3.6, 1.4, 0, C_WOOD_D);
    stackBooks(R.X(14.6), R.Z(11), 0.85, 5);
    candleInst.push({ x: R.X(16.6), y: 1.02, z: R.Z(10.8), s: 1.1 });
    addInteract('librarian-desk', "Librarian's Desk", R.X(15.5), 1.2, R.Z(11), 3.2, 'desk');
    chest(R.X(-18.4), R.Z(-11.8), 0, 0.5, { id: 'library-chest', name: 'Book Chest', kind: 'book' });
  }

  // ----- common rooms -----
  function commonRoom(id, house, o) {
    const R = roomShell(id, {
      floorMat: matWoodFloor, wallMat: o.wallMat || matStone, windows: o.windows || ['north'],
      windowKind: o.windowKind || 'warm', windowH: o.windowH || 4.4, paintings: 3,
      chandeliers: 2, rug: [15, 12, house.color, house.accent], signBg: house.bg, signFg: house.fg,
      wainscot: o.wainscot,
    });
    fireplace(R.X(-R.w / 2 + 0.95), R.Z(-1), 0, Math.PI / 2, 3.4, { light: !!o.fireLight });
    sofa(R.X(-R.w / 2 + 4.6), R.Z(-1), 0, Math.PI / 2, house.color, 3.2);
    armchair(R.X(-R.w / 2 + 4.4), R.Z(-4.6), 0, Math.PI / 2 - 0.5, house.color);
    armchair(R.X(-R.w / 2 + 4.4), R.Z(2.6), 0, Math.PI / 2 + 0.5, house.color);
    rug(R.X(-R.w / 2 + 4.2), R.Z(-1), 0.02, 6.5, 7.5, house.color, 0, house.accent);
    banner(R.X(-4), R.h - 0.4, R.Z(-R.d / 2 + 0.55), 0, house.bg, house.fg, house.letter, house.name.toUpperCase(), 2.4, 4.8);
    banner(R.X(4), R.h - 0.4, R.Z(-R.d / 2 + 0.55), 0, house.bg, house.fg, house.letter, house.motto, 2.4, 4.8);
    noticeBoard(R.X(R.w / 2 - 2.2), R.Z(6.5), 0, -Math.PI / 2, id + '-notice-board');
    bookshelf(R.X(R.w / 2 - 1.5), R.Z(-4), 0, -Math.PI / 2, 7, 3.8);
    table(R.X(5.5), R.Z(4.5), 0, 3.6, 1.8, 0.25, C_WOOD);
    chair(R.X(4.2), R.Z(6.1), 0, Math.PI + 0.25, C_WOOD_D, house.color);
    chair(R.X(6.8), R.Z(3.1), 0, 0.25, C_WOOD_D, house.color);
    stackBooks(R.X(5.2), R.Z(4.4), 0.85, 3);
    candleInst.push({ x: R.X(6.4), y: 1.02, z: R.Z(4.9), s: 1 });
    // dormitory beds along the north-east corner
    const bedCount = o.beds || 3;
    for (let i = 0; i < bedCount; i++) {
      const bx0 = R.X(R.w / 2 - 3.2 - i * 3.1), bz0 = R.Z(-R.d / 2 + 2.4);
      bed(bx0, bz0, 0, 0, house.color, true);
      chest(bx0 + 1.05, bz0 + 1.7, 0, 0.15, i === 0 ? { id: id + '-trunk', name: house.name + ' Student Trunk' } : {});
    }
    addInteract(id + '-beds', house.name + ' Dormitory Beds', R.X(R.w / 2 - 4.5), 1.2, R.Z(-R.d / 2 + 3.4), 4.5, 'bed');
    addInteract(id + '-fireplace', house.name + ' Fireplace', R.X(-R.w / 2 + 2.6), 1.3, R.Z(-1), 3.6, 'fireplace');
    if (o.extra) o.extra(R);
    return R;
  }
  commonRoom('gryffindor', HOUSES.gryffindor, {
    windows: ['north', 'east'], beds: 4, fireLight: true,
    extra: (R) => {
      painting(R.X(-7.5), 2.7, R.Z(R.d / 2 - 0.14), Math.PI, 1.9, 2.7, 'portrait');
      addInteract('fat-lady-inside', 'The Fat Lady', R.X(-7.5), 2.2, R.Z(R.d / 2 - 1.8), 3, 'painting');
      armor(R.X(11.6), R.Z(8.8), 0, Math.PI + 0.4, 0x7a1f24);
      broomRack(R.X(-11.8), R.Z(7.8), 0, Math.PI / 2, 'gryffindor-brooms', 'Gryffindor Broom Rack');
      plant(R.X(11.8), R.Z(-8.6), 0, 1.3, 0x3f7a34, 0x7a1f24, true);
    },
  });
  commonRoom('slytherin', HOUSES.slytherin, {
    windows: ['east', 'west'], windowKind: 'green', wallMat: matStoneDark, wainscot: 0x173d2c, beds: 3,
    extra: (R) => {
      // serpent statue: coiled body, raised head
      const sx = R.X(8.8), sz = R.Z(-7.6);
      bx(1.7, 0.8, 1.7, sx, 0.4, sz, 0x3d4a42, { collider: true });
      const coil = new THREE.Mesh(new THREE.TorusGeometry(0.62, 0.24, 9, 26), std({ color: 0x2e7a52, roughness: 0.45 }));
      coil.rotation.x = Math.PI / 2; coil.position.set(sx, 1.05, sz); coil.castShadow = shadows; group.add(coil);
      bc(0.2, 1.35, sx, 1.85, sz - 0.25, 0x2e7a52, { seg: 10, rx: 0.32 });
      bsph(0.34, sx, 2.62, sz + 0.05, 0x35965f, { sz: 1.35, sy: 0.8 });
      bsph(0.07, sx - 0.15, 2.72, sz + 0.38, 0xf2d492);
      bsph(0.07, sx + 0.15, 2.72, sz + 0.38, 0xf2d492);
      bx(0.07, 0.03, 0.42, sx, 2.52, sz + 0.62, 0xc23b4e);
      addInteract('slytherin-serpent', 'Serpent Statue', sx, 1.8, sz, 3.2, 'statue');
      bottlesRow(R.X(-4), R.Z(8.9), 0.9, 0, 3.2, 7);
      table(R.X(-4), R.Z(8.9), 0, 4.2, 1.2, 0, 0x24382c);
      torch(R.X(R.w / 2 - 0.4), 3.2, R.Z(2), -Math.PI / 2, false, 0x5dd88a);
      // fish silhouettes drifting past the underwater windows
      for (let i = 0; i < 5; i++) {
        const fx = R.X(R.w / 2 - 0.35), fz = R.Z(-6 + i * 3);
        bsph(0.3, fx, 3.4 + (i % 2), fz, 0x14342a, { sx: 0.3, sz: 1.7, sy: 0.8 });
        bcone(0.24, 0.5, fx, 3.4 + (i % 2), fz - 0.62, 0x14342a, { seg: 7, rx: -Math.PI / 2 });
      }
    },
  });
  commonRoom('ravenclaw', HOUSES.ravenclaw, {
    windows: ['north', 'east', 'west'], windowKind: 'blue', windowH: 5.6, beds: 3,
    extra: (R) => {
      starCeiling(R, R.h - 0.6, 0x16264a);
      statue(R.X(9.6), R.Z(-7.8), 0, -0.5, 0.92, 0xd8d2c4, { book: true });
      const diadem = new THREE.Mesh(new THREE.TorusGeometry(0.3, 0.06, 7, 22), matGold);
      diadem.rotation.x = Math.PI / 2.3; diadem.position.set(R.X(9.6), 3.85, R.Z(-7.8)); group.add(diadem);
      bsph(0.11, R.X(9.6), 3.72, R.Z(-7.45), 0x3e8ac9);
      addInteract('rowena-statue', 'Statue of Rowena Ravenclaw', R.X(9.6), 2.2, R.Z(-7.8), 3.4, 'statue');
      telescope(R.X(-9.8), R.Z(-7.6), 0, -0.7);
      globe(R.X(-6.4), R.Z(8.4), 0, 1.25);
      bookshelf(R.X(-R.w / 2 + 1.5), R.Z(5.5), 0, Math.PI / 2, 6, 3.8);
    },
  });
  commonRoom('hufflepuff', HOUSES.hufflepuff, {
    windows: ['north'], wallMat: matStoneWarm, beds: 3,
    extra: (R) => {
      // round barrel door and a badger by the hearth
      const doorRing = new THREE.Mesh(new THREE.TorusGeometry(1.55, 0.2, 9, 30), matWoodDark);
      doorRing.position.set(R.X(7.5), 1.75, R.Z(R.d / 2 - 0.22)); group.add(doorRing);
      CY(1.5, 1.5, 0.18, 26, R.X(7.5), 1.75, R.Z(R.d / 2 - 0.3), matWood, { rx: Math.PI / 2 });
      bsph(0.62, R.X(-8.6), 0.55, R.Z(2.8), 0x4a4238, { sz: 1.35, sy: 0.85 });
      bsph(0.36, R.X(-8.6), 0.72, R.Z(3.75), 0xe8e2d2);
      bx(0.16, 0.2, 0.5, R.X(-8.6), 0.86, R.Z(3.7), 0x2c2620);
      addInteract('hufflepuff-badger', 'The Hufflepuff Badger', R.X(-8.6), 0.9, R.Z(3.2), 3, 'creature');
      for (let i = 0; i < 6; i++) plant(R.X(-10.5 + i * 1.7), R.Z(9.2), 0, rr(0.8, 1.15), 0x4a8a34, 0xd9a82e, true);
      barrel(R.X(11.4), R.Z(-8.4), 0, 1.1); barrel(R.X(10.1), R.Z(-9), 0, 0.9);
      roundTable(R.X(-3.5), R.Z(7.6), 0, 1.0);
      mug(R.X(-3.9), R.Z(7.3), 0.81); mug(R.X(-3.1), R.Z(7.9), 0.81);
      bsph(0.3, R.X(-3.5), 1.0, R.Z(7.6), 0xe8b64c, { sy: 0.55 });
    },
  });

  // ----- Hospital Wing -----
  {
    const R = roomShell('hospital', {
      floorMat: matChecker, wallMat: tinted(matPlaster, 0xe8ecec), windows: ['north', 'south'],
      windowKind: 'blue', windowH: 4.8, paintings: 2, chandeliers: 2, wainscot: 0x9ab8b8,
      rug: [22, 11, 0x7a9ab8, 0xe8ecec],
    });
    for (let i = 0; i < 4; i++) {
      const dx = -12 + i * 8;
      bed(R.X(dx), R.Z(-6.4), 0, 0, 0xe8ecec, false);
      bed(R.X(dx), R.Z(6.4), 0, Math.PI, 0xd8e4ec, false);
      // privacy screens
      for (const dz of [-6.4, 6.4]) {
        if (i === 1 || i === 3) continue; // keep the centre aisle clear
        const sx = R.X(dx + 4), sz = R.Z(dz);
        for (let p = 0; p < 3; p++) {
          bx(0.08, 2.0, 1.15, sx, 1.05, sz - 1.1 + p * 1.1, p % 2 ? 0xcfe0e4 : 0xe8f0f2, { ry: (p - 1) * 0.35, collider: p === 1 });
        }
      }
      table(R.X(dx + 1.5), R.Z(-8.2), 0, 1.0, 0.8, 0, 0xe8ecec);
      bottlesRow(R.X(dx + 1.5), R.Z(-8.2), 0.85, 0, 0.7, 3);
    }
    addInteract('hospital-beds', 'Hospital Beds', R.X(-6.4), 1.1, R.Z(-6.4), 4.5, 'bed');
    shelfProducts(R.X(R.w / 2 - 1.5), R.Z(0), 0, -Math.PI / 2, 8, 3.4,
      [0x3ec96b, 0x3e8ac9, 0xe8b64c, 0xc93e5d, 0xf2eee2]);
    addInteract('hospital-potions', 'Healing Potions', R.X(R.w / 2 - 2.6), 1.6, R.Z(0), 3.6, 'potion');
    table(R.X(-14.8), R.Z(0), 0, 3.2, 1.4, Math.PI / 2, C_WOOD_D);
    chair(R.X(-13.4), R.Z(0), 0, -Math.PI / 2, C_WOOD_D, 0x7a9ab8);
    stackBooks(R.X(-14.8), R.Z(-0.7), 0.85, 3);
    addInteract('matron-desk', "Matron's Desk", R.X(-14.8), 1.2, R.Z(0), 3, 'desk');
    plant(R.X(15.2), R.Z(7.8), 0, 1.4, 0x4a8a6e, 0xe8ecec, true);
    plant(R.X(-15.2), R.Z(7.8), 0, 1.4, 0x4a8a6e, 0xe8ecec, true);
    signPlane('Hospital Wing', 'Quiet, please', R.cx, 5.6, R.Z(-R.d / 2 + 0.3), 0, 6, '#e8ecec', '#33526e');
    chest(R.X(15), R.Z(-8), 0, -0.4, { id: 'hospital-chest', name: 'Bandage Chest', kind: 'healing' });
  }

  // ----- Headmaster's Office -----
  {
    const R = roomShell('headmaster', {
      floorMat: matWoodFloor, wallMat: tinted(matStone, 0xb8a888), windows: ['north', 'east', 'west'],
      windowKind: 'blue', windowH: 5.2, paintings: 5, chandeliers: 1, pillars: true,
      rug: [13, 13, 0x3d2c5c, 0xc9a227],
    });
    table(R.cx, R.Z(-5.6), 0, 4.6, 2.0, 0, C_WOOD_D);
    piece(R.cx, R.Z(-7.6), 0, 0, 0, 1.6, 0, 1.6, 3.2, 0.32, 0x3d2c5c);
    piece(R.cx, R.Z(-7.6), 0, 0, 0, 3.45, 0, 1.2, 0.55, 0.26, C_GOLD);
    chair(R.cx, R.Z(-7.3), 0, 0, C_WOOD_D, 0x3d2c5c);
    stackBooks(R.X(-1.6), R.Z(-5.6), 0.85, 5);
    candleInst.push({ x: R.X(1.9), y: 1.02, z: R.Z(-5.9), s: 1.2 });
    bsph(0.16, R.X(1.2), 1.0, R.Z(-5.2), 0xe8b64c);
    addInteract('headmaster-desk', "Headmaster's Desk", R.cx, 1.3, R.Z(-5.6), 3.6, 'desk');
    phoenix(R.X(6.8), R.Z(-6.8), 0, -0.6);
    addInteract('fawkes', 'Fawkes the Phoenix', R.X(6.8), 2.2, R.Z(-6.8), 3.4, 'creature');
    // Pensieve cabinet
    cabinet(R.X(-8.2), R.Z(-4), 0, Math.PI / 2, 2.0, 2.6, 0x3d2c1c);
    bc(0.62, 0.85, R.X(-7.2), 0.43, R.Z(-0.6), 0x7d7668, { seg: 14, collider: true });
    CY(0.78, 0.58, 0.42, 16, R.X(-7.2), 1.05, R.Z(-0.6), matStone);
    const pensieveMat = std({ color: 0xcfe4f2, emissive: 0x8ab8d8, emissiveIntensity: 0.9, roughness: 0.15 });
    const pensieve = new THREE.Mesh(new THREE.CircleGeometry(0.68, 22), pensieveMat);
    pensieve.rotation.x = -Math.PI / 2; pensieve.position.set(R.X(-7.2), 1.27, R.Z(-0.6)); group.add(pensieve);
    anim.pensieveMat = pensieveMat;
    addInteract('pensieve', 'The Pensieve', R.X(-7.2), 1.4, R.Z(-0.6), 3, 'pensieve');
    // Sorting Hat on its shelf, sword in a glass case
    bookshelf(R.X(-8.4), R.Z(3.4), 0, Math.PI / 2, 6.5, 4.0);
    bx(1.6, 0.12, 1.0, R.X(-8.2), 4.35, R.Z(3.4), C_WOOD_D);
    sortingHat(R.X(-8.2), R.Z(3.4), 4.42);
    addInteract('sorting-hat', 'The Sorting Hat', R.X(-8.2), 4.8, R.Z(3.4), 3, 'hat');
    bx(2.4, 0.9, 0.9, R.X(8.3), 0.45, R.Z(2.8), C_WOOD_D, { ry: -Math.PI / 2, collider: true });
    const swordCase = B(0.8, 0.75, 2.3, R.X(8.3), 1.28, R.Z(2.8), matGlass, { cast: false });
    swordCase.renderOrder = 3;
    bx(0.09, 0.09, 1.7, R.X(8.3), 1.22, R.Z(2.8), 0xc8ccd2);
    bx(0.5, 0.09, 0.12, R.X(8.3), 1.22, R.Z(2.05), C_GOLD);
    bsph(0.13, R.X(8.3), 1.22, R.Z(1.88), 0xc23b4e);
    addInteract('sword-of-gryffindor', 'Sword of Gryffindor', R.X(8.3), 1.4, R.Z(2.8), 3, 'sword');
    telescope(R.X(7.6), R.Z(7.8), 0, 2.6);
    globe(R.X(-7.4), R.Z(8), 0, 1.35);
    armchair(R.X(-3.4), R.Z(3.2), 0, Math.PI + 0.4, 0x3d2c5c);
    armchair(R.X(3.4), R.Z(3.2), 0, Math.PI - 0.4, 0x3d2c5c);
    hourglass(R.X(8.6), R.Z(-1.4), 0, 0xc9a227, 1.7);
    // spindly silver instruments on a side table
    table(R.X(5.8), R.Z(-1.6), 0, 3.0, 1.1, Math.PI / 2, C_WOOD_D);
    for (let i = 0; i < 4; i++) {
      const z = R.Z(-2.7 + i * 0.75);
      bc(0.16, 0.1, R.X(5.8), 0.9, z, 0xb8bcc2, { seg: 10 });
      bc(0.035, rr(0.5, 0.95), R.X(5.8), 1.25, z, 0xb8bcc2, { seg: 6 });
      bsph(0.11, R.X(5.8), 1.62, z, pick([0xcfe4f2, 0xf2d492, 0xb8ffd8]));
    }
  }

  // ----- Owlery -----
  {
    const R = roomShell('owlery', {
      floorMat: matStoneDark, wallMat: matStoneDark, windows: ['north', 'east', 'west'],
      windowKind: 'blue', windowH: 4.6, windowY: 7.4, paintings: 0, chandeliers: 0, wainscot: 0,
      rug: null,
    });
    for (let row = 0; row < 3; row++) {
      const dz = -5.4 + row * 4.6;
      perch(R.cx, R.Z(dz), 0, 13, 0, 2.1);
      perch(R.cx, R.Z(dz + 1.8), 0, 13, 0, 3.3);
      for (let i = 0; i < 7; i++) {
        if (rng() < 0.22) continue;
        const dx = -5.6 + i * 1.85;
        owlFigure(R.X(dx), R.Z(dz), 2.1, rr(-0.5, 0.5), rr(0.85, 1.15), pick([0x8a6a4a, 0xb8a888, 0x5d4a34, 0xe8e2d2, 0x6e6258]));
        if (rng() < 0.8) owlFigure(R.X(dx + 0.7), R.Z(dz + 1.8), 3.3, rr(-0.5, 0.5), rr(0.8, 1.05), pick([0x8a6a4a, 0xb8a888, 0x5d4a34, 0xe8e2d2]));
      }
    }
    addInteract('owlery-owls', 'School Owls', R.cx, 2.4, R.Z(-1), 6, 'owl');
    for (let i = 0; i < 10; i++) {
      const x = R.X(rr(-7.5, 7.5)), z = R.Z(rr(-7.5, 7.5));
      const nest = new THREE.Mesh(new THREE.TorusGeometry(0.42, 0.17, 7, 16), std({ color: 0x8a713f, roughness: 1 }));
      nest.rotation.x = Math.PI / 2; nest.position.set(x, 0.18, z); group.add(nest);
      if (rng() < 0.7) { bsph(0.14, x - 0.12, 0.3, z, 0xf2ead6, { sy: 1.25 }); bsph(0.14, x + 0.14, 0.3, z + 0.08, 0xe8dcc0, { sy: 1.25 }); }
    }
    for (let i = 0; i < 14; i++) {
      const x = R.X(rr(-8, 8)), z = R.Z(rr(-8, 8));
      const splat = new THREE.Mesh(new THREE.CircleGeometry(rr(0.3, 0.7), 10), std({ color: 0xd8d4c4, roughness: 1 }));
      splat.rotation.x = -Math.PI / 2; splat.position.set(x, 0.04, z); group.add(splat);
    }
    table(R.X(6.8), R.Z(7.6), 0, 3.4, 1.3, 0, C_WOOD_D);
    for (let i = 0; i < 6; i++) bx(0.62, 0.05, 0.44, R.X(5.9 + (i % 3) * 0.85), 0.88 + Math.floor(i / 3) * 0.07, R.Z(7.6), C_PARCH, { ry: rr(-0.4, 0.4) });
    addInteract('owl-post', 'Owl Post Letters', R.X(6.8), 1.2, R.Z(7.6), 3.2, 'letter');
    barrel(R.X(-7.6), R.Z(7.4), 0, 1.1);
    chest(R.X(-6.2), R.Z(8), 0, 0.3, { id: 'owl-treats', name: 'Owl Treats', kind: 'owl' });
    bc(0.55, 1.1, R.X(7.8), 0.55, R.Z(-7.6), 0xc2a35e, { seg: 12, rz: Math.PI / 2, collider: true });
    bc(0.55, 1.1, R.X(7.8), 1.55, R.Z(-7.6), 0xb89a52, { seg: 12, rz: Math.PI / 2 });
  }

  // ----- Kitchens -----
  {
    const R = roomShell('kitchens', {
      floorMat: matChecker, wallMat: matStoneWarm, windows: ['north'], windowH: 3.4, windowY: 5.6,
      paintings: 2, chandeliers: 3, pillars: true, rug: [24, 13, 0x8a5a2e, 0xe8dcc0],
    });
    for (let i = 0; i < 4; i++) {
      const dx = -13.5 + i * 9, x = R.X(dx);
      table(x, R.Z(0.5), 0, 2.3, 15.5, 0, C_WOOD);
      bench(x - 1.75, R.Z(0.5), 0, 15, Math.PI / 2);
      bench(x + 1.75, R.Z(0.5), 0, 15, Math.PI / 2);
      for (let p = 0; p < 10; p++) {
        const pz = R.Z(-6 + p * 1.45);
        bc(0.3, 0.06, x, 0.9, pz, 0xd8d2c4, { seg: 12 });
        if (p % 2 === 0) bsph(0.24, x, 1.02, pz, pick([0xe8862e, 0xc23b4e, 0xe8b64c, 0x7ab84e]), { sy: 0.7 });
      }
    }
    fireplace(R.cx, R.Z(-R.d / 2 + 0.95), 0, 0, 5.2, { light: true });
    cauldron(R.X(-6.5), R.Z(-8.6), 0, 1.6, 0xe8862e, { fire: true });
    cauldron(R.X(6.5), R.Z(-8.6), 0, 1.6, 0x3ec96b, { fire: true });
    addInteract('kitchen-hearth', 'Kitchen Hearth', R.cx, 1.5, R.Z(-9), 5, 'food');
    for (const dx of [-16.4, 16.4]) {
      shelfProducts(R.X(dx), R.Z(0), 0, dx < 0 ? Math.PI / 2 : -Math.PI / 2, 12, 3.6,
        [0xe8dcc0, 0xd8b84c, 0xc96e3e, 0x7ab84e, 0xe8ecec]);
    }
    for (let i = 0; i < 6; i++) barrel(R.X(-15.5 + (i % 3) * 1.35), R.Z(9.3 - Math.floor(i / 3) * 1.3), 0, rr(0.9, 1.1));
    crate(R.X(15.4), R.Z(9.2), 0, 1.1, 0.2); crate(R.X(14.1), R.Z(9.5), 0, 0.9, -0.3); crate(R.X(15), R.Z(9.3), 1.1, 0.8, 0.5);
    // house-elves at work
    function elf(x, z, ry, cloth) {
      bsph(0.34, x, 0.52, z, cloth, { sy: 1.25, collider: true });
      bsph(0.3, x, 1.12, z, 0xd8b89a);
      for (const side of [-1, 1]) {
        const [ex, ez] = L(x, z, ry, side * 0.42, 0);
        bcone(0.11, 0.62, ex, 1.28, ez, 0xd8b89a, { seg: 7, rz: -side * 1.15 });
        psph(x, z, 0, ry, side * 0.13, 1.18, 0.26, 0.09, 0x2e5c40);
      }
      const [nx, nz] = L(x, z, ry, 0, 0.34);
      bcone(0.07, 0.3, nx, 1.05, nz, 0xc9a882, { seg: 7, rx: Math.PI * 0.58 });
      pcyl(x, z, 0, ry, -0.4, 0.62, 0.14, 0.07, 0.62, 0xd8b89a, { seg: 7, rz: 0.55, rx: -0.5 });
      pcyl(x, z, 0, ry, 0.4, 0.62, 0.14, 0.07, 0.62, 0xd8b89a, { seg: 7, rz: -0.55, rx: -0.5 });
    }
    elf(R.X(-4.6), R.Z(-7.4), 0.4, 0xd8d2c4);
    elf(R.X(4.8), R.Z(-7.2), -0.5, 0xc9b8a2);
    elf(R.X(-11), R.Z(4.6), 1.4, 0xe8dcc0);
    elf(R.X(11.2), R.Z(-2.5), -1.8, 0xd8c8ae);
    addInteract('house-elves', 'House-Elves', R.X(-4.6), 1.1, R.Z(-7.4), 3.6, 'creature');
    // the fruit painting that hides the entrance
    painting(R.X(-9), 2.8, R.Z(R.d / 2 - 0.14), Math.PI, 2.2, 2.8, 'landscape');
    signPlane('Tickle the Pear', '', R.X(-9), 4.9, R.Z(R.d / 2 - 0.4), Math.PI, 4.2);
    chest(R.X(16.8), R.Z(-9.4), 0, -0.6, { id: 'kitchen-stores', name: 'Kitchen Stores', kind: 'food' });
  }

  // ----- Room of Requirement -----
  {
    const R = roomShell('roomRequirement', {
      floorMat: matWoodDark, wallMat: tinted(matStone, 0xa89a82), windows: ['north'], windowKind: 'blue',
      paintings: 4, chandeliers: 2, pillars: true, rug: [16, 13, 0x5c2e6e, 0xc9a227],
    });
    signPlane("Dumbledore's Army", 'Still recruiting', R.cx, 5.8, R.Z(-R.d / 2 + 0.35), 0, 7.5, '#2c1e3d', '#e8d8f2');
    // piles of hidden things
    for (let i = 0; i < 26; i++) {
      const side = i % 2 ? 1 : -1;
      const x = R.X(side * rr(8.5, 12.8)), z = R.Z(rr(-9, 9));
      const kind = rng();
      if (kind < 0.4) crate(x, z, rng() < 0.3 ? 0.95 : 0, rr(0.8, 1.25), rr(0, 0.8));
      else if (kind < 0.62) stackBooks(x, z, 0, Math.floor(rr(4, 10)), rr(0, 1));
      else if (kind < 0.8) barrel(x, z, 0, rr(0.85, 1.1));
      else if (kind < 0.92) chair(x, z, 0, rr(0, 6), C_WOOD_D, pick(BOOK_COLORS));
      else armor(x, z, 0, rr(0, 6), pick(BOOK_COLORS));
    }
    cabinet(R.X(-11.8), R.Z(-8.6), 0, Math.PI / 2, 2.0, 3.4, 0x1c1a20);
    addInteract('vanishing-cabinet', 'Vanishing Cabinet', R.X(-10.6), 1.8, R.Z(-8.6), 3.4, 'cabinet');
    statue(R.X(11.4), R.Z(-8.4), 0, -0.7, 0.85, 0x9a958c, {});
    const diadem = new THREE.Mesh(new THREE.TorusGeometry(0.27, 0.055, 7, 22), matGold);
    diadem.rotation.x = Math.PI / 2.4; diadem.position.set(R.X(11.4), 3.55, R.Z(-8.4)); group.add(diadem);
    bsph(0.1, R.X(11.4), 3.42, R.Z(-8.08), 0x3e8ac9);
    addInteract('lost-diadem', 'A Tarnished Diadem', R.X(11.4), 3.2, R.Z(-8.4), 3, 'treasure');
    // hammocks strung between pillars
    for (const [dx, dz, col] of [[-6.5, 5.5, 0x7a1f24], [6.5, 5.5, 0x24466e], [0, 8.6, 0xe8b64c]]) {
      for (let s = 0; s < 3; s++) {
        bx(1.15, 0.09, 1.5, R.X(dx - 1.15 + s * 1.15), 1.32 - (s === 1 ? 0.34 : 0), R.Z(dz), col, { rz: (s - 1) * -0.42 });
      }
      bc(0.04, 1.6, R.X(dx - 2.1), 1.65, R.Z(dz), 0xc9b8a2, { seg: 5, rz: 1.1 });
      bc(0.04, 1.6, R.X(dx + 2.1), 1.65, R.Z(dz), 0xc9b8a2, { seg: 5, rz: -1.1 });
    }
    addInteract('hammocks', 'Hammocks', R.cx, 1.3, R.Z(7), 4.5, 'bed');
    for (let i = 0; i < 7; i++) {
      bx(1.6, 0.45, 1.6, R.X(-4.5 + (i % 4) * 2.6), 0.23, R.Z(-3.5 + Math.floor(i / 4) * 2.4),
        pick([0xc23b4e, 0x33526e, 0xe8b64c, 0x2e7a5c, 0x7a4ec9]), { ry: rr(-0.35, 0.35), collider: true });
    }
    // tall mirror with an ornate frame
    bx(2.1, 4.4, 0.24, R.X(0), 2.2, R.Z(-10.7), C_GOLD, { collider: true });
    M(new THREE.PlaneGeometry(1.75, 4.05), std({ color: 0xb8d4e4, roughness: 0.08, metalness: 0.85 }), R.cx, 2.2, R.Z(-10.55), { cast: false });
    signPlane('Erised stra ehru oyt ube cafru oyt on wohsi', '', R.cx, 4.75, R.Z(-10.5), 0, 6.2, '#2c2418', '#f2d492');
    addInteract('mirror-of-erised', 'The Mirror of Erised', R.cx, 2.2, R.Z(-9.6), 3.6, 'mirror');
    broomRack(R.X(-12.6), R.Z(2), 0, Math.PI / 2, 'ror-brooms', 'Practice Brooms');
    chest(R.X(12.4), R.Z(8.8), 0, -0.7, { id: 'ror-chest', name: 'Forgotten Chest', kind: 'treasure' });
    globe(R.X(7.8), R.Z(-3.8), 0, 1.2);
    skeleton(R.X(-8.2), R.Z(-4.4), 0, 0.9);
  }

  // ----- Chamber of Secrets -----
  {
    const R = roomShell('chamber', {
      floorMat: matStoneDark, wallMat: tinted(matStoneDark, 0x7a8a7e), windows: [], paintings: 0,
      chandeliers: 0, pillars: false, wainscot: 0x1e4630, rug: null, torches: false,
      ceilMat: matStoneDark,
    });
    // central water channel with stepping bridges
    const channel = M(new THREE.PlaneGeometry(4.6, R.d - 8),
      std({ color: 0x14503e, emissive: 0x0a3226, emissiveIntensity: 0.7, roughness: 0.15, transparent: true, opacity: 0.94 }),
      R.cx, 0.09, R.Z(-2), { rx: -Math.PI / 2, cast: false });
    channel.name = 'chamber-channel';
    bx(0.5, 0.34, R.d - 8, R.X(-2.55), 0.17, R.Z(-2), 0x3d4a42);
    bx(0.5, 0.34, R.d - 8, R.X(2.55), 0.17, R.Z(-2), 0x3d4a42);
    for (const dz of [-14, 2, 16]) bx(6.2, 0.3, 2.2, R.cx, 0.32, R.Z(dz), 0x5d6e62);
    // serpent pillars
    for (let i = 0; i < 6; i++) {
      const dz = -20 + i * 8.4;
      for (const side of [-1, 1]) {
        const x = R.X(side * 7.6), z = R.Z(dz);
        bc(0.85, R.h, x, R.h / 2, z, 0x4a5a4e, { seg: 12, collider: true });
        bx(2.2, 0.7, 2.2, x, R.h - 0.6, z, 0x3d4a42);
        bx(2.2, 0.8, 2.2, x, 0.4, z, 0x3d4a42);
        // coiled serpent around each pillar
        for (let c = 0; c < 3; c++) {
          const coil = new THREE.Mesh(new THREE.TorusGeometry(1.0, 0.21, 8, 24), std({ color: 0x2e7a52, roughness: 0.45 }));
          coil.rotation.x = Math.PI / 2; coil.position.set(x, 2.2 + c * 1.5, z); coil.castShadow = shadows; group.add(coil);
        }
        const hx = x - side * 1.05;
        bsph(0.42, hx, 7.1, z, 0x35965f, { sx: 1.4, sy: 0.75 });
        bsph(0.09, hx - side * 0.42, 7.28, z - 0.2, 0xf2d492);
        bsph(0.09, hx - side * 0.42, 7.28, z + 0.2, 0xf2d492);
        bx(0.5, 0.04, 0.08, hx - side * 0.78, 6.98, z, 0xc23b4e);
        torch(x - side * 1.15, 4.4, z, side < 0 ? Math.PI / 2 : -Math.PI / 2, i === 2 && side < 0, 0x5dd88a);
      }
    }
    // Salazar Slytherin's statue at the far end
    {
      const sz = R.Z(-R.d / 2 + 3.2);
      bx(7.5, 2.2, 3.4, R.cx, 1.1, sz, 0x3d4a42, { collider: true });
      bcone(2.5, 7.5, R.cx, 5.9, sz, 0x5d6e62, { seg: 14 });
      pcyl(R.cx, sz, 0, 0, 0, 10.1, 0, 1.15, 2.0, 0x5d6e62, { seg: 12 });
      bsph(1.25, R.cx, 11.6, sz, 0x6e7f72, { sy: 1.2 });
      bcone(0.85, 2.6, R.cx, 9.7, sz + 0.95, 0x5d6e62, { seg: 10, rx: Math.PI });
      bsph(0.17, R.X(-0.45), 11.85, sz + 1.12, 0x1c2a22);
      bsph(0.17, R.X(0.45), 11.85, sz + 1.12, 0x1c2a22);
      bx(0.9, 0.14, 0.14, R.cx, 11.15, sz + 1.22, 0x2c3a32);
      for (const side of [-1, 1]) {
        pcyl(R.cx, sz, 0, 0, side * 2.5, 7.6, 0.7, 0.42, 4.4, 0x5d6e62, { seg: 10, rz: -side * 0.5, rx: -0.35 });
        bsph(0.52, R.X(side * 3.6), 5.9, sz + 1.5, 0x6e7f72);
      }
      addInteract('salazar-statue', 'Statue of Salazar Slytherin', R.cx, 4.5, sz + 3.4, 6, 'statue');
    }
    // basilisk skeleton and shed skin
    {
      const bx0 = R.X(5.2), bz0 = R.Z(8);
      for (let i = 0; i < 9; i++) {
        const rib = new THREE.Mesh(new THREE.TorusGeometry(1.35 - Math.abs(i - 4) * 0.1, 0.09, 7, 22, Math.PI), std({ color: 0xd8d2be, roughness: 0.85 }));
        rib.position.set(bx0, 0.25, bz0 - 4.4 + i * 1.1);
        rib.castShadow = shadows; group.add(rib);
      }
      bc(0.14, 9.6, bx0, 1.5, bz0, 0xd8d2be, { seg: 8, rx: Math.PI / 2 });
      bsph(0.85, bx0, 0.75, bz0 - 6.1, 0xd8d2be, { sz: 1.7, sy: 0.8, collider: true });
      for (const side of [-1, 1]) {
        bsph(0.2, bx0 + side * 0.42, 0.95, bz0 - 6.9, 0x2c2620);
        bcone(0.11, 0.85, bx0 + side * 0.3, 0.42, bz0 - 7.35, 0xf2ead6, { seg: 7, rx: Math.PI });
      }
      addInteract('basilisk-skeleton', 'Basilisk Skeleton', bx0, 1.2, bz0, 5.5, 'creature');
      const skinPts = [];
      for (let i = 0; i <= 8; i++) skinPts.push(new THREE.Vector3(R.X(-5.6) + Math.sin(i * 1.2) * 0.9, 0.35, R.Z(14 - i * 1.9)));
      const skin = new THREE.Mesh(
        new THREE.TubeGeometry(new THREE.CatmullRomCurve3(skinPts), 32, 0.52, 9),
        std({ color: 0x9ab89a, roughness: 0.6, transparent: true, opacity: 0.55 }));
      skin.castShadow = shadows; group.add(skin);
      addInteract('basilisk-skin', 'Shed Basilisk Skin', R.X(-5.6), 0.8, R.Z(7), 4.5, 'ingredient');
    }
    // snake door at the entrance end
    {
      const dz = R.Z(R.d / 2 - 0.35);
      CY(2.3, 2.3, 0.3, 28, R.cx, 2.6, dz, matStoneDark, { rx: Math.PI / 2 });
      const ring = new THREE.Mesh(new THREE.TorusGeometry(2.3, 0.2, 9, 36), std({ color: 0x2e7a52, roughness: 0.4, metalness: 0.3 }));
      ring.position.set(R.cx, 2.6, dz - 0.2); group.add(ring);
      for (let i = 0; i < 7; i++) {
        const a = (i / 7) * Math.PI * 2;
        bsph(0.3, R.cx + Math.cos(a) * 1.55, 2.6 + Math.sin(a) * 1.55, dz - 0.32, 0x35965f, { sz: 0.55 });
        bsph(0.06, R.cx + Math.cos(a) * 1.55 - 0.1, 2.68 + Math.sin(a) * 1.55, dz - 0.55, 0xf2d492);
        bsph(0.06, R.cx + Math.cos(a) * 1.55 + 0.1, 2.68 + Math.sin(a) * 1.55, dz - 0.55, 0xf2d492);
      }
      signPlane('Speak, friend, and enter', '', R.cx, 5.6, dz - 0.3, Math.PI, 6.4, '#173d2c', '#b8ffd8');
    }
    chest(R.X(-8.2), R.Z(21), 0, 0.6, { id: 'chamber-chest', name: 'Serpent Chest', kind: 'treasure' });
    for (let i = 0; i < 12; i++) {
      const x = R.X(rr(-8.6, 8.6)), z = R.Z(rr(-22, 22));
      if (Math.abs(x - R.cx) < 3.2) continue;
      rockSpots.push({ x, y: 0.1, z, s: rr(0.3, 0.9) });
    }
  }

  // ----- Hogsmeade shop interiors -----
  {
    const R = roomShell('threeBroomsticks', {
      floorMat: matWoodFloor, wallMat: matStoneWarm, windows: ['north', 'east'], paintings: 3,
      chandeliers: 2, pillars: true, rug: [16, 11, 0x6e3a1e, 0xe8b64c], signBg: '#4e3420',
    });
    fireplace(R.X(-R.w / 2 + 0.95), R.Z(-2), 0, Math.PI / 2, 3.8, { light: true });
    counter(R.X(6.5), R.Z(-7.6), 0, 9.5, 0, 0x4e3420);
    shelfProducts(R.cx + 6.5, R.Z(-9.1), 0, 0, 9.5, 3.4, [0xe8b64c, 0xc96e3e, 0x7ab84e, 0xc23b4e, 0xf2d492]);
    for (let i = 0; i < 5; i++) {
      const x = R.X(3.2 + i * 1.65);
      bc(0.32, 0.09, x, 0.78, R.Z(-6.2), C_WOOD_D, { seg: 12 });
      bc(0.07, 0.74, x, 0.37, R.Z(-6.2), C_IRON, { seg: 8 });
      mug(x + rr(-0.5, 0.5), R.Z(-7.6) + rr(-0.25, 0.25), 1.22, 0xd8b84c);
    }
    addInteract('three-broomsticks-counter', 'Butterbeer Counter', R.X(6.5), 1.4, R.Z(-6.8), 4, 'shop');
    for (const [dx, dz] of [[-6, 3.5], [-1, 5.5], [4.5, 3.8], [9, 6], [-8.5, -5.5], [0.5, -3.4]]) {
      roundTable(R.X(dx), R.Z(dz), 0, 0.95);
      chair(R.X(dx - 1.25), R.Z(dz), 0, Math.PI / 2, C_WOOD_D, 0x6e3a1e);
      chair(R.X(dx + 1.25), R.Z(dz), 0, -Math.PI / 2, C_WOOD_D, 0x6e3a1e);
      chair(R.X(dx), R.Z(dz + 1.25), 0, Math.PI, C_WOOD_D, 0x6e3a1e);
      mug(R.X(dx + rr(-0.4, 0.4)), R.Z(dz + rr(-0.4, 0.4)), 0.81, 0xd8b84c);
      candleInst.push({ x: R.X(dx), y: 0.98, z: R.Z(dz), s: 0.9 });
    }
    barrel(R.X(-11), R.Z(7.6), 0, 1.15); barrel(R.X(-9.6), R.Z(8.2), 0, 1.0); barrel(R.X(11.2), R.Z(-8.2), 0, 1.1);
    broomRack(R.X(11.6), R.Z(4), 0, -Math.PI / 2, 'broomsticks-brooms', 'Broom Rack');
    chest(R.X(-11.2), R.Z(-8), 0, 0.5, { id: 'broomsticks-chest', name: 'Innkeeper Chest' });
  }
  {
    const R = roomShell('honeydukes', {
      floorMat: matChecker, wallMat: tinted(matPlaster, 0xf2dce6), windows: ['north', 'east'],
      paintings: 2, chandeliers: 2, wainscot: 0x2e7a5c, rug: [13, 9, 0xc95d8a, 0xf2d492],
      signBg: '#2e7a5c', signFg: '#ffe9f2',
    });
    counter(R.cx, R.Z(-5.9), 0, 8.5, 0, 0x2e7a5c);
    for (let i = 0; i < 6; i++) candyJar(R.X(-3.4 + i * 1.36), R.Z(-5.9), 1.22, pick([0xc23b4e, 0xe8b64c, 0x7ab84e, 0x9a6ee8, 0xe88a3e, 0x5dc9e8]), 0.95);
    addInteract('honeydukes-counter', 'Honeydukes Counter', R.cx, 1.5, R.Z(-5), 4, 'shop');
    shelfProducts(R.X(-R.w / 2 + 1.5), R.Z(0), 0, Math.PI / 2, 11, 3.4, [0xc23b4e, 0xe8b64c, 0x7ab84e, 0x9a6ee8, 0xe88a3e, 0xf2d492]);
    shelfProducts(R.X(R.w / 2 - 1.5), R.Z(0), 0, -Math.PI / 2, 11, 3.4, [0xe88a3e, 0x5dc9e8, 0xc95d8a, 0x7ab84e, 0xe8b64c]);
    shelfProducts(R.cx, R.Z(-R.d / 2 + 1.4), 0, 0, 12, 3.4, [0xc23b4e, 0x9a6ee8, 0xe8b64c, 0x2ec9b8]);
    // lollipop trees and chocolate frog boxes
    for (const [dx, dz] of [[-5.5, 3.6], [5.5, 3.6], [0, 2.0]]) {
      bc(0.3, 0.7, R.X(dx), 0.35, R.Z(dz), 0xc95d8a, { seg: 12, collider: true });
      for (let i = 0; i < 7; i++) {
        const a = (i / 7) * Math.PI * 2, lx = R.X(dx) + Math.cos(a) * 0.42, lz = R.Z(dz) + Math.sin(a) * 0.42;
        bc(0.03, 1.15, lx, 1.2, lz, 0xf2ead6, { seg: 6, rz: Math.cos(a) * 0.3, rx: -Math.sin(a) * 0.3 });
        bsph(0.3, lx + Math.cos(a) * 0.18, 1.92, lz + Math.sin(a) * 0.18, pick([0xc23b4e, 0xe88a3e, 0x9a6ee8, 0x5dc9e8, 0xe8b64c]), { sz: 0.32 });
      }
    }
    addInteract('honeydukes-sweets', 'Sweets and Lollipops', R.cx, 1.4, R.Z(4.4), 4.5, 'shop');
    table(R.X(-6.8), R.Z(6.4), 0, 3.2, 1.3, 0.3, 0x2e7a5c);
    for (let i = 0; i < 8; i++) bx(0.52, 0.2, 0.4, R.X(-7.8 + (i % 4) * 0.68), 0.96 + Math.floor(i / 4) * 0.22, R.Z(6.4), pick([0x3d6e9e, 0x7a3d9e, 0x2e7a5c]), { ry: rr(-0.3, 0.3) });
    signPlane('Chocolate Frogs', 'Collect the cards!', R.X(-6.8), 2.6, R.Z(7.2), Math.PI, 4.2, '#2e7a5c', '#ffe9f2');
    chest(R.X(8.6), R.Z(6.8), 0, -0.5, { id: 'honeydukes-chest', name: 'Sweet Chest', kind: 'shop' });
  }
  {
    const R = roomShell('zonkos', {
      floorMat: matWoodFloor, wallMat: tinted(matPlaster, 0xf2e2c8), windows: ['north', 'west'],
      paintings: 2, chandeliers: 2, wainscot: 0xe86e1e, rug: [13, 9, 0xe86e1e, 0x7a4ec9],
      signBg: '#e86e1e', signFg: '#fff2d8',
    });
    counter(R.cx, R.Z(-5.9), 0, 8.5, 0, 0x7a4ec9);
    for (let i = 0; i < 5; i++) {
      const x = R.X(-3 + i * 1.5);
      bcone(0.2, 0.85, x, 1.65, R.Z(-5.9), pick([0xc23b4e, 0xe8b64c, 0x3e8ac9, 0x7ab84e, 0x9a6ee8]), { seg: 9 });
      bc(0.035, 0.4, x, 2.2, R.Z(-5.9), 0x8a6a42, { seg: 6, rz: 0.35 });
    }
    addInteract('zonkos-counter', "Zonko's Counter", R.cx, 1.5, R.Z(-5), 4, 'shop');
    shelfProducts(R.X(-R.w / 2 + 1.5), R.Z(0), 0, Math.PI / 2, 11, 3.4, [0xe86e1e, 0x9a6ee8, 0xc23b4e, 0xe8b64c, 0x2ec9b8]);
    shelfProducts(R.X(R.w / 2 - 1.5), R.Z(0), 0, -Math.PI / 2, 11, 3.4, [0x7ab84e, 0xe88a3e, 0x5dc9e8, 0xc95d8a]);
    // dungbombs, whoopee cushions, nose-biting teacups
    table(R.X(-5.4), R.Z(4.6), 0, 3.6, 1.4, 0.2, 0xe86e1e);
    for (let i = 0; i < 8; i++) bsph(0.21, R.X(-6.7 + (i % 4) * 0.85), 1.05, R.Z(4.6) + (Math.floor(i / 4) - 0.5) * 0.55, 0x5d6e3a);
    signPlane('Dungbombs', 'Handle with care', R.X(-5.4), 2.5, R.Z(5.5), Math.PI, 3.8, '#5d6e3a', '#f2f2d8');
    table(R.X(5.4), R.Z(4.6), 0, 3.6, 1.4, -0.2, 0x7a4ec9);
    for (let i = 0; i < 6; i++) bc(0.34, 0.14, R.X(4.2 + (i % 3) * 1.15), 0.92, R.Z(4.6) + (Math.floor(i / 3) - 0.5) * 0.6, pick([0xc23b4e, 0xe8b64c, 0x3e8ac9]), { seg: 14 });
    signPlane('Whoopee Cushions', '', R.X(5.4), 2.5, R.Z(5.5), Math.PI, 4.2, '#7a4ec9', '#f2e8ff');
    for (let i = 0; i < 5; i++) {
      const x = R.X(-3.2 + i * 1.6);
      bc(0.2, 0.22, x, 0.96, R.Z(1.2), 0xf2eee2, { seg: 12 });
      bcone(0.09, 0.3, x, 1.22, R.Z(1.2), 0xc23b4e, { seg: 8 });
    }
    table(R.cx, R.Z(1.2), 0, 8.6, 1.1, 0, 0x9a5a2e);
    addInteract('zonkos-jokes', 'Jokes and Tricks', R.cx, 1.3, R.Z(3.4), 5, 'shop');
    chest(R.X(8.6), R.Z(6.8), 0, -0.5, { id: 'zonkos-chest', name: 'Trick Chest', kind: 'shop' });
    // a grinning clown statue by the door
    statue(R.X(-8.4), R.Z(6.6), 0, 2.6, 0.72, 0xe8dcc0, { hat: true });
    bsph(0.17, R.X(-8.15), 3.05, R.Z(6.25), 0xc23b4e);
  }
  {
    const R = roomShell('hogsHead', {
      floorMat: matWoodDark, wallMat: matStoneDark, windows: ['north'], windowH: 2.6, windowY: 4.4,
      paintings: 2, chandeliers: 1, wainscot: 0x33291e, rug: [12, 8, 0x4a3a28, 0x8a7a5c], signBg: '#2c2418',
    });
    fireplace(R.X(-R.w / 2 + 0.95), R.Z(-1), 0, Math.PI / 2, 3.0, {});
    counter(R.X(5.6), R.Z(-6.4), 0, 7.5, 0, 0x33291e);
    shelfProducts(R.X(5.6), R.Z(-7.8), 0, 0, 7.5, 3.0, [0x6e5136, 0x8a6a42, 0x4a5a3a, 0x7a3d2e]);
    addInteract('hogs-head-counter', "Hog's Head Counter", R.X(5.6), 1.4, R.Z(-5.6), 3.6, 'shop');
    for (const [dx, dz] of [[-4.5, 3.8], [1.5, 5.2], [6.8, 2.8], [-6.8, -4.6]]) {
      roundTable(R.X(dx), R.Z(dz), 0, 0.85, 0x4e3a26);
      chair(R.X(dx - 1.15), R.Z(dz), 0, Math.PI / 2, C_WOOD_D);
      chair(R.X(dx + 1.15), R.Z(dz + 0.3), 0, -Math.PI / 2 + 0.4, C_WOOD_D);
      mug(R.X(dx + 0.3), R.Z(dz - 0.25), 0.81, 0x9a8d7a);
      candleInst.push({ x: R.X(dx), y: 0.98, z: R.Z(dz), s: 0.85 });
    }
    // the severed hog's head over the bar (stuffed, probably)
    bsph(0.62, R.X(5.6), 4.15, R.Z(-7.9), 0x8a6a58, { sz: 1.3, sy: 0.9 });
    pcyl(R.X(5.6), R.Z(-7.1), 3.9, 0, 0, 0, 0, 0.3, 0.55, 0x9a7a68, { seg: 10, rx: Math.PI / 2 });
    for (const side of [-1, 1]) {
      const [tx, tz] = [R.X(5.6 + side * 0.34), R.Z(-6.95)];
      bcone(0.09, 0.55, tx, 4.05, tz, 0xf2ead6, { seg: 7, rx: -0.7, rz: side * 0.3 });
      const [ex, ez] = [R.X(5.6 + side * 0.5), R.Z(-7.75)];
      bcone(0.17, 0.5, ex, 4.72, ez, 0x7a5c4a, { seg: 7, rz: -side * 0.5 });
    }
    barrel(R.X(-8.8), R.Z(6.4), 0, 1.1); barrel(R.X(-7.4), R.Z(7), 0, 0.95); crate(R.X(8.8), R.Z(6.6), 0, 1.0, 0.4);
    statue(R.X(8.6), R.Z(-3.4), 0, -2.2, 0.8, 0x3d3830, { hat: true });
    addInteract('hooded-stranger', 'A Hooded Stranger', R.X(8.6), 1.8, R.Z(-3.4), 3, 'creature');
    chest(R.X(-8.6), R.Z(-6.8), 0, 0.6, { id: 'hogs-head-chest', name: 'Dusty Chest' });
  }
  {
    const R = roomShell('hagridHut', {
      floorMat: matWoodFloor, wallMat: matStoneWarm, windows: ['north', 'east', 'west'],
      paintings: 1, chandeliers: 0, rug: [9, 9, 0x8a5a2e, 0xe8dcc0], signBg: '#4e3420',
    });
    fireplace(R.X(-R.w / 2 + 0.95), R.Z(-1.5), 0, Math.PI / 2, 3.2, { light: true });
    cauldron(R.X(-4.6), R.Z(-1.5), 0, 1.05, 0xe8862e, { fire: false });
    addInteract('hagrid-hearth', "Hagrid's Hearth", R.X(-5), 1.3, R.Z(-1.5), 3.6, 'food');
    roundTable(R.X(0.6), R.Z(0.6), 0, 1.35, C_WOOD);
    for (const [dx, dz, ry] of [[-1.5, 0.6, Math.PI / 2], [2.7, 0.6, -Math.PI / 2], [0.6, 2.7, Math.PI]]) {
      chair(R.X(dx), R.Z(dz), 0, ry, C_WOOD_D, 0x8a5a2e);
    }
    mug(R.X(0.1), R.Z(0.2), 0.81, 0xb8a888); mug(R.X(1.2), R.Z(1.0), 0.81, 0xb8a888);
    bsph(0.42, R.X(0.6), 1.05, R.Z(0.6), 0xd88a4e, { sy: 0.62 }); // rock cakes
    candleInst.push({ x: R.X(0.6), y: 1.0, z: R.Z(-0.2), s: 1 });
    armchair(R.X(-4.2), R.Z(3.6), 0, 2.5, 0x6e4a2e);
    bed(R.X(4.6), R.Z(-4.6), 0, 0, 0x8a5a2e, false);
    chest(R.X(4.6), R.Z(-1.2), 0, 0.1, { id: 'hagrid-trunk', name: "Hagrid's Trunk" });
    // Fang, asleep by the fire
    {
      const fx = R.X(-3.4), fz = R.Z(1.8);
      bsph(0.72, fx, 0.55, fz, 0x4a3a2c, { sz: 1.45, sy: 0.82, collider: true });
      bsph(0.44, fx, 0.72, fz + 1.15, 0x55432f, { sz: 1.15 });
      bsph(0.24, fx, 0.55, fz + 1.62, 0x3d2f22, { sz: 1.1, sy: 0.8 });
      for (const side of [-1, 1]) {
        bsph(0.3, fx + side * 0.42, 0.78, fz + 1.0, 0x3d2f22, { sx: 0.4, sy: 1.25 });
        pcyl(fx, fz, 0, 0, side * 0.45, 0.28, 0.75, 0.13, 0.56, 0x4a3a2c, { seg: 8 });
        pcyl(fx, fz, 0, 0, side * 0.45, 0.28, -0.8, 0.13, 0.56, 0x4a3a2c, { seg: 8 });
      }
      bc(0.07, 0.95, fx, 0.75, fz - 1.25, 0x4a3a2c, { seg: 7, rx: 1.15 });
      addInteract('fang', 'Fang the Boarhound', fx, 0.9, fz, 3.2, 'creature');
    }
    // crossbow and pink umbrella by the door
    bx(1.5, 0.12, 0.16, R.X(5.9), 2.5, R.Z(5.9), C_WOOD_D, { ry: 0.7 });
    bx(0.14, 0.14, 1.1, R.X(5.9), 2.5, R.Z(5.9), 0x6e5136, { ry: 0.7 });
    bc(0.035, 1.35, R.X(-6.2), 0.72, R.Z(6.2), 0x8a6a42, { seg: 6, rz: 0.32 });
    bcone(0.52, 0.85, R.X(-6.45), 1.55, R.Z(6.2), 0xe88ab0, { seg: 12, rz: 0.32 });
    barrel(R.X(6.2), R.Z(-6.4), 0, 1.05);
    for (let i = 0; i < 4; i++) bsph(rr(0.34, 0.52), R.X(-6 + i * 0.95), 0.34, R.Z(-6.5), 0xd86e1e, { sy: 0.85 });
    shelfProducts(R.X(6.6), R.Z(2.6), 0, -Math.PI / 2, 5.5, 3.0, [0xe8dcc0, 0xc96e3e, 0x7ab84e, 0xe8b64c]);
    plant(R.X(-6.4), R.Z(-6.2), 0, 1.25, 0x3f7a34, 0x9a5a3e, true);
  }

  // ---------- realise instanced collections ----------
  function makeInstanced(geom, mat, list, place, cast = false, receive = false) {
    if (!list.length) return null;
    const cell = 300;
    const cells = new Map();
    for (const item of list) {
      const key = list.length > 350 ? Math.floor(item.x / cell) + ':' + Math.floor(item.z / cell) : 'all';
      if (!cells.has(key)) cells.set(key, []);
      cells.get(key).push(item);
    }
    let first = null;
    for (const items of cells.values()) {
      const inst = new THREE.InstancedMesh(geom, mat, items.length);
      items.forEach((item, i) => place(item, i, inst));
      inst.instanceMatrix.needsUpdate = true;
      if (inst.instanceColor) inst.instanceColor.needsUpdate = true;
      inst.castShadow = cast && shadows; inst.receiveShadow = receive;
      const box = new THREE.Box3();
      for (const item of items) box.expandByPoint(_v.set(item.x, item.y || 0, item.z));
      inst.boundingSphere = box.getBoundingSphere(new THREE.Sphere());
      inst.boundingSphere.radius += 26;
      group.add(inst);
      if (!first) first = inst;
    }
    return first;
  }
  const windUniform = { value: 0 };
  function windify(mat, strength) {
    mat.onBeforeCompile = (shader) => {
      shader.uniforms.uWindTime = windUniform;
      shader.vertexShader = 'uniform float uWindTime;\n' + shader.vertexShader.replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
        #ifdef USE_INSTANCING
          float windPhase = instanceMatrix[3][0] * 0.14 + instanceMatrix[3][2] * 0.11;
          float windAmt = smoothstep(0.0, 6.0, position.y) * ${strength.toFixed(3)};
          transformed.x += sin(uWindTime * 1.25 + windPhase) * windAmt;
          transformed.z += cos(uWindTime * 0.9 + windPhase * 1.3) * windAmt * 0.6;
        #endif`);
    };
    mat.customProgramCacheKey = () => 'wind' + strength;
    return mat;
  }
  // windows (warm / blue / green)
  for (const [list, mat] of [[windowInst, matWindowWarm], [windowBlueInst, matWindowBlue], [windowGreenInst, matWindowGreen]]) {
    makeInstanced(new THREE.PlaneGeometry(1, 1), mat, list, (w, i, inst) => {
      _e.set(0, w.ry, 0); _q.setFromEuler(_e);
      _m4.compose(_v.set(w.x, w.y, w.z), _q, _s.set(w.w, w.h, 1));
      inst.setMatrixAt(i, _m4);
    });
  }
  // books
  makeInstanced(new THREE.BoxGeometry(1, 1, 1), std({ roughness: 0.82 }), bookInst, (b, i, inst) => {
    _e.set(0, b.ry, b.rz || 0); _q.setFromEuler(_e);
    _m4.compose(_v.set(b.x, b.y, b.z), _q, _s.set(b.sx, b.sy, b.sz));
    inst.setMatrixAt(i, _m4);
    inst.setColorAt(i, _col.set(b.color));
  });
  // static candles + their flames
  const candleGeom = new THREE.CylinderGeometry(0.055, 0.068, 0.36, 8);
  makeInstanced(candleGeom, std({ color: 0xf2ead6, roughness: 0.6, emissive: 0x8a6a3e, emissiveIntensity: 0.18 }), candleInst, (c, i, inst) => {
    _e.set(0, 0, 0); _q.setFromEuler(_e);
    _m4.compose(_v.set(c.x, c.y, c.z), _q, _s.set(c.s, c.s, c.s));
    inst.setMatrixAt(i, _m4);
  });
  const candleFlameMat = std({ color: 0xffd76b, emissive: 0xff9a2e, emissiveIntensity: 2.6, roughness: 0.5 });
  anim.candleFlameMat = candleFlameMat;
  makeInstanced(new THREE.ConeGeometry(0.055, 0.24, 7), candleFlameMat, candleInst, (c, i, inst) => {
    _e.set(0, 0, 0); _q.setFromEuler(_e);
    _m4.compose(_v.set(c.x, c.y + 0.3 * c.s, c.z), _q, _s.set(c.s, c.s, c.s));
    inst.setMatrixAt(i, _m4);
  });
  // floating Great Hall candles (matrices bob in update)
  {
    const list = anim.floatCandles;
    const inst = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.06, 0.075, 0.52, 8),
      std({ color: 0xf2ead6, roughness: 0.6, emissive: 0x8a6a3e, emissiveIntensity: 0.25 }), list.length);
    inst.frustumCulled = false; group.add(inst);
    anim.floatCandleMesh = inst;
    const flamePos = new Float32Array(list.length * 3);
    const fg = new THREE.BufferGeometry();
    fg.setAttribute('position', new THREE.BufferAttribute(flamePos, 3));
    const flames = new THREE.Points(fg, new THREE.PointsMaterial({
      color: 0xffc46b, size: 0.42, map: texSprite, transparent: true, opacity: 0.95,
      depthWrite: false, blending: THREE.AdditiveBlending,
    }));
    flames.frustumCulled = false; group.add(flames);
    anim.floatFlames = flames;
  }
  // trees: instanced trunks + layered pine foliage with wind sway
  {
    const foliageBatch = new GeoBatch();
    foliageBatch.cone(2.0, 3.6, 0, 3.1, 0, 0x2e5c34, 0, 0, 0, 9);
    foliageBatch.cone(1.55, 3.2, 0, 5.0, 0, 0x35682e, 0, 0, 0, 9);
    foliageBatch.cone(1.05, 2.8, 0, 6.8, 0, 0x3f7a34, 0, 0, 0, 9);
    foliageBatch.sphere(1.15, 0.7, 2.2, 0.4, 0x2a522e, 1, 0.85, 1);
    foliageBatch.sphere(1.0, -0.75, 2.5, -0.3, 0x335e30, 1, 0.85, 1);
    const foliageMat = windify(std({ vertexColors: true, roughness: 0.95, flatShading: true }), 0.09);
    makeInstanced(foliageBatch.buildGeometry(), foliageMat, treeSpots, (t, i, inst) => {
      _e.set(0, t.ry, 0); _q.setFromEuler(_e);
      _m4.compose(_v.set(t.x, t.y, t.z), _q, _s.set(t.s, t.s * rr(0.92, 1.18), t.s));
      inst.setMatrixAt(i, _m4);
      inst.setColorAt(i, _col.set(t.dark ? 0x9db8a2 : 0xffffff).multiplyScalar(rr(0.82, 1.08)));
    }, true, true);
    const trunkGeom = new THREE.CylinderGeometry(0.2, 0.34, 2.6, 7);
    trunkGeom.translate(0, 1.3, 0);
    makeInstanced(trunkGeom, std({ color: 0x4e3a26, roughness: 1 }), treeSpots, (t, i, inst) => {
      _e.set(0, t.ry, 0); _q.setFromEuler(_e);
      _m4.compose(_v.set(t.x, t.y, t.z), _q, _s.set(t.s, t.s, t.s));
      inst.setMatrixAt(i, _m4);
    }, true, true);
    for (const t of treeSpots) if (t.s > 1.05) addCollider(t.x, t.y + 1.6, t.z, 0.85, 3.4, 0.85);
  }
  // rocks, grass tufts, flowers, sleepers, fence posts
  makeInstanced(new THREE.DodecahedronGeometry(1, 0), std({ roughness: 1, flatShading: true }), rockSpots, (r, i, inst) => {
    _e.set(rr(0, 3), rr(0, 3), rr(0, 3)); _q.setFromEuler(_e);
    _m4.compose(_v.set(r.x, r.y + r.s * 0.3, r.z), _q, _s.set(r.s, r.s * rr(0.6, 0.95), r.s));
    inst.setMatrixAt(i, _m4);
    inst.setColorAt(i, _col.set(0x8d8d90).multiplyScalar(rr(0.7, 1.12)));
  }, true, true);
  {
    const grassGeom = new THREE.ConeGeometry(0.34, 0.9, 6);
    grassGeom.translate(0, 0.45, 0);
    const grassMat = windify(std({ roughness: 1, flatShading: true }), 0.05);
    makeInstanced(grassGeom, grassMat, grassSpots, (g, i, inst) => {
      _e.set(rr(-0.09, 0.09), rr(0, 6), rr(-0.09, 0.09)); _q.setFromEuler(_e);
      _m4.compose(_v.set(g.x, g.y, g.z), _q, _s.set(g.s, g.s * 1.3, g.s));
      inst.setMatrixAt(i, _m4);
      inst.setColorAt(i, _col.set(g.color));
    });
    const flowerGeom = new THREE.SphereGeometry(0.14, 8, 6);
    makeInstanced(flowerGeom, std({ roughness: 0.7, emissive: 0x332211, emissiveIntensity: 0.35 }), flowerSpots, (f, i, inst) => {
      _e.set(0, 0, 0); _q.setFromEuler(_e);
      _m4.compose(_v.set(f.x, f.y, f.z), _q, _s.set(f.s, f.s * 0.8, f.s));
      inst.setMatrixAt(i, _m4);
      inst.setColorAt(i, _col.set(f.color));
    });
    const stemGeom = new THREE.CylinderGeometry(0.025, 0.035, 0.36, 5);
    stemGeom.translate(0, -0.18, 0);
    makeInstanced(stemGeom, std({ color: 0x3f7a30, roughness: 1 }), flowerSpots, (f, i, inst) => {
      _e.set(0, 0, 0); _q.setFromEuler(_e);
      _m4.compose(_v.set(f.x, f.y, f.z), _q, _s.set(1, 1, 1));
      inst.setMatrixAt(i, _m4);
    });
  }
  makeInstanced(new THREE.BoxGeometry(0.55, 0.15, 2.6), std({ color: 0x4e3a26, roughness: 1 }), sleeperSpots, (s, i, inst) => {
    _e.set(0, 0, 0); _q.setFromEuler(_e);
    _m4.compose(_v.set(s.x, s.y, s.z), _q, _s.set(1, 1, 1));
    inst.setMatrixAt(i, _m4);
  }, false, true);
  makeInstanced(new THREE.BoxGeometry(0.17, 1.15, 0.17), std({ color: 0x5d4a30, roughness: 1 }), postSpots, (p, i, inst) => {
    _e.set(0, p.ry, rr(-0.03, 0.03)); _q.setFromEuler(_e);
    _m4.compose(_v.set(p.x, p.y, p.z), _q, _s.set(1, 1, 1));
    inst.setMatrixAt(i, _m4);
  }, true, true);
  // glowing forest eyes + mushrooms
  {
    const eyeMat = std({ color: 0xffe9a8, emissive: 0xffc93e, emissiveIntensity: 2.2, transparent: true, opacity: 0.3 });
    anim.eyesMat = eyeMat;
    const pairs = [];
    for (const e of eyeSpots) {
      const px = Math.cos(e.a + Math.PI / 2) * 0.17, pz = Math.sin(e.a + Math.PI / 2) * 0.17;
      pairs.push({ x: e.x - px, y: e.y, z: e.z - pz }, { x: e.x + px, y: e.y, z: e.z + pz });
    }
    makeInstanced(new THREE.SphereGeometry(0.075, 8, 6), eyeMat, pairs, (e, i, inst) => {
      _e.set(0, 0, 0); _q.setFromEuler(_e);
      _m4.compose(_v.set(e.x, e.y, e.z), _q, _s.set(1, 1, 1));
      inst.setMatrixAt(i, _m4);
    });
    const stemGeom = new THREE.CylinderGeometry(0.07, 0.11, 0.42, 7);
    stemGeom.translate(0, 0.21, 0);
    makeInstanced(stemGeom, std({ color: 0xe8e2d2, roughness: 0.9 }), mushroomSpots, (m, i, inst) => {
      _e.set(0, 0, 0); _q.setFromEuler(_e);
      _m4.compose(_v.set(m.x, m.y, m.z), _q, _s.set(m.s, m.s, m.s));
      inst.setMatrixAt(i, _m4);
    });
    const capGeom = new THREE.ConeGeometry(0.3, 0.3, 10);
    capGeom.translate(0, 0.52, 0);
    const capMat = std({ color: 0x7ae8d8, emissive: 0x2ec9b8, emissiveIntensity: 1.15, roughness: 0.5 });
    anim.mushroomMat = capMat;
    makeInstanced(capGeom, capMat, mushroomSpots, (m, i, inst) => {
      _e.set(0, 0, 0); _q.setFromEuler(_e);
      _m4.compose(_v.set(m.x, m.y, m.z), _q, _s.set(m.s, m.s, m.s));
      inst.setMatrixAt(i, _m4);
      inst.setColorAt(i, _col.set(pick([0x7ae8d8, 0x9ae8ff, 0xb8ffd8, 0xd8b8ff])));
    });
  }
  // the one big merged batch of coloured primitives
  batch.buildChunked(group, 160);

  // ---------- owls circling the towers ----------
  function flyingOwl(color) {
    const g = new THREE.Group();
    const mat = std({ color, roughness: 0.9, side: THREE.DoubleSide });
    const body = new THREE.Mesh(new THREE.SphereGeometry(0.34, 12, 9), mat);
    body.scale.set(0.85, 0.9, 1.35); body.castShadow = shadows; g.add(body);
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.27, 12, 9), mat);
    head.position.set(0, 0.22, 0.42); g.add(head);
    const face = new THREE.Mesh(new THREE.CircleGeometry(0.2, 14), std({ color: 0xf2ead6, roughness: 0.9 }));
    face.position.set(0, 0.22, 0.68); g.add(face);
    for (const side of [-1, 1]) {
      const eye = new THREE.Mesh(new THREE.SphereGeometry(0.045, 7, 6), std({ color: 0x1c140c }));
      eye.position.set(side * 0.09, 0.27, 0.7); g.add(eye);
    }
    const tail = new THREE.Mesh(new THREE.PlaneGeometry(0.55, 0.6), mat);
    tail.rotation.x = -Math.PI / 2.4; tail.position.set(0, 0.02, -0.62); g.add(tail);
    const wings = [];
    for (const side of [-1, 1]) {
      const pivot = new THREE.Group();
      pivot.position.set(side * 0.26, 0.18, 0.05);
      const wingGeom = new THREE.PlaneGeometry(1.55, 0.72, 4, 1);
      wingGeom.translate(side * 0.78, 0, 0);
      const wp = wingGeom.attributes.position;
      for (let i = 0; i < wp.count; i++) wp.setZ(i, -Math.abs(wp.getX(i)) * 0.16);
      wingGeom.computeVertexNormals();
      const wing = new THREE.Mesh(wingGeom, mat);
      wing.rotation.x = -Math.PI / 2;
      wing.castShadow = shadows;
      pivot.add(wing); g.add(pivot);
      wings.push({ pivot, side });
    }
    group.add(g);
    return { g, wings };
  }
  {
    const owlRoutes = [
      { cx: -8, cz: -26, r: 34, h: CASTLE_Y + 66, speed: 0.16 },
      { cx: -82, cz: -50, r: 26, h: gy(-82, -50) + 46, speed: -0.2 },
      { cx: 30, cz: -44, r: 28, h: CASTLE_Y + 62, speed: 0.13 },
      { cx: HOGSMEADE.x, cz: HOGSMEADE.z, r: 55, h: 34, speed: 0.11 },
      { cx: LAKE.x - 40, cz: LAKE.z - 30, r: 48, h: 30, speed: -0.12 },
      { cx: 0, cz: 40, r: 62, h: CASTLE_Y + 44, speed: 0.09 },
    ];
    owlRoutes.forEach((route, i) => {
      const owl = flyingOwl(pick([0x8a6a4a, 0xb8a888, 0x5d4a34, 0xe8e2d2]));
      anim.owls.push({ ...owl, ...route, phase: i * 1.37 });
    });
  }

  // ---------- weather particles, smoke and steam ----------
  function makePoints(count, mat) {
    const pos = new Float32Array(count * 3);
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    const points = new THREE.Points(g, mat);
    points.frustumCulled = false;
    group.add(points);
    return points;
  }
  const RAIN_N = Math.round(2200 * density), SNOW_N = Math.round(1700 * density);
  const rain = makePoints(RAIN_N, new THREE.PointsMaterial({
    color: 0xaac8e8, size: 0.17, transparent: true, opacity: 0.75, depthWrite: false,
  }));
  const rainData = [];
  for (let i = 0; i < RAIN_N; i++) rainData.push({ x: rr(-65, 65), y: rr(0, 55), z: rr(-65, 65), v: rr(21, 30) });
  rain.visible = false;
  const snow = makePoints(SNOW_N, new THREE.PointsMaterial({
    color: 0xffffff, size: 0.34, map: texSprite, transparent: true, opacity: 0.9, depthWrite: false,
  }));
  const snowData = [];
  for (let i = 0; i < SNOW_N; i++) snowData.push({ x: rr(-65, 65), y: rr(0, 55), z: rr(-65, 65), v: rr(2.2, 4.2), ph: rr(0, 9) });
  snow.visible = false;
  function makeEmitterSystem(origins, perEmitter, mat, rise, speed) {
    if (!origins.length) return null;
    const points = makePoints(origins.length * perEmitter, mat);
    const data = [];
    origins.forEach((origin, oi) => {
      for (let i = 0; i < perEmitter; i++) data.push({ origin, phase: (i / perEmitter) + rr(0, 0.04), drift: rr(0.6, 1.4), sway: rr(0, 9) });
    });
    return { points, data, rise, speed };
  }
  const smokeSystem = makeEmitterSystem(anim.smoke, 20, new THREE.PointsMaterial({
    color: 0xd8d8dc, size: 2.6, map: texSprite, transparent: true, opacity: 0.3, depthWrite: false,
  }), 8.5, 0.11);
  const steamSystem = makeEmitterSystem(anim.steam, 30, new THREE.PointsMaterial({
    color: 0xf4f6f8, size: 1.9, map: texSprite, transparent: true, opacity: 0.42, depthWrite: false,
  }), 6.5, 0.3);
  function updateEmitter(system, t) {
    if (!system) return;
    const pos = system.points.geometry.attributes.position;
    system.data.forEach((p, i) => {
      const age = (t * system.speed + p.phase) % 1;
      pos.setXYZ(i,
        p.origin.x + age * 3.4 * p.drift + Math.sin(t * 0.8 + p.sway + age * 5) * age * 0.9,
        p.origin.y + age * system.rise,
        p.origin.z + Math.cos(t * 0.6 + p.sway) * age * 0.7);
    });
    pos.needsUpdate = true;
  }
  let cameraCache = null, frameCount = 0;
  function findCamera() {
    if (cameraCache && cameraCache.parent) return cameraCache;
    if ((frameCount++ % 90) !== 0) return cameraCache;
    cameraCache = null;
    scene.traverse((obj) => { if (!cameraCache && obj.isCamera) cameraCache = obj; });
    return cameraCache;
  }

  // ---------- per-frame animation ----------
  const staircaseBaseY = anim.staircase ? anim.staircase.position.y : 0;
  function update(dt, t, env = {}) {
    const step = Math.min(dt || 0.016, 0.05);
    const day = env.dayFactor !== undefined ? clamp(env.dayFactor, 0, 1) : 1;
    const night = 1 - day;
    const weather = env.weather || 'clear';
    // light-responsive materials
    matWindowWarm.emissiveIntensity = 0.35 + night * 1.7;
    matWindowBlue.emissiveIntensity = 0.22 + night * 0.9;
    matWindowGreen.emissiveIntensity = 0.35 + night * 1.3;
    matLamp.emissiveIntensity = 0.45 + night * 2.0;
    matFlame.emissiveIntensity = 2.1 + night * 0.9 + Math.sin(t * 11) * 0.25;
    candleFlameMat.emissiveIntensity = 2.3 + night * 0.8 + Math.sin(t * 13.7) * 0.35;
    ambient.intensity = 0.2 + day * 0.2;
    hemi.intensity = 0.14 + day * 0.24;
    if (anim.cloudMat) {
      anim.cloudMat.opacity = weather === 'clear' ? 0.34 + day * 0.2 : 0.62;
      anim.cloudMat.color.setScalar(0.32 + day * 0.68).multiply(_col.set(weather === 'clear' ? 0xffffff : 0x9aa4ae));
    }
    waterUniforms.uTime.value = t;
    waterUniforms.uNight.value = night;
    windUniform.value = t;
    if (anim.eyesMat) {
      const blink = (t * 0.14) % 1 > 0.93 ? 0.04 : 1;
      anim.eyesMat.opacity = (0.14 + night * 0.86) * blink;
      anim.eyesMat.emissiveIntensity = 0.7 + night * 2.0;
    }
    if (anim.mushroomMat) anim.mushroomMat.emissiveIntensity = 0.55 + night * 1.5 + Math.sin(t * 1.7) * 0.18;
    if (anim.mistMat) anim.mistMat.opacity = weather === 'fog' ? 0.3 : 0.07 + night * 0.06 + (weather === 'rain' ? 0.05 : 0);
    if (anim.pensieveMat) anim.pensieveMat.emissiveIntensity = 0.75 + Math.sin(t * 1.9) * 0.3;
    // flames, brews and fire lights
    for (const f of anim.flames) {
      const flick = 1 + Math.sin(t * 10.5 + f.phase) * 0.14 + Math.sin(t * 23 + f.phase * 2.1) * 0.07;
      if (f.brew) { f.mesh.scale.setScalar(1 + Math.sin(t * 2.4 + f.phase) * 0.03); continue; }
      f.mesh.scale.set(2 - flick > 1.12 ? 0.94 : 1, flick, 1);
      if (f.core) f.core.scale.set(1, 2 - flick, 1);
    }
    for (const fl of anim.fireLights) {
      fl.light.intensity = fl.base * (0.88 + night * 0.35) * (1 + Math.sin(t * 9.3 + fl.phase) * 0.13);
    }
    if (anim.trainLamp) anim.trainLamp.light.intensity = anim.trainLamp.base * (0.5 + night) * (1 + Math.sin(t * 7.7) * 0.08);
    for (const p of anim.paintings) {
      p.mat.emissiveIntensity = 0.05 + night * 0.1 + (0.5 + 0.5 * Math.sin(t * 0.65 + p.phase)) * 0.07;
    }
    for (const b of anim.banners) {
      b.mesh.rotation.x = Math.sin(t * 1.05 + b.phase) * 0.05;
      b.mesh.rotation.z = Math.cos(t * 0.8 + b.phase) * 0.02;
    }
    if (anim.staircase) {
      anim.staircase.rotation.y = Math.sin(t * 0.105) * 0.64;
      anim.staircase.position.y = staircaseBaseY + Math.sin(t * 0.105 + 1.2) * 0.22;
    }
    // floating candles
    if (anim.floatCandleMesh) {
      const flamePos = anim.floatFlames.geometry.attributes.position;
      anim.floatCandles.forEach((c, i) => {
        const bobY = c.y + Math.sin(t * 0.85 + c.phase) * 0.2;
        const swayX = Math.sin(t * 0.5 + c.phase * 1.7) * 0.14;
        _e.set(Math.sin(t * 0.7 + c.phase) * 0.05, 0, Math.cos(t * 0.6 + c.phase) * 0.05);
        _q.setFromEuler(_e);
        _m4.compose(_v.set(c.x + swayX, bobY, c.z), _q, _s.set(c.s, c.s, c.s));
        anim.floatCandleMesh.setMatrixAt(i, _m4);
        flamePos.setXYZ(i, c.x + swayX, bobY + 0.42 * c.s, c.z);
      });
      anim.floatCandleMesh.instanceMatrix.needsUpdate = true;
      flamePos.needsUpdate = true;
    }
    // owls on their rounds
    for (const owl of anim.owls) {
      const a = t * owl.speed + owl.phase;
      const x = owl.cx + Math.cos(a) * owl.r;
      const z = owl.cz + Math.sin(a) * owl.r;
      const y = owl.h + Math.sin(t * 0.55 + owl.phase) * 2.4;
      owl.g.position.set(x, y, z);
      const vx = -Math.sin(a) * Math.sign(owl.speed), vz = Math.cos(a) * Math.sign(owl.speed);
      owl.g.rotation.y = Math.atan2(vx, vz);
      owl.g.rotation.z = Math.sign(owl.speed) * 0.24;
      const flap = Math.sin(t * 6.4 + owl.phase * 3) * 0.62;
      for (const w of owl.wings) w.pivot.rotation.z = w.side * flap;
    }
    for (const c of anim.clouds) {
      c.sp.position.x += c.speed * step * (weather === 'rain' ? 2.2 : 1);
      if (c.sp.position.x > 500) c.sp.position.x = -500;
    }
    for (const m of anim.mist) {
      m.m.position.x = m.baseX + Math.sin(t * 0.07 * m.speed + m.phase) * 9;
    }
    for (const b of anim.boats) {
      b.g.position.y = b.baseY + Math.sin(t * 1.15 + b.phase) * 0.13;
      b.g.rotation.z = Math.sin(t * 0.9 + b.phase) * 0.045;
      b.g.rotation.x = Math.cos(t * 0.75 + b.phase) * 0.03;
    }
    for (const tent of anim.tentacles) {
      tent.pivot.rotation.z = Math.sin(t * 0.5 + tent.phase) * 0.13;
      tent.pivot.rotation.x = Math.cos(t * 0.42 + tent.phase) * 0.09;
      tent.pivot.position.y = waterLevel + Math.sin(t * 0.35 + tent.phase) * 0.35;
    }
    for (const jet of anim.fountainJets) {
      const s = 1 + Math.sin(t * 5.2 + jet.phase) * 0.13;
      jet.mesh.scale.set(1, s, 1);
    }
    if (anim.fountainWater) {
      const s = 1 + Math.sin(t * 2.1) * 0.018;
      anim.fountainWater.scale.set(s, s, 1);
    }
    for (const hands of anim.clockHands) {
      hands.minPivot.rotation.z = -t * (Math.PI * 2 / 180);
      hands.hourPivot.rotation.z = -t * (Math.PI * 2 / 2160) - 2.1;
    }
    if (anim.spider) {
      anim.spider.g.position.y = anim.spider.baseY + Math.sin(t * 0.8) * 0.09;
      anim.spider.g.rotation.y = 0.7 + Math.sin(t * 0.23) * 0.16;
    }
    if (anim.unicornNeck) anim.unicornNeck.rotation.x = 0.24 + Math.sin(t * 0.32) * 0.3;
    updateEmitter(smokeSystem, t);
    updateEmitter(steamSystem, t);
    // weather particles follow the camera when we can find it
    rain.visible = weather === 'rain';
    snow.visible = weather === 'snow';
    if (rain.visible || snow.visible) {
      const cam = findCamera();
      const cx = cam ? cam.position.x : 0;
      const cy = cam ? cam.position.y - 14 : CASTLE_Y;
      const cz = cam ? cam.position.z : 40;
      if (rain.visible) {
        rain.position.set(cx, cy, cz);
        const pos = rain.geometry.attributes.position;
        rainData.forEach((p, i) => {
          p.y -= p.v * step; p.x -= step * 3.2;
          if (p.y < 0) { p.y = 55; p.x = rr(-65, 65); p.z = rr(-65, 65); }
          if (p.x < -68) p.x = 68;
          pos.setXYZ(i, p.x, p.y, p.z);
        });
        pos.needsUpdate = true;
      }
      if (snow.visible) {
        snow.position.set(cx, cy, cz);
        const pos = snow.geometry.attributes.position;
        snowData.forEach((p, i) => {
          p.y -= p.v * step;
          if (p.y < 0) { p.y = 55; p.x = rr(-65, 65); p.z = rr(-65, 65); }
          pos.setXYZ(i, p.x + Math.sin(t * 1.1 + p.ph) * 1.6, p.y, p.z + Math.cos(t * 0.9 + p.ph) * 1.2);
        });
        pos.needsUpdate = true;
      }
    }
  }

  const spawns = {
    courtyard: new THREE.Vector3(0, CASTLE_Y + 0.2, 72),
    greatHall: rooms.greatHall.entrance.clone(),
    hogsmeade: new THREE.Vector3(HOGSMEADE.x, gy(HOGSMEADE.x, 214) + 0.2, 214),
    forest: new THREE.Vector3(-118, gy(-118, -132) + 0.2, -132),
    lake: new THREE.Vector3(122, gy(122, 128) + 0.2, 128),
    quidditch: new THREE.Vector3(QUIDDITCH.x, gy(QUIDDITCH.x, QUIDDITCH.z) + 0.2, QUIDDITCH.z),
    dormitory: new THREE.Vector3(
      rooms.gryffindor.cx + rooms.gryffindor.w / 2 - 4.6, 0.2,
      rooms.gryffindor.cz - rooms.gryffindor.d / 2 + 5.6),
  };

  return {
    group,
    colliders,
    zones,
    doors,
    interactables,
    spawns,
    waterLevel,
    groundHeightAt,
    update,
  };
}
