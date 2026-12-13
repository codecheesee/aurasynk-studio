const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const path = require('node:path');
const { chromium } = require('playwright');

const base = process.env.LIVE_SITE || 'http://127.0.0.1:4173/aurasynk-studio/';
const evidence = path.join(process.env.RUNNER_TEMP, 'trial-screenshots');
const looks = ['concert', 'chill', 'neon', 'natural'];

function recordErrors(page) {
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  page.on('console', entry => {
    if (entry.type() === 'error') errors.push(entry.text());
  });
  page.on('response', response => {
    if (response.status() >= 400) errors.push(`${response.status()} ${response.url()}`);
  });
  page.on('requestfailed', request => {
    const reason = request.failure()?.errorText;
    if (reason !== 'net::ERR_ABORTED') errors.push(`${reason} ${request.url()}`);
  });
  return errors;
}

async function checkLayout(page) {
  assert(await page.locator('h1').isVisible(), 'Page heading must be visible');
  assert(
    await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth),
    'Page must fit the viewport horizontally'
  );
  await page.evaluate(() => document.fonts.ready);
}

async function checkDownload(page, look) {
  const name = `${look}.aurasynk.json`;
  const expected = JSON.parse(await fs.readFile(path.join(__dirname, '../../presets', name), 'utf8'));
  const link = page.locator(`a[download][href$="/${name}"]`);
  const [download] = await Promise.all([page.waitForEvent('download'), link.click()]);
  assert.equal(download.suggestedFilename(), name);
  const received = await fs.readFile(await download.path(), 'utf8');
  assert(Buffer.byteLength(received) <= 16384);
  assert.deepEqual(JSON.parse(received), expected);
  assert.equal(expected.look_id, look);
}

async function checkSite(browser, width, height) {
  const mobile = width < 600;
  const page = await browser.newPage({
    viewport: { width, height },
    isMobile: mobile,
    hasTouch: mobile,
  });
  const errors = recordErrors(page);
  try {
    assert.equal((await page.goto(base)).status(), 200);
    assert.match(await page.title(), /AuraSynk/i);
    await checkLayout(page);
    await page.locator('#studio img').scrollIntoViewIfNeeded();
    await page.waitForFunction(() => Array.from(document.images).every(image => image.complete && image.naturalWidth > 0));
    await page.evaluate(() => window.scrollTo({ top: 0, behavior: 'instant' }));
    await page.screenshot({ path: path.join(evidence, `room-${width}.png`), fullPage: true });

    const trialBtn = page.locator('#download-trial');
    assert(await trialBtn.isVisible(), 'Trial download CTA must be visible');
    const href = await trialBtn.getAttribute('href');
    assert(href && href.endsWith('AuraSynk-2.2.0-beta-Setup.exe'), 'Trial Studio download must link to Studio Installer (.exe)');
    const guideHref = await page.locator('#hero-guide-link').getAttribute('href');
    assert(guideHref && guideHref.endsWith('guide.html'), 'Hero secondary CTA must link to Setup Guide');

    assert.equal(await page.locator('#trial-steps .trial-step').count(), 3);
    assert.equal(await page.locator('#pricing .price-card').count(), 2);
    assert(await page.locator("#promoVideo").evaluate(video => video.paused), "The product film must wait for the visitor");
    assert(await page.locator(".proof-image").evaluate(image => image.naturalWidth > 0), "The homepage must show the real app preview");

    for (const look of looks) {
      await checkDownload(page, look);
    }

    const question = page.locator('#faq details').first();
    await question.locator('summary').click();
    assert(await question.locator('p').isVisible());

    await page.locator('header nav a[href$="guide.html"]').click();
    assert.equal(page.url(), new URL('guide.html', base).href);
    await checkLayout(page);
    assert(await page.locator('#windows h2').isVisible());
    assert(await page.locator('#fixtures').isVisible());
    assert(await page.locator('#upgrade').isVisible());
    await page.screenshot({ path: path.join(evidence, `guide-${width}.png`), fullPage: true });
    assert.equal((await page.goto(new URL('terms.html', base).href)).status(), 200);
    await checkLayout(page);
    assert(await page.locator('#safety h2').isVisible());
    assert(await page.locator('#multi-pc h2').isVisible());
    assert.deepEqual(errors, [], `Console or asset errors at ${width}px`);
    console.log(`Passed ${width}px: 3-hour trial hero, pricing, four preset downloads, FAQ and QR setup guide.`);
  } catch (error) {
    await page.screenshot({ path: path.join(evidence, `failure-${width}.png`) }).catch(() => {});
    throw error;
  } finally {
    await page.close();
  }
}

async function main() {
  await fs.mkdir(evidence, { recursive: true });
  const browser = await chromium.launch({ channel: process.env.TRIAL_CHROME_CHANNEL });
  try {
    for (const [width, height] of [[1440, 900], [390, 844], [320, 740]]) {
      await checkSite(browser, width, height);
    }
    const page = await browser.newPage({ javaScriptEnabled: false });
    const errors = recordErrors(page);
    await page.goto(base);
    assert(await page.locator('h1').isVisible());
    assert.equal(await page.locator('a[download]').count(), 4);
    await checkDownload(page, 'chill');
    await page.locator('#faq summary').first().click();
    assert(await page.locator('#faq details[open] p').first().isVisible());
    await page.locator('header nav a[href$="guide.html"]').click();
    assert(await page.locator('#fixtures h2').isVisible());
    assert.deepEqual(errors, []);
    console.log('Passed without JavaScript: 3-hour trial funnel, recipes, FAQ and setup guide.');
  } finally {
    await browser.close();
  }
}

main().catch(error => { console.error(error); process.exitCode = 1; });
