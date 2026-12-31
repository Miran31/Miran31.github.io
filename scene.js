import * as THREE from './vendor/three.module.min.js';

const GAP = 2.7, W = 11, D = 7.4, LAYERS = 7;
const calm = matchMedia('(prefers-reduced-motion: reduce)');
const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const smooth = (v, a = 0, b = 1) => { const t = clamp((v - a) / (b - a)); return t * t * (3 - 2 * t); };
const mix = (a, b, t) => a + (b - a) * t;
const loop = (t, len) => (t % len) / len;

/* One camera shot per scroll step: layer in focus, angles, and the size that has to fit */
const shots = [
  { f: 0, y: 3 * GAP + .4, az: 38, el: 17, w: 17, h: 22.5 },
  { f: 0, az: 26, el: 30, w: 14, h: 9.5 }, { f: 1, az: 34, el: 34, w: 14, h: 9.5 }, { f: 2, az: 42, el: 38, w: 14.5, h: 10 },
  { f: 3, az: 30, el: 34, w: 14, h: 9.5 }, { f: 4, az: 24, el: 28, w: 14, h: 9.5 }, { f: 5, az: 36, el: 34, w: 14, h: 9.5 }, { f: 6, az: 30, el: 28, w: 14, h: 9.5 }
].map(s => ({ y: (LAYERS - 1 - s.f) * GAP + .35, ...s }));

