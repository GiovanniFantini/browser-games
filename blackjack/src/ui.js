import { advice } from './npc.js';
import { openTable, chooseNpcAction } from './table.js';
import { cardImage, cardName, backImage, mountScene } from './art.js';

const $ = selector => document.querySelector(selector);
const $$ = selector => [...document.querySelectorAll(selector)];
const table = openTable({lobby:true});
let entered = false, explanation = '';
let view = table.view();
let scene = mountScene($('#scene'));
let draft = 0, timer, busy = false, paused = false, retry, gesture, skipClick = false;
let demoTimer, audio, muted = false, until = 0, holdTimer, fast = false;
const transit = new Set();
const repeatable = new Map([['hit','#shoe'],['next','#next'],['stand','#felt'],['double','#double-chip']]);
const fiches = amount => amount+' '+(amount===1?'fiche':'fiches');
let repeatGuard = null, guardTimer;
const reasons = {blackjack:'Naturale',bust:'Sballo','dealer-blackjack':'Naturale del banco','dealer-bust':'Banco sballato',win:'Vittoria',loss:'Sconfitta',push:'Pareggio'};
const phases = {bet:'Puntate',play:'Mani in gioco',bank:'Turno del banco',pay:'Pagamenti',result:'Mano conclusa',finished:'Sessione conclusa'};
const reduced = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
try { muted = localStorage.getItem('blackjack-muted') === '1'; } catch {}
function set(selector, value) { $(selector).textContent = value; }
function make(tag, cls, value) {
  const el = document.createElement(tag); el.className = cls;
  if (value !== undefined) el.textContent = value;
  return el;
}
function legal(type) { return !!view.legal[type]; }
function tone(type) {
  if (muted || !audio || audio.state !== 'running') return;
  const osc = audio.createOscillator(), gain = audio.createGain(), now = audio.currentTime;
  osc.frequency.setValueAtTime(['bet','double','next','split'].includes(type) ? 760 : 245, now);
  osc.frequency.exponentialRampToValueAtTime(190,now+.07);
  gain.gain.setValueAtTime(.035,now); gain.gain.exponentialRampToValueAtTime(.0001,now+.09);
  osc.connect(gain); gain.connect(audio.destination); osc.start(); osc.stop(now+.1);
  osc.onended = () => { osc.disconnect(); gain.disconnect(); };
}
function cards(ids) {
  const fan = make('div','fan'+(ids.length?'':' empty'));
  ids.forEach((id,index) => {
    const img = make('img','card');
    img.src = id === null ? backImage() : cardImage(id);
    img.alt = id === null ? 'Carta coperta' : cardName(id);
    img.draggable = false; img.dataset.card = id ?? 'back'; img.dataset.index = index;
    img.title = img.alt; fan.append(img);
  });
  return fan;
}
function fitCards() {
  $$('.fan:not(.empty)').forEach(fan => {
    const count = fan.childElementCount;
    if (count < 2) return;
    const width = fan.firstChild.offsetWidth || fan.offsetHeight * .714;
    const room = fan.closest('.hand')?.clientWidth || $('#dealer').clientWidth;
    const step = Math.min(width * .69, Math.max(4,(room - width - 2) / (count - 1)));
    fan.style.setProperty('--overlap',Math.max(0,width-step)+'px');
  });
}
function handDetails(hand, divided, index, available) {
  const info = make('div','hand-info');
  if (divided) info.append(make('span','lane-number','Mano '+(index+1)));
  if (hand.cards.length) {
    const total = hand.natural ? 'Naturale' : hand.total+(hand.soft?' morbido':'');
    const result = hand.outcome ? reasons[hand.outcome.reason] : hand.status === 'stood' ? 'Sta' : '';
    info.append(make('strong','hand-total',total));
    if (result && result !== total) info.append(make('span','hand-result',result));
  } else if (!hand.stake) {
    info.append(make('span','waiting',available?'':'Fuori dal giro'));
  }
  if (hand.stake) {
    const stake = make('span','stake');
    const unit = hand.doubled ? hand.stake / 2 : hand.stake;
    stake.setAttribute('aria-label',(hand.doubled?'Posta raddoppiata ':'Posta ')+hand.stake);
    for (let i=0; i<(hand.doubled?2:1); i++) {
      const token = make('span','stake-token',unit);
      token.setAttribute('aria-hidden','true');
      stake.append(token);
    }
    info.append(stake);
  }
  return info;
}
function renderSeat(seat) {
  const player = view.players[seat], el = $('#seat-'+seat);
  el.classList.toggle('active',view.turn === seat);
  const header = make('div','seat-head',seat === 0 ? 'Il tuo posto' : player.name);
  header.append(make('span','balance-tag',fiches(player.balance)));
  const hands = make('div','hands');
  const list = player.hands.length ? player.hands : [{cards:[],stake:0}];
  list.forEach((hand,index) => {
    const current = view.phase === 'play' && seat === view.turn && index === view.activeHand;
    const lane = make('div','hand'+(current?' current':''));
    lane.id = 'hand-'+seat+'-'+index;
    lane.setAttribute('aria-label',(seat === 0 ? 'La tua mano' : player.name+', mano')+' '+(index+1));
    if (current) lane.setAttribute('aria-current','true');
    lane.append(cards(hand.cards),handDetails(hand,list.length>1,index,player.balance>=2));
    hands.append(lane);
  });
  el.replaceChildren(header,hands);
}
document.querySelector('.call-replay').addEventListener('click', () => document.getElementById('next').click());
function showCall(kind, title, detail) {
  const panel = document.querySelector('.table-call');
  const final = kind === 'final';
  const arena = document.querySelector('#arena');
  if (final && panel.parentElement !== arena) arena.append(panel);
  if (!final && panel.parentElement === arena) document.querySelector('.mast').after(panel);
  panel.querySelector('.call-replay').hidden = !final;
  panel.hidden = false;
  panel.dataset.kind = kind;
  for (const [selector, value] of [['.call-title', title], ['.call-detail', detail]]) {
    const field = panel.querySelector(selector);
    if (field.textContent !== value) field.textContent = value;
  }
}
function settlement() {
  const payments = view.payments.filter(payment => payment.seat === 0);
  const hands = payments.map(payment => {
    const hand = payments.length > 1 ? 'Mano '+(payment.hand+1)+' · ' : '';
    const delta = payment.delta > 0 ? '+'+payment.delta : String(payment.delta);
    return hand+(payment.reason === 'push' ? 'Pareggio, posta restituita' : reasons[payment.reason])+' ('+delta+')';
  });
  const net = payments.reduce((sum,payment) => sum + payment.delta,0);
  return hands.join(' / ')+' · Bilancio '+(net>0?'+':'')+net+' fiches.';
}
function helpText() {
  if (legal('bet')) return ['Tocca a te · Puntata',draft ? 'Clicca Punta '+draft+' per confermare, oppure −2 per ridurre la posta.' : 'Scegli una fiche. Puoi puntare da 2 a '+view.legal.maxBet+'.'];
  if (view.phase === 'play' && view.turn === 0) {
    const hands = view.players[0].hands, hand = hands[view.activeHand];
    const title = hands.length === 1 ? 'Tocca a te' : 'Tocca a te · Mano '+(view.activeHand+1)+' di '+hands.length;
    const extras = [];
    if (legal('double')) extras.push('×2 raddoppia con altre '+fiches(hand.stake)+'.');
    if (legal('split')) extras.push('Dividi aggiunge '+fiches(hand.stake)+' per la seconda mano.');
    return [title+' · Totale '+hand.total,'Clicca Chiedi carta oppure Stai. '+extras.join(' ')];
  }
  if (view.phase === 'bank') return ['Gioca il banco','Il banco pesca fino a 17 e sta anche sul 17 morbido.'];
  if (view.phase === 'pay') {
    const last = view.payments.filter(payment => payment.seat === 0).at(-1);
    const personal = last ? 'La tua mano '+(last.hand+1)+' · '+reasons[last.reason]+'. ' : '';
    return ['Tocca a te · Pagamenti',personal+'Clicca Regola la posta per il prossimo confronto.'];
  }
  if (view.phase === 'result') return ['Mano conclusa',settlement()+' Clicca Altra mano.'];
  if (view.phase === 'finished') {
    const balance = view.players[0].balance, net = balance-60;
    const title = net>0 ? 'Hai guadagnato '+fiches(net) : net<0 ? 'Hai perso '+fiches(-net) : 'Sessione in pari';
    return [title,(view.round>=12?'Dodicesima mano conclusa. ':'Saldo sotto la posta minima. ')+'Saldo finale '+fiches(balance)+'.'];
  }
  return [view.players[view.turn]?.name ?? 'Il banco',view.phase === 'bet' ? 'Prepara la sua posta.' : 'Decide sulla propria mano.'];
}
function render() {
  set('#level','Difficoltà '+view.difficulty);
  $('#hint').hidden = !(view.difficulty === 'facile' && view.turn===0 && view.phase==='play');
  $('#explain').hidden = !(view.difficulty === 'media' && explanation);

  view.players.forEach((_,i)=>renderSeat(i));
  const bank = view.dealer;
  const dealerFan = cards(bank.cards); dealerFan.id = 'dealer-cards';
  $('#dealer-cards').replaceWith(dealerFan);
  $('#dealer').classList.toggle('active',view.turn===3);
  set('#dealer-total',bank.cards.length ? (bank.natural?'Naturale':bank.total+(bank.soft?' morbido':'')) : '');
  set('#round','Mano '+view.round+' / 12'); set('#discard-count',view.discardCount);
  $('.discard-rack').classList.toggle('full',view.discardCount>0);
  set('#shoe-label',legal('hit')?'Chiedi carta':'Sabot'); set('#shoe-count',view.shoeCount); $('#shoe').disabled = !legal('hit');
  set('#balance',view.players.map((player,i)=>(i===0?'Tu':player.name)+' '+fiches(player.balance)).join(' · ')); set('#escrow','Sul panno '+view.escrow);
  const [heading,status] = helpText(); showCall(view.phase==='finished'?'final':view.turn===0||view.phase==='pay'?'act':view.phase==='result'?'round':'wait',heading,status); set('#heading',heading); set('#status',status); set('#phase',phases[view.phase]);
  set('#audio',muted?'Suono spento':'Suono'); $('#audio').setAttribute('aria-pressed',String(!muted));
  $('#tray').hidden = !legal('bet'); $('#draft').hidden = !draft; $('#draft').dataset.amount = draft; $('#draft').disabled = !draft || !!retry;
  $('#stake-zone').disabled = !!retry;
  $('#stake-zone').hidden = !legal('bet'); $('#stake-zone').setAttribute('aria-disabled',String(!!retry || draft < view.legal.minBet));
  set('#stake-zone',draft ? 'Punta '+draft : 'Scegli una fiche');
  $('#felt').hidden = !legal('stand'); $('#split').hidden = !legal('split');
  $('#double-chip').hidden = !legal('double');
  const stake = view.players[0].hands[view.activeHand]?.stake;
  set('#split','Dividi · +'+(stake||0)); set('#double-chip','×2'); $('#double-chip').setAttribute('aria-label','Raddoppia la posta con '+stake+' fiches'); $('#double-chip').title = 'Raddoppia con una seconda posta di '+stake;
  $('#next').hidden = view.phase!=='finished' && !legal('next'); set('#next',view.phase==='finished'?'Rivincita':view.phase==='pay'?'Regola la posta':'Altra mano');
  $('#demo').hidden = !legal('bet')&&!legal('stand');
  $$('[data-denom]').forEach(chip => {
    chip.disabled = !!retry || !legal('bet') || draft+Number(chip.dataset.denom)>view.legal.maxBet;
    chip.title = 'Prepara '+chip.dataset.denom+' fiches';
  });
  const register = $('#payments'); register.replaceChildren();
  view.payments.forEach(p => {
    const row = make('div','entry');
    row.append(make('span','',view.players[p.seat].name+(view.players[p.seat].hands.length>1?' '+(p.hand+1):'')+' · '+reasons[p.reason]),make('span','',p.delta>0?'+'+p.delta:String(p.delta)));
    register.append(row);
  });
  set('#bounds',legal('bet')?'Posta da '+view.legal.minBet+' a '+view.legal.maxBet+' fiches':'Posta iniziale da 2 a 10');
  if (!view.payments.length) register.textContent='Cassa del banco · '+view.dealer.balance;
  if (view.volatile) set('#notice',table.notice || 'Partita in memoria: la ricarica perde i progressi.');
  $('#retry').hidden = !retry; syncRepeatGuard(); fitCards();
}
function snapshot() {
  return new Map($$('[data-card]').map(img => [img.dataset.card,img.getBoundingClientRect()]));
}
function track(animation) {
  transit.add(animation); if (fast) animation.playbackRate=4;
  animation.finished.catch(()=>{}).finally(()=>transit.delete(animation));
  return animation;
}
function shift(el,from,to,delay,duration) {
  return track(el.animate([{transform:'translate('+ (from.x-to.x)+'px,'+(from.y-to.y)+'px) rotate(-8deg)',opacity:.15},{transform:'translate(0,0)',opacity:1}],{duration,delay,fill:'backwards',easing:'ease-out'}));
}
function animation(old,prev,action) {
  if (reduced()) return 0;
  let delay = 0, hold = 0;
  const source = $('#shoe .shoe-body').getBoundingClientRect();
  const ordered = [...$$('[data-card]')].sort((a,b) => {
    function key(el) { const seat=el.closest('.seat');return Number(el.dataset.index)*4+(seat ? Number(seat.id.slice(-1)) : 3); }
    return key(a)-key(b);
  });
  ordered.forEach(img=>{
    const id=img.dataset.card, target=img.getBoundingClientRect(), previous=prev.get(id);
    if (previous && action.type !== 'split') return;
    if (previous && Math.abs(previous.x-target.x)<2 && Math.abs(previous.y-target.y)<2) return;
    const flip = !previous && old.dealer.cards[1]===null && img.closest('#dealer') && img.dataset.index==='1';
    if (flip) track(img.animate([{transform:'scaleX(.04)'},{transform:'scaleX(1)'}],{duration:280}));
    else shift(img,previous||source,target,delay,290);
    hold=Math.max(hold,delay+290);delay+=70;
  });
  view.payments.slice(old.payments.length).forEach((p,index)=>{
    const lane=$('#hand-'+p.seat+'-'+p.hand);
    const player=lane.getBoundingClientRect(), bank=$('#dealer').getBoundingClientRect();
    const from = p.delta < 0 || p.reason==='push' ? player : bank;
    const to = p.delta < 0 ? bank : $('#seat-'+p.seat+' .seat-head').getBoundingClientRect();
    const token=make('div','flying-chip',Math.abs(p.delta)||p.stake);document.body.append(token);
    const dest={x:to.x+to.width/2,y:to.y+5};token.style.left=dest.x+'px';token.style.top=dest.y+'px';
    const effect=shift(token,{x:from.x+from.width/2,y:from.y+from.height/2},dest,hold+index*110,360);
    effect.finished.catch(()=>{}).finally(()=>token.remove());
  });
  return hold+(view.payments.length>old.payments.length?370:0);
}
function schedule() {
  clearTimeout(timer);
  if (!entered || paused || retry || busy || document.hidden || $('dialog[open]') || view.turn===null || view.turn===0) return;
  const rev=view.revision;
  timer=setTimeout(()=>{
    if (rev!==view.revision || paused || $('dialog[open]')) return;
    const npc=table.npcView(), action=npc&&chooseNpcAction(npc);
    if (action) play(action);
  },Math.max(fast?95:500,(until-performance.now())/(fast?4:1)+70));
}
async function play(action,revision=view.revision) {
  if (busy || paused || (action.type !== 'restart' && (!entered || retry))) return;
  busy=true; clearTimeout(timer); endDemo();
  const old=view, prev=snapshot();
  const commit=()=>action.type==='restart'?table.restart(revision,action.difficulty):table.act(action,revision);
  let result;
  try { result=navigator.locks ? await navigator.locks.request('blackjack-table-write',commit) : commit(); }
  catch(error) {result={ok:false,view:table.view(),reason:'storage',message:error.message};}
  finally {busy=false;}
  view=result.view;
  if (!result.ok) {
    if (result.reason==='stale') reconcileSession();
    if (action.type==='restart'){set('#lobby-error',result.message);render();schedule();return;}
    if (result.reason==='storage') retry={action,revision};
    set('#notice',result.message || 'Mossa non disponibile.');render();schedule();return;
  }
  if(action.seat===0 || action.type==='restart' || old.round!==view.round) $('#advice').hidden=true;
  if(action.type==='restart' || old.round!==view.round) explanation='';
  if(old.difficulty==='media' && action.seat===0 && old.phase==='play') explanation=advice(old,action.type);
  if (action.type==='restart') {
    retry=null;entered=true;$('#confirm').close();
    scene?.dispose();scene=mountScene($('#scene'));
    transit.forEach(animation=>animation.cancel());
  }
  draft=0;set('#notice',view.shuffleCount>old.shuffleCount?'Il banco ha rimescolato i sei mazzi.':'');
  tone(action.type);render();until=performance.now()+animation(old,prev,action);
  clearTimeout(guardTimer);repeatGuard=null;
  if (action.seat===0 && repeatable.has(action.type) && legal(action.type)) {
    repeatGuard={type:action.type,revision:view.revision,end:Math.max(until,performance.now()+160)};syncRepeatGuard();
    guardTimer=setTimeout(syncRepeatGuard,Math.max(0,Math.ceil(repeatGuard.end-performance.now())+1));
  }
  schedule();
}
function guarded(type) {
  return repeatGuard?.revision===view.revision && repeatGuard.type===type && performance.now()<repeatGuard.end;
}
function syncRepeatGuard() {
  for (const [type,selector] of repeatable) {
    $(selector).disabled=!!retry || (!legal(type) && !(type==='next' && view.phase==='finished')) || guarded(type);
  }
}
function human(type) { if (!guarded(type) && legal(type) && (type !== 'bet' || draft>=view.legal.minBet)) play({type,seat:0,...(type==='bet'?{amount:draft}:{})}); }
function add(amount) {
  if (busy || retry || !legal('bet') || draft+amount>view.legal.maxBet) return;
  draft+=amount;endDemo();render();tone('bet');
}
function endDemo() { clearTimeout(demoTimer); $$('.demo-target').forEach(el=>el.classList.remove('demo-target')); }
function demo() {
  endDemo();
  const steps=legal('bet')?['[data-denom="2"]','#stake-zone']:['#shoe','#hand-0-'+view.activeHand,'#felt',...(legal('double')?['#double-chip','#hand-0-'+view.activeHand]:[]),...(legal('split')?['#hand-0-0 .card','#split']:[])];
  function step(i) {endDemo();if (i>=steps.length) return; $(steps[i])?.classList.add('demo-target');demoTimer=setTimeout(()=>step(i+1),650);}
  step(0);
}
function stopHold() {clearTimeout(holdTimer);fast=false;}
function closeGesture() {stopHold();gesture=null;$('#ghost').hidden=true;}
const actions = {'shoe':'hit','felt':'stand','split':'split','double-chip':'double','stake-zone':'bet','next':'next'};
document.addEventListener('pointerdown',e=>{
  if (e.button!==0) return;
  if (!muted) {try {audio??=new AudioContext();if (audio.state==='suspended') audio.resume().catch(()=>{});}catch{}}
  if (e.target.closest('#arena') && view.turn!==0 && view.turn!==null) {
    holdTimer=setTimeout(()=>{fast=true;transit.forEach(animation=>animation.playbackRate=4);schedule();},290);
  }
  const hit = e.target.closest('[data-denom], #shoe, #felt, #double-chip, #hand-0-0 [data-card], #draft');
  if (!hit || hit.disabled || (hit.dataset.card!==undefined && !legal('split'))) return;
  gesture={el:hit,x:e.clientX,y:e.clientY,id:e.pointerId,moved:false,revision:view.revision};
});
document.addEventListener('pointermove',e=>{
  if (!gesture || e.pointerId!==gesture.id) return;
  if (Math.hypot(e.clientX-gesture.x,e.clientY-gesture.y)>6) gesture.moved=true;
  if (!gesture.moved) return;
  const ghost=$('#ghost');ghost.hidden=false;ghost.textContent=gesture.el.dataset.card!==undefined?'Separa la coppia':gesture.el.id==='felt'?'Stai':gesture.el.id==='shoe'?'Carta':gesture.el.id==='double-chip'?'Seconda posta':(gesture.el.dataset.denom||draft)+' fiches';
  ghost.style.left=e.clientX+10+'px';ghost.style.top=e.clientY+10+'px';
});
document.addEventListener('pointerup',e=>{
  stopHold();
  if (!gesture || e.pointerId!==gesture.id) return;
  const {el,moved,revision,x}=gesture;closeGesture();
  if (!moved) return;
  skipClick=true;setTimeout(()=>{skipClick=false;},0);
  if (revision!==view.revision) return;
  const to=document.elementFromPoint(e.clientX,e.clientY);
  if (!to) return;
  if (el.dataset.denom && to.closest('#stake-zone,#seat-0,#draft')) add(Number(el.dataset.denom));
  else if (el.id==='felt' && Math.abs(e.clientX-x)>=16 && to.closest('#arena')) human('stand');
  else if (el.id==='draft' && to.closest('#stake-zone,#seat-0')) human('bet');
  else if (el.id==='shoe' && to.closest('#seat-0,#felt')) human('hit');
  else if (el.id==='double-chip' && to.closest('#hand-0-'+view.activeHand)) human('double');
  else if (el.dataset.card!==undefined && to.closest('#split')) human('split');
});
document.addEventListener('pointercancel',closeGesture);window.addEventListener('blur',closeGesture);
document.addEventListener('click',e=>{
  if (skipClick) return;
  const el=e.target.closest('button');
  if (!el || el.disabled) return;
  const id=el.id;
  if (el.dataset.denom) add(Number(el.dataset.denom));
  else if (id==='hint' || id==='explain') {
    $('#advice').hidden=false;set('#advice',id==='hint'?advice(view):explanation);
  }
  else if(id==='next' && view.phase==='finished') openLobby(false);
  else if (actions[id]) {
    if (e.detail<2 || !repeatable.has(actions[id])) human(actions[id]);
  }
  else if (id==='draft' && !busy && !retry) {draft=Math.max(0,draft-2);render();}
  else if (id==='demo') { $('#notes').close(); demo(); }
  else if (id==='notebook') {clearTimeout(timer);endDemo();$('#notes').showModal();}
  else if (id==='help') {clearTimeout(timer);endDemo();$('#rules').showModal();}
  else if(id==='restart' || id==='new-match') openLobby(false);
  else if(id==='resume'){refresh();if(table.saved){entered=true;$('#confirm').close();schedule();}}
  else if(id==='cancel-lobby'){if(entered)$('#confirm').close();else openLobby(true);}
  else if (id==='restart-yes') play({type:'restart', difficulty:$('#levels input:checked').value});
  else if (el.classList.contains('close')) el.closest('dialog').close();
  else if (id==='retry' && retry) {const pending=retry;retry=null;play(pending.action,pending.revision);}
  else if (id==='audio') {muted=!muted;try{localStorage.setItem('blackjack-muted',muted?'1':'0');}catch{}render();}
});
$$('dialog').forEach(dialog=>dialog.addEventListener('close',schedule));
function reconcileSession() {
  draft=0;retry=null;explanation='';
  $('#advice').hidden=true;
  closeGesture();endDemo();
  if (!table.saved) {
    entered=false;
    if ($('#rules').open) $('#rules').close();
    if ($('#notes').open) $('#notes').close();
    openLobby(false);
  } else if ($('#confirm').open) {
    openLobby(!entered);
  }
}
function refresh() {
  if (paused || busy) return;
  const result=table.refresh();
  if (result.changed) {view=result.view;reconcileSession();render();}
  if (result.notice || result.changed) set('#notice',result.notice || 'Tavolo aggiornato dall’altra scheda.');
  schedule();
}
window.addEventListener('storage',e=>{if (!e.key || e.key.includes('blackjack')) refresh();});
document.addEventListener('visibilitychange',()=>{if(document.hidden)clearTimeout(timer);else refresh();});
window.addEventListener('focus',refresh);
window.addEventListener('resize',fitCards);
window.addEventListener('pagehide',()=>{paused=true;clearTimeout(timer);endDemo();closeGesture();scene?.dispose();scene=null;audio?.close().catch(()=>{});audio=null;});
window.addEventListener('pageshow',()=>{paused=false;scene??=mountScene($('#scene'));refresh();});
$('#shoe-back').src=backImage();
function openLobby(resume) {
  clearTimeout(timer);endDemo();const saved=table.saved, choose=!(resume && saved);
  $('#levels').hidden=$('#restart-yes').hidden=!choose;
  $('#resume').hidden=$('#new-match').hidden=$('#saved-level').hidden=choose;
  $('#replace-warning').hidden=!(saved && choose);
  $('#cancel-lobby').hidden=!(choose && (entered || saved));
  set('#saved-level','Partita salvata · Difficoltà '+view.difficulty);
  set('#lobby-error',table.notice);
  $('#levels input[value="'+view.difficulty+'"]').checked=true;
  if(!$('#confirm').open)$('#confirm').showModal();
}
// Repeated native dismissals may produce a non-cancelable cancel event.
$('#confirm').addEventListener('keydown', event => {
  if (event.key !== 'Escape') return;
  event.preventDefault();
  event.stopPropagation();
  const dialog = event.currentTarget;
  if (dialog.dispatchEvent(new Event('cancel', { cancelable: true }))) dialog.close();
});
$('#confirm').addEventListener('cancel',e=>{if(!entered){e.preventDefault();if(table.saved)openLobby(true);}});
set('#notice',table.refresh().notice||'');render();openLobby(true);
