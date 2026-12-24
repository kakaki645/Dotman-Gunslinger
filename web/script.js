'use strict';

/* =========================================================
   DOTMAN GUNSLINGER
   Local browser prototype
   ========================================================= */

const CARD_DEFS = {
  shot: {
    name: 'Shot', cost: 2, type: 'attack',
    damage: 20, desc: 'Deal 20 damage.'
  },
  heavy_shield: {
    name: 'Heavy Shield', cost: 2, type: 'shield',
    shield: 30, desc: 'Gain 30 shield.'
  },
  heal: {
    name: 'Heal', cost: 2, type: 'heal',
    heal: 25, desc: 'Restore 25 HP.'
  },
  buff: {
    name: 'Buff', cost: 1, type: 'buff',
    buff: 10, turns: 2, desc: '+10 attack damage for 2 turns.'
  },
  debuff: {
    name: 'Debuff', cost: 1, type: 'debuff',
    debuff: 10, turns: 1, desc: 'Reduce opponent attack damage by 10.'
  },
  double_shot: {
    name: 'Double Shot', cost: 3, type: 'attack',
    damage: 40, bullets: 2, desc: 'Fire 2 shots for 40 total damage.'
  },
  triple_shot: {
    name: 'Triple Shot', cost: 4, type: 'attack',
    damage: 70, bullets: 3, desc: 'Fire 3 shots for 70 total damage.'
  },
  shield: {
    name: 'Shield', cost: 1, type: 'shield',
    shield: 15, desc: 'Gain 15 shield.'
  },
  evade: {
    name: 'Evade', cost: 2, type: 'evade',
    evade: 1, desc: 'Avoid the next complete incoming attack.'
  },
  addon: {
    name: 'Addon', cost: 1, type: 'addon',
    addon: 1, desc: 'Increase next turn power limit by 1.'
  },
  heavy_shot: {
    name: 'Heavy Shot', cost: 4, type: 'attack',
    damage: 50, bullets: 1, stealPower: 1, shop: true,
    desc: 'Deal 50 damage and steal 1 opponent power.'
  },
  grenade: {
    name: 'Grenade', cost: 5, type: 'attack',
    damage: 100, bullets: 1, shop: true,
    desc: 'Deal 100 damage.'
  },
  skip: {
    name: 'Skip', cost: 4, type: 'skip',
    shop: true, desc: 'Skip the opponentâ€™s next turn.'
  },
  slow_kill: {
    name: 'Slow Kill', cost: 3, type: 'dot',
    damage: 20, dot: 10, turns: 3, shop: true,
    desc: 'Deal 20 damage, then 10 damage for 3 turns.'
  },
  health_plus: {
    name: 'Health Plus', cost: 5, type: 'heal',
    heal: 80, shop: true, desc: 'Restore 80 HP.'
  }
};

const SHOP = [
  { id: 'heavy_shot', single: 50, permanent: 250 },
  { id: 'grenade', single: 80, permanent: 400 },
  { id: 'skip', single: 60, permanent: 300 },
  { id: 'slow_kill', single: 55, permanent: 275 },
  { id: 'health_plus', single: 50, permanent: 250 }
];

const POTION = {
  id: 'healing_potion',
  name: 'Healing Potion',
  price: 50,
  heal: 40,
  desc: 'Restore up to 40 HP. Usable once per match, including during the opponentâ€™s turn.'
};

const STARTER_CARDS = [
  'shot', 'heavy_shield', 'heal', 'buff', 'debuff',
  'double_shot', 'triple_shot', 'shield', 'evade', 'addon'
];

const STORAGE_KEY = 'magicSliceLocal_v2';
const OLD_STORAGE_KEY = 'magicSliceLocal_v1';

const $ = id => document.getElementById(id);

const state = {
  mode: 'pvp',
  lastMode: 'pvp',
  players: [],
  turn: 0,
  round: 1,
  seconds: 10,
  timer: null,
  matchOver: false,
  shopOpen: false,
  ghostWins: 0,
  ghostStage: 1,
  log: [],
  potionUsed: false,
  potionAvailable: false,
  matchStarted: false
};

let profile = loadProfile();
let audioCtx = null;
let musicTimer = null;
let musicEnabled = true;
let toastTimer = null;

/* =========================================================
   PROFILE AND STORAGE
   ========================================================= */

function defaultProfile() {
  return {
    username: 'PLAYER 1',
    points: 100,
    level: 1,
    xp: 0,
    wins: 0,
    losses: 0,
    totalMatches: 0,
    pvpRating: 1000,
    pvcRating: 100,
    permanentShop: [],
    singleUse: [],
    potions: 0,
    boards: { pvp: [], pvc: [] },
    history: [],
    createdAt: Date.now()
  };
}

function loadProfile() {
  try {
    let saved = JSON.parse(localStorage.getItem(STORAGE_KEY));

    if (!saved) {
      const old = JSON.parse(localStorage.getItem(OLD_STORAGE_KEY));
      if (old && typeof old.points === 'number') {
        saved = old;
      }
    }

    if (saved && typeof saved.points === 'number') {
      const base = defaultProfile();
      return {
        ...base,
        ...saved,
        permanentShop: Array.isArray(saved.permanentShop) ? saved.permanentShop : [],
        singleUse: Array.isArray(saved.singleUse) ? saved.singleUse : [],
        history: Array.isArray(saved.history) ? saved.history : [],
        boards: saved.boards || base.boards
      };
    }
  } catch (error) {
    console.warn('Could not load saved profile:', error);
  }

  return defaultProfile();
}

function saveProfile() {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(profile));
  } catch (error) {
    console.error('Could not save profile:', error);
    toast('Could not save your profile in this browser.');
  }

  updateHome();
  updateProfileScreen();
}

