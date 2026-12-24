// Hogwarts — A Wizarding World. Main game: engine, player, camera, HUD, quests wiring.
import * as THREE from 'three';
import { buildWorld } from './world.js';
import { CHARACTERS, HOUSES } from './data.js';
import { createCharacterModel, animateCharacter, NPCManager } from './characters.js';
import { SPELLS, SpellFX, DuelAI, POTIONS, INGREDIENTS, brewPotion, SHOP_ITEMS, QuidditchMatch, Relationships, saveGame, loadGame, listSaves, deleteSave, formatMoney } from './systems.js';
import { STORY_QUESTS, SIDE_QUESTS, DIALOGUES, SORTING_QUESTIONS, QuestManager } from './quests.js';
import { GameAudio } from './audio.js';

const $ = id => document.getElementById(id);
const clamp = (v,a,b)=>Math.max(a,Math.min(b,v));
const lerp = (a,b,t)=>a+(b-a)*t;
const rand = (a,b)=>a+Math.random()*(b-a);
const V3 = (x,y,z)=>new THREE.Vector3(x,y,z);
const isTouch = matchMedia('(pointer:coarse)').matches || 'ontouchstart' in window;
if (isTouch) document.body.classList.add('touch');

const settings = { quality: isTouch?'medium':'high', sens:1, sound:true, voice:true, subs:true, invert:false };
try { Object.assign(settings, JSON.parse(localStorage.getItem('hogwarts-settings')||'{}')); } catch(e){}

// ---------------- renderer / scene ----------------
const canvas = $('game');
const renderer = new THREE.WebGLRenderer({ canvas, antialias:true, powerPreference:'high-performance' });
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.08;
const scene = new THREE.Scene();
scene.background = new THREE.Color(0x87b5e0);
scene.fog = new THREE.Fog(0xa8c4e0, 90, 420);
const camera = new THREE.PerspectiveCamera(58, innerWidth/innerHeight, 0.1, 900);

const hemi = new THREE.HemisphereLight(0xcfe4ff, 0x4a5a3a, 0.85); scene.add(hemi);
const sun = new THREE.DirectionalLight(0xfff2d8, 2.2);
sun.castShadow = true;
sun.shadow.mapSize.set(2048,2048);
sun.shadow.camera.left=-90; sun.shadow.camera.right=90; sun.shadow.camera.top=90; sun.shadow.camera.bottom=-90;
sun.shadow.camera.far=420; sun.shadow.bias=-0.0006;
scene.add(sun); scene.add(sun.target);
const moon = new THREE.DirectionalLight(0x9db8ff, 0); scene.add(moon);

// stars + moon disc
const starGeo = new THREE.BufferGeometry();
{ const p=[]; for(let i=0;i<1400;i++){ const a=rand(0,Math.PI*2), e=rand(0.06,1.4), r=760;
  p.push(Math.cos(a)*Math.cos(e)*r, Math.sin(e)*r, Math.sin(a)*Math.cos(e)*r); }
  starGeo.setAttribute('position', new THREE.Float32BufferAttribute(p,3)); }
const stars = new THREE.Points(starGeo, new THREE.PointsMaterial({color:0xffffff,size:1.6,sizeAttenuation:false,transparent:true,opacity:0}));
scene.add(stars);

function applyQuality(){
  const q = settings.quality;
  renderer.setPixelRatio(Math.min(devicePixelRatio||1, q==='low'?1.1:q==='medium'?1.45:2.2));
  renderer.shadowMap.enabled = q!=='low';
  sun.castShadow = q!=='low';
  sun.shadow.mapSize.set(q==='high'?2048:1024, q==='high'?2048:1024);
  if (sun.shadow.map){ sun.shadow.map.dispose(); sun.shadow.map=null; }
  onResize();
}
function onResize(){ camera.aspect=innerWidth/innerHeight; camera.updateProjectionMatrix(); renderer.setSize(innerWidth,innerHeight); }
addEventListener('resize', onResize);

// ---------------- world ----------------
let world=null, npcs=null, fx=null;
const audio = new GameAudio();
const placePositions = {};
function buildAll(){
  world = buildWorld(scene, { quality: settings.quality });
  fx = new SpellFX(scene);
  for (const z of world.zones||[]) placePositions[z.id]=z.center.clone();
  for (const [k,v] of Object.entries(world.spawns||{})) if(!placePositions[k]) placePositions[k]=v.clone();
  const fallback = { courtyard:V3(0,0,55), greatHall:V3(0,0,0), library:V3(400,0,0), classroom:V3(0,0,-30),
    corridor:V3(0,0,20), dungeon:V3(0,-8,-40), greenhouse:V3(60,0,40), dormitory:V3(0,12,-20),
    hogsmeade:V3(-190,0,190), forest:V3(150,0,-130), lake:V3(120,0,120), quidditch:V3(-140,0,-60) };
  for (const [k,v] of Object.entries(fallback)) if(!placePositions[k]) placePositions[k]=v;
  npcs = new NPCManager(scene, world);
  npcs.spawnAll(placePositions);
  makeBeacon(); makeEnemies(); makeCollectibles();
}

// quest beacon: golden pillar of light
let beacon=null;
function makeBeacon(){
  const g = new THREE.Group();
  const beam = new THREE.Mesh(new THREE.CylinderGeometry(0.55,0.9,26,18,1,true),
    new THREE.MeshBasicMaterial({color:0xffd968,transparent:true,opacity:0.34,side:THREE.DoubleSide,depthWrite:false}));
  beam.position.y=13; g.add(beam);
  const ring = new THREE.Mesh(new THREE.TorusGeometry(1.5,0.09,10,40),
    new THREE.MeshBasicMaterial({color:0xffe9a8,transparent:true,opacity:0.9}));
  ring.rotation.x=Math.PI/2; ring.position.y=0.25; g.add(ring);
  const light = new THREE.PointLight(0xffd968, 18, 22); light.position.y=3; g.add(light);
  g.visible=false; scene.add(g); beacon=g;
}

// ---------------- game state ----------------
const G = {
  mode:'menu', playMode:'story', charDef:null, house:'gryffindor',
  hp:100, hpMax:100, mp:100, mpMax:100, galleons:60, housePoints:0,
  spells:['lumos','wingardium-leviosa','expelliarmus','stupefy','protego','episkey'],
  selectedSpell:0, cooldowns:{}, inventory:{}, ingredients:{}, potions:{},
  relationships:new Relationships(), quests:null, sideDone:new Set(),
  timeOfDay:9.2, weather:'clear', weatherTimer:240, day:1,
  flying:false, stealth:false, swimming:false, duelling:null, quidditch:null,
  zone:null, startedAt:Date.now(), cards:0, duelsWon:0,
};
let player=null, playerVel=V3(0,0,0), onGround=true, heading=Math.PI, camYaw=0, camPitch=0.16, camDist=7.6;
let castTimer=0, hurtTimer=0, celebrateTimer=0, shieldUntil=0, invisibleUntil=0, lumosOn=false;
const keys={}; const joy={x:0,y:0,active:false};

function toast(msg, ms=3200){ const t=$('toast'); t.textContent=msg; t.classList.add('show');
  clearTimeout(t._h); t._h=setTimeout(()=>t.classList.remove('show'),ms); }
function banner(name, sub=''){ $('location-name').textContent=name; $('location-sub').textContent=sub;
  const b=$('location-banner'); b.classList.add('show'); clearTimeout(b._h);
  b._h=setTimeout(()=>b.classList.remove('show'),3400); }
function fade(cb){ const f=$('fade'); f.style.opacity=1; setTimeout(()=>{ cb&&cb(); f.style.opacity=0; },470); }

// ---------------- menus ----------------
const screens=['menu','select','sorting','loadscreen','settings','how','credits','panel-screen'];
function show(id){ for(const s of screens) $(s).classList.toggle('hidden', s!==id);
  if(!id) for(const s of screens) $(s).classList.add('hidden'); }
document.querySelectorAll('[data-back]').forEach(b=>b.onclick=()=>{ audio.init(); show(b.dataset.back); });

let chosenChar = CHARACTERS.find(c=>c.id==='harry') || CHARACTERS[0];
const FACE = { harry:'⚡', ron:'🦰', hermione:'📚', draco:'🐍', luna:'🌙', neville:'🌿', ginny:'🔥',
  fred:'🎆', george:'🎇', dumbledore:'🧙', snape:'🦇', mcgonagall:'🐈', hagrid:'🛖', lupin:'🌕',
  sirius:'🐾', bellatrix:'🖤', voldemort:'💀', dobby:'🧦' };
function renderCharGrid(){
  const grid=$('char-grid'); grid.innerHTML='';
  const playable = CHARACTERS.filter(c=>c.playable);
  for(const c of playable){
    const d=document.createElement('div');
    d.className='char-card'+(chosenChar&&chosenChar.id===c.id?' selected':'');
    const h=HOUSES[c.house];
    d.innerHTML=`<div class="char-face">${FACE[c.id]||'🧙'}</div><h4>${c.name}</h4>
      <div class="house">${h?h.name:c.house}</div><p>${c.personality||''}</p>
      <div class="stats">Magic ${c.stats?.magic??5} · Courage ${c.stats?.courage??5}<br>Wit ${c.stats?.wit??5} · Charm ${c.stats?.charm??5}</div>`;
    d.onclick=()=>{ chosenChar=c; audio.init(); audio.playPickup&&audio.playPickup(); renderCharGrid(); };
    grid.appendChild(d);
  }
  const own=document.createElement('div');
  own.className='char-card'+(chosenChar&&chosenChar.id==='custom'?' selected':'');
  own.innerHTML=`<div class="char-face">✉️</div><h4>Your Own Student</h4><div class="house">Sorting Hat decides</div>
    <p>Arrive as yourself. The Sorting Hat will choose your house.</p><div class="stats">A brand-new story</div>`;
  own.onclick=()=>{ chosenChar={id:'custom',name:'New Student',house:'gryffindor',playable:true,
    colors:{skin:0xf2c9a0,hair:0x4a2f1d,robe:0x23232e,accent:0xc9a227},hairStyle:'messy',height:1.62,
    stats:{magic:6,courage:6,wit:6,charm:6},personality:'',voice:{pitch:1,rate:1}}; renderCharGrid(); };
  grid.appendChild(own);
}
$('btn-new').onclick=()=>{ audio.init(); audio.startMusic&&audio.startMusic('menu'); renderCharGrid(); show('select'); };
$('mode-story').onclick=()=>{ G.playMode='story'; $('mode-story').classList.add('selected','gold'); $('mode-free').classList.remove('selected','gold'); };
$('mode-free').onclick=()=>{ G.playMode='free'; $('mode-free').classList.add('selected','gold'); $('mode-story').classList.remove('selected','gold'); };
$('btn-start').onclick=()=>{ audio.init();
  if(chosenChar.id==='custom') startSorting(); else beginGame(chosenChar); };
