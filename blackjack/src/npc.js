const BANK = 3;
const ACE_RANK = 14;

function shouldSplit(rank, upcard) {
  switch (rank) {
    case ACE_RANK:
    case 8:
      return true;
    case 9:
      return upcard <= 6 || upcard === 8 || upcard === 9;
    case 2:
    case 3:
    case 7:
      return upcard <= 7;
    case 6:
      return upcard <= 6;
    case 4:
      return upcard === 5 || upcard === 6;
    default:
      return false;
  }
}

function playHand(hand, upcard, legal) {
  if (legal.split && shouldSplit(hand.cards[0] % 13 + 2, upcard)) return 'split';

  const { total, soft } = hand;
  if (soft) {
    if (legal.double && total >= 13 && total <= 18) {
      // Soft 13–14 against 5–6, soft 15–16 against 4–6, soft 17–18 against 3–6.
      const minimum = 5 - Math.floor((total - 13) / 2);
      if (upcard >= minimum && upcard <= 6) return 'double';
    }
    return total >= 19 || (total === 18 && upcard <= 8) ? 'stand' : 'hit';
  }

  if (legal.double && (
    (total === 9 && upcard >= 3 && upcard <= 6)
    || (total === 10 && upcard <= 9)
    || (total === 11 && upcard <= 10)
  )) return 'double';

  return total >= 17 || (total >= 13 && upcard <= 6)
    || (total === 12 && upcard >= 4 && upcard <= 6) ? 'stand' : 'hit';
}

const valueOf = id => id % 13 === 12 ? 1 : Math.min(id % 13 + 2, 10);
const totalOf = (low, ace) => low + (ace && low <= 11 ? 10 : 0);

// Expected return per unit staked. Draws after the hole use fixed public
// frequencies, an approximation for a six-deck shoe, never its hidden order.
export function actionValues(view) {
  const seat = view.turn, player = view.players[seat], hand = player.hands[view.activeHand];
  const up = valueOf(view.dealer.cards[0]);
  const counts = view.unseenByValue, n = counts.reduce((a,b) => a+b, 0);
  const excluded = up === 1 ? 10 : up === 10 ? 1 : 0;
  const hole = counts.map((c,v) => v && v !== excluded ? c / (n - counts[excluded]) : 0);
  const probs = counts.map((c,v) => (c - hole[v]) / (n - 1));
  function average(f) {
    let sum = 0;
    for (let v=1; v<=10; v++) if (probs[v]) sum += probs[v] * f(v);
    return sum;
  }
  const standMemo = new Map(), playerMemo = new Map();
  function stand(held) {
    if (held > 21) return -1;
    if (standMemo.has(held)) return standMemo.get(held);
    const dealerMemo = new Map();
    function dealer(low, ace) {
      const t = totalOf(low, ace);
      if (t >= 17) return t > 21 ? 1 : Math.sign(held - t);
      const key = low * 2 + Number(ace);
      if (!dealerMemo.has(key)) dealerMemo.set(key, average(v => dealer(low+v, ace || v===1)));
      return dealerMemo.get(key);
    }
    let ev = 0;
    for (let v=1; v<=10; v++) if (hole[v]) ev += hole[v] * dealer(up+v, up===1 || v===1);
    standMemo.set(held,ev);
    return ev;
  }
  function optimal(low,ace) {
    const t = totalOf(low,ace);
    if (t>=21) return stand(t);
    const key = low*2+Number(ace);
    if (!playerMemo.has(key)) playerMemo.set(key,Math.max(stand(t), hit(low,ace)));
    return playerMemo.get(key);
  }
  function hit(low,ace) { return average(v => optimal(low+v,ace || v===1)); }
  function double(low,ace) { return 2*average(v => stand(totalOf(low+v,ace || v===1))); }
  const cards=hand.cards.map(valueOf), low=cards.reduce((a,b)=>a+b), ace=cards.includes(1);
  const values={stand:stand(hand.total),hit:hit(low,ace)};
  if(view.legal.double) values.double=double(low,ace);
  if(view.legal.split) {
    const pair=cards[0];
    const canDoubleBoth = player.balance >= 3*hand.stake;
    // If funds cover only one double after the split, estimate its opportunity
    // on one hand; both hands still stand or hit independently.
    const extraDoubles = canDoubleBoth ? 2 : player.balance >= 2*hand.stake ? 1 : 0;
    values.split=average(v=>{
      const raw=pair+v, soft=pair===1 || v===1;
      if(pair===1) return 2*stand(totalOf(raw,soft));
      const ev=optimal(raw,soft);
      return 2*ev + extraDoubles*Math.max(0,double(raw,soft)-ev);
    });
  }
  return values;
}

