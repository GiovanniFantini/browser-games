import {openTable, chooseNpcAction} from './table.js';
import {cardName, cardImage, backImage} from './art.js';
import {mountScene} from './scene.js';

const $ = selector => document.querySelector(selector);
const table = openTable({deferStart:true});
let scene = mountScene($('#scene'));
let view = table.view();
let prepared = 0;
let timer = 0;
let holdTimer = 0;
let fast = false;
let repeating = false;
let drag = null;
let ignoreClickUntil = 0;
let lastDrawTime = -Infinity;
let previousLotKey = '';
let previousPrizeKey = '';
let previousGalleryKey = '';
let previousPose = null;
let displayedDeck = null;
let audio;
let muted = false;
let closed = false;
let destinationFrame = 0;
let writing = false;
let pendingWrite = null;
try { muted = localStorage.getItem('mercante-audio') === 'off'; } catch {}

function merchantPose(raised = false) {
  if(raised===previousPose)return;
  const c = $('#portrait').getContext('2d');
  if (!c) return;
  previousPose=raised;
  c.clearRect(0,0,360,320);
  c.save();
  c.lineCap = c.lineJoin = 'round';
  const ink = '#392e25';
  function shape(d, fill, width=3) {
    const path = new Path2D(d);
    c.fillStyle = fill; c.fill(path);
    if (width) { c.strokeStyle = ink; c.lineWidth = width; c.stroke(path); }
  }
  function lines(d, color=ink, width=3) {
    c.strokeStyle=color; c.lineWidth=width; c.stroke(new Path2D(d));
  }
  // Gouache-style shapes and short ink strokes, drawn in the coordinates of the portrait.
  shape('M22 300 Q28 252 57 217 L107 198 127 182 164 172 210 198 235 220 257 262 276 302Z','#753d30');
  shape('M31 298 Q40 246 72 220 L106 213 121 242 100 302Z','#bd7450');
  shape('M109 201 L142 188 176 195 196 218 159 302 118 302Z','#eee0ae');
  shape('M96 205 L119 193 142 300 116 279 102 249 89 246Z','#a75437');
  shape('M176 194 L198 204 205 232 189 240 195 250 161 299 151 299Z','#99543d');
  shape('M125 167 Q130 186 121 198 Q139 219 160 219 L181 196 170 166Z','#cb9265');
  shape('M97 103 Q94 63 120 52 Q165 33 192 70 Q205 89 197 115 L203 122 Q207 129 195 133 Q194 158 173 177 Q150 193 124 181 Q105 172 103 151 Q91 155 86 138 Q80 119 95 120Z','#e7b77a');
  shape('M95 103 Q81 85 94 71 Q109 45 147 47 Q189 43 199 84 L190 92 174 76 Q145 96 116 97 L111 115 108 137 96 134Z','#635044');
  shape('M86 78 L98 39 Q106 22 133 20 Q158 17 180 33 L195 64Z','#a44f35');
  shape('M91 61 Q135 39 186 53 L194 69 92 84Z','#553d36');
  shape('M65 85 Q76 76 101 69 Q159 50 208 64 Q227 72 210 80 Q180 83 153 85 Q98 107 72 102 Q57 99 65 85Z','#d4a664');
  lines('M78 93 Q142 64 201 70','#7f603f',2);
  lines('M117 114 Q126 103 140 106 M162 101 Q178 95 185 102',ink,5);
  shape('M122 117 Q131 109 141 116 Q131 122 122 117Z','#f4e3ba',1);
  shape('M164 109 Q172 104 182 107 Q174 114 164 109Z','#f4e3ba',1);
  shape('M130 114 q4 -4 5 1 q0 6 -4 5 q-3 -1 -1 -6Z',ink,0);
  shape('M173 107 q4 -4 5 0 q1 6 -3 6 q-4 0 -2 -6Z',ink,0);
  lines('M150 111 Q150 122 145 131 Q149 135 157 133 M96 129 Q102 125 103 138','#956341',2);
  shape('M119 143 Q135 131 149 137 Q161 128 181 131 Q189 132 193 124 Q196 144 178 148 Q164 151 151 145 Q133 157 117 154 Q106 150 106 142 Q112 147 119 143Z','#5a4436');
  lines('M141 160 Q154 164 169 154','#875b42',3);
  lines('M116 132 l7 -3 M117 136 l10 -3 M176 119 l9 -3 M180 123 l7 -2 M60 245 l-9 24 M64 251 l-8 26 M80 275 l-5 17 M218 240 l11 14 M216 249 l8 10','#81583d',2);
  shape('M126 198 L150 210 176 194 171 217 153 214 136 228Z','#387063');
  shape('M148 208 L157 207 159 215 150 218Z','#30544a');
  shape('M146 220 L155 218 159 243 148 235Z','#416754',2);
  shape('M195 297 Q211 270 230 246 L251 223 275 238 257 265 249 285 233 299Z','#b36c4b');
  shape('M237 243 L253 219 273 227 262 251Z','#e8d6a4');
  c.save();
  c.translate(264,220); if (raised) c.rotate(-.25); c.translate(-264,-220);
  shape('M253 224 Q251 211 253 205 Q249 199 254 192 Q258 191 262 195 Q264 186 271 189 Q275 185 279 190 L282 195 Q285 213 272 226 L265 234Z','#e1aa70');
  shape('M259 219 L292 125 Q294 119 300 122 Q304 124 301 130 L270 222 Q265 229 259 219Z','#9a653c');
  shape('M269 103 L319 120 312 143 263 126Z','#a26a43');
  shape('M266 99 L278 103 270 131 258 127Z','#c79a5b');
  shape('M316 116 L327 119 319 146 308 142Z','#d2a964');
  lines('M256 204 l14 4 M256 210 l13 4 M258 216 l10 2','#966745',2);
  c.restore();
  lines('M24 302 Q150 310 278 302','#e6c286',3);
  c.restore();
}