$('btn-how').onclick=()=>show('how');
$('btn-credits').onclick=()=>show('credits');
$('btn-settings').onclick=()=>{ syncSettingsUI(); show('settings'); };
$('btn-load').onclick=()=>{ renderSaves(); show('loadscreen'); };
$('btn-continue').onclick=()=>{ const s=listSaves()[0];
  if(s) restoreGame((loadGame(s.slot)||{}).state); else toast('No saved game yet — start a New Game.'); };

function syncSettingsUI(){ $('set-quality').value=settings.quality; $('set-sens').value=settings.sens;
  $('set-sound').checked=settings.sound; $('set-voice').checked=settings.voice;
  $('set-subs').checked=settings.subs; $('set-invert').checked=settings.invert; }
function saveSettings(){ try{localStorage.setItem('hogwarts-settings',JSON.stringify(settings));}catch(e){}
  audio.setMuted&&audio.setMuted(!settings.sound); applyQuality(); }
$('set-quality').onchange=e=>{settings.quality=e.target.value;saveSettings();};
$('set-sens').oninput=e=>{settings.sens=+e.target.value;saveSettings();};
$('set-sound').onchange=e=>{settings.sound=e.target.checked;saveSettings();};
$('set-voice').onchange=e=>{settings.voice=e.target.checked;saveSettings();};
$('set-subs').onchange=e=>{settings.subs=e.target.checked;saveSettings();};
$('set-invert').onchange=e=>{settings.invert=e.target.checked;saveSettings();};

function renderSaves(){
  const list=$('save-list'); list.innerHTML='';
  const saves=listSaves();
  if(!saves.length) list.innerHTML='<p class="hint">No saved games yet.</p>';
  for(const s of saves){ if(!s) continue;
    const row=document.createElement('div'); row.className='save-row';
    row.innerHTML=`<div><b>${s.summary||'Saved game'}</b><br><small>${new Date(s.timestamp).toLocaleString()}</small></div>`;
    const load=document.createElement('button'); load.className='mbtn small gold'; load.textContent='Load';
    load.onclick=()=>restoreGame((loadGame(s.slot)||{}).state);
    const del=document.createElement('button'); del.className='mbtn small'; del.textContent='Delete';
    del.onclick=()=>{ deleteSave(s.slot); renderSaves(); };
    row.append(load,del); list.appendChild(row);
  }
}

// sorting ceremony
function startSorting(){
  show('sorting'); const score={gryffindor:0,slytherin:0,ravenclaw:0,hufflepuff:0}; let i=0;
  const ask=()=>{ if(i>=SORTING_QUESTIONS.length){
      const house=Object.entries(score).sort((a,b)=>b[1]-a[1])[0][0];
      chosenChar.house=house; G.house=house;
      $('sort-q').innerHTML=`The Hat shouts: <b style="color:#ffe9a8">${HOUSES[house].name.toUpperCase()}!</b>`;
      $('sort-answers').innerHTML='';
      const b=document.createElement('button'); b.className='mbtn gold'; b.textContent='Join your house';
      b.onclick=()=>beginGame(chosenChar); $('sort-answers').appendChild(b);
      audio.playQuest&&audio.playQuest(); return; }
    const q=SORTING_QUESTIONS[i]; $('sort-q').textContent=q.question;
    const box=$('sort-answers'); box.innerHTML='';
    for(const a of q.answers){ const b=document.createElement('button'); b.className='mbtn';
      b.textContent=a.text; b.onclick=()=>{ score[a.house]=(score[a.house]||0)+1; i++; ask(); }; box.appendChild(b); }
  }; ask();
}

// ---------------- begin / restore ----------------
function beginGame(def, restored=null){
  show(null); $('loading').classList.remove('hidden');
  $('loading-fill').style.width='55%'; $('loading-text').textContent='Raising the castle…';
  setTimeout(()=>{
    if(!world) buildAll();
    $('loading-fill').style.width='100%';
    G.charDef=def; G.house=def.house||'gryffindor';
    if(player) scene.remove(player);
    player=createCharacterModel(def); scene.add(player);
    npcs.setPlayerCharacter(def.id);
    const spawn=(world.spawns&&world.spawns.courtyard)||placePositions.courtyard;
    player.position.copy(spawn); heading=Math.PI; camYaw=0;
    G.hp=G.hpMax=90+(def.stats?.courage||5)*4; G.mp=G.mpMax=80+(def.stats?.magic||5)*6;
    G.galleons=60; G.housePoints=0; G.inventory={}; G.ingredients={}; G.potions={};
    G.spells=['lumos','wingardium-leviosa','expelliarmus','stupefy','protego','episkey'];
    G.selectedSpell=0; G.timeOfDay=9.2; G.day=1; G.flying=false; G.stealth=false;
    G.relationships=new Relationships(); G.sideDone=new Set();
    G.quests=new QuestManager(()=>{});
    if(restored) applyRestored(restored);
    else if(G.playMode==='story') G.quests.startStory();
    $('hud').classList.remove('hidden'); G.mode='play';
    $('loading').classList.add('hidden');
    renderSpellbar(); updateHUD(); updateQuestTracker();
    audio.init(); audio.setMuted&&audio.setMuted(!settings.sound);
    audio.startMusic&&audio.startMusic('castle'); audio.startAmbience&&audio.startAmbience('courtyard');
    banner('HOGWARTS','School of Witchcraft and Wizardry');
    if(!restored){
      if(G.playMode==='story'){ const q=G.quests.current(); if(q) setTimeout(()=>playDialogue(q.dialogue||[], ()=>toast('Quest: '+q.title)), 900); }
      else toast('Open World — the whole castle is yours. Press E to talk, B to fly.');
    }
  },60);
}
function snapshot(){
  return { charId:G.charDef.id, charDef:G.charDef.id==='custom'?G.charDef:null, house:G.house,
    playMode:G.playMode, hp:G.hp, mp:G.mp, galleons:G.galleons, housePoints:G.housePoints,
    spells:G.spells, inventory:G.inventory, ingredients:G.ingredients, potions:G.potions,
    pos:player.position.toArray(), timeOfDay:G.timeOfDay, day:G.day, cards:G.cards, duelsWon:G.duelsWon,
    relationships:Object.fromEntries((G.relationships.all?G.relationships.all():[]).map(r=>[r.id,r.value])),
    quests:G.quests?G.quests.serialize():null, sideDone:[...G.sideDone] };
}
function applyRestored(s){
  G.playMode=s.playMode||'story'; G.house=s.house||G.house; G.hp=s.hp; G.mp=s.mp;
  G.galleons=s.galleons; G.housePoints=s.housePoints; G.spells=s.spells||G.spells;
  G.inventory=s.inventory||{}; G.ingredients=s.ingredients||{}; G.potions=s.potions||{};
  G.timeOfDay=s.timeOfDay??9.2; G.day=s.day||1; G.cards=s.cards||0; G.duelsWon=s.duelsWon||0;
  G.sideDone=new Set(s.sideDone||[]);
  if(s.pos) player.position.fromArray(s.pos);
  if(s.quests&&G.quests.restore) G.quests.restore(s.quests);
  else if(G.playMode==='story') G.quests.startStory();
  for(const [id,v] of Object.entries(s.relationships||{})) G.relationships.add(id, v, 'restored');
}
function restoreGame(s){
  if(!s){ toast('That save is empty.'); return; }
  const def=s.charDef||CHARACTERS.find(c=>c.id===s.charId)||CHARACTERS[0];
  G.playMode=s.playMode||'story'; beginGame(def, s);
  setTimeout(()=>toast('Game loaded. Welcome back to Hogwarts.'),400);
}

// ---------------- input ----------------
addEventListener('keydown',e=>{
  keys[e.code]=true;
  if(G.mode!=='play') return;
  if(e.code==='Space'){ e.preventDefault(); jump(); }
  if(e.code==='KeyE') interact();
  if(e.code==='KeyF') castSelected();
  if(e.code==='KeyB') toggleBroom();
  if(e.code==='KeyC'){ G.stealth=!G.stealth; toast(G.stealth?'Stealth: you move quietly.':'Stealth off.'); }
  if(e.code==='KeyQ') cycleSpell();
  if(e.code.startsWith('Digit')){ const n=+e.code.slice(5)-1; if(n>=0&&n<G.spells.length){G.selectedSpell=n;renderSpellbar();} }
  if(e.code==='KeyM') openPanel('map');
  if(e.code==='KeyI') openPanel('inventory');
  if(e.code==='KeyJ') openPanel('journal');
  if(e.code==='Escape'||e.code==='KeyP') openPanel('pause');
});
addEventListener('keyup',e=>keys[e.code]=false);

let dragging=false,lastPX=0,lastPY=0,pinchD=0;
canvas.addEventListener('pointerdown',e=>{ if(G.mode!=='play')return;
  if(e.pointerType==='mouse'&&e.button===0&&e.target===canvas){ /* click casts only if not dragged */ }
  dragging=true; lastPX=e.clientX; lastPY=e.clientY; canvas.setPointerCapture(e.pointerId); });
