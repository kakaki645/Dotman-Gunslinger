const tg = window.Telegram.WebApp;
tg.ready();

const user = tg.initDataUnsafe.user;

let playerHp = 100;
let enemyHp = 100;

const playerHpEl = document.getElementById('playerHp');
const enemyHpEl = document.getElementById('enemyHp');
const attackBtn = document.getElementById('attackBtn');

if (user) {
  document.querySelector('h1').textContent =
    `⚔️ Magic Slice — ${user.first_name}`;
}

attackBtn.onclick = () => {
  const dmg = Math.floor(Math.random() * 15) + 5;
  enemyHp -= dmg;
  if (enemyHp < 0) enemyHp = 0;

  enemyHpEl.textContent = enemyHp + ' HP';

  if (enemyHp === 0) {
    alert('You win ⚔️');
    attackBtn.disabled = true;
  }
};
