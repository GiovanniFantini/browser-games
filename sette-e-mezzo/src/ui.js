import { openTable, chooseNpcAction } from './table.js';
import { cardName, cardImage, backImage, mountScene } from './art.js';

const $ = selector => document.querySelector(selector);
const table = openTable({lobby:true});
let entered=false;
let view = table.view();
let scene = mountScene($('#scene'));
let draft = 0, timer = 0, hold = 0;
let dragging = null, suppressClick = false, fast = false, closed = false, writing = false;
let retry = null, demo = null, demoRun = 0;
let audio, muted = false;
const seatKeys = [];
let paymentKey = '';
const reasonText = { bust: 'Sballo', 'bank-bust': 'Banco sballato', tie: 'Parità al banco', loss: 'Vince il banco', win: 'Vittoria', royal: 'Reale vincente' };
const phaseNames = { bet:'Le poste', play:'Gli avventori', bank:'La mano del banco', pay:'I pagamenti', result:'Giro concluso', finished:'Sessione conclusa' };
const statusNames = { waiting:'', ready:'', playing:'', stood:'Sta', bust:'Sballato', paid:'', skipped:'Salta il giro', bank:'' };
const reduced = matchMedia('(prefers-reduced-motion: reduce)');
try { muted = localStorage.getItem('sette-mezzo.mute') === '1'; } catch {}