canvas.addEventListener('pointermove',e=>{ if(!dragging||G.mode!=='play')return;
  const dx=e.clientX-lastPX, dy=e.clientY-lastPY; lastPX=e.clientX; lastPY=e.clientY;
  if(Math.abs(dx)+Math.abs(dy)>2) canvas._moved=true;
  camYaw-=dx*0.005*settings.sens;
  camPitch=clamp(camPitch+(settings.invert?-dy:dy)*0.004*settings.sens,-0.25,1.15); });
canvas.addEventListener('pointerup',e=>{ dragging=false;
  if(G.mode==='play'&&e.pointerType==='mouse'&&!canvas._moved) castSelected();
  canvas._moved=false; });
canvas.addEventListener('wheel',e=>{ camDist=clamp(camDist+e.deltaY*0.01,3.5,16); },{passive:true});
canvas.addEventListener('touchmove',e=>{ if(e.touches.length===2){
  const d=Math.hypot(e.touches[0].clientX-e.touches[1].clientX,e.touches[0].clientY-e.touches[1].clientY);
  if(pinchD) camDist=clamp(camDist-(d-pinchD)*0.03,3.5,16); pinchD=d; } },{passive:true});
canvas.addEventListener('touchend',()=>pinchD=0);

// joystick
{ const stick=$('stick'), knob=$('stick-knob'); let id=null;
  const setKnob=(dx,dy)=>knob.style.transform=`translate(calc(-50% + ${dx}px),calc(-50% + ${dy}px))`;
  stick.addEventListener('pointerdown',e=>{id=e.pointerId;stick.setPointerCapture(id);move(e);});
  stick.addEventListener('pointermove',e=>{if(e.pointerId===id)move(e);});
  const end=e=>{if(e.pointerId===id){id=null;joy.x=joy.y=0;joy.active=false;setKnob(0,0);}};
  stick.addEventListener('pointerup',end); stick.addEventListener('pointercancel',end);
  function move(e){ const r=stick.getBoundingClientRect();
    let dx=e.clientX-(r.left+r.width/2), dy=e.clientY-(r.top+r.height/2);
    const m=Math.hypot(dx,dy), max=r.width/2-8;
    if(m>max){dx*=max/m;dy*=max/m;}
    joy.x=dx/max; joy.y=dy/max; joy.active=true; setKnob(dx,dy); }
}
$('t-cast').onclick=()=>castSelected();
$('t-use').onclick=()=>interact();
$('t-jump').onclick=()=>jump();
$('t-broom').onclick=()=>toggleBroom();
$('btn-pause').onclick=()=>openPanel('pause');

function jump(){ if(G.mode!=='play'||G.flying) return;
  if(onGround||G.swimming){ playerVel.y=G.swimming?3.2:7.2; onGround=false; } }
function toggleBroom(){
  if(G.mode!=='play') return;
  G.flying=!G.flying; audio.playBroom&&audio.playBroom();
  toast(G.flying?'🧹 You mount your broom. Space up, Shift down, B to land.':'You land and stow your broom.');
  questEvent('fly');
}

// ---------------- movement & collision ----------------
function collide(pos, radius=0.55, height=1.7){
  if(!world) return;
  for(const c of world.colliders||[]){
    if(pos.x>c.min.x-radius&&pos.x<c.max.x+radius&&pos.z>c.min.z-radius&&pos.z<c.max.z+radius
       &&pos.y+0.3<c.max.y&&pos.y+height>c.min.y){
      const pushL=(pos.x+radius)-c.min.x, pushR=c.max.x-(pos.x-radius);
      const pushB=(pos.z+radius)-c.min.z, pushF=c.max.z-(pos.z-radius);
      const m=Math.min(pushL,pushR,pushB,pushF);
      if(m===pushL)pos.x=c.min.x-radius; else if(m===pushR)pos.x=c.max.x+radius;
      else if(m===pushB)pos.z=c.min.z-radius; else pos.z=c.max.z+radius;
    }
  }
}
function groundAt(x,z,y){
  let g=world&&world.groundHeightAt?world.groundHeightAt(x,z):0;
  for(const c of (world&&world.colliders)||[]){
    if(x>c.min.x&&x<c.max.x&&z>c.min.z&&z<c.max.z&&c.max.y<=y+0.6&&c.max.y>g) g=c.max.y;
  }
  return g;
}
let stepAcc=0;
function updatePlayer(dt,t){
  if(!player) return;
  let ix=0,iz=0;
  if(keys.KeyW||keys.ArrowUp)iz-=1; if(keys.KeyS||keys.ArrowDown)iz+=1;
  if(keys.KeyA||keys.ArrowLeft)ix-=1; if(keys.KeyD||keys.ArrowRight)ix+=1;
  if(joy.active){ ix+=joy.x; iz+=joy.y; }
  const mag=Math.hypot(ix,iz); if(mag>1){ix/=mag;iz/=mag;}
  const running=keys.ShiftLeft||keys.ShiftRight;
  const waterY=world?world.waterLevel:-999;
  G.swimming=!G.flying&&player.position.y<waterY-0.4&&Math.abs(player.position.x)<420;
  let speed=G.flying?26:G.swimming?4.2:G.stealth?3.4:running?9.2:5.6;
  const sin=Math.sin(camYaw), cos=Math.cos(camYaw);
  const wx=(ix*cos-iz*sin), wz=(iz*cos+ix*sin);
  const moving=Math.hypot(wx,wz)>0.08;
  if(moving){
    const targetHeading=Math.atan2(wx,wz);
    let d=targetHeading-heading;
    while(d>Math.PI)d-=Math.PI*2; while(d<-Math.PI)d+=Math.PI*2;
    heading+=d*Math.min(1,dt*11);
    player.position.x+=Math.sin(heading)*speed*dt*Math.min(1,mag||1);
    player.position.z+=Math.cos(heading)*speed*dt*Math.min(1,mag||1);
    stepAcc+=dt*speed;
    if(onGround&&stepAcc>3.4){ stepAcc=0; }
  }
  player.rotation.y=heading;
  // vertical
  if(G.flying){
    let vy=0; if(keys.Space)vy+=11; if(running)vy-=11; if(joy.active&&joy.y<-0.85)vy+=6;
    playerVel.y=lerp(playerVel.y,vy,dt*4);
    player.position.y+=playerVel.y*dt;
    const g=groundAt(player.position.x,player.position.z,player.position.y);
    if(player.position.y<g+1.1)player.position.y=g+1.1;
    if(player.position.y>150)player.position.y=150;
    onGround=false;
  } else if(G.swimming){
    playerVel.y=lerp(playerVel.y,(waterY-0.9)-player.position.y,dt*3);
    player.position.y+=playerVel.y*dt; onGround=false;
    if(Math.random()<dt*0.7) audio.playSplash&&audio.playSplash();
  } else {
    playerVel.y-=22*dt;
    player.position.y+=playerVel.y*dt;
    const g=groundAt(player.position.x,player.position.z,player.position.y+0.6);
    if(player.position.y<=g){ if(playerVel.y<-13) hurt(8,'a hard fall');
      player.position.y=g; playerVel.y=0; onGround=true; } else onGround=false;
  }
  collide(player.position);
  player.position.x=clamp(player.position.x,-430,430);
  player.position.z=clamp(player.position.z,-430,430);
  // animation
  let mode='idle';
  if(castTimer>0)mode='cast'; else if(hurtTimer>0)mode='hurt';
  else if(celebrateTimer>0)mode='celebrate';
  else if(G.flying)mode='fly'; else if(G.swimming)mode='swim';
  else if(moving)mode=running&&!G.stealth?'run':'walk';
  animateCharacter(player,{mode,speed:moving?speed:0},t,dt);
  castTimer-=dt; hurtTimer-=dt; celebrateTimer-=dt;
  // regen
  G.mp=clamp(G.mp+dt*4.5,0,G.mpMax);
  if(G.hp<G.hpMax&&performance.now()>shieldUntil) G.hp=clamp(G.hp+dt*0.7,0,G.hpMax);
  // invisibility shimmer
  const inv=performance.now()<invisibleUntil;
  player.traverse(o=>{ if(o.isMesh&&o.material){ o.material.transparent=inv||o.material._wasTransparent||false;
    if(inv)o.material.opacity=0.35; else if(o.material.opacity!==undefined&&!o.material._wasTransparent)o.material.opacity=1; }});
}
function updateCamera(dt,t){
  if(G.mode==='menu'||G.mode==='select'){
    const a=t*0.045;
    camera.position.set(Math.sin(a)*118,34+Math.sin(t*0.11)*5,Math.cos(a)*118+30);
    camera.lookAt(0,20,-6); return;
  }
  if(!player)return;
  const target=player.position.clone().add(V3(0,2.1,0));
  const back=V3(Math.sin(camYaw)*Math.cos(camPitch),Math.sin(camPitch)+0.10,Math.cos(camYaw)*Math.cos(camPitch));
  const desired=target.clone().add(back.multiplyScalar(camDist));
  const g=(world&&world.groundHeightAt?world.groundHeightAt(desired.x,desired.z):0)+0.6;
  if(desired.y<g)desired.y=g;
  camera.position.lerp(desired,Math.min(1,dt*9));
  camera.lookAt(target);
  sun.position.copy(player.position).add(V3(90,130,50));
  sun.target.position.copy(player.position);
}

// ---------------- spells & combat ----------------
function spellById(id){ return SPELLS.find(s=>s.id===id)||SPELLS[0]; }
function renderSpellbar(){
  const bar=$('spellbar'); bar.innerHTML='';
  G.spells.forEach((id,i)=>{ const s=spellById(id);
    const b=document.createElement('button');
    b.className='spell-slot'+(i===G.selectedSpell?' selected':'');
    b.title=`${s.name} — ${s.description||''}`;
    b.innerHTML=`<span class="ic">${s.icon||'✨'}</span><span class="nm">${s.name}</span>`;
    b.onclick=()=>{G.selectedSpell=i;renderSpellbar();};
    bar.appendChild(b); });
}
function cycleSpell(){ G.selectedSpell=(G.selectedSpell+1)%G.spells.length; renderSpellbar();
  toast(spellById(G.spells[G.selectedSpell]).name,1200); }
