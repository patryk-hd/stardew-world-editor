// The sketchbook. Every pixel in it is drawn here; none of it is the game's art.
{
const c = document.getElementById('field'), g = c.getContext('2d'), said = document.getElementById('said'), T = 16, rows = 10;
const brushes = [...document.querySelectorAll('#paint [data-brush]')], NAMES = ['meadow', 'path', 'pond', 'fence'];
let W, H, cols, land, fence, off, tool = 1, last = null, at = [9, 5], held = false, over = null;

const hash = (x, y) => { let h = Math.imul(x, 374761393) ^ Math.imul(y, 668265263); h = Math.imul(h ^ h >>> 13, 1274126177); return ((h ^ h >>> 16) >>> 0) / 4294967296; };
// past the edge the land simply carries on, so paths and ponds run off the page instead of stopping short
const near = (x, y) => Math.min(rows - 1, Math.max(0, y)) * cols + Math.min(cols - 1, Math.max(0, x));
const post = (x, y) => x >= 0 && y >= 0 && x < cols && y < rows && fence[y * cols + x];
const rgb = s => [1, 3, 5].map(i => parseInt(s.slice(i, i + 2), 16));
const C = Object.fromEntries(Object.entries({ grass: '#9dcb60', dark: '#84b951', light: '#bddd65', sand: '#efc279', grit: '#d99f59', edge: '#b97a40', water: '#50b9d0', shine: '#a3ebea', foam: '#e8fbf5', deep: '#39868e' }).map(([k, v]) => [k, rgb(v)]));

function size() {
  const want = c.clientWidth < 420 ? 14 : 20; // bigger squares under a finger
  if (want === cols) return;
  cols = want; W = c.width = cols * T; H = c.height = rows * T; off = g.createImageData(W, H); at = [Math.min(at[0], cols - 1), at[1]]; reset();
}
function reset() {
  land = new Uint8Array(cols * rows); fence = new Uint8Array(cols * rows); const far = cols - 6;
  for (let y = 0; y < rows; y++) for (let x = 0; x < cols; x++) {
    const i = y * cols + x;
    if ((x - far) ** 2 + 1.5 * (y - 4) ** 2 < 12) land[i] = 2;
    else if (y === 6 && x < 5 || x === 4 && y >= 3 && y < 6 || y === 3 && x > 4 && x < far - 3) land[i] = 1;
    if (y === 8 && x > cols - 11 && x < cols - 1) fence[i] = 1;
  }
  draw();
}
// how much of a kind of land there is around a point, which is what rounds the corners
function cover(kind, px, py) {
  const x = px / T - .5, y = py / T - .5, i = Math.floor(x), j = Math.floor(y), u = x - i, v = y - j, f = (a, b) => land[near(a, b)] === kind ? 1 : 0;
  return (f(i, j) * (1 - u) + f(i + 1, j) * u) * (1 - v) + (f(i, j + 1) * (1 - u) + f(i + 1, j + 1) * u) * v;
}
function draw() {
  const d = off.data;
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const o = (y * W + x) * 4, n = hash(x >> 1, y), b = hash(x >> 1, y >> 1), jag = (b - .5) * .16, p = cover(1, x, y) + jag, w = cover(2, x, y) + jag * .6;
    let q = n < .045 ? C.dark : n > .965 ? C.light : C.grass;
    if (p > .44) q = p < .5 ? C.edge : n < .05 ? C.grit : C.sand;
    if (w > .3) q = w < .36 ? C.edge : w < .47 ? C.sand : w < .52 ? C.deep : w < .57 ? C.foam : hash(x >> 2, y) < .035 ? C.shine : C.water;
    d[o] = q[0]; d[o + 1] = q[1]; d[o + 2] = q[2]; d[o + 3] = 255;
  }
  g.putImageData(off, 0, 0);
  const R = (x, y, w, h, f) => { g.fillStyle = f; g.fillRect(x, y, w, h); };
  for (let y = 0; y < rows; y++) for (let x = 0; x < cols; x++) {
    const X = x * T, Y = y * T, h = hash(x + 9, y + 3), on = land[y * cols + x];
    if (!on && !post(x, y) && h < .05) { R(X + 7, Y + 7, 2, 6, '#538743'); R(X + 5, Y + 4, 6, 5, '#fff6db'); R(X + 7, Y + 5, 2, 2, '#ef8841'); }
    else if (!on && !post(x, y) && h < .13) { const a = X + 3 + Math.floor(h * 50), f = ['#fff6db', '#ef8841', '#f27ea5'][Math.floor(h * 1000) % 3]; R(a, Y + 8, 1, 4, '#538743'); R(a - 1, Y + 6, 3, 1, f); R(a, Y + 5, 1, 3, f); }
    if (on === 2 && h > .8 && [[-1, 0], [1, 0], [0, -1], [0, 1]].every(([a, b]) => land[near(x + a, y + b)] === 2)) { R(X + 4, Y + 7, 7, 3, '#4c9a58'); R(X + 5, Y + 6, 5, 1, '#7cc06a'); R(X + 8, Y + 5, 2, 2, '#f7b7cb'); }
    if (!post(x, y)) continue;
    const rail = (a, b, w) => { R(a, b, w, 3, '#79452b'); R(a, b, w, 1, '#e6a655'); };
    if (post(x + 1, y)) { rail(X + 8, Y + 4, T); rail(X + 8, Y + 9, T); }
    if (post(x, y + 1)) { R(X + 6, Y + 8, 4, T - 2, '#79452b'); R(X + 6, Y + 8, 1, T - 2, '#e6a655'); }
    R(X + 5, Y, 6, 14, '#5f3520'); R(X + 6, Y + 1, 4, 12, '#b97a40'); R(X + 6, Y, 3, 2, '#ebac61');
  }
  const spot = c.matches(':focus-visible') ? at : over;
  if (spot) { const [x, y] = spot; g.lineWidth = 1; g.strokeStyle = '#143e34'; g.strokeRect(x * T + .5, y * T + .5, T - 1, T - 1); g.strokeStyle = '#fff9e9'; g.strokeRect(x * T + 1.5, y * T + 1.5, T - 3, T - 3); }
}
function lay(x, y) {
  if (x < 0 || y < 0 || x >= cols || y >= rows) return;
  const i = y * cols + x;
  if (tool === 3) { fence[i] = 1; if (land[i] === 2) land[i] = 0; } else { land[i] = tool; if (tool !== 1) fence[i] = 0; } // a fence can cross a path, but not a pond
}
function to([x, y]) {
  const n = Math.max(1, Math.abs(x - last[0]), Math.abs(y - last[1]));
  for (let k = 0; k <= n; k++) lay(Math.round(last[0] + (x - last[0]) * k / n), Math.round(last[1] + (y - last[1]) * k / n));
  last = [x, y]; draw();
}
const cell = e => { const r = c.getBoundingClientRect(); return [Math.floor((e.clientX - r.left) * cols / r.width), Math.floor((e.clientY - r.top) * rows / r.height)]; };
c.onpointerdown = e => { if (e.button) return; c.setPointerCapture(e.pointerId); last = cell(e); at = [Math.min(cols - 1, Math.max(0, last[0])), Math.min(rows - 1, Math.max(0, last[1]))]; to(last); };
c.onpointermove = e => {
  const p = cell(e);
  if (e.pointerType === 'mouse' && !(over && p[0] === over[0] && p[1] === over[1])) { over = p; if (!last) draw(); }
  if (last && (p[0] !== last[0] || p[1] !== last[1])) to(p);
};
c.onpointerleave = () => { over = null; draw(); };
c.onpointerup = c.onpointercancel = c.onlostpointercapture = () => { last = null; };

