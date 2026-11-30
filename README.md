# Woordjes – Dutch Vocabulary Trainer

A Dutch vocabulary app (flashcards, multiple choice, auto play) that runs **entirely on
your phone**. It's a static web app (HTML/CSS/JS) that you install from Safari with
"Add to Home Screen". There's no server and no account: your words and progress are stored on
the device, and the app works offline.

## Install on iPhone (free, via GitHub Pages)

1. Create a free [GitHub](https://github.com) account and a new **public** repository,
   e.g. `woordjes`. GitHub Pages is free only for public repositories, so only the app's code
   goes there; your word lists and progress stay on your phone.
2. Push this project to the repository (branch `main`).
3. In the repository: **Settings → Pages → Build and deployment → Source: GitHub Actions**.
   The workflow in `.github/workflows/pages.yml` publishes the `frontend/` folder. After a
   minute the app is live at `https://<your-username>.github.io/woordjes/`.
4. On the iPhone, open that address in **Safari**, then tap **Share → Add to Home Screen**.
5. Open **Woordjes** from the Home Screen. On a new device it starts with the built-in
   **Basic 100**, **Verb 100** and **Noun 100** demo lists (see below). Add your own words: upload a PDF (from Files/iCloud
   Drive/OneDrive) or restore a backup.

Updates: push to `main`. The installed app picks up the new version the next time it's opened
(sometimes it takes opening it twice).

## Your data

- Everything is stored in the app's local storage on the device. Each phone or browser has its
  own words and progress.
- **Make backups**: Lists → **Backup & restore → Save backup** opens the share sheet. Choose
  "Save to Files" (e.g. iCloud Drive). **Restore backup** loads such a file. Lists in the
  backup replace lists with the same name; other lists are kept.
- The same backup file moves your data to another phone, or shares a list with a friend.
- Deleting the Home Screen app also deletes its data, so save a backup first.

### Moving data from the old server version

Earlier versions stored data in a server database (`data/vocab.db`). To turn that into a
backup file, including chapters, saved example sentences and one account's progress:

```powershell
.\.venv\Scripts\python.exe tools\export_backup.py woordjes-backup.json [--user USERNAME]
```

Then put the file on the phone (iCloud Drive, OneDrive, AirDrop…) and use **Restore backup**.

## Run locally

```powershell
python -m http.server 8000 --directory frontend
```

Open http://localhost:8000. Offline mode (the service worker) only works on `localhost` or
over HTTPS.

## PDF format

PDFs are read on the device with [pdf.js](https://mozilla.github.io/pdf.js/). Text-based PDFs
with one pair per line (Dutch first), e.g.

```
de hond - the dog
het huis = the house
lopen : to walk
```

or a two-column table. A header row like `English | Dutch` swaps the order automatically,
and you can swap/edit/uncheck rows before saving. Scanned (image-only) PDFs are not supported.

An optional third column with a chapter number (e.g. `de hond    the dog    4`) is stored too.
Lists with chapters get a chapter filter in the study bar.

## Study options

The study bar on the Words/Cards/Quiz screens lets you choose:

- **Order**: *Sequential* (the default: by chapter, then the order of the original list),
  *Smart review* (spaced repetition, see below), or *A–Z* (alphabetical by the prompt word).
- **Chapter**: all chapters or a single chapter (shown only when the list has chapters).

### How *Know it* and *Still learn* work

Every word has a box (0 = new, 1 = learning, 2–7 = learned, reviewed after longer and longer gaps).
**Know it** and **Still learn** (or a right/wrong answer in Quiz) update that box in every order, so
the orders share one progress. A word in box 2 or higher counts as *known*.

| | ✓ Know it | ✗ Still learn |
|---|---|---|
| **Effect on the word** | Moves up one box (a new word goes to box 2, due the next day). | Back to box 1, due today. |
| **Sequential / A–Z** | The word is known and leaves the deck: later rounds skip it. | The word stays in the deck and comes back the next time you go through the list, not in the same round. |
| **Smart review** | The word is scheduled further out: 1, 3, 7, 16, 35, then 90 days. | The word comes back about 4 cards later in the same session, until you get it right. |

- **Sequential / A–Z** show every word in box 0 or 1, in order, and continue where you left off
  (separately for each list, chapter and mode). Due dates are ignored: known words only return via
  **Review all**. Use it to learn new words.
- **Smart review** shows the words due today (most overdue first), then up to 20 new words a day.
  When you're done, *Learn 20 more new words* or *Review all* keep going. Use it for daily revision.
- Intervals have a ±10% spread so words don't all come back on the same day. "Next day" means the
  next calendar day on your device. A right answer before a word is due doesn't move it up, so
  cramming can't push a word to the 90-day box in one day.
- Between the orders: a word you mark ✓ in Sequential is due tomorrow in Smart review, and a word
  you mark ✗ is due today. A word Smart review has moved to box 2+ disappears from Sequential, and a
  word you miss there shows up in Sequential again. New words learned in either mode count toward
  the 20 a day.
- The Lists screen shows how many words are due today. Progress from before Smart review counts:
  words marked known start in box 2 and come back within a few days.
- **Review all** shows every word in either order; answers there count too (a ✗ on a well-known
  word drops it to box 1).

Swipe the card left (one finger) for the next card, or right for the previous one; on a computer
the ← and → arrow keys do the same. Swiping doesn't mark the word, and after the last card it
starts again at the first.

The **▶ Auto** button (between *Still learn* and *Know it*) plays the cards hands-free in the
chosen chapter and order: it flips each card after 3 seconds (pronouncing the word again), waits
3 more seconds, then moves to the next card, looping until you tap **⏸ Stop** or leave the screen.
Auto play doesn't change your known/learning marks, but you can still tap *Know it* or *Still
learn* while it plays.

## Language

**Settings → Language** switches the whole app between English and Simplified Chinese (中文). In
Chinese, the screens, buttons and word meanings are shown in Chinese and the direction button reads
*NL → 中*. The three built-in lists have Chinese meanings ([frontend/demo/zh.json](frontend/demo/zh.json),
filled in on the device the first time you choose Chinese, so progress is kept). Words you add
yourself can get a Chinese meaning in the *Add a word manually* form (shown in Chinese mode); words
without one keep their English meaning, until you tap **Translate the words without a Chinese
meaning** in the Language card (Chinese mode): the app then translates their English glosses with
Google Translate's web endpoint (no key, called straight from the device; the words are sent to
Google, and the results are machine translations that can be wrong). Example sentences show a
Chinese translation when [Tatoeba](https://tatoeba.org) has one (its Traditional characters are
converted to Simplified with [frontend/t2s.js](frontend/t2s.js)); otherwise the Dutch sentence is
translated with Google Translate, and if that fails the English translation is shown. Backups
include the Chinese meanings.

## Example sentences

When you flip a flashcard, the back shows a Dutch example sentence with its English translation.
Sentences come from [Tatoeba](https://tatoeba.org) (CC BY 2.0 FR). The app looks one up the
first time a word is shown (this needs internet) and saves it on the device, so it also works
offline later. Words without a suitable sentence show none.

## Demo lists: Basic 100, Verb 100 and Noun 100

The app comes with three built-in lists, each with natural-voice clips for all its words:

- **Basic 100**: 100 everyday words in 7 chapters: numbers (0–10), colors, shapes, playground,
  animals, household, food & drink.
- **Verb 100**: 100 common verbs in 9 chapters: basic verbs, modal verbs, daily routine,
  movement, talking, senses & thinking, home & play, feelings, and greetings.
- **Noun 100**: 100 everyday nouns in 7 chapters: body, clothes, nature & weather, transport,
  people, school & toys, town.

Every Basic 100 and Noun 100 word has a cartoon picture on the back of its flashcard: drawn colors
and shapes (with faces), dots for the numbers 0–10, and emoji for everything else. They come
from [frontend/pictures.js](frontend/pictures.js) and are matched by the Dutch word, so the same
words in your own lists get them too.

They are all added automatically the first time the app is opened on a device with no lists.
Devices that already have lists, or where a demo list was deleted, can add it under
**Lists → Demo lists**. That card also offers an **Update** when a demo list on the device is an
older version (this resets the progress on that list).

The lists are in [frontend/demo/](frontend/demo/) (in backup format). After editing one, raise its
`version` in `DEMOS` in `app.js` and render its voice clips again, e.g.:

```powershell
.\.venv\Scripts\python.exe tools\make_audio_pack.py frontend\demo\verb-100.json -o frontend\demo\verb-100-voice.json
```

## Pronunciation

Words are spoken with the device's own Dutch voice. Choose which one under
**Lists → Dutch voice** (with a **Test** button). Safari on iPhone only lets web apps use the
basic "compact" voices, so Enhanced/Premium voices downloaded in Settings don't appear there.
Turn off silent mode to hear it.

### Natural voice pack

For a natural voice, make a voice pack on a computer. It renders every word in a backup file
with Microsoft's neural voice *Fenna* (via the unofficial `edge-tts` service, so for personal use):

```powershell
.\.venv\Scripts\python.exe tools\make_audio_pack.py woordjes-backup.json -o woordjes-voice.json
```

Put the file on the phone and use **Lists → Dutch voice → Import voice pack** (about 17 MB for
1,000 words). It's stored on the device and works offline. Words without a clip (e.g. added later)
use the device voice; make a new pack from a fresh backup to include them.

## Project layout

- `frontend/` – the app (published to GitHub Pages)
  - `store.js` – on-device storage, backup/restore, example-sentence lookup
  - `parser.js` – PDF word-list parser (loads `vendor/pdfjs/`, Apache-2.0)
  - `app.js`, `pictures.js` (flashcard pictures), `index.html`, `styles.css`, `sw.js` (offline cache), `manifest.json`
  - `demo/` – the built-in Basic 100, Verb 100 and Noun 100 lists and their natural-voice packs
- `tools/export_backup.py` – converts the old server database into a backup file
- `tools/make_audio_pack.py` – makes a natural-voice pack from a backup file
- `backend/`, `requirements.txt`, `railway.json` – the earlier server version (FastAPI, with
  accounts). The current app doesn't use it; the tools reuse its database and speech code.
