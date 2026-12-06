import { cards, legalActions, suits } from './partita.mjs';

const deck = Object.values(cards);

function best(options, score) {
  let choice;
  let highest = -Infinity;
  for (const option of options) {
    const value = score(option);
    if (value > highest) {
      choice = option;
      highest = value;
    }
  }
  return choice;
}

// Stima prudenziale dei punti sostenibili, inclusa la carta del socio se esterna.
function contract(hand, suit, rank) {
  const trumps = hand.filter(card => card.suit === suit);
  const called = deck.find(card => card.suit === suit && card.value === rank);
  const alone = trumps.includes(called);
  let estimate = alone ? 17 : 35 + called.strength * 0.8;
  for (const card of hand) {
    if (card.suit === suit) estimate += 5 + card.points * 0.85;
    else estimate += card.points * (card.value === 1 ? 0.85 : 0.5);
  }
  return estimate;
}

function bid(view, actions, estimate = contract) {
  const hand = view.hand.map(id => cards[id]);
  const ceilings = new Map();
  return best(actions, action => {
    if (action.type === 'pass') return 0;
    if (!ceilings.has(action.rank)) {
      ceilings.set(action.rank, Math.max(...suits.map(suit => estimate(hand, suit, action.rank))));
    }
    return ceilings.get(action.rank) - action.target;
  });
}

function beats(card, incumbent, trump) {
  if (card.suit === incumbent.suit) return card.strength > incumbent.strength;
  return card.suit === trump;
}

// Prima della rivelazione nessun posto ignoto riceve un trattamento individuale.
function ally(view, seat) {
  if (seat === view.seat) return 1;
  if (view.role === 'solo') return 0;
  if (seat === view.caller) return Number(view.role === 'partner');
  if (view.revealed !== null) {
    return view.role === 'defender' ? Number(seat !== view.revealed) : Number(seat === view.revealed);
  }
  if (view.role === 'partner') return 0;
  return view.role === 'caller' ? 0.25 : 2 / 3;
}

function play(view, actions) {
  const known = new Set(view.hand);
  for (const trick of view.history) for (const move of trick.plays) known.add(move.card);
  let leader;
  let pot = 0;
  for (const move of view.trick) {
    known.add(move.card);
    pot += cards[move.card].points;
    if (!leader || beats(cards[move.card], cards[leader.card], view.trump)) leader = move;
  }
  const unseen = deck.filter(card => !known.has(card.id));
  const remaining = 4 - view.trick.length;
  const otherTrumps = unseen.filter(card => card.suit === view.trump).length;
  const ownTrumps = view.hand.filter(id => cards[id].suit === view.trump).length;

  return best(actions, action => {
    const card = cards[action.card];
    const takesLead = !leader || beats(card, cards[leader.card], view.trump);
    const winningCard = takesLead ? card : cards[leader.card];
    const winningSeat = takesLead ? view.seat : leader.seat;
    const threats = unseen.filter(other => beats(other, winningCard, view.trump)).length;
    // Rischio euristico che uno dei posti successivi superi la carta in testa.
    const hold = 1 / (1 + remaining * threats * 0.075);
    let futureSupport = 0;
    for (let offset = 1; offset <= remaining; offset++) {
      futureSupport += ally(view, (view.seat + offset) % 5) / remaining;
    }
    const support = hold * ally(view, winningSeat) + (1 - hold) * futureSupport;
    const trump = card.suit === view.trump;
    const reserve = trump && otherTrumps ? 2.8 + card.strength * 0.38 : card.strength * 0.13;
    let score = (2 * support - 1) * (pot + card.points + remaining * 2 + 1) - reserve;
    if (!leader && trump && otherTrumps) {
      if (view.role === 'caller' && view.revealed === null) score += 3;
      if (view.role === 'solo' && ownTrumps >= 3) score += 5;
    }
    return score;
  });
}

