<p align="center">
  <img src="docs/icon.png" width="128" height="128" alt="ProcrastiNote icon">
</p>

<h1 align="center">ProcrastiNote</h1>

<p align="center"><strong>Knowledge that comes back to you, right in the middle of your work.</strong></p>

---

The small things are the hardest to remember: a formula, a definition, the one constant you always look up. They sit in a notebook you only open the night before you need it.

**ProcrastiNote** brings them back instead. It lives quietly in your Mac's menu bar and, at random moments while you work, shows one of your knowledge cards. Reminders appear for a moment and close by themselves. Questions stay until you answer them correctly. A few seconds of active recall, many times a day, without planning a single study session.

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/screenshots/library-dark.png">
  <img src="docs/screenshots/library-light.png" alt="The Knowledge Library with cards, folders and search">
</picture>

## Features

- **Recall pop-ups.** A card appears at a random moment within an interval you choose (15–45 minutes by default), at a random spot on the screen you are working on. It floats above your other windows, on every Space, and never takes the focus while you type.
- **Reminders and questions.** Reminders show a definition, formula or summary. Questions are multiple choice or typed, and stay on screen until your answer is right.
- **A Knowledge Library.** Search everything, filter by type, status or label, and sort any way you like. Browse as cards, or as a compact list when you have hundreds of them.
- **Details at a glance.** Select a card to read all of it, see how often it was shown and answered correctly, and show, pause, move or edit it.
- **Folders and subfolders.** Keep a folder per subject and a subfolder per chapter. Drag cards onto them.
- **You choose what comes back.** Pause single cards, whole folders or everything. The day before an exam, switch on one subject with *Only this folder active*.
- **Readable cards.** Highlight key terms in four colours, make text bold, bigger or smaller, and use lists. Long cards get a larger pop-up, never smaller text.
- **Light and dark.** Two carefully matched themes, Soft Indigo and Warm Graphite, or follow your Mac.
- **Made for the keyboard.** Shortcuts for everything you do often, number keys to answer questions, and support for Reduce Motion and Increase Contrast.
- **English and Dutch.** The interface follows the language of your Mac.

## Screenshots

| Reminder | Multiple choice | Typed answer |
| :---: | :---: | :---: |
| <picture><source media="(prefers-color-scheme: dark)" srcset="docs/screenshots/popup-opportunity-dark.png"><img src="docs/screenshots/popup-opportunity-light.png" alt="A reminder pop-up"></picture> | <picture><source media="(prefers-color-scheme: dark)" srcset="docs/screenshots/popup-mitosis-dark.png"><img src="docs/screenshots/popup-mitosis-light.png" alt="A multiple-choice question with one wrong answer"></picture> | <picture><source media="(prefers-color-scheme: dark)" srcset="docs/screenshots/popup-derivative-dark.png"><img src="docs/screenshots/popup-derivative-light.png" alt="A question with a typed answer"></picture> |

**List view with details**

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/screenshots/list-dark.png">
  <img src="docs/screenshots/list-light.png" alt="The list view with the detail panel">
</picture>

**Card editor with live preview**

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/screenshots/editor-dark.png">
  <img src="docs/screenshots/editor-light.png" alt="The card editor">
</picture>

**Settings**

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/screenshots/settings-dark.png">
  <img src="docs/screenshots/settings-light.png" alt="The settings page">
</picture>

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

Then start **ProcrastiNote** from Finder, Launchpad or Spotlight. Its icon appears in the menu bar; on first launch the library opens so you can add your first card.

To update later: quit ProcrastiNote, run `git pull`, then `npm install`, `npm run package` and `npm run install-app` again. Your cards, folders and settings are kept.

To run it without installing, use `npm install` and `npm start`.

## Usage

### Menu bar

| Item | What it does |
| --- | --- |
| *Next card around …* | When the next card will appear. |
| **Quick Recall Now** | Shows a random active card right away. |
| **Pause Pop-ups** | Stops all pop-ups until you switch it off again. |
| **Active Folders** | Switches folders on or off (shown once you have folders). |
| **Open Knowledge Library…** | Opens the library. Opening the app again from Finder does the same. |
| **New Card…** / **Settings…** | Opens the library at the editor or the settings. |
| **Start at Login** | Starts ProcrastiNote when you log in. |

### Creating a card

