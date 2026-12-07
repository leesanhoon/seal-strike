// Logic playtest in keyboard mode with a fake clock.
// node playtest.cjs <mode: bot|boss|lazy> [shotDir]
const { chromium } = require('playwright-core');
(async () => {
  const mode = process.argv[2] || 'bot', dir = process.argv[3] || 'shots';
  const vp = process.argv[4] === 'phone' ? { width: 844, height: 390, isMobile: true, hasTouch: true } : { width: 1920, height: 1080 };
  const b = await chromium.launch({ executablePath: process.env.HOME + '/.cache/ms-playwright/chromium-1254/chrome-linux64/chrome',
    args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--no-sandbox'] });
  const p = await b.newPage({ viewport: { width: vp.width, height: vp.height }, isMobile: !!vp.isMobile, hasTouch: !!vp.hasTouch });
  const logs = [];
  p.on('console', m => { if (m.type() === 'error' || m.type() === 'warning') logs.push(m.type() + ': ' + m.text()); });
  p.on('pageerror', e => logs.push('PAGEERROR: ' + e.message));
  await p.goto('http://127.0.0.1:8777/game/?nocam=1&debug=1' + (vp.isMobile ? '' : '&render=cheap'));
  await p.waitForTimeout(800);
  await p.evaluate(() => { window.GAME_PAUSE = true; });
  await p.keyboard.press('Enter');
  await p.waitForFunction(() => game.scene === 'play');
  // bot: every ~1.6s game time it "types" one seal (a human needs ~0.5-1 s per seal on camera)
  const res = await p.evaluate(async ({ mode }) => {
    const plan = { bot: ['fire', 'water', 'thunder', 'wind', 'shield'], lazy: ['fire'] }[mode] || ['fire'];
    let t = 0, k = 0, cur = [], next = 0; const secPerSeal = mode === 'lazy' ? 2.2 : 1.1;
    const log = [];
    while (t < 600 && (game.scene === 'play')) {
      game.step(6); t += 0.1;
      if (mode === 'boss') { World.alive().forEach(m => { if (m.type !== 'boss') World.damage(m, 9999); }); game.hp = tune.playerHP; if (Math.random() < 0.02) game.cast('fire'); game.chakra = tune.chakraMax; if (Math.random() < 0.01) game.cast('ult'); }
      else if (t >= next) {
        if (!cur.length) {
          let id = plan[k++ % plan.length];
          if (game.chakra >= tune.chakraMax) id = 'ult';
          if (id === 'shield' && (game.cd.shield > 0 || game.hp > 70)) id = 'fire';
          cur = JUTSU.find(j => j.id === id).seq.slice();
        }
        game.seal(cur.shift()); next = t + secPerSeal;
      }
      if (Math.round(t * 10) % 300 === 0) log.push(`t=${t.toFixed(0)} wave=${game.wave} hp=${game.hp | 0} kills=${game.kills} alive=${World.alive().length}`);
      if (Math.round(t * 10) % 10 === 0) await new Promise(r => setTimeout(r, 0));
    }
    return { t: +t.toFixed(1), scene: game.scene, wave: game.wave, hp: game.hp | 0, kills: game.kills, casts: game.castsBy, score: game.score, best: game.best, hurtBy: game.hurtLog.reduce((a, h) => (a[h.by] = (a[h.by] || 0) + h.dmg, a), {}), log };
  }, { mode });
  console.log(JSON.stringify(res, null, 1));
  await p.evaluate(() => { window.GAME_PAUSE = false; });
  await p.waitForTimeout(2500);
  await p.screenshot({ path: `${dir}/end-${mode}.png` });
  console.log(logs.slice(-10).join('\n'));
  await b.close();
})();
