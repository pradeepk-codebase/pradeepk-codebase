import fs from 'node:fs/promises';
import crypto from 'node:crypto';
import sharp from 'sharp';
import subsetFont from 'subset-font';
import * as icons from 'simple-icons';

const here = new URL('.', import.meta.url), root = new URL('../', here);
const cfg = JSON.parse(await fs.readFile(new URL('config.json', here)));
const font = await fs.readFile(new URL('node_modules/@fontsource/jetbrains-mono/files/jetbrains-mono-latin-500-normal.woff2', root));
const rand = (seed => () => (seed = (seed * 16807) % 2147483647) / 2147483647)(1102);

let data, sample = false;
try { data = JSON.parse(await fs.readFile(new URL('data/github.json', here))); }
catch {
  sample = true;
  const days = Array.from({ length: 365 }, (_, i) => {
    const d = new Date(Date.UTC(2025, 11, 26 + i));
    return { date: d.toISOString().slice(0, 10), weekday: d.getUTCDay(), contributionCount: rand() < .45 ? 0 : Math.ceil(rand() * 9) };
  });
  data = { days, total: days.reduce((s, d) => s + d.contributionCount, 0), commits: 240, prs: 18, issues: 7, stars: 5, repos: 12, languages: { Java: 45, JavaScript: 30, CSS: 18, HTML: 7 } };
}

/* drawing helpers: every text goes through txt() so the font can be cut down */
let used = '';
const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const txt = (x, y, s, size, fill, extra = '') => { used += s; return `<text x="${x}" y="${y}" font-size="${size}" fill="${fill}" ${extra}>${esc(s)}</text>`; };
const rect = (x, y, w, h, fill, r = 3) => `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${r}" fill="${fill}"/>`;
const anim = (cls, delay, body) => `<g class="${cls}" style="animation-delay:${delay.toFixed(2)}s">${body}</g>`;
const clip = (s, n) => s.length > n ? s.slice(0, n - 1) + '…' : s;
const wrap = (s, n) => s.split(' ').reduce((l, w) => { (l.at(-1) + ' ' + w).trim().length > n ? l.push(w) : l[l.length - 1] = (l.at(-1) + ' ' + w).trim(); return l; }, ['']);
const label = (c, w) => sample ? txt(w - 24, 30, 'Sample data', 14, c.sub, 'text-anchor="end"') : '';
const icon = (name, x, y, size, fill) => {
  const alias = { java: 'openjdk', springboot: 'springboot', springdatajpa: 'spring', html: 'html5', tailwindcss: 'tailwindcss', maven: 'apachemaven', email: 'gmail' };
  const key = name.toLowerCase().replace(/[^a-z0-9]/g, ''), slug = alias[key] || key;
  const found = icons['si' + slug[0].toUpperCase() + slug.slice(1)];
  return found
    ? `<path transform="translate(${x} ${y}) scale(${size / 24})" d="${found.path}" fill="${fill}"/>`
    : `<path transform="translate(${x} ${y}) scale(${size / 24})" d="M8 6l-6 6 6 6M16 6l6 6-6 6" fill="none" stroke="${fill}" stroke-width="2"/>`;
};

const css = `text{font-family:J,monospace}
.p,.f,.d,.l{animation:12s ease-out infinite both;transform-box:fill-box;transform-origin:center}
.p{animation-name:p}.f{animation-name:f}.d{animation-name:d}.l{animation-name:l;opacity:1}
.line{animation:draw 12s linear infinite both}.sweep{opacity:0;animation:sweep 12s linear infinite}
@keyframes p{0%{opacity:0;transform:scale(0)}4%,90%{opacity:1;transform:scale(1)}95%,100%{opacity:0;transform:scale(0)}}
@keyframes f{0%{opacity:0}5%,90%{opacity:1}95%,100%{opacity:0}}
@keyframes d{0%{opacity:0;transform:translateY(-60px)}5%,90%{opacity:1;transform:none}95%,100%{opacity:0}}
@keyframes l{0%{opacity:0}3%,90%{opacity:1}95%,100%{opacity:0}}
@keyframes draw{0%{stroke-dashoffset:1}20%,90%{stroke-dashoffset:0}95%,100%{stroke-dashoffset:1}}
@keyframes sweep{0%,30%{opacity:.35;transform:translateX(0)}50%{opacity:.35;transform:translateX(780px)}51%,100%{opacity:0}}
@media (prefers-reduced-motion:reduce){*{animation:none!important}}`;