function addXP(amount) {
  profile.xp += amount;

  while (profile.xp >= xpRequired(profile.level)) {
    profile.xp -= xpRequired(profile.level);
    profile.level++;
    toast(`LEVEL UP! You are now level ${profile.level}.`);
  }
}

function xpRequired(level) {
  return 100 + (Math.max(1, level) - 1) * 25;
}

function winRate() {
  if (!profile.totalMatches) return 0;
  return Math.round((profile.wins / profile.totalMatches) * 100);
}

/* =========================================================
   GENERAL HELPERS
   ========================================================= */

function rand(min, max) {
  return Math.floor(Math.random() * (max - min + 1)) + min;
}

function shuffle(items) {
  const result = [...items];

  for (let i = result.length - 1; i > 0; i--) {
    const j = rand(0, i);
    [result[i], result[j]] = [result[j], result[i]];
  }

  return result;
}

function escapeHtml(value) {
  return String(value).replace(/[&<>"']/g, char => ({
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    '"': '&quot;',
    "'": '&#39;'
  })[char]);
}

function imagePath(id) {
  return `cards/${id}.png`;
}

function activePlayer() {
  return state.players[state.turn];
}

function enemyPlayer() {
  return state.players[1 - state.turn];
}

function showScreen(id) {
  document.querySelectorAll('.screen').forEach(screen => {
    screen.classList.remove('active');
  });

  const target = $(id);
  if (target) target.classList.add('active');
}

function toast(message) {
  const element = $('toast');
  if (!element) return;

  element.textContent = message;
  element.classList.add('show');

  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => {
    element.classList.remove('show');
  }, 2200);
}

/* =========================================================
   HOME AND PROFILE
   ========================================================= */

function updateHome() {
  $('homeLevel').textContent = profile.level;
  $('homePoints').textContent = profile.points;
  $('homeWins').textContent = profile.wins;
  $('homeLosses').textContent = profile.losses;
  $('homeCollection').textContent =
    STARTER_CARDS.length + profile.permanentShop.length;

  renderLeaderboard('pvp');
}

function updateProfileScreen() {
  $('profileName').textContent = profile.username;
  $('profileLevel').textContent = profile.level;
  $('profilePoints').textContent = profile.points;
  $('profileWins').textContent = profile.wins;
  $('profileLosses').textContent = profile.losses;
  $('profileMatches').textContent = profile.totalMatches;
  $('profileWinRate').textContent = `${winRate()}%`;
  $('profileXP').textContent = `${profile.xp} / ${xpRequired(profile.level)} XP`;

  const percentage = Math.min(
    100,
    (profile.xp / xpRequired(profile.level)) * 100
  );

  $('profileXPBar').style.width = `${percentage}%`;

  $('profileRating').textContent = profile.pvpRating;
  $('profileComputerRating').textContent = profile.pvcRating;
  $('profilePotions').textContent = profile.potions;

  renderCollection();
  renderHistory();
}

function renderCollection() {
  const collection = [...STARTER_CARDS, ...profile.permanentShop];
  const unique = [...new Set(collection)];

  $('collectionCount').textContent = unique.length;

  $('collectionGrid').innerHTML = unique.map(id => {
    const card = CARD_DEFS[id];
    if (!card) return '';

    return `
      <article class="collection-card">
        <img src="${imagePath(id)}" alt="${escapeHtml(card.name)}">
        <div>
          <strong>${escapeHtml(card.name)}</strong>
          <small>${profile.permanentShop.includes(id) ? 'PERMANENTLY UNLOCKED' : 'STARTER CARD'}</small>
          <p>${escapeHtml(card.desc)}</p>
        </div>
      </article>
    `;
  }).join('');
}

function renderHistory() {
  const history = profile.history.slice(0, 10);

  $('historyList').innerHTML = history.length
    ? history.map(item => `
      <div class="history-row">
        <span class="${item.result === 'WIN' ? 'history-win' : 'history-loss'}">
          ${escapeHtml(item.result)}
        </span>
        <span>${escapeHtml(item.mode)}</span>
        <span>${escapeHtml(item.opponent)}</span>
        <span>${item.points >= 0 ? '+' : ''}${item.points} PTS</span>
      </div>
    `).join('')
    : '<p class="muted">No matches recorded yet.</p>';
}

function renderLeaderboard(board) {
  document.querySelectorAll('[data-board]').forEach(button => {
    button.classList.toggle('selected', button.dataset.board === board);
  });

  const fallback = board === 'pvp'
    ? [
        { name: 'You', score: profile.pvpRating },
        { name: 'BladeRunner', score: 1180 },
        { name: 'GhostHunter', score: 1120 }
      ]
    : [
        { name: 'You', score: profile.pvcRating },
        { name: 'TrainingAce', score: 160 },
        { name: 'BotSlayer', score: 145 }
      ];

  const rows = [...fallback].sort((a, b) => b.score - a.score).slice(0, 5);

  $('leaderboardRows').innerHTML = rows.map((row, index) => `
    <div class="leader-row">
      <span class="rank">#${index + 1}</span>
      <span class="leader-name">${escapeHtml(row.name)}</span>
      <b>${row.score} ${board === 'pvp' ? 'RATING' : 'PTS'}</b>
    </div>
  `).join('');
}

/* =========================================================
   PLAYER AND MATCH SETUP
   ========================================================= */

function playerTemplate(name, isAI = false, level = 1, isHuman = false) {
  const collection = [...STARTER_CARDS];

  if (isHuman) {
    collection.push(...profile.permanentShop);
  }

  return {
    name,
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
    collection,
    hand: [],
    singleInventory: isHuman ? [...profile.singleUse] : [],
    wins: 0
  };
}

