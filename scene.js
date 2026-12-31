import * as THREE from './vendor/three.module.min.js';

const H = 2.4, W = 12, D = 8;
const calm = matchMedia('(prefers-reduced-motion: reduce)');
const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const smooth = (v, a = 0, b = 1) => { const t = clamp((v - a) / (b - a)); return t * t * (3 - 2 * t); };
const mix = (a, b, t) => a + (b - a) * t;

/* One shot per scroll step: active floor, look-at offset, camera angles, size to fit, sky colour, night amount */
const shots = [
  { f: 0, y: 4.4, x: 0, z: 0, az: 42, el: 20, w: 19.5, h: 18, sky: '#ffd400', night: 0 },
  { f: 0, x: 0, z: 0, az: 36, el: 38, w: 17.5, h: 12, sky: '#ffcb1f', night: 0 },
  { f: 1, x: 0, z: 0, az: 48, el: 46, w: 17, h: 12, sky: '#ffb53a', night: .1 },
  { f: 2, x: 0, z: 0, az: 56, el: 38, w: 17, h: 12, sky: '#ff9650', night: .25 },
  { f: 3, x: 0, z: 0, az: 38, el: 42, w: 17, h: 12, sky: '#ee6a55', night: .45 },
  { f: 4, x: 0, z: .3, az: 34, el: 36, w: 17.5, h: 12, sky: '#96395a', night: .65 },
  { f: 4, x: 3.6, z: -2, az: 6, el: 30, w: 9, h: 6.6, sky: '#54284e', night: .8 },
  { f: 5, x: 0, z: 0, az: 44, el: 44, w: 17, h: 12, sky: '#27202c', night: .92 },
  { f: 6, x: 0, z: 0, az: 36, el: 38, w: 17, h: 12, sky: '#141414', night: 1 }
].map(s => ({ y: (4 - s.f) * H - .1, ...s, color: new THREE.Color(s.sky) }));

