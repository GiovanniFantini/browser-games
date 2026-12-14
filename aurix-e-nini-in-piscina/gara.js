const turnDuration = .64
const $ = selector => document.querySelector(selector)
const recordKey = 'aurix.piscina.25.v1'
let best = Infinity
try {
  const saved = Number(localStorage.getItem(recordKey))
  if (saved > 0) best = saved
} catch {}

let audio
function sound(type) {
  if (!audio || audio.state !== 'running') return
  const t = audio.currentTime
  const gain = audio.createGain()
  const voice = audio.createOscillator()
  const notes = { splash:[170,68,46], cat:[510,870,420], finish:[520,660,1040] }[type]
  const duration = type === 'splash' ? .14 : .48
  voice.frequency.setValueAtTime(notes[0],t)
  voice.frequency.exponentialRampToValueAtTime(notes[1],t+duration*.35)
  voice.frequency.exponentialRampToValueAtTime(notes[2],t+duration)
  gain.gain.setValueAtTime(.001,t)
  gain.gain.linearRampToValueAtTime(.085,t+.02)
  gain.gain.exponentialRampToValueAtTime(.001,t+duration)
  voice.connect(gain).connect(audio.destination)
  voice.start(t)
  voice.stop(t+duration)
}

function clock(seconds) {
  const ticks = Math.floor(seconds*100+1e-7)
  const pad = n => String(n).padStart(2,'0')
  return pad(Math.floor(ticks/6000))+':'+pad(Math.floor(ticks/100)%60)+'.'+pad(ticks%100)
}

const goalKey = 'aurix.piscina.stelle.v1'
let stars = 0
try { stars = Number(localStorage.getItem(goalKey)) & 7 } catch {}
const goals = ['Completa 25 m','4 di fila','8 perfette']
function medals(mask) {
  document.querySelectorAll('#medals span').forEach((el,i)=>{
    el.classList.toggle('won',!!(mask & (1<<i)))
    el.textContent = (mask & (1<<i) ? '★ ' : '☆ ')+goals[i]
  })
}
function chime(notes) {
  if (!audio || audio.state !== 'running') return
  notes.forEach((hz,i)=>{
    const tone = audio.createOscillator(), vol = audio.createGain()
    const t = audio.currentTime+.105*i
    tone.frequency.value = hz
    vol.gain.setValueAtTime(.001,t)
    vol.gain.linearRampToValueAtTime(.065,t+.012)
    vol.gain.exponentialRampToValueAtTime(.001,t+.31)
    tone.connect(vol).connect(audio.destination)
    tone.start(t)
    tone.stop(t+.32)
  })
}
function signal(text,kind) {
  const cue = $('#cue')
  cue.textContent = text
  cue.dataset.kind = kind
  race.until = race.time + (race.free ? .48 : .62)
}
let race
function reset() {
  race = {state:'ready', time:0, elapsed:0, x:0, v:0, board:-1.64, drift:0,
    streak:0,longest:0,perfect:0,hits:0,boosts:0,boost:0,until:0,
    free:false, pending:false, phase:0, used:-1, arm:0, cycle:0, pace:0, glide:0, touch:null, kickPower:0, kick:0, pull:0, swing:0, turn:0}
  $('aside').hidden = false
  $('h1').textContent = 'Aurix e Nini in piscina'
  $('#message').textContent = 'Spazio o tocco sulla barra. Punta al centro dorato!'
  $('#detail').textContent = '4 di fila su corallo o oro per lo scatto di Nina'+(best<Infinity ? ' · Record '+clock(best) : '')
  medals(stars)
  $('#medals').hidden = false
  $('#restart').textContent = 'Ricomincia'
  $('#cue').hidden = $('#series').hidden = true
  $('#restart').hidden = $('#resume').hidden = true
  $('#pause').hidden = true
  $('#change').hidden = $('#stroke').hidden = false
}
reset()

function pause() {
  const r = race
  if (r.state !== 'running' && r.state !== 'paused') return
  const paused = r.state === 'running'
  r.state = paused ? 'paused' : 'running'
  $('aside').hidden = $('#restart').hidden = $('#resume').hidden = !paused
  $('#change').hidden = $('#stroke').hidden = $('#pause').hidden = paused
  $('h1').textContent = 'In pausa'
  $('#message').textContent = clock(r.elapsed)+' · '+r.x.toFixed(1).replace('.',',')+' m'
  $('#detail').textContent = r.perfect+' perfette · Serie migliore '+r.longest
  $('#medals').hidden = true
}

