<p align="center">
  <img src="docs/icon.png" width="128" height="128" alt="ProcrastiNote icon">
</p>

<h1 align="center">ProcrastiNote</h1>

<p align="center"><strong>Study notes that find you — right in the middle of your work.</strong></p>

---

The small things are the hardest to remember: a formula, a definition, the one constant you always look up. They sit in a notebook you only open the night before the exam.

**ProcrastiNote** puts them in front of you instead. It lives quietly in your Mac's menu bar and, at random moments while you work, sticks one of your study post-its on your screen. Reminders show up for a moment and slide away. Questions stay put until you answer them correctly. A few seconds of active recall, many times a day — without opening a single flashcard app.

## Features

- **Real post-its on your desktop** — square, softly shadowed notes with a curled corner and handwritten lettering, in five classic colours: yellow, pink, blue, green and orange.
- **Random pop-ups** — a note appears at a random moment within an interval you choose (15–45 minutes by default), at a random spot on the screen you're working on.
- **Eye-catching, not in the way** — notes slap onto the screen with a lively animation, float above your other windows and Spaces, and never cover the whole screen. Drag one aside whenever you like.
- **Two kinds of post-its**
  - **Reminder** — shown briefly with a countdown. Dismiss it, or choose *Keep showing* to leave it on screen.
  - **Question** — stays until you give the right answer. Choose between **multiple choice** (options are shuffled every time) or a **typed answer** (case, spaces and decimal commas don't matter). A wrong answer keeps the note on screen with short feedback; after two attempts you can reveal the answer.
- **Multi-line text** — ideal for formulas and definitions.
- **Menu bar app** — no Dock icon. Manage post-its, show one right away, pause pop-ups, toggle *Start at Login* or quit, all from the menu bar.
- **Progress at a glance** — each post-it keeps track of how often it was shown and how often you answered correctly.
- **Dutch and English** — the interface follows your Mac's language.

## Screenshots

<img width="1372" height="868" alt="SCREENSHOT PROCRASTINO1" src="https://github.com/user-attachments/assets/5b8a7bcf-c75b-4f07-94ec-7ab308695479" />
<img width="1568" height="642" alt="SHREENSHOT PROCRASTINOTE2" src="https://github.com/user-attachments/assets/8b81f505-97d2-4ffc-a785-9ff321ea8378" />

| Pop-up reminder | Multiple-choice question | Typed answer |
| :---: | :---: | :---: |
| ![Reminder pop-up](docs/screenshots/popup-reminder.png) | ![Multiple-choice pop-up](docs/screenshots/popup-choice.png) | ![Typed-answer pop-up](docs/screenshots/popup-input.png) |

![Manager window](docs/screenshots/manager.png)

![Post-it editor](docs/screenshots/editor.png)

## Installation

ProcrastiNote runs on macOS 12 Monterey or later and is built from source on your own Mac.

**Requirements:** [Node.js](https://nodejs.org) 22 or newer (includes npm) and Git.

```bash
git clone https://github.com/jefstevens23-ctrl/ProcrastiNote.git
cd ProcrastiNote
npm install
npm run package       # builds out/ProcrastiNote-darwin-<arch>/ProcrastiNote.app
npm run install-app   # copies ProcrastiNote.app to /Applications
```

Then start **ProcrastiNote** from Finder, Launchpad or Spotlight. The post-it icon appears in the menu bar; on first launch the manager window opens so you can create your first post-it.

To update later: quit ProcrastiNote, run `git pull`, then `npm install`, `npm run package` and `npm run install-app` again. Your post-its are kept.

### Running without installing

```bash
npm install
npm start
```

This runs ProcrastiNote straight from the sources — handy for development.

## Usage

### Menu bar

Click the post-it icon in the menu bar:

| Item | What it does |
| --- | --- |
| *Next pop-up around …* | When the next post-it will appear. |
| **Manage Post-its…** | Opens the manager window. |
| **Show a Post-it Now** | Pops up a random post-it immediately. |
| **Pause Pop-ups** | Stops random pop-ups until you switch it off again. |
| **Start at Login** | Starts ProcrastiNote automatically when you log in. |
| **Quit ProcrastiNote** | Quits the app. |

Opening ProcrastiNote again from Finder while it is running also brings up the manager window.

### Creating a post-it

1. Choose **Manage Post-its…** and click **New post-it**.
2. Type the text. Use as many lines as you need.
3. Pick a colour.
4. Pick a type:
   - **Reminder** — nothing else to fill in.
   - **Question** — choose the answer form:
     - **Multiple choice**: enter two to six options and select the correct one.
     - **Type the answer**: enter the correct answer. Put alternative accepted answers on separate lines.
5. Watch the live preview on the right, then click **Save**.

Click a post-it in the manager to edit it. Hover over a post-it for **Show now**, **Edit** and **Delete**.

### When a post-it pops up

- **Reminder** — a thin bar counts down (it pauses while your pointer is over the note). Click **Got it** to dismiss it, or **Keep showing** to leave it on screen until you dismiss it. <kbd>Esc</kbd> also dismisses it.
- **Question** — pick an option or type your answer and press <kbd>Return</kbd>. A correct answer gets a stamp and the note peels off; a wrong one keeps it on screen. After two wrong attempts, **Show answer** reveals the right answer, which you then still enter yourself.
- Drag any post-it by its paper to move it.
- At most three post-its are on screen at once, and pop-ups skip a turn while your screen is locked.

### Settings

In the **Settings** tab of the manager window:

- **Pop-up interval** — minimum and maximum time between pop-ups, in minutes.
- **Reminder display time** — how long a reminder stays before it slides away, in seconds.
- **Start ProcrastiNote at login**.

## Technology

ProcrastiNote is an [Electron](https://www.electronjs.org) app with a clear split between processes:

- **Main process** (`src/main`) — menu bar icon, windows, local storage, answer checking and the random pop-up scheduler.
- **Interface** (`src/renderer`) — the manager window and the post-it pop-ups, in plain HTML, CSS and JavaScript.
- **Preload bridges** (`src/preload`) — a minimal, explicit API between the two. Windows run sandboxed with context isolation and without Node.js access.

Pop-ups are small frameless, transparent windows that float above regular windows and appear on every Space. The handwritten typeface is [Patrick Hand](https://fonts.google.com/specimen/Patrick+Hand) (SIL Open Font License), bundled with the app.

### Development

```bash
npm start            # run from source
npm test             # unit tests
npm run test:e2e     # end-to-end test: drives the real app with a temporary data folder
npm run package      # build the .app
npm run icons        # regenerate the app and menu bar icons
```

## Privacy

Everything stays on your Mac. Post-its and settings are stored in a single JSON file:

```
~/Library/Application Support/ProcrastiNote/procrastinote-data.json
```

ProcrastiNote has no accounts, no analytics and makes no network requests. Delete that file to start fresh.

## License

[MIT](LICENSE)
