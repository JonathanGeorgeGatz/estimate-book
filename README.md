# The Estimate Book

A free estimate maker for garages and small shops, from [Jonathan Gatz's YouTube channel](https://www.youtube.com/@jonathangatz) (Episode 60).

**Use it:** https://jonathangeorgegatz.github.io/estimate-book/

- Write an estimate with parts, labor time and tax that add up to the cent: money lives in whole
  cents, hours read like a clock (2:30 is two and a half hours), tax is figured once on the taxable
  subtotal, and anything the book can't read is refused out loud, never guessed.
- Print a clean one-page estimate sheet a customer can sign, with the tax rule in writing.
- Keep a board of every estimate still out for approval, oldest first, with a quiet-too-long nudge
  list, plus totals for the week's approvals and the month's declines.
- Installs to a phone's home screen, works offline, saves on the device, backs up to a file.

**Build it yourself:** [build.html](https://jonathangeorgegatz.github.io/estimate-book/build.html)
has the five prompts in order, what you should see after each, and the common wrong turns.

The bugs, left in on purpose:
- `draft1_FIRST_BUILD_NOT_THE_TOOL.html` - the one-sentence first draft. Type 2:30 of labor and
  watch it bill 2 hours; the total prints a fraction of a cent.
- `engine_v0_first_version.js` - the first engine. It rounded tax line by line; `test.js` catches
  the penny (three $1.50 items at 7% owe $0.32, not $0.33). Run `node test.js engine_v0_first_version.js`.
- `engine.js` + `test.js` - the shipped engine and its 30 checks (`node test.js` = 30/30).

Otis's Garage and every number in `sample.json` are a sample to test against, not a real business; the math is real.
