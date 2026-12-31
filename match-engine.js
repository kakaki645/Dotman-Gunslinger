(function () {
'use strict';

/* =========================================================
   DOTMAN GUNSLINGER - SERVER-SIDE MATCH ENGINE
   Used for Player vs Computer and Ghost Gauntlet.
   The browser only sends actions; this file decides what happens.
   ========================================================= */

// Works on the server (Node) and in the browser, where it is only used to
// preview the player's own moves instantly. The server's result always wins.
const crypto = typeof require === 'function' ? require('crypto') : null;

const CARD_DEFS = {
  shot: { name: 'Shot', cost: 2, type: 'attack', damage: 20 },
  heavy_shield: { name: 'Heavy Shield', cost: 2, type: 'shield', shield: 30 },
  heal: { name: 'Heal', cost: 2, type: 'heal', heal: 25 },
  buff: { name: 'Buff', cost: 1, type: 'buff', buff: 10, turns: 2 },
  debuff: { name: 'Debuff', cost: 1, type: 'debuff', debuff: 10, turns: 1 },
  double_shot: { name: 'Double Shot', cost: 3, type: 'attack', damage: 40, bullets: 2 },
  triple_shot: { name: 'Triple Shot', cost: 4, type: 'attack', damage: 70, bullets: 3 },
  shield: { name: 'Shield', cost: 1, type: 'shield', shield: 15 },
  evade: { name: 'Evade', cost: 2, type: 'evade', evade: 1 },
  addon: { name: 'Addon', cost: 1, type: 'addon', addon: 1 },
  heavy_shot: { name: 'Heavy Shot', cost: 4, type: 'attack', damage: 50, bullets: 1, stealPower: 1 },
  grenade: { name: 'Grenade', cost: 5, type: 'attack', damage: 100, bullets: 1 },
  skip: { name: 'Skip', cost: 4, type: 'skip' },
  slow_kill: { name: 'Slow Kill', cost: 3, type: 'dot', damage: 20, dot: 10, turns: 3 },
  health_plus: { name: 'Health Plus', cost: 5, type: 'heal', heal: 80 }
};

const SHOP_CARD_IDS = ['heavy_shot', 'grenade', 'skip', 'slow_kill', 'health_plus'];

const STARTER_CARDS = [
  'shot', 'heavy_shield', 'heal', 'buff', 'debuff',
  'double_shot', 'triple_shot', 'shield', 'evade', 'addon'
];

const CHARACTER_CARD_UNLOCKS = {
  the_rookie: [],
  sixshot: [],
  steel_phantom: ['slow_kill'],
  deadeye: ['slow_kill'],
  gold_trigger: ['slow_kill', 'heavy_shot'],
  red_havoc: ['slow_kill', 'heavy_shot'],
  grim_reaper: ['slow_kill', 'heavy_shot', 'skip'],
  nightfall: ['slow_kill', 'heavy_shot', 'skip'],
  bloodhound: ['slow_kill', 'heavy_shot', 'skip', 'health_plus'],
  shadow_viper: ['slow_kill', 'heavy_shot', 'skip', 'health_plus'],
  the_black_sovereign: ['slow_kill', 'heavy_shot', 'skip', 'health_plus', 'grenade']
};

const GHOST_ROSTER = [
  { id: 'the_rookie', name: 'The Rookie' },
  { id: 'sixshot', name: 'Sixshot' },
  { id: 'steel_phantom', name: 'Steel Phantom' },
  { id: 'deadeye', name: 'Deadeye' },
  { id: 'gold_trigger', name: 'Gold Trigger' },
  { id: 'red_havoc', name: 'Red Havoc' },
  { id: 'grim_reaper', name: 'Grim Reaper' },
  { id: 'nightfall', name: 'Nightfall' },
  { id: 'bloodhound', name: 'Bloodhound' },
  { id: 'shadow_viper', name: 'Shadow Viper' },
  { id: 'the_black_sovereign', name: 'The Black Sovereign' }
];

const TURN_MS = 10000;
// Time allowed for the browser to finish showing the computer's moves
// before the player's 10 seconds start counting on the server.
const ANIMATION_ALLOWANCE_MS = 12000;
const POTION_HEAL = 40;

/* ---------- rewards (decided here, never by the browser) ---------- */

const REWARDS = {
  pvc: { win: 10, loss: -5, winXp: 20, lossXp: 5, winRating: 10, lossRating: -5 }
};

function xpRequired(level) {
  return 100 + (Math.max(1, level) - 1) * 25;
}

/* ---------- helpers ---------- */

function shuffle(items) {
  const copy = [...items];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = crypto.randomInt(i + 1);
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

function newPlayer({ name, characterId, level, isAI, isHuman, collection, singles }) {
  return {
    name,
    characterId,
    passiveUsed: false,
    quickDrawUsed: false,
    ironGuardUsed: false,
    precisionShotUsed: false,
    bloodRushCount: 0,
    soulHarvestUsed: false,
    nightfallUsed: false,
    venomReady: false,
    sovereignTriggered: false,
    sovereignBonusReady: false,
    hp: 200,
    maxHp: 200,
    shield: 0,
    evade: 0,
    buff: 0,
    buffTurns: 0,
    debuff: 0,
    debuffTurns: 0,
    dot: [],
    power: 5,
    powerLimit: 5,
    pendingLimit: 0,
    skipNext: false,
    level,
    isAI,
    isHuman,
    collection: [...new Set(collection)],
    hand: [],
    singleInventory: [...singles],
    consumedSingles: []
  };
}

function starterCollection() {
  return [...STARTER_CARDS];
}

function makeAI(mode, humanLevel, stage) {
  if (mode === 'ghost') {
    const ghost = GHOST_ROSTER[stage - 1];
    return newPlayer({
      name: ghost.name,
      characterId: ghost.id,
      level: stage === 1 ? Math.max(1, humanLevel + 1) : humanLevel + stage,
      isAI: true,
      isHuman: false,
      collection: starterCollection(),
      singles: []
    });
  }

  return newPlayer({
    name: 'COMPUTER',
    characterId: 'sixshot',
    level: Math.max(1, humanLevel + 1),
    isAI: true,
    isHuman: false,
    collection: starterCollection(),
    singles: []
  });
}

/* ---------- match creation ---------- */

function createMatch(mode, playerRow) {
  if (!['pvc', 'ghost'].includes(mode)) {
    throw new Error('Unsupported match mode');
  }

  const characterId = playerRow.equipped_character || 'the_rookie';
  const owned = Array.isArray(playerRow.permanent_shop)
    ? playerRow.permanent_shop.filter(id => SHOP_CARD_IDS.includes(id))
    : [];
  const singles = Array.isArray(playerRow.single_use)
    ? playerRow.single_use.filter(id => SHOP_CARD_IDS.includes(id))
    : [];

  const human = newPlayer({
    name: 'PLAYER 1',
    characterId,
    level: playerRow.level || 1,
    isAI: false,
    isHuman: true,
    collection: [
      ...STARTER_CARDS,
      ...owned,
      ...(CHARACTER_CARD_UNLOCKS[characterId] || [])
    ],
    singles
  });

  const m = {
    id: crypto.randomBytes(16).toString('hex'),
    mode,
    players: [human, makeAI(mode, human.level, 1)],
    turn: 0,
    round: 1,
    over: false,
    phase: 'playing', // playing | stage_cleared | finished
    winner: null,
    ghostStage: 1,
    ghostWins: 0,
    potions: Math.max(0, Number(playerRow.potions) || 0),
    potionsUsed: 0,
    potionUsed: false,
    potionAvailable: (Number(playerRow.potions) || 0) > 0,
    deadline: 0,
    awaitingReady: false,
    pausedAt: 0,
    pauseBudgetMs: 60000,
    result: null,
    finalized: false,
    createdAt: Date.now(),
    lastActionAt: Date.now(),
    ev: []
  };

  if (human.characterId === 'the_rookie') {
    human.shield += 10;
    log(m, "PLAYER 1 activated Beginner's Luck: +10 shield.");
  }

  beginTurn(m, true);
  return m;
}

/* ---------- event log for animations ---------- */

function emit(m, event) {
  m.ev.push(event);
}

function log(m, message) {
  emit(m, { type: 'log', message });
}

function idx(m, player) {
  return m.players[0] === player ? 0 : 1;
}

const active = m => m.players[m.turn];
const other = m => m.players[1 - m.turn];

/* ---------- turns ---------- */

function beginTurn(m, first = false) {
  if (m.over) return;

  const player = active(m);

  player.passiveUsed = false;
  player.quickDrawUsed = false;
  player.ironGuardUsed = false;
  player.precisionShotUsed = false;
  player.bloodRushCount = 0;
  player.soulHarvestUsed = false;

  if (!first) {
    player.powerLimit = Math.min(7, player.powerLimit + player.pendingLimit);
    player.pendingLimit = 0;
    player.power = Math.min(7, player.power + 5);
  }

  const pool = [...player.collection, ...player.singleInventory];
  player.hand = shuffle(pool).slice(0, 3);

  // The player's clock really starts when the browser says it is ready
  // (after the computer's moves have been shown).
  m.awaitingReady = !player.isAI;
  m.deadline = player.isAI ? 0 : Date.now() + TURN_MS + ANIMATION_ALLOWANCE_MS;
  m.pausedAt = 0;
  m.pauseBudgetMs = 60000;
}

function tickEffects(m, player) {
  if (!player.dot.length) return;

  let total = 0;

  player.dot = player.dot.filter(effect => {
    const dealt = Math.min(effect.damage, player.hp);
    player.hp = Math.max(0, player.hp - effect.damage);
    total += dealt;
    effect.turns--;
    return effect.turns > 0;
  });

  if (total > 0) {
    emit(m, { type: 'damage', who: idx(m, player), amount: total, dot: true });
    log(m, `${player.name} took ${total} damage from Slow Kill.`);
  }
}

function decrementOwnEffects(player) {
  if (player.buffTurns > 0 && --player.buffTurns === 0) player.buff = 0;
  if (player.debuffTurns > 0 && --player.debuffTurns === 0) player.debuff = 0;
}

function endTurn(m) {
  if (m.over) return;

  const outgoing = active(m);
  const defending = other(m);

  tickEffects(m, outgoing);
  decrementOwnEffects(outgoing);

  if (checkWinner(m)) return;

  defending.shield = 0;
  defending.evade = 0;

  m.turn = 1 - m.turn;

  const next = active(m);

  if (next.skipNext) {
    next.skipNext = false;
    log(m, `${next.name}'s turn was skipped.`);

    tickEffects(m, next);
    decrementOwnEffects(next);

    if (checkWinner(m)) return;

    const skippedDefender = other(m);
    skippedDefender.shield = 0;
    skippedDefender.evade = 0;

    m.turn = 1 - m.turn;
    if (m.turn === 0) m.round++;

    beginTurn(m, false);
    return;
  }

  if (m.turn === 0) m.round++;
  beginTurn(m, false);
}

/* ---------- winning / ghost progression ---------- */

function checkWinner(m) {
  const [player, opponent] = m.players;

  if (player.hp > 0 && opponent.hp > 0) return false;

  m.over = true;
  m.winner = player.hp > 0 ? 0 : 1;
  m.deadline = 0;

  if (m.mode === 'ghost') {
    if (m.winner === 0) {
      m.ghostWins++;

      if (m.ghostStage >= GHOST_ROSTER.length) {
        m.phase = 'finished';
        m.result = { won: true, cleared: true };
      } else {
        m.phase = 'stage_cleared';
        log(m, `${GHOST_ROSTER[m.ghostStage - 1].name} defeated.`);
      }
    } else {
      m.phase = 'finished';
      m.result = { won: false, cleared: false };
    }
  } else {
    m.phase = 'finished';
    m.result = { won: m.winner === 0 };
  }

  return true;
}

// Called by the browser once the between-fight countdown is over.
function startNextGhost(m) {
  if (m.phase !== 'stage_cleared') {
    throw new Error('No ghost fight is waiting.');
  }

  const human = m.players[0];
  const carriedHP = human.hp;

  m.ghostStage++;
  human.hp = Math.min(100 + carriedHP, 200);

  m.potionUsed = false;
  m.potionAvailable = m.potions - m.potionsUsed > 0;

  m.players[1] = makeAI('ghost', human.level, m.ghostStage);

  m.turn = 1;
  m.round++;
  m.over = false;
  m.winner = null;
  m.phase = 'playing';

  beginTurn(m, false);
}

/* ---------- cards ---------- */

function dealDamage(m, attacker, target, amount, bullets, grenade) {
  emit(m, {
    type: 'shot',
    from: idx(m, attacker),
    to: idx(m, target),
    bullets,
    grenade: !!grenade
  });

  let damage = Math.max(0, amount);

  if (target.characterId === 'steel_phantom' && !target.ironGuardUsed) {
    damage = Math.max(0, damage - 10);
    target.ironGuardUsed = true;
    log(m, 'Iron Guard activated: 10 damage blocked.');
  }

  if (target.characterId === 'nightfall' && !target.nightfallUsed) {
    damage = Math.floor(damage * 0.5);
    target.nightfallUsed = true;
    log(m, 'Shadow Focus activated: 50% damage reduction.');
  }

  if (!grenade && target.evade > 0) {
    target.evade = 0;

    if (target.characterId === 'shadow_viper') {
      target.venomReady = true;
      log(m, 'Venom Counter activated: next attack gains 15 damage.');
    }

    log(m, `${target.name} evaded the complete attack!`);
    emit(m, { type: 'evade', who: idx(m, target) });
    return 0;
  }

  const blocked = grenade ? 0 : Math.min(target.shield, damage);
  target.shield -= blocked;
  damage -= blocked;

  if (damage > 0) {
    target.hp = Math.max(0, target.hp - damage);
    emit(m, { type: 'damage', who: idx(m, target), amount: damage });
  }

  if (blocked > 0) {
    log(m, `${target.name}'s shield absorbed ${blocked} damage.`);
  }

  if (
    target.characterId === 'the_black_sovereign' &&
    !target.sovereignTriggered &&
    target.hp > 0 &&
    target.hp <= target.maxHp / 2
  ) {
    target.sovereignTriggered = true;
    target.shield += 20;
    target.sovereignBonusReady = true;
    log(m, "Sovereign's Wrath activated: +20 shield and +20 next attack damage.");
  }

  return damage;
}

function applyCard(m, player, opponent, id) {
  const card = CARD_DEFS[id];
  if (!card) return;

  const singleIndex = player.singleInventory.indexOf(id);
  if (singleIndex >= 0) {
    player.singleInventory.splice(singleIndex, 1);
    player.consumedSingles.push(id);
  }

  const damageBonus = Math.max(0, player.buff - opponent.debuff);

  switch (card.type) {
    case 'attack': {
      let attackDamage = card.damage + damageBonus;

      if (player.characterId === 'sixshot' && !player.quickDrawUsed) {
        attackDamage += 5;
        player.quickDrawUsed = true;
        log(m, 'Quick Draw activated: +5 attack damage.');
      }

      if (player.characterId === 'deadeye' && !player.precisionShotUsed) {
        attackDamage = Math.floor(attackDamage * 1.15);
        player.precisionShotUsed = true;
        log(m, 'Precision Shot activated: +15% attack damage.');
      }

      if (player.characterId === 'gold_trigger' && opponent.hp <= opponent.maxHp / 2) {
        attackDamage += 10;
        log(m, 'Executioner activated: +10 attack damage.');
      }

      if (player.characterId === 'red_havoc') {
        const bonus = Math.min(15, (player.bloodRushCount + 1) * 5);
        attackDamage += bonus;
      }

      if (player.characterId === 'bloodhound' && player.hp <= player.maxHp / 2) {
        attackDamage += 10;
        log(m, 'Predator Instinct activated: +10 attack damage.');
      }

      if (player.characterId === 'shadow_viper' && player.venomReady) {
        attackDamage += 15;
        player.venomReady = false;
        log(m, 'Venom Counter activated: +15 attack damage.');
      }

      if (player.characterId === 'the_black_sovereign' && player.sovereignBonusReady) {
        attackDamage += 20;
        player.sovereignBonusReady = false;
        log(m, "Sovereign's Wrath: +20 attack damage.");
      }

      const dealt = dealDamage(
        m, player, opponent, attackDamage, card.bullets || 1, id === 'grenade'
      );

      if (player.characterId === 'red_havoc') {
        player.bloodRushCount = dealt > 0
          ? Math.min(3, player.bloodRushCount + 1)
          : 0;
      }

      if (player.characterId === 'grim_reaper' && dealt > 0 && !player.soulHarvestUsed) {
        const healed = Math.min(10, player.maxHp - player.hp);
        player.hp += healed;
        player.soulHarvestUsed = true;

        if (healed > 0) {
          emit(m, { type: 'heal', who: idx(m, player), amount: healed });
          log(m, `Soul Harvest restored ${healed} HP.`);
        }
      }

      if (card.stealPower) {
        const stolen = Math.min(card.stealPower, opponent.power);
        opponent.power -= stolen;
        player.power = Math.min(player.powerLimit, player.power + stolen);
        log(m, `${player.name} stole ${stolen} power.`);
      } else {
        log(m, `${player.name} used ${card.name}.`);
      }
      break;
    }

    case 'shield':
      player.shield += card.shield;
      log(m, `${player.name} gained ${card.shield} shield.`);
      break;

    case 'heal': {
      const healed = Math.min(card.heal, player.maxHp - player.hp);
      player.hp += healed;
      emit(m, { type: 'heal', who: idx(m, player), amount: healed });
      log(m, `${player.name} restored ${healed} HP.`);
      break;
    }

    case 'buff':
      player.buff += card.buff;
      player.buffTurns = Math.max(player.buffTurns, card.turns);
      log(m, `${player.name} gained +${card.buff} attack damage.`);
      break;

    case 'debuff':
      opponent.debuff += card.debuff;
      opponent.debuffTurns = Math.max(opponent.debuffTurns, card.turns);
      log(m, `${opponent.name} attack damage reduced.`);
      break;

    case 'evade':
      player.evade = Math.max(1, player.evade);
      log(m, `${player.name} prepared to evade the next complete attack.`);
      break;

    case 'addon':
      player.pendingLimit = Math.min(7, player.pendingLimit + card.addon);
      log(m, `${player.name} power limit will increase next turn.`);
      break;

    case 'skip':
      opponent.skipNext = true;
      log(m, `${player.name} will skip the opponent's next turn.`);
      break;

    case 'dot':
      dealDamage(m, player, opponent, card.damage + damageBonus, 1, false);
      opponent.dot.push({ damage: card.dot, turns: card.turns });
      log(m, `${player.name} used Slow Kill.`);
      break;
  }
}

function playCardAt(m, player, opponent, handIndex) {
  const id = player.hand[handIndex];
  const card = CARD_DEFS[id];

  player.power -= card.cost;
  player.hand.splice(handIndex, 1);

  emit(m, { type: 'card', who: idx(m, player), id });
  applyCard(m, player, opponent, id);
  checkWinner(m);
}

/* ---------- actions from the browser ---------- */

function fail(message) {
  const error = new Error(message);
  error.userFacing = true;
  return error;
}

function humanTurnGuard(m) {
  if (m.phase !== 'playing' || m.over) throw fail('This match is not in progress.');
  if (active(m).isAI) throw fail('It is not your turn.');
}

function actionPlay(m, handIndex, expectedId) {
  humanTurnGuard(m);

  if (!Number.isInteger(handIndex)) throw fail('Invalid card.');

  const player = active(m);
  const id = player.hand[handIndex];

  if (!id || !CARD_DEFS[id]) throw fail('Invalid card.');

  // The browser says which card it meant, so a stale position can never
  // play a different card by mistake.
  if (expectedId && expectedId !== id) throw fail('That card is no longer in your hand.');
  if (player.power < CARD_DEFS[id].cost) throw fail('Not enough power.');

  playCardAt(m, player, other(m), handIndex);
}

function actionPotion(m) {
  humanTurnGuard(m);
  if (!m.potionAvailable || m.potionUsed) throw fail('No healing potion available.');

  const player = m.players[0];
  if (player.hp >= player.maxHp) throw fail('Your HP is already full.');

  const healed = Math.min(POTION_HEAL, player.maxHp - player.hp);
  player.hp += healed;
  m.potionUsed = true;
  m.potionAvailable = false;
  m.potionsUsed++;

  emit(m, { type: 'heal', who: 0, amount: healed });
  log(m, `PLAYER 1 used a healing potion and restored ${healed} HP.`);
}

// The bot's choice logic, identical to the old browser version.
function aiChoose(ai, human) {
  const affordable = ai.hand
    .map((id, index) => ({ id, index, card: CARD_DEFS[id] }))
    .filter(item => item.card && item.card.cost <= ai.power);

  if (!affordable.length) return null;

  return (
    affordable.find(i => i.card.type === 'heal' && ai.hp < ai.maxHp - 35) ||
    affordable.find(i => i.card.type === 'shield' && ai.hp < 100) ||
    affordable.find(i => i.card.type === 'evade' && human.power >= 3) ||
    affordable.find(i => i.card.type === 'attack' && human.hp < 75) ||
    affordable.find(i => i.card.type === 'attack') ||
    affordable[0]
  );
}

/*
 * Runs every computer turn until it is the human's turn again
 * (or the fight ends). Each card the computer plays becomes one frame
 * so the browser can animate them one after another.
 */
function runComputer(m, frames) {
  let safety = 0;

  while (!m.over && active(m).isAI && safety++ < 10) {
    const ai = active(m);
    const human = other(m);

    let plays = 0;

    while (ai.hand.length && plays++ < 3 && !m.over) {
      const choice = aiChoose(ai, human);
      if (!choice) break;

      playCardAt(m, ai, human, choice.index);
      frames.push(takeFrame(m));
    }

    if (m.over) return;

    endTurn(m);
    frames.push(takeFrame(m));
  }
}

function actionEndTurn(m, frames) {
  humanTurnGuard(m);
  endTurn(m);
  frames.push(takeFrame(m));
  runComputer(m, frames);
}

// Applies a missed 10-second turn (and any computer turns that follow).
function settleTimeout(m, frames, now = Date.now()) {
  let guard = 0;

  while (
    m.phase === 'playing' &&
    !m.over &&
    !active(m).isAI &&
    !m.pausedAt &&
    m.deadline &&
    now > m.deadline + 1500 &&
    guard++ < 20
  ) {
    log(m, `${active(m).name} ran out of time. Turn ended.`);
    endTurn(m);
    frames.push(takeFrame(m));
    runComputer(m, frames);
    now = Date.now();
  }
}

function actionNextGhost(m, frames) {
  startNextGhost(m);
  frames.push(takeFrame(m));
  runComputer(m, frames);
}

// The browser has finished showing the computer's moves: the player's
// 10 seconds start now.
function actionReady(m) {
  if (m.phase !== 'playing' || m.over || active(m).isAI) return;

  if (m.awaitingReady) {
    m.awaitingReady = false;
    m.deadline = Date.now() + TURN_MS;
  }
}

function actionPause(m) {
  if (m.phase !== 'playing' || m.over || active(m).isAI) return;
  if (!m.pausedAt) m.pausedAt = Date.now();
}

function actionResume(m, humanRow) {
  if (m.pausedAt) {
    const used = Math.min(Date.now() - m.pausedAt, m.pauseBudgetMs);
    m.pauseBudgetMs -= used;
    m.deadline += used;
    m.pausedAt = 0;
  }

  // Cards bought while the shop was open join the deck.
  if (humanRow) {
    const human = m.players[0];
    const owned = Array.isArray(humanRow.permanent_shop)
      ? humanRow.permanent_shop.filter(id => SHOP_CARD_IDS.includes(id))
      : [];

    for (const id of owned) {
      if (!human.collection.includes(id)) human.collection.push(id);
    }

    m.potions = Math.max(0, Number(humanRow.potions) || 0);

    if (!m.potionUsed) {
      m.potionAvailable = m.potions - m.potionsUsed > 0;
    }
  }
}

/* ---------- snapshots ---------- */

function publicPlayer(p, showHand) {
  return {
    name: p.name,
    characterId: p.characterId,
    hp: p.hp,
    maxHp: p.maxHp,
    shield: p.shield,
    evade: p.evade,
    buff: p.buff,
    buffTurns: p.buffTurns,
    debuff: p.debuff,
    debuffTurns: p.debuffTurns,
    dot: p.dot.map(d => ({ damage: d.damage, turns: d.turns })),
    power: p.power,
    powerLimit: p.powerLimit,
    skipNext: p.skipNext,
    level: p.level,
    isAI: p.isAI,
    isHuman: p.isHuman,
    hand: showHand ? [...p.hand] : [],
    // Rule flags: the browser needs them to preview the player's own moves.
    pendingLimit: p.pendingLimit,
    passiveUsed: p.passiveUsed,
    quickDrawUsed: p.quickDrawUsed,
    ironGuardUsed: p.ironGuardUsed,
    precisionShotUsed: p.precisionShotUsed,
    bloodRushCount: p.bloodRushCount,
    soulHarvestUsed: p.soulHarvestUsed,
    nightfallUsed: p.nightfallUsed,
    venomReady: p.venomReady,
    sovereignTriggered: p.sovereignTriggered,
    sovereignBonusReady: p.sovereignBonusReady
  };
}

function snapshot(m) {
  const turnMs = m.awaitingReady
    ? TURN_MS
    : m.deadline
      ? Math.min(TURN_MS, Math.max(0, m.deadline - (m.pausedAt || Date.now())))
      : 0;

  return {
    matchId: m.id,
    mode: m.mode,
    players: m.players.map((p, i) => publicPlayer(p, i === m.turn && !p.isAI)),
    turn: m.turn,
    round: m.round,
    over: m.over,
    phase: m.phase,
    winner: m.winner,
    ghostStage: m.ghostStage,
    ghostWins: m.ghostWins,
    potionUsed: m.potionUsed,
    potionAvailable: m.potionAvailable,
    secondsLeft: Math.ceil(turnMs / 1000)
  };
}

function takeFrame(m) {
  const events = m.ev;
  m.ev = [];
  return { events, state: snapshot(m) };
}

/* ---------- final results (server decides everything) ---------- */

/*
 * Works out what a finished match changes on the player's record.
 * Returns the new column values plus a summary for the result screen.
 */
function computeOutcome(m, row) {
  const points = Number(row.points) || 0;
  let level = row.level || 1;
  let xp = row.xp || 0;
  let wins = row.wins || 0;
  let losses = row.losses || 0;
  let totalMatches = row.total_matches || 0;
  let pvcRating = row.pvc_rating ?? 100;

  const addXp = amount => {
    xp += amount;
    while (xp >= xpRequired(level)) {
      xp -= xpRequired(level);
      level++;
    }
  };

  let delta = 0;
  let summary;

  if (m.mode === 'pvc') {
    const reward = REWARDS.pvc;
    const won = m.result.won;

    delta = won ? reward.win : reward.loss;
    totalMatches++;

    if (won) {
      wins++;
      addXp(reward.winXp);
      pvcRating = Math.max(0, pvcRating + reward.winRating);
    } else {
      losses++;
      addXp(reward.lossXp);
      pvcRating = Math.max(0, pvcRating + reward.lossRating);
    }

    summary = { won, delta };
  } else {
    // Ghost Gauntlet: 10 points per ghost defeated, win or lose.
    delta = m.ghostWins * 10;
    totalMatches++;

    if (m.result.cleared) {
      wins++;
      addXp(50);
    } else {
      losses++;
      addXp(m.ghostWins * 10);
    }

    summary = {
      won: m.result.cleared,
      cleared: m.result.cleared,
      delta,
      ghostWins: m.ghostWins,
      ghostStage: m.ghostStage
    };
  }

  // The balance can never go below zero.
  const newPoints = Math.max(0, points + delta);
  summary.delta = newPoints - points;
  summary.points = newPoints;

  // Items used in the match are consumed.
  const human = m.players[0];
  const singles = Array.isArray(row.single_use) ? [...row.single_use] : [];

  for (const id of human.consumedSingles) {
    const at = singles.indexOf(id);
    if (at >= 0) singles.splice(at, 1);
  }

  const potions = Math.max(
    0,
    (Number(row.potions) || 0) - m.potionsUsed
  );

  return {
    update: {
      points: newPoints,
      level,
      xp,
      wins,
      losses,
      total_matches: totalMatches,
      pvc_rating: pvcRating,
      single_use: singles,
      potions,
      updated_at: new Date().toISOString()
    },
    summary: {
      ...summary,
      level,
      xp,
      wins,
      losses,
      totalMatches,
      pvcRating,
      potions,
      singleUse: singles
    }
  };
}

/* ---------- browser preview of the player's own moves ---------- */

// Builds a match from a server snapshot so the browser can run the same
// rules on the player's own cards and show the result instantly.
function fromSnapshot(snap) {
  return {
    id: snap.matchId,
    mode: snap.mode,
    players: snap.players.map(p => ({
      ...p,
      dot: p.dot.map(d => ({ ...d })),
      hand: [...p.hand],
      collection: [],
      singleInventory: [],
      consumedSingles: []
    })),
    turn: snap.turn,
    round: snap.round,
    over: false,
    phase: 'playing',
    winner: null,
    ghostStage: snap.ghostStage,
    ghostWins: snap.ghostWins,
    potions: 1,
    potionsUsed: 0,
    potionUsed: snap.potionUsed,
    potionAvailable: snap.potionAvailable,
    deadline: 0,
    result: null,
    ev: []
  };
}

// Plays one card on a preview match. Returns the events to show.
function previewPlay(m, handIndex) {
  actionPlay(m, handIndex);
  return takeFrame(m).events;
}

function previewPotion(m) {
  actionPotion(m);
  return takeFrame(m).events;
}

const api = {
  CARD_DEFS,
  GHOST_ROSTER,
  createMatch,
  actionPlay,
  actionPotion,
  actionEndTurn,
  actionNextGhost,
  actionPause,
  actionResume,
  settleTimeout,
  snapshot,
  takeFrame,
  actionReady,
  fromSnapshot,
  previewPlay,
  previewPotion,
  computeOutcome
};

if (typeof module !== 'undefined' && module.exports) {
  module.exports = api;
} else {
  window.DotmanEngine = api;
}

})();