export function start(canvas, getStep) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
  renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  const scene = new THREE.Scene(); scene.background = new THREE.Color('#111214');
  const camera = new THREE.PerspectiveCamera(26, 1, 1, 200);

  const std = (color, o = {}) => new THREE.MeshStandardMaterial({ color, roughness: .55, metalness: .1, ...o });
  const M = {
    slab: std('#2a2d31', { roughness: .7 }), deck: std('#34383d', { roughness: .8 }), white: std('#f3f1ec'), grey: std('#8b9096'), dark: std('#17191b'), mid: std('#4c5259'),
    hot: std('#ff5a1f', { emissive: '#ff4a10', emissiveIntensity: .75 }), blue: std('#8e96f0', { emissive: '#6d77ea', emissiveIntensity: .25 }),
    screen: std('#f3f1ec', { emissive: '#ffffff', emissiveIntensity: .35 }), glass: std('#aeb6c4', { transparent: true, opacity: .16, roughness: .1, depthWrite: false })
  };
  const G = {
    box: new THREE.BoxGeometry(1, 1, 1).translate(0, .5, 0), cyl: new THREE.CylinderGeometry(.5, .5, 1, 36).translate(0, .5, 0), ball: new THREE.SphereGeometry(.5, 20, 14)
  };
  function rounded(w, h, d, r) {
    const key = `r${w}_${h}_${d}_${r}`; if (G[key]) return key;
    const s = new THREE.Shape(), x = w / 2 - .03, y = d / 2 - .03;
    s.moveTo(-x + r, -y); s.lineTo(x - r, -y); s.absarc(x - r, -y + r, r, -Math.PI / 2, 0); s.lineTo(x, y - r); s.absarc(x - r, y - r, r, 0, Math.PI / 2);
    s.lineTo(-x + r, y); s.absarc(-x + r, y - r, r, Math.PI / 2, Math.PI); s.lineTo(-x, -y + r); s.absarc(-x + r, -y + r, r, Math.PI, Math.PI * 1.5);
    G[key] = new THREE.ExtrudeGeometry(s, { depth: h - .06, bevelEnabled: true, bevelThickness: .03, bevelSize: .03, bevelSegments: 2, curveSegments: 8 }).rotateX(-Math.PI / 2).translate(0, .03, 0);
    return key;
  }

  const layers = [], dummy = new THREE.Object3D();
  function layer(build) {
    const i = layers.length, group = new THREE.Group(), parts = {};
    const put = (shape, mat, sx, sy, sz, x, y, z, ry = 0, rz = 0) => {
      dummy.position.set(x, y, z); dummy.rotation.set(0, ry, rz); dummy.scale.set(sx, sy, sz); dummy.updateMatrix(); (parts[shape + ' ' + mat] ||= []).push(dummy.matrix.clone());
    };
    const slab = (mat, w, h, d, r, x, y, z) => put(rounded(w, h, d, r), mat, 1, 1, 1, x, y, z);
    const mesh = (shape, mat, sx, sy, sz, x, y, z, parent = group) => {
      const m = new THREE.Mesh(G[shape], typeof mat === 'string' ? M[mat] : mat); m.scale.set(sx, sy, sz); m.position.set(x, y, z); m.castShadow = true; parent.add(m); return m;
    };
    /* Text painted on the deck */
    const label = (text, x, z, size = .42, color = '#f3f1ec') => {
      const c = document.createElement('canvas'), g = c.getContext('2d'), font = '600 72px Archivo, Arial, sans-serif';
      g.font = font; c.width = Math.ceil(g.measureText(text).width) + 16; c.height = 96; g.font = font; g.fillStyle = color; g.textBaseline = 'middle'; g.fillText(text, 8, 50);
      const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
      const m = new THREE.Mesh(new THREE.PlaneGeometry(size * c.width / 96, size), new THREE.MeshBasicMaterial({ map: t, transparent: true, depthWrite: false }));
      m.rotation.x = -Math.PI / 2; m.position.set(x, .025, z); group.add(m);
    };
    slab('slab', W, .26, D, .9, 0, -.27, 0); slab('deck', W - .5, .04, D - .5, .7, 0, -.02, 0);
    const edge = new THREE.Mesh(G[rounded(W + .06, .07, D + .06, .92)], M.hot.clone()); edge.position.y = -.17; group.add(edge);
    const animate = build({ group, put, slab, mesh, label });
    for (const key in parts) {
      const [shape, mat] = key.split(' '), list = parts[key], m = new THREE.InstancedMesh(G[shape], M[mat], list.length);
      list.forEach((mx, k) => m.setMatrixAt(k, mx)); m.castShadow = mat !== 'glass' && mat !== 'deck'; m.receiveShadow = mat !== 'glass'; if (mat === 'glass') m.renderOrder = 2; group.add(m);
    }
    /* The request line runs through every layer */
    const pipe = mesh('cyl', 'glass', .3, GAP, .3, -4.7, 0, -2.6); pipe.castShadow = false;
    const drops = [0, 1, 2].map(() => { const d = mesh('ball', 'hot', .24, .24, .24, -4.7, 0, -2.6); d.castShadow = false; return d; });
    scene.add(group);
    layers.push({ group, edge, y: (LAYERS - 1 - i) * GAP, animate: t => { animate(t); drops.forEach((d, n) => d.position.y = (1 - loop(t * .9 + n / 3, 1)) * GAP); } });
  }

  /* 1. Clients */
  layer(({ put, slab, label, mesh, group }) => {
    const ui = (x, y, z, w, h) => { put('box', 'screen', w, h, .04, x, y, z); put('box', 'dark', w * .2, h, .02, x - w * .4, y, z + .03); put('box', 'hot', w * .32, h * .09, .02, x - w * .08, y + h * .82, z + .03); for (let i = 0; i < 3; i++) put('box', 'grey', w * .2, h * .26, .02, x - w * .16 + i * w * .25, y + h * .46, z + .03); put('box', 'mid', w * .7, h * .06, .02, x + w * .08, y + h * .27, z + .03); put('box', 'mid', w * .55, h * .06, .02, x + w * .005, y + h * .13, z + .03); };
    put('box', 'dark', 3.8, 2.2 * .94, .16, -1.1, .42, -.6); ui(-1.1, .52, -.51, 3.6, 1.88); put('box', 'mid', .4, .5, .16, -1.1, 0, -.7); slab('mid', 1.6, .08, .9, .2, -1.1, 0, -.6);
    slab('white', 2.1, .07, .7, .12, -1.2, 0, .85); slab('white', .36, .1, .5, .14, .35, 0, .85);
    put('box', 'dark', 1.05, 1.95, .16, 2.4, .1, -.9); slab('mid', 1.35, .1, .8, .15, 2.4, 0, -.9); put('box', 'screen', .92, 1.55, .03, 2.4, .35, -.81); put('box', 'hot', .62, .3, .02, 2.4, .5, -.785); put('box', 'grey', .62, .5, .02, 2.4, 1.2, -.785);
    const phone = new THREE.Group(); phone.position.set(4.1, .15, .7); phone.rotation.y = -.1; group.add(phone);
    mesh('box', 'dark', .72, 1.42, .1, 0, 0, 0, phone); mesh('box', 'screen', .62, 1.26, .02, 0, .08, .055, phone); const note = mesh('box', 'hot', .5, .2, .03, 0, 1.02, .07, phone); [.2, .46, .72].forEach(y => mesh('box', 'grey', .5, .18, .02, 0, y, .07, phone));
    label('Web', -1.1, 1.75); label('Kiosk', 2.4, .1); label('Mobile', 4.05, 1.55);
    return t => { phone.position.y = .22 + Math.sin(t * 1.5) * .07; note.scale.x = .5 * smooth(loop(t, 3), 0, .15); };
  });

  /* 2. Identity: tokens pass the gate, a bad one is turned away */
  layer(({ put, slab, label, mesh, group }) => {
    const ring = new THREE.Mesh(new THREE.TorusGeometry(1.02, .13, 16, 60), M.white); ring.position.set(-1.6, 1.12, 0); ring.rotation.y = Math.PI / 2; ring.castShadow = true; group.add(ring);
    const scan = new THREE.Mesh(new THREE.TorusGeometry(.86, .025, 8, 60), M.hot); scan.position.copy(ring.position); scan.rotation.y = Math.PI / 2; group.add(scan); slab('mid', .7, .12, 1.7, .2, -1.6, 0, 0);
    for (const [z, n] of [[-2, 'A'], [0, 'B'], [2, 'C']]) {
      for (const s of [-1, 1]) { put('box', 'glass', 2.9, 1, .04, 3.1, 0, z + s * .8); put('box', 'glass', .04, 1, 1.6, 3.1 + s * 1.45, 0, z); }
      put('box', { A: 'white', B: 'blue', C: 'grey' }[n], 2.7, .03, 1.4, 3.1, .01, z);
      for (let i = 0; i < 3; i++) put('cyl', 'dark', .5, .22, .5, 3.9, .04 + i * .26, z);
    }
    label('Tenant A', 2.6, -2, .3, '#17191b'); label('Tenant B', 2.6, 0, .3, '#17191b'); label('Tenant C', 2.6, 2, .3, '#17191b'); label('OpenID Connect', -1.7, 1.6);
    const good = [0, 1, 2].map(() => mesh('cyl', 'hot', .4, .1, .4, 0, 0, 0)), bad = mesh('cyl', 'grey', .4, .1, .4, 0, 0, 0);
    [...good, bad].forEach(m => m.rotation.z = Math.PI / 2);
    return t => {
      scan.scale.setScalar(.92 + Math.sin(t * 4) * .06);
      good.forEach((m, i) => { const k = loop(t + i * 1.5, 6), a = smooth(k, 0, .4), b = smooth(k, .42, .75); m.position.set(mix(mix(-4.3, -1.2, a), 2.9, b), mix(1.1, .35, b), mix(0, (i - 1) * 2, b)); m.scale.setScalar(.001).multiplyScalar(1); const s = Math.min(1, k * 14, (1 - k) * 10); m.scale.set(.4 * s + .001, .1 * s + .001, .4 * s + .001); });
      const k = loop(t + 5.2, 6), go = smooth(k, 0, .4), off = smooth(k, .45, .75); bad.position.set(mix(-4.3, -1.95, go) - off * .7, 1.1 - off * off * 1.05, off * 1.6); const s = Math.min(1, k * 14, Math.max(0, (.95 - k) * 10)); bad.scale.set(.4 * s + .001, .1 * s + .001, .4 * s + .001);
    };
  });

  /* 3. Domain: 19 modules around one core */
  layer(({ slab, label, mesh, group }) => {
    const geo = G[rounded(1.12, .62, 1.12, .16)], tiles = [], spots = [];
    for (let r = 0; r < 4; r++) for (let c = 0; c < 6; c++) if (!(r > 0 && r < 3 && (c === 2 || c === 3)) && !(r === 3 && c === 0)) spots.push([-2.75 + c * 1.35, -2.15 + r * 1.35]);
    spots.forEach(([x, z], i) => { const m = new THREE.Mesh(geo, i % 3 === 2 ? M.blue : M.white); m.position.set(x, 0, z); m.castShadow = m.receiveShadow = true; group.add(m); tiles.push(m); });
    slab('mid', 2.46, .5, 2.46, .3, .625, 0, -.125); const core = new THREE.Mesh(G[rounded(1.7, .5, 1.7, .25)], M.hot); core.position.set(.625, .5, -.125); core.castShadow = true; group.add(core);
    label('19 modules, one contract', .3, 2.95, .4);
    const own = tiles.map(t => t.material);
    return t => { core.position.y = .5 + Math.sin(t * 2) * .05; const n = Math.floor(t * 1.6) % tiles.length; tiles.forEach((m, i) => { const on = i === n || i === (n + 7) % tiles.length; m.position.y = mix(m.position.y, on ? .42 : 0, .12); m.material = on && m.position.y > .12 ? M.hot : own[i]; }); };
  });

  /* 4. Cache: most requests turn round at the first stop */
  layer(({ put, slab, label, mesh, group }) => {
    slab('white', 1.7, .34, 1.7, .22, -2, 0, 0); slab('dark', 1.2, .1, 1.2, .14, -2, .34, 0); for (let i = 0; i < 5; i++) for (const s of [-1, 1]) { put('box', 'grey', .1, .1, .3, -2.6 + i * .3, .05, s * .98); put('box', 'grey', .3, .1, .1, -2 + s * .98, .05, -.6 + i * .3); }
    label('In process', -2, 1.65); label('Redis', 2.6, 2.75);
    const cards = []; for (let r = 0; r < 4; r++) for (let c = 0; c < 6; c++) { const m = new THREE.Mesh(G[rounded(.62, .1, .9, .1)], M.white); m.position.set(.95 + c * .68, .5, -1.75 + r * 1.12); m.castShadow = true; group.add(m); cards.push(m); }
    slab('mid', 4.4, .14, 4.7, .3, 2.65, 0, -.08);
    const near = [0, 1, 2].map(() => mesh('ball', 'hot', .24, .24, .24, 0, 0, 0)), far = mesh('ball', 'hot', .24, .24, .24, 0, 0, 0);
    return t => {
      near.forEach((m, i) => { const k = loop(t * .9 + i / 3, 1), a = Math.sin(k * Math.PI); m.position.set(-4.4 + a * 2.4, .55 + a * .25, (i - 1) * .35); });
      const k = loop(t, 3.6), a = Math.sin(clamp(k * 1.25) * Math.PI); far.position.set(-4.4 + a * 7, .6 + Math.sin(a * Math.PI) * 1.1, .1);
      cards.forEach((c, i) => { const wave = smooth(loop(t - (i % 6) * .14 - (i / 6 | 0) * .1 + 7, 7), .72, .9); c.rotation.x = wave * Math.PI; c.position.y = .3 + Math.sin(wave * Math.PI) * .55; c.material = wave > .05 && wave < .95 ? M.hot : M.white; });
    };
  });

  /* 5. Data: an index lookup walks from root to leaf */
  layer(({ put, slab, label, group }) => {
    for (const [x, z, n] of [[-2.9, -.9, 4], [-1.2, -1.5, 3]]) for (let i = 0; i < n; i++) { put('cyl', 'white', 1.45, .34, 1.45, x, i * .43, z); if (i) put('cyl', 'dark', 1.2, .1, 1.2, x, i * .43 - .09, z); }
    label('PostgreSQL', -2.2, .75); label('B-tree index', 2.4, 1.1);
    const node = (x, y, w) => { const m = new THREE.Mesh(G.box, M.grey); m.scale.set(w, .3, .3); m.position.set(x, y, 0); m.castShadow = true; group.add(m); return m; };
    const root = node(2.3, 1.85, .9), mids = [.7, 2.3, 3.9].map(x => node(x, 1.05, .8)), leaves = Array.from({ length: 9 }, (_, i) => node(.17 + i * .533, .2, .42));
    const link = (a, b) => { const p = new THREE.Vector3(a.position.x, a.position.y, 0), q = new THREE.Vector3(b.position.x, b.position.y + .3, 0), m = new THREE.Mesh(G.cyl, M.mid); m.position.copy(q); m.scale.set(.05, p.distanceTo(q), .05); m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), p.clone().sub(q).normalize()); group.add(m); return m; };
    const up = mids.map(m => link(root, m)), low = leaves.map((l, i) => link(mids[i / 3 | 0], l));
    [root, ...mids, ...leaves, ...up, ...low].forEach(m => m.position.z += -.3);
    slab('mid', 5.2, .1, .9, .2, 2.3, 0, -.3);
    for (let r = 0; r < 3; r++) for (let c = 0; c < 9; c++) put('box', (r + c) % 4 ? 'white' : 'blue', .4, .05, .24, .17 + c * .533, .01, 1.75 + r * .36);
    return t => {
      const n = Math.floor(t / 2) * 5 % 9, k = loop(t, 2), m = n / 3 | 0;
      root.material = k > .08 ? M.hot : M.grey; up.forEach((l, i) => l.material = i === m && k > .22 ? M.hot : M.mid); mids.forEach((l, i) => l.material = i === m && k > .32 ? M.hot : M.white);
      low.forEach((l, i) => l.material = i === n && k > .46 ? M.hot : M.mid); leaves.forEach((l, i) => l.material = i === n && k > .56 ? M.hot : M.grey);
    };
  });

  /* 6. Events and jobs */
  layer(({ put, slab, label, mesh, group }) => {
    slab('mid', 3.6, .22, .95, .2, -2.1, 0, 0); for (let i = 0; i < 12; i++) put('box', 'dark', .06, .03, .8, -3.7 + i * .29, .215, 0);
    slab('white', 1.5, 1.05, 1.5, .3, .6, 0, 0); const hub = new THREE.Mesh(G[rounded(.9, .16, .9, .2)], M.hot); hub.position.set(.6, 1.05, 0); group.add(hub);
    label('RabbitMQ', .6, 1.3); label('Queue', -2.2, 1);
    const wheels = [-2.1, 0, 2.1].map((z, i) => { slab('mid', 1.5, .16, 1.4, .25, 3.9, 0, z); const g = new THREE.Group(); g.position.set(3.9, .75, z); group.add(g); const r = new THREE.Mesh(new THREE.TorusGeometry(.38, .1, 12, 32), i === 1 ? M.blue : M.white); r.castShadow = true; g.add(r); for (let n = 0; n < 8; n++) { const a = n * Math.PI / 4, b = new THREE.Mesh(G.box, r.material); b.scale.set(.16, .16, .16); b.position.set(Math.cos(a) * .52, Math.sin(a) * .52 - .08, 0); b.castShadow = true; g.add(b); } return g; });
    label('Jobs', 2.55, -2.6, .34); label('Real time', 2.35, .75, .34); label('Vendors', 2.4, 2.85, .34);
    const jobs = Array.from({ length: 7 }, () => mesh('box', 'hot', .34, .34, .34, 0, 0, 0));
    return t => {
      wheels.forEach((w, i) => w.rotation.z = -t * (1.2 + i * .25)); hub.rotation.y = t;
      jobs.forEach((j, i) => { const k = loop(t + i * .8, 5.6), a = clamp(k / .5), b = smooth(k, .56, .9), z = (i % 3 - 1) * 2.1; j.position.set(k < .53 ? mix(-3.7, .1, a) : mix(.9, 3.4, b), k < .53 ? .24 : .35 + Math.sin(b * Math.PI) * 1.2, k < .53 ? 0 : z * b); const s = k > .47 && k < .56 ? .001 : .34 * Math.min(1, k * 16, (1 - k) * 11) + .001; j.scale.setScalar(s); });
    };
  });

  /* 7. Delivery: only the changed container moves */
  layer(({ put, slab, label, mesh, group }) => {
    const box = (mat, x, y, z, parent) => { const add = parent ? (m, ...a) => mesh('box', m, ...a, parent) : (m, ...a) => put('box', m, ...a); add(mat, 1.9, .68, .8, x, y, z); for (let i = 0; i < 8; i++) for (const s of [-1, 1]) add(mat, .08, .56, .05, x - .78 + i * .223, y + .06, z + s * .41); add('dark', .03, .5, .6, x + .955, y + .09, z); };
    box('white', 1.4, 0, -1.7); box('white', 1.4, 0, -.7); box('blue', 3.5, 0, -1.7); box('white', 3.5, 0, -.7); box('grey', 1.4, .7, -1.7); box('white', 1.4, .7, -.7); box('grey', 3.5, .7, -1.7);
    slab('mid', 4.6, .05, 2.3, .2, 2.45, 0, -1.2);
    const stages = ['Build', 'Test', 'Image', 'Deploy'].map((n, i) => { const x = -3.4 + i * 1.75; slab('mid', 1.3, .14, .9, .2, x, 0, 1.55); label(n, x, 2.45, .36); if (i) put('box', 'mid', .5, .05, .1, x - .875, .03, 1.55); return mesh('cyl', 'grey', .55, .2, .55, x, .14, 1.55); });
    for (const x of [-3.9, -2.1]) put('box', 'dark', .12, 2.1, .12, x, 0, -1.9); put('box', 'dark', .14, .14, 3, -3, 1.96, -.8); put('box', 'dark', 7.3, .12, .12, .6, 2.02, -.7); put('box', 'dark', .12, 2.02, .12, 4.8, 0, -.7);
    const moving = new THREE.Group(); group.add(moving); box('hot', 0, 0, 0, moving); const rope = mesh('box', 'grey', .04, 1, .04, 0, .68, 0, moving);
    return t => {
      const k = loop(t, 7); stages.forEach((s, i) => s.material = k > .04 + i * .11 ? M.hot : M.grey);
      const lift = smooth(k, .4, .5), go = smooth(k, .5, .72), down = smooth(k, .74, .84), y = lift * 1.05 - down * .35;
      moving.position.set(mix(-2.6, 3.5, go), y, -.7); rope.scale.y = Math.max(.01, 1.34 - y); rope.visible = k > .36 && k < .86; const s = Math.min(1, k * 20, (1 - k) * 20); moving.scale.setScalar(Math.max(.001, s));
    };
  });

  const hemi = new THREE.HemisphereLight('#dfe4ff', '#3a3430', 1.15), key = new THREE.DirectionalLight('#fff4e8', 2.5), rim = new THREE.DirectionalLight('#8f9bff', 1.3), warm = new THREE.PointLight('#ffb48a', 14, 18, 1.6);
  key.castShadow = true; key.shadow.mapSize.setScalar(innerWidth < 900 ? 1024 : 2048); key.shadow.bias = -.0006; key.shadow.normalBias = .03; key.shadow.radius = 5;
  Object.assign(key.shadow.camera, { left: -10, right: 10, top: 12, bottom: -12, near: 1, far: 60 }); scene.add(hemi, key, key.target, rim, rim.target, warm);

  let width = 0, height = 0, narrow = false, step = getStep(), px = 0, py = 0, mx = 0, my = 0, seen = true, before = 0, clock = 1.2;
  const look = new THREE.Vector3();
  function resize() {
    const w = canvas.clientWidth, h = canvas.clientHeight; if (!w || (w === width && h === height)) return;
    width = w; height = h; narrow = w < 900; renderer.setPixelRatio(Math.min(devicePixelRatio, narrow ? 1.6 : 1.75)); renderer.setSize(w, h, false); camera.aspect = w / h;
  }
  function frame(now) {
    const dt = Math.min(.05, (now - before) / 1000 || 0); before = now; if (!calm.matches) clock += dt; resize();
    const goal = getStep(); step = calm.matches || Math.abs(goal - step) < .0005 ? goal : mix(step, goal, 1 - Math.exp(-dt * 7));
    const i = Math.min(shots.length - 2, Math.floor(step)), k = smooth(step - i, .15, .85), a = shots[i], b = shots[i + 1], v = n => mix(a[n], b[n], k), active = v('f'), y = v('y'), all = 1 - smooth(step, .1, .8);
    layers.forEach((l, n) => {
      const up = smooth(active - n), on = Math.max(all, 1 - clamp(Math.abs(active - n)));
      l.group.position.set(-15 * up, l.y + 13 * up, -14 * up); l.group.visible = up < .999; l.edge.material.emissiveIntensity = .08 + on * .8; l.edge.material.color.setRGB(.12 + on * .88, .12 + on * .1, .12 - on * .1);
      if (l.group.visible && (step < 1 || Math.abs(n - active) < 1.2)) l.animate(clock);
    });
    look.set(.1, y, 0); warm.position.set(1, y + 2.6, 2); key.position.set(5, y + 18, 11); key.target.position.set(0, y - 1, 0); rim.position.set(-10, y + 7, -9); rim.target.position.set(0, y, 0);
    px = mix(px, mx, 1 - Math.exp(-dt * 4)); py = mix(py, my, 1 - Math.exp(-dt * 4));
    const rad = THREE.MathUtils.degToRad, az = rad(v('az') + (calm.matches ? 0 : Math.sin(clock * .3) * 7 * all) + px * 8), el = rad(v('el') - py * 5), top = smooth(step, 0, .8);
    const tan = Math.tan(rad(camera.fov / 2)), fitW = narrow ? .95 : .52, fitH = narrow ? mix(.44, .54, top) : .94, dist = Math.max(v('w') / (2 * tan * camera.aspect * fitW), v('h') / (2 * tan * fitH));
    camera.position.set(look.x + Math.sin(az) * Math.cos(el) * dist, look.y + Math.sin(el) * dist, look.z + Math.cos(az) * Math.cos(el) * dist); camera.lookAt(look);
    camera.setViewOffset(width, height, narrow ? 0 : -width * mix(.17, .135, top), height * (narrow ? mix(-.2, .23, top) : .05 * top), width, height); renderer.render(scene, camera);
  }
  addEventListener('pointermove', e => { if (e.pointerType === 'mouse') { mx = e.clientX / innerWidth - .5; my = e.clientY / innerHeight - .5; } }, { passive: true });
  const run = () => renderer.setAnimationLoop(seen && !document.hidden ? frame : null);
  const watch = new IntersectionObserver(([e]) => { seen = e.isIntersecting; run(); }); watch.observe(canvas); document.addEventListener('visibilitychange', run);
  frame(performance.now()); run();
  return { info: renderer.info };
}
