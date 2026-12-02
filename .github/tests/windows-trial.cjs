const assert = require('node:assert/strict');
const { execFileSync, spawn } = require('node:child_process');
const fs = require('node:fs/promises');
const net = require('node:net');
const path = require('node:path');
const { setTimeout: delay } = require('node:timers/promises');
const { chromium } = require('playwright');

async function waitFor(check, description, timeout = 30000) {
  const deadline = Date.now() + timeout;
  while (Date.now() < deadline) {
    if (await check()) return;
    await delay(250);
  }
  throw Error(`Timed out waiting for ${description}`);
}

async function freePort() {
  const server = net.createServer();
  await new Promise((resolve, reject) => server.on('error', reject).listen(0, '127.0.0.1', resolve));
  const port = server.address().port;
  await new Promise(resolve => server.close(resolve));
  return port;
}

function desktopEnv(profile, port) {
  const env = {};
  for (const name of [
    'SystemRoot', 'SystemDrive', 'WINDIR', 'ProgramFiles', 'ProgramFiles(x86)', 'ProgramW6432', 'ProgramData',
    'CommonProgramFiles', 'CommonProgramFiles(x86)', 'CommonProgramW6432', 'ComSpec', 'USERNAME', 'USERPROFILE',
    'USERDOMAIN', 'HOMEDRIVE', 'HOMEPATH', 'PUBLIC', 'OS', 'NUMBER_OF_PROCESSORS', 'PROCESSOR_ARCHITECTURE'
  ]) {
    if (process.env[name]) env[name] = process.env[name];
  }
  return Object.assign(env, {
    LOCALAPPDATA: profile, APPDATA: profile, TEMP: profile, TMP: profile,
    AURA_SETTINGS_PATH: path.join(profile, 'settings.json'), HTTP_PORT: String(port), HTTP_HOST: '127.0.0.1',
    PATH: path.join(env.SystemRoot, 'System32'), NO_PROXY: '127.0.0.1,localhost',
    HTTP_PROXY: 'http://127.0.0.1:9', HTTPS_PROXY: 'http://127.0.0.1:9',
    WEBVIEW2_USER_DATA_FOLDER: path.join(profile, 'Edge'),
    WEBVIEW2_ADDITIONAL_BROWSER_ARGUMENTS: '--disable-background-networking --proxy-server=127.0.0.1:9 --proxy-bypass-list=localhost;127.0.0.1'
  });
}

