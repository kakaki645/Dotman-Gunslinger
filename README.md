
# Dotman Gunslinger

Dotman Gunslinger is a tactical PvP card battle game.

It currently supports:
- Player vs Player on one shared screen
- Player vs Computer
- Ghost Run
- Turn-based combat
- Random card draws
- Power management
- Card shop
- Temporary card purchases
- Permanent card unlocks
- Player profiles
- Card collections
- Local progression and match history
- Shield and evade mechanics
- Healing potions
- Combat animations and audio

This version is a local prototype. It is not yet connected to Telegram, Supabase, blockchain, online matchmaking or a secure multiplayer backend.

## Requirements

- Node.js 18 or newer
- Windows, macOS or Linux
- A modern browser

No npm packages are required.

## Run on Windows

1. Extract the project.
2. Open PowerShell.
3. Enter the project directory:

   ```powershell
   cd "$HOME\Downloads\Magic_Slice_Fixes\magic_slice_rebuilt"
   ```

4. Start the local server:

   ```powershell
   npm start
   ```

5. Open:

   http://localhost:3000

Keep the PowerShell window open while playing.

## Project structure

```text
magic_slice_rebuilt/
â”‚
â”œâ”€â”€ package.json
â”œâ”€â”€ server.js
â”œâ”€â”€ README.md
â”‚
â””â”€â”€ web/
    â”œâ”€â”€ index.html
    â”œâ”€â”€ script.js
    â”œâ”€â”€ style.css
    â”‚
    â”œâ”€â”€ assets/
    â”‚   â”œâ”€â”€ player1.webp
    â”‚   â”œâ”€â”€ player2.webp
    â”‚   â””â”€â”€ bullet.webp
    â”‚
    â””â”€â”€ cards/
        â”œâ”€â”€ addon.png
        â”œâ”€â”€ buff.png
        â”œâ”€â”€ debuff.png
        â”œâ”€â”€ double_shot.png
        â”œâ”€â”€ evade.png
        â”œâ”€â”€ grenade.png
        â”œâ”€â”€ heal.png
        â”œâ”€â”€ health_plus.png
        â”œâ”€â”€ heavy_shield.png
        â”œâ”€â”€ heavy_shot.png
        â”œâ”€â”€ shield.png
        â”œâ”€â”€ shot.png
        â”œâ”€â”€ skip.png
        â”œâ”€â”€ slow_kill.png
        â””â”€â”€ triple_shot.png
```

## Game rules

### Health

- Players start each standard match with 200 HP.
- HP cannot exceed the player's maximum HP.
- A match ends when a player's HP reaches zero.

### Power

- Starting power: 5.
- Normal power regeneration: +5 at the beginning of each turn.
- Unused power carries over.
- The normal power limit is 5.
- Addon increases the power limit on the player's next turn.
- The available power limit cannot exceed 7.
- Each turn draws 3 random cards from the player's available collection.

### Turn timer

- Each turn lasts 10 seconds.
- When the timer expires, the turn ends automatically.
- The timer pauses while the card shop is open.

### Shield

- Shield absorbs incoming damage before HP is affected.
- Shield is depleted by the amount of damage it absorbs.
- For example, 50 shield absorbs 50 damage.
- If an attack deals 70 damage against 50 shield, the shield absorbs 50 and HP loses 20.
- Shield remains active through the opponent's attack window.
- Unused shield expires after that attack window.

### Evade

- Evade cancels the next complete incoming attack.
- A double-shot or triple-shot attack is avoided as one complete volley.
- An evaded attack does not reduce shield or HP.
- Unused evade expires after the opponent's attack window.

### Other cards

- Buff increases attack damage for its configured duration.
- Debuff reduces the opponent's attack damage for its configured duration.
- Skip causes the opponent's next turn to be skipped.
- Slow Kill applies immediate damage and damage over time.
- Healing cards restore HP up to the maximum.
- Addon increases the next turn's power limit, subject to the maximum of 7.

## Shop

Shop cards support two purchase types.

### Single-use purchase

- A purchased card is added to the player's temporary draw inventory.
- The card is consumed when played.
- It is not permanently added to the collection.

### Permanent purchase

- The card is added to the player's permanent collection.
- It becomes available in future random draws.
- A permanent card cannot be purchased again after it is owned.

### Minimum shop prices

- Single-use card: 50 points.
- Permanent card: 250 points.

More powerful cards can cost more.

### Healing potion

- Healing potions are purchased from the shop.
- Each potion restores up to 40 HP.
- A player can use only one potion per match.
- A potion can be used during the opponent's turn.
- A potion cannot raise HP above 200.
- A used potion is consumed.

## Player profile

The local profile tracks:

- Player level
- XP
- Points
- Wins
- Losses
- Total matches
- Win rate
- PvP rating
- Computer rating
- Permanent card collection
- Potion inventory
- Recent match history

Profile information is stored in the browser using localStorage.

This means profile data is local to the browser and device. Clearing browser storage or using another browser can make the profile unavailable.

It is not a secure account system.

## Match modes

### Player vs Player

Two players share the same screen and take turns.

### Player vs Computer

The computer uses a simple card-selection strategy and is assigned a level above the player's level.

### Ghost Run

Players face up to five computer opponents in sequence.

The player's remaining HP carries over between opponents. HP is not automatically restored between Ghost Run battles.

## Match rewards

Current local demo rewards:

| Mode | Win | Loss |
|---|---:|---:|
| PvP | +20 points | -10 points |
| Player vs Computer | +10 points | -5 points |

Points cannot fall below zero.

XP is also awarded after matches.

## Important limitations

This is a local prototype, not a production multiplayer game.

The following are not implemented:

- Telegram Mini App authentication
- Telegram bot integration
- Online matchmaking
- Server-authoritative multiplayer combat
- Supabase profiles and database storage
- Secure point balances
- Cross-device account synchronization
- Verified NFT ownership
- Blockchain rewards
- Production leaderboards

Browser localStorage can be modified by the player. It must not be trusted for real money, competitive rewards or verified ownership.

A future online version should move profile data, purchases, combat validation and match results to a trusted backend.