function startMatch(mode) {
  startMusic();
  stopTimer();

  state.mode = mode;
  state.lastMode = mode;
  state.round = 1;
  state.turn = 0;
  state.matchOver = false;
  state.log = [];
  state.ghostWins = 0;
  state.ghostStage = 1;
  state.potionUsed = false;
  state.potionAvailable = profile.potions > 0;
  state.matchStarted = true;

  const playerOne = playerTemplate('PLAYER 1', false, profile.level, true);

  let playerTwo;

  if (mode === 'pvp') {
    playerTwo = playerTemplate('PLAYER 2', false, 1, false);
  } else {
    playerTwo = playerTemplate(
      mode === 'ghost' ? 'GHOST 1' : 'COMPUTER',
      true,
      Math.max(1, profile.level + 1),
      false
    );
  }

  state.players = [playerOne, playerTwo];

  $('modeLabel').textContent =
    mode === 'pvp' ? 'PLAYER VS PLAYER' :
    mode === 'pvc' ? 'PLAYER VS COMPUTER' : 'GHOST RUN';

  $('matchTitle').textContent =
    mode === 'ghost' ? 'GHOST GAUNTLET' : 'THE DUEL';

  $('opponentLabel').textContent =
    mode === 'pvp' ? 'PLAYER 2' :
    mode === 'ghost' ? 'GHOST OPPONENT' : 'COMPUTER';

  $('opponentName').textContent = playerTwo.name;
  $('playerName').textContent = profile.username;

  $('playerArt').src = 'assets/player1.webp';
  $('opponentArt').src = 'assets/player2.webp';

  $('playerArt').style.display = '';
  $('opponentArt').style.display = '';

  $('battleLog').textContent = 'The duel is ready. Choose your first card.';

  showScreen('battleScreen');
  beginTurn(true);
}

/* =========================================================
   TURNS, POWER AND TIMER
   ========================================================= */

function beginTurn(first = false) {
  if (state.matchOver) return;

  const player = activePlayer();

  if (!first) {
    player.powerLimit = Math.min(7, player.powerLimit + player.pendingLimit);
    player.pendingLimit = 0;
    player.power = Math.min(player.powerLimit, player.power + 5);
  }

  const drawPool = [...player.collection, ...player.singleInventory];
  player.hand = shuffle(drawPool).slice(0, 3);

  state.seconds = 10;
  state.shopOpen = false;

  renderBattle();

  if (player.isAI) {
    $('turnCaption').textContent = 'COMPUTER THINKING';
    $('timerText').textContent = 'â€”';
        setTimeout(() => {
      if (!state.matchOver && activePlayer() === player) {
        computerPlay();
      }
    }, 650);
  } else {
    startTimer();
  }
}

function startTimer() {
  stopTimer();

  state.seconds = 10;
  $('timerText').textContent = '10';

  state.timer = setInterval(() => {
    if (state.shopOpen || state.matchOver) return;

    state.seconds--;
    $('timerText').textContent = Math.max(0, state.seconds);

    if (state.seconds <= 0) {
      stopTimer();
      log(`${activePlayer().name} ran out of time. Turn ended.`);
      endTurn(true);
    }
  }, 1000);
}

function stopTimer() {
  if (state.timer) {
    clearInterval(state.timer);
    state.timer = null;
  }
}

/* =========================================================
   BATTLE DISPLAY
   ========================================================= */

function log(message) {
  state.log.unshift(message);
  state.log = state.log.slice(0, 5);
  $('battleLog').textContent = state.log.join('  â€¢  ');
}

function statusHTML(player) {
  const statuses = [];

  if (player.shield > 0) statuses.push(`SHIELD ${player.shield}`);
  if (player.evade > 0) statuses.push(`EVADE Ã—${player.evade}`);
  if (player.buffTurns > 0) statuses.push(`BUFF ${player.buff} (${player.buffTurns})`);
  if (player.debuffTurns > 0) statuses.push(`DEBUFF ${player.debuff} (${player.debuffTurns})`);
  if (player.dot.length) statuses.push(`BURN ${player.dot.length}`);
  if (player.skipNext) statuses.push('SKIP NEXT');

  return statuses.map(status =>
    `<span class="status-chip">${escapeHtml(status)}</span>`
  ).join('');
}

function renderBattle() {
  if (state.players.length !== 2) return;

  const player = state.players[0];
  const opponent = state.players[1];
  const current = activePlayer();

  $('roundNumber').textContent = state.round;

  $('playerHpText').textContent = `${player.hp} / ${player.maxHp}`;
  $('opponentHpText').textContent = `${opponent.hp} / ${opponent.maxHp}`;

  $('playerHpBar').style.width = `${Math.max(0, player.hp / player.maxHp * 100)}%`;
  $('opponentHpBar').style.width = `${Math.max(0, opponent.hp / opponent.maxHp * 100)}%`;

  $('powerText').textContent = current.power;
  $('powerLimitText').textContent = `/ ${current.powerLimit}`;
  $('powerBar').style.width =
    `${Math.min(100, current.power / Math.max(1, current.powerLimit) * 100)}%`;

  $('battlePoints').textContent = profile.points;

  $('playerLevel').textContent = `LVL ${player.level}`;
  $('opponentLevel').textContent = `LVL ${opponent.level}`;

  $('playerStatuses').innerHTML = statusHTML(player);
  $('opponentStatuses').innerHTML = statusHTML(opponent);

  $('turnCaption').textContent =
    current.isAI ? 'COMPUTER TURN' : `${current.name} TURN`;

  $('timerText').textContent = current.isAI ? 'â€”' : state.seconds;

  $('handCount').textContent = current.hand.length;

  $('hand').innerHTML = current.hand.map((id, index) => {
    const card = CARD_DEFS[id];
    if (!card) return '';

    const affordable = current.power >= card.cost;

    return `
      <button class="game-card"
        data-card-index="${index}"
        ${!affordable || current.isAI ? 'disabled' : ''}>
        <span class="card-cost">${card.cost} P</span>
        <img src="${imagePath(id)}" alt="${escapeHtml(card.name)}"
          onerror="this.style.display='none'">
        <div class="card-meta">
          <div class="card-title">${escapeHtml(card.name)}</div>
          <div class="card-desc">${escapeHtml(card.desc)}</div>
        </div>
      </button>
    `;
  }).join('');

  $('endTurn').disabled = current.isAI || state.matchOver;
  $('openShop').disabled = current.isAI || state.matchOver;
  $('openShopTop').disabled = current.isAI || state.matchOver;

  $('potionButton').disabled =
    !state.potionAvailable ||
    state.potionUsed ||
    state.players[0].hp >= state.players[0].maxHp;

  $('potionButton').textContent = state.potionUsed
    ? 'POTION USED'
    : `USE HEALING POTION (${POTION.heal} HP)`;

  $('potionStatus').textContent = state.potionUsed
    ? 'Already used this match'
    : state.potionAvailable
      ? 'Available once this match'
      : 'No potion available';

  document.querySelectorAll('[data-card-index]').forEach(button => {
    button.addEventListener('click', () => {
      playCard(Number(button.dataset.cardIndex));
    });
  });
}