function decision(view) {
  const hand=view.players[view.turn].hands[view.activeHand];
  const value=valueOf(view.dealer.cards[0]), up=value===1 ? 11 : value;
  if(view.difficulty==='facile') {
    if(view.legal.split && [1,8].includes(valueOf(hand.cards[0]))) return 'split';
    if(view.legal.double && hand.total===11 && up<=9) return 'double';
    return hand.total >= (hand.soft ? 18 : 16) ? 'stand' : 'hit';
  }
  if(view.difficulty==='difficile') {
    const values=actionValues(view);
    return Object.keys(values).reduce((a,b)=>values[a]>=values[b]?a:b);
  }
  return playHand(hand,up,view.legal);
}

const labels = {hit:'Chiedi carta',stand:'Stai',split:'Dividi',double:'Raddoppia'};
export function advice(view, played) {
  const hand=view.players[0].hands[view.activeHand], up=valueOf(view.dealer.cards[0]);
  const best=playHand(hand,up===1?11:up,view.legal);
  const reason={
    split:valueOf(hand.cards[0])===1?'Separando gli assi, ogni mano parte da undici con una carta da ricevere.':'Due mani che partono da una sola delle tue carte hanno prospettive migliori della coppia intera.',
    double:hand.soft?'Il tuo asso può tornare a uno. La carta debole del banco rende favorevole aumentare la posta.':'Il totale lascia margine per una carta alta e la carta del banco favorisce il raddoppio.',
    stand:hand.total>=17?'Il totale è già competitivo. Pescare rischia di perdere il vantaggio.':'Il banco deve ancora pescare con una carta debole. Puoi lasciargli il rischio dello sballo.',
    hit:hand.soft?'Puoi usare l’asso come uno se arriva una carta alta.':hand.total<=11?'Con questo totale la prossima carta non può farti sballare.':'Il tuo totale fatica a reggere la carta del banco: vale la pena rischiare una pesca.'
  }[best];
  const choice=played ? 'Mossa fatta: '+labels[played]+'. ' : '';
  return choice+hand.total+(hand.soft?' morbido':'')+' contro '+(up===1?'asso':up)+'. '+labels[best]+'. '+reason;
}

export function chooseNpcAction(view) {
  const { phase, turn: seat, legal } = view;
  if (seat === BANK) {
    // The engine exposes exactly the move permitted by S17 during the bank phase.
    if (phase !== 'bank') return null;
    if (legal.stand) return { type: 'stand', seat };
    return legal.hit ? { type: 'hit', seat } : null;
  }
  if (seat !== 1 && seat !== 2) return null;

  if (phase === 'bet' && legal.bet) {
    const amount = 2 * Math.ceil(legal.minBet / 2);
    const balance = view.players[seat].balance;
    return amount <= Math.min(balance, legal.maxBet) ? { type: 'bet', seat, amount } : null;
  }
  if (phase !== 'play' || (!legal.hit && !legal.stand)) return null;
  if (!legal.hit) return { type: 'stand', seat };
  if (!legal.stand) return { type: 'hit', seat };

  const upcardId = view.dealer.cards[0];
  if (upcardId == null) return null;
  return { type:decision(view), seat };
}
