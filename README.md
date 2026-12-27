# Margus Blackjack: Newport Grand Blackjack Club (v2)

A private, fictional-chip multiplayer blackjack game for Brad, Jarrett and Quinn, set in a Gilded Age Newport mansion. Each player opens the same service URL; no room codes or real money. Choose any two or all three family members by clicking their portraits in the lobby, then open the corresponding two- or three-player table. Professor Odds and Cowboy are optional guests and do not count toward the family player minimum. Only selected family members have seats. The host can choose a different roster for the next session. Select 10, 20, 40 hands or unlimited play and a shared dealing speed. The host opens/ends/resets the table; reserved player seats reconnect to their own device session.

## Run
Node.js 18 or newer:
```
npm install
npm test
npm start
```
Default port: 3000 or the host's PORT. Render build: npm install; start: npm start. The table state is written atomically to data/table.json by default. To retain it across Render instance replacements, attach a persistent disk and configure BLACKJACK_STATE_FILE to a file under that mount (for example /var/data/blackjack/table.json). Without a disk, restarts within the existing filesystem can recover, but deployment/instance replacement may discard state. Do not expose the state file; it contains private seat/host recovery tokens. Only the host can release an offline reserved seat. Browser seat credentials are scoped to the tab session. No login or financial activity.

## Rules
Six decks, reshuffle before a hand when the shoe has fewer than 100 cards. Dealer stands on soft 17 and checks for a natural blackjack before player actions. Natural blackjack pays 3:2, ordinary wins 1:1, push returns the bet. Doubling on the first two cards, same-rank split up to four hands, double after split; split aces each receive one card. Split twenty-one is ordinary 21. No insurance, surrender or side bets. All players begin with 1,000 fictional chips. No replenishment, including bots. Players can sit out and watch; if no human bets, the session ends. A tournament ends after the chosen number of hands or when all humans are out of chips. Players need not act on a timer; Vincent reminds them after thirty seconds.

## Art and sound
Portraits for the family and all four original Margus Golf jacks are reused. Jack suit mapping: spades Quinn, hearts Jarrett, clubs Colton, diamonds Cade. Original Newport setting and three guest character portraits. Opening track: user-provided A Private Waltz; salon music plays after the first deal. Music, character voices and sound effects are independently adjustable. Audio needs a user gesture; reduce motion is supported. Professor Odds and Cowboy use bundled voice-acted recordings keyed to their exact dialogue, including named lines and reactions. The original selected Vincent recordings are preserved, with browser speech as his usual fallback; the guest recordings also have browser speech as an offline/error fallback. The guests occasionally comment on round results. All assets are bundled locally.

## Tests
Unit tests cover six-deck composition, totals, split/blackjack payouts and strategy. Real Socket.IO integration tests cover seat claims, authorization, betting, dealer secrecy, synchronized turns, payouts, saved game restart, and final standings.