/* =========================================================
   CARD PLAY AND EFFECTS
   ========================================================= */

function playCard(index) {
  const player = activePlayer();

  if (player.isAI || state.matchOver) return;

  const id = player.hand[index];
  if (!id) return;

  const card = CARD_DEFS[id];

  if (player.power < card.cost) {
    toast('Not enough power.');
    return;
  }

  player.power -= card.cost;
  player.hand.splice(index, 1);

  showCardEmoji(player, id);
  playCardSound();

  applyCard(player, enemyPlayer(), id);

  if (checkWinner()) return;

  renderBattle();
}

function applyCard(player, opponent, id) {
  const card = CARD_DEFS[id];
  if (!card) return;

  const singleIndex = player.singleInventory.indexOf(id);

  if (singleIndex >= 0) {
    player.singleInventory.splice(singleIndex, 1);

    if (player.isHuman) {
      const profileIndex = profile.singleUse.indexOf(id);
      if (profileIndex >= 0) profile.singleUse.splice(profileIndex, 1);
      saveProfile();
    }
  }

  const damageBonus = Math.max(0, player.buff - opponent.debuff);

  switch (card.type) {
    case 'attack':
      dealDamage(
        player,
        opponent,
        card.damage + damageBonus,
        card.bullets || 1,
        id === 'grenade' ? 'grenade' : 'gun'
      );

      if (card.stealPower) {
        const stolen = Math.min(card.stealPower, opponent.power);
        opponent.power -= stolen;
        player.power = Math.min(player.powerLimit, player.power + stolen);
        log(`${player.name} stole ${stolen} power.`);
      } else {
        log(`${player.name} used ${card.name}.`);
      }
      break;

    case 'shield':
      player.shield += card.shield;
      log(`${player.name} gained ${card.shield} shield.`);
      break;

    case 'heal': {
      const healed = Math.min(card.heal, player.maxHp - player.hp);
      player.hp += healed;

      floatText(
        player === state.players[0] ? 'playerPanel' : 'opponentPanel',
        `+${healed}`,
        true
      );

      log(`${player.name} restored ${healed} HP.`);
      break;
    }

    case 'buff':
      player.buff += card.buff;
      player.buffTurns = Math.max(player.buffTurns, card.turns);
      log(`${player.name} gained +${card.buff} attack damage.`);
      break;

    case 'debuff':
      opponent.debuff += card.debuff;
      opponent.debuffTurns = Math.max(opponent.debuffTurns, card.turns);
      log(`${opponent.name} attack damage reduced.`);
      break;

    case 'evade':
      player.evade = Math.max(1, player.evade);
      log(`${player.name} prepared to evade the next complete attack.`);
      break;

    case 'addon':
      player.pendingLimit = Math.min(7, player.pendingLimit + card.addon);
      log(`${player.name} power limit will increase next turn.`);
      break;

    case 'skip':
      opponent.skipNext = true;
      log(`${player.name} will skip the opponent's next turn.`);
      break;

    case 'dot':
      dealDamage(player, opponent, card.damage + damageBonus, 1);
      opponent.dot.push({ damage: card.dot, turns: card.turns });
      log(`${player.name} used Slow Kill.`);
      break;
  }

  renderBattle();
}

/* =========================================================
   DAMAGE, SHIELD AND EVADE
   ========================================================= */

function dealDamage(attacker, target, amount, bulletCount = 1, soundType = 'gun') {
  if (soundType === 'grenade') {
    grenadeSound();
  } else {
    gunSound(bulletCount);
  }
  animateBullet(attacker, target, bulletCount);

  let damage = Math.max(0, amount);

  // Evade cancels the entire incoming volley.
  // It does not consume shield or affect HP.
  if (target.evade > 0) {
    target.evade = 0;
    log(`${target.name} evaded the complete attack!`);
    return 0;
  }

  // Shield absorbs damage before HP.
  const blocked = Math.min(target.shield, damage);

  target.shield -= blocked;
  damage -= blocked;

  if (damage > 0) {
    target.hp = Math.max(0, target.hp - damage);

    const panel = target === state.players[0]
      ? 'playerPanel'
      : 'opponentPanel';

    floatText(panel, `-${damage}`, false);
    impactEffect(panel);
    impactSound();
  }

  if (blocked > 0) {
    log(`${target.name}'s shield absorbed ${blocked} damage.`);
  }

  return damage;
}

