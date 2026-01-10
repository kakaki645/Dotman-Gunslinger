const tg = window.Telegram.WebApp;
tg.ready();

const user = tg.initDataUnsafe.user;

let playerHp = 100;
let enemyHp = 100;
let myTurn = true;

const playerHpEl = document.getElementById('playerHp');
const enemyHpEl = document.getElementById('enemyHp');
const attackBtn = document.getElementById('attackBtn');

if (user) {
  document.querySelector('h1').textContent =
    `⚔️ Magic Slice — ${user.first_name}`;
}

function updateUI() {
  playerHpEl.textContent = playerHp + ' HP';
  enemyHpEl.textContent = enemyHp + ' HP';
  attackBtn.disabled = !myTurn;
}

attackBtn.onclick = () => {
  if (!myTurn) return;

  const dmg = Math.floor(Math.random() * 15) + 5;
  enemyHp = Math.max(0, enemyHp - dmg);
  myTurn = false;
  updateUI();

  if (enemyHp === 0) {
    alert('You win ⚔️');
    return;
  }

  // Enemy turn (simulated)
  setTimeout(() => {
    const enemyDmg = Math.floor(Math.random() * 15) + 5;
    playerHp = Math.max(0, playerHp - enemyDmg);
    myTurn = true;
    updateUI();

    if (playerHp === 0) {
      alert('You lost 💀');
    }
  }, 1200);
};

updateUI();
