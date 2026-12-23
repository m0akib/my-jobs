<div align="center">
  <img src="src/icons/128.png" width="80" height="80" alt="">
  <h1>Job Form Autofill</h1>
  <p><strong>Enter your details once. Fill Teletalk job applications in one click.</strong></p>
  <p>
    <a href="https://github.com/m0akib/my-jobs/actions/workflows/build.yml"><img src="https://github.com/m0akib/my-jobs/actions/workflows/build.yml/badge.svg?branch=main" alt="Build status"></a>
    <a href="https://github.com/m0akib/my-jobs/releases/latest"><img src="https://img.shields.io/github/v/release/m0akib/my-jobs" alt="Latest release"></a>
    <a href="LICENSE"><img src="https://img.shields.io/github/license/m0akib/my-jobs" alt="License"></a>
  </p>
  <p><a href="https://github.com/m0akib/my-jobs/releases/latest"><strong>Download</strong></a> · <a href="#install">Install</a> · <a href="#use">Use</a> · <a href="#privacy">Privacy</a> · <a href="CHANGELOG.md">Changelog</a></p>
</div>

![An empty application form is filled in one click, with a list of what to check](docs/images/demo.gif)

Government job applications in Bangladesh often use Teletalk forms (`*.teletalk.com.bd`), which ask for the same details every time. This browser extension remembers them and fills the form for you. It works in Chrome, Brave, Chromium and Firefox.

**You stay in control.** It never types the verification code, ticks the declaration or submits. You check the form and do those yourself.

## What it does

- **Fills the whole form:** personal details, addresses, education and several jobs, in English and Bangla.
- **Shows what to check:** anything it couldn't match is listed, never guessed. What you typed yourself is kept.
- **Checks eligibility:** compares your profile with the form's age, district, education and experience limits.
- **Compares before you submit:** lists every difference between the form and your profile.
- **Prepares your photo and signature:** crops, whitens the background and resizes them.
- **Keeps your documents:** saves the circular and applicant's copy with clear file names.
- **Reminds you:** tracks closing times and fee deadlines.

### Your profile, saved once

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/images/profile-dark.png">
  <img src="docs/images/profile-light.png" alt="Profile page with personal details filled in and every section marked Done">
</picture>

### Every application in one place

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/images/applications-dark.png">
  <img src="docs/images/applications-light.png" alt="An application with its fee deadline, progress steps, and saved circular and applicant's copy">
</picture>

### Know if you can apply before you fill

![A panel listing the age, district and experience limits that the applicant doesn't meet](docs/images/eligibility.png)

<sub>All pictures use a practice form and a made-up applicant.</sub>

## Install

Download the zip for your browser from the [latest release](https://github.com/m0akib/my-jobs/releases/latest) and unzip it into a folder you will keep.

**Chrome, Brave, Chromium**

1. Open `chrome://extensions` and turn on **Developer mode**.
2. Choose **Load unpacked** and pick the unzipped folder.

**Firefox 140 or later**

1. Open `about:debugging#/runtime/this-firefox`.
2. Choose **Load Temporary Add-on** and pick `manifest.json` in the unzipped folder.

Firefox removes the extension when it restarts, because it isn't signed by Mozilla yet.

### Update

1. Save a backup from the profile page.
2. Replace the files in the **same folder**.
3. Choose **Reload** on the extensions page.

If you load a different folder, Chrome treats it as a new extension with an empty profile.

## Use

1. Enter your details on the profile page. It opens when you install the extension, and later from its icon.
2. Open a Teletalk application form and choose **Fill this form** at the bottom right.
3. Go through the list of anything that needs checking.
4. Type the verification code and tick the declaration. The extension then lists any differences from your profile.
5. Submit, then save your User ID when the extension offers to. It also saves the applicant's copy if the page offers it as a PDF.

<details>
<summary><strong>More about each feature</strong></summary>

- **Eligibility:** the circular may have more rules than the form, so read it too.
- **Photo and signature:** saved at 600 × 600 and 300 × 80 pixels, then resized to 300 × 300 or whatever size the upload page states.
- **Documents:** named like `NDR - Assistant Director - Applicant copy - AB12CD34.pdf`. You can add any PDF up to 25 MB yourself.
- **Reminders:** 48 hours and 12 hours before something is due, while the browser is open. The payment time is first set to 72 hours after you save the User ID. Check it against the circular.
- **Extra questions:** answers you choose to remember are used again when another form asks the same question.

</details>

## What has been tested

| Part | Status |
| --- | --- |
| Filling a form | Tested in Chrome on copies of eight real blank forms from four organizations (NDR, BBS, DPHE and CCB), and on a practice form in Chrome and Firefox |
| Circular | Matching tested on the real circular lists of the same four sites, and saving on a practice site |
| Photo upload, User ID and applicant's copy pages | Tested on practice pages only |
| Forms from other organizations | Expected to work, because all eight forms use the same field names |
| Bangladesh Bank eRecruitment and other sites | [Planned](docs/PLAN.md#phases) |

If a form doesn't fill correctly, [open an issue](https://github.com/m0akib/my-jobs/issues/new/choose) without personal details.

## Privacy

- Your details stay in your browser. There is no server and no tracking, and nothing is sent except by the forms you submit.
- They are **not encrypted**. Anyone who can use your browser profile can read them.
- Backups include your ID numbers, pictures and documents. Keep them private.
- **Delete everything** on the profile page removes all of it from the browser.

| Permission | Why |
| --- | --- |
| Teletalk pages | To fill forms and save documents there |
| Storage, unlimited storage | To keep your profile and PDFs |
| Alarms, notifications | For deadline reminders |

## Develop

You need [Bun](https://bun.sh) and `zip`, plus Chrome or Chromium and Firefox for the browser tests. TypeScript is the only dependency.

| Command | What it does |
| --- | --- |
| `bun install` | Installs TypeScript |
| `bun run demo` | Opens a browser with a made-up applicant and a practice form |
| `bun run build` | Builds both extensions into `dist/` |
| `bun run check` | Type check, unit tests and both browser tests |
| `bun run screenshots` | Retakes the pictures on this page (needs `ffmpeg`) |

The website is plain HTML in `site/`. Vercel publishes it from `main`, using `vercel.json`.

See [CONTRIBUTING.md](CONTRIBUTING.md) to help or add a site, and [the plan](docs/PLAN.md) for the design.

## License

[MIT](LICENSE). This is an independent project, not connected to Teletalk Bangladesh Limited or any employer.