/* =========================================================
   ANIMATIONS
   ========================================================= */

function animateBullet(attacker, target, count = 1) {
  const from = attacker === state.players[0] ? 'playerPanel' : 'opponentPanel';
  const to = target === state.players[0] ? 'playerPanel' : 'opponentPanel';

  const start = $(from).getBoundingClientRect();
  const end = $(to).getBoundingClientRect();

  const startX = start.left + start.width / 2;
  const startY = start.top + 75;
  const endX = end.left + end.width / 2;
  const endY = end.top + 75;

  for (let i = 0; i < count; i++) {
    setTimeout(() => {
      const shot = document.createElement('img');

      shot.className = 'bullet-fly';
      shot.src = 'assets/bullet.webp';
      shot.alt = '';

      shot.style.left = `${startX}px`;
      shot.style.top = `${startY}px`;
      shot.style.setProperty('--dx', `${endX - startX}px`);
      shot.style.setProperty('--dy', `${endY - startY}px`);

      $('effectLayer').appendChild(shot);

      setTimeout(() => shot.remove(), 500);
    }, i * 180);
  }
}

function impactEffect(panelId) {
  const rect = $(panelId).getBoundingClientRect();
  const hit = document.createElement('div');

  hit.className = 'impact-splash';
  hit.style.left = `${rect.left + rect.width / 2}px`;
  hit.style.top = `${rect.top + 85}px`;

  $('effectLayer').appendChild(hit);
  setTimeout(() => hit.remove(), 520);
}

function floatText(panelId, text, heal) {
  const rect = $(panelId).getBoundingClientRect();
  const node = document.createElement('div');

  node.className = `float-damage ${heal ? 'float-heal' : ''}`;
  node.textContent = text;
  node.style.left = `${rect.left + rect.width / 2}px`;
  node.style.top = `${rect.top + 70}px`;

  $('effectLayer').appendChild(node);
  setTimeout(() => node.remove(), 950);
}

const CARD_EMOJI = {
  shot: 'ðŸ”«',
  heavy_shield: 'ðŸ›¡ï¸',
  heal: 'â¤ï¸',
  buff: 'âš”ï¸',
  debuff: 'â¬‡ï¸',
  double_shot: 'ðŸ”«',
  triple_shot: 'ðŸ’¥',
  shield: 'ðŸ›¡ï¸',
  evade: 'ðŸ’¨',
  addon: 'âš¡',
  heavy_shot: 'ðŸ’£',
  grenade: 'ðŸ’¥',
  skip: 'â­ï¸',
  slow_kill: 'â˜ ï¸',
  health_plus: 'â¤ï¸â€ðŸ©¹'
};

function showCardEmoji(player, id) {
  const panel = player === state.players[0] ? 'playerPanel' : 'opponentPanel';
  const rect = $(panel).getBoundingClientRect();
  const node = document.createElement('div');

  node.className = 'played-emoji';
  node.textContent = CARD_EMOJI[id] || 'âœ¨';
  node.style.left = `${rect.left + rect.width / 2}px`;
  node.style.top = `${rect.top + 55}px`;

  $('effectLayer').appendChild(node);
  setTimeout(() => node.remove(), 1050);
}

/* =========================================================
   TURN END, DAMAGE OVER TIME AND DEFENCE EXPIRY
   ========================================================= */

function tickEffects(player) {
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
    log(`${player.name} took ${total} damage from Slow Kill.`);
  }
}

function decrementOwnEffects(player) {
  if (player.buffTurns > 0 && --player.buffTurns === 0) {
    player.buff = 0;
  }

  if (player.debuffTurns > 0 && --player.debuffTurns === 0) {
    player.debuff = 0;
  }
}

function endTurn() {
  if (state.matchOver || state.shopOpen) return;

  stopTimer();

  const outgoing = activePlayer();
  const defendingPlayer = enemyPlayer();

  tickEffects(outgoing);
  decrementOwnEffects(outgoing);

  if (checkWinner()) return;

  // Defensive effects expire after the opponent's attack window.
  // This allows shield/evade to work after being activated on
  // the owner's previous turn.
  defendingPlayer.shield = 0;
  defendingPlayer.evade = 0;

  state.turn = 1 - state.turn;

  const next = activePlayer();

  if (next.skipNext) {
    next.skipNext = false;

    log(`${next.name}'s turn was skipped.`);

    tickEffects(next);
    decrementOwnEffects(next);

    if (checkWinner()) return;

    // The skipped player still loses the defence window.
    const skippedDefender = enemyPlayer();
    skippedDefender.shield = 0;
    skippedDefender.evade = 0;

    state.turn = 1 - state.turn;

    if (state.turn === 0) state.round++;

    beginTurn(false);
    return;
  }

  if (state.turn === 0) state.round++;

  beginTurn(false);
}

function checkWinner() {
  const player = state.players[0];
  const opponent = state.players[1];
    if (player.hp <= 0 || opponent.hp <= 0) {
    finishMatch(player.hp > 0 ? 0 : 1);
    return true;
  }

  return false;
}

/* =========================================================
   HEALING POTION
   ========================================================= */

function usePotion() {
  if (state.matchOver || !state.potionAvailable || state.potionUsed) {
    toast('No healing potion available.');
    return;
  }

  const player = state.players[0];

  if (player.hp >= player.maxHp) {
    toast('Your HP is already full.');
    return;
  }

  const healed = Math.min(POTION.heal, player.maxHp - player.hp);

  player.hp += healed;
  state.potionUsed = true;

  // The purchased potion is consumed from the profile.
  profile.potions = Math.max(0, profile.potions - 1);
  state.potionAvailable = false;

  saveProfile();

  floatText('playerPanel', `+${healed}`, true);
  log(`PLAYER 1 used a healing potion and restored ${healed} HP.`);

  renderBattle();
  toast(`Healing potion used. +${healed} HP.`);
}