function node(tag, className = '', value) {
  const item = document.createElement(tag);
  item.className = className;
  if (value !== undefined) item.textContent = value;
  return item;
}
function set(selector, value) {
  const item = $(selector);
  if (item.textContent !== String(value)) item.textContent = value;
}
function half(value) {
  if (value === null || value === undefined) return '';
  const whole = Math.floor(value/2);
  return value % 2 ? (whole || '')+'½' : String(whole);
}
function signed(amount) { return amount > 0 ? '+'+amount : String(amount); }
function card(id) {
  const img = node('img', id === null ? 'card-back' : 'card-face');
  img.src = id === null ? backImage() : cardImage(id);
  img.alt = id === null ? 'Carta coperta' : cardName(id);
  img.title = img.alt;
  img.draggable = false;
  if (id !== null) img.dataset.card = id;
  return img;
}
function renderSeat(seat) {
  const player = view.players[seat], el = $('#seat-'+seat);
  el.classList.toggle('active', view.turn === seat);
  el.classList.toggle('bank', view.bank === seat);
  el.classList.toggle('skipped', player.status === 'skipped');
  const key = [player.name,player.balance,player.bet,player.status,player.cards.length,player.cards.join(','),player.half,player.wildHalf,player.outcome?.delta,player.outcome?.reason,view.bank,view.phase].join('|');
  if (key === seatKeys[seat]) return;
  seatKeys[seat] = key;
  el.setAttribute('aria-label',seat === 0 ? 'Il tuo posto' : (seat === view.bank?'Banco, ':'Avventore, ')+player.name);
  const title = node('div','seat-head');
  if (seat === view.bank) title.append(node('span','role','Banco'));
  title.append(node('span','seat-name',player.name),node('span','funds',player.balance+' g.'));
  const fan = node('div','fan');
  fan.setAttribute('aria-label','Carte di '+player.name);
  for (const id of player.cards) {
    const face = card(id);
    if (id === 9 && player.wildHalf > 0) {
      const holder = node('span','wild-card');
      const value = node('span','wild-value',half(player.wildHalf));
      value.setAttribute('aria-hidden','true');
      holder.append(face,value);
      fan.append(holder);
    } else fan.append(face);
  }
  const meta = node('div','seat-meta');
  const parts = [];
  if(seat !== view.bank && player.bet) parts.push('Posta '+player.bet);
  if(statusNames[player.status]) parts.push(statusNames[player.status]);
  if(player.outcome) parts.push(reasonText[player.outcome.reason]+' '+signed(player.outcome.delta));
  meta.hidden = !parts.length;
  meta.textContent = parts.join(' · ');
  const info = node('div','score');
  const labels = [];
  if(player.half !== null && player.half !== undefined)labels.push(half(player.half)+' punti');
  if(player.royal)labels.push('Reale');
  if(player.wildHalf !== null && player.wildHalf !== undefined && player.wildHalf>0)labels.push('Matta da '+half(player.wildHalf));
  info.textContent = labels.join(' · ');
  info.classList.toggle('special',!!player.royal || player.wildHalf>0);
  el.replaceChildren(title,meta,fan,info);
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
function updateWallet() {
  if (view.legal.bet) {
    $('#felt').disabled = !!retry || draft < view.legal.minBet;
    set('#felt-label',draft?'Conferma '+draft:'Prepara la posta');
    showCall('act','Tocca a te · Puntata',draft?'Clicca Conferma '+draft+' sul panno.':'Scegli un gettone per preparare la posta.');
  }
  const {legal} = view;
  set('#draft',draft);
  set('#bounds',legal.bet ? 'Min '+legal.minBet+' · Max '+legal.maxBet+' · Totale '+draft : 'Posta del giro '+view.players[0].bet);
  set('#balance',view.players[0].balance+' gettoni');
  $('#wallet').hidden = !legal.bet;
  $('#wallet').inert = !!retry;
  for (const chip of document.querySelectorAll('[data-denom]'))chip.disabled = !legal.bet || draft+Number(chip.dataset.denom)>legal.maxBet;
  $('#stack').disabled = !legal.bet;
  $('#tray').disabled = !legal.bet || !!retry || draft < legal.minBet;
  $('#less').disabled = $('#clear').disabled = !legal.bet || !draft;
}
function payments() {
  const list = $('#payments');
  const key = view.payments.length ? JSON.stringify(view.payments) : String(view.phase === 'bet');
  if (key === paymentKey) return;
  paymentKey = key;
  if(!view.payments.length){list.replaceChildren(node('span','',view.phase==='bet'?'Ogni posta resta qui fino al confronto.':'In attesa dei pagamenti.'));return;}
  list.replaceChildren(...view.payments.map(p=>{
    const row=node('div','payment');
    row.append(node('span','',view.players[p.seat].name+' · '+reasonText[p.reason]),node('b',p.delta>0?'gain':'loss',signed(p.delta)));
    return row;
  }));
}
function humanHint(){
  if(view.phase==='bet')return 'Prepara la posta con le fiches, poi porta il piattino sul panno.';
  if(view.phase==='play')return 'Chiedi carta dal mazzo oppure scegli Sto sul panno.';
  return '';
}
function personalResult(player, banker) {
  const outcome = player.outcome;
  if (!outcome) return '';
  const amount = Math.abs(outcome.delta);
  const sum = outcome.delta > 0 ? 'Guadagni ' : 'Perdi ';
  const cost = sum+amount+(amount === 1 ? ' gettone.' : ' gettoni.');
  if (outcome.reason === 'bust') return 'Hai sballato con '+half(player.half)+'. '+cost;
  const scores = 'Tu '+half(player.half)+', banco '+half(banker.half)+'. ';
  return scores+reasonText[outcome.reason]+'. '+cost;
}
function paymentButton() {
  const seat = view.players.findIndex(p => p.bet > 0 && !p.outcome);
  return seat === 0 ? 'Regola la tua posta' : seat > 0 ? 'Regola la posta di '+view.players[seat].name : 'Regola la posta';
}

function render() {
  const { phase,bank,turn,round,legal }=view;
  document.body.dataset.phase=phase;
  document.body.dataset.turn=turn??'';
  document.body.dataset.revision=view.revision;
  set('#round','Giro '+round+' / 8');set('#ledger-round','Giro '+round);
  set('#kicker','Banco di '+view.players[bank].name+' · Difficoltà '+view.difficulty);
  set('#escrow',view.escrow);
  $('#bank-tray').dataset.bank = bank;
  for(let seat=0;seat<4;seat++)renderSeat(seat);
  const terminal=phase==='result'||phase==='finished', paying=phase==='pay';
  let heading=phaseNames[phase], message='';
  if(turn===0){heading='Tocca a te'; message=humanHint();}
  else if(turn!==null&&turn!==undefined){heading=view.players[turn].name+(phase==='bet'?' punta':phase==='bank'?' al banco':' al gioco');message='Tieni premuto il tavolo per accelerare le mosse automatiche.';}
  else if(paying){heading='Il banco regola i conti';message='Scopri il confronto e conferma un pagamento alla volta.';}
  else if(terminal){const p=view.players[0]; message=(p.outcome?reasonText[p.outcome.reason]+', '+signed(p.outcome.delta)+' gettoni. ':'')+'Il tuo saldo è '+p.balance+' gettoni.';if(phase==='finished')message+=' Variazione della sessione '+signed(p.balance-40)+'.';}
  const latest = view.payments.at(-1);
  const payment = latest && (paying || terminal) ? ' · '+view.players[latest.seat].name+' '+signed(latest.delta)+' gettoni' : '';
  const you = view.players[0];
  const net = you.balance-40;
  const personal = personalResult(you,view.players[bank]);
  if (phase==='finished') {
    const reason = round>=8?'Otto giri conclusi.':you.balance<1?'Posta minima esaurita.':'Il banco non può coprire la posta.';
    showCall('final',net===0?'Sessione in pari':net>0?'Hai guadagnato '+net+' gettoni':'Hai perso '+(-net)+' gettoni',reason+' Saldo finale '+you.balance+' gettoni.');
  } else if (paying) {
    showCall('act',paymentButton(),personal || 'Il banco ha scoperto le carte. Clicca per confrontare i totali e regolare la posta.');
  } else if (terminal) {
    showCall('round','Giro '+round+' concluso',personal+' Saldo '+you.balance+' · Clicca Giro successivo.');
  } else if (turn===0 && phase==='play') {
    showCall('act','Tocca a te · Hai '+half(you.half),'Clicca Carta per pescare oppure Sto per fermarti.');
  } else if (!legal.bet) {
    showCall('wait',heading,personal || (you.half===15?'Hai 7½. Stai automaticamente.':'Attendi la giocata.'));
  }
  set('#phase',heading+payment);
  set('#heading',heading); set('#status',message);
  $('#demo-button').hidden=!(turn===0 && phase==='play');
  $('#deck').hidden=terminal||paying;$('#deck').disabled=!legal.hit||!!retry;
  $('#stand').hidden=phase!=='play';$('#stand').disabled=!legal.stand||!!retry;
  $('#felt').hidden=terminal||paying;$('#felt').disabled=!(legal.stand||legal.bet)||!!retry;
  set('#felt-label',phase==='bet'?'Deposa la posta':legal.stand?'Sto sul panno':'Il panno');
  $('#next').hidden=!(terminal||paying); $('#next').disabled=!legal.next&&phase!=='finished'||!!retry;
  set('#next',paying?paymentButton():phase==='finished'?'Nuova sessione':'Giro successivo');
  updateWallet();payments();
  $('#retry').hidden=!retry;
  $('#restart').disabled=Boolean(retry);

  schedule();
}

function syncAudio(){ set('#audio',muted?'Suono spento':'Suono');$('#audio').setAttribute('aria-pressed',String(muted)); }
function wake(){
  if(muted)return;
  try {audio??=new AudioContext();if(audio.state==='suspended')audio.resume().catch(()=>{});}catch{}
}
function sound(type){
  if(!audio||audio.state!=='running'||muted)return;
  const osc=audio.createOscillator(),gain=audio.createGain(),t=audio.currentTime;
  const f=type==='bet'||type==='pay'?800:type==='hit'?320:170;
  osc.frequency.setValueAtTime(f,t);osc.frequency.exponentialRampToValueAtTime(f*.64,t+.08);
  gain.gain.setValueAtTime(.0001,t);gain.gain.exponentialRampToValueAtTime(.06,t+.008);gain.gain.exponentialRampToValueAtTime(.0001,t+.11);
  osc.connect(gain);gain.connect(audio.destination);osc.start(t);osc.stop(t+.12);
  osc.onended=()=>{osc.disconnect();gain.disconnect();};
}
function animateToken(from,to,element,delay=0){
  if(!from||!to||reduced.matches)return;
  const a=from.getBoundingClientRect(),b=to.getBoundingClientRect();
  if(!a.width||!b.width)return;
  const x=a.x+a.width/2,y=a.y+a.height/2,dx=b.x+b.width/2-x,dy=b.y+b.height/2-y;
  element.classList.add('flying');element.setAttribute('aria-hidden','true');
  Object.assign(element.style,{left:(x-15)+'px',top:(y-18)+'px'});
  document.body.append(element);
  const animation=element.animate([{transform:'translate(0,0) scale(.8)',opacity:0},{opacity:1,offset:.12},{transform:'translate('+dx+'px,'+dy+'px) scale(.86)',opacity:.2}],{duration:380,delay,fill:'both',easing:'ease-in-out'});
  animation.onfinish=animation.oncancel=()=>element.remove();
}
function animateAction(old,action){
  const pay=view.payments.length>old.payments.length?view.payments.at(-1):null;
  if(action.type==='bet')animateToken($('#seat-'+action.seat+' .seat-head'),$('#bank-tray'),node('span','coin',action.amount));
  const shoe=$('#deck').hidden?$('#arena .center'):$('#deck');
  if(old.phase==='bet'&&view.phase!=='bet'){
    view.players.forEach((p,i)=>{if(p.cards.length)animateToken(shoe,$('#seat-'+i+' .fan'),card(null),i*65);});
  }else if(action.type==='hit')animateToken(shoe,$('#seat-'+action.seat+' .fan'),card(null));
  if(pay){const winner=pay.delta>0?pay.seat:view.bank;animateToken($('#bank-tray'),$('#seat-'+winner+' .seat-head'),node('span','coin',pay.delta>0?pay.stake+pay.delta:pay.stake));}
}
function canSchedule(){return entered&&!closed&&!document.hidden&&!document.querySelector('dialog[open]')&&!retry;}
function schedule(){
  clearTimeout(timer);
  if(!canSchedule()||view.turn===null||view.turn===0||!['bet','play','bank'].includes(view.phase))return;
  const rev=view.revision;
  timer=setTimeout(()=>{
    if(!canSchedule()||view.revision!==rev)return;
    const obs=table.npcView(),action=obs&&chooseNpcAction(obs);
    if(action)play(action,rev);
  },fast?95:680);
}
function stopDemo(){demoRun++;demo?.cancel();demo=null;$('#demo').hidden=true;}
async function showDemo(){
  stopDemo();const run=demoRun;
  if(!view.legal.hit)return;
  set('#notice','Carta: porta il mazzo sul panno. Sto: porta la tessera sul panno. Entrambi funzionano anche con un clic.');
  if(reduced.matches)return;
  const felt=$('#felt').getBoundingClientRect(),el=$('#demo');
  for(const id of ['#deck','#stand']){
    if(demoRun!==run||!view.legal.hit||closed)return;
    const src=$(id).getBoundingClientRect();
    const x=src.x+src.width/2, y=src.y+src.height/2;
    el.hidden=false;el.style.left=(x-12)+'px';el.style.top=(y-12)+'px';
    const dx=felt.x+felt.width/2-x,dy=felt.y+felt.height/2-y;
    demo=el.animate([{opacity:0},{opacity:1,offset:.2},{transform:'translate('+dx+'px,'+dy+'px)',opacity:1,offset:.78},{transform:'translate('+dx+'px,'+dy+'px)',opacity:0}],{duration:900,fill:'both',easing:'ease-in-out'});
    try{await demo.finished;}catch{return;}
  }
  if(demoRun===run){el.hidden=true;demo=null;}
}
function cancelDrag(){
  dragging=null;clearTimeout(hold);
  if(fast){fast=false;schedule();}
  $('#ghost').hidden=true;
  document.querySelectorAll('.target').forEach(el=>el.classList.remove('target'));
}
function reset(){
  draft=0;retry=null;seatKeys.length=0;cancelDrag();stopDemo();
  document.querySelectorAll('dialog[open]').forEach(dialog=>dialog.close());
}
async function play(action,revision=view.revision){
  if(retry)return;
  if(writing){schedule();return;}
  writing=true;const old=view;let res;
  try{
    const commit=()=>action.type==='restart'?table.restart(revision,action.difficulty):table.act(action,revision);
    res=navigator.locks?await navigator.locks.request('sette-mezzo-table-write',commit):commit();
  }catch(error){res={ok:false,view:table.view(),reason:'storage',message:error.message};}
  finally{writing=false;}
  view=res.view;
  if(!res.ok){
    if(action.type==='restart'){openLobby(res.reason==='stale' && table.saved);set('#lobby-notice',res.message);render();return;}
    if(res.reason==='stale')reset();
    else if(res.reason==='storage')retry={action,revision};
    set('#notice',res.message);render();return;
  }
  if(action.type==='restart')entered=true;
  stopDemo();draft=0;
  if(action.type==='restart'||old.round!==view.round)reset();
  set('#notice','');sound(view.payments.length>old.payments.length?'pay':action.type);
  render();animateAction(old,action);
}

function setDraft(amount){if(view.legal.bet&&!retry){draft=Math.min(view.legal.maxBet,Math.max(0,amount));updateWallet();}}
function bid(amount,revision=view.revision){
  if(!view.legal.bet)return;
  if(amount<view.legal.minBet||amount>view.legal.maxBet){set('#notice','Prepara da '+view.legal.minBet+' a '+view.legal.maxBet+' gettoni.');return;}
  play({type:'bet',seat:0,amount},revision);
}
function openLobby(resume){
  cancelDrag();stopDemo();clearTimeout(timer);
  $('#saved-menu').hidden=!resume;
  $('#level-menu').hidden=resume;
  $('#cancel-start').hidden=!table.saved;
  $('#replace-warning').hidden=!table.saved;
  $('#saved-level').textContent='Partita salvata · Difficoltà '+view.difficulty;
  document.querySelector('input[name=difficulty][value="'+view.difficulty+'"]').checked=true;
  set('#lobby-notice','');
  if(!$('#confirm').open)$('#confirm').showModal();
}
function cancelStart(){
  if(entered && table.saved){$('#confirm').close();render();}
  else openLobby(table.saved);
}
function openDialog(id){cancelDrag();stopDemo();clearTimeout(timer);$('#'+id).showModal();}
function next(){if(view.phase==='finished')openLobby(false);else if(view.legal.next)play({type:'next',seat:0});}
function gesture(button){
  if(!button||button.disabled)return null;
  if(button.dataset.denom)return {kind:'chip',amount:draft+Number(button.dataset.denom),to:'#tray,#felt'};
  if(button.id==='stack')return {kind:'chip',amount:view.legal.maxBet,to:'#tray,#felt'};
  if(button.id==='tray')return {kind:'tray',amount:draft,to:'#felt,[data-denom]'};
  if(button.id==='deck')return {kind:'hit',to:'#felt'};
  if(button.id==='stand')return {kind:'stand',to:'#felt'};
  return null;
}
document.addEventListener('pointerdown',e=>{
  if(e.button!==0||!e.isPrimary)return;
  suppressClick=false;wake();
  if(e.target.closest('#arena')&&view.turn!==null&&view.turn!==0){
    clearTimeout(hold);hold=setTimeout(()=>{fast=true;schedule();},380);
  }
  const action=gesture(e.target.closest('button'));
  if(action)dragging={...action,id:e.pointerId,x:e.clientX,y:e.clientY,moved:false,revision:view.revision};
});
document.addEventListener('pointermove',e=>{
  if(!dragging||e.pointerId!==dragging.id)return;
  if(!dragging.moved&&Math.hypot(e.clientX-dragging.x,e.clientY-dragging.y)<5)return;
  const ghost=$('#ghost');
  if(!dragging.moved)document.querySelectorAll(dragging.to).forEach(el=>el.classList.add('target'));
  dragging.moved=true;ghost.hidden=false;ghost.style.left=(e.clientX+8)+'px';ghost.style.top=(e.clientY+8)+'px';
  ghost.textContent=dragging.kind==='hit'?'Carta':dragging.kind==='stand'?'Sto':dragging.amount+' gettoni';
});
document.addEventListener('pointerup',e=>{
  if(!e.isPrimary)return;
  const g=dragging,target=document.elementFromPoint(e.clientX,e.clientY);
  cancelDrag();if(!g?.moved)return;
  suppressClick=true;if(g.revision!==view.revision||!target)return;
  if(g.kind==='chip'&&target.closest('#tray'))setDraft(g.amount);
  else if(g.kind==='tray'&&target.closest('[data-denom]'))setDraft(draft-Number(target.closest('[data-denom]').dataset.denom));
  else if((g.kind==='chip'||g.kind==='tray')&&target.closest('#felt'))bid(g.amount,g.revision);
  else if(['hit','stand'].includes(g.kind)&&target.closest('#felt'))play({type:g.kind,seat:0},g.revision);
});
document.addEventListener('pointercancel',cancelDrag);window.addEventListener('blur',cancelDrag);
$('#tray').addEventListener('wheel',e=>{if(view.legal.bet&&e.deltaY){e.preventDefault();setDraft(draft+(e.deltaY<0?1:-1));}},{passive:false});
document.addEventListener('click',e=>{
  if(suppressClick&&e.detail){suppressClick=false;return;}
  const button=e.target.closest('button');
  if(!button||button.disabled)return;
  if(e.detail>1&&button.matches('#deck,#stand,#felt,#tray,#next'))return;
  wake();
  if(button.matches('.close')){button.closest('dialog').close();return;}
  if(button.dataset.denom){setDraft(draft+Number(button.dataset.denom));return;}
  switch(button.id){
    case 'deck':if(view.legal.hit)play({type:'hit',seat:0});break;
    case 'felt':if(view.legal.stand)play({type:'stand',seat:0});else bid(draft);break;
    case 'stand':if(view.legal.stand)play({type:'stand',seat:0});break;
    case 'tray':bid(draft);break;
    case 'stack':setDraft(view.legal.maxBet);break;
    case 'less':setDraft(draft-1);break;
    case 'clear':setDraft(0);break;
    case 'next':next();break;
    case 'record':openDialog('record-book');break;
    case 'book':openDialog('rules');break;
    case 'restart':case 'replace':openLobby(false);break;
    case 'cancel-start':cancelStart();break;
    case 'resume':entered=true;$('#confirm').close();render();break;
    case 'restart-yes':play({type:'restart',seat:0,difficulty:document.querySelector('input[name=difficulty]:checked').value});break;
    case 'audio':muted=!muted;try{localStorage.setItem('sette-mezzo.mute',muted?'1':'0');}catch{}if(!muted)wake();syncAudio();break;
    case 'demo-button':$('#record-book').close();showDemo();break;
    case 'retry':if(retry){const pending=retry;retry=null;play(pending.action,pending.revision);}break;
  }
});
document.addEventListener('keydown',e=>{
  if(e.repeat && (e.key==='Enter'||e.key===' ') && e.target.closest('button'))e.preventDefault();
  if(e.key==='Escape'&&!document.querySelector('dialog[open]')){cancelDrag();stopDemo();setDraft(0);}
});
document.querySelectorAll('dialog').forEach(d=>{
  d.addEventListener('close',schedule);
  d.addEventListener('click',e=>{
    if(d.id==='confirm'||e.target!==d)return;const b=d.getBoundingClientRect();
    if(e.clientX<b.left||e.clientX>b.right||e.clientY<b.top||e.clientY>b.bottom)d.close();
  });
});
function refresh(){
  const res=table.refresh();
  if(res.changed){const wasLobby=$('#confirm').open;reset();view=res.view;if(!table.saved)entered=false;if(wasLobby||!entered)openLobby(table.saved);set('#notice',res.notice||'Tavolo aggiornato dall’altra scheda.');render();}
  else if(res.notice)set('#notice',res.notice);
}
window.addEventListener('storage',e=>{if(e.key===null||e.key.includes('sette-e-mezzo'))refresh();});
document.addEventListener('visibilitychange',()=>{if(document.hidden){clearTimeout(timer);stopDemo();cancelDrag();}else{refresh();schedule();}});
window.addEventListener('pagehide',()=>{
  closed=true;clearTimeout(timer);stopDemo();cancelDrag();scene?.dispose();scene=null;
  audio?.close().catch(()=>{});audio=null;
});
window.addEventListener('pageshow',()=>{if(closed){closed=false;scene=mountScene($('#scene'));refresh();render();}});
$('#lobby-exit').href=document.querySelector('header a').href;
// Repeated native dismissals may produce a non-cancelable cancel event.
$('#confirm').addEventListener('keydown', event => {
  if (event.key !== 'Escape') return;
  event.preventDefault();
  event.stopPropagation();
  const dialog = event.currentTarget;
  if (dialog.dispatchEvent(new Event('cancel', { cancelable: true }))) dialog.close();
});
$('#confirm').addEventListener('cancel',e=>{e.preventDefault();cancelStart();});
$('#deck-image').src=backImage();syncAudio();render();refresh();openLobby(table.saved);