const SPELL_ALIAS={wingardiumLeviosa:'wingardium-leviosa',expectoPatronum:'expecto-patronum',
  petrificus:'petrificus-totalus',flipendo:'stupefy',transfigure:'reparo',periculum:'incendio'};
function learnSpell(id){ id=SPELL_ALIAS[id]||id; if(!id||G.spells.includes(id))return;
  if(G.spells.length>=6) G.spells[5]=id; else G.spells.push(id);
  renderSpellbar(); toast('✨ New spell learned: '+spellById(id).name+'!'); }
function aimDir(){
  const d=V3(0,0,-1).applyQuaternion(camera.quaternion);
  if(player){ const flat=V3(Math.sin(heading),0,Math.cos(heading));
    d.lerp(flat.add(V3(0,d.y*0.6,0)).normalize(),0.45).normalize(); }
  return d;
}
function castSelected(){
  if(G.mode!=='play'||!player||dialogueOpen||panelOpen) return;
  const s=spellById(G.spells[G.selectedSpell]);
  const now=performance.now();
  if((G.cooldowns[s.id]||0)>now) return;
  if(G.mp<(s.mana||8)){ toast('Not enough magic — let your power recover.'); return; }
  G.mp-=s.mana||8; G.cooldowns[s.id]=now+(s.cooldown||0.7)*1000;
  castTimer=0.55; audio.playSpell&&audio.playSpell(s.id);
  const from=player.position.clone().add(V3(Math.sin(heading)*0.6,1.55,Math.cos(heading)*0.6));
  const dir=aimDir();
  // utility spells act immediately, projectiles travel
  if(s.id==='lumos'){ lumosOn=true; fx.lumosLight&&fx.lumosLight(player); toast('💡 Lumos!'); }
  else if(s.id==='nox'){ lumosOn=false; fx.lumosLight&&fx.lumosLight(null); toast('Nox.'); }
  else if(s.id==='protego'||s.id==='protego-maxima'){ shieldUntil=now+4200; toast('🛡️ Protego!'); shieldBubble(); }
  else if(s.id==='episkey'||s.id==='rennervate'){ G.hp=clamp(G.hp+34,0,G.hpMax); toast('💚 Episkey — you feel better.'); }
  else if(s.id==='disillusionment'){ invisibleUntil=now+16000; toast('👻 Disillusionment — you blend into the background.'); }
  else if(s.id==='expecto-patronum'||s.id==='patronus'){ fx.patronus&&fx.patronus(from.clone().add(dir.clone().multiplyScalar(3)));
    toast('🦌 Expecto Patronum!'); scareDementors(); }
  else if(s.id==='alohomora'){ const d=nearestDoor(6);
    if(d){ toast('🔓 Alohomora — '+d.name+' unlocks.'); } else toast('🔓 Alohomora — no lock in reach.'); }
  else if(s.id==='accio'){ collectNearby(16); toast('🧲 Accio!'); }
  else if(s.id==='wingardium-leviosa'||s.id==='wingardium-leviosa'){ liftNearby(); }
  fx.cast(s,from,dir,{ onHit:(pos)=>spellHit(s,pos) });
  questEvent('cast',s.id); updateHUD();
}
let bubble=null;
function shieldBubble(){ if(bubble)scene.remove(bubble);
  bubble=new THREE.Mesh(new THREE.SphereGeometry(1.7,24,18),
    new THREE.MeshBasicMaterial({color:0x7fb4ff,transparent:true,opacity:0.22,side:THREE.DoubleSide,depthWrite:false}));
  scene.add(bubble); }
function spellHit(s,pos){
  for(const e of enemies){ if(e.hp>0&&e.model.position.distanceTo(pos)<2.1){
    damageEnemy(e,s); return; } }
  if(G.duelling&&G.duelling.model.position.distanceTo(pos)<2.1) damageDuelist(s);
  for(const c of collectibles){ if(!c.taken&&c.mesh.position.distanceTo(pos)<2.2) takeCollectible(c); }
}
function hurt(amount,why=''){
  if(performance.now()<shieldUntil){ toast('🛡️ Protego blocks it!'); return; }
  G.hp-=amount; hurtTimer=0.5; audio.playHit&&audio.playHit(); updateHUD();
  if(G.hp<=0){ G.hp=Math.round(G.hpMax*0.55); G.galleons=Math.max(0,G.galleons-8);
    fade(()=>{ player.position.copy(placePositions.hospital||placePositions.courtyard);
      toast('🏥 You wake in the Hospital Wing. Madam Pomfrey tuts at you. (-8 galleons)'); }); }
  else if(why) toast('Ouch — '+why+'.');
}

// enemies: acromantulas in the forest, dark wizards at night, dementors by the lake
const enemies=[];
function makeEnemies(){
  const defs=[
    {kind:'acromantula',name:'Acromantula',place:'forest',hp:70,off:V3(14,0,10)},
    {kind:'acromantula',name:'Acromantula',place:'forest',hp:70,off:V3(-18,0,-6)},
    {kind:'darkwizard',name:'Dark Wizard',place:'forest',hp:110,off:V3(30,0,-22)},
    {kind:'darkwizard',name:'Dark Wizard',place:'hogsmeade',hp:110,off:V3(-26,0,18)},
    {kind:'dementor',name:'Dementor',place:'lake',hp:999,off:V3(20,4,8)},
    {kind:'dementor',name:'Dementor',place:'lake',hp:999,off:V3(-16,5,-14)},
  ];
  for(const d of defs){
    const base=(placePositions[d.place]||V3()).clone().add(d.off);
    let model;
    if(d.kind==='acromantula') model=makeSpider();
    else if(d.kind==='dementor') model=makeDementor();
    else { const def=CHARACTERS.find(c=>c.id==='bellatrix')||CHARACTERS[0];
      model=createCharacterModel({...def,id:'darkwizard',name:d.name}); }
    model.position.copy(base); scene.add(model);
    enemies.push({...d,model,home:base.clone(),maxHp:d.hp,attackCd:0,ai:new DuelAI({stats:{magic:7}}),dead:false});
  }
}
function makeSpider(){
  const g=new THREE.Group(); const mat=new THREE.MeshStandardMaterial({color:0x2a1c12,roughness:.9});
  const body=new THREE.Mesh(new THREE.SphereGeometry(0.95,18,14),mat); body.scale.set(1,0.78,1.3); body.position.y=0.95; g.add(body);
  const head=new THREE.Mesh(new THREE.SphereGeometry(0.55,16,12),mat); head.position.set(0,0.9,1.15); g.add(head);
  const eyeMat=new THREE.MeshBasicMaterial({color:0xff3333});
  for(let i=0;i<6;i++){ const e=new THREE.Mesh(new THREE.SphereGeometry(0.07,8,8),eyeMat);
    e.position.set(-0.3+i*0.12,1.12,1.62); g.add(e); }
  for(let s=-1;s<=1;s+=2) for(let i=0;i<4;i++){
    const leg=new THREE.Mesh(new THREE.CylinderGeometry(0.06,0.03,2.3,6),mat);
    leg.position.set(s*1.15,0.85,-0.8+i*0.55); leg.rotation.z=s*1.05; leg.rotation.y=(i-1.5)*0.35; g.add(leg); }
  g.traverse(o=>{if(o.isMesh)o.castShadow=true;}); return g;
}
function makeDementor(){
  const g=new THREE.Group();
  const cloak=new THREE.Mesh(new THREE.ConeGeometry(0.85,3.1,18,1,true),
    new THREE.MeshStandardMaterial({color:0x0a0a12,roughness:1,side:THREE.DoubleSide,transparent:true,opacity:0.94}));
  cloak.position.y=1.6; g.add(cloak);
  const hood=new THREE.Mesh(new THREE.SphereGeometry(0.46,16,12),
    new THREE.MeshStandardMaterial({color:0x05050a,roughness:1}));
  hood.position.y=3.15; g.add(hood);
  return g;
}
function scareDementors(){ for(const e of enemies) if(e.kind==='dementor'){
  e.home.add(V3(rand(-70,70),10,rand(-70,70))); toast('The Dementors flee your Patronus!'); } }
function damageEnemy(e,s){
  if(e.kind==='dementor'){ if(s.id.includes('patronum')) scareDementors();
    else toast('Spells pass through the Dementor — only a Patronus drives it off!'); return; }
  const dmg=(s.power||14)*(0.8+Math.random()*0.5);
  e.hp-=dmg; audio.playHit&&audio.playHit();
  e.model.position.add(aimDir().multiplyScalar(0.7));
  if(e.hp<=0&&!e.dead){ e.dead=true; e.model.rotation.z=Math.PI/2; e.model.position.y+=0.2;
    const loot=Math.round(rand(6,20)); G.galleons+=loot; G.housePoints+=10;
    celebrateTimer=1.2; toast(`⚔️ ${e.name} defeated! +${loot} galleons, +10 house points.`);
    questEvent('duel'); setTimeout(()=>{ e.hp=e.maxHp; e.dead=false; e.model.rotation.z=0;
      e.model.position.copy(e.home); },90000); }
  else toast(`${s.name} hits the ${e.name}! (${Math.max(0,Math.round(e.hp))} HP left)`,1500);
  updateHUD();
}
function updateEnemies(dt,t){
  if(!player)return;
  for(const e of enemies){ if(e.dead)continue;
    const d=e.model.position.distanceTo(player.position);
    const night=G.timeOfDay<6||G.timeOfDay>19;
    const aggro=e.kind==='dementor'?34:(night?30:20);
    if(d<aggro&&performance.now()>invisibleUntil){
      const dir=player.position.clone().sub(e.model.position); dir.y=0;
      const dist=dir.length(); dir.normalize();
      e.model.rotation.y=Math.atan2(dir.x,dir.z);
      if(e.kind==='dementor'){
        e.model.position.lerp(player.position.clone().add(V3(0,2.2,0)),dt*0.35);
        if(d<7){ G.hp-=dt*3.2; G.mp=clamp(G.mp-dt*6,0,G.mpMax);
          if(Math.random()<dt*0.5)toast('🥶 The Dementor drains your happiness… cast Expecto Patronum!',2200);
          if(G.hp<=0)hurt(1); updateHUD(); }
      } else if(dist> (e.kind==='acromantula'?2.2:11)){
        e.model.position.add(dir.multiplyScalar(dt*(e.kind==='acromantula'?4.6:3.6)));
        if(e.kind==='darkwizard') animateCharacter(e.model,{mode:'run',speed:4},t,dt);
      } else {
        e.attackCd-=dt;
        if(e.attackCd<=0){ e.attackCd=rand(1.4,2.4);
          if(e.kind==='acromantula'){ hurt(9,'acromantula fangs'); }
          else { const s=spellById(['stupefy','diffindo','incendio'][Math.floor(rand(0,3))]);
            fx.cast(s,e.model.position.clone().add(V3(0,1.55,0)),
              player.position.clone().add(V3(0,1.2,0)).sub(e.model.position).normalize(),
              {onHit:pos=>{ if(pos.distanceTo(player.position)<2.4) hurt(11,s.name); }});
            animateCharacter(e.model,{mode:'cast',speed:0},t,dt); } }
      }
    } else {
      e.model.position.lerp(e.home,dt*0.25);
      if(e.kind==='darkwizard') animateCharacter(e.model,{mode:'idle',speed:0},t,dt);
    }
    if(e.kind==='acromantula') e.model.position.y=(world.groundHeightAt?world.groundHeightAt(e.model.position.x,e.model.position.z):0)+Math.abs(Math.sin(t*7))*0.06;
    if(e.kind==='dementor') e.model.position.y+=Math.sin(t*1.7+e.home.x)*dt*0.8;
  }
}