/* =========================================================
   MATCH RESULTS AND PROGRESSION
   ========================================================= */

function recordMatch(won, opponentName, pointsDelta, mode) {
  profile.totalMatches++;

  if (won) {
    profile.wins++;
    addXP(mode === 'ghost' ? 30 : 20);
  } else {
    profile.losses++;
    addXP(5);
  }

  profile.points = Math.max(0, profile.points + pointsDelta);

  if (mode === 'pvp') {
    profile.pvpRating = Math.max(
      0,
      profile.pvpRating + (won ? 25 : -15)
    );
  } else {
    profile.pvcRating = Math.max(
      0,
      profile.pvcRating + (won ? 10 : -5)
    );
  }

  profile.history.unshift({
    result: won ? 'WIN' : 'LOSS',
    mode: mode.toUpperCase(),
    opponent: opponentName,
    points: pointsDelta,
    date: new Date().toISOString()
  });

  profile.history = profile.history.slice(0, 50);

  saveProfile();
}

function finishMatch(winnerIndex) {
  state.matchOver = true;
  stopTimer();

  const winner = state.players[winnerIndex];

  if (state.mode === 'ghost') {
    if (winnerIndex === 0) {
      state.ghostWins++;

      if (state.ghostStage >= 5) {
        const reward = state.ghostWins * 10;

        profile.points += reward;
        addXP(50);
        profile.totalMatches++;
        profile.wins++;

        saveProfile();

        $('ghostResultTitle').textContent = 'GAUNTLET CLEARED';
        $('ghostResultMessage').textContent =
          `You defeated all ${state.ghostWins} ghost opponents and earned ${reward} points.`;

        showScreen('ghostResultScreen');
        return;
      }

      state.ghostStage++;

      state.players[1] = playerTemplate(
        `GHOST ${state.ghostStage}`,
        true,
        profile.level + state.ghostStage,
        false
      );

      state.matchOver = false;
      state.turn = 1;
      state.round++;

      log(`Ghost ${state.ghostStage - 1} defeated. Next opponent incoming.`);

      beginTurn(false);
      return;
    }

    const reward = state.ghostWins * 10;

    profile.points += reward;
    addXP(state.ghostWins * 10);
    profile.totalMatches++;
    profile.losses++;

    profile.history.unshift({
      result: 'LOSS',
      mode: 'GHOST RUN',
      opponent: `Ghost ${state.ghostStage}`,
      points: reward,
      date: new Date().toISOString()
    });

    saveProfile();

    $('ghostResultTitle').textContent = 'RUN OVER';
    $('ghostResultMessage').textContent =
      `You defeated ${state.ghostWins} ghost opponent${state.ghostWins === 1 ? '' : 's'} and earned ${reward} points.`;

    showScreen('ghostResultScreen');
    return;
  }

  const won = winnerIndex === 0;

  const delta = won
    ? (state.mode === 'pvp' ? 20 : 10)
    : (state.mode === 'pvp' ? -10 : -5);

  recordMatch(won, winner.name, delta, state.mode);

  $('resultSymbol').textContent = won ? 'âœ¦' : 'Ã—';
  $('resultTitle').textContent = won ? 'VICTORY' : 'DEFEAT';

  $('resultMessage').textContent = won
    ? `${winner.name} won the match.`
    : 'You lost this match. Train and return.';

  $('pointsChange').textContent = `${delta > 0 ? '+' : ''}${delta}`;
  $('pointsChange').style.color =
    delta >= 0 ? 'var(--green)' : 'var(--red)';

  $('resultBalance').textContent = `${profile.points} points available`;

  showScreen('resultScreen');
}

/* =========================================================
   COMPUTER OPPONENT
   ========================================================= */

async function computerPlay() {
  if (state.matchOver || !activePlayer().isAI) return;

  const ai = activePlayer();
  const human = enemyPlayer();

  let guard = 0;

  while (ai.hand.length && guard++ < 3) {
    const affordable = ai.hand
      .map((id, index) => ({ id, index, card: CARD_DEFS[id] }))
      .filter(item => item.card && item.card.cost <= ai.power);

    if (!affordable.length) break;

    let choice =
      affordable.find(item =>
        item.card.type === 'heal' && ai.hp < ai.maxHp - 35
      ) ||
      affordable.find(item =>
        item.card.type === 'shield' && ai.hp < 100
      ) ||
      affordable.find(item =>
        item.card.type === 'evade' && human.power >= 3
      ) ||
      affordable.find(item =>
        item.card.type === 'attack' && human.hp < 75
      ) ||
      affordable.find(item => item.card.type === 'attack') ||
      affordable[0];

    ai.power -= choice.card.cost;
    ai.hand.splice(choice.index, 1);

    showCardEmoji(ai, choice.id);
    playCardSound();

    applyCard(ai, human, choice.id);
    renderBattle();

    if (checkWinner()) return;

    await new Promise(resolve => setTimeout(resolve, 950));

    if (state.matchOver) return;
  }

  if (!state.matchOver && activePlayer() === ai) {
    await new Promise(resolve => setTimeout(resolve, 350));
    endTurn();
  }
}

/* =========================================================
   SHOP
   ========================================================= */

function openShop() {
  if (state.matchOver || activePlayer().isAI) return;

  stopTimer();
  state.shopOpen = true;

  $('shopPoints').textContent = profile.points;

  renderShop();
  showScreen('shopScreen');
}

