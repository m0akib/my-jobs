# Job Form Autofill

A browser extension that saves your job application details once and fills Teletalk application forms (`*.teletalk.com.bd`) in one click. It also checks whether you are eligible, prepares your photo and signature, and reminds you about deadlines. It works in Chrome, Brave, Chromium and Firefox.

It never types the verification code, ticks the declaration or submits. You check the form and do those yourself.

## Install

Run `bun install && bun run build`, or download a zip from GitHub and unzip it.

- **Chrome, Brave, Chromium:** open `chrome://extensions`, turn on Developer mode, choose **Load unpacked** and pick `dist/chrome`.
- **Firefox:** open `about:debugging#/runtime/this-firefox`, choose **Load Temporary Add-on** and pick `dist/firefox/manifest.json`. Firefox removes it on restart until it is signed by Mozilla.

## Use

1. Enter your details on the profile page. It opens when you install the extension, and later from the extension's icon.
2. Open a Teletalk application form and choose **Fill this form** at the bottom right.
3. Go through the list of anything that needs checking.
4. Tick the declaration. The extension compares the form with your profile and lists any differences.

**Eligibility.** A label above the Fill button compares your profile with the age, district, education and experience limits in the form. The circular may have more rules.

**Photo and signature.** Crop them once on the profile page and make the background white. They are saved at Bangladesh Bank's sizes (600 × 600 and 300 × 80) and resized to 300 × 300 or whatever size an upload page states.

**Documents.** Filling a form saves the circular with the application. After you submit, saving your User ID also saves the unpaid applicant's copy when the page offers it as a PDF. You can add any PDF yourself. Files are named like `NDR - Assistant Director - Applicant copy - AB12CD34.pdf`.

**Applications.** Every form you fill is added to a list with its closing time. Set the status as you go. You get a notification 48 hours and 12 hours before something is due, while the browser is open.

## Update

Save a backup from the profile page first. Then replace the files in the same folder and choose **Reload** on the extensions page. Loading a different folder makes Chrome treat it as a new extension with an empty profile.

## Privacy

Your details stay in the browser's extension storage, unencrypted. Nothing is sent anywhere except by the forms you submit. The extension only runs on Teletalk pages. It also asks for alarms and notifications, for reminders, and for storage space, for your documents. Backups include your documents, pictures and ID numbers. This repository is public, so never commit a profile backup.

## Develop

Needs [Bun](https://bun.sh), `zip`, and Chrome or Chromium plus Firefox for the browser tests. TypeScript is the only dependency.

| Command | What it does |
| --- | --- |
| `bun run demo` | Opens a browser with a made-up profile and a practice form |
| `bun run build` | Builds both extensions into `dist/` |
| `bun run check` | Type check, unit tests and both browser tests |

To support another site, add a file next to `src/adapters/teletalk.ts`. See [the plan](docs/PLAN.md).
