import { openTable, chooseNpcAction } from './table.js';
import { cardImage, backImage, cardName, mountScene } from './art.js';

const $ = selector => document.querySelector(selector);
const table = openTable({ lobby: true });
let entered = false;
let view = table.view();
let scene = mountScene($('#scene'));
let chosen = new Set();
let draft = 0;
let armed = false;
let drag = null;
let ignoreClick = false;
let fast = false;
let timer = 0;
let hold = 0;
let closed = false;
let writing = false;
let retry = null;
let audio;
let muted = false;
let demo;
const seatKeys = [];
let handKey = '';
let dealtHand = null;
const titles = { bet1:'Prima puntata', bet2:'Seconda puntata', draw:'Cambio', result:'Mano conclusa', finished:'Sessione conclusa' };
try { muted = localStorage.getItem('poker-mute') === '1'; } catch {}

function node(tag, cls, value) {
  const el = document.createElement(tag);
  if (cls) el.className = cls;
  if (value !== undefined) el.textContent = value;
  return el;
}
function set(id, text) { const el = $(id); if (el.textContent !== String(text)) el.textContent = text; }
function image(id) {
  const img = document.createElement('img');
  img.src = id === null ? backImage() : cardImage(id);
  img.alt = id === null ? 'Carta coperta' : cardName(id);
  img.draggable = false;
  return img;
}
function sound(type) {
  if (!audio || muted || audio.state !== 'running') return;
  const notes = type === 'bet' || type === 'call' ? [720,960] : type === 'next' ? [360,440] : [type === 'check' ? 135 : 275];
  notes.forEach((f,i)=>{
    const time = audio.currentTime + i * .045;
    const oscillator = audio.createOscillator(), envelope = audio.createGain();
    oscillator.type = 'sine'; oscillator.frequency.setValueAtTime(f,time);
    oscillator.frequency.exponentialRampToValueAtTime(f * .6,time+.09);
    envelope.gain.setValueAtTime(.0001,time); envelope.gain.exponentialRampToValueAtTime(.08,time+.008);
    envelope.gain.exponentialRampToValueAtTime(.0001,time+.12);
    oscillator.connect(envelope); envelope.connect(audio.destination);
    oscillator.start(time); oscillator.stop(time+.13);
    oscillator.onended = ()=>{oscillator.disconnect();envelope.disconnect();};
  });
}
function wake() {
  if (muted) return;
  try { audio ??= new AudioContext(); if(audio.state === 'suspended') audio.resume().catch(()=>{}); } catch {}
}
function syncAudio(){ set('#audio',muted?'Suono spento':'Suono'); $('#audio').setAttribute('aria-pressed',String(muted)); }
function actionText(a) {
  const name = view.players[a.seat].name;
  const verbs = {check:'parola',fold:'abbandono',call:'chiamata di '+a.paid,bet:'puntata a '+a.amount,draw:a.count?'cambio di '+a.count:'mano servita'};
  return name+' · '+verbs[a.type];
}
function isWinner(seat) { return view.result?.pots.some(p=>p.winners.includes(seat)); }
function highlights(seat) {
  const hand = view.result?.hands.find(h=>h.seat===seat);
  if(!hand || !isWinner(seat)) return new Set();
  const [category,first,second] = hand.score;
  const ranks = category===2 || category===6 ? [first,second] : [first];
  for (const pot of view.result.pots.filter(p => p.winners.includes(seat))) {
    for (const rival of view.result.hands.filter(h => pot.eligible.includes(h.seat) && h.seat !== seat && h.score[0] === category)) {
      const decisive = hand.score.findIndex((value, i) => value !== rival.score[i]);
      if (decisive > 0) ranks.push(hand.score[decisive]);
      else if (decisive === -1) ranks.push(...hand.score.slice(1));
    }
  }
  return new Set(hand.cards.filter(card => [4,5,8].includes(category) || ranks.includes(card%13+2)));
}
function renderSeat(seat) {
  const p = view.players[seat], el = $('#seat-'+seat);
  const winning = isWinner(seat);
  el.classList.toggle('winner',!!winning);
  el.classList.toggle('active',view.turn === seat);
  el.classList.toggle('folded',p.folded);
  const hand = view.result?.hands.find(h=>h.seat===seat);
  const key = [p.balance,p.cards.join(','),p.cards.length,p.folded,p.drawCount,p.roundBet,view.dealer,view.phase,hand?.name,winning].join('|');
  if (seatKeys[seat] === key) return;
  seatKeys[seat] = key;
  const label = node('div','seat-head');
  label.append(node('span','stamp',p.name[0]),node('span','seat-name',p.name),node('span','funds',p.balance+' f.'));
  if(view.dealer === seat){const mark=node('abbr','dealer','D');mark.title='Mazziere';label.append(mark);}
  const fan = node('div','fan');
  if(seat!==0){
    fan.classList.toggle('shown',p.cards.length>0&&p.cards[0]!==null);
    const marks = highlights(seat);
    for (const [i,id] of p.cards.entries()){
      const card = image(id); card.style.setProperty('--tilt',(i-2)*5+'deg');card.classList.toggle('key',marks.has(id));fan.append(card);
    }
  }
  const foot = node('div','seat-foot');
  const labels = [];
  if(p.folded) labels.push(p.cards.length?'Passato':'Fuori');
  else if(hand) labels.push(hand.name);
  else if(p.balance===0&&!view.result) labels.push('All-in');
  if(!p.folded && p.roundBet>0 && !view.result) labels.push('Sul panno '+p.roundBet);
  if(p.drawCount!==null && p.drawCount!==undefined) labels.push(p.drawCount?'Cambiate '+p.drawCount:'Servito');
  foot.textContent = labels.join(' · ');
  foot.dataset.count = p.drawCount ?? '';
  el.replaceChildren(label);
  if(seat!==0)el.append(fan);
  el.append(foot);
}
function renderHand() {
  const folded=view.players[0].folded;
  const cards = view.players[0].cards, key = cards.join(',')+':'+view.handNumber+':'+folded;
  const group = $('#hand');
  if(handKey !== key) {
    handKey = key;
    group.replaceChildren(...cards.map((id,i)=>{
      const card = node('button','playing-card');card.type='button';card.dataset.card=id;
      const label=folded?'Carta abbandonata':cardName(id);
      card.setAttribute('aria-label',label);card.title=label;
      card.style.setProperty('--index',i);card.append(image(folded?null:id));return card;
    }));
    group.classList.remove('new-deal');
    if (dealtHand !== view.handNumber) {
      dealtHand = view.handNumber;
      void group.offsetWidth;
      group.classList.add('new-deal');
    }
  }
  const marks = highlights(0);
  for(const card of group.children){
    const id = Number(card.dataset.card);
    card.classList.toggle('key',marks.has(id));
    card.classList.toggle('selected',chosen.has(id));card.setAttribute('aria-pressed',String(chosen.has(id)));
    card.disabled=!view.legal.draw;
  }
  set('#exchange-label',chosen.size?'Cambia '+chosen.size+(chosen.size===1?' carta':' carte'):'Tieni tutte e cinque');
  $('#exchange').setAttribute('aria-label',$('#exchange-label').textContent);
  set('#exchange-note',chosen.size?'Consegna insieme':'Zero carte selezionate');
}
document.querySelector('.call-replay').addEventListener('click', () => document.getElementById('deck').click());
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
function updateDecision() {
  const {phase,turn,legal,result,players} = view;
  let reason = '';
  if (result) {
    const main = result.pots[0];
    const names = main.winners.map(seat => seat === 0 ? 'Tu' : players[seat].name).join(' e ');
    if (result.showdown) {
      const hand = result.hands.find(h => h.seat === main.winners[0]);
      reason = (main.winners.length>1?'Piatto principale diviso':'Piatto principale')+' · '+names+' · '+hand.name+'.';
    } else reason = 'Tutti gli altri hanno lasciato. '+(main.winners[0]===0?'Incassi tu':names+' incassa il piatto')+'.';
  }
  if (phase === 'finished') {
    const place = view.standings[0].place;
    const shared = view.standings.filter(row => row.place === place).length > 1;
    showCall('final',place === 1 ? (shared ? 'Primo posto condiviso' : 'Hai vinto la sessione') : 'Hai perso la sessione · '+place+'° posto',
      players[0].balance+' fiches'+(shared?' · A pari merito':'')+'. '+reason);
  } else if (result) {
    const won = result.awards[0];
    showCall('round',won?'Incassi '+won+' fiches':'Il piatto va agli avversari',
      reason+' Clicca Prossima mano.');
  } else if (turn !== 0) showCall('wait','Gioca '+players[turn].name,'Attendi la sua scelta.');
  else if (phase === 'draw') showCall('act','Tocca a te · Cambio','Clicca le carte da cambiare, poi conferma. Puoi tenerle tutte.');
  else {
    const callTotal = players[0].roundBet + legal.callAmount;
    const hint = draft && legal.call && draft === callTotal ? 'Clicca il piatto per vedere con '+legal.callAmount+' fiches.'
      : draft && legal.bet && draft >= legal.minBet ? 'Clicca il piatto per confermare il totale di '+draft+' fiches.'
      : draft ? (legal.bet?'Per '+(view.currentBet?'rilanciare':'puntare')+' servono almeno '+legal.minBet+' fiches in totale.':'Clicca Vedi '+legal.callAmount+' per coprire la chiamata.')
      : legal.call ? 'Vedi con '+legal.callAmount+' fiches'+(legal.bet?', rilancia o':' o')+' lascia la mano.'
      : 'Clicca Parola o prepara una puntata con le fiches.';
    showCall('act','Tocca a te · Puntata',hint);
  }
}
function wallet(){
  updateDecision();
  const {legal,players} = view, bet = legal.bet, canPay = legal.call || bet;
  const base = players[0].roundBet;
  $('#wallet').inert = !!retry;
  $('#wallet').hidden = !canPay;
  const isCall = legal.call && draft===base+legal.callAmount;
  const availableBet = bet && draft>=legal.minBet;
  let potAction = legal.check ? 'Parola' : legal.call ? 'Vedi '+legal.callAmount : '';
  if (draft && !isCall) {
    potAction = availableBet ? (view.currentBet?'Rilancia a ':'Punta ')+draft :
      bet ? 'Minimo '+legal.minBet+' · Preparati '+draft : 'Per vedere servono '+legal.callAmount;
  }
  set('#bet-label',draft ? potAction : '');
  $('#pot-zone').setAttribute('aria-label',['Piatto '+view.pot,potAction].filter(Boolean).join('. '));
  $('#pot-zone').title = potAction || 'Piatto';
  set('#balance',players[0].balance+' fiches');
  set('#draft',draft);
  set('#bounds',canPay ? (bet?'Min '+legal.minBet+' · ':'')+'Max '+legal.maxBet+' · Totale '+draft : 'Impegno nel giro '+base);
  for(const chip of document.querySelectorAll('[data-denom]'))chip.disabled=!canPay||Math.max(base,draft)+Number(chip.dataset.denom)>legal.maxBet;
  $('#stack').disabled=!canPay;
  $('#tray').disabled=!canPay;
  $('#less').disabled=$('#clear').disabled=!draft;
  $('#call').hidden=!legal.call;set('#call','Vedi '+(legal.callAmount ?? legal.toCall));
  $('#felt').hidden=view.phase==='draw'||!!view.result;$('#felt').disabled=!legal.check;
  $('#exchange-group').hidden=view.phase!=='draw';$('#exchange').disabled=!legal.draw;
  $('#fold-hand').disabled=$('#muck').disabled=!legal.fold;
  $('#fold-hand').classList.toggle('armed',armed);
  $('#fold-zone').hidden=!!view.result||view.phase==='draw';
}
function resultText(){
  if(!view.result)return '';
  return view.result.awards.map((a,i)=>a?view.players[i].name+' +'+a:null).filter(Boolean).join(' · ');
}
function render(){
  const {phase,turn,legal,result} = view;
  document.body.dataset.phase=phase;document.body.dataset.turn=turn??'';
  document.body.dataset.revision=view.revision;
  set('#hand-number','Mano '+view.handNumber+' / 8');set('#phase',titles[phase]+' · '+view.difficulty);
  set('#pot',view.pot);
  for(let i=0;i<4;i++)renderSeat(i);
  renderHand();wallet();
  set('#heading',phase==='finished'?'Sessione conclusa':result?(result.showdown?'Showdown':'Mano assegnata'):turn===0?'Tocca a te':view.players[turn].name+' al gioco');
  let hint;
  if(phase==='finished')hint='Hai chiuso al '+view.standings[0].place+'° posto con '+view.players[0].balance+' fiches.';
  else if(result)hint=resultText()+'. Dal mazzo puoi distribuire la prossima mano.';
  else if(turn!==0)hint='Tieni premuto il panno per accelerare il turno avversario.';
  else if(phase==='draw')hint='Sfila le carte da cambiare, poi consegna la scelta. Puoi anche restare servito.';
  else if(armed)hint='Porta la mano coperta su Abbandona. Un clic sulla mano annulla.';
  else if(legal.call)hint='Per vedere servono '+legal.callAmount+' fiches. Puoi anche lasciare la mano'+(legal.bet?' o rilanciare.':'.');
  else hint='Bussa sul panno per dare la parola o porta una puntata nel piatto.';
  set('#status',hint);set('#action-hint',turn===0?' '+hint:'');$('#show-gesture').hidden=turn!==0 || !!result;
  $('#deck').hidden=!result;set('#deck-label',phase==='finished'?'Nuova sessione':'Prossima mano');
  $('#result').hidden=!result;set('#winners',resultText());
  $('#log').replaceChildren(...(view.actions.length?view.actions.slice(-4).map(a=>node('li','',actionText(a))):[node('li','','Ante raccolti · '+view.pot+' fiches')]));
  $('#retry').hidden=!retry;
  schedule();
}
function report(){
  const r = view.result;if(!r)return;
  set('#report-title',r.showdown?'Mani allo showdown':'Assegnazione della mano');
  const rows = [];
  for(const h of r.hands){rows.push(node('div','result-row',view.players[h.seat].name+' · '+h.name+' · '+h.cards.map(cardName).join(', ')));}
  r.pots.forEach((pot,i)=>{
    rows.push(node('div','result-row',(i?'Piatto laterale '+i:'Piatto principale')+' · '+pot.amount+' fiches'));
    rows.push(node('div','',pot.shares.map(s=>view.players[s.seat].name+' +'+s.amount).join(' · ')));
  });
  r.refunds.forEach(f=>rows.push(node('div','result-row','Restituzione a '+view.players[f.seat].name+' · '+f.amount)));
  if(view.phase==='finished'){
    rows.push(node('h3','','Classifica finale'));
    view.standings.toSorted((a,b)=>a.place-b.place).forEach(s=>rows.push(node('div','result-row',s.place+'° · '+s.name+' · '+s.balance+' fiches')));
  }
  $('#report-body').replaceChildren(...rows);openDialog('report');
}
function openDialog(id){
  cancelGesture();clearTimeout(timer);$('#'+id).showModal();
}
function canSchedule(){return entered&&!closed&&!document.hidden&&!document.querySelector('dialog[open]')&&!retry;}
function schedule(){
  clearTimeout(timer);
  if(!canSchedule()||view.turn===null||view.turn===0)return;
  const revision=view.revision;
  timer=setTimeout(()=>{
    if(!canSchedule()||revision!==view.revision)return;
    const npc=table.npcView();
    if(npc){const action=chooseNpcAction(npc);if(action)play(action,revision);}
  },fast?90:650);
}
function reset(){
  chosen.clear();draft=0;armed=false;retry=null;
  seatKeys.length=0;handKey='';cancelGesture();
  document.querySelectorAll('dialog[open]').forEach(dialog=>dialog.close());
}
async function play(action,revision=view.revision){
  if(retry || (!entered && action.type!=='restart'))return;
  if(writing){schedule();return;}
  writing=true;
  const old=view;
  let res;
  try {
    const commit = ()=>action.type==='restart'?table.restart(revision,action.difficulty):table.act(action,revision);
    res = navigator.locks ? await navigator.locks.request('poker-table-write',commit) : commit();
  } catch(error){res={ok:false,reason:'storage',message:error.message,view:table.view()};}
  finally{writing=false;}
  view=res.view;
  if(!table.saved)entered=false;
  if(!res.ok && action.type==='restart'){
    retry=null;showLobby(!entered && table.saved);set('#lobby-error',res.message);return;
  }
  if(!res.ok){
    if(res.reason==='stale'){reset();if(!entered)showLobby(table.saved);}
    else if(res.reason==='storage')retry={action,revision};
    set('#notice',res.message);render();return;
  }
  if(action.type==='restart')entered=true;
  if(action.type==='restart'||action.type==='next')reset();
  draft=0;chosen.clear();armed=false;set('#notice','');
  sound(action.type);render();
  animateMove(old,action);
  if(action.type==='check'){
    const felt=$('#felt');felt.classList.remove('pulse');void felt.offsetWidth;felt.classList.add('pulse');
  }
}
function animateMove(old,action){
  if(matchMedia('(prefers-reduced-motion: reduce)').matches)return;
  if(view.result&&!old.result&&view.result.showdown){
    view.result.revealOrder.forEach((seat,index)=>{
      const cards=seat===0?$('#hand'):$('#seat-'+seat+' .fan');
      cards?.animate([{opacity:0,transform:'translateY(4px)'},{opacity:1,transform:'translateY(0)'}],{duration:220,delay:index*110,fill:'backwards',easing:'ease-out'});
    });
  }
  if(action.type==='draw'&&action.cards.length){
    if (action.seat === 0) {
      const slots = [...$('#hand').children];
      for (const [i, id] of old.players[0].cards.entries()) {
        if (!action.cards.includes(id)) continue;
        const slot = slots[i];
        const frame = slot.getBoundingClientRect();
        const outgoing = image(id);
        outgoing.setAttribute('aria-hidden', 'true');
        Object.assign(outgoing.style, {
          position: 'fixed', pointerEvents: 'none', zIndex: 5,
          left: frame.x+'px', top: frame.y+'px', width: frame.width+'px', height: frame.height+'px',
        });
        document.body.append(outgoing);
        const discard = outgoing.animate([
          { transform: 'translateY(-44%)', opacity: 1 },
          { transform: 'translateY(-100%) scale(.78)', opacity: 0 },
        ], { duration: 230, easing: 'ease-in', fill: 'both' });
        discard.onfinish = discard.oncancel = () => outgoing.remove();
        slot.animate([{ transform: 'translateY(-85%)', opacity: 0 }, { opacity: 1 }],
          { duration: 260, delay: 210, easing: 'ease-out', fill: 'backwards' });
      }
      return;
    }
    const source=$('#pot-zone').getBoundingClientRect();
    const target=(action.seat===0?$('#hand'):$('#seat-'+action.seat+' .fan')).getBoundingClientRect();
    const x=source.x+source.width/2,y=source.y+source.height/2;
    for(let i=0;i<action.cards.length;i++){
      const card=image(null);card.className='dealing-back';card.setAttribute('aria-hidden','true');
      card.style.left=x+'px';card.style.top=y+'px';document.body.append(card);
      const dx=target.x+target.width/2-x+i*3,dy=target.y+target.height/2-y;
      const move=card.animate([{transform:'scale(.7)',opacity:.85},{transform:'translate('+dx+'px,'+dy+'px) scale(.8)',opacity:0}],{duration:330,delay:i*40,fill:'both',easing:'ease-out'});
      move.onfinish=move.oncancel=()=>card.remove();
    }
  }
}
function setDraft(value){
  if(!(view.legal.bet||view.legal.call))return;
  draft=value<=view.players[0].roundBet?0:Math.min(view.legal.maxBet,value);
  wallet();
}
function bid(amount, revision=view.revision){
  const legal=view.legal;
  if(legal.call&&amount===view.players[0].roundBet+legal.callAmount){play({type:'call',seat:0},revision);return;}
  if(!legal.bet||amount<legal.minBet||amount>legal.maxBet){
    set('#notice',legal.bet?'Prepara un totale da '+legal.minBet+' a '+legal.maxBet+' fiches.':'Scegli una chiamata pari alla posta dovuta.');return;
  }
  play({type:'bet',seat:0,amount},revision);
}
function select(id){if(!view.legal.draw)return;if(chosen.has(id))chosen.delete(id);else chosen.add(id);renderHand();}
function exchange(revision=view.revision){if(view.legal.draw)play({type:'draw',seat:0,cards:[...chosen]},revision);}

