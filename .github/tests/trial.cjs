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
  assert(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth),
    'Page must fit the viewport horizontally');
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
  return expected.label;
}

async function checkTrial(browser, width, height) {
  const mobile = width < 600;
  const page = await browser.newPage({
    viewport: { width, height }, isMobile: mobile, hasTouch: mobile,
    reducedMotion: mobile ? 'reduce' : 'no-preference'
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

    const hero = page.locator('#hero-play');
    await page.waitForFunction(() => !document.querySelector('#hero-play').disabled);
    await hero.focus();
    await page.keyboard.press('Enter');
    await page.waitForFunction(() => {
      const audio = document.querySelector('#demo-audio');
      return !audio.paused && audio.currentTime > 0.25 && Math.abs(audio.duration - 12) < 0.25;
    });
    const wash = page.locator('.room-wash');
    if (mobile) {
      assert.equal(await wash.isVisible(), false, 'Reduced motion must suppress room wash animation');
    } else {
      const start = await wash.evaluate(element => getComputedStyle(element).backgroundColor);
      await page.waitForFunction(color => getComputedStyle(document.querySelector('.room-wash')).backgroundColor !== color, start);
    }
    const sound = page.locator('#sound');
    await sound.click();
    assert(await page.locator('#demo-audio').evaluate(audio => audio.muted));
    await sound.click();
    assert.equal(await page.locator('#demo-audio').evaluate(audio => audio.muted), false);
    await page.locator('#player-play').focus();
    await page.keyboard.press('Space');
    await page.waitForFunction(() => document.querySelector('#demo-audio').paused);

    const scrub = page.locator('#scrub');
    await scrub.press('Home');
    await page.waitForFunction(() => {
      const audio = document.querySelector('#demo-audio');
      return !audio.seeking && audio.currentTime < 0.05 && document.querySelector('#scrub').valueAsNumber === 0;
    }, undefined, { timeout: 8000 });
    for (const key of ['ArrowRight', 'ArrowRight', 'ArrowLeft']) {
      const before = Number(await scrub.inputValue());
      await scrub.press(key);
      await page.waitForFunction(({ before, direction }) => {
        const audio = document.querySelector('#demo-audio');
        const position = document.querySelector('#scrub').valueAsNumber;
        return audio.paused && !audio.seeking && (position - before) * direction > 0.01
          && Math.abs(audio.currentTime - position) < 0.05;
      }, { before, direction: key === 'ArrowRight' ? 1 : -1 }, { timeout: 8000 });
    }
    const pausedPosition = await page.locator('#demo-audio').evaluate(audio => audio.currentTime);
    await page.locator('#track-look').selectOption('neon');
    assert.equal(await page.locator('#track-title').innerText(), 'Cyber Arcade Run');
    assert(await page.locator('#demo-audio').evaluate((audio, position) =>
      audio.paused && Math.abs(audio.currentTime - position) < 0.05, pausedPosition));
    for (const look of looks) {
      const button = page.locator(`button[data-look="${look}"]`);
      await button.click();
      assert.equal(await button.getAttribute('aria-pressed'), 'true');
      assert.equal(await page.locator('button[data-look][aria-pressed=true]').count(), 1);
      assert.equal(new URL(page.url()).searchParams.get('look'), look);
      const label = await checkDownload(page, look);
      assert.equal(await page.locator('#track-title').innerText(), label);
    }
    await page.reload();
    assert.equal(await page.locator('button[data-look=natural]').getAttribute('aria-pressed'), 'true');
    assert(await page.locator('#demo-audio').evaluate(audio => audio.paused), 'Shared links should open quietly');
    const question = page.locator('#faq details').first();
    await question.locator('summary').click();
    assert(await question.locator('p').isVisible());
    await page.locator('header nav a[href$="guide.html"]').click();
    assert.equal(page.url(), new URL('guide.html', base).href);
    await checkLayout(page);
    assert(await page.locator('#windows h2').isVisible());
    assert(await page.locator('#library').isVisible());
    await page.screenshot({ path: path.join(evidence, `guide-${width}.png`), fullPage: true });
    assert.deepEqual(errors, [], `Console or asset errors at ${width}px`);
    console.log(`Passed ${width}px: playback, keyboard pause and seek, mute, four downloads, FAQ and Windows guide.`);
  } catch (error) {
    const media = await page.locator('#demo-audio').evaluate(audio => ({
      currentTime: audio.currentTime, scrub: document.querySelector('#scrub').valueAsNumber,
      seeking: audio.seeking, paused: audio.paused, readyState: audio.readyState,
      seekable: Array.from({ length: audio.seekable.length }, (_, i) => [audio.seekable.start(i), audio.seekable.end(i)])
    }), undefined, { timeout: 1000 }).catch(() => null);
    if (media) console.error('Playback state', media);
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
      await checkTrial(browser, width, height);
    }
    const page = await browser.newPage({ javaScriptEnabled: false });
    const errors = recordErrors(page);
    await page.goto(base);
    assert(await page.locator('h1').isVisible());
    assert(await page.locator('noscript').getByText(/JavaScript/i).isVisible());
    assert.equal(await page.locator('a[download]').count(), 4);
    assert(await page.locator('#hero-play').isDisabled());
    await checkDownload(page, 'chill');
    await page.locator('#faq summary').first().click();
    assert(await page.locator('#faq details[open] p').first().isVisible());
    await page.locator('header nav a[href$="guide.html"]').click();
    assert(await page.locator('#windows h2').isVisible());
    assert.deepEqual(errors, []);
    console.log('Passed without JavaScript: core copy, recipes, native FAQ and setup guide.');
  } finally {
    await browser.close();
  }
}

main().catch(error => { console.error(error); process.exitCode = 1; });
