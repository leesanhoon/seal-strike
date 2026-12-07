// Game flow, HUD, input. window.game
(function () {
  const $ = id => document.getElementById(id);
  const Q = new URLSearchParams(location.search);
  const DEBUG = Q.has('debug') || Q.has('manual');
  const G = {
    scene: 'title', hp: 0, chakra: 0, score: 0, combo: 0, comboT: 0, best: 0,
    wave: -1, waveT: 0, queue: [], spawnT: 0, kills: 0, casts: 0, castsBy: {}, shieldT: 0, cd: {}, time: 0,
    hurtLog: [], mode: 'cam',
  };
  window.game = G;
  const DT = 1 / 60;

  // ---------- guide ----------
  function buildGuide() {
    const order = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 14];
    $('sealGrid').innerHTML = order.map(i => `<div class="sg"><img src="img/seals/s${i}.jpg" alt="Ấn ${SEALS[i].vi}" loading="lazy"><div>${SEALS[i].vi}<small>${DEBUG ? ' · phím ' + SEALS[i].key.replace('Key', '').replace('BracketLeft', '[').replace('BracketRight', ']') : ''}</small></div></div>`).join('');
    $('jutsuGrid').innerHTML = JUTSU.map(j => `<div class="ju" style="--c:${j.color}"><div class="n">${j.name}</div><div class="s">${j.seq.map(s => `<span>${SEALS[s].vi}</span>`).join('')}</div><div class="d">${j.desc}</div></div>`).join('');
    $('jutsuList').innerHTML = JUTSU.map(j => `<div class="ju" id="ju-${j.id}" style="--c:${j.color}"><div class="n">${j.name}<small class="cd" id="cd-${j.id}"></small></div><div class="s">${j.seq.map((s, k) => `<span id="ju-${j.id}-${k}"><img src="img/seals/s${s}.jpg" alt=""><em>${SEALS[s].vi}</em></span>`).join('')}</div></div>`).join('');
  }

  function show(id) { ['title', 'guide', 'loading', 'camErr', 'end'].forEach(s => $(s).classList.toggle('hidden', s !== id)); }

  // ---------- starting ----------
  async function start(mode) {
    Sfx.unlock();
    G.mode = mode;
    if (mode === 'cam' && !Vision.camOn) {
      show('loading'); $('loadTxt').textContent = 'Đang mở camera…'; $('loadNote').textContent = 'Nếu trình duyệt hỏi, hãy bấm Cho phép.';
      try { await Vision.startCamera($('cam')); }
      catch (e) {
        console.warn('camera', e);
        $('camErrTxt').textContent = e && e.name === 'NotAllowedError' ? 'Bạn chưa cho trang dùng camera.' : (e && e.message === 'no-media' ? 'Trình duyệt này không hỗ trợ camera, hoặc trang không chạy qua https.' : 'Không tìm thấy camera, hoặc camera đang bị ứng dụng khác dùng.');
        show('camErr'); return;
      }
    }
    if (mode === 'cam' && !Vision.ready) {
      show('loading'); $('loadTxt').textContent = 'Đang tải bộ nhận ấn tay (khoảng 15 MB)…'; $('loadNote').textContent = 'Chỉ tải lần đầu, lần sau sẽ nhanh hơn.';
      try { await Vision.loadModel(); }
      catch (e) { $('camErrTxt').textContent = 'Không tải được bộ nhận ấn tay: ' + e.message; show('camErr'); return; }
    }
    if (!Object.keys(World.MODELS).length) {
      show('loading'); $('loadTxt').textContent = 'Đang tải quái 3D…'; $('loadNote').textContent = '';
      await World.loadModels();
    }
    document.body.classList.toggle('nocam', mode !== 'cam');
    newRun();
  }

  function newRun() {
    World.clearAll(); Vision.clear();
    Object.assign(G, { scene: 'play', hp: tune.playerHP, chakra: 0, score: 0, combo: 0, comboT: 0, best: 0, wave: -1, waveT: 1.2, queue: [], spawnT: 0, kills: 0, casts: 0, castsBy: {}, shieldT: 0, cd: {}, time: 0, hurtLog: [] });
    G.pinned = null; guideKey = '';
    show(null); $('hud').classList.remove('hidden'); $('bossBar').classList.add('hidden');
    renderSeals(); updateHud();
  }

  function nextWave() {
    G.wave++;
    if (G.wave >= WAVES.length) return win();
    const w = WAVES[G.wave];
    G.queue = [];
    const mult = 1 + G.wave * 0.12;
    w.groups.forEach(([type, n, every], gi) => { for (let i = 0; i < n; i++) G.queue.push({ type, at: gi * 1.2 + i * every * (1 / tune.difficulty), mult }); });
    G.queue.sort((a, b) => a.at - b.at);
    G.waveClock = 0;
    $('waveTxt').textContent = w.boss ? 'Trận cuối' : w.title + ' / ' + (WAVES.length - 1);
    banner(w.boss ? 'ĐẠI QUỶ VƯƠNG' : w.title.toUpperCase(), w.boss ? 'Nó giơ chùy lên là sắp đập. Kết Giới kịp lúc!' : (G.wave === 0 ? 'Thử Hỏa Cầu: Tỵ → Mùi → Dần' : 'Quái đông hơn, mạnh hơn'));
    Sfx.gong();
    if (w.boss) $('bossBar').classList.remove('hidden');
  }

  G.bossSummon = function () {
    for (let i = 0; i < 3; i++) G.queue.push({ type: 'imp', at: G.waveClock + 0.4 + i * 0.6, mult: 1.4 });
    banner('QUỶ VƯƠNG GỌI QUÂN', 'Ba Quỷ Lùn vừa xuất hiện');
  };

  function win() {
    G.scene = 'win'; Sfx.win();
    setTimeout(() => endScreen(true), 1400);
  }
  function lose() {
    G.scene = 'lose'; Sfx.die();
    setTimeout(() => endScreen(false), 1200);
  }
  function endScreen(won) {
    $('hud').classList.add('hidden');
    $('endKicker').textContent = won ? 'ĐÃ PHONG ẤN QUỶ VƯƠNG' : 'BẠN ĐÃ NGÃ XUỐNG';
    $('endTitle').textContent = won ? 'Chiến thắng' : 'Thất bại';
    const fav = Object.entries(G.castsBy).sort((a, b) => b[1] - a[1])[0];
    $('endStats').innerHTML = `<div><b>${G.score}</b><span>ĐIỂM</span></div><div><b>${G.kills}</b><span>QUÁI ĐÃ DIỆT</span></div><div><b>${G.casts}</b><span>LẦN TUNG THUẬT</span></div><div><b>x${G.best}</b><span>COMBO CAO NHẤT</span></div>` + (fav ? `<div style="grid-column:span 2"><b style="font-size:22px">${JUTSU.find(j => j.id === fav[0]).name}</b><span>THUẬT DÙNG NHIỀU NHẤT</span></div>` : '') + (won ? '' : `<div style="grid-column:span 2"><b style="font-size:22px">${WAVES[Math.max(0, G.wave)].title}</b><span>DỪNG Ở</span></div>`);
    show('end'); G.scene = won ? 'won' : 'lost';
  }

  // ---------- seals & jutsu ----------
  function progressOf(j) {
    const h = Vision.history;
    for (let k = Math.min(j.seq.length, h.length); k > 0; k--) {
      let ok = true;
      for (let i = 0; i < k; i++) if (h[h.length - k + i] !== j.seq[i]) { ok = false; break; }
      if (ok) return k;
    }
    return 0;
  }

  Vision.onSeal = function (cls) {
    if (G.scene !== 'play') { Vision.clear(); return; }
    Sfx.seal(Vision.history.length - 1);
    // full match?
    for (const j of JUTSU) {
      if (progressOf(j) === j.seq.length) { tryCast(j); break; }
    }
    renderSeals();
  };

  function tryCast(j) {
    if (j.ult && G.chakra < tune.chakraMax) { flashMsg('Chưa đủ chakra cho tuyệt kỹ', '#ff2d55'); Sfx.fail(); Vision.clear(); return; }
    if (j.cooldown && (G.cd[j.id] || 0) > 0) { flashMsg(j.name + ' đang hồi (' + Math.ceil(G.cd[j.id]) + 's)', '#ffd36b'); Sfx.fail(); Vision.clear(); return; }
    Vision.clear();
    G.casts++; G.castsBy[j.id] = (G.castsBy[j.id] || 0) + 1;
    if (j.ult) G.chakra = 0; else G.chakra = Math.min(tune.chakraMax, G.chakra + tune.chakraPerCast);
    if (j.cooldown) G.cd[j.id] = j.cooldown;
    const el = $('castName'); el.textContent = j.name; el.style.setProperty('--c', j.color);
    el.classList.remove('show'); void el.offsetWidth; el.classList.add('show');
    flash(j.color, 0.22); Sfx.cast();
    if (j.id === 'shield') { G.shieldT = 4; G.hp = Math.min(tune.playerHP, G.hp + 12); $('shieldFx').classList.add('on'); Sfx.shield(); }
    else World.cast(j, G);
  }

  // ---------- big seal guide ----------
  G.pinned = null;
  function guideTarget() {
    if (G.pinned) return { j: G.pinned, k: progressOf(G.pinned), why: 'pin' };
    let best = null, bk = 0;
    JUTSU.forEach(j => { const k = progressOf(j); if (k > bk && k < j.seq.length) { bk = k; best = j; } });
    if (best) return { j: best, k: bk, why: 'prog' };
    const ult = JUTSU.find(j => j.ult), sh = JUTSU.find(j => j.id === 'shield');
    if (G.chakra >= tune.chakraMax) return { j: ult, k: 0, why: 'ult' };
    if (G.hp < tune.playerHP * 0.45 && !(G.cd.shield > 0)) return { j: sh, k: 0, why: 'low' };
    return { j: JUTSU[0], k: 0, why: 'rec' };
  }
  let guideKey = '';
  function renderGuide() {
    const t = guideTarget(), key = t.j.id + ':' + t.k + ':' + t.why;
    if (key === guideKey) return; guideKey = key;
    const gp = $('guidePanel'); gp.style.setProperty('--c', t.j.color); gp.style.setProperty('--n', t.j.seq.length);
    $('gpName').textContent = t.j.name;
    $('gpHint').textContent = { pin: 'Đã chọn', prog: 'Đang kết', ult: 'Đủ chakra, tung tuyệt kỹ!', low: 'Máu thấp, dựng khiên', rec: 'Gợi ý' }[t.why];
    $('gpSeq').innerHTML = t.j.seq.map((s, i) => `<div class="gs ${i < t.k ? 'done' : (i === t.k ? 'next' : '')}"><img src="img/seals/s${s}.jpg" alt=""><b>${i + 1}</b><span>${SEALS[s].vi}</span>${i === t.k ? '<i>Kết ấn này</i>' : ''}</div>`).join('');
    JUTSU.forEach(j => $('ju-' + j.id).classList.toggle('pinned', G.pinned === j));
  }
  G.pin = function (id) { const j = JUTSU.find(x => x.id === id); G.pinned = G.pinned === j ? null : j; guideKey = ''; renderGuide(); };

  function renderSeals() {
    guideKey = ''; renderGuide();
    const h = Vision.history;
    $('sealRow').innerHTML = h.map(c => `<div class="seal"><div class="k"><img src="img/seals/s${c}.jpg" alt=""></div><div class="l">${SEALS[c].vi}</div></div>`).join('');
    JUTSU.forEach(j => {
      const k = progressOf(j);
      j.seq.forEach((_, i) => { const s = $(`ju-${j.id}-${i}`); if (s) s.classList.toggle('ok', i < k); });
      $('ju-' + j.id).classList.toggle('hot', k > 0);
    });
  }

  // ---------- feedback ----------
  function flash(color, a) { const f = $('flash'); f.style.transition = 'none'; f.style.background = color; f.style.opacity = a; requestAnimationFrame(() => { f.style.transition = 'opacity .45s'; f.style.opacity = 0; }); }
  G.flash = flash;
  function banner(t, s) { const b = $('banner'); b.innerHTML = t + (s ? `<small>${s}</small>` : ''); b.classList.remove('show'); void b.offsetWidth; b.classList.add('show'); }
  function flashMsg(t, c) { const b = $('banner'); b.innerHTML = `<small style="font-size:22px;color:${c}">${t}</small>`; b.classList.remove('show'); void b.offsetWidth; b.classList.add('show'); }
  const vig = document.createElement('div'); vig.className = 'hurtVig'; document.body.appendChild(vig);

  G.hurtPlayer = function (dmg, M) {
    if (G.scene !== 'play') return;
    if (G.shieldT > 0) { flash('#ffe27a', 0.15); Sfx.hit(); return; }
    G.hp -= dmg; G.hurtLog.push({ t: G.time, dmg: Math.round(dmg), by: M ? M.type : 'orb' });
    G.combo = 0; vig.style.opacity = 1; setTimeout(() => vig.style.opacity = 0, 250);
    World.shake(0.3); Sfx.hurt();
    if (G.hp <= 0) { G.hp = 0; lose(); }
  };

  World.onHitText = function (M, dmg) {
    const p = World.project(World.target(M));
    if (p.behind) return;
    const d = document.createElement('div'); d.className = 'dmg'; d.textContent = dmg;
    d.style.left = p.x + 'px'; d.style.top = p.y + 'px'; $('dmgLayer').appendChild(d);
    setTimeout(() => d.remove(), 900);
    Sfx.hit();
  };

  // ---------- hand overlay ----------
  const hc = $('hands'), hx = hc.getContext('2d');
  function drawHands() {
    const w = innerWidth, h = innerHeight;
    if (hc.width !== w) { hc.width = w; hc.height = h; }
    hx.clearRect(0, 0, w, h);
    const c = Vision.current;
    const det = $('detect');
    if (G.mode !== 'cam') { $('detTxt').textContent = (innerWidth < 700 ? 'Chế độ bàn phím' : 'Chế độ bàn phím: phím Q…] = Tý…Hợi, G = Hợp chưởng'); det.className = 'on'; return; }
    if (!Vision.camOn) return;
    if (!c || performance.now() - c.at > 600) { det.className = ''; $('detTxt').textContent = 'Chưa thấy ấn: đưa hai tay vào giữa khung hình'; return; }
    const strong = c.score >= tune.scoreThreshold;
    det.className = strong ? 'on' : 'weak';
    $('detTxt').textContent = (SEALS[c.cls] ? 'Ấn ' + SEALS[c.cls].vi : 'Đang đoán') + ' · ' + Math.round(c.score * 100) + '%' + (strong ? '' : ' (giữ yên thêm chút)');
    // map video px -> screen (object-fit:cover + mirror)
    const s = Math.max(w / c.vw, h / c.vh), ox = (w - c.vw * s) / 2, oy = (h - c.vh * s) / 2;
    const x1 = w - (c.box[2] * s + ox), x2 = w - (c.box[0] * s + ox), y1 = c.box[1] * s + oy, y2 = c.box[3] * s + oy;
    hx.strokeStyle = strong ? 'rgba(61,255,138,.9)' : 'rgba(255,211,107,.8)'; hx.lineWidth = 3;
    const L = Math.min(30, (x2 - x1) / 3);
    hx.beginPath();
    [[x1, y1, 1, 1], [x2, y1, -1, 1], [x1, y2, 1, -1], [x2, y2, -1, -1]].forEach(([x, y, dx, dy]) => { hx.moveTo(x + dx * L, y); hx.lineTo(x, y); hx.lineTo(x, y + dy * L); });
    hx.stroke();
    if (SEALS[c.cls]) { hx.font = '600 20px "Be Vietnam Pro"'; hx.fillStyle = 'rgba(10,4,18,.75)'; const t = SEALS[c.cls].vi; const tw = hx.measureText(t).width; hx.fillRect(x1, y1 - 30, tw + 16, 26); hx.fillStyle = '#fff'; hx.fillText(t, x1 + 8, y1 - 11); }
  }

  // ---------- HUD ----------
  function updateHud() {
    renderGuide();
    $('hpFill').style.width = (100 * G.hp / tune.playerHP) + '%'; $('hpTxt').textContent = Math.ceil(G.hp);
    $('ckFill').style.width = (100 * G.chakra / tune.chakraMax) + '%'; $('ckTxt').textContent = Math.floor(G.chakra);
    document.querySelector('.bar.ck').classList.toggle('full', G.chakra >= tune.chakraMax);
    $('scoreTxt').textContent = G.score;
    $('comboTxt').textContent = G.combo > 1 ? 'Combo x' + G.combo : '';
    $('sealTimer').style.width = (Vision.timeLeft() * 100) + '%';
    const alive = World.alive().length + G.queue.length;
    $('leftTxt').textContent = G.wave >= 0 ? 'Còn ' + alive + ' quái' : '';
    const boss = World.monsters.find(m => m.type === 'boss');
    if (boss) $('bossFill').style.width = (100 * Math.max(0, boss.hp) / boss.maxHp) + '%';
    JUTSU.forEach(j => {
      const el = $('cd-' + j.id); if (!el) return;
      if (j.ult) { el.textContent = G.chakra >= tune.chakraMax ? 'SẴN SÀNG' : 'cần đầy chakra'; $('ju-' + j.id).classList.toggle('lock', G.chakra < tune.chakraMax); }
      else if (j.cooldown) { const c = G.cd[j.id] || 0; el.textContent = c > 0 ? Math.ceil(c) + 's' : ''; $('ju-' + j.id).classList.toggle('lock', c > 0); }
    });
  }

  // ---------- simulation step ----------
  let killsSeen = new WeakSet();
  function step() {
    if (G.scene === 'play') {
      G.time += DT;
      Vision.update();
      if (G.comboT > 0) { G.comboT -= DT; if (G.comboT <= 0) G.combo = 0; }
      if (G.shieldT > 0) { G.shieldT -= DT; if (G.shieldT <= 0) $('shieldFx').classList.remove('on'); }
      for (const k in G.cd) G.cd[k] = Math.max(0, G.cd[k] - DT);
      // waves
      if (G.wave < 0 || (G.queue.length === 0 && World.alive().length === 0)) {
        G.waveT -= DT;
        if (G.waveT <= 0) { nextWave(); G.waveT = tune.waveGap; }
      } else {
        G.waveClock += DT;
        while (G.queue.length && G.queue[0].at <= G.waveClock) { const q = G.queue.shift(); World.spawn(q.type, q.mult); }
      }
    }
    const before = World.monsters.filter(m => m.dead && !killsSeen.has(m));
    World.update(DT, G);
    before.forEach(m => {
      killsSeen.add(m);
      if (G.scene !== 'play') return;
      G.kills++; G.combo++; G.best = Math.max(G.best, G.combo); G.comboT = tune.comboWindow;
      G.score += Math.round(m.def.score * (1 + (G.combo - 1) * 0.1));
      G.chakra = Math.min(tune.chakraMax, G.chakra + tune.chakraPerKill * (m.type === 'boss' ? 0 : 1));
      if (m.type === 'boss') { G.queue.length = 0; World.alive().forEach(x => World.damage(x, 9999)); }
      Sfx.die();
    });
  }
  G.step = function (n) { for (let i = 0; i < (n || 1); i++) step(); updateHud(); };

  // ---------- main loop ----------
  let last = performance.now(), acc = 0;
  function frame() {
    const now = window.GAME_CLOCK ? window.GAME_CLOCK.now() * 1000 : performance.now();
    acc += Math.min(0.1, (now - last) / 1000); last = now;
    if (!window.GAME_PAUSE) while (acc >= DT) { step(); acc -= DT; }
    Vision.tick();
    World.render();
    if (G.scene === 'play' || G.scene === 'win' || G.scene === 'lose') { updateHud(); drawHands(); }
    requestAnimationFrame(frame);
  }

  // ---------- input ----------
  const keyToSeal = {}; Object.entries(SEALS).forEach(([i, s]) => keyToSeal[s.key] = +i);
  G.press = function (code) {
    if (code === 'KeyM') { const m = Sfx.toggle(); $('muteBtn').textContent = 'Âm thanh: ' + (m ? 'tắt' : 'bật'); return; }
    if (G.scene === 'title' && code === 'Enter') return start(Q.has('nocam') ? 'keys' : 'cam');
    if ((G.scene === 'won' || G.scene === 'lost') && code === 'Enter') return newRun();
    if (G.scene === 'play' && code in keyToSeal && (DEBUG || G.mode !== 'cam')) Vision.register(keyToSeal[code]);
    if (G.scene === 'play' && code === 'Backspace') { Vision.clear(); renderSeals(); }
  };
  G.seal = cls => Vision.register(cls);
  G.cast = id => tryCast(JUTSU.find(j => j.id === id));
  addEventListener('keydown', e => { if (e.repeat) return; G.press(e.code); });

  $('startBtn').onclick = () => start(Q.has('nocam') ? 'keys' : 'cam');
  $('guideBtn').onclick = () => show('guide');
  $('endGuide').onclick = () => { G.back = 'end'; show('guide'); };
  $('guideBack').onclick = () => show(G.back === 'end' ? 'end' : 'title');
  $('retryBtn').onclick = () => start('cam');
  $('kbBtn').onclick = () => start('keys');
  $('againBtn').onclick = () => newRun();
  $('muteBtn').onclick = () => G.press('KeyM');
  addEventListener('resize', () => World.resize());

  buildGuide();
  JUTSU.forEach(j => { $('ju-' + j.id).onclick = () => G.pin(j.id); });
  World.init($('gl'));
  World.loadModels();
  if (Q.get('scene') === 'play') start(Q.has('nocam') ? 'keys' : 'cam');
  requestAnimationFrame(frame);
  // preload the model while the player reads the title screen
  if (!Q.has('nocam')) setTimeout(() => Vision.loadModel().catch(() => {}), 400);
  document.fonts && document.fonts.load('700 40px "Playfair Display"', 'ĐẠI QUỶ');
})();