// collectibles: chocolate frog cards, ingredients, galleons
const collectibles=[];
function makeCollectibles(){
  const spots=[];
  const add=(kind,name,place,off)=>spots.push({kind,name,place,off});
  for(let i=0;i<10;i++) add('card','Chocolate Frog Card',['courtyard','library','greatHall','hogsmeade','lake','forest','quidditch','corridor','greenhouse','dormitory'][i],V3(rand(-9,9),1.1,rand(-9,9)));
  INGREDIENTS.slice(0,14).forEach((ing,i)=>add('ingredient',ing.name,ing.where&&placePositions[ing.where]?ing.where:(i%2?'forest':'greenhouse'),V3(rand(-16,16),0.8,rand(-16,16))));
  for(let i=0;i<8;i++) add('galleons','Galleons',['courtyard','hogsmeade','forest','lake'][i%4],V3(rand(-22,22),0.8,rand(-22,22)));
  for(const s of spots){
    const base=(placePositions[s.place]||V3()).clone().add(s.off);
    const color=s.kind==='card'?0xc9a227:s.kind==='galleons'?0xffd968:0x69d97a;
    const mesh=new THREE.Mesh(s.kind==='card'?new THREE.BoxGeometry(0.55,0.75,0.05):new THREE.OctahedronGeometry(0.34),
      new THREE.MeshStandardMaterial({color,emissive:color,emissiveIntensity:0.55,roughness:.35}));
    mesh.position.copy(base); scene.add(mesh);
    const light=new THREE.PointLight(color,3.5,6); light.position.copy(base); scene.add(light);
    collectibles.push({...s,mesh,light,taken:false,baseY:base.y});
  }
}
function takeCollectible(c){
  if(c.taken)return; c.taken=true; c.mesh.visible=false; c.light.visible=false;
  audio.playPickup&&audio.playPickup();
  if(c.kind==='card'){ G.cards++; toast(`🃏 Chocolate Frog Card collected! (${G.cards} in your album)`); }
  else if(c.kind==='galleons'){ const n=Math.round(rand(4,14)); G.galleons+=n; toast(`🪙 +${n} galleons`); }
  else { const ing=INGREDIENTS.find(i=>i.name===c.name);
    if(ing) G.ingredients[ing.id]=(G.ingredients[ing.id]||0)+1;
    toast('🌿 Ingredient gathered: '+c.name); }
  questEvent('collect',c.kind); updateHUD();
  setTimeout(()=>{c.taken=false;c.mesh.visible=true;c.light.visible=true;},180000);
}
function collectNearby(r){ for(const c of collectibles)
  if(!c.taken&&c.mesh.position.distanceTo(player.position)<r) takeCollectible(c); }
function liftNearby(){ let best=null,bd=14;
  for(const c of collectibles){ if(c.taken)continue;
    const d=c.mesh.position.distanceTo(player.position); if(d<bd){bd=d;best=c;} }
  if(best){ best.mesh.position.y+=2.4; best.baseY+=0; toast('🪶 Wingardium Leviosa — it floats up… then drifts to you.');
    setTimeout(()=>takeCollectible(best),650); }
  else toast('🪶 Wingardium Leviosa — nothing loose nearby to lift.');
  questEvent('cast','wingardium-leviosa'); }

// duelling a named character (Draco etc.) via dialogue choice / interact
function startDuel(def,model){
  G.duelling={def,model,hp:70+(def.stats?.magic||5)*8,ai:new DuelAI(def),cd:1.2};
  toast('⚔️ Duel! '+def.name+' raises their wand. Cast spells to win — Protego blocks!');
  audio.startMusic&&audio.startMusic('battle');
}
function damageDuelist(s){
  const d=G.duelling; if(!d)return;
  if(d.blocking){ toast(d.def.name+' blocks with Protego!'); d.blocking=false; return; }
  d.hp-=(s.power||14); audio.playHit&&audio.playHit();
  toast(`${s.name} hits ${d.def.name}! (${Math.max(0,Math.round(d.hp))} HP)`,1600);
  if(d.hp<=0){ G.duelsWon++; G.housePoints+=25; G.relationships.add(d.def.id,-4,'duel');
    celebrateTimer=1.6; toast(`🏆 You win the duel against ${d.def.name}! +25 house points.`);
    G.duelling=null; audio.startMusic&&audio.startMusic('castle'); questEvent('duel'); updateHUD(); }
}
function updateDuel(dt,t){
  const d=G.duelling; if(!d||!player)return;
  const dist=d.model.position.distanceTo(player.position);
  const dir=player.position.clone().sub(d.model.position); dir.y=0; dir.normalize();
  d.model.rotation.y=Math.atan2(dir.x,dir.z);
  if(dist>13) d.model.position.add(dir.clone().multiplyScalar(dt*3.4));
  if(dist<5) d.model.position.add(dir.clone().multiplyScalar(-dt*2.6));
  d.cd-=dt;
  if(d.cd<=0){ d.cd=rand(1.5,2.6);
    const act=d.ai.update?d.ai.update(1,{dist,playerCasting:castTimer>0}):'cast';
    if(act==='block'){ d.blocking=true; toast(d.def.name+': Protego!',1300); }
    else { const s=spellById(['expelliarmus','stupefy','diffindo','petrificus-totalus'][Math.floor(rand(0,4))]||'stupefy');
      animateCharacter(d.model,{mode:'cast',speed:0},t,dt);
      fx.cast(s,d.model.position.clone().add(V3(0,1.55,0)),
        player.position.clone().add(V3(0,1.2,0)).sub(d.model.position).normalize(),
        {onHit:pos=>{ if(pos.distanceTo(player.position)<2.4&&G.duelling) hurt(10,s.name); }}); } }
}

// ---------------- interaction & dialogue ----------------
let dialogueOpen=false, panelOpen=false;
function nearestDoor(r=4.5){ let best=null,bd=r;
  for(const d of world.doors||[]){ const dist=d.position.distanceTo(player.position);
    if(dist<bd){bd=dist;best=d;} } return best; }
function nearestInteractable(r=4.5){ let best=null,bd=r;
  for(const d of world.interactables||[]){ const dist=d.position.distanceTo(player.position);
    if(dist<bd){bd=dist;best=d;} } return best; }
