// usage: node run-page.cjs <url> [waitExpr] [timeoutMs] [shotPath] [fakeCam.y4m]
const { chromium } = require('playwright-core');
(async () => {
  const [url, waitExpr = 'window.done', tmo = '60000', shot, cam] = process.argv.slice(2);
  const args = ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--no-sandbox',
    '--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream', '--autoplay-policy=no-user-gesture-required'];
  if (cam) args.push('--use-file-for-fake-video-capture=' + cam);
  const b = await chromium.launch({ executablePath: process.env.HOME + '/.cache/ms-playwright/chromium-1254/chrome-linux64/chrome', args });
  const p = await b.newPage({ viewport: { width: 1920, height: 1080 } });
  const logs = [];
  p.on('console', m => logs.push(m.type() + ': ' + m.text()));
  p.on('pageerror', e => logs.push('PAGEERROR: ' + e.message));
  await p.goto(url);
  try { await p.waitForFunction(waitExpr, null, { timeout: +tmo }); } catch (e) { logs.push('WAIT TIMEOUT ' + waitExpr); }
  const out = await p.evaluate(() => window.out || window.report || null);
  console.log(JSON.stringify(out, null, 1));
  if (shot) await p.screenshot({ path: shot });
  console.log(logs.slice(-30).join('\n'));
  await b.close();
})();
