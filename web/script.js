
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
    shop: true, desc: 'Skip the opponent’s next turn.'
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
  desc: 'Restore up to 40 HP. Usable once per match, including during the opponent’s turn.'
};

const STARTER_CARDS = [
  'shot', 'heavy_shield', 'heal', 'buff', 'debuff',
  'double_shot', 'triple_shot', 'shield', 'evade', 'addon'
];

const STORAGE_KEY = 'magicSliceLocal_v2';
const OLD_STORAGE_KEY = 'magicSliceLocal_v1';
const BROWSER_ID_KEY = 'dotmanBrowserId';

let browserId = localStorage.getItem(BROWSER_ID_KEY);

if (!browserId) {
  browserId = 'browser-' + Date.now() + '-' + Math.random().toString(36).slice(2);
  localStorage.setItem(BROWSER_ID_KEY, browserId);
}

let cloudReady = false;
let leaderboardRequest = 0;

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
  matchStarted: false,
  remote: false,
  matchId: null,
  busy: false,
  playbackToken: 0,
  gen: 0,
  chain: Promise.resolve(),
  queued: 0,
  pm: null,
  confirmed: null,
  lethal: false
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
ownedCharacters: ['the_rookie', 'sixshot'],
equippedCharacter: 'the_rookie',
characterCards: [],
    potions: 0,
    boards: { pvp: [], pvc: [] },
    history: [],
    createdAt: Date.now()
  };
}

async function initializeCloudProfile() {
  try {
    // One-time migration: the old browser ID is sent only to establish
    // the first server-issued guest session. Later API calls use the cookie.
    const telegram = window.Telegram?.WebApp;
const telegramInitData = telegram?.initData || '';

let sessionResponse;
let sessionResult;
if (telegram && telegramInitData) {
  telegram.ready();
  telegram.expand();

 sessionResponse = await fetch('/api/telegram/auth', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    credentials: 'same-origin',
    body: JSON.stringify({
      initData: telegramInitData
    })
  });

sessionResult = await sessionResponse.json();

} else {
sessionResponse = await fetch('/api/session', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    credentials: 'same-origin',
    body: JSON.stringify({
      browserId,
      username: profile.username
    })
  });

  sessionResult = await sessionResponse.json();
}


    if (!sessionResponse.ok || !sessionResult.success) {
      throw new Error(sessionResult.message || 'Could not create guest session');
    }

    // The legacy ID must not remain available for future profile claims.
    localStorage.removeItem(BROWSER_ID_KEY);
    browserId = null;

    const response = await fetch('/api/player', {
      credentials: 'same-origin'
    });

    const result = await response.json();

    if (!result.success) {
      throw new Error('Could not load cloud profile');
    }

    if (result.player) {
      const p = result.player;

      profile = {
        ...profile,
        username: p.display_name || p.username || profile.username,
        points: p.points,
        level: p.level,
        xp: p.xp,
        wins: p.wins,
        losses: p.losses,
        totalMatches: p.total_matches,
        pvpRating: p.pvp_rating,
        pvcRating: p.pvc_rating,
        equippedCharacter: p.equipped_character || 'the_rookie',
        permanentShop: p.permanent_shop || [],
        singleUse: p.single_use || [],
        potions: p.potions || 0
      };
        } else {
      await syncProfileToCloud();
    }

    const ownershipResponse = await fetch('/api/ownership', {
      credentials: 'same-origin'
    });

    const ownership = await ownershipResponse.json();

    if (!ownership.success) {
      throw new Error(
        ownership.message || 'Could not load player ownership'
      );
    }

    profile.ownedCharacters = [
  'the_rookie',
  'sixshot',
  ...(ownership.characters || [])
];

profile.ownedCharacters = [...new Set(profile.ownedCharacters)];

    profile.characterCards = (ownership.cards || [])
      .filter(card =>
        card.purchased ||
        (
          Array.isArray(card.granted_by_characters) &&
          card.granted_by_characters.length > 0
        )
      )
      .map(card => card.card_id);

    cloudReady = true;

    localStorage.setItem(STORAGE_KEY, JSON.stringify(profile));

    updateHome();
    updateProfileScreen();
    renderLeaderboard('pvp');

    console.log('Dotman cloud profile connected.');

  } catch (error) {
    console.error('Cloud profile connection failed:', error);
    console.warn('Continuing with local profile storage.');
  }
}

async function syncProfileToCloud() {
  try {
    const response = await fetch('/api/player', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json'
      },
      credentials: 'same-origin',
      body: JSON.stringify({ profile })
    });

    const result = await response.json();

    if (!result.success) {
      throw new Error(result.message || 'Profile sync failed');
    }

    return result.player;

  } catch (error) {
    console.error('Profile cloud sync failed:', error);
  }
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
  if (cloudReady) {
  syncProfileToCloud();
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
  $('homeCollection').textContent = new Set([
  ...STARTER_CARDS,
  ...profile.permanentShop,
  ...profile.characterCards
]).size;

  renderLeaderboard('pvp');
}
const CHARACTER_DETAILS = {
  the_rookie: {
    name: 'The Rookie',
    image: 'the-rookie.png',
    passive: "Beginner's Luck",
    description: 'Starts each match with 10 additional shield.',
    unlocks: 'Starter cards'
  },
  sixshot: {
    name: 'Sixshot',
    image: 'sixshot.png',
    passive: 'Quick Draw',
    description: 'First attack each round deals 5 additional damage.',
    unlocks: 'Starter cards'
  },
  steel_phantom: {
    name: 'Steel Phantom',
    image: 'steel-phantom.png',
    passive: 'Iron Guard',
    description: 'Reduces the first incoming attack each round by 10 damage.',
    unlocks: 'Slow Kill'
  },
  deadeye: {
    name: 'Deadeye',
    image: 'deadeye.png',
    passive: 'Precision Shot',
    description: 'First successful attack each round has a 10% critical-hit chance.',
    unlocks: 'Slow Kill'
  },
  gold_trigger: {
    name: 'Gold Trigger',
    image: 'gold-trigger.png',
    passive: 'Executioner',
    description: 'Deals 10 additional damage when the opponent has 50% HP or less.',
    unlocks: 'Slow Kill, Heavy Shot'
  },
  red_havoc: {
    name: 'Red Havoc',
    image: 'red-havoc.png',
    passive: 'Blood Rush',
    description: 'Consecutive successful attacks gain 5 additional damage, up to 15.',
    unlocks: 'Slow Kill, Heavy Shot'
  },
  grim_reaper: {
    name: 'Grim Reaper',
    image: 'grim-reaper.png',
    passive: 'Soul Harvest',
    description: 'Restores 15 HP after defeating an opponent.',
    unlocks: 'Slow Kill, Heavy Shot, Skip'
  },
  nightfall: {
    name: 'Nightfall',
    image: 'nightfall.png',
    passive: 'Shadow Focus',
    description: 'Has a 15% chance to evade an incoming attack.',
    unlocks: 'Slow Kill, Heavy Shot, Skip'
  },
  bloodhound: {
    name: 'Bloodhound',
    image: 'bloodhound.png',
    passive: 'Predator Instinct',
    description: 'Deals 10 additional damage when own HP is 50% or less.',
    unlocks: 'Slow Kill, Heavy Shot, Skip, Health Plus'
  },
  shadow_viper: {
    name: 'Shadow Viper',
    image: 'shadow-viper.png',
    passive: 'Venom Counter',
    description: 'After successfully evading, the next attack deals 15 additional damage.',
    unlocks: 'Slow Kill, Heavy Shot, Skip, Health Plus'
  },
  the_black_sovereign: {
    name: 'The Black Sovereign',
    image: 'the-black-sovereign.png',
    passive: "Sovereign's Wrath",
    description: 'Once per match below 50% HP, gains 20 shield and 20 additional attack damage.',
    unlocks: 'Slow Kill, Heavy Shot, Skip, Health Plus, Grenade'
  }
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
  the_black_sovereign: [
    'slow_kill',
    'heavy_shot',
    'skip',
    'health_plus',
    'grenade'
  ]
};


