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
- **Formatting that makes notes scannable** — highlight key terms with four highlighter colours, make text bold, bigger or smaller, and start lines with `*` or `-` for neat bullet lists. An optional **topic** sits on top of every note, so you see at a glance what it is about.
- **Notes that fit their content** — short notes stay compact; longer summaries get a larger post-it instead of tiny text.
- **Folders per subject, subfolders per chapter** — create and name your own folders, divide them into subfolders, and drag post-its onto them.
- **Choose what pops up** — pause or activate single post-its or whole folders. The day before an exam, switch on just that subject with *Only this folder active*.
- **Menu bar app** — no Dock icon. Manage post-its, show one right away, pause pop-ups, switch folders on or off, toggle *Start at Login* or quit, all from the menu bar.
- **Progress at a glance** — each post-it keeps track of how often it was shown and how often you answered correctly.
- **Dutch and English** — the interface follows your Mac's language.

## Screenshots

<img width="1372" height="868" alt="SCREENSHOT PROCRASTINO1" src="https://github.com/user-attachments/assets/5b8a7bcf-c75b-4f07-94ec-7ab308695479" />
<img width="1568" height="642" alt="SHREENSHOT PROCRASTINOTE2" src="https://github.com/user-attachments/assets/8b81f505-97d2-4ffc-a785-9ff321ea8378" />

| Formatted reminder | Multiple-choice question | Typed answer |
| :---: | :---: | :---: |
| ![Reminder pop-up](docs/screenshots/popup-reminder.png) | ![Multiple-choice pop-up](docs/screenshots/popup-choice.png) | ![Typed-answer pop-up](docs/screenshots/popup-input.png) |

![A longer note gets a larger post-it](docs/screenshots/popup-long.png)

![Manager window](docs/screenshots/manager.png)

![A folder with subfolders](docs/screenshots/folders.png)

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
| **Active Folders** | Switch folders on or off (shown once you have folders). |
| **Start at Login** | Starts ProcrastiNote automatically when you log in. |
| **Quit ProcrastiNote** | Quits the app. |

Opening ProcrastiNote again from Finder while it is running also brings up the manager window.

### Creating a post-it

1. Choose **Manage Post-its…** and click **New post-it**.
2. Optionally enter a **topic** — it appears large at the top of the note.
3. Type the text. Use as many lines as you need.
4. Format it: select text and use the toolbar.

   | Button | Shortcut | Effect |
   | --- | --- | --- |
   | **B** | <kbd>⌘</kbd> <kbd>B</kbd> | Bold |
   | Highlighter colours | <kbd>⌘</kbd> <kbd>⇧</kbd> <kbd>H</kbd> | Highlight (yellow, green, pink or blue) |
   | **A+** / **A−** | <kbd>⌘</kbd> <kbd>=</kbd> / <kbd>⌘</kbd> <kbd>−</kbd> | Bigger / smaller text |
   | **T×** | | Clear formatting |

   Start a line with `*` or `-` for a bullet, or with `1.` for a numbered item; indent with spaces for sub-items.
5. Pick a colour and, if you like, a folder.
6. Pick a type:
   - **Reminder** — nothing else to fill in.
   - **Question** — choose the answer form:
     - **Multiple choice**: enter two to six options and select the correct one.
     - **Type the answer**: enter the correct answer. Put alternative accepted answers on separate lines.
7. Watch the live preview on the right — it shows the note exactly as it will pop up — then click **Save**.

The editor fills the manager window; make the window larger (or full screen) for more room. Click a post-it in the manager to edit it. Hover over a post-it for **Show now**, **Pause** / **Activate**, **Edit** and **Delete**.

### Folders and active post-its

- Click **＋** next to *Folders* in the sidebar to create a folder and type its name. Double-click a folder, or use its **⋯** menu, to rename or delete it. Deleting a folder keeps its post-its under *No folder*.
- To divide a folder, for example a course into chapters, open it and click **＋ Add subfolder**, or use its **⋯** menu. Subfolders are sorted by name (*hc2* before *hc10*) and can be collapsed with the arrow. Opening a folder shows all its post-its, grouped per subfolder.
- Subfolders are for organising only: pop-ups follow the main folder. Deleting a subfolder moves its post-its up to the main folder.
- Move a post-it by dragging it onto a folder or subfolder, or choose the folder in the editor.
- Only **active** post-its in **active** folders pop up:
  - the switch next to a folder pauses or activates the whole folder;
  - **Pause** / **Activate** on a post-it (or the *Active* switch in the editor) does the same for one note;
  - **Activate all** / **Pause all** above the board applies to every note in the current view;
  - **⋯ → Only this folder active** pauses every other folder in one click — handy the day before an exam.
- Paused post-its stay visible in the manager, greyed out.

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
- **Shared** (`src/shared`) — interface texts and the formatted-text model. Formatting is stored as plain data (text runs with bold, highlight and size), never as HTML.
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

ProcrastiNote has no accounts, no analytics and makes no network requests. Delete that file to start fresh. When an update changes the file format, a backup of the previous file is kept next to it.

## License

[MIT](LICENSE)
