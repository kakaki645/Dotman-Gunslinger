// ====== GAME STATE ======
let player1 = { hp: 100 };
let player2 = { hp: 100 };
let currentTurn = 1; // 1 = player1, 2 = player2

// ====== DOM ELEMENTS ======
const p1Hp = document.getElementById("p1-hp");
const p2Hp = document.getElementById("p2-hp");
const log = document.getElementById("log");
const game = document.getElementById("game");
const attackBtn = document.getElementById("attackBtn");

// ====== UPDATE UI ======
function updateUI() {
  p1Hp.innerText = player1.hp;
  p2Hp.innerText = player2.hp;
}

// ====== DAMAGE FLOAT ======
function showDamage(targetId, damage) {
  const target = document.getElementById(targetId);
  const dmg = document.createElement("div");
  dmg.className = "damage";
  dmg.innerText = `-${damage}`;
  target.appendChild(dmg);

  setTimeout(() => dmg.remove(), 800);
}

// ====== SCREEN SHAKE ======
function shakeScreen() {
  game.classList.add("shake");
  setTimeout(() => game.classList.remove("shake"), 300);
}

// ====== ATTACK LOGIC ======
function attack() {
  if (player1.hp <= 0 || player2.hp <= 0) return;

  const damage = Math.floor(Math.random() * 15) + 5;

  if (currentTurn === 1) {
    player2.hp = Math.max(0, player2.hp - damage);
    showDamage("player2", damage);
    log.innerText = "Player 1 attacks!";
    currentTurn = 2;
  } else {
    player1.hp = Math.max(0, player1.hp - damage);
    showDamage("player1", damage);
    log.innerText = "Player 2 attacks!";
    currentTurn = 1;
  }

  shakeScreen();
  updateUI();
  checkWinner();
}

// ====== CHECK WINNER ======
function checkWinner() {
  if (player1.hp <= 0) {
    log.innerText = "Player 2 Wins!";
    attackBtn.disabled = true;
  }
  if (player2.hp <= 0) {
    log.innerText = "Player 1 Wins!";
    attackBtn.disabled = true;
  }
}

// ====== INIT ======
updateUI();
attackBtn.addEventListener("click", attack);