// Il controllo delle prese conta più dei punti già in mano: un tre difeso
// dall'asso e le briscole consecutive consentono di conservare il comando.
function controlledContract(hand, suit, rank) {
  const trumps = hand.filter(card => card.suit === suit);
  const called = cards[suit + '-' + rank];
  const alone = trumps.includes(called);
  const held = new Set(trumps.map(card => card.strength));
  if (!alone) held.add(called.strength);
  let masters = 0;
  for (let strength = 10; held.has(strength); strength--) masters++;
  const length = trumps.length;
  const sideAces = hand.filter(card => card.suit !== suit && card.value === 1).length;
  return (alone ? 7 : 28) + 6.6 * length + 4.5 * masters + 4.1 * sideAces
    + trumps.reduce((sum,c) => sum + c.strength * .72, 0)
    + (alone ? 0 : called.strength * .75);
}

function balancedContract(hand,suit,rank) {
  // Controllo delle prese e punti in mano hanno entrambi peso nell'asta.
  return .25*contract(hand,suit,rank) + .75*controlledContract(hand,suit,rank);
}

function simpleContract(hand,suit,rank) {
  const trumps = hand.filter(card => card.suit === suit);
  const alone = trumps.some(card => card.value === rank);
  return (alone ? 21 : 36) + 7 * trumps.length + hand.filter(card=>card.suit!==suit).reduce((points,card)=>points+card.points*.55,0) + trumps.reduce((n,c)=>n+c.points*.6,0)
    + (alone ? 0 : cards[suit+'-'+rank].strength*.45);
}

function simplePlay(view, actions) {
  let leader;
  for (const move of view.trick) if (!leader || beats(cards[move.card],cards[leader.card],view.trump)) leader=move;
  const pot = view.trick.reduce((n,m)=>n+cards[m.card].points,0);
  return best(actions,action=>{
    const c=cards[action.card], trump=c.suit===view.trump;
    if (!leader) return c.points * .35 + c.strength * .18 - (trump ? 5 : 0);
    const wins=beats(c,cards[leader.card],view.trump);
    const friendly=ally(view,leader.seat)===1;
    return (wins && !friendly ? pot + 2 : 0) + (friendly || wins ? .45 : -1) * c.points
      - (trump ? 2 : 0) - c.strength * .08;
  });
}

// Ogni gesto modifica solo il peso di un possibile socio. Rispondere fuori
// seme è sempre legale: non elimina nessuna distribuzione.
function allyEstimates(view) {
  const weights = [1,1,1,1,1];
  if (view.revealed !== null || !['caller','defender'].includes(view.role)) return weights.map((_,s)=>ally(view,s));
  for (const moves of [...view.history.map(t=>t.plays),view.trick]) {
    let leader;
    for (const move of moves) {
      const c=cards[move.card];
      const wins=!leader || beats(c,cards[leader.card],view.trump);
      if (leader?.seat===view.caller && move.seat!==view.seat) {
        if (!wins && c.points>=3) weights[move.seat]*=1.6;
        if (wins && c.suit===view.trump) weights[move.seat]*=.7;
      }
      if(wins) leader=move;
    }
  }
  for(const a of view.auction ?? []) if(a.type==='bid' && a.seat!==view.caller) weights[a.seat]*=.94;
  weights[view.seat]=0;
  if(view.role==='caller') weights[view.caller]=0;
  else weights[view.caller]=.35; // possibile solitaria
  const sum=weights.reduce((n,w)=>n+w,0);
  return weights.map((w,seat)=>seat===view.seat ? 1 : seat===view.caller ? 0 : view.role==='caller' ? w/sum : 1-w/sum);
}