function finish() {
  race.state = 'done'
  race.v = 0
  race.drift = Math.max(.5,race.drift)
  race.pending = false
  const before = best
  const record = before===Infinity || (race.elapsed<before && clock(race.elapsed)!==clock(before))
  const earned = 1 | (race.longest>=4 ? 2 : 0) | (race.perfect>=8 ? 4 : 0)
  const fresh = earned & ~stars
  stars |= earned
  medals(earned)
  $('#medals').hidden = false
  best = Math.min(best,race.elapsed)
  try {
    localStorage.setItem(recordKey,String(best))
    localStorage.setItem(goalKey,String(stars))
  } catch {}
  chime(earned===7 ? [523,659,784,1047,1319,1568] : [523,659,784,1047])
  $('#pause').hidden = $('#change').hidden = $('#stroke').hidden = true
  $('aside').hidden = $('#restart').hidden = false
  $('h1').textContent = record && before<Infinity ? 'Nuovo record!' : earned===7 ? 'Tre stelle per Aurix e Nini!' : 'Vasca completata!'
  $('#message').textContent = clock(race.elapsed)+' · '+race.perfect+' perfette · Serie migliore '+race.longest
  const target = !(earned&2) ? 'Prova 4 di fila' : !(earned&4) ? 'Punta a 8 perfette' : 'Batti il tuo tempo'
  const result = record && before<Infinity ? 'Miglioramento '+clock((Math.floor(before*100+1e-7)-Math.floor(best*100+1e-7))/100) : 'Record '+clock(best)
  const unlock = fresh ? ((fresh & (fresh-1)) ? 'Nuove stelle!' : 'Nuova stella!')+' · ' : ''
  $('#detail').textContent = unlock+result+' · '+target
  $('#restart').textContent = 'Altra vasca  ↵'
}

function changeStyle() {
  race.free = !race.free
  race.pending = false
  race.turn = turnDuration
  if (!race.free) sound('cat')
}

function stroke() {
  const r = race
  if (!['running','ready'].includes(r.state) || r.used === Math.floor(r.phase)) return
  r.state = 'running'
  $('aside').hidden = true
  $('#pause').hidden = false
  r.used = Math.floor(r.phase)
  const offset = r.phase-r.used-.5
  const error = Math.abs(offset)
  const windowSize = r.free ? .17 : .22
  const hit = error <= windowSize+1e-9
  const perfect = error <= .08+1e-9
  r.streak = hit ? r.streak+1 : 0
  r.longest = Math.max(r.longest,r.streak)
  if (hit) r.hits++
  if (perfect) r.perfect++
  const bonus = hit && r.streak%4===0
  const label = perfect ? 'Perfetta!' : hit ? 'Bene!' : offset<0 ? 'Troppo presto' : 'Troppo tardi'
  if (bonus) {
    r.boost = .65
    r.boosts++
    chime([784,988,1175])
  } else if (hit) chime([perfect ? 880 : 587])
  signal(bonus ? label+'  Scatto di Nina!' : label,bonus?'bonus':perfect?'gold':hit?'hit':'miss')
  const quality = Math.max(0,1-error/windowSize)
  const push = hit ? .84+.36*quality : .48+.26*Math.max(0,1-(error-windowSize)/.18)
  r.v = Math.min(1.84,r.v+push*(r.free ? .92 : 1))
  if (r.pending && r.swing && !r.turn) changeStyle()
  r.arm++
  r.swing = r.arm === 1 ? .66 : 1
  sound('splash')
}

function input(action) {
  if (window.AudioContext) {
    audio ??= new AudioContext()
    if (audio.state === 'suspended') audio.resume().catch(()=>{})
  }
  if (action === 'stroke') stroke()
  if (action === 'change' && ['running','ready'].includes(race.state)) {
    if (race.swing || race.turn) race.pending = !race.pending
    else changeStyle()
  }
  if (action === 'pause' || action === 'resume') pause()
  if (action === 'restart' && ['paused','done'].includes(race.state)) reset()
}
for (const button of document.querySelectorAll('button')) {
  // Per il ritmo conta il contatto, anche se il dito si solleva più tardi.
  if (button.id === 'stroke') {
    button.onpointerdown = event=>{
      if (event.isPrimary && event.button===0) input('stroke')
    }
    button.onclick = event=>{ if (!event.detail) input('stroke') }
  } else button.onclick = () => input(button.id)
}
window.addEventListener('keydown',event=>{
  const action = {Space:'stroke', KeyC:'change', Escape:'pause', Enter:'restart'}[event.code]
  if (!action || event.altKey || event.ctrlKey || event.metaKey) return
  if (event.code === 'Enter' && event.target.matches('button:focus-visible')) return
  event.preventDefault()
  if (!event.repeat) input(action)
})
document.addEventListener('visibilitychange',()=>{
  if (document.hidden && race.state === 'running') pause()
})

