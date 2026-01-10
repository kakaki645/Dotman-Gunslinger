const tg = window.Telegram.WebApp;
tg.ready();

const user = tg.initDataUnsafe.user;

let playerHP = 100;
let enemyHP = 100;
let isPlayerTurn = true;

const playerHPEl = document.getElementById("playerHP");
const enemyHPEl = document.getElementById("enemyHP");
const logEl = document.getElementById("log");
const attackBtn = document.getElementById("attackBtn");

function updateUI() {
  playerHPEl.innerText = playerHP;
  enemyHPEl.innerText = enemyHP;
}

function log(text) {
  logEl.innerText = text;
}

function randomDamage(min, max) {
  return Math.floor(Math.random() * (max - min + 1)) + min;
}

attackBtn.addEventListener("click", () => {
  if (!isPlayerTurn) return;

  const damage = randomDamage(8, 15);
  enemyHP -= damage;
  if (enemyHP < 0) enemyHP = 0;

  log(`You slashed the enemy for ${damage} damage ⚔️`);
  updateUI();

  if (enemyHP === 0) {
    log("Enemy defeated 💀 You win!");
    attackBtn.disabled = true;
    return;
  }

  isPlayerTurn = false;

  setTimeout(enemyAttack, 1200);
});

function enemyAttack() {
  const damage = randomDamage(6, 12);
  playerHP -= damage;
  if (playerHP < 0) playerHP = 0;

  log(`Enemy hits you for ${damage} damage 🔥`);
  updateUI();

  if (playerHP === 0) {
    log("You have been defeated 💀");
    attackBtn.disabled = true;
    return;
  }

  isPlayerTurn = true;
}
