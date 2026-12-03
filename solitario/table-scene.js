function createTableScene(placeCards, deal) {
  const aspect = 1671 / 941;
  const camera = { height: 0.365, angle: Math.PI * 0.266, focal: 2.2 };
  const sin = Math.sin(camera.angle);
  const cos = Math.cos(camera.angle);
  const card = { width: 0.063, length: 0.088, thickness: 0.00032, radius: 0.003 };
  const lift = 0.009;
  const gripTilt = 2.5 * Math.PI / 180;

  // X points right, Y up, Z towards the player. All positions are in metres.
  function onPlane(u, v, y = 0) {
    const vertical = (1 - 2 * v) / camera.focal;
    const depth = (camera.height - y) / (sin - cos * vertical);
    return [(2 * u - 1) * depth * aspect / camera.focal, y, -(depth * cos + depth * sin * vertical)];
  }

  function project(x, y, z) {
    const depth = (camera.height - y) * sin - z * cos;
    const vertical = -(camera.height - y) * cos - z * sin;
    return [(1 + camera.focal * x / (aspect * depth)) / 2, (1 - camera.focal * vertical / depth) / 2];
  }

  // Trace the inner edge of the approved felt, extending the near edge beyond frame.
  const feltOutline = [
    [-0.12, 1.06], [0.004, 0.855], [0.143, 0.385], [0.157, 0.363], [0.18, 0.352],
    [0.82, 0.352], [0.849, 0.362], [0.866, 0.384], [0.998, 0.838], [1.12, 1.06],
  ];
  const felt = feltOutline.map(([u, v]) => onPlane(u, v));

  function onFelt(u, v) {
    if (u < 0 || u > 1 || v < 0 || v > 1) return false;
    let inside = false;
    for (const [i, [x, y]] of feltOutline.entries()) {
      const [nextX, nextY] = feltOutline[(i + 1) % feltOutline.length];
      if ((v < y) !== (v < nextY) && u < x + (v - y) * (nextX - x) / (nextY - y)) {
        inside = !inside;
      }
    }
    return inside;
  }

  function deckAt(u, v, scale) {
    const [x, , z] = onPlane(u, v);
    return { x, z, bottom: 0, top: 52 * card.thickness * scale, scale };
  }

  // The counter is part of the photograph. Match its smaller apparent scale.
  const reserve = deal ? { shelf: deckAt(0.198, 0.202, 0.35), felt: deckAt(0.421, 0.385, 1) } : null;

  const cards = [];
  function add(id, x, z, layer, rank, suit = '', column = null, faceUp = Boolean(rank), pile, foundation) {
    cards.push({ ...cardAt(id, x, z, layer, rank, suit, column, faceUp), pile, foundation });
  }

  function cardAt(id, x, z, layer, rank, suit, column, faceUp) {
    return {
      id, x, z, bottom: layer * card.thickness,
      top: (layer + 1) * card.thickness,
      rank, suit, column, faceUp,
    };
  }

  const foundationSlots = placeCards(onPlane, add, card, deal);
  const tableauSlots = deal ? deal.tableau.map((_, column) => tableauSlot(onPlane, column)) : [];
  const slots = {};
  const piles = { stock: [], waste: [] };
  if (deal) {
    for (const [name, u] of [['stock', 0.216], ['waste', 0.327]]) {
      const [x, , z] = onPlane(u, 0.385);
      slots[name] = { x, z, top: 0 };
    }
    syncPiles(deal);
  }

  function syncPiles(deal) {
    const oldCount = piles.stock.length + piles.waste.length;
    for (const name of ['stock', 'waste']) {
      const { x, z } = slots[name];
      piles[name] = deal[name].map(({ rank, suit, faceUp }, layer) => ({
        ...cardAt(`${name}-${layer}`, x + (name === 'stock' ? layer * 0.00013 : 0),
          z, layer, rank, suit, null, faceUp),
        pile: name,
      }));
    }
    cards.splice(0, oldCount, ...piles.stock, ...piles.waste);
  }

  function syncBoard() {
    cards.length = piles.stock.length + piles.waste.length;
    placeCards(onPlane, add, card, deal);
  }

  function contains(item, u, v) {
    const [x, , z] = onPlane(u, v, item.top);
    const scale = item.scale ?? 1;
    return onPaper((x - item.x) / scale, (z - item.z) / scale);
  }

  function onPaper(x, z) {
    const dx = Math.abs(x) - card.width / 2 + card.radius;
    const dz = Math.abs(z - card.length / 2) - card.length / 2 + card.radius;
    return Math.hypot(Math.max(dx, 0), Math.max(dz, 0)) <= card.radius;
  }

  function pick(u, v) {
    // Visit topmost layers first. A back still occludes any card under it.
    for (let index = cards.length - 1; index >= 0; index--) {
      const item = cards[index];
      if (contains(item, u, v)) return item;
    }
    return null;
  }

  function grabbable(first) {
    if (!first?.faceUp || first.pile === 'foundation' ||
        (first.pile === 'waste' && first !== piles.waste.at(-1))) return null;
    const items = first.column === null ? [first] :
      cards.filter(item => item.column === first.column && item.bottom >= first.bottom);
    return SolitaireDeal.isRun(items) ? new Set(items) : null;
  }

  function grasp(items, u, v) {
    const [first] = items;
    const [x, , z] = onPlane(u, v, first.top);
    return { items, x, z, height: first.top + lift };
  }

  function dragOffset(drag, u, v) {
    // Intersect the pointer ray at the lifted height so the same point stays under the cursor.
    const [x, , z] = onPlane(u, v, drag.height);
    return { x: x - drag.x, z: z - drag.z, pivotY: drag.height, pivotZ: z, tilt: gripTilt };
  }

  function liftedAt(items, offset, u, v) {
    const [groundX, , groundZ] = onPlane(u, v);
    const cosTilt = Math.cos(offset.tilt);
    const sinTilt = Math.sin(offset.tilt);
    for (const item of items) {
      // Intersect the ray with the tilted top face, then undo the rotation for the rounded hit area.
      const localY = item.top + lift - offset.pivotY;
      const ray = (cosTilt * (camera.height - offset.pivotY) - sinTilt * offset.pivotZ - localY) /
        (cosTilt * camera.height - sinTilt * groundZ);
      const y = camera.height * (1 - ray);
      const x = groundX * ray - offset.x - item.x;
      const z = groundZ * ray;
      const paperZ = offset.pivotZ + cosTilt * (z - offset.pivotZ) -
        sinTilt * (y - offset.pivotY) - offset.z - item.z;
      if (onPaper(x, paperZ)) return true;
    }
    return false;
  }

  function stockAt(u, v, item) {
    return item?.pile === 'stock' ||
      (!item && slots.stock && !piles.stock.length && piles.waste.length && contains(slots.stock, u, v));
  }

  function dropTarget(u, v, item) {
    if (!deal || u < 0 || u > 1 || v < 0 || v > 1) return null;
    if (item) {
      if (item.column !== null) return { column: item.column };
      return item.pile === 'foundation' ? { foundation: item.foundation } : null;
    }
    const foundation = foundationSlots.findIndex((slot, index) =>
      !deal.foundations[index].length && contains(slot, u, v));
    if (foundation !== -1) return { foundation };
    const column = tableauSlots.findIndex((slot, index) =>
      !deal.tableau[index].length && contains(slot, u, v));
    return column === -1 ? null : { column };
  }

  function emptyTableau() {
    return tableauSlots.filter((_, column) => !deal.tableau[column].length);
  }

  return { aspect, camera, card, lift, felt, cards, tableauSlots, foundationSlots, emptyTableau, slots, piles, syncPiles,
    syncBoard, project, pick, grabbable, grasp, dragOffset, liftedAt, stockAt, dropTarget, reserve, contains, onFelt };
}

