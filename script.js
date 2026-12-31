const $ = id => document.getElementById(id);

/* ---------- Page content ---------- */
const work = [
  ['Indoor navigation', 'A map editor and 3D floor maps with door-to-door routes for web, phone and kiosk.', 'M5 19a2 2 0 1 0 0-.1M19 5a2 2 0 1 0 0 .1M7 19h7a3.5 3.5 0 0 0 0-7h-4a3.5 3.5 0 0 1 0-7h7'],
  ['Parking', 'Bay allocation, visitor bookings, rules and violations, with adapters for external parking systems.', 'M3 16v-4l2.5-6h13L21 12v4zM3 12h18M6 16v3M18 16v3M7 14h1M16 14h1'],
  ['Visitor management', 'Visit requests, multi-stage approvals, check-in and QR passes on web, mobile and kiosk.', 'M5 3h14v18H5zM10 3v2h4V3M12 13a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5M8 18c.5-2 2-3 4-3s3.500 1 4 3'],
  ['Events and bookings', 'Event listings, registrations with approvals and waitlists, and room and amenity booking.', 'M3 5h18v16H3zM3 10h18M8 3v4M16 3v4M8 15l2.500 2.500L16 13'],
  ['Notifications', 'Email, WhatsApp and push channels, with settings inherited from platform to client level.', 'M6 17V11a6 6 0 0 1 12 0v6l2 2H4zM10 21h4'],
  ['Mobile and kiosk APIs', 'REST APIs for the mobile app and lobby kiosks, with a QR hand-off from kiosk to phone.', 'M7 2h10v20H7zM11 19h2M10 7h4v4h-4z'],
  ['Building environment', 'Indoor and outdoor comfort data from building management systems, with sensor mapping.', 'M10 14V5a2 2 0 0 1 4 0v9a4 4 0 1 1-4 0M12 9v8M18 5h3M18 9h3'],
  ['Access and tenancy', 'Sign-in with OpenID Connect, role-based permissions, and data kept separate for every tenant.', 'M8 16a4.500 4.500 0 1 0 0-9 4.500 4.500 0 0 0 0 9M12.500 11.500H21v4M17 11.500v3']
];
$('signs').innerHTML = work.map(([t, d, p]) => `<li><svg viewBox="0 0 24 24" aria-hidden="true"><path d="${p}"/></svg><h3>${t}</h3><p>${d}</p></li>`).join('');

const speed = [
  ['Login page', 280, 38, '280 ms', '38 ms'],
  ['App startup configuration', 274, 25, '274 ms', '25 ms'],
  ['Slowest list page', 9, .2, '9 s', '0.2 s'],
  ['Message search', 2, .16, '2 s', '0.16 s']
];
$('bars').innerHTML = speed.map(([t, a, b, la, lb]) => `<div><h3>${t}</h3><div class="bar"><span>Before</span><i></i><b>${la}</b></div><div class="bar after"><span>After</span><i style="width:${b / a * 100}%"></i><b>${lb}</b></div></div>`).join('');

const skills = {
  'Programming': 'C#, TypeScript, JavaScript, SQL, Python, C++',
  'Backend': 'ASP.NET Core Web API, .NET 10, ABP Framework, Entity Framework Core, SignalR, Hangfire, RabbitMQ, Django',
  'Frontend': 'Angular 21, RxJS, HTML5, CSS3/SCSS, Bootstrap, three.js',
  'Database and cache': 'PostgreSQL, SQL Server, MySQL, Redis, query and index optimization',
  'Architecture and security': 'Domain-Driven Design, modular monolith, multi-tenancy, REST, OAuth 2.0, OpenID Connect, role-based access control',
  'DevOps and testing': 'Docker, Helm, GitHub Actions, Nginx, Git, xUnit, Postman',
  'AI tools': 'AI-assisted development with Claude Code'
};
$('skillList').innerHTML = Object.entries(skills).map(([k, v]) => `<div><dt>${k}</dt><dd>${v}</dd></div>`).join('');