await fs.rm(new URL('cards/', here), { recursive: true, force: true });
await fs.mkdir(new URL('cards/', here), { recursive: true });
async function card(name, w, h, draw) {
  for (const mode of ['light', 'dark']) {
    const c = cfg.colours[mode];
    used = ' ';
    const body = draw(c, mode);
    const f = await subsetFont(font, used, { targetFormat: 'woff2' });
    await fs.writeFile(new URL(`cards/${name}-${mode}.svg`, here),
      `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}"><style>@font-face{font-family:J;src:url(data:font/woff2;base64,${f.toString('base64')})}${css}</style><rect x="1" y="1" width="${w - 2}" height="${h - 2}" rx="14" fill="${c.card}" stroke="${c.border}" stroke-width="2"/>${body}</svg>`);
  }
}

/* 1. header */
let face = null;
try {
  const file = await fs.readFile(new URL(cfg.photo, here));
  let img = sharp(await sharp(file).rotate().toBuffer());
  if (cfg.photoCrop) img = img.extract(cfg.photoCrop);
  const px = await img.resize(40, 40, { fit: 'cover', position: 'attention' }).flatten({ background: '#fff' }).toColourspace('srgb').raw().toBuffer();
  const at = i => [px[i * 3], px[i * 3 + 1], px[i * 3 + 2]];
  // background = pixels joined to the top or side edges that are close to the edge colour or are light grey
  const bg = [0, 1, 2].map(k => (at(0)[k] + at(39)[k]) / 2);
  const plain = i => { const p = at(i); return Math.hypot(...p.map((v, k) => v - bg[k])) < 45 || (Math.max(...p) - Math.min(...p) < 22 && Math.min(...p) > 140); };
  const empty = new Set(), queue = [];
  for (let n = 0; n < 40; n++) queue.push(n, n * 40, n * 40 + 39);
  while (queue.length) {
    const i = queue.pop();
    if (empty.has(i) || !plain(i)) continue;
    empty.add(i);
    if (i % 40) queue.push(i - 1);
    if (i % 40 < 39) queue.push(i + 1);
    if (i >= 40) queue.push(i - 40);
    if (i < 1560) queue.push(i + 40);
  }
  const cells = Array.from({ length: 1600 }, (_, i) => empty.has(i) ? null : .2126 * at(i)[0] + .7152 * at(i)[1] + .0722 * at(i)[2]);
  const lum = cells.filter(v => v !== null), lo = Math.min(...lum), span = Math.max(...lum) - lo || 1;
  face = cells.map(v => v === null ? null : (v - lo) / span);
} catch (e) { console.log(`Photo not used (${e.message}). Add profile/${cfg.photo}.`); }

const glyphs = Object.fromEntries('ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789'.split('').map((ch, i) => [ch,
  'ehhvhhh uhhuhhu ehggghe uhhhhhu vgguggv vgguggg ehgnhhf hhhvhhh e44444e 72222ic hikokih ggggggv hrllhhh hhpljhh ehhhhhe uhhuggg ehhhlid uhhukih fgge11u v444444 hhhhhhe hhhhha4 hhhllla hha4ahh hha4444 v1248gv ehjlphe 4c4444e eh1248v v2421he 26aiv22 vgu11he 68guhhe v124888 ehhehhe ehhf12c'.split(' ')[i]]));