function currentInteract(){
  if(!player||!world) return null;
  const npc=npcs.nearestNPC(player.position,4.2);
  if(npc) return {kind:'npc',label:'✋ Talk to '+npc.def.name,npc};
  const door=nearestDoor();
  if(door) return {kind:'door',label:'🚪 '+(door.label||('Enter '+door.name)),door};
  const it=nearestInteractable();
  if(it) return {kind:'item',label:'✋ '+it.name,item:it};
  for(const c of collectibles) if(!c.taken&&c.mesh.position.distanceTo(player.position)<2.6)
    return {kind:'collect',label:'✋ Take '+c.name,collect:c};
  return null;
}
function interact(){
  if(G.mode!=='play'||dialogueOpen||panelOpen) return;
  const cur=currentInteract(); if(!cur) return;
  audio.init();
  if(cur.kind==='npc') talkTo(cur.npc);
  else if(cur.kind==='door'){ audio.playDoor&&audio.playDoor();
    fade(()=>{ player.position.copy(cur.door.target); playerVel.set(0,0,0);
      banner(cur.door.name,''); questEvent('goto',cur.door.id); }); }
  else if(cur.kind==='collect') takeCollectible(cur.collect);
  else useInteractable(cur.item);
}
function useInteractable(it){
  const k=(it.kind||it.id||'').toLowerCase();
  if(k.includes('shop')||k.includes('counter')||k.includes('honeydukes')||k.includes('zonko')||k.includes('broomstick')) openPanel('shop');
  else if(k.includes('potion')||k.includes('cauldron')||k.includes('bench')) openPanel('potions');
  else if(k.includes('bed')) sleep();
  else if(k.includes('broom')) toggleBroom();
  else if(k.includes('quidditch')||k.includes('pitch')) startQuidditch();
  else if(k.includes('chest')){ const n=Math.round(rand(10,30)); G.galleons+=n;
    toast('🎁 Chest opened: +'+n+' galleons!'); audio.playPickup&&audio.playPickup(); updateHUD(); }
  else if(k.includes('board')) openPanel('journal');
  else if(k.includes('ingredient')||k.includes('plant')){ collectNearby(8); }
  else { toast(it.name+' — examined.'); questEvent('examine',it.id); }
  questEvent('examine',it.id);
}
function sleep(){
  fade(()=>{ G.day++; G.timeOfDay=7.5; G.hp=G.hpMax; G.mp=G.mpMax;
    banner('Day '+G.day,'A new morning at Hogwarts'); toast('😴 You sleep soundly and wake restored.');
    updateHUD(); });
}
function talkTo(npc){
  const def=npc.def;
  const dlg=DIALOGUES[def.id];
  const lines=[];
  if(dlg&&dlg.greeting) lines.push({speaker:def.name,text:dlg.greeting[Math.floor(rand(0,dlg.greeting.length))]});
  else if(def.greeting) lines.push({speaker:def.name,text:def.greeting});
  else if(def.lines&&def.lines.length) lines.push({speaker:def.name,text:def.lines[Math.floor(rand(0,def.lines.length))]});
  questEvent('talk',def.id);
  const choices=[];
  if(dlg&&dlg.topics) for(const topic of dlg.topics.slice(0,3))
    choices.push({label:topic.label,run:()=>{ playDialogue(topic.lines||[],()=>{
      if(topic.effect){ if(topic.effect.relationship)G.relationships.add(def.id,topic.effect.relationship,'chat');
        if(topic.effect.housePoints){G.housePoints+=topic.effect.housePoints;updateHUD();} }
      talkChoices(def,npc); }); }});
  choices.push({label:'⚔️ Challenge to a duel',run:()=>{ closeDialogue(); startDuel(def,npc.model); }});
  choices.push({label:'🎁 Give a gift (5 galleons)',run:()=>{ if(G.galleons>=5){G.galleons-=5;
      G.relationships.add(def.id,6,'gift'); toast(def.name+' is delighted. Relationship improved!');}
    else toast('You need 5 galleons for a gift.'); updateHUD(); closeDialogue(); }});
  choices.push({label:'👋 Say goodbye',run:()=>closeDialogue()});
  playDialogue(lines,()=>showChoices(def.name,choices));
}
function talkChoices(def,npc){ talkTo(npc); }
function showChoices(name,choices){
  dialogueOpen=true; $('dialogue').classList.remove('hidden');
  $('dlg-name').textContent=name; $('dlg-text').textContent='What do you say?';
  $('dlg-next').classList.add('hidden');
  const box=$('dlg-choices'); box.innerHTML='';
  for(const c of choices){ const b=document.createElement('button'); b.textContent=c.label;
    b.onclick=()=>{ box.innerHTML=''; c.run(); }; box.appendChild(b); }
}
let dlgQueue=[],dlgDone=null;
function playDialogue(lines,done){
  if(!lines||!lines.length){ done&&done(); return; }
  dialogueOpen=true; dlgQueue=[...lines]; dlgDone=done||null;
  $('dialogue').classList.remove('hidden'); $('dlg-choices').innerHTML='';
  $('dlg-next').classList.remove('hidden'); nextLine();
}
function nextLine(){
  const line=dlgQueue.shift();
  if(!line){ closeDialogue(); const d=dlgDone; dlgDone=null; d&&d(); return; }
  const speaker=CHARACTERS.find(c=>c.name===line.speaker||c.id===line.speaker);
  $('dlg-name').textContent=line.speaker==='player'?(G.charDef?G.charDef.name:'You')
    :(speaker?speaker.name:line.speaker||'');
  typeText($('dlg-text'),line.text||'');
  if(settings.voice&&audio.speak) audio.speak(line.text||'',speaker?speaker.voice:{pitch:1,rate:1});
}
let typeTimer=null;
function typeText(el,text){ clearInterval(typeTimer); let i=0; el.textContent='';
  typeTimer=setInterval(()=>{ i+=2; el.textContent=text.slice(0,i);
    if(i>=text.length)clearInterval(typeTimer); },14); }
$('dlg-next').onclick=()=>nextLine();
function closeDialogue(){ dialogueOpen=false; $('dialogue').classList.add('hidden');
  if(audio.stopSpeaking)audio.stopSpeaking(); }

// ---------------- quests ----------------
function currentQuest(){ return G.playMode==='story'&&G.quests?G.quests.current():null; }
function questTargetPos(q){
  if(!q)return null;
  if(q.type==='talk'){ const npc=npcs&&npcs.list?npcs.list.find(n=>n.def.id===(q.target||q.giver)):null;
    if(npc)return npc.model.position; }
  return placePositions[q.place]||placePositions.courtyard;
}
function updateQuestTracker(){
  const q=currentQuest();
  if(G.playMode!=='story'){ $('quest-title').textContent='🌍 Open World';
    $('quest-obj').textContent='Live your Hogwarts life. Talk, explore, fly, duel, shop.';
    $('quest-dist').textContent=''; if(beacon)beacon.visible=false; return; }
  if(!q){ $('quest-title').textContent='🏆 Story complete';
    $('quest-obj').textContent='You finished the saga. The castle is yours — free roam!';
    $('quest-dist').textContent=''; if(beacon)beacon.visible=false; return; }
  $('quest-title').textContent='📖 '+q.title;
  $('quest-obj').textContent=q.objective||q.description||'';
  const pos=questTargetPos(q);
  if(beacon&&pos){ beacon.visible=true; beacon.position.copy(pos).setY((pos.y||0)); }
}
function questEvent(type,target){
  const q=currentQuest(); if(!q||!player)return;
  let done=false;
  const need=q.count||1;
  q._progress=q._progress||0;
  if(q.type===type){
    if(type==='talk'&&(target===q.target||target===q.giver))done=true;
    else if(type==='cast'&&(!q.target||target===q.target||String(q.target).includes(target)))done=true;
    else if(type==='collect'){ q._progress++; if(q._progress>=need)done=true;
      else toast(`Collected ${q._progress}/${need}`); }
    else if(type==='goto'||type==='examine'||type==='stealth')done=true;
    else if(type==='duel'||type==='fly'||type==='brew'||type==='quidditch')done=true;
  }
  if(done) completeQuest(q);
}
function completeQuest(q){
  const r=q.reward||{};
  if(r.galleons)G.galleons+=r.galleons;
  if(r.housePoints)G.housePoints+=r.housePoints;
  if(r.item)G.inventory[r.item]=(G.inventory[r.item]||0)+1;
  celebrateTimer=1.8; audio.playQuest&&audio.playQuest();
  toast(`✅ Quest complete: ${q.title}${r.galleons?' · +'+r.galleons+' galleons':''}${r.housePoints?' · +'+r.housePoints+' house points':''}`,4200);
  if(r.spell) learnSpell(r.spell);
  G.quests.completeCurrent();
  updateHUD(); updateQuestTracker();
  const next=G.quests.current();
  if(next&&next.dialogue&&next.dialogue.length)
    setTimeout(()=>playDialogue(next.dialogue,()=>toast('New quest: '+next.title)),700);
  else if(next) toast('New quest: '+next.title);
  else { banner('THE END','…and the castle is yours'); G.housePoints+=100; updateHUD(); }
}
function checkQuestProximity(){
  const q=currentQuest(); if(!q||!player)return;
  const pos=questTargetPos(q); if(!pos)return;
  const d=player.position.distanceTo(pos);
  $('quest-dist').textContent=d>6?('Follow the golden beacon · '+Math.round(d)+' m'):'You are here.';
  if((q.type==='goto'||q.type==='stealth'||q.type==='examine')&&d<7){
    if(q.type==='stealth'&&!(G.timeOfDay<6||G.timeOfDay>19)&&performance.now()>invisibleUntil){
      $('quest-dist').textContent='Wait for night, or use Disillusionment.'; return; }
    questEvent(q.type,q.place);
  }
}

// ---------------- quidditch ----------------
function startQuidditch(){
  if(G.quidditch){ toast('A match is already on! Catch the Snitch!'); return; }
  const center=placePositions.quidditch||V3(-140,0,-60);
  fade(()=>{ player.position.copy(center).add(V3(0,14,0)); G.flying=true; heading=0;
    G.quidditch=new QuidditchMatch(scene,center,{hoops:[
      center.clone().add(V3(-52,16,-8)),center.clone().add(V3(-52,20,0)),center.clone().add(V3(-52,16,8)),
      center.clone().add(V3(52,16,-8)),center.clone().add(V3(52,20,0)),center.clone().add(V3(52,16,8))]});
    G.quidditch.start('seeker');
    banner('QUIDDITCH','You are Seeker — catch the Golden Snitch!');
    audio.startMusic&&audio.startMusic('quidditch'); });
}
function updateQuidditch(dt){
  if(!G.quidditch||!player)return;
  const events=G.quidditch.update(dt,player.position,playerVel)||[];
  for(const ev of events){ toast('🏟️ '+ev,3600);
    if(/snitch|caught|win/i.test(ev)){ G.housePoints+=50; G.galleons+=25;
      toast('🏆 Snitch caught! +50 house points, +25 galleons.',4600);
      celebrateTimer=2; G.quidditch=null; audio.startMusic&&audio.startMusic('castle');
      questEvent('quidditch'); updateHUD(); break; }
    if(/bludger/i.test(ev)) hurt(6,'a Bludger'); }
}

// ---------------- panels ----------------
const PANEL_TABS=[['pause','☰ Menu'],['inventory','🎒 Inventory'],['shop','🛍️ Shop'],
  ['potions','🧪 Potions'],['journal','📖 Journal'],['map','🗺️ Map'],['people','💛 People']];
