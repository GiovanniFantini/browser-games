import { openTable, chooseNpcAction } from './table.js';
import { cardImage, cardName, backImage, mountScene } from './art.js';

const $ = selector => document.querySelector(selector);
const $$ = selector => Array.from(document.querySelectorAll(selector));
const streets = {preflop:'Preflop',flop:'Flop',turn:'Turn',river:'River'};
const table = openTable({ lobby: true });
$('#lobby-exit').href = $('#exit').href;
let entered = false;
let view = table.view();
let scene = mountScene($('#scene'));
let peek = false, watching = false, chosenSeat = null, draft = 0;
let busy = false, paused = false, retry = null, gesture = null, suppressClick = false;
let timer, holdTimer, demoTimer, fast = false, until = 0, audio, muted = false;
const animations = new Set();
const reduced = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
try { muted = localStorage.getItem('texas-holdem-muted') === '1'; } catch {}

function txt(selector, value) {
  const element = typeof selector === 'string' ? $(selector) : selector;
  if (element.textContent !== String(value)) element.textContent = value;
}
function make(tag, cls, value) {
  const element = document.createElement(tag);
  if (cls) element.className = cls;
  if (value !== undefined) element.textContent = value;
  return element;
}
function fiches(amount) { return amount+' '+(amount === 1 ? 'fiche' : 'fiches'); }
function potName(pot, i) {
  if(pot.refund)return view.phase==='play'?'Quota ancora da coprire':'Quota non vista';
  return i ? 'Laterale '+i : 'Principale';
}
function focusedWinner() {
  const pot = view.phase==='pay' ? view.pots[view.payments.length] : view.payments.findLast(paid => !paid.refund);
  return chosenSeat ?? (pot && !pot.refund ? pot.winners[0] : null);
}
function bestCards() {
  return view.showdown ? view.players[focusedWinner()]?.best?.cards ?? [] : [];
}
function cardElement(slot, id, key, marked) {
  let img = slot.querySelector('img');
  if (!img) { img=make('img','card'); img.draggable=false; slot.append(img); }
  const token = id === null ? 'back' : String(id);
  if (img.dataset.card !== token) {
    img.src=id===null ? backImage() : cardImage(id);
    img.alt=id===null ? 'Carta coperta' : cardName(id);
    img.title=img.alt; img.dataset.card=token;
  }
  img.dataset.slot=key;
  img.classList.toggle('best',marked);
  return img;
}
function renderBoard(marked) {
  const board=$('#board');
  for (let i=0;i<5;i++) {
    let slot=board.children[i];
    if (!slot) { slot=make('div','board-slot'); board.append(slot); }
    if (i<view.board.length) cardElement(slot,view.board[i],'board-'+i,marked.includes(view.board[i]));
    else slot.replaceChildren();
  }
}
function renderSeat(p, marked) {
  const seat=$('#seat-'+p.seat);
  const own=p.seat===0, out=p.place>1;
  seat.classList.toggle('active',view.turn===p.seat);
  seat.classList.toggle('folded',p.folded); seat.classList.toggle('out',out);
  const label=seat.querySelector('.seat-name');
  const badges=[...(view.dealer===p.seat?['D']:[]),...(view.smallBlindSeat===p.seat?['PB']:[]),...(view.bigBlindSeat===p.seat?['GB']:[])];
  const name=own?'Tu':p.name, tag=name+' '+badges.join(' ');
  if(label.dataset.label!==tag) {
    label.replaceChildren(document.createTextNode(name)); label.dataset.label=tag;
    for(const badge of badges) label.append(make('span','badge '+(badge==='D'?'dealer-badge':'blind-badge'),badge));
  }
  const lane=seat.querySelector('.cards');
  const showOwn = peek || (view.showdown && !p.folded);
  if(own) {
    lane.disabled=!p.cards.length; lane.setAttribute('aria-pressed',String(view.showdown && p.best ? focusedWinner()===p.seat : showOwn));
    lane.setAttribute('aria-label',showOwn&&p.cards.length ? 'Le tue carte: '+p.cards.map(cardName).join(', ') : 'Consulta le tue carte');
  }
  if (lane.childElementCount!==p.cards.length) {
    lane.replaceChildren(...p.cards.map(()=>make('span','pocket')));
  }
  p.cards.forEach((card,i)=>{
    const id=own&&!showOwn?null:card;
    cardElement(lane.children[i],id,'seat-'+p.seat+'-'+i,p.seat===focusedWinner() && id!==null && marked.includes(id));
  });
  const wager=seat.querySelector('.seat-wager');
  wager.hidden=view.phase!=='play' || !p.streetBet;
  txt(wager, p.streetBet);
  wager.setAttribute('aria-label','Posta di '+p.name+', '+fiches(p.streetBet));
  const nextPot=view.phase==='pay' ? view.pots[view.payments.length] : null;
  seat.classList.toggle('contender', Boolean(nextPot && nextPot.eligible.includes(p.seat)));
  const state=out ? p.place+'° posto' : p.folded?'Passato':p.allIn?'All-in':'';
  txt(seat.querySelector('.seat-detail'),fiches(p.balance)+(state?' · '+state:''));
  seat.title=view.showdown && p.best ? p.name+' · '+p.best.name : '';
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
function panel() {
  const p=view.players[0], place=p.place;
  if (view.phase==='finished') {
    const winner=view.players[view.winners[0]];
    return ['Torneo concluso',winner.seat===0?'Hai vinto il torneo':'Hai perso il torneo · '+place+'° posto',winner.seat===0?'Hai raccolto tutte le 600 fiches.':winner.name+' ha raccolto tutte le 600 fiches.'];
  }
  if(view.phase==='pay') {
    const next=view.pots[view.payments.length];
    const awards=next.awards.map(a=>view.players[a.seat].name+' +'+a.amount).join(', ');
    const focus=view.players[focusedWinner()];
    const explanation=next.refund?'Restituzione a '+awards+'.':(next.winners.length>1?'Divisione: ':'Vince ')+awards+'.';
    const hand=view.showdown && focus?.best && !next.refund?' '+focus.name+' · '+focus.best.name+'. Tocca un posto per le sue cinque carte.':'';
    return [view.showdown?'Showdown':'Mano conclusa',next.refund?'Restituisci la quota':'Assegna il piatto',potName(next,view.payments.length)+' da '+fiches(next.amount)+'. '+explanation+hand];
  }
  if(view.phase==='result') return ['Mano conclusa',place>1?'Sei fuori dal torneo · '+place+'° posto':'Mano conclusa', place>1?'Puoi seguire il tavolo fino al vincitore o iniziare un nuovo torneo.':'Tocca il mazzo per distribuire la mano successiva.'];
  if(view.turn===0) return [streets[view.street],'A te la parola',view.legal.check?'Puoi bussare per restare in gioco, puntare se disponibile o passare.':'Per restare in gioco servono '+fiches(view.legal.callAmount)+'. Puoi vedere, rilanciare se disponibile o passare.'];
  const next=view.players[view.turn];
  return [streets[view.street],next.name+' ha la parola',place>1?'Sei al '+place+'° posto. Puoi seguire il torneo o cominciarne un altro.':'La decisione spetta a '+next.name+'. Tieni premuto sul tavolo per accelerare.'];
}
function render() {
  txt('#level',view.difficulty);
  const legal=view.legal, human=view.players[0], marked=bestCards();
  Object.assign(document.body.dataset,{phase:view.phase,turn:String(view.turn),street:view.street,round:String(view.round),revision:String(view.revision)});
  renderBoard(marked); view.players.forEach(p=>renderSeat(p,marked));
  txt('#round','Mano '+view.round); txt('#blinds','Bui '+view.smallBlind+' / '+view.bigBlind);
  txt('#street',view.showdown?'Showdown':streets[view.street]);txt('#pot-value','Piatto '+view.pot);
  const [phase,heading,status]=panel();
  const announceDetails = view.phase==='pay' || (view.phase==='play' && view.turn===0);
  const announcement = announceDetails ? heading+'. '+status : view.phase==='play' ? '' : heading;
  const returnToYou = refund => view.payments.filter(p => Boolean(p.refund)===refund)
    .flatMap(p=>p.awards).filter(a=>a.seat===0).reduce((sum,a)=>sum+a.amount,0);
  const resultLine = 'Dai piatti '+fiches(returnToYou(false))+' · Resto '+fiches(returnToYou(true))+' · Stack '+fiches(human.balance)+'.';
  let myMove;
  if (draft && !legal.raise && legal.call) {
    myMove = 'Chiami all-in con le tue ultime '+fiches(legal.callAmount)+'. Clicca Conferma all-in oppure annulla.';
  } else if (draft && draft < legal.minRaiseTo) {
    myMove = 'Hai preparato '+fiches(draft)+'. Per rilanciare aggiungi almeno '+fiches(legal.minRaiseTo-draft)+' o annulla.';
  } else if (draft) {
    myMove = 'Clicca il piatto per '+(view.currentBet?'rilanciare':'puntare')+' a '+fiches(draft)+' in totale, oppure annulla.';
  } else {
    myMove = legal.check ? 'Clicca Parola per continuare senza aggiungere fiches.' : 'Vedi '+fiches(legal.callAmount)+(legal.callAmount===human.balance?' (all-in)':'')+' oppure lascia la mano.';
  }
  showCall(view.phase==='finished'?'final':view.phase==='result'?'round':view.turn===0?'act':'wait',
    view.phase==='play' && view.turn===0?'Tocca a te · '+streets[view.street]:heading,
    view.phase==='result'?resultLine+' '+status:view.phase==='play' && view.turn===0?myMove:status);
  txt('#turn-announcement',announcement);
  txt('#outcome',view.phase==='play'?'':heading);txt('#phase',phase);txt('#heading',heading);txt('#status',status);
  txt('#balance',fiches(human.balance));txt('#street-label',streets[view.street]);
  txt('#audio',muted?'Suono spento':'Suono');$('#audio').setAttribute('aria-pressed',String(!muted));
  $('#wager').hidden=!legal.raise && !(legal.call && legal.callAmount===human.balance);
  const amount=draft || legal.minRaiseTo || human.streetBet;
  txt('#draft',amount);$('#draft').disabled=!draft || !!retry;$('#clear').disabled=!draft||!!retry;
  const raiseWord=view.currentBet?'Rilancia':'Punta';
  txt('#raise',raiseWord+' a '+amount+(legal.raise && amount<legal.minRaiseTo?' · Min '+legal.minRaiseTo:'')); txt('#call',draft&&!legal.raise&&legal.callAmount===human.balance?'Conferma all-in '+legal.callAmount:legal.callAmount===human.balance?'Vedi all-in '+legal.callAmount:'Vedi '+legal.callAmount);
  const locked=!!retry||busy;
  $('#restart').disabled=locked;$('#restart-yes').disabled=locked;
  for(const action of ['fold','call','check','raise','next']) {
    const el=$('#'+action);el.hidden=!legal[action];el.disabled=locked||(action==='raise'&&amount<legal.minRaiseTo);
  }
  const nextPot=view.pots[view.payments.length];
  txt('#restart', human.place>1 && view.phase!=='finished' ? 'Nuovo torneo' : '↻');
  txt('#next',view.phase==='pay'?(nextPot?.refund?'Restituisci ':'Assegna ')+(nextPot?.amount||0):'Distribuisci');
  $('#watch').hidden=!(human.place>1 && view.phase!=='finished');txt('#watch',watching?'Ferma il seguito':'Segui il torneo');
  if(view.phase==='finished') { $('#next').hidden=false;$('#next').disabled=locked;txt('#next','Nuovo torneo'); }
  txt('#turn-note',view.phase==='play'&&view.turn!==0&&!human.place?'Turno di '+view.players[view.turn].name:'');
  $('#turn-note').hidden=!$('#turn-note').textContent;
  $$('[data-denom]').forEach(chip=>chip.disabled=locked||!legal.raise||draft>=legal.maxRaiseTo);
  $('#allin').disabled=locked||(!legal.raise && !(legal.call && legal.callAmount===human.balance));
  const pendingCall=draft&&!legal.raise&&legal.call&&legal.callAmount===human.balance;
  txt('#bounds',pendingCall?'All-in preparato. Conferma con Vedi o annulla con ×.':legal.raise?'Totale da '+legal.minRaiseTo+' a '+legal.maxRaiseTo+' · già sul panno '+human.streetBet:'Sul panno in questa strada '+human.streetBet);
  $('#demo').hidden=view.turn!==0||view.phase!=='play';
  const pots=$('#pots');pots.replaceChildren();if(!view.pots.length)txt(pots,'In attesa delle poste.');
  const provisional=view.phase==='play'&&!view.players.some(p=>p.allIn&&!p.folded);
  const layers=$('#pot-layers');
  layers.replaceChildren();
  if(!provisional && view.pots.length>1) {
    view.pots.forEach((pot,i)=>{
      const label=pot.refund?'Resto':potName(pot,i);
      const marker=make('span','layer',label+' · '+pot.amount);
      marker.dataset.layer=i;
      marker.title=pot.eligible.map(seat=>view.players[seat].name).join(', ');
      marker.classList.toggle('paid', i<view.payments.length);
      marker.classList.toggle('current', view.phase==='pay' && i===view.payments.length);
      layers.append(marker);
    });
  }
  if(provisional) {
    const row=make('div','entry');row.append(make('span','','Poste in gioco'),make('span','',fiches(view.pot)));pots.append(row);
  }
  if(!provisional)view.pots.forEach((pot,i)=>{
    const row=make('div','entry');row.append(make('span','',potName(pot,i)+' · '+pot.eligible.map(seat=>view.players[seat].name).join(', ')),make('span','',fiches(pot.amount)));pots.append(row);
  });
  const payments=$('#payments');payments.replaceChildren();
  view.payments.forEach((pot,i)=>{
    const row=make('div','entry');row.append(make('span','',potName(pot,i)),make('span','',pot.awards.map(a=>view.players[a.seat].name+' +'+a.amount).join(', ')));payments.append(row);
  });
  $('#retry').hidden=!retry;
  if(view.volatile)txt('#notice','Partita in memoria: la ricarica perde i progressi.');
}
function track(effect) {
  animations.add(effect);if(fast)effect.playbackRate=4;
  effect.finished.catch(()=>{}).finally(()=>animations.delete(effect));return effect;
}
function animateCards(old) {
  if(reduced())return 0;
  let time=0;
  function flip(img,delay,arrival) {
    if(!img)return;
    const start=arrival?'translateY(-28px) rotate(-7deg) scale(.8)':'scaleX(.05)';
    track(img.animate([{transform:start,opacity:.08},{transform:'none',opacity:1}],{duration:225,delay,fill:'backwards',easing:'ease-out'}));
    time=Math.max(time,delay+225);
  }
  if(!old||old.round!==view.round) {
    for(let i=0;i<2;i++) for(let j=1;j<=6;j++) {
      const seat=(view.dealer+j)%6;
      flip($('[data-slot="seat-'+seat+'-'+i+'"]'),(i*6+j-1)*32,true);
    }
  } else {
    for(let i=old.board.length;i<view.board.length;i++)flip($('[data-slot="board-'+i+'"]'),(i-old.board.length)*85,true);
    if(view.showdown&&!old.showdown) for(const p of view.players.filter(p=>!p.folded)) {
      p.cards.forEach((_,i)=>flip($('[data-slot="seat-'+p.seat+'-'+i+'"]'),time?110:0,false));
    }
    if(old.phase==='play' && (old.street!==view.street || view.phase==='pay')) {
      for(const player of old.players) {
        const updated=view.players[player.seat];
        const amount=player.streetBet+updated.contribution-player.contribution;
        if(!amount) continue;
        const seat=$('#seat-'+player.seat);
        moveChip(seat, $('#pot'), String(amount), 290);
        time=Math.max(time,290);
      }
    }
    for(const [index,pot] of view.payments.slice(old.payments.length).entries())for(const award of pot.awards) {
      const source=$('[data-layer="'+(old.payments.length+index)+'"]') || $('#pot');
      moveChip(source,$('#seat-'+award.seat),(pot.refund?'Resto +':'+')+award.amount,370);
      time=Math.max(time,370);
    }
  }
  return time;
}
function moveChip(source,destination,label,duration) {
  const from=source.getBoundingClientRect(),to=destination.getBoundingClientRect();
  const token=make('div','flying-chip',label);
  document.body.append(token);
  const x=to.x+to.width/2, y=to.y+to.height/2;
  token.style.left=x+'px';
  token.style.top=y+'px';
  const dx=from.x+from.width/2-x, dy=from.y+from.height/2-y;
  const effect=track(token.animate([
    {transform:'translate(calc(-50% + '+dx+'px),calc(-50% + '+dy+'px))',opacity:1},
    {transform:'translate(-50%,-50%)',opacity:.25}
  ],{duration,easing:'ease-out'}));
  effect.finished.catch(()=>{}).finally(()=>token.remove());
}
function sound(type) {
  if(muted||!audio||audio.state!=='running')return;
  const osc=audio.createOscillator(),gain=audio.createGain(),now=audio.currentTime;
  osc.frequency.setValueAtTime(['call','raise','next'].includes(type)?670:275,now);osc.frequency.exponentialRampToValueAtTime(150,now+.06);
  gain.gain.setValueAtTime(.035,now);gain.gain.exponentialRampToValueAtTime(.0001,now+.08);
  osc.connect(gain);gain.connect(audio.destination);osc.start();osc.stop(now+.09);osc.onended=()=>{osc.disconnect();gain.disconnect();};
}
function openLobby(resume = false){
  clearTimeout(timer);
  const dialog = $('#confirm'), saved = table.saved, choose = !(resume && saved);
  txt('#lobby-notice',table.notice || '');
  $('#resume').hidden = $('#new-match').hidden = choose;
  $('#levels').hidden = $('#restart-yes').hidden = !choose;
  $('#saved-level').hidden = choose;
  txt('#saved-level','Torneo salvato · Difficoltà ' + view.difficulty);
  $('#replace-warning').hidden = !(choose && saved);
  $('#cancel-lobby').hidden = !choose || (!entered && !saved);
  $('#levels input[value="' + view.difficulty + '"]').checked = true;
  if (!dialog.open) dialog.showModal();
}
// Repeated native dismissals may produce a non-cancelable cancel event.
$('#confirm').addEventListener('keydown', event => {
  if (event.key !== 'Escape') return;
  event.preventDefault();
  event.stopPropagation();
  const dialog = event.currentTarget;
  if (dialog.dispatchEvent(new Event('cancel', { cancelable: true }))) dialog.close();
});
$('#confirm').addEventListener('cancel',e=>{ if (!entered) e.preventDefault(); });
function schedule(){
  clearTimeout(timer);
  if(!entered||paused||retry||busy||document.hidden||$('dialog[open]'))return;
  const npc=view.phase==='play'&&view.turn!==0;
  if(!npc&&!(view.legal.next&&watching&&view.players[0].place>1))return;
  const revision=view.revision,wait=fast||reduced()?65:430;
  timer=setTimeout(()=>{
    if(revision!==view.revision||paused||$('dialog[open]'))return;
    const action=npc?chooseNpcAction(table.npcView()):{type:'next',seat:0};
    if(action)play(action,revision);
  },Math.max(wait,(until-performance.now())/(fast?4:1)+25));
}
async function play(action, revision=view.revision) {
  if(paused||busy||retry)return;
  busy=true;clearTimeout(timer);endDemo();
  const old=view,commit=()=>action.type==='restart'?table.restart(revision,action.difficulty):table.act(action,revision);
  let result;
  try {result=navigator.locks?await navigator.locks.request('texas-holdem-table-write',commit):commit();}
  catch(error){result={ok:false,view:table.view(),reason:'storage',message:error.message};}
  busy=false;view=result.view;
  if(!result.ok) {
    if(result.reason==='storage' && action.type!=='restart')retry={action,revision};
    if(action.type==='restart'){
      if(result.reason==='stale')openLobby(true);
      txt('#lobby-notice',result.message || 'Impossibile iniziare il torneo.');
    }
    if(result.reason==='stale')draft=0;
    txt('#notice',result.message||'Mossa non disponibile.');render();schedule();return;
  }
  if(action.type==='restart') {
    entered=true;$('#confirm').close();
    scene?.dispose();scene=mountScene($('#scene'));watching=false;animations.forEach(a=>a.cancel());
  }
  if(view.round!==old.round||action.type==='restart')peek=false;
  chosenSeat=null;draft=0;txt('#notice',table.notice || '');sound(action.type);render();
  until=performance.now()+animateCards(action.type==='restart'?null:old);schedule();
}
function human(type) {
  if(busy||retry||!view.legal[type])return;
  if(type==='raise'){
    const amount=draft||view.legal.minRaiseTo;
    if(amount<view.legal.minRaiseTo||amount>view.legal.maxRaiseTo){
      txt('#notice','Prepara un totale da '+view.legal.minRaiseTo+' a '+view.legal.maxRaiseTo+'.');
      return;
    }
    play({type,seat:0,amount});
  }else play({type,seat:0});
}
function changeDraft(delta, fromChip=false){
  if(!view.legal.raise||busy||retry)return;
  const min=view.legal.minRaiseTo,max=view.legal.maxRaiseTo;
  const startingAmount=draft || (fromChip ? view.players[0].streetBet : min);
  draft=Math.max(0,Math.min(max,startingAmount+delta));
  if(!draft&&delta>0)draft=min;
  render();sound('raise');
}
function prepareAll(){
  if(busy||retry)return;
  const legal=view.legal, own=view.players[0];
  if(legal.raise)draft=legal.maxRaiseTo;
  else if(legal.call && legal.callAmount===own.balance)draft=own.streetBet+own.balance;
  else return;
  render();sound('raise');
}
function consult() {
  if(!view.players[0].cards.length||view.showdown&&!view.players[0].folded)return;
  peek=!peek;render();
  if(!reduced())for(const img of $$('#peek img'))track(img.animate([{transform:'scaleX(.1)'},{transform:'scaleX(1)'}],{duration:185}));
}
function endDemo(){clearTimeout(demoTimer);$$('.demo-target').forEach(el=>el.classList.remove('demo-target'));}
function demo(){
  const stages=['#peek',...(view.legal.call?['#call','#pot']:['#check','#pot']),...(view.legal.raise?['[data-denom="1"]','#raise']:[]),'#peek','#fold'];
  function step(i){endDemo();if(i===stages.length)return;$(stages[i])?.classList.add('demo-target');demoTimer=setTimeout(()=>step(i+1),650);}
  step(0);
}
function stopHold(){clearTimeout(holdTimer);fast=false;}
function closeGesture(){gesture=null;$('#ghost').hidden=true;stopHold();}
function enableAudio() {
  if(muted)return;try{audio??=new AudioContext();if(audio.state==='suspended')audio.resume().catch(()=>{});}catch{}
}
document.addEventListener('pointerdown',event=>{
  if(event.button!==0)return;
  enableAudio();
  if(view.turn!==0&&event.target.closest('#arena')){
    holdTimer=setTimeout(()=>{fast=true;animations.forEach(a=>a.playbackRate=4);schedule();},340);
  }
  const el=event.target.closest('[data-denom],#peek,#fold,#check,#call,#allin,#draft,#next');
  if(!el||el.disabled)return;
  gesture={el,id:event.pointerId,x:event.clientX,y:event.clientY,moved:false,revision:view.revision};
});
document.addEventListener('pointermove',event=>{
  if(!gesture||gesture.id!==event.pointerId)return;
  if(Math.hypot(event.clientX-gesture.x,event.clientY-gesture.y)>6)gesture.moved=true;
  if(!gesture.moved)return;
  const ghost=$('#ghost');ghost.hidden=false;
  ghost.textContent=gesture.el.id==='peek'?'Le tue carte':gesture.el.id==='draft'?'Totale '+draft:gesture.el.textContent.trim();
  ghost.style.left=event.clientX+10+'px';ghost.style.top=event.clientY+10+'px';
});
document.addEventListener('pointerup',event=>{
  stopHold();if(!gesture||gesture.id!==event.pointerId)return;
  const {el,moved,revision}=gesture;closeGesture();if(!moved)return;
  suppressClick=true;setTimeout(()=>{suppressClick=false;},0);
  const target=document.elementFromPoint(event.clientX,event.clientY);
  if(!target||revision!==view.revision)return;
  if(el.id==='peek'){
    if(target.closest('#fold'))human('fold');else if(target.closest('#arena'))consult();
  } else if(el.dataset.denom && target.closest('#arena,#wager,#raise'))changeDraft(Number(el.dataset.denom),true);
  else if(el.id==='allin'&&target.closest('#arena,#wager,#raise')) {
    prepareAll();
  } else if(el.id==='draft'&&target.closest('#pot,#raise,#board'))human(view.legal.raise?'raise':'call');
  else if(['call','check','fold','next'].includes(el.id)&&target.closest('#arena'))human(el.id);
});
document.addEventListener('pointercancel',closeGesture);window.addEventListener('blur',closeGesture);
$('#wager').addEventListener('wheel',e=>{
  if(!view.legal.raise||retry||busy)return;e.preventDefault();changeDraft(e.deltaY<0?1:-1);
},{passive:false});
document.addEventListener('click',event=>{
  if(suppressClick)return;
  const button=event.target.closest('button');
  if(!button){
    if(event.target.closest('#pot') && draft && event.detail<=1){human(view.legal.raise?'raise':'call');return;}
    const seat=event.target.closest('.seat');
    if(seat&&view.showdown){const n=Number(seat.id.slice(-1));if(view.players[n].best){chosenSeat=n;render();}}
    return;
  }
  if(button.disabled)return;
  if(button.dataset.denom) {changeDraft(Number(button.dataset.denom),true);return;}
  const id=button.id;
  if(['fold','check','call','raise','next'].includes(id)){
    if(event.detail>1)return;
    if(id==='next'&&view.phase==='finished')openLobby();else human(id);
  } else if(id==='peek') {if(view.showdown&&view.players[0].best){chosenSeat=0;render();}else consult();}
  else if(id==='draft'){if(view.legal.raise)changeDraft(-1);else{draft=0;render();}}
  else if(id==='clear'){draft=0;render();}
  else if(id==='allin')prepareAll();
  else if(id==='demo'){$('#register').close();demo();}
  else if(id==='watch'){watching=!watching;render();schedule();}
  else if(id==='record'){clearTimeout(timer);endDemo();$('#register').showModal();}
  else if(id==='help'||id==='restart'){clearTimeout(timer);endDemo();if(id==='help')$('#rules').showModal();else openLobby();}
  else if(id==='resume'){entered=true;$('#confirm').close();schedule();}
  else if(id==='new-match')openLobby();
  else if(id==='cancel-lobby'){if(entered)$('#confirm').close();else openLobby(true);}
  else if(id==='restart-yes')play({type:'restart', difficulty:$('#levels input:checked').value});
  else if(button.classList.contains('close'))button.closest('dialog').close();
  else if(id==='retry'&&retry){const pending=retry;retry=null;play(pending.action,pending.revision);}
  else if(id==='audio'){muted=!muted;try{localStorage.setItem('texas-holdem-muted',muted?'1':'0');}catch{}if(!muted)enableAudio();render();}
});
$$('dialog').forEach(d=>d.addEventListener('close',schedule));
function refresh(){
  if(paused||busy)return;
  const result=table.refresh();
  if(result.changed){view=result.view;draft=0;peek=false;retry=null;chosenSeat=null;closeGesture();endDemo();render();}
  if(result.changed && !entered && $('#confirm').open)openLobby(true);
  if(result.notice||result.changed)txt('#notice',result.notice||'Tavolo aggiornato dall’altra scheda.');
  schedule();
}
window.addEventListener('storage',e=>{if(!e.key||e.key.includes('texas-holdem'))refresh();});
document.addEventListener('visibilitychange',()=>{if(document.hidden)clearTimeout(timer);else refresh();});
window.addEventListener('focus',refresh);
window.addEventListener('pagehide',()=>{paused=true;clearTimeout(timer);endDemo();closeGesture();animations.forEach(a=>a.cancel());scene?.dispose();scene=null;audio?.close().catch(()=>{});audio=null;});
window.addEventListener('pageshow',()=>{paused=false;scene??=mountScene($('#scene'));refresh();});
txt('#notice',table.notice||'');render();openLobby(true);