function sound(kind) {
  if (muted || !audio || audio.state !== 'running') return;
  const oscillator=audio.createOscillator(), envelope=audio.createGain();
  const start=audio.currentTime;
  oscillator.type=kind === 'award' ? 'triangle' : 'sine';
  oscillator.frequency.setValueAtTime(kind === 'award' ? 175 : kind === 'coin' ? 820 : 420,start);
  oscillator.frequency.exponentialRampToValueAtTime(kind === 'coin' ? 510 : 94,start+.105);
  envelope.gain.setValueAtTime(.035,start);
  envelope.gain.exponentialRampToValueAtTime(.0001,start+.14);
  oscillator.connect(envelope); envelope.connect(audio.destination);
  oscillator.start(start); oscillator.stop(start+.15);
  oscillator.onended=()=>{oscillator.disconnect();envelope.disconnect();};
}

function wakeAudio(){
  if (muted) return;
  try { audio ??= new AudioContext(); if(audio.state === 'suspended') audio.resume().catch(()=>{}); } catch {}
}
function syncAudio(){
  $('#audio').textContent=muted?'Suono spento':'Suono acceso';
  $('#audio').setAttribute('aria-pressed',String(!muted));
}
function notice(text){$('#notice').textContent=text || '';}
function setText(id,text){$(id).textContent=text;}
function element(tag,className,text){
  const node=document.createElement(tag);
  if(className) node.className=className;
  if(text !== undefined) node.textContent=text;
  return node;
}
function picture(src,alt=''){
  const image=element('img');image.src=src;image.alt=alt;image.draggable=false;return image;
}
function person(i){return view.players[i].name;}
function ownerOf(id){return view.players.findIndex(player=>player.cards.includes(id));}
function cardState(id){
  if(view.eliminated.includes(id)) return 'out';
  return view.prizes.some(prize=>prize.card===id)?'won':'';
}
function figure(id,className='thumb'){
  const state=cardState(id);
  const button=element('button',(className+' '+state).trim());
  button.dataset.card=id;
  const label=cardName(id)+(state==='out'?' (eliminata)':state==='won'?' (premiata)':'');
  button.title=label;button.setAttribute('aria-label',label);
  button.append(picture(cardImage(id)));
  return button;
}

