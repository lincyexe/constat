# Contributing to Constat

Thanks for helping! Constat has no dependencies and no build step, so you can start in a minute.

```bash
git clone https://github.com/lincyexe/constat
cd constat
npm test                          # Node 22 or later, nothing to install
node bin/constat.js example.com   # try your changes
```

## Report a wrong finding

A false alarm is the worst bug Constat can have. [Open an issue](https://github.com/lincyexe/constat/issues/new/choose) with the page address, the finding, and what you expected. No code needed.

## Add a language

1. Copy `lib/i18n/en.js` to `lib/i18n/<code>.js` and translate the values. Keep the keys.
2. Register it in `lib/i18n/index.js`.
3. Run `npm test`. The tests check for missing keys, empty texts and titles longer than 60 characters.

Write for a shop owner, not for a developer. If they would have to look a word up, rephrase it.

## Add or change a check

The rules live in `lib/rules/`, one file per theme. A rule is a pure function: facts in, status out. It never touches the network.

Before opening a pull request, make sure that:

- the check can be verified from what the server sends, without running JavaScript;
- it returns `unknown` when it isn't sure, instead of guessing;
- it comes with tests for the good case, the bad case and the doubtful case;
- the advice tells people what to do, not only what's wrong.

Constat stays small on purpose. If you want to add a check, open an issue first so we can discuss which existing one it should replace or complete.

## Ground rules

- No runtime dependency.
- Text coming from a website is never trusted: escape it in every output.
- One topic per pull request, with a short explanation of why.
