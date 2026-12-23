/** Opens a real browser with the extension, a made-up profile and a practice form. Close the browser to stop. */
import { HOST, launch, type BrowserName } from './driver.ts';
import { respond } from './form.ts';
import { enter } from './person.ts';

const server = Bun.serve({ port: 0, hostname: '127.0.0.1', fetch: respond });
const browser = await launch((process.argv[2] ?? 'chrome') as BrowserName, false);
await enter(await browser.open(`${browser.extension}/page.html`));
await browser.open(`http://${HOST}:${server.port}/application.php`);
console.log('Choose "Fill this form" at the bottom right. Close the browser to stop.');
await browser.exited;
await server.stop(true);