/* ---------- Floor plan: rooms are [name, x, y, width, depth, doorX, corridorY] ---------- */
const TOP = 27, LOW = 55, WEST = 40, EAST = 84, HIGH = 3.4;
const rooms = [
  ['Café', 0, 0, 28, 22, 14, TOP], ['Meeting', 30, 0, 28, 22, 50, TOP], ['Library', 60, 0, 28, 22, 74, TOP], ['Clinic', 90, 0, 30, 22, 105, TOP],
  ['Lobby', 0, 32, 35, 18, 18, LOW], ['Auditorium', 45, 32, 34, 18, 62, TOP], ['Office', 89, 32, 31, 18, 104, LOW],
  ['Parking', 0, 60, 28, 20, 14, LOW], ['Prayer', 30, 60, 28, 20, 48, LOW], ['Gym', 60, 60, 28, 20, 74, LOW], ['Lounge', 90, 60, 30, 20, 108, LOW]
];
const iso = (x, y, z = 0) => [(x - y) * .866, (x + y) * .5 - z];
const pts = list => list.map(p => iso(...p).map(n => n.toFixed(2)).join(',')).join(' ');
const doorOf = ([, , y, , d, dx, cy]) => [dx, cy < y ? y : y + d];

function buildGraph(westClosed) {
  const at = {}, near = {};
  const add = (k, x, y) => { at[k] = [x, y]; near[k] = near[k] || {}; };
  const join = (a, b) => { const l = Math.hypot(at[a][0] - at[b][0], at[a][1] - at[b][1]); near[a][b] = near[b][a] = l; };
  for (const cy of [TOP, LOW]) {
    const xs = [...new Set([WEST, EAST, ...rooms.filter(r => r[6] === cy).map(r => r[5])])].sort((a, b) => a - b);
    xs.forEach((x, i) => { add(`${x}/${cy}`, x, cy); if (i) join(`${xs[i - 1]}/${cy}`, `${x}/${cy}`); });
  }
  if (!westClosed) join(`${WEST}/${TOP}`, `${WEST}/${LOW}`);
  join(`${EAST}/${TOP}`, `${EAST}/${LOW}`);
  for (const r of rooms) { add(r[0], ...doorOf(r)); join(r[0], `${r[5]}/${r[6]}`); }
  return { at, near };
}

function dijkstra({ at, near }, from, to) {
  const dist = { [from]: 0 }, prev = {}, open = new Set(Object.keys(at));
  while (open.size) {
    let here = null;
    for (const k of open) if (k in dist && (here === null || dist[k] < dist[here])) here = k;
    if (here === null || here === to) break;
    open.delete(here);
    for (const k in near[here]) {
      const d = dist[here] + near[here][k];
      if (!(k in dist) || d < dist[k]) { dist[k] = d; prev[k] = here; }
    }
  }
  const path = [to];
  while (path[0] !== from) path.unshift(prev[path[0]]);
  return { path: path.map(k => at[k]), length: dist[to] };
}

const plan = $('plan'), from = $('from'), to = $('to'), closed = $('closed');
from.innerHTML = to.innerHTML = rooms.map(r => `<option>${r[0]}</option>`).join('');
from.value = 'Lobby'; to.value = 'Library';
plan.setAttribute('viewBox', '-73 -7 181 114');