async function main() {
  const exe = process.env.BETA_EXE;
  const profile = await fs.mkdtemp(path.join(process.env.RUNNER_TEMP, 'beta-profile-'));
  const shots = path.join(process.env.RUNNER_TEMP, 'beta-screenshots');
  const preset = path.resolve(__dirname, '../../presets/neon.aurasynk.json');
  const recipe = JSON.parse(await fs.readFile(preset, 'utf8'));
  const log = path.join(profile, 'AuraSynk/logs/aura.log');
  const port = await freePort();
  const base = `http://127.0.0.1:${port}`;
  const browser = await chromium.launch();
  let proc;
  let page;
  const errors = [];

  async function launchStudio() {
    const previousLog = await fs.readFile(log, 'utf8').catch(() => '');
    proc = spawn(exe, [], { cwd: profile, env: desktopEnv(profile, port), windowsHide: true, stdio: 'ignore' });
    await waitFor(async () => {
      assert.equal(proc.exitCode, null, 'The beta closed before native WebView2 was ready');
      const current = await fs.readFile(log, 'utf8').catch(() => '');
      return current.slice(previousLog.length).includes('DOM content successfully loaded');
    }, 'the native WebView2 studio to load', 90000);
    const sockets = execFileSync('netstat.exe', ['-ano', '-p', 'TCP'], { encoding: 'utf8' });
    assert(sockets.split(/\r?\n/).some(line => {
      const row = line.trim().split(/\s+/);
      return row[1] === `127.0.0.1:${port}` && row[2] === '0.0.0.0:0' && row.at(-1) === String(proc.pid);
    }), 'The verified executable must own the loopback listener');
    const state = await fetch(base + '/api/studio_state').then(response => response.json());
    assert.equal(state.version, '2.2.0-beta.1');
    assert.deepEqual(state.devices, []);
    assert.equal(state.preferences.ai_choreography_enabled, false);
    assert.equal(state.preferences.song_context_enabled, false);
    page = await browser.newPage({ viewport: { width: 1280, height: 900 } });
    page.on('pageerror', error => errors.push(error.message));
    await page.goto(base, { waitUntil: 'domcontentloaded' });
    if (!state.preferences.onboarding_complete) await page.locator('#skipSetup').click();
    await page.locator('button[data-page="looks"]').click();
    await page.waitForFunction(() => !document.getElementById('saveMomentBtn').disabled);
  }

  async function exitStudio() {
    await page.close();
    page = null;
    await fetch(base + '/api/window/action', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action: 'exit' }), signal: AbortSignal.timeout(5000)
    }).catch(() => {}); // The native exit may close the HTTP connection before its reply.
    await waitFor(() => proc.exitCode !== null || proc.signalCode !== null, 'graceful desktop exit');
    assert.equal(proc.exitCode, 0);
    proc = null;
  }

  try {
    await fs.mkdir(shots, { recursive: true });
    await launchStudio();
    assert(await page.locator('#savedMomentPicker').isDisabled(), 'A fresh profile starts with an empty library');
    const [chooser] = await Promise.all([page.waitForEvent('filechooser'), page.locator('#importMomentBtn').press('Enter')]);
    await chooser.setFiles(preset);
    await page.locator('#momentsNotice').filter({ hasText: `Imported “${recipe.label}”` }).waitFor();
    await page.locator('#simPlayBtn').press('Space');
    await page.waitForFunction(() => Number(document.getElementById('simTimeline').value) > 0.2);
    await page.locator('#simPlayBtn').press('Space');
    await page.locator('#saveMomentBtn').click();
    await page.locator('#momentsNotice').filter({ hasText: `Saved “${recipe.label}”` }).waitFor();
    assert.equal(await page.locator('#savedMomentPicker').inputValue(), recipe.checksum);
    await exitStudio();

    await launchStudio();
    await page.locator('#savedMomentPicker').selectOption(recipe.checksum);
    await page.locator('#openSavedMoment').click();
    await page.locator('#momentsNotice').filter({ hasText: `Opened “${recipe.label}”` }).waitFor();
    assert.equal(await page.locator('#momentDraftName').inputValue(), recipe.label);
    await page.locator('#momentsStage').scrollIntoViewIfNeeded();
    await page.screenshot({ path: path.join(shots, 'studio.png') });
    const [download] = await Promise.all([page.waitForEvent('download'), page.locator('#exportMomentBtn').click()]);
    assert.match(download.suggestedFilename(), /\.aurasynk\.json$/);
    assert.deepEqual(JSON.parse(await fs.readFile(await download.path(), 'utf8')), recipe);
    page.once('dialog', dialog => dialog.accept());
    await page.locator('#removeSavedMoment').click();
    await page.locator('#momentsNotice').filter({ hasText: 'Moment removed' }).waitFor();
    assert(await page.locator('#savedMomentPicker').isDisabled());
    assert.deepEqual((await fetch(base + '/api/moments/library').then(response => response.json())).recipes, []);
    await exitStudio();
    assert.deepEqual(errors, []);
    console.log('Passed native startup, fixture-free profile, import, playback, save, cold restart, recall, export, removal and exit.');
  } catch (error) {
    if (page) await page.screenshot({ path: path.join(shots, 'failure.png') }).catch(() => {});
    throw error;
  } finally {
    if (proc && proc.exitCode === null) proc.kill();
    await browser.close();
  }
}

main().catch(error => { console.error(error); process.exitCode = 1; });
