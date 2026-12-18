# I’m Sorry ❤️

A small interactive apology. A single point of light drifts, gathers stardust, becomes a seed, grows into a flower, and blooms into a glowing heart. The words “I’m Sorry” then form from particles in twelve languages before settling into a final, quiet **I’m Sorry ❤**.

- Move the mouse or a finger: particles, petals and the flower respond.
- Tap or click the flower to make it burst into petals and light. The heart beats harder when touched.
- The whole story takes about 1½ minutes, then it softly dissolves and starts again.

Built with React, TypeScript, Vite, Tailwind CSS and a hand-written Canvas 2D engine (`src/engine/`). There's no backend, login or database.

---

## Run it locally

Requires [Node.js](https://nodejs.org) 18 or newer.

```bash
npm install
```

```bash
npm run dev
```

Open the printed URL (usually http://localhost:5173).

To preview a specific moment, add `?t=<seconds>`, e.g. `http://localhost:5173/?t=18` jumps to the bloom. This is for previewing only; the link you share should have no `?t`.

---

## Deploy to Vercel (get a public link)

### Option A: from the website (no command line)

1. Create a free account at [vercel.com](https://vercel.com) (signing in with GitHub is easiest).
2. Put this folder in a GitHub repository:
   - Create a new empty repository on [github.com/new](https://github.com/new) (it can be private).
   - In this folder, run:
     ```bash
     git init
     ```
     ```bash
     git add .
     ```
     ```bash
     git commit -m "I'm sorry"
     ```
     ```bash
     git branch -M main
     ```
     ```bash
     git remote add origin https://github.com/<your-username>/<your-repo>.git
     ```
     ```bash
     git push -u origin main
     ```
3. On Vercel, click **Add New… → Project**, then **Import** your repository.
4. Vercel detects **Vite** automatically. The defaults are correct:
   - Build command: `npm run build`
   - Output directory: `dist`
5. Click **Deploy**. About a minute later you get a URL like `https://your-project.vercel.app`.

### Option B: from the command line

```bash
npm install -g vercel
```

```bash
vercel
```

Answer the prompts (log in, accept the defaults). That creates a preview URL. To publish the production URL:

```bash
vercel --prod
```

### Sending it

Send the `https://….vercel.app` link. It opens instantly on any phone or computer, with no app or login. If you'd like a nicer name, rename the project under **Settings → General** in Vercel (for example `sorry-for-everything.vercel.app`).

---

## Customising

| What | Where |
| --- | --- |
| Languages and their fonts | `LANGS` in `src/engine/text.ts` |
| The final words | `FINAL` in `src/engine/text.ts` |
| Timing of every stage | constants at the top of `src/engine/Engine.ts` |
| Flower colours and petal layers | `LAYERS` in `src/engine/Engine.ts` |
| Link preview title | `og:title` in `index.html` |

If you add a language that needs a new script, add its Google Font to the `<link>` in `index.html`.