function renderMyCharacters() {
  const owned = [...new Set([
    'the_rookie',
    'sixshot',
    ...(profile.ownedCharacters || [])
  ])].filter(id => CHARACTER_DETAILS[id]);

  $('characterCount').textContent = owned.length;

  const browser = $('characterBrowser');
  const grid = $('myCharactersGrid');

  $('openCharactersButton').onclick = () => {
    browser.hidden = false;
  };

  $('closeCharactersButton').onclick = () => {
    browser.hidden = true;
  };

  grid.innerHTML = owned.map(id => {
    const character = CHARACTER_DETAILS[id];
    const equipped = profile.equippedCharacter === id;

    return `
      <article class="collection-card character-selector-card">
        <img
          src="assets/${character.image}"
          alt="${escapeHtml(character.name)}"
        >

        <div>
          <strong>${escapeHtml(character.name)}</strong>

          <small>${equipped ? 'CURRENTLY EQUIPPED' : 'UNLOCKED CHARACTER'}</small>

          <button
            class="secondary-button"
            data-equip-character="${id}"
            ${equipped ? 'disabled' : ''}
          >
            ${equipped ? 'EQUIPPED' : 'EQUIP CHARACTER'}
          </button>
        </div>
      </article>
    `;
  }).join('');

  grid.querySelectorAll('[data-equip-character]').forEach(button => {
    button.addEventListener('click', () => {
      equipCharacter(button.dataset.equipCharacter);
    });
  });
}




async function equipCharacter(characterId) {
  if (!profile.ownedCharacters.includes(characterId) &&
      !['the_rookie', 'sixshot'].includes(characterId)) {
    toast('You do not own this character.');
    return;
  }

  if (profile.equippedCharacter === characterId) return;

  const previousCharacter = profile.equippedCharacter;

  profile.equippedCharacter = characterId;

  // Update the interface immediately.
  localStorage.setItem(STORAGE_KEY, JSON.stringify(profile));
  renderMyCharacters();

  document.querySelectorAll('[data-equip-character]').forEach(button => {
    button.disabled = true;
  });

  try {
    const result = await syncProfileToCloud();

    if (!result) {
      throw new Error('Could not save equipped character.');
    }

    toast(`${CHARACTER_DETAILS[characterId].name} equipped.`);

  } catch (error) {
    profile.equippedCharacter = previousCharacter;

    localStorage.setItem(STORAGE_KEY, JSON.stringify(profile));
    renderMyCharacters();

    console.error('Character selection failed:', error);
    toast('Could not save character selection.');

  } finally {
    document.querySelectorAll('[data-equip-character]').forEach(button => {
      if (button.dataset.equipCharacter !== profile.equippedCharacter) {
        button.disabled = false;
      }
    });
  }
}


function updateProfileScreen() {
  $('profileName').textContent = profile.username;
  let usernameEditor = document.getElementById('profileUsernameInput');

if (!usernameEditor) {
  $('profileName').insertAdjacentHTML('afterend', `
    <div id="usernameEditor" style="margin:12px 0;">
      <input
        id="profileUsernameInput"
        type="text"
        maxlength="20"
        placeholder="Choose your username"
        autocomplete="off"
        style="padding:10px;width:65%;max-width:220px;"
      >
      <button id="saveUsernameButton" type="button">
        SAVE
      </button>
    </div>
  `);

  usernameEditor = document.getElementById('profileUsernameInput');
}

if (document.activeElement !== usernameEditor) {
  usernameEditor.value = profile.username;
}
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
renderMyCharacters();

  renderCollection();
  renderHistory();
}