function cancelGesture(){
  drag=null;clearTimeout(hold);
  if(fast){fast=false;schedule();}
  $('#ghost').hidden=true;
  document.querySelectorAll('.target').forEach(el=>el.classList.remove('target'));
}
function gestureFor(button){
  if(!button||button.disabled)return null;
  const base=Math.max(draft,view.players[0].roundBet);
  if(button.dataset.card!==undefined&&view.legal.draw)return {kind:'card',id:Number(button.dataset.card),label:cardName(Number(button.dataset.card)),to:'#exchange'};
  if(button.dataset.denom)return {kind:'chip',amount:Math.min(view.legal.maxBet,base+Number(button.dataset.denom)),to:'#tray,#pot-zone'};
  if(button.id==='stack')return {kind:'chip',amount:view.legal.maxBet,to:'#tray,#pot-zone'};
  if(button.id==='tray')return {kind:'tray',amount:draft,to:'#pot-zone,[data-denom]'};
  if(button.id==='call')return {kind:'call',label:'Chiama '+view.legal.callAmount,to:'#pot-zone'};
  if(button.id==='fold-hand')return {kind:'fold',label:'Mano coperta',to:'#muck'};
  if(button.id==='exchange')return {kind:'exchange',label:chosen.size?'Cambio di '+chosen.size:'Mano servita',to:'#pot-zone'};
  if(button.id==='deck')return {kind:'deck',label:$('#deck-label').textContent,to:'#pot-zone'};
  return null;
}
document.addEventListener('pointerdown',e=>{
  if(e.button!==0||!e.isPrimary)return;
  ignoreClick=false;wake();
  if(e.target.closest('#arena')&&view.turn!==0&&view.turn!==null){
    clearTimeout(hold);hold=setTimeout(()=>{fast=true;schedule();},380);
  }
  const gesture=gestureFor(e.target.closest('button'));
  if(!gesture)return;
  drag={...gesture,x:e.clientX,y:e.clientY,idPointer:e.pointerId,revision:view.revision,moved:false};
});
document.addEventListener('pointermove',e=>{
  if(!drag||drag.idPointer!==e.pointerId)return;
  if(!drag.moved&&Math.hypot(e.clientX-drag.x,e.clientY-drag.y)<5)return;
  if(!drag.moved)document.querySelectorAll(drag.to).forEach(el=>el.classList.add('target'));
  drag.moved=true;
  const ghost=$('#ghost');ghost.hidden=false;ghost.style.left=e.clientX+'px';ghost.style.top=e.clientY+'px';
  ghost.textContent=drag.label??(drag.amount+' fiches');
});
document.addEventListener('pointerup',e=>{
  if(!e.isPrimary)return;
  const gesture=drag,target=document.elementFromPoint(e.clientX,e.clientY);
  cancelGesture();
  if(!gesture?.moved)return;
  ignoreClick=true;
  if(gesture.revision!==view.revision||!target)return;
  const {kind,amount,revision}=gesture;
  if(kind==='card'&&target.closest('#exchange,#exchange-group'))select(gesture.id);
  else if(kind==='chip'&&target.closest('#tray'))setDraft(amount);
  else if(kind==='tray'&&target.closest('[data-denom]'))setDraft(draft-Number(target.closest('[data-denom]').dataset.denom));
  else if((kind==='chip'||kind==='tray')&&target.closest('#pot-zone'))bid(amount,revision);
  else if(kind==='call'&&target.closest('#pot-zone'))play({type:'call',seat:0},revision);
  else if(kind==='fold'&&target.closest('#muck'))play({type:'fold',seat:0},revision);
  else if(kind==='exchange'&&target.closest('#pot-zone'))exchange(revision);
  else if(kind==='deck'&&target.closest('#pot-zone'))nextHand();
});
document.addEventListener('pointercancel',cancelGesture);
window.addEventListener('blur',cancelGesture);
$('#tray').addEventListener('wheel',e=>{
  if(!e.deltaY||!(view.legal.bet||view.legal.call))return;
  e.preventDefault();setDraft(Math.max(draft,view.players[0].roundBet)+(e.deltaY<0?1:-1));
},{passive:false});
function nextHand(){if(view.phase==='finished')showLobby(false);else if(view.legal.next)play({type:'next',seat:0});}
function showGesture(){
  const a=view.legal.draw?$('#hand .playing-card'):view.legal.check?$('#felt'):$('#tray');
  const b=view.legal.draw?$('#exchange'):view.legal.check?$('#felt'):$('#pot-zone');
  if(!a||!b)return;
  const from=a.getBoundingClientRect(),to=b.getBoundingClientRect(),el=$('#demo');
  demo?.cancel();el.hidden=false;el.style.left=from.left+from.width/2-9+'px';el.style.top=from.top+from.height/2-12+'px';
  const dx=to.left+to.width/2-from.left-from.width/2,dy=to.top+to.height/2-from.top-from.height/2;
  demo=el.animate([{transform:'translate(0,-6px)',opacity:0},{transform:'translate(0,0)',opacity:1,offset:.24},{transform:'translate('+dx+'px,'+dy+'px)',opacity:1,offset:.85},{transform:'translate('+dx+'px,'+dy+'px)',opacity:0}],{duration:1250,iterations:2,easing:'ease-in-out'});
  const current=demo;demo.onfinish=demo.oncancel=()=>{if(current===demo)el.hidden=true;};
}
document.addEventListener('click',e=>{
  if(ignoreClick&&e.detail){ignoreClick=false;return;}
  const button=e.target.closest('button');
  if(!button){
    if(e.detail===1&&e.target.matches('#arena,#center')&&view.legal.check)play({type:'check',seat:0});
    return;
  }
  if(button.disabled)return;
  if(e.detail>1&&button.matches('#felt,#pot-zone,#exchange,#deck,#muck,#tray,#call'))return;
  wake();
  if(button.matches('.close,.close-other')){button.closest('dialog').close();return;}
  if(button.dataset.denom){setDraft(Math.max(draft,view.players[0].roundBet)+Number(button.dataset.denom));return;}
  if(button.dataset.card!==undefined){select(Number(button.dataset.card));return;}
  switch(button.id){
    case 'felt': if(view.legal.check)play({type:'check',seat:0});break;
    case 'stack':setDraft(view.legal.maxBet);break;
    case 'less':setDraft(draft-1);break;
    case 'clear':setDraft(0);break;
    case 'tray':bid(draft);break;
    case 'pot-zone':if(draft)bid(draft);else if(view.legal.call)play({type:'call',seat:0});else if(view.legal.check)play({type:'check',seat:0});break;
    case 'call':if(view.legal.call)play({type:'call',seat:0});break;
    case 'fold-hand':armed=!armed;render();break;
    case 'muck':if(armed){play({type:'fold',seat:0});}else{armed=true;render();set('#notice','La mano è sollevata. Conferma su Abbandona oppure riappoggiala.');}break;
    case 'exchange':exchange();break;
    case 'deck':nextHand();break;
    case 'open-journal':openDialog('journal-dialog');break;
    case 'book':openDialog('rules');break;
    case 'details':report();break;
    case 'restart':showLobby(false);break;
    case 'new-match':showLobby(false);break;
    case 'resume':entered=true;$('#confirm').close();render();break;
    case 'cancel-lobby':if(entered)$('#confirm').close();else showLobby(true);break;
    case 'restart-yes':retry=null;play({type:'restart',seat:0,difficulty:$('#confirm input:checked').value});break;
    case 'audio':muted=!muted;try{localStorage.setItem('poker-mute',muted?'1':'0');}catch{}if(!muted)wake();syncAudio();break;
    case 'show-gesture':$('#journal-dialog').close();showGesture();break;
    case 'retry':if(retry){const pending=retry;retry=null;play(pending.action,pending.revision);}break;
  }
});
document.addEventListener('keydown',e=>{
  if(e.key==='Escape'&&!document.querySelector('dialog[open]')){
    cancelGesture();chosen.clear();draft=0;armed=false;render();
  }
});
document.querySelectorAll('dialog').forEach(dialog=>{
  dialog.addEventListener('close',schedule);
  dialog.addEventListener('click',e=>{
    if(e.target!==dialog || dialog.id==='confirm')return;
    const r=dialog.getBoundingClientRect();
    if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)dialog.close();
  });
});
function refresh(){
  const res=table.refresh();
  if(res.changed){reset();view=res.view;if(!table.saved)entered=false;set('#notice',res.notice||'Sessione aggiornata dall’altra scheda.');render();if(!entered)showLobby(table.saved);}
  else if(res.notice)set('#notice',res.notice);
}
window.addEventListener('storage',e=>{if(e.key===null||e.key.startsWith('browser-games.poker.'))refresh();});
document.addEventListener('visibilitychange',()=>{
  if(document.hidden){clearTimeout(timer);cancelGesture();}
  else{refresh();schedule();}
});
window.addEventListener('pagehide',()=>{
  closed=true;clearTimeout(timer);cancelGesture();demo?.cancel();scene?.dispose();scene=null;
  audio?.close().catch(()=>{});audio=null;
});
window.addEventListener('pageshow',()=>{
  if(!closed)return;
  closed=false;scene=mountScene($('#scene'));refresh();render();
});
function showLobby(resume){
  clearTimeout(timer);
  $('#saved-game').hidden=!resume;
  $('#level-choice').hidden=resume;
  $('#replace-warning').hidden=!table.saved;
  $('#cancel-lobby').hidden=!entered&&!table.saved;
  $('#confirm input[value="'+view.difficulty+'"]').checked=true;
  set('#saved-level','Partita salvata · '+view.difficulty);
  set('#lobby-error','');
  if(!$('#confirm').open)openDialog('confirm');
}
// Repeated native dismissals may produce a non-cancelable cancel event.
$('#confirm').addEventListener('keydown', event => {
  if (event.key !== 'Escape') return;
  event.preventDefault();
  event.stopPropagation();
  const dialog = event.currentTarget;
  if (dialog.dispatchEvent(new Event('cancel', { cancelable: true }))) dialog.close();
});
$('#confirm').addEventListener('cancel',e=>{if(!entered)e.preventDefault()});
syncAudio();render();refresh();showLobby(table.saved);
