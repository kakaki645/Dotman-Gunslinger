const TelegramBot = require('node-telegram-bot-api');

const TOKEN = '8423170251:AAExfTqHKDEoL2Elkk4Jfju6R-ftSRaSHDc';
const bot = new TelegramBot(TOKEN, { polling: true });

// Simple in-memory state
const players = {};

bot.on('message', (msg) => {
  const chatId = msg.chat.id;
  const text = msg.text?.toLowerCase() || '';
  const userId = msg.from.id;

  // Casual greeting
  if (text === 'hi' || text === 'hello') {
    return bot.sendMessage(chatId, 'Yo ⚔️ Magic Slice loading...');
  }

  // Start game
  if (text === '/start') {
    players[userId] = { hp: 100 };
    return bot.sendMessage(chatId, 'Game started 🪄 You have 100 HP.');
  }

  // Attack
  if (text === '/attack') {
    if (!players[userId]) {
      return bot.sendMessage(chatId, 'Start the game first with /start');
    }
    return bot.sendMessage(chatId, 'You swing a magic slice ⚔️');
  }

  // Help
  if (text === '/help') {
    return bot.sendMessage(
      chatId,
      `/start – start game\n/attack – attack\n/help – commands`
    );
  }
});