const MOVES = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] };
const say = did => { const i = at[1] * cols + at[0]; said.textContent = `${did ? 'Painted. ' : ''}Column ${at[0] + 1}, row ${at[1] + 1}: ${NAMES[fence[i] ? 3 : land[i]]}`; };
c.onkeydown = e => {
  const m = MOVES[e.key], space = e.key === ' ';
  if (!m && !space || e.ctrlKey || e.metaKey || e.altKey) return;
  e.preventDefault();
  if (m) at = [Math.min(cols - 1, Math.max(0, at[0] + m[0])), Math.min(rows - 1, Math.max(0, at[1] + m[1]))]; else held = true;
  if (held) lay(...at); // keep Space down to draw a line
  draw(); say(held);
};
c.onkeyup = e => { if (e.key === ' ') held = false; };
c.onfocus = draw; c.onblur = () => { held = false; draw(); };
for (const b of brushes) b.onclick = () => { tool = +b.dataset.brush; for (const o of brushes) o.setAttribute('aria-pressed', o === b); };
document.getElementById('reset').onclick = () => { reset(); said.textContent = 'The meadow is back to how it started.'; };
new ResizeObserver(size).observe(c); size();
}

// In the editor / In the game
{
const views = [...document.querySelectorAll('#grove figure')], tabs = [...document.querySelectorAll('#grove .tools button')];
const show = n => { views.forEach((v, i) => v.toggleAttribute('data-off', i !== n)); tabs.forEach((t, i) => t.setAttribute('aria-pressed', i === n)); };
tabs.forEach((t, i) => { t.onclick = () => show(i); }); show(0);
}

// Any picture opens larger. Without this script, its link opens the picture itself.
{
const big = document.getElementById('big'), img = big.querySelector('img');
for (const a of document.querySelectorAll('.zoom')) a.onclick = e => { if (e.ctrlKey || e.metaKey || e.shiftKey) return; e.preventDefault(); img.src = a.href; img.alt = a.firstElementChild.alt; big.showModal(); };
big.querySelector('button').onclick = () => big.close();
big.onclick = e => { if (e.target === big) big.close(); };
}

// Copy buttons, only where copying is possible.
if (navigator.clipboard) for (const box of document.querySelectorAll('.code')) {
  const b = document.createElement('button'), code = box.querySelector('code').textContent; let t;
  b.textContent = 'Copy'; b.setAttribute('aria-live', 'polite');
  b.onclick = async () => {
    try { await navigator.clipboard.writeText(code); b.textContent = 'Copied'; }
    catch { getSelection().selectAllChildren(box.querySelector('code')); b.textContent = 'Selected, now copy it'; }
    clearTimeout(t); t = setTimeout(() => { b.textContent = 'Copy'; }, 2500);
  };
  box.append(b);
}

// The clips play while they are on screen, and wait for the button if the visitor prefers less motion or less data.
{
const clips = [...document.querySelectorAll('.film video')], hold = document.getElementById('hold'), seen = new Set();
let on = !matchMedia('(prefers-reduced-motion:reduce)').matches && !navigator.connection?.saveData;
const set = () => { hold.textContent = on ? 'Pause the clips' : 'Play the clips'; for (const v of clips) if (on && seen.has(v)) v.play().catch(() => {}); else v.pause(); };
for (const v of clips) v.controls = false;
hold.hidden = false; hold.onclick = () => { on = !on; set(); };
const watch = new IntersectionObserver(list => { for (const e of list) e.isIntersecting ? seen.add(e.target) : seen.delete(e.target); set(); }, { threshold: .35 });
clips.forEach(v => watch.observe(v)); set();
}
