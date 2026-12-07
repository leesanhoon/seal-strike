// Camera end-to-end test: fake webcam (y4m of seal photos) -> real model -> casts
const { chromium } = require('playwright-core');
(async () => {
  const cam = process.argv[2], shotDir = process.argv[3] || '.';
  const url = process.argv[4] || 'http://127.0.0.1:8777/game/';
  const b = await chromium.launch({
    executablePath: process.env.HOME + '/.cache/ms-playwright/chromium-1254/chrome-linux64/chrome',
    args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--no-sandbox',
      '--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream', '--use-file-for-fake-video-capture=' + cam,
      '--autoplay-policy=no-user-gesture-required'],
  });
  const ctx = await b.newContext({ viewport: { width: 1920, height: 1080 } });
  await ctx.grantPermissions(['camera'], { origin: new URL(url).origin });
  const p = await ctx.newPage();
  const logs = [];
  p.on('console', m => { if (m.type() !== 'log') logs.push(m.type() + ': ' + m.text()); });
  p.on('pageerror', e => logs.push('PAGEERROR: ' + e.message));
  await p.goto(url);
  await p.waitForTimeout(1500);
  await p.screenshot({ path: shotDir + '/01-title.png' });
  await p.click('#startBtn');
  await p.waitForFunction(() => window.game.scene === 'play', null, { timeout: 60000 });
  const seals = [];
  await p.exposeFunction('__seal', s => seals.push(s));
  await p.evaluate(() => { const o = Vision.onSeal; Vision.onSeal = c => { window.__seal(SEALS[c].vi + '@' + game.time.toFixed(1)); o(c); }; });
  let shot = 0;
  for (let i = 0; i < 24; i++) {
    await p.waitForTimeout(1000);
    if (i === 3 || i === 9 || i === 16) await p.screenshot({ path: shotDir + `/0${2 + shot++}-play.png` });
  }
  const r = await p.evaluate(() => ({ scene: game.scene, casts: game.castsBy, kills: game.kills, hp: game.hp, fps: Vision.fps, ms: Vision.lastMs, cur: Vision.current && [Vision.current.cls, Vision.current.score] }));
  console.log(JSON.stringify(r)); console.log('seals:', seals.join(' '));
  console.log(logs.slice(-20).join('\n'));
  await b.close();
})();