export function start(canvas, getStep) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  const scene = new THREE.Scene(), sky = new THREE.Color('#ffd400');
  scene.background = sky;
  const camera = new THREE.PerspectiveCamera(28, 1, 1, 200);

  const std = (color, o = {}) => new THREE.MeshStandardMaterial({ color, roughness: .85, ...o });
  const M = {
    white: std('#f6f4ee'), floor: std('#e4e0d6'), ink: std('#1c1c1e'), grey: std('#a3a19a'), dark: std('#4a494d'),
    yellow: std('#ffd400'), red: std('#e4002b'), blue: std('#4d7df0'), green: std('#4f8a52'), skin: std('#b98259'),
    lamp: std('#ffd400', { emissive: '#ffc400', emissiveIntensity: .3 }), stop: std('#e4002b', { emissive: '#e4002b', emissiveIntensity: .6 }),
    screen: std('#ffffff', { emissive: '#dfe9ff', emissiveIntensity: .3 }),
    glass: std('#cfe3ea', { transparent: true, opacity: .2, roughness: .1, depthWrite: false })
  };
  const G = {
    box: new THREE.BoxGeometry(1, 1, 1).translate(0, .5, 0), cyl: new THREE.CylinderGeometry(.5, .5, 1, 20).translate(0, .5, 0),
    ball: new THREE.SphereGeometry(.5, 18, 12), cone: new THREE.ConeGeometry(.5, 1, 20).translate(0, .5, 0)
  };

  /* Static parts are collected per shape and material, then drawn as instances */
  const floors = [];
  const dummy = new THREE.Object3D();
  function floor(build) {
    const i = floors.length, group = new THREE.Group(), parts = {};
    group.position.y = (4 - i) * H;
    const put = (shape, mat, sx, sy, sz, x, y, z, ry = 0, rx = 0) => {
      dummy.position.set(x, y, z); dummy.rotation.set(rx, ry, 0); dummy.scale.set(sx, sy, sz); dummy.updateMatrix();
      (parts[shape + ' ' + mat] ||= []).push(dummy.matrix.clone());
    };
    const mesh = (shape, mat, sx, sy, sz, x, y, z, parent = group) => {
      const m = new THREE.Mesh(G[shape], typeof mat === 'string' ? M[mat] : mat);
      m.scale.set(sx, sy, sz); m.position.set(x, y, z); m.castShadow = true; parent.add(m); return m;
    };
    const person = (mat, x, z, y = 0) => { put('cyl', mat, .32, .62, .32, x, y, z); put('ball', 'skin', .27, .27, .27, x, y + .77, z); };
    const walker = mat => { const g = new THREE.Group(); mesh('cyl', mat, .32, .62, .32, 0, 0, 0, g); mesh('ball', 'skin', .27, .27, .27, 0, .77, 0, g); group.add(g); return g; };
    const animate = build({ group, put, mesh, person, walker });
    for (const key in parts) {
      const [shape, mat] = key.split(' '), list = parts[key];
      const m = new THREE.InstancedMesh(G[shape], M[mat], list.length);
      list.forEach((mx, k) => m.setMatrixAt(k, mx));
      m.castShadow = mat !== 'glass' && mat !== 'floor'; m.receiveShadow = mat !== 'glass';
      if (mat === 'glass') m.renderOrder = 2;
      group.add(m);
    }
    scene.add(group);
    floors.push({ group, animate, y: group.position.y });
  }
  function slab(put) {
    put('box', 'ink', W + .5, .22, D + .5, 0, -.24, 0);
    put('box', 'floor', W, .02, D, 0, -.02, 0);
  }
  function shell(put, base) {
    slab(put);
    const top = H - .24;
    if (base) {
      put('box', 'dark', W, top, .2, 0, 0, -D / 2 + .1); put('box', 'dark', .2, top, D, -W / 2 + .1, 0, 0);
    } else {
      put('box', 'white', W, .6, .2, 0, 0, -D / 2 + .1); put('box', 'white', W, .35, .2, 0, top - .35, -D / 2 + .1);
      put('box', 'white', .2, .6, D, -W / 2 + .1, 0, 0); put('box', 'white', .2, .35, D, -W / 2 + .1, top - .35, 0);
      for (let x = -6; x <= 6; x += 2) put('box', 'white', .28, top, .2, clamp(x, -5.86, 5.86), 0, -D / 2 + .1);
      for (let z = -4; z <= 4; z += 2) put('box', 'white', .2, top, .28, -W / 2 + .1, 0, clamp(z, -3.86, 3.86));
      put('box', 'glass', W, top, .04, 0, 0, D / 2 - .05); put('box', 'glass', .04, top, D, W / 2 - .05, 0, 0);
      for (let x = -6; x <= 6; x += 3) put('box', 'ink', .1, top, .1, clamp(x, -5.95, 5.95), 0, D / 2 - .05);
      for (let z = -1.3; z < 4; z += 2.65) put('box', 'ink', .1, top, .1, W / 2 - .05, 0, z);
    }
  }
  const loop = (t, len) => (t % len) / len;

  /* Roof: building environment */
  floor(({ put, mesh, group }) => {
    slab(put);
    for (const s of [-1, 1]) { put('box', 'white', W + .3, .4, .18, 0, 0, s * (D / 2 + .06)); put('box', 'white', .18, .4, D + .3, s * (W / 2 + .06), 0, 0); }
    for (let i = 0; i < 4; i++) for (const z of [-2.6, -.9]) {
      put('box', 'blue', 1.3, .07, 1.25, -4.7 + i * 1.6, .42, z, 0, .45); put('box', 'ink', .08, .5, .08, -4.7 + i * 1.6, 0, z - .25);
    }
    const fans = [];
    for (const x of [-4.4, -2.2]) {
      put('box', 'white', 1.7, .85, 1.5, x, 0, 2.2); put('cyl', 'ink', 1.15, .06, 1.15, x, .85, 2.2);
      const f = new THREE.Group(); f.position.set(x, .93, 2.2); group.add(f);
      for (const r of [0, 1]) { const b = mesh('box', 'grey', .95, .04, .17, 0, 0, 0, f); b.rotation.y = r * Math.PI / 2; }
      fans.push(f);
    }
    for (const [x, z] of [[1.2, 2.7], [2.6, 2.9]]) { put('cyl', 'white', .9, .45, .9, x, 0, z); put('ball', 'green', 1.1, 1.05, 1.1, x, .95, z); }
    put('cyl', 'ink', 1.1, .15, 1.1, 3.9, 0, -.6); put('cyl', 'white', .14, 2.9, .14, 3.9, 0, -.6);
    put('box', 'lamp', .55, .4, .55, 3.9, 1.35, -.6);
    const vane = new THREE.Group(); vane.position.set(3.9, 2.95, -.6); group.add(vane);
    for (let i = 0; i < 3; i++) { const a = i * Math.PI * 2 / 3; const arm = mesh('box', 'ink', .62, .05, .05, Math.cos(a) * .3, 0, -Math.sin(a) * .3, vane); arm.rotation.y = a; mesh('ball', 'yellow', .25, .25, .25, Math.cos(a) * .62, .02, -Math.sin(a) * .62, vane); }
    const rings = [0, 1, 2].map(() => { const m = new THREE.Mesh(new THREE.TorusGeometry(1, .035, 8, 48), new THREE.MeshBasicMaterial({ color: '#141414', transparent: true })); m.rotation.x = Math.PI / 2; m.position.set(3.9, 1.55, -.6); group.add(m); return m; });
    return t => {
      fans.forEach((f, i) => f.rotation.y = t * (5 + i)); vane.rotation.y = t * 2.4;
      rings.forEach((r, i) => { const k = loop(t + i, 3); r.scale.setScalar(.4 + k * 2.1); r.material.opacity = (1 - k) * .75; });
    };
  });

  /* Floor 4: indoor navigation */
  floor(({ put, mesh, group, walker, person }) => {
    shell(put);
    const h = .85;
    for (const s of [-1, 1]) {
      for (const x of [-3, 0, 3]) put('box', 'white', .14, h, 2.6, x, 0, s * 2.65);
      for (const c of [-4.5, -1.5, 1.5, 4.5]) for (const e of [-1, 1]) put('box', 'white', 1, h, .14, c + e * 1.02, 0, s * 1.35);
      for (const c of [-4.5, -1.5, 1.5, 4.5]) if (!(s > 0 && c === -4.5) && !(s < 0 && c === 4.5)) { put('box', 'grey', 1.3, .5, .65, c, 0, s * 2.9); put('box', 'ink', .55, .4, .06, c, .5, s * 2.9); }
    }
    person('blue', -1.5, -2.2); person('ink', 1.5, 2.2); person('white', 1.6, -2.1);
    const P = [[-4.5, 3], [-4.5, 2], [-4.5, .3], [-4.3, .1], [-1.5, 0], [1.5, 0], [4.3, -.1], [4.5, -.3], [4.5, -1.8], [4.5, -2.7]].map(([x, z]) => new THREE.Vector3(x, .12, z));
    const curve = new THREE.CatmullRomCurve3(P, false, 'catmullrom', .15);
    const tube = new THREE.Mesh(new THREE.TubeGeometry(curve, 140, .1, 8), M.lamp); group.add(tube);
    const base = new THREE.Mesh(new THREE.TubeGeometry(curve, 140, .05, 6), M.grey); base.position.y = -.05; group.add(base);
    put('cyl', 'ink', .6, .06, .6, -4.5, 0, 3); put('cyl', 'stop', .7, .06, .7, 4.5, 0, -2.7);
    const pin = new THREE.Group(); pin.position.set(4.5, 0, -2.7); group.add(pin);
    mesh('ball', 'red', .72, .72, .72, 0, 1.15, 0, pin); const tip = mesh('cone', 'red', .62, .85, .62, 0, 1.05, 0, pin); tip.rotation.x = Math.PI; mesh('ball', 'white', .3, .3, .3, .2, 1.22, .24, pin);
    const w = walker('yellow'), total = tube.geometry.index.count;
    return t => {
      const k = smooth(loop(t, 6), .02, .8);
      tube.geometry.setDrawRange(0, Math.ceil(total * k / 48) * 48);
      const p = curve.getPointAt(k); w.position.set(p.x, .03 + Math.abs(Math.sin(t * 9)) * (k > 0 && k < 1 ? .06 : 0), p.z);
      pin.position.y = Math.abs(Math.sin(t * 2.2)) * .25;
    };
  });

  /* Floor 3: events and bookings */
  floor(({ put, person, walker }) => {
    shell(put);
    put('box', 'ink', 2.2, .3, 6.2, -4.7, 0, 0); put('box', 'ink', .1, 1.75, 5.2, -5.72, .3, 0); put('box', 'lamp', .06, 1.45, 4.8, -5.64, .45, 0);
    put('box', 'white', .5, .75, .7, -4.5, .3, 1.7);
    const colours = ['ink', 'blue', 'white', 'red', 'yellow', 'dark'];
    let n = 0;
    for (let r = 0; r < 7; r++) for (let c = 0; c < 8; c++) {
      const x = -2 + r * 1.05, z = (c < 4 ? -3.2 : .95) + (c % 4) * .75;
      put('box', 'grey', .42, .3, .46, x, 0, z); put('box', 'grey', .08, .62, .46, x + .22, 0, z);
      if ((n = (n * 7 + 3 + r + c) % 11) < 7) person(colours[(r * 3 + c * 5) % 6], x, z, .22);
    }
    const speaker = walker('yellow');
    return t => { speaker.position.set(-4.4, .3, Math.sin(t * .6) * .9 - .4); };
  });

  /* Floor 2: notifications */
  floor(({ put, mesh, group, person }) => {
    shell(put);
    const desks = [[-4, -2.3], [0, -2.6], [4, -2.3], [-4, 2.2], [0, 2.7], [4, 2.2]];
    desks.forEach(([x, z], i) => {
      put('box', 'white', 1.9, .08, .95, x, .55, z); for (const s of [-1, 1]) put('box', 'ink', .08, .55, .8, x + s * .85, 0, z);
      put('box', 'ink', .95, .6, .07, x, .7, z - .2); put('box', 'screen', .85, .5, .02, x, .75, z - .155);
      person(['ink', 'blue', 'red', 'dark', 'yellow', 'ink'][i], x, z + .75);
    });
    put('cyl', 'ink', 1.8, .18, 1.8, 0, 0, 0); put('cyl', 'white', .5, .75, .5, 0, .18, 0);
    const bell = new THREE.Group(); bell.position.set(0, 1.95, 0); group.add(bell);
    mesh('ball', 'lamp', .72, .72, .72, 0, -.3, 0, bell); mesh('cyl', 'lamp', .72, .45, .72, 0, -.72, 0, bell); mesh('cyl', 'lamp', 1.02, .12, 1.02, 0, -.82, 0, bell); mesh('ball', 'ink', .24, .24, .24, 0, -.9, 0, bell);
    const cards = desks.map(([x, z], i) => {
      const g = new THREE.Group(); group.add(g);
      mesh('box', 'white', .62, .06, .42, 0, 0, 0, g); mesh('box', i % 2 ? 'red' : 'blue', .16, .03, .16, .18, .055, -.08, g); mesh('box', 'ink', .3, .02, .05, -.1, .055, .08, g);
      return g;
    });
    return t => {
      bell.rotation.z = Math.sin(t * 9) * .18 * Math.max(0, Math.sin(t * 1.4));
      cards.forEach((c, i) => {
        const k = smooth(loop(t + i * .55, 3.3), 0, .75), [x, z] = desks[i];
        c.position.set(x * k, 1.5 + Math.sin(k * Math.PI) * .9 - k * .05, z * k); c.rotation.set(.5, i, 0);
        c.scale.setScalar(Math.max(.001, Math.min(1, k * 6, (1 - loop(t + i * .55, 3.3)) * 8)));
      });
    };
  });

  /* Lobby: visitor management, kiosks and phone */
  floor(({ put, mesh, group, person, walker }) => {
    put('box', 'ink', W + 2.6, .1, D + 2.6, 0, -.34, 0);
    shell(put);
    put('box', 'white', 3, .85, .8, -3.6, 0, -2.2); put('box', 'ink', 3.2, .08, 1, -3.6, .85, -2.2); put('box', 'lamp', 2.4, .5, .06, -3.6, 1.4, -3.72);
    person('ink', -4.2, -3); person('ink', -3, -3);
    for (let i = 0; i < 5; i++) { const z = -1.2 + i * 1.1; put('box', 'ink', 1.2, .72, .22, .4, 0, z); put('box', 'lamp', .5, .04, .16, .4, .72, z); }
    put('box', 'blue', .8, .4, 2.2, -5.2, 0, 1.9); put('box', 'blue', .25, .8, 2.2, -5.6, 0, 1.9); put('cyl', 'white', .7, .5, .7, -5.3, 0, 3.5); put('ball', 'green', .85, .9, .85, -5.3, .85, 3.5);
    const people = ['red', 'blue', 'yellow', 'white'].map(walker);
    for (const x of [2.5, 4]) { put('box', 'ink', .95, .1, .6, x, 0, -3.1); put('box', 'ink', .8, 1.75, .16, x, .1, -3.1); put('box', x < 3 ? 'screen' : 'lamp', .66, 1.1, .03, x, .6, -3.01); }
    person('dark', 2.5, -2.3);
    const phone = new THREE.Group(); phone.position.set(5, .95, -1.7); phone.rotation.y = .35; group.add(phone);
    mesh('box', 'ink', .72, 1.4, .1, 0, -.6, 0, phone); mesh('box', 'lamp', .62, 1.24, .03, 0, -.52, .05, phone);
    [[-.17, .33], [.17, .33], [-.17, .0]].forEach(([x, y]) => { mesh('box', 'ink', .22, .22, .02, x, y, .07, phone); mesh('box', 'lamp', .1, .1, .02, x, y + .06, .08, phone); });
    [[.1, .0], [.2, .1], [.18, -.04], [.06, .12]].forEach(([x, y]) => mesh('box', 'ink', .07, .07, .02, x, y, .07, phone));
    const dots = Array.from({ length: 7 }, () => mesh('ball', 'stop', .1, .1, .1, 0, 0, 0));
    return t => {
      people.forEach((p, i) => { const k = loop(t + i * 2.3, 9.2); p.position.set(5.4 - k * 7.6, Math.abs(Math.sin(t * 8 + i)) * .05, -.65 + i * 1.1); p.scale.setScalar(Math.max(.001, Math.min(1, k * 12, (1 - k) * 12))); });
      phone.position.y = 1 + Math.sin(t * 1.6) * .08;
      dots.forEach((d, i) => { const k = loop(t * .5 + i / 7, 1); d.position.set(mix(4.1, 4.85, k), mix(1.3, 1.15, k) + Math.sin(k * Math.PI) * .5, mix(-2.95, -1.75, k)); });
    };
  });

  /* Parking level */
  floor(({ put, mesh, group }) => {
    shell(put, true);
    put('box', 'dark', W, .02, 2.6, 0, 0, .1);
    const bay = i => -5 + i * 2;
    for (let i = 0; i <= 6; i++) for (const s of [-1, 1]) put('box', 'white', .08, .03, 2.4, clamp(-6 + i * 2, -5.75, 5.9), 0, s * 2.6 + .1);
    for (let x = -4; x <= 4; x += 2.6) put('box', 'yellow', 1, .035, .1, x, 0, .1);
    const car = (mat, parent) => { const add = (s, m, ...a) => mesh(s, m, ...a, parent); add('box', mat, 1.15, .4, 2.1, 0, .18, 0); add('box', 'ink', .98, .34, 1.1, 0, .58, -.05); add('box', mat, .9, .05, .8, 0, .92, -.05); for (const x of [-.52, .52]) for (const z of [-.65, .65]) { const w = add('cyl', 'ink', .4, .16, .4, x - .08, .2, z); w.rotation.z = -Math.PI / 2; } for (const x of [-.38, .38]) add('box', 'screen', .22, .12, .04, x, .36, 1.05); };
    [[0, -1, 'white'], [1, -1, 'red'], [3, -1, 'blue'], [5, -1, 'white'], [0, 1, 'blue'], [2, 1, 'white'], [3, 1, 'yellow'], [5, 1, 'red']].forEach(([i, s, m]) => {
      const g = new THREE.Group(); g.position.set(bay(i), 0, s * 2.6 + .1); g.rotation.y = s < 0 ? 0 : Math.PI; group.add(g); car(m, g); put('box', 'stop', .5, .14, .14, bay(i), 1.55, s < 0 ? -3.75 : 3.9);
    });
    [[4, -1], [1, 1], [4, 1]].forEach(([i, s]) => put('box', 'lamp', .5, .14, .14, bay(i), 1.55, s < 0 ? -3.75 : 3.9));
    const light = mesh('box', 'lamp', .5, .14, .14, bay(2), 1.55, -3.75);
    const g = new THREE.Group(); group.add(g); car('yellow', g);
    const x0 = bay(2);
    return t => {
      const k = loop(t, 11), go = smooth(k, 0, .3), turn = smooth(k, .3, .42), inn = smooth(k, .36, .5), out = smooth(k, .78, .9), away = smooth(k, .9, 1);
      /* drive along the lane, swing round and reverse into the free bay, then leave */
      const z = mix(mix(.1, -2.5, inn), .1, out);
      g.position.set(mix(mix(7.4, x0, go), 7.4, away), 0, z);
      g.rotation.y = mix(mix(-Math.PI / 2, 0, turn), Math.PI / 2, smooth(k, .84, .93));
      g.scale.setScalar(Math.max(.001, Math.min(1, k * 30, (1 - k) * 30)));
      light.material = inn > .5 && out < .5 ? M.stop : M.lamp;
    };
  });

  /* Foundation: access and tenancy */
  floor(({ put, mesh, group }) => {
    shell(put, true);
    for (const x of [-2, 2]) { put('box', 'glass', .05, 1.7, 7.6, x, 0, .1); put('box', 'ink', .1, .08, 7.6, x, 1.7, .1); put('box', 'ink', .1, 1.7, .1, x, 0, 3.8); }
    const leds = [];
    for (const c of [-4, 0, 4]) {
      for (const z of [-2.9, -.7]) for (const dx of [-1.1, 0, 1.1]) {
        const x = c + dx + (c < 0 ? .1 : 0);
        put('box', 'ink', .95, 1.75, .8, x, 0, z);
        for (let r = 0; r < 6; r++) { put('box', 'dark', .8, .16, .03, x, .2 + r * .25, z + .4); for (let l = 0; l < 3; l++) leds.push([x - .28 + l * .12, .25 + r * .25, z + .43]); }
      }
      const mat = { '-4': 'yellow', 0: 'red', 4: 'blue' }[c];
      put('box', mat, 3.4, .03, 2, c, 0, 2.3); put('box', 'white', .95, .75, .3, c, .3, 2.3); put('box', 'ink', .14, .3, .04, c, .5, 2.47);
      const arc = new THREE.Mesh(new THREE.TorusGeometry(.32, .08, 10, 24, Math.PI), M.ink); arc.position.set(c, 1.05, 2.3); arc.castShadow = true; group.add(arc);
    }
    const im = new THREE.InstancedMesh(new THREE.BoxGeometry(.07, .06, .02), new THREE.MeshBasicMaterial(), leds.length), col = ['#ffd400', '#fff3b0', '#5a4b00'].map(c => new THREE.Color(c));
    leds.forEach((p, i) => { im.setMatrixAt(i, new THREE.Matrix4().makeTranslation(...p)); im.setColorAt(i, col[i % 3]); }); group.add(im);
    let last = 0;
    return t => { if (t - last < .12 && t >= last) return; last = t; for (let n = 0; n < 26; n++) im.setColorAt(Math.random() * leds.length | 0, col[Math.random() * 3 | 0]); im.instanceColor.needsUpdate = true; };
  });

  /* Street */
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(120, 120), new THREE.ShadowMaterial({ opacity: .2 }));
  ground.rotation.x = -Math.PI / 2; ground.position.y = -.35; ground.receiveShadow = true; scene.add(ground);
  const street = new THREE.Group(); scene.add(street);
  for (const [x, z, s] of [[-8.6, -1.5, 1.2], [8.8, -3.6, 1.35], [8.6, 5.6, 1], [3.6, 7, 1.05]]) {
    const g = new THREE.Group(); g.position.set(x, -.34, z); g.scale.setScalar(s); street.add(g);
    for (const [k, m, a] of [['cyl', 'ink', [.16, 1.1, .16, 0, 0, 0]], ['ball', 'green', [1.7, 1.9, 1.7, 0, 1.9, 0]], ['ball', 'green', [1.2, 1.2, 1.2, .45, 1.45, .3]]]) { const o = new THREE.Mesh(G[k], M[m]); o.scale.set(a[0], a[1], a[2]); o.position.set(a[3], a[4], a[5]); o.castShadow = true; g.add(o); }
  }

  /* Light */
  const hemi = new THREE.HemisphereLight('#ffffff', '#d8c48a', 1.7), sun = new THREE.DirectionalLight('#fff6e0', 2.4), inside = new THREE.PointLight('#ffdf9a', 0, 26, 1.4);
  sun.castShadow = true; sun.shadow.mapSize.setScalar(innerWidth < 760 ? 1024 : 2048); sun.shadow.bias = -.0006; sun.shadow.normalBias = .03; sun.shadow.radius = 5;
  Object.assign(sun.shadow.camera, { left: -13, right: 13, top: 13, bottom: -13, near: 1, far: 60 });
  scene.add(hemi, sun, sun.target, inside);

  /* Camera and scroll */
  let width = 0, height = 0, narrow = false, step = getStep(), px = 0, py = 0, mx = 0, my = 0, seen = true, before = 0, clock = 0;
  const look = new THREE.Vector3();
  function resize() {
    const w = canvas.clientWidth, h = canvas.clientHeight;
    if (!w || (w === width && h === height)) return;
    width = w; height = h; narrow = w < 820;
    renderer.setPixelRatio(Math.min(devicePixelRatio, narrow ? 1.6 : 1.75)); renderer.setSize(w, h, false);
    camera.aspect = w / h;
  }
  function frame(now) {
    const dt = Math.min(.05, (now - before) / 1000 || 0); before = now;
    if (!calm.matches) clock += dt;
    resize();
    const goal = getStep();
    step = calm.matches ? goal : Math.abs(goal - step) < .0005 ? goal : mix(step, goal, 1 - Math.exp(-dt * 7));
    const i = Math.min(shots.length - 2, Math.floor(step)), k = smooth(step - i, .15, .85), a = shots[i], b = shots[i + 1];
    const v = n => mix(a[n], b[n], k), active = v('f'), night = v('night'), y = v('y');

    floors.forEach((f, n) => {
      const up = smooth(active - n);
      f.group.position.set(-15 * up, f.y + 15 * up, -13 * up);
      f.group.visible = up < .999 && (n < 5 || active > 4.02) && n - active < 4.99;
      if (f.group.visible && (step < 1 || Math.abs(n - active) < 1)) f.animate(clock);
    });
    const town = 1 - smooth(active, 4.02, 4.5);
    ground.visible = street.visible = town > .01; ground.material.opacity = .2 * town; street.scale.setScalar(Math.max(.001, town));

    sky.lerpColors(a.color, b.color, k);
    hemi.intensity = mix(1.75, .75, night); sun.intensity = mix(2.4, .7, night); inside.intensity = night * 34;
    M.lamp.emissiveIntensity = mix(.25, .95, night); M.stop.emissiveIntensity = mix(.3, .9, night); M.screen.emissiveIntensity = mix(.2, .8, night);
    look.set(v('x'), y, v('z')); inside.position.set(look.x, y + 2.6, look.z + .8);
    sun.position.set(7, y + 20, 11); sun.target.position.set(0, y - 1, 0);

    px = mix(px, mx, 1 - Math.exp(-dt * 4)); py = mix(py, my, 1 - Math.exp(-dt * 4));
    const spin = calm.matches ? 0 : Math.sin(clock * .25) * 5 * (1 - smooth(step, 0, .6));
    const az = THREE.MathUtils.degToRad(v('az') + spin + px * 7), el = THREE.MathUtils.degToRad(v('el') - py * 4);
    const tan = Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)), fitW = narrow ? mix(.98, .9, smooth(step, 0, .8)) : .6, fitH = narrow ? .52 : .9;
    const dist = Math.max(v('w') / (2 * tan * camera.aspect * fitW), v('h') / (2 * tan * fitH));
    camera.position.set(look.x + Math.sin(az) * Math.cos(el) * dist, look.y + Math.sin(el) * dist, look.z + Math.cos(az) * Math.cos(el) * dist);
    camera.lookAt(look);
    const top = smooth(step, 0, .8);
    camera.setViewOffset(width, height, narrow ? width * .05 * top : -width * .155, narrow ? height * mix(-.19, .15, top) : -height * .02, width, height);
    renderer.render(scene, camera);
  }
  addEventListener('pointermove', e => { if (e.pointerType === 'mouse') { mx = e.clientX / innerWidth - .5; my = e.clientY / innerHeight - .5; } }, { passive: true });
  const run = () => renderer.setAnimationLoop(seen && !document.hidden ? frame : null);
  const watch = new IntersectionObserver(([e]) => { seen = e.isIntersecting; run(); });
  watch.observe(canvas); document.addEventListener('visibilitychange', run);
  frame(performance.now());
  run();
  return { info: renderer.info };
}
