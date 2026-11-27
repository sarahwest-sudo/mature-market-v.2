# Mature Market

A live IA1 business game for one 90-minute lesson. Each student runs a maturity-stage business for 6 rounds. The teacher screen (projector) and every student laptop share one live game. Nothing is saved between lessons.

## Run on Render

1. Put this folder in a GitHub repository.
2. In Render choose **New > Blueprint** and pick the repository. It reads `render.yaml`. Or choose **New > Web Service** with build command `npm install` and start command `npm start`.
3. Set the environment variable `TEACHER_PIN` to the PIN you want. If it is not set, the PIN is `1234`.
4. Teacher screen: `https://YOUR-APP.onrender.com/teacher`
5. Students go to: `https://YOUR-APP.onrender.com` and type the game code.

On Render's free plan the app sleeps after 15 minutes with no visitors. Open the teacher page a couple of minutes before class to wake it up. Do not redeploy during a lesson, because games live in memory and a restart ends them. Run one instance only.

## Run on your own computer

```
npm install
TEACHER_PIN=1234 npm start
```

Then open http://localhost:3000/teacher and http://localhost:3000.

## Files

- `server.js`: web server, live game state and rules for each step (Socket.IO).
- `game/data.js`: all game content: industries, leadership styles, expansion and HR strategies, event cards, reflection questions.
- `game/engine.js`: the simulation: how decisions move the six numbers, the shared market, status badges, scoring and the score explanations.
- `public/`: the teacher screen (`teacher.html`) and student screen (`index.html`).

To change the content (for example an event card's wording or an industry), edit `game/data.js`. To change the balance (how much each strategy helps or costs), edit `game/engine.js`.