function openPanel(kind){
  if(G.mode!=='play')return;
  panelOpen=true; show('panel-screen');
  const tabs=$('panel-tabs'); tabs.innerHTML='';
  for(const [id,label] of PANEL_TABS){ const b=document.createElement('button');
    b.className='tab'+(id===kind?' selected':''); b.textContent=label;
    b.onclick=()=>openPanel(id); tabs.appendChild(b); }
  const body=$('panel-body'); body.innerHTML='';
  $('panel-title').textContent=PANEL_TABS.find(t=>t[0]===kind)[1];
  if(kind==='pause') panelPause(body);
  else if(kind==='inventory') panelInventory(body);
  else if(kind==='shop') panelShop(body);
  else if(kind==='potions') panelPotions(body);
  else if(kind==='journal') panelJournal(body);
  else if(kind==='map') panelMap(body);
  else if(kind==='people') panelPeople(body);
}
function closePanel(){ panelOpen=false; show(null); }
$('panel-close').onclick=closePanel;
function el(html){ const d=document.createElement('div'); d.innerHTML=html; return d; }
function panelPause(body){
  body.appendChild(el(`<p><b>${G.charDef.name}</b> · ${HOUSES[G.house].name} · Day ${G.day} ·
    ${formatMoney(G.galleons)} · 🏆 ${G.housePoints} house points<br>
    🃏 ${G.cards} frog cards · ⚔️ ${G.duelsWon} duels won</p>`));
  const row=el('<div class="row"></div>');
  for(let slot=1;slot<=3;slot++){ const b=document.createElement('button');
    b.className='mbtn small gold'; b.textContent='💾 Save slot '+slot;
    b.onclick=()=>{ saveGame(slot,snapshot()); toast('Saved to slot '+slot+'.'); }; row.appendChild(b); }
  const q=document.createElement('button'); q.className='mbtn small'; q.textContent='🏰 Main Menu';
  q.onclick=()=>{ closePanel(); $('hud').classList.add('hidden'); G.mode='menu'; show('menu');
    audio.startMusic&&audio.startMusic('menu'); };
  row.appendChild(q); body.appendChild(row);
  body.appendChild(el(`<p class="hint">WASD move · Shift run · Space jump · Click/F cast · 1–6 spells ·
    E talk/use · B broom · C stealth · M map · I inventory · J journal</p>`));
}
function panelInventory(body){
  const items=Object.entries(G.inventory);
  const ings=Object.entries(G.ingredients);
  const pots=Object.entries(G.potions);
  if(!items.length&&!ings.length&&!pots.length)
    body.appendChild(el('<p class="hint">Your bag is empty. Shop in Hogsmeade, gather ingredients in the forest and greenhouses.</p>'));
  const grid=el('<div class="grid"></div>');
  for(const [id,n] of items){ const it=SHOP_ITEMS.find(s=>s.id===id);
    grid.appendChild(el(`<div class="item"><h4>${it?it.name:id} ×${n}</h4><p>${it?it.description:''}</p></div>`)); }
  for(const [id,n] of ings){ const ing=INGREDIENTS.find(s=>s.id===id);
    grid.appendChild(el(`<div class="item"><h4>🌿 ${ing?ing.name:id} ×${n}</h4><p>Potion ingredient.</p></div>`)); }
  for(const [id,n] of pots){ const p=POTIONS.find(s=>s.id===id);
    const d=el(`<div class="item"><h4>🧪 ${p?p.name:id} ×${n}</h4><p>${p?p.description:''}</p></div>`);
    const b=document.createElement('button'); b.className='mbtn small gold'; b.textContent='Drink';
    b.onclick=()=>drinkPotion(id); d.appendChild(b); grid.appendChild(d); }
  body.appendChild(grid);
  body.appendChild(el(`<h3>Known spells</h3><p>${G.spells.map(id=>spellById(id).name).join(' · ')}</p>`));
}
function drinkPotion(id){
  if(!G.potions[id])return; G.potions[id]--; if(!G.potions[id])delete G.potions[id];
  const p=POTIONS.find(x=>x.id===id);
  if(/wiggenweld|heal/i.test(id)){ G.hp=G.hpMax; toast('💚 Fully healed!'); }
  else if(/felix/i.test(id)){ G.galleons+=30; G.housePoints+=15; toast('🍀 Felix Felicis! Luck pours in: +30 galleons, +15 points.'); }
  else if(/invisib/i.test(id)){ invisibleUntil=performance.now()+60000; toast('👻 You vanish from sight for a minute.'); }
  else if(/strength|pepper/i.test(id)){ G.mp=G.mpMax; toast('⚡ Magic fully restored!'); }
  else toast('🧪 You drink the '+(p?p.name:id)+'. '+(p?p.effect||'':''));
  audio.playPickup&&audio.playPickup(); updateHUD(); openPanel('inventory');
}
function panelShop(body){
  body.appendChild(el(`<p>Your purse: <b>${formatMoney(G.galleons)}</b>. Honeydukes, Zonko's and the broom shop share this counter in Hogsmeade.</p>`));
  const grid=el('<div class="grid"></div>');
  for(const it of SHOP_ITEMS){
    const d=el(`<div class="item"><h4>${it.name}</h4><p>${it.description||''}</p>
      <p><b>${formatMoney(it.price)}</b>${G.inventory[it.id]?' · owned ×'+G.inventory[it.id]:''}</p></div>`);
    const b=document.createElement('button'); b.className='mbtn small gold'; b.textContent='Buy';
    b.disabled=G.galleons<it.price;
    b.onclick=()=>{ if(G.galleons<it.price)return; G.galleons-=it.price;
      G.inventory[it.id]=(G.inventory[it.id]||0)+1;
      if(it.kind==='broom')toast('🧹 '+it.name+'! Press B anywhere to fly.');
      else if(it.kind==='sweet'){ G.hp=clamp(G.hp+15,0,G.hpMax); toast('🍬 Delicious. +15 health.'); }
      else toast('Bought '+it.name+'.');
      audio.playPickup&&audio.playPickup(); updateHUD(); openPanel('shop'); };
    d.appendChild(b); grid.appendChild(d);
  }
  body.appendChild(grid);
}
function panelPotions(body){
  body.appendChild(el('<p>Gather ingredients in the Forbidden Forest and greenhouses, then brew. Professor Snape is watching.</p>'));
  const grid=el('<div class="grid"></div>');
  for(const p of POTIONS){
    const res=brewPotion(p.id,G.ingredients);
    const need=(p.ingredients||[]).map(id=>{ const ing=INGREDIENTS.find(i=>i.id===id);
      return `${ing?ing.name:id} (${G.ingredients[id]||0})`; }).join(', ');
    const d=el(`<div class="item"><h4>🧪 ${p.name}</h4><p>${p.description||''}</p><p>Needs: ${need}</p>
      ${res.ok?'':'<p style="color:#ff9d8a">Missing: '+(res.missing||[]).join(', ')+'</p>'}</div>`);
    const b=document.createElement('button'); b.className='mbtn small gold'; b.textContent='Brew';
    b.disabled=!res.ok;
    b.onclick=()=>{ for(const id of p.ingredients){ G.ingredients[id]--;
        if(G.ingredients[id]<=0)delete G.ingredients[id]; }
      G.potions[p.id]=(G.potions[p.id]||0)+1; G.housePoints+=5;
      toast('🧪 Brewed '+p.name+'! +5 house points.'); audio.playQuest&&audio.playQuest();
      questEvent('brew',p.id); updateHUD(); openPanel('potions'); };
    d.appendChild(b); grid.appendChild(d);
  }
  body.appendChild(grid);
}
function panelJournal(body){
  const q=currentQuest();
  if(G.playMode==='story'&&q) body.appendChild(el(`<div class="item"><h4>📖 ${q.title}</h4>
    <p>${q.description||''}</p><p><b>Objective:</b> ${q.objective||''}</p></div>`));
  else body.appendChild(el('<p class="hint">Open World — no forced quests. Side quests below are always available.</p>'));
  body.appendChild(el('<h3>Side quests</h3>'));
  const grid=el('<div class="grid"></div>');
  for(const s of SIDE_QUESTS){
    const done=G.sideDone.has(s.id);
    const d=el(`<div class="item"><h4>${done?'✅':'⭐'} ${s.title}</h4><p>${s.objective||s.description||''}</p>
      <p>Reward: ${s.reward?.galleons||0} galleons · ${s.reward?.housePoints||0} points</p></div>`);
    if(!done){ const b=document.createElement('button'); b.className='mbtn small gold';
      b.textContent='Track & go';
      b.onclick=()=>{ closePanel(); const pos=placePositions[s.place]||placePositions.courtyard;
        if(beacon){beacon.visible=true;beacon.position.copy(pos);}
        toast('⭐ Side quest: '+s.title+' — follow the golden beacon. Talk to people there; rewards claim on arrival.');
        s._tracked=true; trackedSide=s; };
      d.appendChild(b); }
    grid.appendChild(d);
  }
  body.appendChild(grid);
}
let trackedSide=null;
function checkSideQuest(){
  if(!trackedSide||!player)return;
  const pos=placePositions[trackedSide.place]||placePositions.courtyard;
  if(player.position.distanceTo(pos)<8){
    const s=trackedSide; trackedSide=null; G.sideDone.add(s.id);
    if(s.reward?.galleons)G.galleons+=s.reward.galleons;
    if(s.reward?.housePoints)G.housePoints+=s.reward.housePoints;
    if(s.reward?.spell)learnSpell(s.reward.spell);
    toast('✅ Side quest complete: '+s.title,4200); audio.playQuest&&audio.playQuest();
    updateHUD(); updateQuestTracker();
  }
}
function panelMap(body){
  body.appendChild(el('<p class="hint">“I solemnly swear that I am up to no good.” Footprints show everyone in the castle.</p>'));
  const c=document.createElement('canvas'); c.width=640; c.height=640; body.appendChild(c);
  drawMap(c.getContext('2d'),640,true);
}
function panelPeople(body){
  const all=G.relationships.all?G.relationships.all():[];
  const rows=Array.isArray(all)?all:Object.entries(all).map(([id,value])=>({id,value}));
  if(!rows.length) body.appendChild(el('<p class="hint">Talk to people, give gifts, help with quests — relationships grow here.</p>'));
  for(const r of rows){ const def=CHARACTERS.find(c=>c.id===r.id);
    body.appendChild(el(`<div class="rel-row"><span>${def?def.name:r.id}</span>
      <b>${r.label||''} ${r.value>0?'+':''}${r.value}</b></div>`)); }
  body.appendChild(el('<h3>House points</h3>'));
  for(const [id,h] of Object.entries(HOUSES)){ if(id==='none')continue;
    const pts=id===G.house?G.housePoints:Math.round(80+((id.charCodeAt(0)*37)%160));
    body.appendChild(el(`<div class="rel-row"><span>${h.name}${id===G.house?' (you)':''}</span><b>${pts}</b></div>`));
  }
}
function drawMap(ctx,size,full=false){
  ctx.clearRect(0,0,size,size);
  ctx.fillStyle=full?'#e9d9ae':'rgba(20,26,16,0.9)'; ctx.fillRect(0,0,size,size);
  const range=full?470:190;
  const cx=full?0:(player?player.position.x:0), cz=full?0:(player?player.position.z:0);
  const px=(x,z)=>[size/2+(x-cx)/range*size/2, size/2+(z-cz)/range*size/2];
  ctx.strokeStyle=full?'#8a6d2f':'rgba(201,162,39,.5)'; ctx.lineWidth=full?3:1.5;
  for(const z of world?.zones||[]){ const [x,y]=px(z.center.x,z.center.z);
    if(x<0||y<0||x>size||y>size)continue;
    ctx.beginPath(); ctx.arc(x,y,full?7:3.5,0,7); ctx.stroke();
    if(full){ ctx.fillStyle='#4a3410'; ctx.font='15px Georgia'; ctx.textAlign='center';
      ctx.fillText(z.name,x,y-12); } }
  // NPC footprints
  if(npcs&&npcs.list) for(const n of npcs.list){ const [x,y]=px(n.model.position.x,n.model.position.z);
    if(x<0||y<0||x>size||y>size)continue;
    ctx.fillStyle=full?'#7a4a12':'#e8c766'; ctx.beginPath(); ctx.arc(x,y,full?4:2.4,0,7); ctx.fill();
    if(full){ ctx.font='12px Georgia'; ctx.fillText(n.def.name.split(' ')[0],x,y+16); } }
  if(player){ const [x,y]=px(player.position.x,player.position.z);
    ctx.save(); ctx.translate(x,y); ctx.rotate(Math.atan2(Math.sin(heading),-Math.cos(heading))+Math.PI);
    ctx.fillStyle='#b31b1b'; ctx.beginPath(); ctx.moveTo(0,-9); ctx.lineTo(6,7); ctx.lineTo(-6,7);
    ctx.closePath(); ctx.fill(); ctx.restore(); }
  if(!full){ ctx.fillStyle='#ffe9a8'; ctx.font='bold 13px Georgia'; ctx.textAlign='center';
    ctx.fillText('N',size/2,16); }
}