function tableauSlot(onPlane, column) {
  const [x, , z] = onPlane(0.170 + 0.106 * column, 0.543);
  return { x, z, top: 0 };
}

function placeKlondike(onPlane, add, card, deal) {
  deal.tableau.forEach((pile, column) => {
    const { x, z } = tableauSlot(onPlane, column);
    const nearEdge = onPlane(0.5, 0.981, pile.length * card.thickness)[2];
    const available = nearEdge - z - card.length;
    const covered = pile.slice(0, -1).filter(item => !item.faceUp).length;
    const exposed = pile.length - 1 - covered;
    // Narrow the spacing of the backs first, keeping the indices of face-up cards visible.
    const backStep = Math.min(0.007, Math.max(0.0035, (available - exposed * 0.007) / Math.max(1, covered)));
    const faceStep = Math.min(0.007, (available - covered * backStep) / Math.max(1, exposed));
    let position = z;
    pile.forEach(({ rank, suit, faceUp }, layer) => {
      add(`colonna-${column + 1}-${layer}`, x, position, layer, rank, suit, column, faceUp);
      position += faceUp ? faceStep : backStep;
    });
  });

  return deal.foundations.map((pile, index) => {
    const [x, , z] = onPlane(0.520 + 0.096 * index, 0.385);
    pile.forEach(({ rank, suit, faceUp }, layer) => {
      add(`base-${index + 1}-${layer}`, x, z, layer, rank, suit, null, faceUp, 'foundation', index);
    });
    return { x, z, top: 0 };
  });
}

const restoredGame = SolitaireSave.load();
const initialDeal = restoredGame.deal;
const TableScene = createTableScene(placeKlondike, initialDeal);