function renderShop() {
  $('shopGrid').innerHTML = SHOP.map(item => {
    const card = CARD_DEFS[item.id];
    const owned = profile.permanentShop.includes(item.id);
    const canSingle = profile.points >= item.single;
    const canPermanent = profile.points >= item.permanent;

    return `
      <article class="shop-item">
        <img src="${imagePath(item.id)}"
          alt="${escapeHtml(card.name)}"
          onerror="this.style.display='none'">

        <div class="shop-item-content">
          <h3>${escapeHtml(card.name)}</h3>
          <p>${escapeHtml(card.desc)}</p>

          <div class="shop-prices">
            <button data-buy="${item.id}" data-kind="single"
              ${!canSingle ? 'disabled' : ''}>
              BUY ONCE
              <b>${item.single} PTS</b>
            </button>

            <button data-buy="${item.id}" data-kind="permanent"
              ${owned || !canPermanent ? 'disabled' : ''}>
              ${owned ? 'OWNED' : 'UNLOCK PERMANENTLY'}
              <b>${owned ? 'UNLOCKED' : `${item.permanent} PTS`}</b>
            </button>
          </div>
        </div>
      </article>
    `;
  }).join('');

  $('shopGrid').innerHTML += `
    <article class="shop-item potion-shop-item">
      <div class="potion-art">âœš</div>
      <div class="shop-item-content">
        <h3>${POTION.name}</h3>
        <p>${POTION.desc}</p>
        <div class="shop-prices">
          <button data-buy-potion="true"
            ${profile.points < POTION.price ? 'disabled' : ''}>
            BUY POTION
            <b>${POTION.price} PTS</b>
          </button>
          <span class="potion-stock">OWNED: ${profile.potions}</span>
        </div>
      </div>
    </article>
  `;

  document.querySelectorAll('[data-buy]').forEach(button => {
    button.addEventListener('click', () => {
      buyShop(button.dataset.buy, button.dataset.kind);
    });
  });

  document.querySelectorAll('[data-buy-potion]').forEach(button => {
    button.addEventListener('click', buyPotion);
  });
}

function buyShop(id, kind) {
  const item = SHOP.find(entry => entry.id === id);

  if (!item || !CARD_DEFS[id]) return;

  const cost = kind === 'single' ? item.single : item.permanent;

  if (profile.points < cost) {
    toast('Not enough points.');
    return;
  }

  if (kind === 'permanent' && profile.permanentShop.includes(id)) {
    toast('You already own this card permanently.');
    return;
  }

  if (kind === 'single') {
    profile.singleUse.push(id);
  } else {
    profile.permanentShop.push(id);

    if (state.players[0]) {
      state.players[0].collection.push(id);
    }
  }

  profile.points -= cost;

  saveProfile();

  $('shopPoints').textContent = profile.points;

  renderShop();
  renderBattle();

  toast(
    kind === 'single'
      ? `${CARD_DEFS[id].name} purchased for one match.`
      : `${CARD_DEFS[id].name} permanently unlocked.`
  );
}

function buyPotion() {
  if (profile.points < POTION.price) {
    toast('Not enough points.');
    return;
  }

  profile.points -= POTION.price;
  profile.potions++;

  saveProfile();

  $('shopPoints').textContent = profile.points;

  renderShop();
  renderBattle();

  toast('Healing potion purchased.');
}

function closeShop() {
  showScreen('battleScreen');
  state.shopOpen = false;

  if (!activePlayer().isAI) {
    startTimer();
  }
}

/* =========================================================
   NAVIGATION
   ========================================================= */

function openProfile() {
  updateProfileScreen();
  showScreen('profileScreen');
}

function closeProfile() {
  showScreen('homeScreen');
}

function leaveBattle() {
  stopTimer();
  state.matchStarted = false;
  showScreen('homeScreen');
  updateHome();
}

/* =========================================================
   AUDIO
   ========================================================= */

function audio() {
  if (!audioCtx) {
    audioCtx = new (window.AudioContext || window.webkitAudioContext)();
  }

  if (audioCtx.state === 'suspended') audioCtx.resume();

  return audioCtx;
}

function tone(freq, duration, type = 'sine', gain = 0.035, when = 0) {
  try {
    const context = audio();
    const oscillator = context.createOscillator();
    const volume = context.createGain();

    oscillator.type = type;
    oscillator.frequency.setValueAtTime(freq, context.currentTime + when);

    volume.gain.setValueAtTime(gain, context.currentTime + when);
    volume.gain.exponentialRampToValueAtTime(
      0.001,
      context.currentTime + when + duration
    );

    oscillator.connect(volume);
    volume.connect(context.destination);

    oscillator.start(context.currentTime + when);
    oscillator.stop(context.currentTime + when + duration);
  } catch (error) {
    console.warn('Audio unavailable:', error);
  }
}

function playCardSound() {
  tone(520, 0.12, 'triangle', 0.045);
  tone(760, 0.09, 'sine', 0.025, 0.07);
}

function gunSound(count = 1) {
  const shots = Math.max(1, Math.min(3, count));

  for (let i = 0; i < shots; i++) {
    const when = i * 0.19;

    // Sharp attack transient with a short, low body: a punchy PA/POAH.
    tone(185, 0.055, 'sawtooth', 0.075, when);
    tone(92, 0.15, 'triangle', 0.065, when + 0.018);
    tone(48, 0.19, 'sine', 0.045, when + 0.025);
  }
}

