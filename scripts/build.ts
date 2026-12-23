import { $ } from 'bun';
import { version } from '../package.json';

const base = {
  manifest_version: 3,
  name: 'Job Form Autofill',
  description: 'Fills Teletalk job application forms from details you save once, and tracks your deadlines.',
  version,
  icons: { 16: 'icons/16.png', 48: 'icons/48.png', 128: 'icons/128.png' },
  action: { default_popup: 'popup.html', default_title: 'Job Form Autofill' },
  options_ui: { page: 'page.html', open_in_tab: true },
  permissions: ['storage', 'alarms', 'notifications', 'unlimitedStorage'],
  content_scripts: [{ matches: ['*://*.teletalk.com.bd/*'], js: ['content.js'] }],
};
const manifests = {
  chrome: { ...base, minimum_chrome_version: '123', background: { service_worker: 'background.js' } },
  firefox: {
    ...base,
    background: { scripts: ['background.js'] },
    browser_specific_settings: {
      gecko: { id: 'job-form-autofill@m0akib', strict_min_version: '140.0', data_collection_permissions: { required: ['none'] } },
    },
  },
};

await $`rm -rf dist`;
for (const [browser, manifest] of Object.entries(manifests)) {
  const out = `dist/${browser}`;
  const pages = await Bun.build({ entrypoints: ['src/profile/page.ts', 'src/popup/popup.ts', 'src/applications/applications.ts'], outdir: out, naming: '[name].[ext]', target: 'browser' });
  // These run as classic scripts, so they can't be ES modules.
  const scripts = await Bun.build({ entrypoints: ['src/content/content.ts', 'src/background.ts'], outdir: out, naming: '[name].[ext]', target: 'browser', format: 'iife' });
  if (!pages.success || !scripts.success) throw new Error('Build failed');
  await $`mkdir -p ${out}/icons && cp LICENSE ${out}/ && cp src/icons/*.png ${out}/icons/ && cp src/ui.css src/profile/page.html src/profile/page.css src/popup/popup.html src/applications/applications.html src/applications/applications.css ${out}/`;
  await Bun.write(`${out}/manifest.json`, JSON.stringify(manifest, null, 2));
  await $`cd ${out} && zip -qr ../job-form-autofill-${browser}-${version}.zip .`;
}
console.log(`Built ${Object.keys(manifests).join(' and ')} ${version}`);