function renderPrizes(){
  const key=view.prizes.map(p=>[p.amount,p.card,p.owner].join('/')).join('|');
  if(key===previousPrizeKey)return;
  previousPrizeKey=key;
  $('#prizes').replaceChildren(...view.prizes.map((prize,index)=>{
    const known=prize.card!==null;
    const node=element(known?'button':'div',known?'prize open':'prize sealed');
    const description=known?cardName(prize.card):'Carta premio coperta';
    const amount=prize.amount===null?['20%','30%','Residuo'][index]:prize.amount+' g.';
    node.append(picture(known?cardImage(prize.card):backImage(1),description),element('span','',amount));
    if(known) node.dataset.card=prize.card;
    node.title=known?description+' · '+person(prize.owner):'Premio '+(index+1)+' · '+amount;
    return node;
  }));
}
function renderGallery(){
  const cards=view.players[0].cards;
  const key=cards.map(id=>id+':'+cardState(id)).join('|');
  if(key===previousGalleryKey)return;
  previousGalleryKey=key;
  const gallery=$('#gallery');
  const existing=new Map(Array.from(gallery.children,node=>[Number(node.dataset.card),node]));
  gallery.replaceChildren(...cards.map(id=>{
    const node=existing.get(id);
    if(node && node.className===('thumb '+cardState(id)).trim())return node;
    return figure(id);
  }));
}
function renderBuyers(){
  $('#buyers').replaceChildren(...view.players.map((p,i)=>{
    const node=element('button','owner'+(i===view.turn?' active':''));
    node.dataset.owner=i;
    node.setAttribute('aria-label','Album di '+p.name+', '+p.cards.length+' figure, '+p.balance+' gettoni');
    node.append(element('span','medal',p.name[0]),element('span','owner-name',p.name),element('span','count',p.cards.length+' fig.'),element('span','funds',p.balance+' g.'));
    return node;
  }));
}
function humanTurn(){return view.phase==='auction' && view.turn===0;}
document.querySelector('.call-replay').addEventListener('click', () => {
  if (view.phase === 'finished' && !pendingWrite) showSetup();
});
function showCall(kind, title, detail) {
  const panel = document.querySelector('.table-call');
  const final = kind === 'final';
  const arena = document.querySelector('#arena');
  if (final && panel.parentElement !== arena) arena.append(panel);
  if (!final && panel.parentElement === arena) document.querySelector('.mast').after(panel);
  panel.querySelector('.call-replay').hidden = !final;
  panel.querySelector('.final-ranking').hidden = !final;
  panel.hidden = false;
  panel.dataset.kind = kind;
  for (const [selector, value] of [['.call-title', title], ['.call-detail', detail]]) {
    const field = panel.querySelector(selector);
    if (field.textContent !== value) field.textContent = value;
  }
}
function updateWallet(){
  const max=view.players[0].balance, min=view.minBid, enabled=humanTurn();
  setText('#draft',prepared);
  $('#tray').setAttribute('aria-label','Offerta preparata '+prepared+' gettoni, conferma');
  $('#tray').disabled=!enabled;
  $('#stack').disabled=!enabled||max===0;
  $('#pass').disabled=!enabled;
  for(const chip of document.querySelectorAll('[data-denom]'))chip.disabled=!enabled||prepared+Number(chip.dataset.denom)>max;
  $('#minus').disabled=$('#clear').disabled=!enabled||!prepared;
  const place = $('#place-offer');
  place.hidden = !enabled;
  place.disabled = prepared < min;
  place.textContent = place.disabled ? 'Offerta minima ' + min : 'Offri ' + prepared;
  if (enabled) showCall('act','Tocca a te · Lotto '+view.lotNumber,
    max<min?'Il minimo supera il tuo saldo. Clicca Passa questo lotto.':prepared>=min?'Clicca Offri '+prepared+' per le tre figure, o modifica la cifra.':'Prepara almeno '+min+(min===1?' gettone':' gettoni')+' oppure passa questo lotto.');
  $('.purse').hidden = !enabled;

}
function phaseInfo(){
  const {phase,bid,leader,prizes,eliminated,lastAward}=view;
  if(phase==='auction')return ['Banco d’asta','Lotto '+view.lotNumber+' di '+view.totalLots,'Lotto '+String(view.lotNumber).padStart(2,'0'),bid?bid+' gettoni · '+person(leader):'Apertura a 1 gettone',humanTurn()?'Tocca a te. Prepara un’offerta o passa per questo lotto.':person(view.turn)+' valuta il lotto.'];
  if(phase==='award')return ['Banco d’asta','Lotto '+view.lotNumber+' di '+view.totalLots,lastAward.owner===null?'Lotto senza offerte':'Aggiudicato!',lastAward.amount?lastAward.amount+' gettoni · '+person(lastAward.owner):'Ripartizione gratuita',lastAward.owner===null?'Le tre figure vanno a '+lastAward.owners.map(person).join(', ')+'.':(lastAward.owner===0?'Ricevi':person(lastAward.owner)+' riceve')+' le tre figure. Il banco incassa '+lastAward.amount+' gettoni.'];
  if(phase==='elimination')return ['Secondo mazzo',eliminated.length+' di 37 eliminate','Le eliminazioni',eliminated.length?cardName(eliminated.at(-1)):'37 carte da voltare',eliminated.length?'Figura eliminata dall’album di '+person(ownerOf(eliminated.at(-1)))+'.':'Le tre carte premio sono al sicuro. Volta la prima carta del secondo mazzo.'];
  const revealed=prizes.filter(p=>p.card!==null);
  const last=revealed.at(-1);
  if(phase==='prizes')return ['Il montepremi',revealed.length+' di 3 premi','Le figure premiate',last?cardName(last.card):cardName(eliminated.at(-1)),last?(last.owner===0?'Ricevi':person(last.owner)+' riceve')+' '+last.amount+' gettoni.':'Ultima figura eliminata dall’album di '+person(ownerOf(eliminated.at(-1)))+'. Scopri il primo premio.'];
  const best=Math.max(...view.players.map(p=>p.balance));
  const winners=view.players.filter(p=>p.balance===best);
  return ['Chiusura della fiera','3 premi assegnati','La fiera è conclusa',winners.map(p=>p.name).join(' e ')+' · '+best+' gettoni','Ultimo premio a '+person(last.owner)+', '+last.amount+' gettoni. '+(winners.length>1?'Primo posto condiviso.':'Primo posto a '+winners[0].name+'.')];
}
function renderLot(){
  const {phase,prizes,eliminated}=view;
  const lotKey=phase==='auction'||phase==='award'?'lot-'+view.lotNumber:phase+'-'+eliminated.length+'-'+prizes.filter(p=>p.card!==null).length;
  if(lotKey!==previousLotKey){
    previousLotKey=lotKey;
    let cards;
    if(phase==='auction'||phase==='award')cards=view.lot.map(id=>figure(id,'figure'));
    else if(eliminated.length&&(phase==='elimination'||(phase==='prizes'&&prizes[0].card===null)))cards=[figure(eliminated.at(-1),'figure')];
    else {
      const known=prizes.filter(prize=>prize.card!==null);
      const prize=known.at(-1);
      cards=prize ? ['Busta '+known.length, (prize.owner===0?'Il tuo album':'Album di '+person(prize.owner))].map(label=>{
        const exhibit=element('div','exhibit');
        exhibit.append(figure(prize.card,'figure'),element('span','exhibit-label',label));
        return exhibit;
      }) : [];
    }
    if(phase==='elimination'||phase==='prizes'){
      const back=element('button','figure');back.dataset.draw='';back.setAttribute('aria-label','Volta la prossima carta');back.append(picture(backImage(1)));cards.push(back);
    }
    $('#lot-cards').replaceChildren(...cards);
    $('#lot').classList.remove('arrive');
    void $('#lot').offsetWidth;
    $('#lot').classList.add('arrive');
  }
  $('#lot').classList.toggle('awarding',phase==='award');
  $('#draw').hidden=!['elimination','prizes','finished'].includes(phase);
  $('#draw').textContent=phase==='finished'?'Nuova fiera':phase==='prizes'?'Scopri il premio':(eliminated.length===36?'Volta l’ultima carta':'Volta la carta · '+(37-eliminated.length)+' rimaste');
}
function render(){
  const info=phaseInfo();
  ['#phase','#counter','#heading','#offer-sign','#status'].forEach((selector,i)=>setText(selector,info[i]));
  if (view.phase==='finished') {
    const balance=view.players[0].balance;
    const place=1+view.players.filter(p=>p.balance>balance).length;
    const shared=view.players.filter(p=>p.balance===balance).length>1;
    const prizes=view.prizes.filter(p=>p.owner===0).reduce((sum,p)=>sum+p.amount,0);
    showCall('final',place===1?(shared?'Primo posto condiviso':'Hai vinto la fiera'):'Fiera conclusa · Hai chiuso al '+place+'° posto'+(shared?' a pari merito':''),
      'Saldo '+balance+' · Quota e acquisti '+(100+prizes-balance)+' · Premi '+prizes+' gettoni.');
    const ranked = view.players.toSorted((a,b)=>b.balance-a.balance);
    const rows = ranked.map(p=>{
      const rank = 1+ranked.findIndex(other=>other.balance===p.balance);
      const item = element('li',p===view.players[0]?'own-rank':'');
      item.append(element('span','',rank+'° '+p.name),element('strong','',p.balance+' g.'));
      return item;
    });
    $('.final-ranking').replaceChildren(...rows);
  } else if (view.phase==='elimination') {
    showCall('act','Volta la prossima figura',view.eliminated.length===36?'Ultima eliminazione prima delle buste.':(37-view.eliminated.length)+' eliminazioni prima delle buste.');
  } else if (view.phase==='prizes') {
    const number = 1+view.prizes.filter(prize=>prize.card!==null).length;
    showCall('act','Apri la busta '+number+' di 3','Clicca Scopri il premio. '+info[4]);
  } else if (!humanTurn()) {
    showCall('wait',info[2],info[4]);
  }
  document.body.dataset.phase=view.phase;
  document.body.dataset.turn=view.turn??'';
  const sale=view.phase==='auction'||view.phase==='award';
  if(displayedDeck!==sale){
    displayedDeck=sale;
    $('#deck-back').src=backImage(sale?0:1);
    $('#deck-back').alt=sale?'Dorso del mazzo di vendita':'Dorso del mazzo delle estrazioni';
  }
  setText('#active-level', 'Difficoltà '+view.difficulty);
  setText('#pot',view.pot);
  setText('#balance',view.players[0].balance+' gettoni');
  setText('#album-count',view.players[0].cards.length+' figure');
  renderLot();renderPrizes();renderBuyers();updateWallet();
  $('#wallet').inert=Boolean(pendingWrite);
  $('#retry').hidden=!pendingWrite;
  renderGallery();
  merchantPose(view.phase==='award'||view.phase==='prizes');
  schedule();
}
function paused(){return closed||document.hidden||Boolean(document.querySelector('dialog[open]'));}
function schedule(){
  clearTimeout(timer);
  if(paused()||pendingWrite)return;
  if(view.phase==='award'||(view.phase==='auction'&&view.turn!==0)){
    const revision=view.revision;
    timer=setTimeout(()=>{
      if(paused()||view.revision!==revision)return;
      const action=view.phase==='award'?{type:'next'}:chooseNpcAction(view);
      play(action);
    },fast?100:view.phase==='award'?1500:820);
  }
}
async function write(action,revision){
  if(writing)return null;
  writing=true;
  try{
    const commit=()=>action.type==='restart'?table.restart(revision,action.difficulty):table.act(action,revision);
    const result=navigator.locks?await navigator.locks.request('mercante-in-fiera:write',commit):commit();
    return typeof result?.ok==='boolean'?result:{ok:true,view:table.view()};
  }catch(error){
    return {ok:false,reason:error.code||error.reason,message:error.message,view:table.view()};
  }finally{writing=false;}
}
async function play(action,revision=view.revision){
  if(pendingWrite)return;
  const old=view;
  const result=await write(action,revision);
  if(!result){schedule();return;}
  view=result.view;
  if(!result.ok){
    if(result.reason==='stale')resetTransient();
    if(result.reason==='storage'){
      stopHold();cancelDrag();
      pendingWrite={action,revision};
      notice(result.message+' Quando l’archiviazione è disponibile, scegli Riprova il salvataggio.');
    }else notice(result.message);
    render();
    return;
  }
  prepared=0;
  if(action.type==='restart'){resetTransient();notice('Nuova fiera. Le quote sono già nel banco.');}
  else notice('');
  if(old.revision!==view.revision){
    sound(view.phase==='award'?'award':action.type==='bid'?'coin':'card');
    const merchant=$('.merchant');
    merchant.classList.remove('cue');void merchant.offsetWidth;merchant.classList.add('cue');
  }
  render();
  if(view.phase==='award'&&old.phase!=='award')deliver();
}