function grenadeSound() {
  try {
    const context = audio();
    const now = context.currentTime;
    const duration = 0.72;

    // Low explosive boom.
    const boom = context.createOscillator();
    const boomGain = context.createGain();
    boom.type = 'sawtooth';
    boom.frequency.setValueAtTime(105, now);
    boom.frequency.exponentialRampToValueAtTime(38, now + 0.42);
    boomGain.gain.setValueAtTime(0.22, now);
    boomGain.gain.exponentialRampToValueAtTime(0.001, now + duration);
    boom.connect(boomGain);
    boomGain.connect(context.destination);
    boom.start(now);
    boom.stop(now + duration);

    // Short filtered noise burst supplies the gritty explosion texture.
    const frameCount = Math.floor(context.sampleRate * 0.48);
    const noiseBuffer = context.createBuffer(1, frameCount, context.sampleRate);
    const channel = noiseBuffer.getChannelData(0);
    for (let i = 0; i < frameCount; i++) {
      const fade = 1 - i / frameCount;
      channel[i] = (Math.random() * 2 - 1) * fade * fade;
    }

    const noise = context.createBufferSource();
    const filter = context.createBiquadFilter();
    const noiseGain = context.createGain();
    noise.buffer = noiseBuffer;
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(1500, now);
        filter.frequency.exponentialRampToValueAtTime(180, now + 0.45);
    noiseGain.gain.setValueAtTime(0.19, now);
    noiseGain.gain.exponentialRampToValueAtTime(0.001, now + 0.48);
    noise.connect(filter);
    filter.connect(noiseGain);
    noiseGain.connect(context.destination);
    noise.start(now);
    noise.stop(now + 0.48);
  } catch (error) {
    console.warn('Grenade audio unavailable:', error);
  }
}

function impactSound() {
  tone(72, 0.18, 'square', 0.045);
}


// Original cinematic anime-style battle soundtrack
let musicStep = 0;

function musicVoice(freq, duration, type, gain, when = 0, filterFreq = 2200) {
  try {
    const c = audio();
    const o = c.createOscillator();
    const g = c.createGain();
    const f = c.createBiquadFilter();
    const t = c.currentTime + when;

    o.type = type;
    o.frequency.setValueAtTime(freq, t);

    f.type = 'lowpass';
    f.frequency.setValueAtTime(filterFreq, t);

    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(Math.max(0.0002, gain), t + 0.045);
    g.gain.setTargetAtTime(0.0001, t + duration * 0.58, 0.16);

    o.connect(f);
    f.connect(g);
    g.connect(c.destination);

    o.start(t);
    o.stop(t + duration);
  } catch {}
}

function musicChord(root, when) {
  [root, root * 1.189, root * 1.5, root * 2].forEach((f, i) => {
    musicVoice(f, 3.7, 'sawtooth', i === 0 ? 0.010 : 0.006, when, 850);
    musicVoice(f * 2, 3.2, 'triangle', 0.003, when + 0.025, 1500);
  });
}

function musicKick(when) {
  musicVoice(92, 0.34, 'sine', 0.075, when, 180);
  musicVoice(46, 0.28, 'triangle', 0.025, when + 0.015, 120);
}

function musicHit(when) {
  musicVoice(165, 0.12, 'triangle', 0.018, when, 700);
}

function startMusic() {
  if (musicTimer || !musicEnabled) return;

  musicStep = 0;

  const roots = [146.83, 116.54, 174.61, 130.81];
  const lead = [
    293.66, 349.23, 392, 440,
    392, 349.23, 293.66, 261.63,
    293.66, 349.23, 440, 523.25,
    493.88, 440, 392, 349.23
  ];
  const bass = [73.42, 58.27, 87.31, 65.41];

  musicChord(roots[0], 0);

  musicTimer = setInterval(() => {
    if (!musicEnabled) return;

    const step = musicStep % 16;
    const bar = Math.floor(musicStep / 16) % 4;

    if (step === 0) musicChord(roots[bar], 0);

    if (step % 4 === 0) musicKick(0);
    else if (step % 2 === 0) musicHit(0);

    const note = lead[(step + (bar % 2 ? 2 : 0)) % lead.length];

    musicVoice(note, 0.34, 'triangle', 0.014, 0, 2600);
    musicVoice(note * 2, 0.24, 'sawtooth', 0.0035, 0.015, 3200);

    if (step % 4 === 0) {
      musicVoice(bass[bar], 0.48, 'sawtooth', 0.018, 0, 420);
    }

    if (step === 7 || step === 15) {
      musicVoice(note * 1.5, 0.42, 'triangle', 0.008, 0.02, 2400);
    }

    musicStep++;
  }, 250);
}

function stopMusic() {
  if (musicTimer) {
    clearInterval(musicTimer);
    musicTimer = null;
  }
}


/* =========================================================
   EVENT LISTENERS
   ========================================================= */

function setupEvents() {
  document.querySelectorAll('[data-mode]').forEach(button => {
    button.addEventListener('click', () => startMatch(button.dataset.mode));
  });

  document.querySelectorAll('[data-board]').forEach(button => {
    button.addEventListener('click', () => renderLeaderboard(button.dataset.board));
  });

  $('leaveBattle').addEventListener('click', leaveBattle);
  $('endTurn').addEventListener('click', () => endTurn());
  $('openShop').addEventListener('click', openShop);
  $('openShopTop').addEventListener('click', openShop);
  $('closeShop').addEventListener('click', closeShop);

  $('profileButton').addEventListener('click', openProfile);
  $('closeProfile').addEventListener('click', closeProfile);

  $('potionButton').addEventListener('click', usePotion);

  $('rematch').addEventListener('click', () => startMatch(state.lastMode));
  $('returnHome').addEventListener('click', leaveBattle);

  $('ghostAgain').addEventListener('click', () => startMatch('ghost'));
  $('ghostHome').addEventListener('click', leaveBattle);

  $('musicToggle').addEventListener('click', () => {
    musicEnabled = !musicEnabled;

    $('musicToggle').textContent = musicEnabled ? 'MUSIC: ON' : 'MUSIC: OFF';

    if (musicEnabled) startMusic();
    else stopMusic();
  });
}

/* =========================================================
   INITIALIZE
   ========================================================= */

setupEvents();
updateHome();
updateProfileScreen();
showScreen('homeScreen');