function step(dt) {
  const r = race
  if (r.state === 'paused') return
  r.time += dt
  if (r.state !== 'done') {
    const pass = Math.floor(r.phase)
    r.phase += dt/(r.free ? .7 : .9)
    if (r.state==='running' && Math.floor(r.phase)>pass && r.used!==pass) {
      r.streak = 0
      if (r.used===pass-1) signal('Riparti sul corallo','miss')
    }
  }
  r.boost = Math.max(0,r.boost-dt)
  // Lo slancio del busto e la velocità angolare non cambiano di colpo al comando.
  r.glide += (r.v-r.glide)*(1-Math.exp(-dt*8))
  // La nuotata prosegue anche tra due comandi. Se manca la spinta,
  // completa il recupero e scivola con la mano distesa sul pelo dell'acqua.
  const blend = r.turn/turnDuration
  const crawl = r.free ? 1-blend : blend
  const frequency = 1/(.9-.2*crawl)
  const moving = Math.min(1,r.glide/.27)
  // Solo a spinta esaurita termina l'ultima bracciata in posizione di scivolamento.
  const coast = r.v===0
  const rest = Math.ceil(r.cycle)-r.cycle
  const target = coast ? frequency*Math.min(1,rest*8) : frequency
  r.pace += (target-r.pace)*(1-Math.exp(-dt*12))
  if (!r.touch && r.x>=24.35) {
    r.touch={end:Math.ceil(r.cycle),x:r.x}
  }
  let settle = 0
  if (r.touch) {
    const u = Math.min(1,(r.x-r.touch.x)/(25-r.touch.x))
    settle = u*u*(3-2*u)
    // Niente frenata con la mano in aria. Solo l'ultimo tratto si distende.
    const left = r.touch.end-r.cycle
    const toWall = (r.v+.86*Math.sin(Math.PI*r.boost/.65))*left/Math.max(.01,25-r.x)
    const reachRate = Math.max(frequency*Math.min(1,left*10),toWall)
    r.cycle += Math.min(left,reachRate*dt)
  } else {
    r.cycle += coast ? Math.min(rest,r.pace*dt) : r.pace*dt
  }
  r.kickPower = moving*(1-settle)
  r.kick = 3*Math.PI*r.cycle
  r.pull += (Math.min(1,Math.max(0,(r.x-r.board-1.56)/.21))-r.pull)*dt*7
  r.turn = Math.max(0,r.turn-dt)
  r.swing = Math.max(0,r.swing-dt/(r.free ? .6 : .78))
  if (r.pending && !r.swing && !r.turn) changeStyle()
  if (r.state === 'running') {
    r.elapsed += dt
    r.v = Math.max(0,r.v-(1.26*r.v+.04)*dt)
    r.x += (r.v+.86*Math.sin(Math.PI*r.boost/.65))*dt
    if (r.x >= 25) {
      r.x = 25
      if (r.touch) r.cycle = r.touch.end
      r.kickPower = 0
      finish()
    }
  }

  // Il filo tira solo quando si tende. La tavoletta conserva il proprio slancio.
  const gap = r.x-r.board
  r.drift += (Math.max(0,gap-1.65)*36-2.8*r.drift)*dt
  r.board += r.drift*dt
  if (r.board > r.x-1.48) {
    r.board = r.x-1.48
    r.drift = Math.min(r.v,r.drift)
  }
  r.board = Math.max(r.board,r.x-1.94)
}

const ui = Object.fromEntries(['series','cue','chain','score','timer','meters','progress i','styleName','track','marker'].map(id=>[id,$('#'+id)]))
function label(el,value) {
  if (el.textContent!==value) el.textContent=value
}
function hud() {
  const r = race
  const active = r.state==='running'
  const hideCue = !active || r.time>=r.until
  if (ui.series.hidden===active) ui.series.hidden=!active
  if (ui.cue.hidden!==hideCue) ui.cue.hidden=hideCue
  label(ui.chain,r.boost>0 ? 'Scatto!' : 'Nina  '+(r.streak%4)+'/4')
  label(ui.score,'Serie '+r.streak+'  ·  Perfette '+r.perfect)
  ui.series.classList.toggle('charged',r.boost>0)
  label(ui.timer,clock(r.elapsed))
  label(ui.meters,Math.floor(r.x)+' / 25 m')
  ui['progress i'].style.width = (r.x*4).toFixed(2)+'%'
  label(ui.styleName,(r.free?'Stile libero':'Dorso')+(r.pending?' ↻':''))
  const edge=r.free?'33%':'28%'
  if(ui.track.style.getPropertyValue('--edge')!==edge)ui.track.style.setProperty('--edge',edge)
  ui.marker.style.transform = 'translateX('+((.5-Math.abs(r.phase%2-1))*100/.024-50)+'%)'
  ui.marker.style.background = r.used === Math.floor(r.phase) ? '#ffda78' : 'white'
}