const name = cfg.name.toUpperCase().slice(0, 8), lit = new Set();
const off = Math.floor((49 - (name.length * 6 - 1)) / 2);
[...name].forEach((ch, n) => [...(glyphs[ch] || '0000000')].forEach((row, y) => {
  for (let x = 0; x < 5; x++) if (parseInt(row, 32) >> (4 - x) & 1) lit.add(`${off + n * 6 + x},${y + 1}`);
}));
const noise = Array.from({ length: 49 * 9 }, () => rand() < .65 ? 0 : 1);

await card('header', 1280, 420, (c, mode) => {
  let out = '';
  for (let i = 0; i < 1600; i++) {
    const x = i % 40, y = Math.floor(i / 40);
    let shade = null;
    if (face) { const v = face[i]; if (v !== null) shade = c.face[Math.min(6, Math.floor((mode === 'dark' ? v : 1 - v) * 7))]; }
    else if (Math.hypot(x - 19.5, y - 14) < 9 || ((x - 19.5) / 16) ** 2 + ((y - 42) / 15) ** 2 < 1) shade = c.ramp[2];
    out += anim('p', (x + y) * .03, rect(30 + x * 9, 30 + y * 9, 8, 8, shade || c.ramp[0], 2));
  }
  for (let y = 0; y < 9; y++) for (let x = 0; x < 49; x++) {
    const px = 440 + x * 16, py = 90 + y * 16;
    out += rect(px, py, 13, 13, c.ramp[noise[y * 49 + x]]);
    if (lit.has(`${x},${y}`)) out += anim('l', .5 + x * .06, rect(px, py, 13, 13, c.ramp[3]));
  }
  out += `<rect class="sweep" x="440" y="90" width="28" height="141" fill="${c.card}"/>`;
  return out + anim('f', 2.6, txt(440, 290, cfg.role, 32, c.text) + txt(440, 334, cfg.location, 22, c.sub));
});

/* 2. about */
const aboutH = 90 + cfg.about.length * 60;
await card('about', 1280, aboutH, c => txt(40, 48, '$ git log --graph', 20, c.sub)
  + `<path class="line" d="M52 92V${92 + (cfg.about.length - 1) * 60}" stroke="${c.ramp[3]}" stroke-width="4" pathLength="1" stroke-dasharray="1"/>`
  + cfg.about.map((a, i) => {
    const y = 92 + i * 60, hash = crypto.createHash('sha1').update(a.message).digest('hex').slice(0, 7);
    return anim('p', i * .6, rect(43, y - 9, 18, 18, c.ramp[3]))
      + anim('f', i * .6, txt(86, y + 7, hash, 20, c.ramp[3]) + txt(194, y + 7, clip((i ? '' : '(HEAD -> main) ') + a.message, 68), 20, c.text) + txt(1240, y + 7, a.date, 18, c.sub, 'text-anchor="end"'));
  }).join(''));

/* 3. stack */
const tools = cfg.stack.slice(0, 16);
await card('stack', 1280, 40 + Math.ceil(tools.length / 8) * 126, c => tools.map((t, i) => {
  const x = 34 + (i % 8) * 153, y = 28 + Math.floor(i / 8) * 126;
  return anim('p', i * .15, rect(x, y, 141, 112, c.ramp[0], 10) + icon(t, x + 50, y + 18, 40, c.text) + txt(x + 70, y + 92, t, t.length > 12 ? 13 : 16, c.text, 'text-anchor="middle"'));
}).join(''));

/* 4. stats */
await card('stats', 630, 360, c => label(c, 630) + txt(24, 36, 'Activity', 20, c.text)
  + [['commits', data.commits], ['PRs', data.prs], ['issues', data.issues], ['stars', data.stars], ['repos', data.repos]].map(([k, v], i) => {
    const x = 50 + i * 114, n = Math.min(10, Math.ceil(Math.log2(v + 1)));
    let s = '';
    for (let b = 0; b < n; b++) s += anim('d', i * .25 + b * .12, rect(x, 296 - b * 22, 74, 19, c.ramp[Math.min(4, 1 + Math.floor(b / 3))]));
    return s + anim('f', i * .25 + n * .12, txt(x + 37, 305 - n * 22, String(v), 20, c.text, 'text-anchor="middle"')) + txt(x + 37, 340, k, 15, c.sub, 'text-anchor="middle"');
  }).join(''));