function openDialog(dialog){
  clearTimeout(timer);
  stopHold();cancelDrag();
  if(!dialog.open)dialog.showModal();
}
let enteringTable = true;
const levelLabel = level => level[0].toUpperCase()+level.slice(1);
function showSetup(resume = false) {
  const saved = table.hasSavedGame();
  $('#saved-game').hidden = !(resume && saved);
  $('#new-game').hidden = resume && saved;
  $('#cancel-new').hidden = !saved;
  $('#replace-warning').hidden = !saved;
  $('#menu-exit').href = $('#exit').href;
  setText('#saved-summary', 'Fiera salvata · '+levelLabel(view.difficulty)+' · Lotto '+view.lotNumber+' di '+view.totalLots);
  document.querySelector('input[name=difficulty][value="'+view.difficulty+'"]').checked = true;
  openDialog($('#restart'));
}
function resumeGame() {
  enteringTable = false;
  $('#restart').close();
}
function openAlbum(seat){
  const p=view.players[seat];
  setText('#inspect-label','Album · '+p.balance+' gettoni');
  setText('#inspect-title',p.name+' · '+p.cards.length+' figure');
  const sheet=element('div','contact-sheet');
  sheet.dataset.album=seat;
  sheet.append(...p.cards.map(id=>figure(id)));
  $('#inspect-body').replaceChildren(sheet);
  openDialog($('#inspect'));
}
function openCard(id,albumSeat=null){
  const owner=ownerOf(id), state=cardState(id);
  const prize=view.prizes.find(p=>p.card===id);
  setText('#inspect-label','Carta illustrata');
  setText('#inspect-title',cardName(id));
  const big=picture(cardImage(id),cardName(id));big.className='big-card';
  const info=element('p','detail',owner<0?'In vendita nel lotto '+view.lotNumber:'Album di '+person(owner)+(state==='out'?' · Eliminata':state==='won'?' · Premio di '+prize.amount+' gettoni':' · In gara'));
  $('#inspect-body').replaceChildren(big,info);
  if(albumSeat!==null){
    const back=element('button','album-back','← Tutte le figure');back.dataset.owner=albumSeat;
    $('#inspect-body').append(back);
  }
  openDialog($('#inspect'));
}

