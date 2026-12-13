# Yaarana

Chat · Listen · Play together. A web app for chatting, listening to YouTube songs in sync, playing games (Ludo, Tic-tac-toe, Connect Four, Rock Paper Scissors, Would You Rather, Antakshari) and voice/video calls with your people.

Live: https://grandthapar.github.io/yaarana/

- `config.js` holds the Firebase, YouTube, Web Push and helper settings.
- `setup/firebase-rules.json` are the Realtime Database security rules.
- `setup/worker.js` is the Cloudflare Worker that sends notifications and call relay credentials.
