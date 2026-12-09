"use strict";

const byId=id=>document.getElementById(id);
const hud=Object.fromEntries(['time','speed','accel','sector','progress','notice'].map(id=>[id,byId(id)]));
const pressed=new Set();
const step=1/120;
const maxSpeed=32;
const accelerationFormat=new Intl.NumberFormat('it-IT',{maximumFractionDigits:1,minimumFractionDigits:1,signDisplay:'exceptZero'});
let mode='loading', view, previous=0, accumulator=0, gauge=0;
let race, record=null, audio, gain, filter;
const recordKey='aurix-nini:bosco:v3';
function readRecord() {
  try {
    const saved=Number(localStorage.getItem(recordKey));
    if(Number.isFinite(saved) && saved>=courseLength/maxSpeed && saved<=courseLength/5)return saved;
  } catch {}
  return null;
}
record=readRecord();
function resetRace() {
  race={distance:0,x:0,sideSpeed:0,velocity:0,time:0,hasSteered:false,contact:false,splits:[],...resetMotion()};
  accumulator=0;pressed.clear();
}
function formatTime(seconds) {
  const ticks=Math.floor(seconds*100+.000001);
  return [Math.floor(ticks/6000),Math.floor(ticks/100)%60,ticks%100].map(n=>String(n).padStart(2,'0')).join(':').replace(/:(\d{2})$/,'.$1');
}
function soundOn() {
  try {
    if(!audio) {
      audio=new AudioContext();
      const buffer=audio.createBuffer(1,audio.sampleRate,audio.sampleRate);
      const samples=buffer.getChannelData(0);
      for(let i=0;i<samples.length;i++)samples[i]=Math.random()*2-1;
      const source=audio.createBufferSource();source.buffer=buffer;source.loop=true;
      filter=audio.createBiquadFilter();filter.type='lowpass';
      gain=audio.createGain();gain.gain.value=0;
      source.connect(filter).connect(gain).connect(audio.destination);source.start();
    }
    audio.resume().catch(()=>{});
  } catch {}
}
function soundUpdate() {
  if(!gain)return;
  const braking=mode==='finished' && race.velocity>0 && !document.hidden;
  if(mode!=='running' && !braking) {
    gain.gain.cancelScheduledValues(audio.currentTime);
    gain.gain.value=0;
    audio.suspend().catch(()=>{});
    return;
  }
  const pace=race.velocity/maxSpeed;
  const volume=(braking?.075:race.contact?.14:.025+.060*pace*pace+.045*race.slip)*pace;
  gain.gain.setTargetAtTime(volume,audio.currentTime,.06);
  filter.frequency.setTargetAtTime(braking?2700:race.contact?3900:650+1350*race.slip+2450*pace*pace,audio.currentTime,.06);
}
function cancelletto() {
  view.resetWorldQuality();
  resetRace();mode='ready';byId('start').hidden=false;
  byId('hud').hidden=true;byId('dialog').hidden=true;byId('go').disabled=false;
  byId('goLabel').textContent='Spingi il bob';
  byId('hud').inert=false;byId('go').focus({preventScroll:true});
  soundUpdate();view.draw(race);
}
function launch() {
  if(mode!=='ready')return;
  const outsideBand=Math.max(0,.64-gauge,gauge-.82);
  race.velocity=10-4*clamp(outsideBand/.4,0,1);
  mode='running';accumulator=0;
  byId('start').hidden=true;byId('hud').hidden=false;byId('go').blur();updateHud();soundOn();
  previous=performance.now();
}
function modal(title,message,action) {
  byId('heading').textContent=title;byId('result').textContent=message;
  byId('hud').inert=true;
  byId('primary').textContent=action;byId('dialog').hidden=false;
  byId('restart').hidden=mode==='finished';byId('primary').focus();
  pressed.clear();soundUpdate();
}
function pauseRace() {
  if(mode!=='running')return;
  mode='paused';modal('In pausa','Aurix e Nini ti aspettano.','Riprendi');
}
function resume() {
  if(mode==='finished'){cancelletto();return;}
  if(mode!=='paused')return;
  mode='running';byId('dialog').hidden=true;byId('hud').inert=false;accumulator=0;soundOn();
  previous=performance.now();
}
function resultText(run) {
  return 'Tempo '+formatTime(run.time)+'\nRecord '+formatTime(record)+'\nIntermedi '+run.splits.map(formatTime).join(' · ');
}
window.addEventListener('storage',event=>{
  if(event.key!==recordKey)return;
  const best=readRecord();
  if(best===null)return;
  record=Math.min(record??Infinity,best);
  if(mode==='finished')byId('result').textContent=resultText(race);
});
function finish() {
  mode='finished';
  const completed=race;
  const previousBest=Math.min(record??Infinity,readRecord()??Infinity);
  record=Math.min(previousBest,completed.time);
  const title=previousBest===Infinity?'Prima discesa completata!':completed.time<previousBest?'Nuovo record!':'Al traguardo!';
  function saveBest() {
    const stored=readRecord();
    record=Math.min(record,stored??Infinity,completed.time);
    if(stored!==record) {
      try{localStorage.setItem(recordKey,String(record));}catch{}
    }
    if(mode==='finished' && race===completed)byId('result').textContent=resultText(completed);
  }
  modal(title,resultText(completed),'Nuova discesa');
  if(navigator.locks)navigator.locks.request(recordKey,saveBest).catch(saveBest);
  else saveBest();
}
function advance(dt) {
  const right=pressed.has('ArrowRight')||pressed.has('KeyD');
  const left=pressed.has('ArrowLeft')||pressed.has('KeyA');
  moveSled(race,Number(right)-Number(left),dt);
  if(left!==right)race.hasSteered=true;
  const remaining=courseLength-race.distance;
  const actual=Math.min(dt,remaining/race.velocity);
  race.distance+=race.velocity*actual;race.time+=actual;
  recordRunners(race);
  const marker=420*(race.splits.length+1);
  if(race.splits.length<2 && race.distance>=marker)race.splits.push(race.time-(race.distance-marker)/race.velocity);
  if(actual<dt || race.distance>=courseLength)finish();
}
function updateHud() {
  hud.time.textContent=formatTime(race.time);
  const speed=String(Math.round(race.velocity*3.6));
  if(hud.speed.textContent!==speed)hud.speed.textContent=speed;
  const accel=accelerationFormat.format(race.acceleration)+' m/s²';
  const trend=race.acceleration>.12?'↑ ':race.acceleration<-.12?'↓ ':'';
  if(hud.accel.textContent!==trend+accel)hud.accel.textContent=trend+accel;
  const sector=['Prima curva','Curva del ponte','Parabolica finale'][race.splits.length];
  if(hud.sector.textContent!==sector)hud.sector.textContent=sector;
  hud.progress.value=race.distance;
  const notice=mode==='running'?(race.contact?(race.hasSteered?'Sponda!':'Sponda!  ← →  Sterza') : (!race.hasSteered || race.time<4)?'←  →   Sterza sul ghiaccio':''):'';
  if(hud.notice.textContent!==notice)hud.notice.textContent=notice;
}
function frame(now) {
  const elapsed=Math.max(0,Math.min(.2,(now-previous)/1000));
  previous=now;
  if(mode==='ready'){
    gauge=(1+Math.sin(now*.004))*.5;byId('needle').style.left=(100*gauge)+'%';
  } else if(mode==='running'){
    view.observeFrame(elapsed);
    accumulator+=elapsed;
    while(accumulator>=step && mode==='running'){accumulator-=step;advance(step);}
    view.draw(race);updateHud();soundUpdate();
  } else if(mode==='finished' && race.velocity>0 && !document.hidden){
    accumulator+=elapsed;
    while(accumulator>=step && race.velocity>0){accumulator-=step;brakeAfterLine(race,step);}
    view.draw(race);updateHud();soundUpdate();
  }
  requestAnimationFrame(frame);
}
document.addEventListener('keydown',e=>{
  if(!['Space','Enter','Escape','ArrowLeft','ArrowRight','KeyA','KeyD'].includes(e.code))return;
  if(e.code==='Enter' && e.repeat && e.target===byId('go')){
    e.preventDefault();
    return;
  }
  if(e.code==='Space' && mode==='ready'){
    e.preventDefault();
    if(!e.repeat)launch();
    return;
  }
  if((e.code==='Enter'||e.code==='Space') && e.target instanceof HTMLButtonElement)return;
  e.preventDefault();pressed.add(e.code);if(e.repeat)return;
  if(e.code==='Escape'){if(mode==='paused')resume();else pauseRace();}
  if(e.code==='Enter' && (mode==='finished'||mode==='paused'))resume();
});
document.addEventListener('keyup',e=>pressed.delete(e.code));
window.addEventListener('blur',pauseRace);
document.addEventListener('visibilitychange',()=>{
  if(document.hidden) {
    pauseRace();
    if(mode==='finished')soundUpdate();
  } else if(mode==='finished' && race.velocity>0) {
    previous=performance.now();
    soundOn();
  }
});
byId('go').onclick=launch;byId('pause').onclick=pauseRace;
byId('primary').onclick=resume;byId('restart').onclick=cancelletto;
async function startGame() {
  let art;
  try {
    const names=['alpi','equipaggio','nini-vento','aurix-vento','larice','ghiaccio','neve','abeti','rocce','rifugio','tribuna','ponte','arco'];
    art=Object.fromEntries(await Promise.all(names.map(async name=>[name,await loadArt(name)])));
  } catch(error) {
    byId('goLabel').textContent='Immagini non caricate. Ricarica la pagina.';
    console.error(error);
    return;
  }
  view=new TrackView(byId('pista'),art);
  view.resize();cancelletto();
  window.addEventListener('resize',()=>{view.resize();view.draw(race);});
  requestAnimationFrame(frame);
}
startGame().catch(error=>{
  byId('go').disabled=true;
  byId('goLabel').textContent='Impossibile avviare la pista. Ricarica la pagina.';
  console.error(error);
});