function setPrepared(amount){
  if(!humanTurn())return;
  prepared=Math.max(0,Math.min(view.players[0].balance,amount));updateWallet();sound('coin');
}
function bid(amount, revision=view.revision){
  if(!humanTurn())return;
  if(amount<view.minBid||amount>view.players[0].balance){
    notice('Prepara almeno '+view.minBid+(view.minBid===1?' gettone':' gettoni')+', entro il saldo di '+view.players[0].balance+'.');return;
  }
  play({type:'bid',seat:0,amount},revision);
}
function draw(){
  if(performance.now()-lastDrawTime<190)return;
  if(view.phase==='finished'){showSetup();return;}
  if(!['elimination','prizes'].includes(view.phase))return;
  lastDrawTime=performance.now();play({type:'next'});
}
function stopHold(){
  clearTimeout(holdTimer);
  fast=false;repeating=false;
}
function holdDraw(startPhase){
  if(startPhase!==view.phase || paused())return;
  repeating=true;draw();
  holdTimer=setTimeout(()=>holdDraw(startPhase),270);
}
function cancelDrag(){
  if(!drag)return;
  const source=drag.source,id=drag.pointerId;
  drag=null;
  if(source.hasPointerCapture?.(id))source.releasePointerCapture(id);
  $('#ghost').hidden=true;$('#lot').classList.remove('target');
}
function ghostLabel(){
  if(drag.kind==='pass')return 'Passo';
  if(drag.kind==='draw')return 'Volta la carta';
  return drag.amount+' gettoni';
}
function pointerDown(e){
  ignoreClickUntil=0;
  if(e.button!==0||paused())return;
  wakeAudio();
  const source=e.target.closest('[data-denom],#tray,#stack,#pass,[data-draw],#draw');
  if(source && !source.disabled){
    const kind=source.hasAttribute('data-denom')?'chip':source.matches('[data-draw],#draw')?'draw':source.id;
    if(kind==='draw'&&view.phase==='finished')return;
    if(kind!=='draw'&&!humanTurn())return;
    const amount=kind==='chip'?prepared+Number(source.dataset.denom):kind==='stack'?view.players[0].balance:prepared;
    drag={kind,source,pointerId:e.pointerId,x:e.clientX,y:e.clientY,moved:false,revision:view.revision,amount};
    source.setPointerCapture(e.pointerId);
    if(kind==='draw')holdTimer=setTimeout(()=>holdDraw(view.phase),490);
  }else if(e.target.closest('#arena')&&!e.target.closest('button')){
    holdTimer=setTimeout(()=>{fast=true;schedule();},380);
  }
}
function pointerMove(e){
  if(!drag||drag.pointerId!==e.pointerId)return;
  if(!drag.moved && Math.hypot(e.clientX-drag.x,e.clientY-drag.y)<6)return;
  drag.moved=true;clearTimeout(holdTimer);
  const ghost=$('#ghost');ghost.hidden=false;ghost.textContent=ghostLabel();
  ghost.style.left=(e.clientX+10)+'px';ghost.style.top=(e.clientY+9)+'px';
  const target=document.elementFromPoint(e.clientX,e.clientY);
  $('#lot').classList.toggle('target',Boolean(target?.closest('#lot')));
}
function pointerUp(e){
  if(!drag){stopHold();return;}
  if(drag.pointerId!==e.pointerId)return;
  const gesture=drag,wasRepeating=repeating;
  const target=document.elementFromPoint(e.clientX,e.clientY);
  cancelDrag();stopHold();
  if(!gesture.moved&&!wasRepeating)return;
  ignoreClickUntil=performance.now()+240;
  if(wasRepeating||gesture.revision!==view.revision)return;
  const {kind,amount,revision}=gesture;
  if(kind==='draw'){
    if(target?.closest('#arena'))draw();
    return;
  }
  if(target?.closest('#lot')){
    if(kind==='pass')play({type:'pass',seat:0},revision);
    else bid(amount,revision);
  }else if(target?.closest('#tray')&&kind!=='pass')setPrepared(amount);
  else if(target?.closest('.denoms')&&kind==='tray'){
    const denom=target.closest('[data-denom]');
    setPrepared(denom?prepared-Number(denom.dataset.denom):0);
  }
}
document.addEventListener('pointerdown',pointerDown);
document.addEventListener('pointermove',pointerMove);
document.addEventListener('pointerup',pointerUp);
document.addEventListener('pointercancel',()=>{cancelDrag();stopHold();});
window.addEventListener('blur',()=>{cancelDrag();stopHold();});
$('#tray').addEventListener('wheel',e=>{
  if(!humanTurn()||!e.deltaY)return;
  e.preventDefault();setPrepared(prepared+(e.deltaY<0?1:-1));
},{passive:false});
document.addEventListener('keydown',e=>{
  if(e.key==='Escape'){
    if(drag){cancelDrag();stopHold();}
    else if(!document.querySelector('dialog[open]')&&prepared)setPrepared(0);
  }
});
document.addEventListener('click',async e=>{
  if(e.detail && (performance.now()<ignoreClickUntil || (e.detail>1 && e.target.closest('#pass,#tray,#place-offer,#draw,[data-draw]'))))return;
  const button=e.target.closest('button');
  if(!button||button.disabled)return;
  wakeAudio();
  if(button.id==='cancel-new' && enteringTable){showSetup(true);return;}
  if(button.matches('.close,.close-back')){button.closest('dialog').close();return;}
  if(button.dataset.card!==undefined){
    const album=button.closest('[data-album]');
    openCard(Number(button.dataset.card),album?Number(album.dataset.album):null);return;
  }
  if(button.dataset.owner!==undefined){openAlbum(Number(button.dataset.owner));return;}
  if(button.dataset.draw!==undefined){draw();return;}
  if(button.dataset.denom){setPrepared(prepared+Number(button.dataset.denom));return;}
  switch(button.id){
    case 'cashbox':openDialog($('#cash'));break;
    case 'place-offer':bid(prepared);break;
    case 'book':openDialog($('#rules'));break;
    case 'new':showSetup();break;
    case 'resume':resumeGame();break;
    case 'choose-new':showSetup();break;
    case 'draw':draw();break;
    case 'audio':
      muted=!muted;
      try{localStorage.setItem('mercante-audio',muted?'off':'on');}catch{}
      if(!muted)wakeAudio();syncAudio();break;
    case 'stack':setPrepared(view.players[0].balance);break;
    case 'minus':setPrepared(prepared-1);break;
    case 'clear':setPrepared(0);break;
    case 'tray':bid(prepared);break;
    case 'pass':if(humanTurn())play({type:'pass',seat:0});break;
    case 'restart-yes':resumeGame();play({type:'restart', difficulty:document.querySelector('input[name=difficulty]:checked').value});break;
    case 'retry':{
      if(!pendingWrite)break;
      const {action,revision}=pendingWrite;
      pendingWrite=null;$('#retry').hidden=true;
      play(action,revision);break;
    }
  }
});
// Repeated native dismissals may produce a non-cancelable cancel event.
document.getElementById('restart').addEventListener('keydown', event => {
  if (event.key !== 'Escape') return;
  event.preventDefault();
  event.stopPropagation();
  const dialog = event.currentTarget;
  if (dialog.dispatchEvent(new Event('cancel', { cancelable: true }))) dialog.close();
});
document.querySelectorAll('dialog').forEach(dialog=>{
  dialog.addEventListener('cancel',e=>{if(enteringTable && dialog.id==='restart')e.preventDefault();});
  dialog.addEventListener('close',schedule);
  dialog.addEventListener('click',e=>{if(e.target===dialog && !(enteringTable && dialog.id==='restart')){
    const r=dialog.getBoundingClientRect();
    if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)dialog.close();
  }});
});
function resetTransient(){
  cancelDrag();stopHold();prepared=0;previousLotKey='';pendingWrite=null;
  document.querySelectorAll('dialog[open]').forEach(dialog=>dialog.close());
}
function refresh(){
  const result=table.refresh();
  if(result.changed){
    resetTransient();
    view=result.view;notice(result.notice||'Tavolo aggiornato dall’altra scheda.');render();
    if(enteringTable || !table.hasSavedGame()){enteringTable=true;showSetup(true);}
  }else if(result.notice)notice(result.notice);
}
window.addEventListener('storage',e=>{if(e.key===null||e.key.startsWith('browser-games.mercante-in-fiera.'))refresh();});
document.addEventListener('visibilitychange',()=>{
  if(document.hidden){clearTimeout(timer);cancelDrag();stopHold();}
  else{refresh();schedule();}
});
window.addEventListener('pagehide',()=>{
  closed=true;clearTimeout(timer);cancelAnimationFrame(destinationFrame);cancelDrag();stopHold();scene?.dispose();scene=null;
  audio?.close().catch(()=>{});audio=null;
});
window.addEventListener('pageshow',()=>{
  if(!closed)return;
  closed=false;scene=mountScene($('#scene'));refresh();render();
});
syncAudio();render();refresh();showSetup(true);
function deliver(){
  if(matchMedia('(prefers-reduced-motion: reduce)').matches)return;
  const award=view.lastAward;
  const lotCards=[...document.querySelectorAll('#lot-cards .figure')];
  const revision=view.revision;
  cancelAnimationFrame(destinationFrame);
  destinationFrame=requestAnimationFrame(()=>{
    if(view.revision!==revision)return;
    const flights=lotCards.map((card,i)=>({
      card, a:card.getBoundingClientRect(),
      b:document.querySelector('[data-owner="'+award.owners[i]+'"]').getBoundingClientRect()
    }));
    flights.forEach(({card,a,b},i)=>{
      const flyer=card.cloneNode(true);
      flyer.removeAttribute('data-card');flyer.removeAttribute('title');flyer.setAttribute('aria-hidden','true');flyer.tabIndex=-1;
      Object.assign(flyer.style,{position:'fixed',pointerEvents:'none',zIndex:4,margin:'0',left:a.x+'px',top:a.y+'px',width:a.width+'px',height:a.height+'px',rotate:'0deg',animation:'none',transformOrigin:'center',willChange:'transform, opacity'});
      document.body.append(flyer);
      const animation=flyer.animate([{transform:'scale(1)',opacity:.95},{transform:'translate('+(b.x+b.width/2-a.x-a.width/2)+'px,'+(b.y+b.height/2-a.y-a.height/2)+'px) scale(.14)',opacity:.1}],{duration:570,delay:i*65,easing:'ease-in',fill:'both'});
      animation.onfinish=animation.oncancel=()=>flyer.remove();
    });
  });
}
