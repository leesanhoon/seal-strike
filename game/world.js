// three.js AR layer: monsters, projectiles, particles. window.World
(function () {
  const W = {};
  const cheap = /render=cheap/.test(location.search);
  let renderer, scene, camera, clockT = 0;
  let glowTex, particles, shake = 0;
  const monsters = [], fx = [];
  W.monsters = monsters;

  // ---------- helpers ----------
  function makeGlowTex() {
    const c = document.createElement('canvas'); c.width = c.height = 128;
    const x = c.getContext('2d'), g = x.createRadialGradient(64, 64, 0, 64, 64, 64);
    g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(0.25, 'rgba(255,255,255,0.75)');
    g.addColorStop(0.6, 'rgba(255,255,255,0.18)'); g.addColorStop(1, 'rgba(255,255,255,0)');
    x.fillStyle = g; x.fillRect(0, 0, 128, 128);
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
  }
  function glow(color, size, opacity) {
    const m = new THREE.SpriteMaterial({ map: glowTex, color, transparent: true, opacity: opacity ?? 1, blending: THREE.AdditiveBlending, depthWrite: false });
    const s = new THREE.Sprite(m); s.scale.setScalar(size); return s;
  }
  function std(color, o) {
    return new THREE.MeshStandardMaterial(Object.assign({ color, roughness: 0.55, metalness: 0.05 }, o || {}));
  }
  function emi(color, intensity) {
    return new THREE.MeshStandardMaterial({ color: 0x000000, emissive: color, emissiveIntensity: intensity || 2.5 });
  }
  function mesh(geo, mat, x, y, z, parent) {
    const m = new THREE.Mesh(geo, mat); m.position.set(x || 0, y || 0, z || 0);
    m.castShadow = !cheap; if (parent) parent.add(m); return m;
  }
  const rand = (a, b) => a + Math.random() * (b - a);

  // ---------- particles (one Points draw call) ----------
  function makeParticles(N) {
    const geo = new THREE.BufferGeometry();
    const pos = new Float32Array(N * 3), col = new Float32Array(N * 3), size = new Float32Array(N), alpha = new Float32Array(N);
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
    geo.setAttribute('size', new THREE.BufferAttribute(size, 1));
    geo.setAttribute('alpha', new THREE.BufferAttribute(alpha, 1));
    const mat = new THREE.ShaderMaterial({
      uniforms: { map: { value: glowTex }, uScale: { value: 400 } },
      vertexShader: `uniform float uScale; attribute float size; attribute float alpha; attribute vec3 color; varying vec3 vC; varying float vA;
        void main(){ vC=color; vA=alpha; vec4 mv=modelViewMatrix*vec4(position,1.0); gl_PointSize=size*uScale/max(0.1,-mv.z); gl_Position=projectionMatrix*mv; }`,
      fragmentShader: `uniform sampler2D map; varying vec3 vC; varying float vA;
        void main(){ vec4 t=texture2D(map,gl_PointCoord); gl_FragColor=vec4(vC*t.rgb, t.a*vA); }`,
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    });
    mat.uniforms.uScale = { value: 400 };
    const pts = new THREE.Points(geo, mat); pts.frustumCulled = false;
    const P = { pts, N, pos, col, size, alpha, vel: new Float32Array(N * 3), life: new Float32Array(N), max: new Float32Array(N), s0: new Float32Array(N), grav: new Float32Array(N), next: 0 };
    P.emit = function (x, y, z, vx, vy, vz, color, sz, life, g) {
      const i = P.next; P.next = (P.next + 1) % N;
      pos[i * 3] = x; pos[i * 3 + 1] = y; pos[i * 3 + 2] = z;
      P.vel[i * 3] = vx; P.vel[i * 3 + 1] = vy; P.vel[i * 3 + 2] = vz;
      col[i * 3] = color.r; col[i * 3 + 1] = color.g; col[i * 3 + 2] = color.b;
      P.s0[i] = sz; size[i] = sz; P.life[i] = life; P.max[i] = life; P.grav[i] = g || 0; alpha[i] = 1;
    };
    P.burst = function (x, y, z, color, n, speed, sz, life, g) {
      const c = new THREE.Color(color);
      for (let k = 0; k < n; k++) {
        const th = Math.random() * Math.PI * 2, ph = Math.acos(rand(-1, 1)), sp = speed * rand(0.3, 1);
        P.emit(x, y, z, Math.sin(ph) * Math.cos(th) * sp, Math.cos(ph) * sp, Math.sin(ph) * Math.sin(th) * sp, c, sz * rand(0.6, 1.3), life * rand(0.6, 1.2), g);
      }
    };
    P.update = function (dt) {
      for (let i = 0; i < N; i++) {
        if (P.life[i] <= 0) { alpha[i] = 0; continue; }
        P.life[i] -= dt;
        const k = Math.max(0, P.life[i] / P.max[i]);
        P.vel[i * 3 + 1] -= P.grav[i] * dt;
        P.vel[i * 3] *= 0.985; P.vel[i * 3 + 1] *= 0.985; P.vel[i * 3 + 2] *= 0.985;
        pos[i * 3] += P.vel[i * 3] * dt; pos[i * 3 + 1] += P.vel[i * 3 + 1] * dt; pos[i * 3 + 2] += P.vel[i * 3 + 2] * dt;
        alpha[i] = k; size[i] = P.s0[i] * (0.4 + 0.6 * k);
      }
      geo.attributes.position.needsUpdate = true; geo.attributes.color.needsUpdate = true;
      geo.attributes.size.needsUpdate = true; geo.attributes.alpha.needsUpdate = true;
    };
    return P;
  }

  // ---------- monster models ----------
  function eyes(g, y, z, sep, color, r) {
    const m = emi(color, 3), geo = new THREE.SphereGeometry(r || 0.06, 10, 8);
    const l = mesh(geo, m, -sep, y, z, g), rr = mesh(geo, m, sep, y, z, g);
    l.castShadow = rr.castShadow = false;
    return [l, rr, m];
  }

  const BUILD = {
    imp(g, M) {
      const skin = std(0xc0392b, { roughness: 0.6 }), dark = std(0x5a1010);
      const body = mesh(new THREE.CapsuleGeometry(0.32, 0.35, 6, 14), skin, 0, 0.75, 0, g);
      const belly = mesh(new THREE.SphereGeometry(0.26, 14, 10), std(0xe8a07a), 0, 0.7, 0.14, g); belly.scale.set(1, 1.1, 0.6);
      const head = mesh(new THREE.SphereGeometry(0.3, 16, 12), skin, 0, 1.32, 0.02, g);
      const hornG = new THREE.ConeGeometry(0.07, 0.28, 8);
      const h1 = mesh(hornG, std(0xf1e6c8), -0.17, 1.58, 0, g); h1.rotation.z = 0.45;
      const h2 = mesh(hornG, std(0xf1e6c8), 0.17, 1.58, 0, g); h2.rotation.z = -0.45;
      const [, , em] = eyes(g, 1.36, 0.26, 0.11, 0xffd21a, 0.06);
      const mouth = mesh(new THREE.BoxGeometry(0.2, 0.04, 0.04), std(0x220000), 0, 1.2, 0.27, g);
      const armG = new THREE.CapsuleGeometry(0.08, 0.38, 4, 8);
      const aL = mesh(armG, skin, -0.42, 0.85, 0.05, g), aR = mesh(armG, skin, 0.42, 0.85, 0.05, g);
      aL.rotation.z = 0.3; aR.rotation.z = -0.3;
      const clawG = new THREE.ConeGeometry(0.05, 0.16, 6);
      mesh(clawG, std(0xf1e6c8), 0, -0.28, 0.02, aL).rotation.x = Math.PI;
      mesh(clawG, std(0xf1e6c8), 0, -0.28, 0.02, aR).rotation.x = Math.PI;
      const legG = new THREE.CapsuleGeometry(0.1, 0.25, 4, 8);
      const lL = mesh(legG, dark, -0.16, 0.26, 0, g), lR = mesh(legG, dark, 0.16, 0.26, 0, g);
      const tail = mesh(new THREE.TorusGeometry(0.25, 0.035, 6, 16, Math.PI * 1.2), dark, 0, 0.6, -0.3, g); tail.rotation.y = Math.PI / 2;
      M.parts = { body, head, aL, aR, lL, lR, em, mouth }; M.height = 1.8;
    },
    bat(g, M) {
      const fur = std(0x4a1d6e), body = mesh(new THREE.SphereGeometry(0.28, 16, 12), fur, 0, 0, 0, g);
      body.scale.set(1, 1.1, 0.9);
      const ears = new THREE.ConeGeometry(0.07, 0.2, 6);
      mesh(ears, fur, -0.12, 0.3, 0, g).rotation.z = 0.3; mesh(ears, fur, 0.12, 0.3, 0, g).rotation.z = -0.3;
      const [, , em] = eyes(g, 0.06, 0.22, 0.09, 0xff4d00, 0.055);
      const shape = new THREE.Shape();
      shape.moveTo(0, 0); shape.lineTo(0.75, 0.35); shape.lineTo(0.62, 0.05); shape.lineTo(0.5, 0.12); shape.lineTo(0.42, -0.08); shape.lineTo(0.28, 0.0); shape.lineTo(0.18, -0.12); shape.lineTo(0, -0.08);
      const wg = new THREE.ShapeGeometry(shape);
      const wm = std(0x7a2bb0, { side: THREE.DoubleSide, emissive: 0x3a0055, emissiveIntensity: 0.6 });
      const wL = new THREE.Group(), wR = new THREE.Group(); g.add(wL); g.add(wR);
      const ml = mesh(wg, wm, 0.15, 0, 0, wL); ml.scale.x = -1; ml.position.x = -0.15;
      mesh(wg, wm, 0.15, 0, 0, wR);
      const ember = glow(0xff5a1a, 1.2, 0.7); g.add(ember);
      M.parts = { body, wL, wR, em, ember }; M.height = 0.7; M.fly = 1.6;
    },
    ghost(g, M) {
      const pts = [];
      for (let i = 0; i <= 12; i++) { const t = i / 12; pts.push(new THREE.Vector2(Math.sin(t * Math.PI) * 0.42 * (0.5 + t * 0.7) + 0.02, t * 1.3)); }
      pts.reverse();
      const mat = new THREE.MeshStandardMaterial({ color: 0x9ff3ff, emissive: 0x1aa3c8, emissiveIntensity: 0.8, transparent: true, opacity: 0.72, roughness: 0.3, side: THREE.DoubleSide });
      const body = mesh(new THREE.LatheGeometry(pts, 20), mat, 0, 0, 0, g); body.rotation.x = Math.PI; body.position.y = 1.3;
      body.castShadow = false;
      const head = mesh(new THREE.SphereGeometry(0.36, 18, 14), mat, 0, 1.35, 0, g); head.castShadow = false;
      const [eL, eR, em] = eyes(g, 1.4, 0.3, 0.13, 0x00ffd5, 0.07);
      const mouth = mesh(new THREE.TorusGeometry(0.07, 0.025, 6, 12), std(0x05303a), 0, 1.24, 0.33, g);
      const halo = glow(0x47e6ff, 2.4, 0.35); halo.position.y = 1.0; g.add(halo);
      const orb = glow(0x7dfff0, 0.0, 1); orb.position.set(0, 1.0, 0.5); g.add(orb);
      M.parts = { body, head, em, halo, orb, mouth }; M.height = 1.8; M.fly = 0.35;
    },
    brute(g, M) {
      const armor = std(0x4f5b52, { metalness: 0.4, roughness: 0.45 }), skin = std(0x2f7a4a), bone = std(0xe9dfc4);
      const body = mesh(new THREE.BoxGeometry(1.0, 0.95, 0.65), armor, 0, 1.25, 0, g);
      const gut = mesh(new THREE.SphereGeometry(0.48, 16, 12), skin, 0, 0.95, 0.12, g); gut.scale.set(1, 0.8, 0.8);
      const head = mesh(new THREE.SphereGeometry(0.3, 16, 12), skin, 0, 1.95, 0.1, g); head.scale.set(1.1, 0.9, 1);
      const jaw = mesh(new THREE.BoxGeometry(0.42, 0.14, 0.3), skin, 0, 1.78, 0.2, g);
      const tusk = new THREE.ConeGeometry(0.05, 0.18, 6);
      mesh(tusk, bone, -0.14, 1.9, 0.33, g); mesh(tusk, bone, 0.14, 1.9, 0.33, g);
      const [, , em] = eyes(g, 2.0, 0.34, 0.11, 0xff2a00, 0.055);
      const padG = new THREE.SphereGeometry(0.3, 12, 10, 0, Math.PI * 2, 0, Math.PI / 2);
      mesh(padG, armor, -0.62, 1.68, 0, g); mesh(padG, armor, 0.62, 1.68, 0, g);
      mesh(new THREE.ConeGeometry(0.06, 0.25, 6), bone, -0.62, 1.95, 0, g); mesh(new THREE.ConeGeometry(0.06, 0.25, 6), bone, 0.62, 1.95, 0, g);
      const armG = new THREE.CapsuleGeometry(0.15, 0.6, 4, 10);
      const aL = new THREE.Group(); aL.position.set(-0.7, 1.55, 0); g.add(aL);
      const aR = new THREE.Group(); aR.position.set(0.7, 1.55, 0); g.add(aR);
      mesh(armG, skin, 0, -0.45, 0, aL); mesh(armG, skin, 0, -0.45, 0, aR);
      const club = new THREE.Group(); club.position.set(0, -0.85, 0.1); aR.add(club);
      mesh(new THREE.CylinderGeometry(0.06, 0.09, 0.9, 8), std(0x5b3a1e), 0, 0.2, 0.3, club).rotation.x = Math.PI / 2;
      mesh(new THREE.CylinderGeometry(0.2, 0.14, 0.5, 10), std(0x5b3a1e), 0, 0.2, 0.85, club).rotation.x = Math.PI / 2;
      const legG = new THREE.CapsuleGeometry(0.17, 0.4, 4, 8);
      const lL = mesh(legG, armor, -0.28, 0.38, 0, g), lR = mesh(legG, armor, 0.28, 0.38, 0, g);
      M.parts = { body, head, aL, aR, lL, lR, em, jaw }; M.height = 2.3;
    },
    boss(g, M) {
      const skin = std(0x7a0d1e, { roughness: 0.5 }), dark = std(0x1c0a14, { roughness: 0.7 }), gold = std(0xd4a640, { metalness: 0.8, roughness: 0.3 });
      const body = mesh(new THREE.CylinderGeometry(0.75, 0.55, 1.5, 16), skin, 0, 2.0, 0, g);
      const chest = mesh(new THREE.TorusGeometry(0.5, 0.06, 8, 20), gold, 0, 2.3, 0.45, g);
      const robe = mesh(new THREE.ConeGeometry(1.1, 1.4, 18, 1, true), std(0x2a0a30, { side: THREE.DoubleSide }), 0, 0.95, 0, g);
      const head = mesh(new THREE.SphereGeometry(0.55, 20, 16), skin, 0, 3.15, 0.05, g); head.scale.set(1, 0.95, 0.95);
      const jaw = mesh(new THREE.BoxGeometry(0.6, 0.2, 0.4), skin, 0, 2.85, 0.25, g);
      const fang = new THREE.ConeGeometry(0.05, 0.2, 6);
      mesh(fang, std(0xfff4dc), -0.17, 2.95, 0.48, g).rotation.x = Math.PI; mesh(fang, std(0xfff4dc), 0.17, 2.95, 0.48, g).rotation.x = Math.PI;
      const [, , em] = eyes(g, 3.25, 0.48, 0.2, 0xffe600, 0.09);
      const crown = new THREE.Group(); crown.position.y = 3.55; g.add(crown);
      for (let i = 0; i < 5; i++) { const h = mesh(new THREE.ConeGeometry(0.09, 0.6 - Math.abs(i - 2) * 0.12, 8), gold, (i - 2) * 0.2, 0.2, 0, crown); h.rotation.z = -(i - 2) * 0.25; }
      const hornG = new THREE.TorusGeometry(0.35, 0.08, 8, 16, Math.PI * 0.75);
      const hL = mesh(hornG, std(0x1a1a1a), -0.55, 3.35, 0, g); hL.rotation.z = Math.PI * 0.35;
      const hR = mesh(hornG, std(0x1a1a1a), 0.55, 3.35, 0, g); hR.rotation.z = Math.PI * 0.65; hR.rotation.y = Math.PI;
      const armG = new THREE.CapsuleGeometry(0.22, 0.9, 4, 10);
      const aL = new THREE.Group(); aL.position.set(-1.0, 2.6, 0); g.add(aL);
      const aR = new THREE.Group(); aR.position.set(1.0, 2.6, 0); g.add(aR);
      mesh(armG, skin, 0, -0.65, 0, aL); mesh(armG, skin, 0, -0.65, 0, aR);
      const club = new THREE.Group(); club.position.set(0, -1.2, 0.1); aR.add(club);
      mesh(new THREE.CylinderGeometry(0.09, 0.12, 1.4, 8), dark, 0, 0, 0.5, club).rotation.x = Math.PI / 2;
      const headClub = mesh(new THREE.DodecahedronGeometry(0.45), std(0x3a3a46, { metalness: 0.6, roughness: 0.4 }), 0, 0, 1.3, club);
      for (let i = 0; i < 6; i++) { const s = mesh(new THREE.ConeGeometry(0.07, 0.3, 6), gold, 0, 0, 0, headClub); const a = i / 6 * Math.PI * 2; s.position.set(Math.cos(a) * 0.45, Math.sin(a) * 0.45, 0); s.rotation.z = a - Math.PI / 2; }
      const aura = glow(0xff1a3c, 6, 0.35); aura.position.y = 2.2; g.add(aura);
      M.parts = { body, head, aL, aR, em, jaw, aura, crown }; M.height = 4.0;
    },
  };

  // ---------- GLB models (Quaternius Ultimate Monsters, CC0) ----------
  // h = target height in metres, fly = hover height, clips = our state -> clip name
  const MODEL_DEFS = {
    imp:   { file: 'models/imp.glb',   h: 1.5, fly: 0,   clips: { walk: 'Walk', idle: 'Idle', windup: 'Weapon', hit: 'HitReact', die: 'Death' } },
    bat:   { file: 'models/bat.glb',   h: 1.0, fly: 1.5, clips: { walk: 'Fast_Flying', idle: 'Flying_Idle', windup: 'Headbutt', hit: 'HitReact', die: 'Death' } },
    ghost: { file: 'models/ghost.glb', h: 1.3, fly: 0.7, clips: { walk: 'Flying_Idle', idle: 'Flying_Idle', windup: 'Punch', hit: 'HitReact', die: 'Death' } },
    brute: { file: 'models/brute.glb', h: 2.2, fly: 0,   clips: { walk: 'Walk', idle: 'Idle', windup: 'Weapon', hit: 'HitReact', die: 'Death' } },
    boss:  { file: 'models/boss.glb',  h: 3.6, fly: 1.1, clips: { walk: 'Flying_Idle', idle: 'Flying_Idle', windup: 'Headbutt', hit: 'HitReact', die: 'Death' } },
  };
  const MODELS = {};
  W.MODELS = MODELS;
  let loadP = null;
  W.loadModels = function () {
    if (loadP) return loadP;
    if (/models=off/.test(location.search) || !THREE.GLTFLoader) return (loadP = Promise.resolve());
    const loader = new THREE.GLTFLoader();
    const v = window.BUILD ? '?v=' + window.BUILD : '';
    loadP = Promise.all(Object.entries(MODEL_DEFS).map(([type, d]) => new Promise(res => {
      loader.load(d.file + v, gltf => {
        const box = new THREE.Box3().setFromObject(gltf.scene);
        const size = box.getSize(new THREE.Vector3());
        const clips = {};
        gltf.animations.forEach(a => { clips[a.name.split('|').pop()] = a; });
        MODELS[type] = { scene: gltf.scene, clips, scale: d.h / size.y, minY: box.min.y, def: d };
        res();
      }, undefined, err => { console.warn('model', type, err && err.message); res(); });
    })));
    return loadP;
  };

  function buildModel(type, g, M) {
    const src = MODELS[type], d = src.def;
    const model = THREE.SkeletonUtils.clone(src.scene);
    model.scale.setScalar(src.scale);
    model.position.y = -src.minY * src.scale;
    model.traverse(o => {
      if (o.isMesh) {
        o.castShadow = !cheap; o.frustumCulled = false;
        o.material = o.material.clone();
        if (o.material.emissive) { o.material.emissive.setHex(0x000000); o.material.emissiveIntensity = 1; }
        o.material.roughness = Math.min(0.8, o.material.roughness ?? 0.8);
      }
    });
    g.add(model);
    const mixer = new THREE.AnimationMixer(model);
    const actions = {};
    for (const [st, name] of Object.entries(d.clips)) {
      const clip = src.clips[name]; if (!clip) continue;
      const a = mixer.clipAction(clip);
      if (st === 'die' || st === 'hit' || st === 'windup') { a.setLoop(THREE.LoopOnce); a.clampWhenFinished = true; }
      actions[st] = a;
    }
    M.model = model; M.mixer = mixer; M.actions = actions; M.cur = null;
    M.height = d.h; M.fly = d.fly; M.parts = {};
    // coloured rim glow under flyers so they read against a busy room
    if (d.fly) { const sh = glow(type === 'ghost' ? 0x47e6ff : (type === 'boss' ? 0xff3d2e : 0xff7a2a), d.h * (type === 'boss' ? 1.6 : 1.8), 0.35); sh.position.y = d.h * 0.5; g.add(sh); M.parts.aura = sh; }
    play(M, 'walk');
  }

  function play(M, st, fade) {
    if (!M.actions) return;
    const a = M.actions[st] || M.actions.idle; if (!a || M.cur === a) return;
    a.reset(); a.enabled = true; a.setEffectiveWeight(1);
    if (M.cur) a.crossFadeFrom(M.cur, fade ?? 0.18, false);
    a.play(); M.cur = a; M.curSt = st;
  }

  const DRAGON_PAL = {
    water: { deep: 'vec3(0.02,0.25,0.75)', mid: 'vec3(0.15,0.65,1.0)', foam: 'vec3(0.85,0.98,1.0)', skin: 0x5fd0ff, emis: 0x1677ff, horn: 0xe8fbff, hornE: 0x9fe6ff, glow: 0x8fe3ff },
    fire:  { deep: 'vec3(0.55,0.03,0.0)', mid: 'vec3(1.0,0.35,0.05)', foam: 'vec3(1.0,0.9,0.45)', skin: 0xff5a1a, emis: 0xff2a00, horn: 0xffe3a0, hornE: 0xffb347, glow: 0xff6a1a },
  };
  function makeDragon(kind) {
    const P = DRAGON_PAL[kind];
    const mat = new THREE.ShaderMaterial({
      uniforms: { uT: { value: 0 }, uFade: { value: 1 } },
      vertexShader: `varying vec2 vUv; varying vec3 vN; varying vec3 vV;
        void main(){ vUv=uv; vec4 mv=modelViewMatrix*vec4(position,1.0); vN=normalize(normalMatrix*normal); vV=normalize(-mv.xyz); gl_Position=projectionMatrix*mv; }`,
      fragmentShader: `uniform float uT; uniform float uFade; varying vec2 vUv; varying vec3 vN; varying vec3 vV;
        void main(){
        float fr = pow(1.0-abs(dot(vN,vV)), 2.0);
        float bands = 0.5+0.5*sin(vUv.x*60.0 - uT*18.0 + sin(vUv.y*6.2832)*2.0);
        float scale = smoothstep(0.55,1.0, 0.5+0.5*sin(vUv.x*140.0-uT*10.0)*sin(vUv.y*6.2832*4.0));
        vec3 deep = ${P.deep}, mid = ${P.mid}, foam = ${P.foam};
        vec3 c = mix(deep, mid, bands*0.7+0.3*fr);
        c = mix(c, foam, fr*0.8 + scale*0.25);
        float tailFade = smoothstep(0.0,0.25,vUv.x);
        gl_FragColor = vec4(c*1.25, (0.55+0.45*fr)*tailFade*uFade);
        }`,
      transparent: true, depthWrite: false, side: THREE.DoubleSide,
    });
    const body = new THREE.Mesh(new THREE.BufferGeometry(), mat); body.frustumCulled = false; scene.add(body);
    // dragon head: snout, jaw, horns, glowing eyes
    const head = new THREE.Group();
    const skin = new THREE.MeshStandardMaterial({ color: P.skin, emissive: P.emis, emissiveIntensity: 0.9, roughness: 0.15, transparent: true, opacity: 0.92 });
    const skull = new THREE.Mesh(new THREE.SphereGeometry(0.42, 18, 14), skin); skull.scale.set(1, 0.8, 1.2); head.add(skull);
    const snout = new THREE.Mesh(new THREE.ConeGeometry(0.3, 0.8, 14), skin); snout.rotation.x = Math.PI / 2; snout.position.z = 0.62; snout.scale.set(1, 1, 0.7); head.add(snout);
    const jaw = new THREE.Mesh(new THREE.ConeGeometry(0.22, 0.6, 12), skin); jaw.rotation.x = Math.PI / 2 + 0.45; jaw.position.set(0, -0.22, 0.45); head.add(jaw);
    const hornM = new THREE.MeshStandardMaterial({ color: P.horn, emissive: P.hornE, emissiveIntensity: 0.6 });
    [-1, 1].forEach(s => {
      const h = new THREE.Mesh(new THREE.ConeGeometry(0.07, 0.7, 8), hornM); h.position.set(0.2 * s, 0.3, -0.25); h.rotation.set(-1.0, 0, -0.35 * s); head.add(h);
      const e = glow(0xffffff, 0.35, 1); e.position.set(0.2 * s, 0.14, 0.3); head.add(e);
      const wh = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.005, 1.1, 5), hornM); wh.position.set(0.22 * s, -0.05, 0.75); wh.rotation.set(1.2, 0, 0.6 * s); head.add(wh);
    });
    head.add(glow(P.glow, 2.6, 0.55));
    head.traverse(o => { if (o.isMesh) o.userData.keep = true; });
    scene.add(head);
    return { body, mat, head };
  }

  function updateDragon(f, posAt, hd, BODY, R) {
    const hp = posAt(hd);
    f.head.position.copy(hp);
    f.head.lookAt(posAt(hd + 0.5));
    f.head.scale.setScalar(Math.min(1.15, 0.35 + hd * 0.12));
    // body curve: from max(0, head-9m) to head
    const pts = [];
    const L = Math.min(hd, BODY);
    for (let i = 0; i <= 16; i++) pts.push(posAt(hd - L + L * i / 16));
    if (L > 0.3) {
      const curve = new THREE.CatmullRomCurve3(pts);
      const tube = new THREE.TubeGeometry(curve, 64, R * Math.min(1, 0.4 + hd * 0.1), 10, false);
      // taper: shrink radius toward the tail
      const pa = tube.attributes.position, uv = tube.attributes.uv, tmp = new THREE.Vector3();
      for (let i = 0; i < pa.count; i++) {
        const u = uv.getX(i), c = curve.getPointAt(Math.min(1, u)); tmp.fromBufferAttribute(pa, i).sub(c).multiplyScalar(0.25 + 0.75 * u).add(c); pa.setXYZ(i, tmp.x, tmp.y, tmp.z);
      }
      f.body.geometry.dispose(); f.body.geometry = tube;
    }
    f.mat.uniforms.uT.value = f.t;
    return hp;
  }

  // ---------- public: setup ----------
  W.init = function (canvas) {
    renderer = new THREE.WebGLRenderer({ canvas, alpha: true, antialias: !cheap, powerPreference: 'high-performance' });
    renderer.setClearColor(0x000000, 0);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, cheap ? 1 : 1.5));
    renderer.shadowMap.enabled = !cheap; renderer.shadowMap.type = THREE.PCFShadowMap;
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.1;
    scene = new THREE.Scene();
    camera = new THREE.PerspectiveCamera(58, 1, 0.1, 120);
    camera.position.set(0, 1.55, 0); camera.lookAt(0, 0.9, -12);
    W.baseQuat = camera.quaternion.clone();

    scene.add(new THREE.HemisphereLight(0xdfe8ff, 0x3a2a40, 1.6));
    const sun = new THREE.DirectionalLight(0xfff1dd, 2.6);
    sun.position.set(6, 14, 4); sun.target.position.set(0, 0, -12);
    sun.castShadow = !cheap; sun.shadow.mapSize.set(1024, 1024);
    Object.assign(sun.shadow.camera, { left: -14, right: 14, top: 18, bottom: -18, near: 1, far: 50 });
    scene.add(sun); scene.add(sun.target);
    W.fillLight = new THREE.PointLight(0xffffff, 0, 30, 1.6); W.fillLight.position.set(0, 2, -4); scene.add(W.fillLight);

    // invisible floor that only shows shadows => monsters look grounded in the room
    const floor = new THREE.Mesh(new THREE.PlaneGeometry(60, 60), new THREE.ShadowMaterial({ opacity: 0.38 }));
    floor.rotation.x = -Math.PI / 2; floor.position.z = -12; floor.receiveShadow = true; scene.add(floor);

    glowTex = makeGlowTex();
    particles = makeParticles(cheap ? 900 : 1800); scene.add(particles.pts);
    W.particles = particles;

    // spawn portal
    const portal = new THREE.Group(); portal.position.set(0, 0.02, -tune.spawnDepth); scene.add(portal);
    const ringM = new THREE.MeshBasicMaterial({ color: 0x9b30ff, transparent: true, opacity: 0.55, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide });
    const ring = new THREE.Mesh(new THREE.RingGeometry(3.2, 3.6, 64), ringM); ring.rotation.x = -Math.PI / 2; portal.add(ring);
    const ring2 = new THREE.Mesh(new THREE.RingGeometry(1.6, 1.75, 6), ringM.clone()); ring2.rotation.x = -Math.PI / 2; portal.add(ring2);
    const disc = new THREE.Mesh(new THREE.CircleGeometry(3.2, 48), new THREE.MeshBasicMaterial({ color: 0x14001f, transparent: true, opacity: 0.55, depthWrite: false }));
    disc.rotation.x = -Math.PI / 2; disc.position.y = -0.005; portal.add(disc);
    const pglow = glow(0x9b30ff, 9, 0.35); pglow.position.y = 1.2; portal.add(pglow);
    W.portal = { g: portal, ring, ring2, pglow };
    W.resize();
  };

  W.resize = function () {
    const w = window.innerWidth, h = window.innerHeight;
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    // keep a similar horizontal view on portrait phones
    camera.fov = w < h ? 78 : 58;
    camera.updateProjectionMatrix();
    particles.pts.material.uniforms.uScale.value = h * 0.5;
  };

  W.laneHalfWidth = function (z) { return Math.max(1.2, Math.abs(z) * Math.tan(THREE.MathUtils.degToRad(camera.fov * camera.aspect * 0.5 * (window.innerWidth < window.innerHeight ? 0.42 : 0.38)))); };

  // ---------- monsters ----------
  W.spawn = function (type, mult) {
    const def = MONSTERS[type];
    const g = new THREE.Group();
    const M = { type, def, g, hp: def.hp * mult, maxHp: def.hp * mult, speed: def.speed * (0.9 + mult * 0.1), state: 'walk', t: 0, atkT: def.atkEvery * rand(0.4, 0.9), windup: 0, stun: 0, phase: Math.random() * 6, flash: 0, dead: false, knock: 0, summoned: false };
    if (MODELS[type]) buildModel(type, g, M); else BUILD[type](g, M);
    if (type === 'boss' && !M.model) g.scale.setScalar(1.25);
    const z = -tune.spawnDepth;
    g.position.set(type === 'boss' ? 0 : rand(-2.4, 2.4), (M.fly || 0), z);
    g.scale.multiplyScalar(0.01);
    M.spawnT = 0.6; M.targetScale = type === 'boss' && !M.model ? 1.25 : 1;
    M.lane = type === 'boss' ? 0 : rand(-0.85, 0.85);
    // hp bar
    const barBg = new THREE.Sprite(new THREE.SpriteMaterial({ color: 0x000000, transparent: true, opacity: 0.55, depthWrite: false }));
    const bar = new THREE.Sprite(new THREE.SpriteMaterial({ color: type === 'boss' ? 0xff2d55 : 0xff5050, depthWrite: false }));
    barBg.center.set(0, 0.5); bar.center.set(0, 0.5);
    M.barW = type === 'boss' ? 2.2 : 0.9;
    barBg.scale.set(M.barW + 0.06, 0.13, 1); bar.scale.set(M.barW, 0.08, 1);
    const barG = new THREE.Group(); barG.add(barBg); barG.add(bar); barBg.position.x = -(M.barW + 0.06) / 2; bar.position.x = -M.barW / 2; bar.position.z = 0.01;
    barG.position.y = M.height + 0.25 - (M.fly ? M.fly * 0 : 0); g.add(barG);
    if (type === 'boss') barG.visible = false; // boss uses the big HUD bar
    M.bar = bar; M.barG = barG;
    // tell marker "!"
    const tell = glow(0xff2020, 0.0, 1); tell.position.y = M.height + 0.6; g.add(tell); M.tell = tell;
    scene.add(g); monsters.push(M);
    particles.burst(g.position.x, 0.6, z, 0xb04dff, 30, 3, 0.5, 0.8, -1);
    return M;
  };

  function removeMonster(M) {
    scene.remove(M.g);
    M.g.traverse(o => { if (o.geometry) o.geometry.dispose(); });
    const i = monsters.indexOf(M); if (i >= 0) monsters.splice(i, 1);
  }

  W.damage = function (M, dmg, opts) {
    if (M.dead) return false;
    M.hp -= dmg; M.flash = 0.15;
    if (opts && opts.stun) M.stun = Math.max(M.stun, opts.stun);
    if (opts && opts.knock) M.knock = opts.knock;
    const p = M.g.position;
    particles.burst(p.x, p.y + M.height * 0.5, p.z, opts && opts.color || 0xffffff, 10, 3, 0.25, 0.4, 2);
    W.onHitText && W.onHitText(M, Math.round(dmg));
    if (M.hp <= 0) { M.dead = true; M.state = 'die'; M.t = 0; if (M.model) play(M, 'die', 0.08); return true; }
    if (M.model && M.state !== 'windup' && M.type !== 'boss') { play(M, 'hit', 0.05); M.hitT = 0.35; }
    return false;
  };

  W.alive = () => monsters.filter(m => !m.dead);
  W.nearest = function (n) {
    return W.alive().filter(m => m.spawnT <= 0.3).sort((a, b) => -a.g.position.z + b.g.position.z).slice(0, n || 1);
  };

  function updateMonster(M, dt, G) {
    const p = M.g.position, P = M.parts, def = M.def;
    M.t += dt; M.phase += dt;
    if (M.spawnT > 0) { M.spawnT -= dt; const k = 1 - Math.max(0, M.spawnT) / 0.6; M.g.scale.setScalar(M.targetScale * (0.01 + 0.99 * (1 - Math.pow(1 - k, 3)))); return; }
    // flash on hit
    if (M.flash > 0) { M.flash -= dt; }
    M.g.traverse(o => { if (o.isMesh && o.material.emissive && !o.userData.keep) { if (o.userData.e0 === undefined) { o.userData.e0 = o.material.emissive.getHex(); o.userData.i0 = o.material.emissiveIntensity; } if (M.flash > 0) { o.material.emissive.setHex(0xffffff); o.material.emissiveIntensity = 0.22 * (M.flash / 0.15); } else { o.material.emissive.setHex(o.userData.e0); o.material.emissiveIntensity = o.userData.i0; } } });

    if (M.mixer) M.mixer.update(dt);
    if (M.state === 'die' && M.model) {
      const DUR = 1.05;
      if (M.t > 0.7) { const k = (M.t - 0.7) / (DUR - 0.7); M.g.scale.setScalar(M.targetScale * Math.max(0.01, 1 - k)); p.y += dt * 1.5; }
      if (M.t > DUR) {
        particles.burst(p.x, p.y + M.height * 0.4, p.z, 0xff8a3d, M.type === 'boss' ? 160 : 40, M.type === 'boss' ? 9 : 4, M.type === 'boss' ? 1.4 : 0.6, 1.0, -0.5);
        particles.burst(p.x, p.y + M.height * 0.4, p.z, 0x7a2bff, 25, 2.5, 0.8, 1.2, -1);
        removeMonster(M);
      }
      return;
    }
    if (M.state === 'die') {
      const k = M.t / 0.55;
      M.g.scale.setScalar(M.targetScale * Math.max(0.01, 1 - k));
      M.g.rotation.y += dt * 12; p.y += dt * 1.2;
      if (M.t > 0.55) {
        particles.burst(p.x, p.y + M.height * 0.4, p.z, 0xff8a3d, M.type === 'boss' ? 160 : 40, M.type === 'boss' ? 9 : 4, M.type === 'boss' ? 1.4 : 0.6, 1.0, -0.5);
        particles.burst(p.x, p.y + M.height * 0.4, p.z, 0x7a2bff, 25, 2.5, 0.8, 1.2, -1);
        removeMonster(M);
      }
      return;
    }

    if (M.knock > 0) { p.z -= M.knock * dt * 3; M.knock = Math.max(0, M.knock - dt * 8); }
    const dist = -p.z;
    const stopAt = def.kind === 'ranged' ? def.holdAt : (def.kind === 'boss' ? tune.attackRange + 2.4 : tune.attackRange + (M.lane + 1) * 0.35);
    const stunned = M.stun > 0; if (stunned) M.stun -= dt;
    const lw = W.laneHalfWidth(p.z);
    const tx = M.lane * lw * (def.kind === 'flyer' ? 1 + 0.35 * Math.sin(M.phase * 2.2) : 1);

    if (!stunned) {
      if (dist > stopAt && M.state !== 'windup') {
        M.state = 'walk';
        p.z += M.speed * tune.difficulty * dt;
        p.x += (tx - p.x) * Math.min(1, dt * 1.5);
      } else if (M.state === 'walk') { M.state = 'idle'; M.atkT = def.atkEvery * 0.5; }
      if (M.state === 'idle') {
        p.x += (tx - p.x) * Math.min(1, dt * 1.5);
        M.atkT -= dt;
        if (M.atkT <= 0) { M.state = 'windup'; M.windup = def.kind === 'boss' ? 1.5 : (def.kind === 'ranged' ? 0.9 : 0.55); M.wu0 = M.windup; }
      }
      if (M.state === 'windup') {
        M.windup -= dt;
        if (M.windup <= 0) {
          M.state = 'idle'; M.atkT = def.atkEvery * rand(0.85, 1.15);
          if (def.kind === 'ranged') W.fireOrb(M, G);
          else G.hurtPlayer(def.dmg * (0.75 + 0.25 * tune.difficulty), M);
          if (def.kind === 'boss') { shake = 0.9; particles.burst(p.x, 0.1, p.z + 1.6, 0xffb347, 60, 6, 0.6, 0.7, 6); }
        }
      }
    }

    // animation
    const walking = M.state === 'walk' && !stunned;
    const sw = walking ? Math.sin(M.phase * 9) : 0;
    const wu = M.state === 'windup' ? 1 - M.windup / M.wu0 : 0;
    M.tell.scale.setScalar(M.state === 'windup' ? 0.5 + 0.25 * Math.sin(M.phase * 30) : 0);
    if (stunned) { M.g.rotation.z = Math.sin(M.phase * 25) * 0.08; } else M.g.rotation.z = 0;
    M.g.lookAt(0, p.y, 0);
    if (M.model) {
      if (M.hitT > 0) M.hitT -= dt;
      const want = M.state === 'windup' ? 'windup' : (M.hitT > 0 ? 'hit' : (walking ? 'walk' : 'idle'));
      if (want === 'windup' && M.curSt !== 'windup') {
        const a = M.actions.windup; if (a) a.timeScale = a.getClip().duration / (M.wu0 + 0.25);
      }
      play(M, want);
      if (M.mixer) M.mixer.timeScale = stunned ? 0.15 : 1;
      if (M.fly) p.y = M.fly + Math.sin(M.phase * (M.type === 'bat' ? 3 : 1.6)) * (M.type === 'boss' ? 0.15 : 0.25);
      else p.y = 0;
      if (M.parts.aura) M.parts.aura.material.opacity = 0.25 + 0.1 * Math.sin(M.phase * 3) + wu * 0.5;
      M.bar.scale.x = Math.max(0.001, M.barW * Math.max(0, M.hp) / M.maxHp);
      M.bar.position.x = -M.barW / 2;
      if (M.type === 'boss' && !M.summoned && M.hp < M.maxHp * 0.5) { M.summoned = true; G.bossSummon(); }
      return;
    }
    if (P.lL) { P.lL.rotation.x = sw * 0.6; P.lR.rotation.x = -sw * 0.6; }
    if (M.type === 'imp') {
      p.y = walking ? Math.abs(Math.sin(M.phase * 9)) * 0.15 : 0;
      P.aL.rotation.x = -sw * 0.8 - wu * 2.4; P.aR.rotation.x = sw * 0.8 - wu * 2.4;
      P.body.scale.y = 1 - wu * 0.15;
    } else if (M.type === 'bat') {
      const f = Math.sin(M.phase * 22);
      P.wL.rotation.y = f * 0.9; P.wR.rotation.y = -f * 0.9;
      p.y = M.fly + Math.sin(M.phase * 3) * 0.3 + (wu > 0 ? -wu * 0.4 : 0);
      P.ember.material.opacity = 0.5 + 0.3 * Math.sin(M.phase * 8);
    } else if (M.type === 'ghost') {
      p.y = M.fly + Math.sin(M.phase * 1.8) * 0.18;
      P.body.rotation.z = Math.sin(M.phase * 2) * 0.12;
      P.em.emissiveIntensity = 3 + wu * 10;
      P.orb.scale.setScalar(wu * 0.9);
      P.halo.material.opacity = 0.3 + wu * 0.4;
    } else if (M.type === 'brute') {
      p.y = walking ? Math.abs(Math.sin(M.phase * 4.5)) * 0.08 : 0;
      P.aL.rotation.x = -sw * 0.4; P.aR.rotation.x = sw * 0.4 - wu * 2.8;
      P.body.rotation.x = -wu * 0.2;
    } else if (M.type === 'boss') {
      p.y = Math.sin(M.phase * 1.4) * 0.05;
      P.aR.rotation.x = -wu * 3.0; P.aL.rotation.x = -wu * 0.6 + Math.sin(M.phase) * 0.1;
      P.aura.material.opacity = 0.3 + 0.2 * Math.sin(M.phase * 3) + wu * 0.4;
      P.em.emissiveIntensity = 3 + wu * 8;
      P.crown.rotation.y = Math.sin(M.phase) * 0.1;
    }
    if (P.em && M.type !== 'ghost' && M.type !== 'boss') P.em.emissiveIntensity = 2.5 + wu * 8;
    M.bar.scale.x = Math.max(0.001, M.barW * Math.max(0, M.hp) / M.maxHp);
    M.bar.position.x = -M.barW / 2;
    if (M.type === 'boss' && !M.summoned && M.hp < M.maxHp * 0.5) { M.summoned = true; G.bossSummon(); }
  }

  // ---------- effects ----------
  const HAND = new THREE.Vector3(0, 1.0, -2.6);
  function target(M) { const p = M.g.position; return new THREE.Vector3(p.x, p.y + M.height * 0.55 * M.targetScale, p.z); }

  W.fireOrb = function (M, G) {
    const s = glow(0x5ffff0, 0.9, 1); const core = glow(0xffffff, 0.35, 1); s.add(core);
    s.position.copy(target(M)); scene.add(s);
    fx.push({ kind: 'orb', obj: s, t: 0, from: s.position.clone(), dmg: M.def.dmg, G });
  };

  W.cast = function (j, G) {
    const list = W.nearest(9);
    const flashC = new THREE.Color(j.color);
    W.fillLight.color.copy(flashC); W.fillLight.intensity = 25;
    if (j.id === 'fire') {
      const tgt = list[0];
      const ball = new THREE.Group();
      const core = new THREE.Mesh(new THREE.SphereGeometry(0.16, 16, 12), new THREE.MeshBasicMaterial({ color: 0xffe9a0 }));
      ball.add(core); ball.add(glow(0xff3d00, 2.6, 0.9)); ball.add(glow(0xff8a2a, 1.4, 1)); ball.add(glow(0xfff0c0, 0.6, 1));
      ball.position.copy(HAND); scene.add(ball);
      const to = tgt ? target(tgt) : new THREE.Vector3(0, 1.2, -14);
      fx.push({ kind: 'fire', obj: ball, t: 0, from: HAND.clone(), to, tgt, dur: Math.max(0.35, to.length() / 22) });
      Sfx.fire();
    } else if (j.id === 'water') {
      const tgt = list[0];
      const to = tgt ? target(tgt) : new THREE.Vector3(0, 1.2, -14);
      const dir = to.clone().sub(HAND).normalize();
      const { body, mat, head } = makeDragon('water');
      fx.push({ kind: 'water', body, mat, head, t: 0, dir, hit: new Set(), len: 30, trail: [] });
      Sfx.water();
    } else if (j.id === 'thunder') {
      const chain = list.slice(0, 4);
      const pts = [HAND.clone()];
      chain.forEach(m => pts.push(target(m)));
      if (chain.length === 0) pts.push(new THREE.Vector3(rand(-2, 2), 3, -12));
      for (let k = 0; k < 3; k++) {
        const path = [];
        for (let i = 0; i < pts.length - 1; i++) {
          const a = pts[i], b = pts[i + 1];
          for (let s = 0; s < 10; s++) { const v = a.clone().lerp(b, s / 10); if (s) v.add(new THREE.Vector3(rand(-0.35, 0.35), rand(-0.35, 0.35), rand(-0.35, 0.35))); path.push(v); }
        }
        path.push(pts[pts.length - 1]);
        const geo = new THREE.BufferGeometry().setFromPoints(path);
        const line = new THREE.Line(geo, new THREE.LineBasicMaterial({ color: k ? 0xc8a8ff : 0xffffff, transparent: true, opacity: 1, blending: THREE.AdditiveBlending }));
        scene.add(line); fx.push({ kind: 'bolt', obj: line, t: 0, dur: 0.35 + k * 0.08 });
        if (k === 0) path.forEach((v, i) => { if (i % 2) return; const s = glow(i % 4 ? 0xb48cff : 0xffffff, i % 4 ? 0.9 : 0.5, 0.9); s.position.copy(v); scene.add(s); fx.push({ kind: 'bolt', obj: s, t: 0, dur: 0.4 }); });
      }
      chain.forEach((m, i) => { const p = target(m); particles.burst(p.x, p.y, p.z, 0xd9c2ff, 30, 5, 0.4, 0.5, 0); W.damage(m, 45 - i * 5, { stun: 1.6, color: 0xc8a8ff }); });
      G.flash('#c8a8ff', 0.35); Sfx.zap();
    } else if (j.id === 'wind') {
      const tg = list.slice(0, 3);
      for (let i = 0; i < 3; i++) {
        const blade = new THREE.Mesh(new THREE.TorusGeometry(0.5, 0.06, 6, 24, Math.PI * 0.9), new THREE.MeshBasicMaterial({ color: 0xbfffe6, transparent: true, opacity: 0.9, blending: THREE.AdditiveBlending, side: THREE.DoubleSide }));
        blade.add(glow(0x7dffc0, 1.4, 0.6));
        const from = HAND.clone().add(new THREE.Vector3((i - 1) * 0.6, 0, 0));
        blade.position.copy(from); scene.add(blade);
        const m = tg[i] || tg[0];
        const to = m ? target(m) : new THREE.Vector3((i - 1) * 4, 1.2, -14);
        fx.push({ kind: 'blade', obj: blade, t: -i * 0.07, from, to, tgt: m, dur: Math.max(0.3, to.length() / 26), curve: (i - 1) * 2.2 });
      }
      Sfx.wind();
    } else if (j.id === 'ult') {
      // a big fire dragon loops above the monsters, then dives into them
      const { body, mat, head } = makeDragon('fire');
      head.scale.setScalar(1.6);
      fx.push({ kind: 'ult', body, mat, head, t: 0, dur: 2.6, hit: false });
      G.flash('#ff2d55', 0.6); Sfx.ult(); shake = 0.6;
    }
    // casting burst from the hands
    particles.burst(HAND.x, HAND.y, HAND.z - 0.3, j.color, 40, 3, 0.15, 0.5, 0);
  };

  function updateFx(dt, G) {
    for (let i = fx.length - 1; i >= 0; i--) {
      const f = fx[i]; f.t += dt; let done = false;
      if (f.kind === 'fire') {
        const k = Math.min(1, f.t / f.dur);
        if (f.tgt && !f.tgt.dead) f.to.copy(target(f.tgt));
        f.obj.position.lerpVectors(f.from, f.to, k); f.obj.position.y += Math.sin(k * Math.PI) * 0.6;
        f.obj.scale.setScalar(1 + k * 0.6);
        particles.emit(f.obj.position.x, f.obj.position.y, f.obj.position.z, rand(-0.5, 0.5), rand(0, 1), rand(-0.5, 0.5), new THREE.Color(Math.random() < 0.5 ? 0xff6a1a : 0xffc04d), 0.35, 0.5, -1);
        if (k >= 1) {
          const c = f.obj.position;
          particles.burst(c.x, c.y, c.z, 0xff6a1a, 90, 7, 0.7, 0.9, -1.5);
          particles.burst(c.x, c.y, c.z, 0xfff1b0, 30, 4, 0.5, 0.5, 0);
          W.alive().forEach(m => { const d = target(m).distanceTo(c); if (d < 3.6) W.damage(m, 75 * (1 - d / 6), { color: 0xff6a1a }); });
          W.fillLight.position.copy(c); W.fillLight.color.set(0xff7a2a); W.fillLight.intensity = 120;
          shake = Math.max(shake, 0.35); Sfx.boom(); done = true;
        }
      } else if (f.kind === 'water') {
        const speed = 24, headD = f.t * speed;
        const right = new THREE.Vector3().crossVectors(f.dir, new THREE.Vector3(0, 1, 0)).normalize();
        const posAt = d => HAND.clone().addScaledVector(f.dir, d).addScaledVector(right, Math.sin(d * 0.5) * 0.7).add(new THREE.Vector3(0, Math.sin(d * 0.8) * 0.4, 0));
        const hd = Math.min(headD, f.len + 6);
        const hp = updateDragon(f, posAt, hd, 9, 0.32);
        f.mat.uniforms.uT.value = f.t;
        for (let k = 0; k < 3; k++) particles.emit(hp.x + rand(-0.3, 0.3), hp.y + rand(-0.3, 0.3), hp.z, rand(-1.5, 1.5), rand(-0.5, 2), rand(-1, 1), new THREE.Color(Math.random() < 0.5 ? 0x9fe6ff : 0xffffff), 0.25, 0.7, 4);
        W.alive().forEach(m => { if (!f.hit.has(m) && target(m).distanceTo(hp) < 1.8) { f.hit.add(m); W.damage(m, 60, { knock: 3, color: 0x4fc3ff }); particles.burst(hp.x, hp.y, hp.z, 0xbfefff, 30, 5, 0.35, 0.6, 5); } });
        if (headD > f.len) { const k = Math.max(0, 1 - (headD - f.len) / 8); f.mat.uniforms.uFade.value = k; f.head.traverse(o => { if (o.material) { o.material.transparent = true; o.material.opacity = Math.min(o.material.opacity, k); } }); }
        if (headD > f.len + 8) { scene.remove(f.body); f.body.geometry.dispose(); scene.remove(f.head); done = true; }
      } else if (f.kind === 'bolt') {
        f.obj.material.opacity = Math.max(0, 1 - f.t / f.dur) * (Math.random() < 0.5 ? 1 : 0.4);
        if (f.t > f.dur) { scene.remove(f.obj); if (!f.obj.isSprite) f.obj.geometry.dispose(); done = true; }
      } else if (f.kind === 'blade') {
        if (f.t < 0) continue;
        const k = Math.min(1, f.t / f.dur);
        if (f.tgt && !f.tgt.dead) f.to.copy(target(f.tgt));
        f.obj.position.lerpVectors(f.from, f.to, k); f.obj.position.x += Math.sin(k * Math.PI) * f.curve;
        f.obj.rotation.z += dt * 25; f.obj.rotation.x = Math.PI / 2.4;
        particles.emit(f.obj.position.x, f.obj.position.y, f.obj.position.z, 0, 0, 0, new THREE.Color(0x7dffc0), 0.25, 0.3, 0);
        if (k >= 1) { if (f.tgt && !f.tgt.dead) W.damage(f.tgt, 42, { color: 0x7dffc0 }); const c = f.obj.position; particles.burst(c.x, c.y, c.z, 0xbfffe6, 25, 4, 0.3, 0.4, 0); scene.remove(f.obj); done = true; }
      } else if (f.kind === 'ult') {
        const k = f.t / f.dur;
        // path parameter d (metres along the path): rises from behind the player, loops over the field, dives at the centre
        const posAt = d => {
          const u = d / 40;
          if (u < 0.25) { const q = u / 0.25; return new THREE.Vector3(-7 + q * 1.5, 0.5 + q * 3.3, -7 - q * 7); }
          if (u < 0.8) { const q = (u - 0.25) / 0.55, a = q * Math.PI * 2 - Math.PI * 0.75; return new THREE.Vector3(Math.cos(a) * 6.5 + 0.5, 3.8 + Math.sin(q * Math.PI * 2) * 0.8, -15 + Math.sin(a) * 3.5); }
          const s = posAt.end || (posAt.end = new THREE.Vector3(Math.cos(Math.PI * 1.25) * 6.5 + 0.5, 3.8, -15 + Math.sin(Math.PI * 1.25) * 3.5));
          const q = Math.min(1.4, (u - 0.8) / 0.2); return new THREE.Vector3(s.x + q * (0 - s.x), s.y - q * 3, s.z + q * (-10 - s.z));
        };
        const hd = Math.min(46, k * 46);
        const hp = updateDragon(f, posAt, hd, 14, 0.85);
        f.head.scale.setScalar(2.4);
        for (let j = 0; j < 4; j++) particles.emit(hp.x + rand(-0.6, 0.6), hp.y + rand(-0.6, 0.6), hp.z + rand(-0.6, 0.6), rand(-2, 2), rand(-1, 2), rand(-2, 2), new THREE.Color(Math.random() < 0.5 ? 0xff3d00 : 0xffc04d), 0.7, 0.8, -1);
        W.fillLight.position.copy(hp); W.fillLight.color.set(0xff4a1a); W.fillLight.intensity = 140;
        if (!f.hit && k > 0.86) {
          f.hit = true;
          W.alive().forEach(m => { W.damage(m, m.type === 'boss' ? 260 : 220, { color: 0xff3d00, stun: 1 }); const t = target(m); particles.burst(t.x, t.y, t.z, 0xff6a1a, 50, 7, 0.8, 1.0, -1); });
          particles.burst(hp.x, hp.y, hp.z, 0xffe08a, 120, 10, 1.0, 1.0, -1);
          shake = 0.8; Sfx.boom();
        }
        if (k > 0.86) { const q = Math.max(0, 1 - (k - 0.86) / 0.14); f.mat.uniforms.uFade.value = q; f.head.traverse(o => { if (o.material) { o.material.transparent = true; o.material.opacity = Math.min(o.material.opacity, q); } }); }
        if (k >= 1) { scene.remove(f.body); f.body.geometry.dispose(); scene.remove(f.head); done = true; }
      } else if (f.kind === 'orb') {
        const dur = 1.6, k = Math.min(1, f.t / dur);
        const to = new THREE.Vector3(0, 1.4, -0.6);
        f.obj.position.lerpVectors(f.from, to, k * k);
        f.obj.scale.setScalar(0.9 + k * 1.6);
        particles.emit(f.obj.position.x, f.obj.position.y, f.obj.position.z, rand(-0.3, 0.3), rand(-0.3, 0.3), rand(-0.3, 0.3), new THREE.Color(0x5ffff0), 0.3, 0.5, 0);
        if (k >= 1) { scene.remove(f.obj); f.G.hurtPlayer(f.dmg * (0.75 + 0.25 * tune.difficulty), null); done = true; }
      }
      if (done) fx.splice(i, 1);
    }
  }

  W.clearAll = function () {
    while (monsters.length) removeMonster(monsters[0]);
    fx.forEach(f => { [f.obj, f.head, f.body, ...(f.segs || [])].forEach(o => o && scene.remove(o)); });
    fx.length = 0;
  };

  W.update = function (dt, G) {
    clockT += dt;
    for (let i = monsters.length - 1; i >= 0; i--) updateMonster(monsters[i], dt, G);
    updateFx(dt, G);
    particles.update(dt);
    W.fillLight.intensity *= Math.pow(0.02, dt);
    const P = W.portal; P.ring.rotation.z += dt * 0.4; P.ring2.rotation.z -= dt * 0.9;
    P.pglow.material.opacity = 0.25 + 0.12 * Math.sin(clockT * 2.5);
    if (Math.random() < 0.5) particles.emit(rand(-3, 3), 0.05, -tune.spawnDepth + rand(-1.5, 1.5), 0, rand(0.5, 1.6), 0, new THREE.Color(0xa64dff), 0.35, 1.4, -0.2);
    // camera shake
    shake = Math.max(0, shake - dt * 1.6);
    camera.quaternion.copy(W.baseQuat);
    if (shake > 0) { camera.rotateX((Math.random() - 0.5) * shake * 0.05); camera.rotateY((Math.random() - 0.5) * shake * 0.05); }
  };
  W.shake = v => { shake = Math.max(shake, v); };
  W.render = function () { renderer.render(scene, camera); };
  W.project = function (v) { const p = v.clone().project(camera); return { x: (p.x + 1) / 2 * window.innerWidth, y: (1 - p.y) / 2 * window.innerHeight, behind: p.z > 1 }; };
  W.target = target;
  window.World = W;
})();
