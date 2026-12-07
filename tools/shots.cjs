// Visual shots in keyboard mode: monster line-up + a spell mid-flight + phone viewport
const { chromium } = require('playwright-core');
(async () => {
  const dir = process.argv[2] || 'shots';
  const b = await chromium.launch({ executablePath: process.env.HOME + '/.cache/ms-playwright/chromium-1254/chrome-linux64/chrome',
    args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--no-sandbox'] });
  async function page(vp, extra) {
    const p = await b.newPage(vp);
    p.on('pageerror', e => console.log('PAGEERROR', e.message));
    p.on('console', m => { if (m.type() === 'error' || m.type() === 'warning') console.log(m.type(), m.text()); });
    await p.goto('http://127.0.0.1:8777/game/?nocam=1&debug=1' + (extra || ''));
    await p.waitForTimeout(1200);
    return p;
  }
  // 1. line-up of all monsters
  let p = await page({ viewport: { width: 1920, height: 1080 } });
  await p.keyboard.press('Enter');
  await p.evaluate(() => {
    window.GAME_PAUSE = true; game.wave = 99; game.queue = []; // stop wave logic from spawning
    const types = ['bat', 'imp', 'boss', 'brute', 'ghost'];
    types.forEach((t, i) => { const m = World.spawn(t, 1); m.spawnT = 0; m.g.scale.setScalar(m.targetScale); m.g.position.set((i - 2) * 2.6, m.fly || 0, t === 'boss' ? -13 : -8.5); m.lane = (i - 2) * 0.5; m.speed = 0; });
    for (let i = 0; i < 20; i++) World.update(1 / 60, game);
    [5, 7, 2].forEach(s => game.seal(s));
  });
  await p.evaluate(() => { for (let i = 0; i < 18; i++) World.update(1 / 60, game); });
  await p.screenshot({ path: dir + '/figures.png' });
  // 2. water dragon + thunder mid-flight
  await p.evaluate(() => { game.cast('water'); for (let i = 0; i < 26; i++) World.update(1 / 60, game); game.cast('thunder'); for (let i = 0; i < 4; i++) World.update(1 / 60, game); });
  await p.screenshot({ path: dir + '/spells.png' });
  await p.evaluate(() => { game.chakra = 100; game.cast('ult'); for (let i = 0; i < 95; i++) World.update(1 / 60, game); document.getElementById('flash').style.opacity = 0; document.getElementById('castName').classList.remove('show'); });
  await p.screenshot({ path: dir + '/ult.png' });
  await p.close();
  // 2b. desktop play with seal progress
  p = await page({ viewport: { width: 1920, height: 1080 } });
  await p.keyboard.press('Enter');
  await p.evaluate(() => { window.GAME_PAUSE = true; game.step(60 * 8); [4, 1].forEach(s => game.seal(s)); game.step(20); });
  await p.waitForTimeout(600);
  await p.screenshot({ path: dir + '/desk-play.png' });
  await p.evaluate(() => { game.seal(5); game.step(5); });
  await p.click('#ju-wind'); await p.waitForTimeout(400);
  await p.screenshot({ path: dir + '/desk-pin.png' });
  await p.close();
  // 3. guide
  p = await page({ viewport: { width: 1920, height: 1080 } });
  await p.click('#guideBtn'); await p.waitForTimeout(600);
  await p.screenshot({ path: dir + '/guide.png' });
  await p.close();
  // 4. phone landscape + portrait during play
  for (const [name, vp] of [['phone-land', { width: 844, height: 390 }], ['phone-port', { width: 390, height: 844 }]]) {
    p = await page({ viewport: vp, isMobile: true, hasTouch: true, deviceScaleFactor: 2 });
    await p.screenshot({ path: `${dir}/${name}-title.png` });
    await p.keyboard.press('Enter');
    await p.evaluate(() => { window.GAME_PAUSE = true; game.step(60 * 9); [4, 1].forEach(s => game.seal(s)); game.step(30); });
    await p.waitForTimeout(500);
    await p.screenshot({ path: `${dir}/${name}.png` });
    await p.close();
  }
  await b.close();
})();
