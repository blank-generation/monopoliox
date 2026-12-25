// Plays a short game on two simulated phones. Run: npm run build && npm run preview, then
// node scripts/e2e.mjs http://localhost:4173 [folder for screenshots]
import assert from 'node:assert/strict';
import { chromium, devices } from 'playwright';

const [base = 'http://localhost:4173', shots] = process.argv.slice(2);
const browser = await chromium.launch({ channel: 'chrome' });
const problems = [];

async function phone(name, options = {}) {
  const context = await browser.newContext({ ...devices['iPhone 13'], defaultBrowserType: undefined, ...options });
  const page = await context.newPage();
  page.setDefaultTimeout(8000);
  page.on('pageerror', (e) => problems.push(`${name}: ${e}`));
  page.on('console', (m) => m.type() === 'error' && !/ERR_INTERNET_DISCONNECTED/.test(m.text()) && problems.push(`${name}: ${m.text()}`));
  return { context, page };
}
const shot = async (page, name) => {
  const wide = await page.evaluate(() => document.documentElement.scrollWidth > innerWidth);
  assert(!wide, `${name} scrolls sideways`);
  await page.waitForTimeout(700);
  if (shots) await page.screenshot({ path: `${shots}/${name}.png` });
};
const balance = (page, amount) => page.getByText(`Balance ${amount}`, { exact: true }).waitFor({ state: 'attached' });
const pick = async (page, group, label) => {
  await page.getByRole('button', { name: group, exact: true }).click();
  await page.locator('.piece', { hasText: label }).click();
  assert(await page.getByRole('radio', { name: label }).isChecked());
};
const type = async (page, digits) => { for (const d of digits) await page.getByRole('button', { name: d, exact: true }).click(); };

const { page: ana } = await phone('ana');
const { page: ben, context: benPhone } = await phone('ben', { colorScheme: 'dark' });

await ana.goto(base);
await shot(ana, '1-home');
const help = async (page, button, name) => {
  await page.getByRole('button', { name: button }).click();
  await page.getByRole('dialog', { name: 'How it works' }).waitFor();
  await shot(page, name);
  await page.getByRole('button', { name: 'Close' }).click();
  await page.getByRole('dialog').waitFor({ state: 'detached' });
};
await help(ana, 'How it works', '1b-help');
await ana.getByRole('button', { name: 'Start a game' }).click();
await ana.getByLabel('Your name').fill('Ana');
await ana.getByRole('button', { name: 'Surprise me' }).click();
await pick(ana, 'Animals', 'Fox');
await shot(ana, '2-new');
await ana.getByRole('button', { name: 'Start game' }).click();
await balance(ana, '1,500');
const code = new URL(ana.url()).pathname.slice(1);
await ana.getByRole('button', { name: 'Show the invite code' }).click();
await ana.locator('.qr svg').waitFor();
await shot(ana, '3-invite');
await ana.getByRole('button', { name: 'Close' }).click();

await ben.goto(base);
await ben.getByLabel('Join with a code').fill(code.toLowerCase());
await ben.getByRole('button', { name: 'Join game' }).click();
await ben.getByText('With Ana').waitFor();
await ben.getByRole('button', { name: 'Animals' }).click();
assert(await ben.getByRole('radio', { name: 'Fox, taken' }).isDisabled(), 'a taken piece can be picked');
await ben.getByLabel('Your name').fill('Ben');
await help(ben, 'See how it works', '2c-help-dark');
assert.equal(await ben.getByLabel('Your name').inputValue(), 'Ben', 'help lost the form');
await pick(ben, 'Water', 'Whale');
await shot(ben, '2b-join-dark');
await ben.getByRole('button', { name: 'Join game' }).click();
await balance(ben, '1,500');

// Pay another player.
await ana.getByRole('button', { name: /Ben/ }).click();
await type(ana, '250');
await ana.getByPlaceholder('What for?').fill('Rent');
await shot(ana, '4-pay');
await ana.getByRole('button', { name: 'Pay 250' }).click();
await balance(ana, '1,250');
await balance(ben, '1,750');
await shot(ben, '5-received');

// Ask the bank, and get approval.
await ben.getByRole('button', { name: 'Get money from the bank' }).click();
await type(ben, '200');
await ben.getByRole('button', { name: 'Ask for 200' }).click();
await ben.getByText('Waiting for Ana').waitFor();
await ana.getByRole('button', { name: /^Bank/ }).click();
await ana.getByRole('button', { name: 'Approve', exact: true }).waitFor();
await shot(ana, '6-bank');
await ana.getByRole('button', { name: 'Approve', exact: true }).click();
await balance(ben, '1,950');

// Auto-approve pays right away.
await ana.getByRole('switch').click();
await ben.getByText('now pay out right away').waitFor();
await ben.getByRole('button', { name: 'Get money from the bank' }).click();
await type(ben, '50');
await ben.getByRole('button', { name: 'Take 50' }).click();
await balance(ben, '2,000');

// The banker undoes it.
await ana.getByRole('button', { name: 'History' }).click();
await ana.getByRole('button', { name: /Undo: Ben took from the bank 50/ }).click();
await ana.getByRole('button', { name: 'Undo this payment' }).click();
await balance(ben, '1,950');
await shot(ana, '7-history');