function hardPlay(view,actions) {
  const sides=allyEstimates(view), trump=view.trump;
  const known=new Set([...view.hand,...view.trick.map(m=>m.card),...view.history.flatMap(t=>t.plays.map(m=>m.card))]);
  const unknown=deck.filter(c=>!known.has(c.id));
  const later=4-view.trick.length;
  let leader;
  for(const m of view.trick) if(!leader || beats(cards[m.card],cards[leader.card],trump)) leader=m;
  const pot=view.trick.reduce((n,m)=>n+cards[m.card].points,0);
  const trumpsLeft=unknown.filter(c=>c.suit===trump).length;
  const taken = [0, 0, 0, 0, 0];
  for (const trick of view.history) taken[trick.winner] += trick.points;
  const forContract = view.role !== 'defender';
  const target = forContract ? view.bid.target : 121 - view.bid.target;
  const contenders = view.revealed !== null ? [view.revealed]
    : view.role === 'solo' ? [view.caller]
    : view.role === 'partner' ? [view.seat]
    : taken.map((_, seat) => seat).filter(seat => seat !== view.seat && view.counts[seat] > 0);
  // Prima della rivelazione il risultato deve valere per ogni socio possibile,
  // compresa la solitaria del chiamante se chi decide è un difensore.
  const teams = contenders.map(holder => {
    const friendly = taken.map((_, seat) => (seat === view.caller || seat === holder) === forContract);
    const points = taken.reduce((sum, value, seat) => sum + (friendly[seat] ? value : 0), 0);
    return { friendly, points };
  });
  const awarded = taken.reduce((sum, value) => sum + value, 0);
  const stillOpen = teams.some(t => t.points < target && awarded - t.points < 121 - target);
  return best(actions,a=>{
    const c=cards[a.card], ahead=!leader || beats(c,cards[leader.card],trump);
    const winner=ahead ? view.seat : leader.seat, top=ahead ? c : cards[leader.card];
    const threats=unknown.filter(card=>beats(card,top,trump)).length;
    let friendly=sides[winner];
    if(later && threats) {
      let nextSide=0;
      for(let offset=1;offset<=later;offset++) nextSide+=sides[(view.seat+offset)%5];
      const challenge=1-Math.pow(Math.max(0,1-later/4),Math.min(3,threats));
      friendly += (nextSide/later-friendly)*challenge*.8;
    }
    const master=c.suit===trump && unknown.every(other=>!beats(other,c,trump));
    const reserve=(c.suit===trump && trumpsLeft ? 3.5+c.strength*.55 : c.strength*.22)
      + (master && view.hand.length>1 ? 3 : 0);
    let score=(2*friendly-1)*(pot+c.points+later*2.7+1) - reserve;
    if(!leader && c.suit===trump && trumpsLeft && (view.role==='caller'||view.role==='solo')) score+=3;
    if(view.role==='partner' && view.revealed===null && c.id===view.calledCard && view.hand.length>1) score-=1.4;
    if (stillOpen && (!later || !threats)) {
      const stake = pot + c.points;
      if (teams.every(t => t.points + (t.friendly[winner] ? stake : 0) >= target)) score += 1000;
      if (teams.every(t => awarded - t.points + (t.friendly[winner] ? 0 : stake) >= 121 - target)) score -= 1000;
    }
    return score;
  });
}

export function choose(view, difficulty = 'media') {
  const actions = legalActions(view);
  if (actions.length <= 1) return actions[0] ?? null;
  const estimate = difficulty === 'facile' ? simpleContract : difficulty === 'difficile' ? controlledContract : balancedContract;
  if (view.phase === 'auction') return bid(view, actions, estimate);
  if (view.phase === 'declare') {
    const hand = view.hand.map(id => cards[id]);
    return best(actions, action => estimate(hand, action.suit, action.rank ?? view.bid.rank));
  }
  if (view.blind) {
    // Conserva i carichi e, se il seme è noto al chiamante, anche le briscole.
    return best(actions, action => {
      const card = cards[action.card];
      return -card.points * 3 - card.strength - (card.suit === view.trump ? 12 : 0);
    });
  }
  if (difficulty === 'facile') return simplePlay(view,actions);
  if (difficulty === 'difficile') return hardPlay(view,actions);
  return play(view, actions);
}