function renderCollection() {
 const collection = [
  ...STARTER_CARDS,
  ...profile.permanentShop,
  ...profile.characterCards
];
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
         <small>${
  profile.permanentShop.includes(id)
    ? 'PERMANENTLY UNLOCKED'
    : profile.characterCards.includes(id)
      ? 'CHARACTER UNLOCK'
      : 'STARTER CARD'
}</small>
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


async function renderLeaderboard(board) {
  document.querySelectorAll('[data-board]').forEach(button => {
    button.classList.toggle('selected', button.dataset.board === board);
  });

  const requestId = ++leaderboardRequest;
  const container = $('leaderboardRows');

  if (!container) return;

  container.innerHTML = '<p class="muted">Loading leaderboard...</p>';

  try {
    const response = await fetch(
      `/api/leaderboard?board=${encodeURIComponent(board)}`
    );

    const result = await response.json();

    if (!result.success) {
      throw new Error('Leaderboard request failed');
    }

    if (requestId !== leaderboardRequest) return;

    const rows = result.players || [];

    if (!rows.length) {
      container.innerHTML =
        '<p class="muted">No players on this leaderboard yet.</p>';
      return;
    }

    const ratingKey = board === 'pvp'
      ? 'pvp_rating'
      : 'pvc_rating';

    container.innerHTML = rows.map((player, index) => `
      <div class="leader-row">
        <span class="rank">#${index + 1}</span>
        <span class="leader-name">
          ${escapeHtml(player.display_name || player.username || 'Gunslinger')}
        </span>
        <b>${player[ratingKey]} ${board === 'pvp' ? 'RATING' : 'PTS'}</b>
      </div>
    `).join('');

  } catch (error) {
    console.error('Leaderboard loading failed:', error);

    if (requestId === leaderboardRequest) {
      container.innerHTML =
        '<p class="muted">Leaderboard unavailable. Please try again.</p>';
    }
  }
}


/* =========================================================
   PLAYER AND MATCH SETUP
   ========================================================= */

function playerTemplate(
  name,
  isAI = false,
  level = 1,
  isHuman = false,
  characterIdOverride = null
) {
  const collection = [...STARTER_CARDS];

  if (isHuman) {
  const characterCards =
    CHARACTER_CARD_UNLOCKS[profile.equippedCharacter] || [];

  collection.push(
    ...profile.permanentShop,
    ...characterCards
  );
}

  const characterId = isHuman
  ? (profile.equippedCharacter || 'the_rookie')
  : (characterIdOverride || 'sixshot');

  return {
    name,
    characterId,
    passiveUsed: false,
passiveTriggered: false,

quickDrawUsed: false,
ironGuardUsed: false,
precisionShotUsed: false,

bloodRushCount: 0,
soulHarvestUsed: false,
nightfallUsed: false,
venomReady: false,
sovereignTriggered: false,
sovereignBonusReady: false,

consecutiveAttacks: 0,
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
    singleInventory: isHuman ? [...profile.singleUse] : [],
    wins: 0
  };
}

function startMatch(mode) {
  startMusic();
  stopTimer();

  if (mode !== 'pvp') {
    startRemoteMatch(mode);
    return;
  }

  state.remote = false;
  state.matchId = null;
  state.busy = false;
  state.playbackToken++;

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
  // Player versus Player: both players are human.
  playerTwo = playerTemplate(
    'PLAYER 2',
    false,
    1,
    false
  );

} else {
  // Player versus Computer or Ghost Mode.
  const isGhost = mode === 'ghost';
  const firstGhost = isGhost ? GHOST_ROSTER[0] : null;

  playerTwo = playerTemplate(
    isGhost ? firstGhost.name : 'COMPUTER',
    true,
    Math.max(1, profile.level + 1),
    false,
    isGhost ? firstGhost.id : null
  );
}

  state.players = [playerOne, playerTwo];
if (playerOne.characterId === 'the_rookie') {
  playerOne.shield += 10;
  log(`${playerOne.name} activated Beginner's Luck: +10 shield.`);
}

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

  const equippedCharacter =
  CHARACTER_DETAILS[profile.equippedCharacter]
    ? profile.equippedCharacter
    : 'the_rookie';

$('playerArt').src =
  `assets/${CHARACTER_DETAILS[equippedCharacter].image}`;

const opponentCharacter =
  CHARACTER_DETAILS[playerTwo.characterId] || CHARACTER_DETAILS.sixshot;

$('opponentArt').src = `assets/${opponentCharacter.image}`;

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
player.passiveUsed = false;
player.quickDrawUsed = false;
player.ironGuardUsed = false;
player.precisionShotUsed = false;

player.bloodRushCount = 0;
player.soulHarvestUsed = false;

  if (!first) {
  player.powerLimit = Math.min(7, player.powerLimit + player.pendingLimit);
  player.pendingLimit = 0;

  // Carry unused power forward and regenerate 5.
  player.power = Math.min(7, player.power + 5);
}

  const drawPool = [...player.collection, ...player.singleInventory];
  player.hand = shuffle(drawPool).slice(0, 3);

  state.seconds = 10;
  state.shopOpen = false;

  renderBattle();

  if (player.isAI) {
    $('turnCaption').textContent = 'COMPUTER THINKING';
    $('timerText').textContent = '—';
        setTimeout(() => {
      if (!state.matchOver && activePlayer() === player) {
        computerPlay();
      }
    }, 650);
  } else {
    startTimer();
  }
}

function startTimer(startSeconds = 10) {
  stopTimer();

  state.seconds = startSeconds;
  $('timerText').textContent = String(startSeconds);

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
  $('battleLog').textContent = state.log.join('  •  ');
}

function statusHTML(player) {
  const statuses = [];

  if (player.shield > 0) statuses.push(`SHIELD ${player.shield}`);
  if (player.evade > 0) statuses.push(`EVADE ×${player.evade}`);
  if (player.buffTurns > 0) statuses.push(`BUFF ${player.buff} (${player.buffTurns})`);
  if (player.debuffTurns > 0) statuses.push(`DEBUFF ${player.debuff} (${player.debuffTurns})`);
  if (player.dot.length) statuses.push(`BURN ${player.dot.length}`);
  if (player.skipNext) statuses.push('SKIP NEXT');

  return statuses.map(status =>
    `<span class="status-chip">${escapeHtml(status)}</span>`
  ).join('');
}
function renderGhostProgress() {
  const section = $('ghostProgress');

  if (!section) return;

  // Keep the progress section hidden outside Ghost Gauntlet.
  if (state.mode !== 'ghost') {
    section.hidden = true;
    return;
  }

  section.hidden = false;

  const total = GHOST_ROSTER.length;
  const defeated = Math.min(state.ghostWins, total);
  const currentStage = Math.min(state.ghostStage, total);
  const remainingAhead = Math.max(0, total - currentStage);

  $('ghostProgressCount').textContent =
    `${defeated} / ${total} DEFEATED`;

  $('ghostProgressBar').style.width =
    `${(defeated / total) * 100}%`;

  $('ghostProgressCurrent').textContent =
    `CURRENT: ${GHOST_ROSTER[currentStage - 1].name.toUpperCase()}`;

  $('ghostProgressRemaining').textContent =
    `${remainingAhead} AHEAD`;

  $('ghostProgressGrid').innerHTML = GHOST_ROSTER.map(
    (ghost, index) => {
      const character = CHARACTER_DETAILS[ghost.id];

      const isCleared = index < defeated;
      const isCurrent = index === currentStage - 1;

      const status = isCleared
        ? 'CLEARED'
        : isCurrent
          ? 'CURRENT OPPONENT'
          : 'LOCKED';

      const cardClass = isCleared
        ? 'cleared'
        : isCurrent
          ? 'current'
          : 'locked';

      return `
        <article class="ghost-progress-card ${cardClass}">
          <img
            src="assets/${character.image}"
            alt="${escapeHtml(character.name)}"
          >

          <div>
            <strong>${escapeHtml(character.name)}</strong>
            <small>${status}</small>
          </div>
        </article>
      `;
    }
  ).join('');
}

