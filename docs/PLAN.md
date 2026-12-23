# Job form autofill extension: plan

A browser extension that stores your job application details once and fills them into Bangladeshi job application forms. Teletalk comes first, then Bangladesh Bank eRecruitment, then other sites.

Status: phase 1 is released, along with an application tracker with saved documents, an eligibility check, a photo and signature tool, and a final check. Phase 2 is next. See the [changelog](../CHANGELOG.md).

## How it works

1. Enter your details once on the extension's profile page. They are saved in the extension.
2. Open any Teletalk application form and click **Fill**.
3. The extension fills the form, highlights what it filled, and lists anything it skipped or could not match.
4. You check the form, type the captcha, tick the declaration and submit.

The extension never solves the captcha, ticks the declaration or submits the form.

## Browsers

| Browser | Build | Install |
| --- | --- | --- |
| Chrome, Brave, Chromium | `chrome` | Unzip, then "Load unpacked" on the extensions page |
| Firefox | `firefox` | Temporary add-on for testing; signed by Mozilla for permanent use |

Both builds share one codebase (TypeScript 7, Manifest V3) with no runtime libraries. Bun installs, bundles and tests. Only the manifest differs.

## What the Teletalk form needs

Based on eight live blank forms from four organisations (NDR, BBS, DPHE and CCB, December 2026). They share the same field names. Posts differ in which sections are active or optional.

- **Fields** have stable names such as `name`, `father_bn`, `ssc_roll` and `gra_institute`.
- **Order matters.** District loads upazila; SSC, HSC and graduation exam load group or subject. The lists are already in the page.
- **Conditional fields** appear only after a choice: GPA, NID, birth registration and passport numbers, spouse name, quota details and "Other" text boxes.
- **Optional sections** (Master's, job experience) are disabled until "If applicable" is ticked. Experience can have several jobs.
- **Paste is blocked** on mobile, village and job description, so values are set directly.
- **Posts differ** in active sections, allowed districts and upazilas, date limits and extra questions.

## Design

```
src/
  profile/    profile schema, profile page, JSON import/export
  core/       fill engine: set value, fire events, verify, report
  adapters/   teletalk (later: erecruitment-bb, generic)
  content/    Fill button and report panel
  popup/      toolbar popup
  applications/  list of applications, deadlines and documents
tests/        practice form and a made-up applicant
```

- **One adapter per site.** The profile and fill engine are shared.
- **Readable values.** The profile stores "Dhaka", not the site's code for it, because codes can differ between sites.
- **No guessing.** An option without a confident match is left empty and reported.
- **Reusable answers.** Answers to extra questions are saved by question text.

## Privacy

- Profile data stays in the browser's extension storage. There is no server and no analytics.
- Extension storage is not encrypted. Anyone with access to the browser profile can read it.
- Permissions are limited to `storage` and `unlimitedStorage` (for documents), `alarms` and `notifications` (for reminders) and `*.teletalk.com.bd`. Later sites are added one at a time.
- The GitHub repository is public. Never commit a real profile or an exported JSON file. Tests use made-up data and a practice form, not saved pages.

## Build and release

Merging to `main` syncs the repository to GitHub, where GitHub Actions runs:

1. **Every push to `main`:** type check, tests, then Chrome and Firefox builds uploaded as zip files.
2. **Version tags:** a GitHub release with both zips attached.
3. **Later:** Firefox signing, which needs Mozilla API keys stored as GitHub Actions secrets.

## Phases

1. **Teletalk:** profile page, all sections of the form above, several jobs, report panel, tests, both builds and the GitHub Actions workflow.
2. **More Teletalk forms:** four organisations are checked. Still to do: sections such as JSC, MPhil and PhD, once a form that uses them is open. Confirm the photo upload and User ID pages, which are built from guesses until a real one has been seen.
3. **Bangladesh Bank eRecruitment:** a new adapter, after inspecting its form.
4. **Other sites:** match fields by label, with a preview before filling.

Phase 1 is done when a fake profile fills the saved form correctly in automated tests, and a real form fills correctly in Chromium and Firefox.
