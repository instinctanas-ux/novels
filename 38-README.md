# Paperlight — a reading site for public-domain novels

A static reading site: home with hot / short / new / completed shelves, genre filters, search,
a page per novel, and a phone-first reader with text size, three themes and saved position.

No build step, no server, no database. Plain HTML, CSS and JS, plus one JSON file per book.

## Files

| File | What it is |
| --- | --- |
| `index.html` | the shell: header, search, footer |
| `styles.css` | all styling, including the reader's three themes |
| `app.js` | router, views, covers, reader, saved progress |
| `catalog.json` | one entry per book: title, author, genres, counts, blurb, chapter titles |
| `covers/<slug>.webp` | typographic cover for each novel, 400x600, about 6 KB each |
| `bk-<slug>.json` | the full text of one book, split into chapters and paragraphs |

## Adding a book

1. Put a new `bk-<slug>.json` next to the others:
   `{"slug":"my-book","title":"…","author":"…","genres":["Fantasy"],"year":1900,"source":"…","chapters":[{"t":"Chapter I","p":["first paragraph","second paragraph"]}]}`
2. Add a matching entry to `catalog.json` with `slug`, `title`, `author`, `genres`, `year`,
   `chapters` (count), `words`, `source`, `status`, `hot` (sort weight, lower = hotter),
   `added` (sort order), `blurb`, and `chapterTitles` (same order as `chapters`).
3. Commit. Pages redeploys in about a minute.

## Where the texts come from

Public-domain editions from [Project Gutenberg](https://www.gutenberg.org), downloaded from their
servers and split into chapters here. Covers are generated from each title and author by
`mkcover` (one colour field and one simple motif per genre), so no cover art is copied from anywhere. The site is marked `noindex`: it is a private reading room, not a
publication.