function draw(animate) {
  const scale = plan.clientWidth / 181 || 3, size = Math.max(13 / scale, 3.8);
  const { path, length } = dijkstra(buildGraph(closed.checked), from.value, to.value);
  const box = ([name, x, y, w, d]) => {
    const [cx, cy] = iso(x + w / 2, y + d / 2, HIGH), X = x + w, Y = y + d;
    const roof = name === to.value ? '#ff9d94' : name === from.value ? '#bcd3ff' : '#fff';
    return `<g class="room" data-room="${name}"><polygon points="${pts([[x, Y, HIGH], [X, Y, HIGH], [X, Y], [x, Y]])}" fill="#b9b9b9"/><polygon points="${pts([[X, y, HIGH], [X, Y, HIGH], [X, Y], [X, y]])}" fill="#8b8b8b"/><polygon class="roof" points="${pts([[x, y, HIGH], [X, y, HIGH], [X, Y, HIGH], [x, Y, HIGH]])}" fill="${roof}"/><text x="${cx}" y="${cy + size * .35}" font-size="${size}">${name}</text></g>`;
  };
  const m = 3, a = -m, b = 120 + m, c = 80 + m;
  const line = pts(path), [sx, sy] = iso(...path[0]), [ex, ey] = iso(...path.at(-1));
  const goal = rooms.find(r => r[0] === to.value), [px, cy] = iso(goal[1] + goal[3] / 2, goal[2] + goal[4] / 2, HIGH), py = cy - size * .6;
  const bar = closed.checked ? `<polygon points="${pts([[35, 38, 5], [45, 38, 5], [45, 38, 1], [35, 38, 1]])}" fill="#e4002b"/>` : '';
  plan.innerHTML = `<polygon points="${pts([[a + 5, c + 5, -5], [b + 5, c + 5, -5], [b + 5, a + 5, -5], [a + 5, a + 5, -5]])}" fill="#d9b400"/>
    <polygon points="${pts([[a, c], [b, c], [b, c, -3], [a, c, -3]])}" fill="#3a3a3a"/><polygon points="${pts([[b, a], [b, c], [b, c, -3], [b, a, -3]])}" fill="#000"/>
    <polygon points="${pts([[a, a], [b, a], [b, c], [a, c]])}" fill="#141414"/>${rooms.map(box).join('')}${bar}
    <polyline class="path" points="${line}"/><circle cx="${sx}" cy="${sy}" r="2.200" fill="#bcd3ff" stroke="#141414" stroke-width=".8"/>
    <circle cx="${ex}" cy="${ey}" r="1.8" fill="#e4002b" stroke="#fff" stroke-width=".7"/>
    <path d="M${px} ${py}l-3.200-6a3.700 3.700 0 1 1 6.400 0z" fill="#e4002b" stroke="#fff" stroke-width=".8"/>`;
  const metres = Math.round(length * .8);
  $('result').textContent = from.value === to.value ? 'You are already there.' : `${from.value} to ${to.value}: ${metres} m, about ${Math.max(1, Math.round(metres / 78))} min walk`;
  const p = plan.querySelector('.path');
  if (animate && p.animate && !matchMedia('(prefers-reduced-motion: reduce)').matches) {
    const l = p.getTotalLength() || 1;
    p.animate([{ strokeDasharray: `${l} ${l}`, strokeDashoffset: l }, { strokeDasharray: `${l} ${l}`, strokeDashoffset: 0 }], { duration: 900, easing: 'ease-out' });
  }
}
$('route').addEventListener('change', () => draw(true));
$('route').addEventListener('submit', e => e.preventDefault());
plan.addEventListener('click', e => {
  const room = e.target.closest('.room');
  if (room && room.dataset.room !== to.value) { to.value = room.dataset.room; draw(true); }
});
let lastWidth = 0;
new ResizeObserver(() => { if (plan.clientWidth !== lastWidth) { lastWidth = plan.clientWidth; draw(false); } }).observe(plan);
draw(true);

/* ---------- Contact form ---------- */
const scriptURL = 'https://script.google.com/macros/s/AKfycbxM2LBrX6q5oybVSQo8H_FkrScBhxVPGVWnviW5qaMa-sV9p808R9XmDbjpSQ2kffyn/exec';
$('message').addEventListener('submit', async e => {
  e.preventDefault();
  const form = e.target, msg = $('msg'), button = form.querySelector('button');
  button.disabled = true; msg.textContent = 'Sending...';
  try {
    const res = await fetch(scriptURL, { method: 'POST', body: new FormData(form) });
    if (!res.ok) throw new Error(res.status);
    msg.textContent = 'Message sent. Thank you!';
    form.reset();
  } catch {
    msg.textContent = 'The message could not be sent. Please email armiran46@gmail.com.';
  }
  button.disabled = false;
});
