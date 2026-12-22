# Job Form Autofill

A browser extension that saves your job application details once and fills Teletalk application forms (`*.teletalk.com.bd`) in one click. It works in Chrome, Brave, Chromium and Firefox.

It never types the verification code, ticks the declaration or submits. You check the form and do those yourself.

## Install

Run `bun install && bun run build`, or download a zip from GitHub and unzip it.

- **Chrome, Brave, Chromium:** open `chrome://extensions`, turn on Developer mode, choose **Load unpacked** and pick `dist/chrome`.
- **Firefox:** open `about:debugging#/runtime/this-firefox`, choose **Load Temporary Add-on** and pick `dist/firefox/manifest.json`. Firefox removes it on restart until it is signed by Mozilla.

## Use

1. Enter your details on the profile page. It opens when you install the extension, and later from the extension's icon.
2. Open a Teletalk application form and choose **Fill this form** at the bottom right.
3. Go through the list of anything that needs checking.

## Privacy

Your details stay in the browser's extension storage, unencrypted. Nothing is sent anywhere except by the form you submit. This repository is public, so never commit a profile backup.

## Develop

Needs [Bun](https://bun.sh), `zip`, and Chrome or Chromium plus Firefox for the browser tests. TypeScript is the only dependency.

| Command | What it does |
| --- | --- |
| `bun run demo` | Opens a browser with a made-up profile and a practice form |
| `bun run build` | Builds both extensions into `dist/` |
| `bun run check` | Type check, unit tests and both browser tests |

To support another site, add a file next to `src/adapters/teletalk.ts`. See [the plan](docs/PLAN.md).