/* 5. languages: largest remainder, so the squares always add to 100 */
let langs = Object.entries(data.languages).sort((a, b) => b[1] - a[1]);
if (langs.length > 5) langs = [...langs.slice(0, 4), ['Other', langs.slice(4).reduce((s, l) => s + l[1], 0)]];
const all = langs.reduce((s, l) => s + l[1], 0);
const parts = langs.map(([k, v]) => ({ k, exact: v / all * 100, n: Math.floor(v / all * 100) }));
if (all) [...parts].sort((a, b) => (b.exact % 1) - (a.exact % 1)).slice(0, 100 - parts.reduce((s, p) => s + p.n, 0)).forEach(p => p.n++);
await card('languages', 630, 360, c => {
  const shades = [c.ramp[3], c.ramp[1], c.ramp[4], c.ramp[2], c.sub];
  const owner = parts.flatMap((p, i) => Array(p.n).fill(i));
  let s = label(c, 630) + txt(24, 36, 'Languages', 20, c.text);
  for (let i = 0; i < 100; i++) s += anim('p', i * .03, rect(30 + (i % 10) * 28, 60 + Math.floor(i / 10) * 28, 24, 24, shades[owner[i]] || c.ramp[0]));
  return s + parts.map((p, i) => rect(342, 80 + i * 42, 18, 18, shades[i]) + txt(372, 95 + i * 42, `${p.k} ${p.exact.toFixed(1)}%`, 18, c.text)).join('');
});

/* 6. streak */
let run = [], best = [];
for (const d of data.days) { run = d.contributionCount ? [...run, d] : []; if (run.length > best.length) best = run; }
let k = data.days.length - 1;
if (k >= 0 && !data.days[k].contributionCount) k--;
const cur = [];
while (k >= 0 && data.days[k].contributionCount) cur.unshift(data.days[k--]);
const range = a => a.length ? `${a[0].date} to ${a.at(-1).date}` : 'no active streak';
const max = Math.max(1, ...data.days.map(d => d.contributionCount));
await card('streak', 1280, 250, c => {
  let week = 0, s = label(c, 1280) + txt(30, 36, 'Contributions, last year', 20, c.text);
  data.days.forEach((d, i) => {
    if (i && d.weekday === 0) week++;
    const x = 30 + week * 16, y = 70 + d.weekday * 16, level = d.contributionCount ? Math.ceil(d.contributionCount / max * 4) : 0;
    s += anim('p', week * .04, rect(x, y, 13, 13, c.ramp[level]));
    const j = best.indexOf(d);
    if (j >= 0) s += anim('l', 2.6 + j * Math.min(.15, 3 / best.length), rect(x, y, 13, 13, c.text));
  });
  return s + [[`${data.total} total contributions`, 'last year'], [`${cur.length} day current streak`, range(cur)], [`${best.length} day longest streak`, range(best)]]
    .map(([a, b], i) => txt(920, 80 + i * 58, a, 20, c.text) + txt(920, 103 + i * 58, b, 14, c.sub)).join('');
});

/* 7. projects */
await card('projects', 1280, 100, c => [0, 1, 2].map(i => anim('p', i * .2, rect(34 + i * 30, 38, 24, 24, c.ramp[i + 1]))).join('') + txt(140, 60, 'Projects', 32, c.text));
const projects = cfg.projects.slice(0, 4);
for (const [i, p] of projects.entries()) await card(`project-${i}`, 630, 240, c => {
  let x = 30;
  return anim('f', .2, txt(30, 52, p.name, 26, c.text))
    + wrap(p.description, 48).slice(0, 3).map((l, j) => anim('f', .5 + j * .2, txt(30, 94 + j * 27, l, 18, c.sub))).join('')
    + anim('p', 1.2, rect(30, 192, 16, 16, c.ramp[3])) + txt(56, 206, p.language, 16, c.text)
    + p.tags.slice(0, 3).map((t, j) => { const w = t.length * 9 + 20; const s = anim('p', 1.4 + j * .2, rect(x + 160, 186, w, 30, c.ramp[0], 8) + txt(x + 170, 206, t, 15, c.text)); x += w + 10; return s; }).join('');
});