// ---------------- HUD / environment ----------------
function updateHUD(){
  $('hp-fill').style.width=clamp(G.hp/G.hpMax*100,0,100)+'%';
  $('mp-fill').style.width=clamp(G.mp/G.mpMax*100,0,100)+'%';
  $('hp-num').textContent=Math.ceil(G.hp)+'/'+G.hpMax;
  $('mp-num').textContent=Math.ceil(G.mp)+'/'+G.mpMax;
  $('galleons').textContent=Math.floor(G.galleons);
  $('housepoints').textContent=G.housePoints;
}
const WEATHERS=['clear','clear','clear','rain','fog','snow'];
function updateEnvironment(dt){
  if(G.mode==='play'){ G.timeOfDay+=dt*(24/720); // full day = 12 minutes
    if(G.timeOfDay>=24){G.timeOfDay-=24;G.day++;}
    G.weatherTimer-=dt;
    if(G.weatherTimer<=0){ G.weatherTimer=rand(180,420);
      G.weather=WEATHERS[Math.floor(rand(0,WEATHERS.length))];
      toast('🌦️ Weather turns: '+G.weather+'.',2200); } }
  const h=G.timeOfDay;
  const dayFactor=clamp(Math.sin((h-6)/12*Math.PI),0,1);
  const dusk=clamp(1-Math.abs(h-18.6)/1.6,0,1)+clamp(1-Math.abs(h-6.2)/1.4,0,1);
  const sky=new THREE.Color().setHSL(0.58,0.55,lerp(0.045,0.62,dayFactor));
  if(dusk>0.25) sky.lerp(new THREE.Color(0xe07a3a),dusk*0.45);
  if(G.weather==='rain'||G.weather==='fog') sky.lerp(new THREE.Color(0x5a6672),0.55);
  scene.background.copy(sky);
  scene.fog.color.copy(sky);
  scene.fog.near=G.weather==='fog'?18:G.weather==='rain'?45:95;
  scene.fog.far=G.weather==='fog'?130:G.weather==='rain'?240:460;
  sun.intensity=2.3*dayFactor*(G.weather==='clear'?1:0.45);
  const sa=(h-6)/12*Math.PI;
  sun.position.set(Math.cos(sa)*160,Math.max(8,Math.sin(sa)*170),70);
  if(player){ sun.position.add(player.position); sun.target.position.copy(player.position); }
  moon.intensity=0.55*(1-dayFactor);
  moon.position.set(-70,120,-50); if(player)moon.position.add(player.position);
  hemi.intensity=lerp(0.32,0.9,dayFactor);
  stars.material.opacity=clamp(1-dayFactor*1.6,0,1)*0.95;
  stars.position.copy(camera.position);
  if(world) world.update(dt,performance.now()/1000,{dayFactor,weather:G.weather,timeOfDay:h});
  const hh=Math.floor(h), mm=Math.floor((h-hh)*60);
  $('clock').textContent=(dayFactor>0.25?'☀️':'🌙')+' '+String(hh).padStart(2,'0')+':'+String(mm).padStart(2,'0')+' · Day '+G.day;
  $('weather').textContent=G.weather[0].toUpperCase()+G.weather.slice(1);
  // prefects at night: caught roaming corridors
  if(G.mode==='play'&&player&&(h<5.5||h>22)&&G.zone&&(G.zone.id==='corridor'||G.zone.id==='library')
     &&performance.now()>invisibleUntil&&!G.stealth&&Math.random()<dt*0.02){
    G.housePoints=Math.max(0,G.housePoints-10);
    toast('🦉 Filch catches you out of bed! -10 house points. Use stealth (C) or Disillusionment.',4200);
    updateHUD(); }
}
let zoneCheck=0;
function updateZone(dt){
  zoneCheck-=dt; if(zoneCheck>0||!player||!world)return; zoneCheck=0.6;
  let best=null,bd=1e9;
  for(const z of world.zones||[]){ const d=player.position.distanceTo(z.center);
    if(d<(z.radius||26)&&d<bd){bd=d;best=z;} }
  if(best&&(!G.zone||G.zone.id!==best.id)){ G.zone=best;
    banner(best.name,best.sub||'');
    audio.startAmbience&&audio.startAmbience(best.id);
    if(best.id==='forest')audio.startMusic&&audio.startMusic('forest');
    else if(!G.duelling&&!G.quidditch)audio.startMusic&&audio.startMusic('castle');
    questEvent('goto',best.id);
  }
}

// ---------------- main loop ----------------
let last=performance.now(), hudTimer=0, mapTimer=0;
function loop(now){
  requestAnimationFrame(loop);
  const dt=Math.min(0.05,(now-last)/1000); last=now;
  const t=now/1000;
  if(!world){ buildAll(); } // menu backdrop castle
  if(G.mode==='play'&&!panelOpen){
    updatePlayer(dt,t);
    if(npcs)npcs.update(dt,t,{dayFactor:clamp(Math.sin((G.timeOfDay-6)/12*Math.PI),0,1),timeOfDay:G.timeOfDay},player.position);
    updateEnemies(dt,t); updateDuel(dt,t); updateQuidditch(dt);
    checkQuestProximity(); checkSideQuest(); updateZone(dt);
    const cur=currentInteract();
    const box=$('interact');
    if(cur&&!dialogueOpen){ box.textContent=isTouch?cur.label.replace('✋','✋ Tap ✋'):cur.label+'  [E]';
      box.classList.remove('hidden'); } else box.classList.add('hidden');
    if(bubble){ bubble.position.copy(player.position).add(V3(0,1.2,0));
      bubble.visible=performance.now()<shieldUntil; }
    for(const c of collectibles) if(!c.taken){
      c.mesh.rotation.y+=dt*2.4; c.mesh.position.y=c.baseY+Math.sin(t*2.6+c.baseY)*0.16; }
    if(beacon&&beacon.visible) beacon.rotation.y+=dt*1.4;
    hudTimer-=dt; if(hudTimer<=0){ hudTimer=0.25; updateHUD(); }
    mapTimer-=dt; if(mapTimer<=0){ mapTimer=0.4;
      drawMap($('minimap').getContext('2d'),132,false); }
  } else if(npcs&&G.mode!=='play'){
    npcs.update(dt,t,{dayFactor:0.8,timeOfDay:10},V3(0,0,55));
  }
  if(fx)fx.update(dt);
  updateEnvironment(dt);
  updateCamera(dt,t);
  renderer.render(scene,camera);
}
applyQuality(); onResize(); show('menu');
requestAnimationFrame(loop);
// expose for automated tests
window.__hogwarts={G,scene,camera,renderer,get world(){return world},get player(){return player},
  beginGame,castSelected,interact,openPanel,spellById,CHARACTERS};

// automated browser test: ?autotest=1 starts story mode, casts, moves, reports in title
if (new URLSearchParams(location.search).has('autotest')) { settings.quality='low'; applyQuality();
  setTimeout(() => {
    try {
      beginGame(CHARACTERS.find(c=>c.id==='harry'));
      setTimeout(() => {
        closeDialogue(); const before = player.position.clone();
        keys.KeyW = true; keys.ShiftLeft = true;
        setTimeout(() => {
          keys.KeyW = false; keys.ShiftLeft = false; castSelected(); openPanel('journal'); closePanel();
          const moved = player.position.distanceTo(before);
          const q = currentQuest();
          document.title = 'AUTOTEST mode='+G.mode+' moved='+moved.toFixed(1)+
            ' quest='+(q?q.id:'none')+' npcs='+(npcs&&npcs.list?npcs.list.length:0)+
            ' zones='+(world.zones||[]).length+' doors='+(world.doors||[]).length;
          window.__autotest = document.title;
        }, 3200);
      }, 900);
    } catch (e) { document.title = 'AUTOTEST ERROR ' + e.message; }
  }, 400);
}
