# Ambient Reading — Living Pages prototype

An illustrated book where the story plays out on a small stage. While you read, Father Brown stands still and only the scene moves gently: clouds, the sea, birds and leaves. When you turn the page he walks on into the next part of the story, and the landscape and colours change with the scene.

**Story:** "The Absence of Mr Glass" by G. K. Chesterton, from *The Wisdom of Father Brown* (1914). It is public domain, via Project Gutenberg.

## Run it

Open `index.html` in a browser, then press Read. To turn the page, tap the right side, swipe, or press →; to go back, press ←.

## How it works

| File | What it does |
| --- | --- |
| `data/chesterton-brown.txt` | The original public-domain text |
| `tools/build_story.py` | Splits the story into paragraphs, tags where each scene starts, and writes `data/story.js` |
| `data/story.js` | The prepared book: its paragraphs and scene timeline (generated) |
| `js/core/` | Saved settings, the daily streak and bedtime mode |
| `js/reader/` | Library and reader: splits the story into 2-4 minute scenes, fits the text into pages, handles page turns, swipe-up to the next scene, bookmarks and the Aa menu |
| `js/features/` | Small reader features: the "Last time" strip on return, and small surprises (fox, lamp, flock, star) |
| `js/main.js` | Start-up |
| `tests/` | `check.py` automated checks to run before each commit; `screens.py` screenshot capture and compare |
| `js/stage/` | The stage, painted with [p5.brush](https://github.com/acamposuribe/p5.brush): each scene is painted once (watercolour sky, hills, sea, houses, trees), Father Brown is brushed on top and walks on page turns, with birds and leaves |
| `vendor/` | p5.js 2.x (LGPL-2.1) and p5.brush (MIT), kept locally so the reader works offline |
| `css/` | Layout and the colours of each scene (`scenes.css`) |
| `design/` | Reference images for the visual style |

To rebuild the story data:

```
python tools/build_story.py data/chesterton-brown.txt data/story.js
```

## Checks before every commit

```
pip install playwright
playwright install chromium
python tests/check.py
```

It opens the reader at phone and laptop sizes and fails if there is a script error, a page overflows, swipe-up scene navigation breaks, or a page turn blocks the page for more than 300 ms.

## Principles

- Book first: switching Living Pages off folds the stage away and leaves a plain book.
- The character stays still while you read and moves only when you turn a page.
- The next page's scene is prepared while you read (the small dot next to the page number). This is where AI-made assets would load later.
- Only the current or past scene is used, so nothing gives away what comes later.
- Motion is switched off if the device asks for reduced motion.

## What to test with readers

Do people keep Living Pages on, and do they read longer with it on?