function renderBattle() {
  if (state.players.length !== 2) return;

  const player = state.players[0];
  const opponent = state.players[1];
  const opponentDetails =
  CHARACTER_DETAILS[opponent.characterId] || CHARACTER_DETAILS.sixshot;

$('opponentName').textContent = opponent.name;
$('opponentArt').src = `assets/${opponentDetails.image}`;
$('opponentArt').alt = opponent.name;
$('opponentArt').style.display = '';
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

  $('timerText').textContent = current.isAI ? '—' : state.seconds;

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
  if (state.remote) {
    remotePlay(index);
    return;
  }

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
  case 'attack': {
  let attackDamage = card.damage + damageBonus;

  // Sixshot: Quick Draw.
  if (
    player.characterId === 'sixshot' &&
    !player.quickDrawUsed
  ) {
    attackDamage += 5;
    player.quickDrawUsed = true;
    log('Quick Draw activated: +5 attack damage.');
  }

  // Deadeye: Precision Shot.
  if (
    player.characterId === 'deadeye' &&
    !player.precisionShotUsed
  ) {
    attackDamage = Math.floor(attackDamage * 1.15);
    player.precisionShotUsed = true;
    log('Precision Shot activated: +15% attack damage.');
  }

  // Gold Trigger: Executioner.
  if (
    player.characterId === 'gold_trigger' &&
    opponent.hp <= opponent.maxHp / 2
  ) {
    attackDamage += 10;
    log('Executioner activated: +10 attack damage.');
  }

  // Red Havoc: Blood Rush.
  const bloodRushBonus =
    player.characterId === 'red_havoc'
      ? Math.min(15, (player.bloodRushCount + 1) * 5)
      : 0;

  if (bloodRushBonus > 0) {
    attackDamage += bloodRushBonus;
  }

  // Grim Reaper: Soul Harvest.
  // Its healing is applied after a successful attack.

  // Bloodhound: Predator Instinct.
  if (
    player.characterId === 'bloodhound' &&
    player.hp <= player.maxHp / 2
  ) {
    attackDamage += 10;
    log('Predator Instinct activated: +10 attack damage.');
  }

  // Shadow Viper: Venom Counter.
  if (
    player.characterId === 'shadow_viper' &&
    player.venomReady
  ) {
    attackDamage += 15;
    player.venomReady = false;
    log('Venom Counter activated: +15 attack damage.');
  }

  // The Black Sovereign: Sovereign's Wrath.
  if (
    player.characterId === 'the_black_sovereign' &&
    player.sovereignBonusReady
  ) {
    attackDamage += 20;
    player.sovereignBonusReady = false;
    log("Sovereign's Wrath: +20 attack damage.");
  }

  const dealt = dealDamage(
    player,
    opponent,
    attackDamage,
    card.bullets || 1,
    id === 'grenade' ? 'grenade' : 'gun'
  );

  // Red Havoc: consecutive successful attacks.
  if (player.characterId === 'red_havoc') {
    if (dealt > 0) {
      player.bloodRushCount = Math.min(
        3,
        player.bloodRushCount + 1
      );
    } else {
      player.bloodRushCount = 0;
    }
  }

  // Grim Reaper: restore 10 HP after first successful attack each round.
  if (
    player.characterId === 'grim_reaper' &&
    dealt > 0 &&
    !player.soulHarvestUsed
  ) {
    const healed = Math.min(10, player.maxHp - player.hp);

    player.hp += healed;
    player.soulHarvestUsed = true;

    if (healed > 0) {
      floatText(
        player === state.players[0]
          ? 'playerPanel'
          : 'opponentPanel',
        `+${healed}`,
        true
      );

      log(`Soul Harvest restored ${healed} HP.`);
    }
  }

  if (card.stealPower) {
    const stolen = Math.min(card.stealPower, opponent.power);
    opponent.power -= stolen;
    player.power = Math.min(player.powerLimit, player.power + stolen);
    log(`${player.name} stole ${stolen} power.`);
  } else {
    log(`${player.name} used ${card.name}.`);
  }

  break;
}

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

  const isGrenade = soundType === 'grenade';
let damage = Math.max(0, amount);

  // Steel Phantom: first incoming attack, -10 damage.
  if (
    target.characterId === 'steel_phantom' &&
    !target.ironGuardUsed
  ) {
    damage = Math.max(0, damage - 10);
    target.ironGuardUsed = true;
    log('Iron Guard activated: 10 damage blocked.');
  }

  // Nightfall: first incoming attack, -50%, once per match.
  if (
    target.characterId === 'nightfall' &&
    !target.nightfallUsed
  ) {
    damage = Math.floor(damage * 0.5);
    target.nightfallUsed = true;
    log('Shadow Focus activated: 50% damage reduction.');
  }

  // Grenades cannot be evaded.
if (!isGrenade && target.evade > 0) {
  target.evade = 0;

  // Shadow Viper prepares its next attack.
  if (target.characterId === 'shadow_viper') {
    target.venomReady = true;
    log('Venom Counter activated: next attack gains 15 damage.');
  }

  log(`${target.name} evaded the complete attack!`);
  return 0;
}


 // Grenades bypass shields completely.
const blocked = isGrenade ? 0 : Math.min(target.shield, damage);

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

  // Black Sovereign: trigger once when HP reaches 50% or below.
  if (
    target.characterId === 'the_black_sovereign' &&
    !target.sovereignTriggered &&
    target.hp > 0 &&
    target.hp <= target.maxHp / 2
  ) {
    target.sovereignTriggered = true;
    target.shield += 20;
    target.sovereignBonusReady = true;

    log("Sovereign's Wrath activated: +20 shield and +20 next attack damage.");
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
  shot: '🔫',
  heavy_shield: '🛡️',
  heal: '❤️',
  buff: '⚔️',
  debuff: '⬇️',
  double_shot: '🔫',
  triple_shot: '💥',
  shield: '🛡️',
  evade: '💨',
  addon: '⚡',
  heavy_shot: '💣',
  grenade: '💥',
  skip: '⏭️',
  slow_kill: '☠️',
  health_plus: '❤️‍🩹'
};

function showCardEmoji(player, id) {
  const panel = player === state.players[0] ? 'playerPanel' : 'opponentPanel';
  const rect = $(panel).getBoundingClientRect();
  const node = document.createElement('div');

  node.className = 'played-emoji';
  node.textContent = CARD_EMOJI[id] || '✨';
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
  if (state.remote) {
    remoteEndTurn();
    return;
  }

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
  if (state.remote) {
    remotePotion();
    return;
  }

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

async function recordMatch(won, opponentName, pointsDelta, mode) {
  // Local two-player (same device) matches only: they award no points.
  // Points for Computer and Ghost matches are decided by the server.
  profile.totalMatches++;

  if (won) {
    profile.wins++;
    addXP(20);
  } else {
    profile.losses++;
    addXP(5);
  }

  profile.pvpRating = Math.max(
    0,
    profile.pvpRating + (won ? 25 : -15)
  );

  profile.history.unshift({
    result: won ? 'WIN' : 'LOSS',
    mode: mode.toUpperCase(),
    opponent: opponentName,
    points: 0,
    date: new Date().toISOString()
  });

  profile.history = profile.history.slice(0, 50);

  saveProfile();
  return true;
}

/* =========================================================
   SERVER-RUN MATCHES (Player vs Computer and Ghost Gauntlet)
   The server plays the game and decides the points.
   This code only sends actions and shows what happened.
   ========================================================= */

const PANELS = ['playerPanel', 'opponentPanel'];

function sleep(ms) {
  return new Promise(resolve => setTimeout(resolve, ms));
}

async function matchRequest(action, extra = {}) {
  const response = await fetch(`/api/match/${action}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    credentials: 'same-origin',
    body: JSON.stringify({ matchId: state.matchId, ...extra })
  });

  let data = null;

  try {
    data = await response.json();
  } catch {
    data = { success: false, message: 'Server error.' };
  }

  data.httpStatus = response.status;
  return data;
}

function applySnapshot(snap) {
  state.players = snap.players.map(p => ({
    ...p,
    passiveUsed: false,
    collection: [],
    singleInventory: [],
    wins: 0
  }));

  state.turn = snap.turn;
  state.round = snap.round;
  state.ghostStage = snap.ghostStage;
  state.ghostWins = snap.ghostWins;
  state.potionUsed = snap.potionUsed;
  state.potionAvailable = snap.potionAvailable;
  state.matchOver = snap.over;
}

function playEvent(event) {
  switch (event.type) {
    case 'log':
      log(event.message);
      break;

    case 'card':
      if (state.players[event.who]) {
        showCardEmoji(state.players[event.who], event.id);
        playCardSound();
      }
      break;

    case 'shot':
      if (state.players[event.from] && state.players[event.to]) {
        if (event.grenade) grenadeSound();
        else gunSound(event.bullets);

        animateBullet(
          state.players[event.from],
          state.players[event.to],
          event.bullets
        );
      }
      break;

    case 'damage':
      floatText(PANELS[event.who], `-${event.amount}`, false);
      impactEffect(PANELS[event.who]);
      impactSound();
      break;

    case 'heal':
      if (event.amount > 0) {
        floatText(PANELS[event.who], `+${event.amount}`, true);
      }
      break;
  }
}

// Shows what the server returned, one step at a time.
async function playFrames(frames, token) {
  for (let i = 0; i < frames.length; i++) {
    if (token !== state.playbackToken) return false;

    const frame = frames[i];
    const hasCard = frame.events.some(e => e.type === 'card');

    frame.events.forEach(playEvent);
    applySnapshot(frame.state);
    renderBattle();

    // Slow down computer moves so the player can follow them.
    const computerMove = frame.events.some(
      e => e.type === 'card' && e.who === 1
    );

    if (computerMove && i < frames.length - 1) {
      await sleep(900);
    } else if (!hasCard && i < frames.length - 1) {
      await sleep(250);
    }
  }

  return token === state.playbackToken;
}

/* ---------- action queue ----------
   Cards are shown instantly (the browser runs the same rules on your own
   move) and sent to the server one after another. The server's answer is
   the truth and replaces the preview once nothing else is waiting. */

function enqueueRemote(task) {
  const gen = state.gen;
  const token = state.playbackToken;

  state.queued++;

  const run = state.chain
    .then(async () => {
      try {
        if (gen !== state.gen || token !== state.playbackToken) return;
        await task();
      } finally {
        state.queued--;
      }
    })
    .catch(error => console.error('Match action failed:', error));

  state.chain = run;
  return run;
}

function canAct() {
  return (
    state.remote &&
    state.matchId &&
    !state.matchOver &&
    !state.shopOpen &&
    !state.busy &&
    state.players[state.turn] &&
    !state.players[state.turn].isAI
  );
}

// Sends an action. On any failure the screen goes back to the server's
// version of the match and null is returned.
async function serverAction(action, extra = {}) {
  let data;

  try {
    data = await matchRequest(action, extra);
  } catch (error) {
    console.error(`Match ${action} failed:`, error);
    data = { success: false, message: 'Connection problem. Try again.' };
  }

  if (!data.success) {
    await handleFailure(data);
    return null;
  }

  return data;
}

async function handleFailure(data) {
  const token = state.playbackToken;

  // Anything still waiting in the queue was based on a move that failed.
  state.gen++;
  state.pm = null;
  state.busy = false;
  state.lethal = false;

  if (data.expired) {
    toast('This match expired. Returning home.');
    leaveBattle();
    return;
  }

  toast(data.message || 'Something went wrong. Try again.');

  // Put the last server-confirmed state on screen right away, so the
  // preview never stays visible even if the recovery request also fails.
  if (state.confirmed) {
    applySnapshot(state.confirmed);
    renderBattle();
  }

  let sync = null;

  if (Array.isArray(data.frames) && data.frames.length) {
    sync = data;
  } else {
    try {
      const response = await matchRequest('state');
      if (response.success) sync = response;
    } catch (error) {
      console.error('Could not reload the match:', error);
    }
  }

  if (token !== state.playbackToken) return;

  if (sync) {
    const last = sync.frames[sync.frames.length - 1].state;
    state.confirmed = last;
    applySnapshot(last);
    renderBattle();
    await afterRemoteState(sync);
  }
}

async function afterRemoteState(data) {
  const last = data.frames[data.frames.length - 1].state;
  state.confirmed = last;

  if (data.result) {
    await sleep(700);
    await showRemoteResult(data.result);
    return;
  }

  if (last.phase === 'stage_cleared') {
    await sleep(700);
    startRemoteGhostCountdown(last.ghostStage + 1);
    return;
  }

  if (!last.over && !state.shopOpen && !state.players[last.turn].isAI) {
    startTimer(Math.max(1, last.secondsLeft || 10));

    // Tell the server the player's 10 seconds start now.
    enqueueRemote(async () => {
      try { await matchRequest('ready'); } catch {}
    });
  }
}

// Shows the preview of the player's own move on screen.
function showPreview() {
  applySnapshot(DotmanEngine.snapshot(state.pm));
  state.matchOver = false;
  renderBattle();
}

// Plays a server action in full (the computer's turn, the next ghost...).
async function fullAction(action, extra = {}) {
  const token = state.playbackToken;

  state.busy = true;
  stopTimer();

  const data = await serverAction(action, extra);

  if (!data || token !== state.playbackToken) return;

  state.pm = null;

  const completed = await playFrames(data.frames, token);
  if (!completed) return;

  state.busy = false;
  await afterRemoteState(data);
}

// Reconciles the preview with the server's answer to a card or potion.
async function confirmMove(action, extra) {
  const token = state.playbackToken;
  const data = await serverAction(action, extra);

  if (!data || token !== state.playbackToken) return false;

  const other = data.frames.filter(frame => !frame.own);

  if (other.length) {
    // The server's turn timer ran out first, so it did something else.
    state.gen++;
    state.pm = null;
    state.lethal = false;
    state.busy = true;
    stopTimer();

    const completed = await playFrames(data.frames, token);
    if (!completed) return false;

    state.busy = false;
    await afterRemoteState(data);
    return false;
  }

  const last = data.frames[data.frames.length - 1].state;
  state.confirmed = last;

  // Nothing else waiting: the server's version replaces the preview.
  if (state.queued <= 1) {
    state.pm = null;
    state.lethal = false;
    state.busy = false;
    applySnapshot(last);
    renderBattle();
  }

  if (data.result || last.phase === 'stage_cleared') {
    state.busy = true;
    stopTimer();
    state.pm = null;
    state.lethal = false;
    await afterRemoteState(data);
  }

  return true;
}

async function startRemoteMatch(mode) {
  state.mode = mode;
  state.lastMode = mode;
  state.remote = true;
  state.matchId = null;
  state.busy = true;
  state.matchOver = false;
  state.matchStarted = true;
  state.shopOpen = false;
  state.log = [];
  state.playbackToken++;
  state.gen++;
  state.chain = Promise.resolve();
  state.queued = 0;
  state.pm = null;
  state.lethal = false;

  const token = state.playbackToken;

  try {
    const response = await fetch('/api/match/start', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'same-origin',
      body: JSON.stringify({ mode })
    });

    const data = await response.json();

    if (!response.ok || !data.success) {
      throw new Error(data.message || 'Could not start the match.');
    }

    if (token !== state.playbackToken) return;

    state.matchId = data.matchId;

    const first = data.frames[0].state;
    state.confirmed = first;
    applySnapshot(first);

    const equipped = CHARACTER_DETAILS[first.players[0].characterId]
      ? first.players[0].characterId
      : 'the_rookie';

    $('modeLabel').textContent =
      mode === 'pvc' ? 'PLAYER VS COMPUTER' : 'GHOST RUN';
    $('matchTitle').textContent =
      mode === 'ghost' ? 'GHOST GAUNTLET' : 'THE DUEL';
    $('opponentLabel').textContent =
      mode === 'ghost' ? 'GHOST OPPONENT' : 'COMPUTER';

    $('playerName').textContent = profile.username;
    $('playerArt').src = `assets/${CHARACTER_DETAILS[equipped].image}`;
    $('playerArt').style.display = '';
    $('battleLog').textContent = 'The duel is ready. Choose your first card.';

    showScreen('battleScreen');

    data.frames[0].events.forEach(playEvent);
    renderBattle();

    state.busy = false;
    startTimer(10);

    enqueueRemote(async () => {
      try { await matchRequest('ready'); } catch {}
    });

  } catch (error) {
    console.error('Could not start match:', error);
    state.busy = false;
    state.remote = false;
    toast(
      error.message === 'Failed to fetch'
        ? 'Could not reach the server.'
        : error.message
    );
  }
}

function remotePlay(index) {
  if (!canAct()) return;

  if (!state.pm) {
    state.pm = DotmanEngine.fromSnapshot(state.confirmed);
  }

  const player = state.pm.players[state.pm.turn];
  const id = player.hand[index];
  const card = DotmanEngine.CARD_DEFS[id];

  if (!card) return;

  if (player.power < card.cost) {
    toast('Not enough power.');
    return;
  }

  let events;

  try {
    events = DotmanEngine.previewPlay(state.pm, index);
  } catch (error) {
    toast(error.message);
    return;
  }

  // Everything (card, bullets, damage) shows right now, like a local game.
  events.forEach(playEvent);
  showPreview();

  if (state.pm.over) {
    // A knockout: wait for the server to confirm before showing the result.
    state.lethal = true;
    state.busy = true;
    stopTimer();
  }

  enqueueRemote(() => confirmMove('play', { index, id }));
}

function remoteEndTurn() {
  if (!canAct()) return;

  state.busy = true;
  stopTimer();

  enqueueRemote(() => fullAction('end-turn'));
}

function remotePotion() {
  if (!canAct()) return;

  if (!state.potionAvailable || state.potionUsed) {
    toast('No healing potion available.');
    return;
  }

  if (state.players[0].hp >= state.players[0].maxHp) {
    toast('Your HP is already full.');
    return;
  }

  if (!state.pm) {
    state.pm = DotmanEngine.fromSnapshot(state.confirmed);
  }

  let events;

  try {
    events = DotmanEngine.previewPotion(state.pm);
  } catch (error) {
    toast(error.message);
    return;
  }

  events.forEach(playEvent);
  showPreview();

  enqueueRemote(async () => {
    const confirmed = await confirmMove('potion', {});

    // The potion is only used up once the server has accepted it.
    if (confirmed) {
      profile.potions = Math.max(0, profile.potions - 1);
      updateHome();
    }
  });
}

function remotePause() {
  enqueueRemote(async () => {
    try { await matchRequest('pause'); } catch {}
  });
}

function remoteResume() {
  enqueueRemote(async () => {
    const token = state.playbackToken;
    const data = await serverAction('resume');

    if (!data || token !== state.playbackToken) return;

    const other = data.frames.filter(frame => !frame.own);
    const last = data.frames[data.frames.length - 1].state;

    if (other.length) {
      state.gen++;
      state.pm = null;
      state.busy = true;

      const completed = await playFrames(data.frames, token);
      if (!completed) return;

      state.busy = false;
    } else if (state.queued <= 1) {
      state.pm = null;
      applySnapshot(last);
      renderBattle();
    }

    await afterRemoteState(data);
  });
}

function startRemoteGhostCountdown(nextStage) {
  const overlay = $('ghostCountdown');
  const number = $('ghostCountdownNumber');
  const message = $('ghostCountdownMessage');
  const nextGhost = GHOST_ROSTER[nextStage - 1];
  const token = state.playbackToken;

  if (!nextGhost) return;

  overlay.classList.add('active');
  $('ghostCountdownOpponent').textContent = nextGhost.name;

  const steps = [
    'NEXT OPPONENT INCOMING',
    'GET READY',
    'PREPARE FOR BATTLE'
  ];

  let count = 3;

  const tick = async () => {
    if (token !== state.playbackToken) {
      overlay.classList.remove('active');
      return;
    }

    number.textContent = count;
    message.textContent = steps[3 - count];

    if (count > 1) {
      count--;
      setTimeout(tick, 1000);
      return;
    }

    number.textContent = 'GO';
    message.textContent = 'NEXT OPPONENT ENTERS';

    await sleep(500);

    overlay.classList.remove('active');

    state.matchOver = false;
    enqueueRemote(() => fullAction('next-ghost'));
  };

  tick();
}

async function showRemoteResult(result) {
  state.matchOver = true;
  stopTimer();

  // Apply the numbers the server saved.
  profile.points = result.points;
  profile.level = result.level;
  profile.xp = result.xp;
  profile.wins = result.wins;
  profile.losses = result.losses;
  profile.totalMatches = result.totalMatches;
  profile.pvcRating = result.pvcRating;
  profile.potions = result.potions;
  profile.singleUse = result.singleUse;

  const ghost = state.mode === 'ghost';

  profile.history.unshift({
    result: result.won ? 'WIN' : 'LOSS',
    mode: ghost ? 'GHOST RUN' : 'PVC',
    opponent: ghost ? `Ghost ${result.ghostStage}` : 'COMPUTER',
    points: result.delta,
    date: new Date().toISOString()
  });

  profile.history = profile.history.slice(0, 50);

  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(profile));
  } catch (error) {
    console.warn('Could not save profile locally:', error);
  }

  updateHome();
  updateProfileScreen();

  if (ghost) {
    const defeated = result.ghostWins;
    const plural = defeated === 1 ? '' : 's';

    $('ghostResultTitle').textContent =
      result.cleared ? 'GAUNTLET CLEARED' : 'DEFEATED';

    $('ghostResultMessage').textContent = result.cleared
      ? `You defeated all ${defeated} ghost opponents and earned ${result.delta} points.`
      : `You defeated ${defeated} ghost opponent${plural} and earned ${result.delta} points.`;

    showScreen('ghostResultScreen');
    return;
  }

  $('resultSymbol').textContent = result.won ? '✦' : '×';
  $('resultTitle').textContent = result.won ? 'VICTORY' : 'DEFEAT';

  $('resultMessage').textContent = result.won
    ? 'PLAYER 1 won the match.'
    : 'You lost this match. Train and return.';

  $('pointsChange').textContent =
    `${result.delta > 0 ? '+' : ''}${result.delta}`;
  $('pointsChange').style.color =
    result.delta >= 0 ? 'var(--green)' : 'var(--red)';

  $('resultBalance').textContent = `${profile.points} points available`;

  showScreen('resultScreen');
}

async function applyCloudPointsDelta(delta) {
  try {
    const response = await fetch('/api/points/adjust', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json'
      },
      credentials: 'same-origin',
      body: JSON.stringify({ delta })
    });

    const result = await response.json();

    if (!result.success) {
      throw new Error(result.message || 'Points update failed');
    }

    profile.points = result.points;
    return true;

  } catch (error) {
    console.error('Cloud points update failed:', error);
    toast('Could not update points. Please try again.');
    return false;
  }
}
function startGhostCountdown(nextStage, carriedHP) {
  const overlay = $('ghostCountdown');
  const number = $('ghostCountdownNumber');
  const message = $('ghostCountdownMessage');
  const opponentName = $('ghostCountdownOpponent');

  const nextGhost = GHOST_ROSTER[nextStage - 1];

  if (!nextGhost) {
    console.error('Ghost opponent not found:', nextStage);
    return;
  }

  overlay.classList.add('active');
  opponentName.textContent = nextGhost.name;

  const countdownSteps = [
    'NEXT OPPONENT INCOMING',
    'GET READY',
    'PREPARE FOR BATTLE'
  ];

  let count = 3;

  function tick() {
    number.textContent = count;
    message.textContent = countdownSteps[3 - count];

    if (count > 1) {
      count--;
      setTimeout(tick, 1000);
      return;
    }

    // Three-second countdown has finished.
    const player = state.players[0];

    // Carry over HP using the agreed formula.
    player.hp = Math.min(100 + carriedHP, 200);

    // Reset potion usage for the next Ghost battle.
state.potionUsed = false;
state.potionAvailable = profile.potions > 0;

    // Create the next opponent from the official roster.
    state.players[1] = playerTemplate(
      nextGhost.name,
      true,
      profile.level + nextStage,
      false,
      nextGhost.id
    );

    state.turn = 1;
    state.round++;
    state.matchOver = false;

    number.textContent = 'GO';
    message.textContent = 'NEXT OPPONENT ENTERS';

    // Refresh the battle behind the overlay.
    renderBattle();

    setTimeout(() => {
      overlay.classList.remove('active');
      beginTurn(false);
    }, 500);
  }

  tick();
}

async function finishMatch(winnerIndex) {
  state.matchOver = true;
  stopTimer();

  const winner = state.players[winnerIndex];

  if (state.mode === 'ghost') {
   if (winnerIndex === 0) {
  state.ghostWins++;

  // Check whether all 11 opponents have been defeated.
  if (state.ghostStage >= GHOST_ROSTER.length) {
  const reward = state.ghostWins * 10;

    if (!(await applyCloudPointsDelta(reward))) return;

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

  // Save the player's remaining HP.
  const carriedHP = state.players[0].hp;

  // Move to the next opponent.
  state.ghostStage++;

  log(`${GHOST_ROSTER[state.ghostStage - 2].name} defeated.`);

  // Start the countdown before the next opponent appears.
  startGhostCountdown(state.ghostStage, carriedHP);

  return;
}
    const reward = state.ghostWins * 10;


// Show the defeat screen immediately.
$('ghostResultTitle').textContent = 'DEFEATED';
$('ghostResultMessage').textContent =
  `Your Ghost Gauntlet run has ended. You defeated ${state.ghostWins} ghost opponent${state.ghostWins === 1 ? '' : 's'}.`;

showScreen('ghostResultScreen');

// Save the earned reward.
if (reward > 0) {
  if (!(await applyCloudPointsDelta(reward))) {
    $('ghostResultMessage').textContent =
      'Your run has ended, but your points reward could not be saved. Please try again.';
    return;
  }
}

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

$('ghostResultMessage').textContent =
  `You defeated ${state.ghostWins} ghost opponent${state.ghostWins === 1 ? '' : 's'} and earned ${reward} points.`;

return;
}

  const won = winnerIndex === 0;

  const delta = 0; // same-device matches award no points

  await recordMatch(won, winner.name, delta, state.mode);

  $('resultSymbol').textContent = won ? '✦' : '×';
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
  if (state.matchOver || state.busy || activePlayer().isAI) return;

  stopTimer();
  state.shopOpen = true;

  if (state.remote) remotePause();

  $('shopPoints').textContent = profile.points;

  renderShop();
renderCharacterShop();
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
      <div class="potion-art">🧪</div>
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
const CHARACTER_SHOP = [
  { id: 'steel_phantom', name: 'Steel Phantom', price: 500, image: 'steel-phantom.png' },
  { id: 'deadeye', name: 'Deadeye', price: 750, image: 'deadeye.png' },
  { id: 'gold_trigger', name: 'Gold Trigger', price: 1000, image: 'gold-trigger.png' },
  { id: 'red_havoc', name: 'Red Havoc', price: 1250, image: 'red-havoc.png' },
  { id: 'grim_reaper', name: 'Grim Reaper', price: 1500, image: 'grim-reaper.png' },
  { id: 'nightfall', name: 'Nightfall', price: 1800, image: 'nightfall.png' },
  { id: 'bloodhound', name: 'Bloodhound', price: 2100, image: 'bloodhound.png' },
  { id: 'shadow_viper', name: 'Shadow Viper', price: 2500, image: 'shadow-viper.png' },
  { id: 'the_black_sovereign', name: 'The Black Sovereign', price: 3000, image: 'the-black-sovereign.png' }
];

function renderCharacterShop() {
  $('characterShopPoints').textContent = profile.points;

  $('characterShopGrid').innerHTML = CHARACTER_SHOP.map(character => {
    const owned = profile.ownedCharacters.includes(character.id);
    const canAfford = profile.points >= character.price;
    const details = CHARACTER_DETAILS[character.id];

    return `
      <article class="shop-item character-shop-item">
        <img src="assets/${character.image}"
          alt="${escapeHtml(character.name)}"
          onerror="this.style.display='none'">

        <div class="shop-item-content">
          <h3>${escapeHtml(details?.name || character.name)}</h3>

          <div class="character-details">
            <p><strong>PASSIVE: ${escapeHtml(details?.passive || 'None')}</strong></p>
            <p>${escapeHtml(details?.description || '')}</p>
            <p><strong>UNLOCKS:</strong> ${escapeHtml(details?.unlocks || 'Starter cards')}</p>
          </div>

          <div class="shop-prices">
            <button data-buy-character="${character.id}"
              ${owned || !canAfford ? 'disabled' : ''}>
              ${owned ? 'OWNED' : 'UNLOCK CHARACTER'}
              <b>${owned ? 'UNLOCKED' : `${character.price} PTS`}</b>
            </button>
          </div>
        </div>
      </article>
    `;
  }).join('');

  document.querySelectorAll('[data-buy-character]').forEach(button => {
    button.addEventListener('click', () => {
      buyCharacter(button.dataset.buyCharacter);
    });
  });
}

async function buyCharacter(characterId) {
  const character = CHARACTER_SHOP.find(item => item.id === characterId);

  if (!character) {
    toast('Character not found.');
    return;
  }

  if (profile.ownedCharacters.includes(characterId)) {
    toast('You already own this character.');
    return;
  }

  if (profile.points < character.price) {
    toast('Not enough points.');
    return;
  }

  try {
    const response = await fetch('/api/character/purchase', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json'
      },
      credentials: 'same-origin',
      body: JSON.stringify({ characterId })
    });

    const result = await response.json();

    if (!result.success) {
      toast(result.message || 'Character purchase failed.');
      return;
    }

    profile.points = result.remaining_points;

    const ownershipResponse = await fetch('/api/ownership', {
      credentials: 'same-origin'
    });

    const ownership = await ownershipResponse.json();

    if (!ownership.success) {
      throw new Error('Could not refresh ownership.');
    }

    profile.ownedCharacters = ownership.characters || [];

    profile.characterCards = (ownership.cards || [])
      .filter(card =>
        card.purchased ||
        (
          Array.isArray(card.granted_by_characters) &&
          card.granted_by_characters.length > 0
        )
      )
      .map(card => card.card_id);

    localStorage.setItem(STORAGE_KEY, JSON.stringify(profile));

    updateHome();
    updateProfileScreen();

    $('shopPoints').textContent = profile.points;
    renderShop();
    renderCharacterShop();

    toast(`${character.name} unlocked successfully.`);

  } catch (error) {
    console.error('Character purchase failed:', error);
    toast('Could not complete character purchase. Try again.');
  }
}

async function buyShop(id, kind) {
const item = SHOP.find(entry => entry.id === id);

if (!item || !CARD_DEFS[id]) return;

if (!['single', 'permanent'].includes(kind)) return;

if (
kind === 'permanent' &&
profile.permanentShop.includes(id)
) {
toast('You already own this card permanently.');
return;
}

const cost = kind === 'single'
? item.single
: item.permanent;

if (profile.points < cost) {
toast('Not enough points.');
return;
}

try {
const response = await fetch('/api/shop/purchase', {
method: 'POST',
headers: {
'Content-Type': 'application/json'
},
credentials: 'same-origin',
body: JSON.stringify({ itemId: id, kind })
});

const result = await response.json();

if (!result.success) {
toast(result.message || 'Purchase failed.');
return;
}

profile.points = result.remaining_points;

if (kind === 'single') {
profile.singleUse.push(id);
} else {
profile.permanentShop.push(id);

if (state.players[0]) {
state.players[0].collection.push(id);
}
}

localStorage.setItem(STORAGE_KEY, JSON.stringify(profile));

updateHome();
updateProfileScreen();

$('shopPoints').textContent = profile.points;

renderShop();
renderBattle();

toast(
  kind === 'single'
    ? `${CARD_DEFS[id].name} purchased for one match.`
    : `${CARD_DEFS[id].name} permanently unlocked.`
);

} catch (error) {
console.error('Shop purchase failed:', error);
toast('Could not complete purchase. Try again.');
}
}
async function buyPotion() {
  if (profile.points < POTION.price) {
    toast('Not enough points.');
    return;
  }

  try {
    const response = await fetch('/api/shop/purchase', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json'
      },
      credentials: 'same-origin',
      body: JSON.stringify({
        itemId: 'healing_potion',
        kind: 'potion'
      })
    });

    const result = await response.json();

    if (!result.success) {
      toast(result.message || 'Potion purchase failed.');
      return;
    }

    profile.points = result.remaining_points;
    profile.potions++;

    localStorage.setItem(STORAGE_KEY, JSON.stringify(profile));

    updateHome();
    updateProfileScreen();

    $('shopPoints').textContent = profile.points;

    renderShop();
    renderBattle();

    toast('Healing potion purchased.');

  } catch (error) {
    console.error('Potion purchase failed:', error);
    toast('Could not complete potion purchase. Try again.');
  }
}

function closeShop() {
  showScreen('battleScreen');
  state.shopOpen = false;

  if (state.remote) {
    remoteResume();
    return;
  }

  if (!activePlayer().isAI) {
    startTimer();
  }
}

function openProfile() {
  updateProfileScreen();
  showScreen('profileScreen');
}
function saveUsername() {
  const input = $('profileUsernameInput');

  if (!input) return;

  const username = input.value.trim();

  if (!/^[a-zA-Z0-9_ ]{3,20}$/.test(username)) {
    toast('Use 3–20 letters, numbers, spaces or underscores.');
    return;
  }

  profile.username = username;

  saveProfile();

  toast('Username updated.');
}

function closeProfile() {
  showScreen('homeScreen');
}

function leaveBattle() {
  stopTimer();
  state.playbackToken++;
  state.gen++;
  state.chain = Promise.resolve();
  state.queued = 0;
  state.pm = null;
  state.lethal = false;
  state.busy = false;
  state.matchId = null;
  $('ghostCountdown').classList.remove('active');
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
   HOW TO PLAY - TUTORIAL NAVIGATION
   ========================================================= */

const TUTORIAL_STORAGE_KEY = 'dotmanGunslingerTutorialSeen';

function openTutorial() {
  showScreen('howToPlayScreen');
}

function closeTutorial() {
  try {
    localStorage.setItem(TUTORIAL_STORAGE_KEY, 'true');
  } catch (error) {
    console.warn('Could not save tutorial preference:', error);
  }

  showScreen('homeScreen');
}

/* =========================================================
   EVENT LISTENERS
   ========================================================= */

function setupEvents() {
  document.querySelectorAll('[data-mode]').forEach(button => {
  button.addEventListener('click', () => {
    const mode = button.dataset.mode;

    if (mode === 'ghost') {
      $('ghostBriefing').hidden = false;
      return;
    }

    startMatch(mode);
  });
});

$('cancelGhostRun').addEventListener('click', () => {
  $('ghostBriefing').hidden = true;
});

$('startGhostRun').addEventListener('click', () => {
  $('ghostBriefing').hidden = true;
  startMatch('ghost');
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
  document.addEventListener('click', event => {
  if (event.target.id === 'saveUsernameButton') {
    saveUsername();
  }
});
  $('howToPlayButton').addEventListener('click', openTutorial);
$('tutorialBackButton').addEventListener('click', closeTutorial);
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



function initializeTutorial() {
  let tutorialSeen = false;

  try {
    tutorialSeen =
      localStorage.getItem(TUTORIAL_STORAGE_KEY) === 'true';
  } catch (error) {
    console.warn('Could not read tutorial preference:', error);
  }

  const splash = document.getElementById('splashScreen');
  const playButton = document.getElementById('splashPlayButton');

  if (!splash || !playButton) {
    if (tutorialSeen) {
      showScreen('homeScreen');
    } else {
      openTutorial();
    }
    return;
  }

  playButton.addEventListener('click', () => {
    splash.classList.add('splash-hidden');

    setTimeout(() => {
      if (tutorialSeen) {
        showScreen('homeScreen');
      } else {
        openTutorial();
      }
    }, 700);
  });
}



setupEvents();
updateHome();
updateProfileScreen();
initializeTutorial();
initializeCloudProfile();