/* 8. links, 9. footer */
const links = Object.entries(cfg.links).filter(([, url]) => url);
for (const [k, _] of links) await card(`link-${k.toLowerCase()}`, 295, 90, c => anim('p', .2, k === 'LinkedIn' ? txt(48, 57, 'in', 30, c.ramp[3]) : icon(k, 48, 29, 32, c.ramp[3])) + txt(100, 53, k, 22, c.text));
await card('footer', 1280, 160, c => txt(40, 45, '$ git push origin main', 20, c.text)
  + Array.from({ length: 50 }, (_, i) => anim('p', .4 + i * .06, rect(40 + i * 24, 68, 20, 28, c.ramp[1 + Math.floor(i / 13)]))).join('')
  + anim('f', 3.6, txt(40, 134, 'Everything up-to-date', 20, c.sub)));

/* README and preview */
const pic = (n, width, alt) => `<picture><source media="(prefers-color-scheme: dark)" srcset="profile/cards/${n}-dark.svg"><img src="profile/cards/${n}-light.svg" width="${width}" alt="${esc(alt)}"></picture>`;
const linked = (url, html) => `<a href="${esc(url)}">${html}</a>`;
const md = ['<!-- generated by profile/render.mjs: edit profile/config.json -->',
  pic('header', '100%', `${cfg.name}, ${cfg.role}, ${cfg.location}`),
  pic('about', '100%', 'About: ' + cfg.about.map(a => `${a.message} (${a.date})`).join(', ')),
  pic('stack', '100%', 'Stack: ' + tools.join(', ')),
  pic('stats', '49%', `${sample ? 'Sample data. ' : ''}Commits ${data.commits}, PRs ${data.prs}, issues ${data.issues}, stars ${data.stars}, repos ${data.repos}`) + '\n' + pic('languages', '49%', `${sample ? 'Sample data. ' : ''}Languages: ${parts.map(p => `${p.k} ${p.exact.toFixed(0)}%`).join(', ')}`),
  pic('streak', '100%', `${sample ? 'Sample data. ' : ''}${data.total} contributions, longest streak ${best.length} days`),
  pic('projects', '100%', 'Projects'),
  projects.map((p, i) => linked(p.url, pic(`project-${i}`, '49%', `${p.name}: ${p.description}`))).join('\n'),
  links.map(([k, url]) => linked(url, pic(`link-${k.toLowerCase()}`, '23%', k))).join('\n'),
  pic('footer', '100%', 'git push origin main: everything up-to-date')].map(s => `<p align="center">\n${s}\n</p>`).join('\n').replace(/^<p align="center">\n(<!--.*-->)\n<\/p>/, '$1');
const readme = new URL('README.md', root);
try { const old = await fs.readFile(readme, 'utf8'); if (!old.startsWith('<!-- generated')) await fs.writeFile(new URL('README.old.md', root), old); } catch {}
await fs.writeFile(readme, md + '\n');
const pane = m => `<main style="max-width:846px;margin:auto;padding:24px;background:${m === 'dark' ? '#0d1117' : '#fff'}">${md.replace(/<source[^>]*>/g, '').replaceAll('-light.svg', `-${m}.svg`)}</main>`;
await fs.writeFile(new URL('preview.html', root), `<!doctype html><meta charset="utf-8"><title>Preview</title><body style="margin:0">${pane('light')}${pane('dark')}`);
console.log('Cards, README.md and preview.html written.');
