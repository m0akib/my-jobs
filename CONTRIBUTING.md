# Contributing

Bug reports, reports about other Teletalk forms, and pull requests are welcome.

## Keep personal data out

This repository is public. Never post your profile backup, User ID, password, ID numbers, photo or signature. Hide them in screenshots. Don't commit saved copies of real application pages.

## Set up

You need [Bun](https://bun.sh), `zip`, Chrome or Chromium, and Firefox.

```sh
bun install
bun run demo    # opens a browser with a made-up applicant and a practice form
bun run check   # type check, unit tests, and browser tests in Chrome and Firefox
```

Run `bun run check` before you open a pull request. After changing how something looks, run `bun run screenshots` to refresh the README pictures. It needs `ffmpeg`.

## Rules for changes

- The extension never solves the verification code, ticks the declaration or submits a form.
- It never guesses. A value without a confident match is left empty and listed for the person to check.
- Nothing is sent to a server.
- No runtime libraries. TypeScript is the only development dependency.
- New permissions need a clear reason, explained in the README.

## Support another site

1. Add an adapter next to `src/adapters/teletalk.ts`. The profile and the code in `src/core/` are shared.
2. Add the site's address to `content_scripts` in `scripts/build.ts`.
3. Add a practice form with made-up data to `tests/form.ts`, and test it in `tests/browser.ts`.