// Ben loses signal, misses a payment, and catches up.
await benPhone.setOffline(true);
await ben.getByText('Reconnecting…').first().waitFor();
await ana.getByRole('button', { name: 'Wallet' }).click();
await ana.getByRole('button', { name: /Ben/ }).click();
await type(ana, '50');
await ana.getByRole('button', { name: 'Pay 50' }).click();
await balance(ana, '1,200');
await benPhone.setOffline(false);
await balance(ben, '2,000');

// Reloading keeps Ben in his seat; handing over the bank moves the tab.
await ben.reload();
await balance(ben, '2,000');
await ana.getByRole('button', { name: /^Bank/ }).click();
await ana.getByRole('button', { name: 'Hand over the bank' }).click();
await ana.getByRole('dialog').getByRole('button', { name: /Ben/ }).click();
await ben.getByRole('navigation').getByRole('button', { name: /^Bank/ }).click();
await ben.getByText('All settled').waitFor();
await shot(ben, '8-bank-dark');
await ana.getByText('Ben is the banker now').waitFor();
assert.equal(await ana.getByRole('navigation').getByRole('button', { name: /^Bank/ }).count(), 0);

// On a big screen everything sits in one centred column.
const desk = { width: 1440, height: 850 };
await ben.setViewportSize(desk);
const nav = await ben.getByRole('navigation').getByRole('button').first().boundingBox();
assert.equal(Math.round(nav.x), (desk.width - 560) / 2);
await shot(ben, '8b-desktop-bank');
const { page: big } = await phone('desktop', { ...devices['Desktop Chrome'], viewport: desk });
await big.goto(base);
await shot(big, '8c-desktop-home');
await big.goto(`${base}/new`);
await shot(big, '8d-desktop-new');
await ben.setViewportSize({ width: 390, height: 664 });

// The private link moves Ben to a second phone.
await ben.getByRole('button', { name: /Invite players/ }).click();
await ben.getByRole('button', { name: 'Move to another phone' }).click();
const seat = await ben.evaluate((c) => { const s = JSON.parse(localStorage['monopoliox:sessions'])[c]; return `/${c}#${s.playerId}.${s.secret}`; }, code);
const { page: small } = await phone('small', { viewport: { width: 320, height: 568 } });
await small.goto(base + seat);
await balance(small, '2,000');
await help(small, 'Help', '9b-help-small');
await shot(small, '9c-small-wallet');
assert(!small.url().includes('#'), 'the key stays in the address bar');
await small.getByRole('button', { name: /Ana/ }).click();
await shot(small, '9-small-pay');

// Installing is offered only where it can work.
await ana.goto(base);
await ana.getByText('Install the app').click();
await ana.getByText('Add to Home Screen').waitFor();
await shot(ana, '10-install-iphone');
const { page: droid, context: droidPhone } = await phone('droid', devices['Pixel 7']);
await droid.goto(base);
const cdp = await droidPhone.newCDPSession(droid);
const { installabilityErrors } = await cdp.send('Page.getInstallabilityErrors');
assert.deepEqual(installabilityErrors.filter((e) => e.errorId !== 'in-incognito'), []);
// Test browsers never send the real event, so send a stand-in.
const offer = () => droid.evaluate(() => {
  const e = new Event('beforeinstallprompt', { cancelable: true });
  e.prompt = async () => { window.asked = true; };
  window.dispatchEvent(e);
});
assert.equal(await droid.getByText('Install the app').count(), 0, 'offered before the browser allows it');
await offer();
await droid.getByRole('button', { name: 'Install the app' }).waitFor();
await shot(droid, '11-install-android');
await droid.getByRole('button', { name: 'Install the app' }).click();
assert(await droid.evaluate(() => window.asked), 'the browser was not asked');
assert.equal(await droid.getByText('Install the app').count(), 0, 'still offered after asking');
await offer();
await droid.evaluate(() => window.dispatchEvent(new Event('appinstalled')));
await droid.getByText('Install the app').waitFor({ state: 'detached' });

// A file that is briefly missing after a publish must not be saved, and the app must recover.
await droid.evaluate(() => navigator.serviceWorker.ready);
await droid.reload();
const saved = await droid.evaluate(async () => {
  await (await fetch('/assets/missing.js')).text();
  const script = document.querySelector('script[type=module]').src;
  await (await fetch(script)).text();
  return { missing: !!(await caches.match('/assets/missing.js')), script: !!(await caches.match(script)) };
});
assert.deepEqual(saved, { missing: false, script: true });
const fresh = await (await browser.newContext({ serviceWorkers: 'block' })).newPage();
let blocked = 0;
await fresh.route('**/assets/*.js', (route) => (blocked++ ? route.continue() : route.fulfill({ contentType: 'text/html', body: '<p>home</p>' })));
await fresh.goto(base);
await fresh.getByLabel('Join with a code').waitFor({ timeout: 8000 });

await browser.close();
assert.deepEqual(problems, []);
console.log('All steps passed');