1. Click **New card** (<kbd>⌘</kbd> <kbd>N</kbd>) and choose **Reminder** or **Question**.
2. Enter a topic, if you like, and the content. Without a topic, a short first line is shown as the title.
3. For a question, add the answer:
   - **Multiple choice**: two to six options, with the correct one marked. They appear in a different order every time.
   - **Typed answer**: one accepted answer per line. Capitals, spaces and decimal commas do not matter.
4. Choose a folder and a label, check the live preview, and save with <kbd>⌘</kbd> <kbd>Return</kbd>.

Select text to format it:

| Format | Shortcut |
| --- | --- |
| Bold | <kbd>⌘</kbd> <kbd>B</kbd> |
| Highlight (yellow, green, pink or blue) | <kbd>⌘</kbd> <kbd>⇧</kbd> <kbd>H</kbd> repeats the last colour |
| Bigger / smaller | <kbd>⌘</kbd> <kbd>=</kbd> / <kbd>⌘</kbd> <kbd>−</kbd> |

Start a line with `-` or `*` for a bullet, or with `1.` for a numbered item. Indent with spaces for sub-items.

### Finding and managing cards

Click a card to open its details, double-click it to edit, or right-click it for every action. **Activate all** and **Pause all** apply to the cards in view, so you can filter first.

| Shortcut | Action |
| --- | --- |
| <kbd>⌘</kbd> <kbd>F</kbd> | Search titles, content, answers and folders |
| <kbd>⌘</kbd> <kbd>1</kbd> / <kbd>⌘</kbd> <kbd>2</kbd> | Card view / list view |
| <kbd>⌘</kbd> <kbd>I</kbd> | Show or hide details |
| Arrow keys, <kbd>Space</kbd>, <kbd>Return</kbd> | Move, show details, edit |
| <kbd>⌘</kbd> <kbd>⌫</kbd> | Delete the selected card |
| <kbd>⌘</kbd> <kbd>,</kbd> | Settings |

### Folders

- Click **+** next to *Folders* to create one, or **Add subfolder** in a folder. Double-click a folder to rename it.
- Drag cards onto a folder, or choose a folder in the details or the editor.
- Only active cards in active folders pop up. Pause a folder with the button in the sidebar or the switch above its cards. Subfolders follow their main folder.
- Deleting a folder never deletes cards: they move to *No folder*, or to the main folder when you delete a subfolder.

### When a card appears

- **Reminder**: the line at the bottom shows the remaining time. It waits while your pointer is on the card. **Got it** or <kbd>Esc</kbd> closes it, **Keep showing** leaves it on screen.
- **Question**: click an option or press its number, or type your answer and press <kbd>Return</kbd>. After two wrong attempts, **Show answer** reveals the right one, which you then still enter yourself.
- Drag a pop-up by its top edge to move it. At most three are open at once, and pop-ups skip a turn while your screen is locked.

### Settings

Theme (System, Light or Dark), library view, pop-ups on or off, how long a reminder stays, the shortest and longest interval, and Start at Login. Changes apply right away.

## Technology

ProcrastiNote is an [Electron](https://www.electronjs.org) app without runtime dependencies, in plain HTML, CSS and JavaScript.

| Folder | Contents |
| --- | --- |
| `src/main` | Menu bar, windows, scheduler, answer checking, storage and IPC |
| `src/preload` | The small, explicit API between the windows and the main process |
| `src/renderer/library` | The library window: one module per part, with search and sorting as pure functions in `query.js` |
| `src/renderer/popup` | The recall pop-up |
| `src/renderer/shared` | Design tokens (`tokens.css`), components, icons and the pop-up card that the editor also uses as its preview |
| `src/shared` | Interface texts and the formatted-text model |

Windows run sandboxed, with context isolation, a strict content security policy and no Node.js access. Formatting is stored as plain data, never as HTML. Icons are from [Lucide](https://lucide.dev) (ISC License); text is set in the system font, SF Pro.

### Development

```bash
npm start              # run from source
npm test               # unit tests, including colour contrast and translations
npm run test:e2e       # end-to-end tests: drive the real app with temporary data
npm run package        # build the .app
npm run screenshots    # retake the screenshots in this file
npm run icons          # regenerate the app and menu bar icons
npm run ui-icons       # regenerate the interface icons
```

Set `APP_PATH` to the binary of a packaged app to run the end-to-end tests against it.

## Privacy

Everything stays on your Mac. Cards, folders and settings are stored in a single file:

```
~/Library/Application Support/ProcrastiNote/procrastinote-data.json
```

ProcrastiNote has no accounts, no analytics and makes no network requests. When an update changes the file format, a backup of the previous file is kept next to it.

## License

[MIT](LICENSE)
