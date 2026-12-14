// ハワイアンパラダイス：画面と演出（抽選はすべてサーバーが行う。ここは結果を見せるだけ）
const $ = id => document.getElementById(id);
const sleep = ms => new Promise(r => setTimeout(r, ms));
// 高速モード：通常の回転の待ち時間をまとめて縮める（フリーズやボーナス演出はそのまま）
let turbo = false;
const pace = () => turbo ? 0.12 : 0.3;
const wait = ms => sleep(ms * pace());
// オート回転：オンのあいだは止まるたびに自動で次を回す。エラーや退店で止まる
// 回数がけ：回数を決めておくと、その回数を回したところでオートが止まる（0 = 止まるまでずっと）
const AUTO_COUNTS = [0, 10, 30, 50, 100];
let auto = false, autoCount = 0, autoLeft = 0;
try { const c = Number(localStorage.getItem('tida-auto-count')); if (AUTO_COUNTS.includes(c)) autoCount = c; } catch {}
function autoLabel() {
  $('autoCount').querySelector('b').textContent = autoCount ? `${autoCount}回` : 'ずっと';
  $('auto').querySelector('b').textContent = !auto ? 'OFF' : autoCount ? `のこり${autoLeft}` : 'ON';
}
function setAuto(on) {
  auto = on; autoLeft = autoCount; const b = $('auto'); b.classList.toggle('on', on); b.setAttribute('aria-pressed', on); autoLabel();
  if (on && phase === 'idle') lever();
}

// ================= 音（ファイルを使わずに合成する） =================
const Sound = (() => {
  let ctx = null, bgmTimer = null;
  const enabled = () => $('sound').checked;
  function ac() { if (!ctx) ctx = new (window.AudioContext || window.webkitAudioContext)(); if (ctx.state === 'suspended') ctx.resume(); return ctx; }
  function tone(freq, dur, { type = 'square', vol = 0.08, at = 0, to = null } = {}) {
    if (!enabled()) return;
    const c = ac(), t = c.currentTime + at, o = c.createOscillator(), g = c.createGain();
    o.type = type; o.frequency.setValueAtTime(freq, t);
    if (to) o.frequency.exponentialRampToValueAtTime(to, t + dur);
    g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g).connect(c.destination); o.start(t); o.stop(t + dur + 0.02);
  }
  function noise(dur, { vol = 0.1, at = 0 } = {}) {
    if (!enabled()) return;
    const c = ac(), len = Math.floor(c.sampleRate * dur), buf = c.createBuffer(1, len, c.sampleRate), d = buf.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / len);
    const s = c.createBufferSource(), g = c.createGain(); s.buffer = buf; g.gain.value = vol;
    s.connect(g).connect(c.destination); s.start(c.currentTime + at);
  }
  // 明るいハワイ風の音階（ド・レ・ミ・ソ・ラ）
  const ALOHA = [523, 587, 659, 784, 880, 1047, 1175, 1319, 1568];
  return {
    unlock: () => { try { ac(); } catch {} },
    lever: () => { noise(0.05, { vol: 0.2 }); tone(140, 0.08, { type: 'triangle', vol: 0.2 }); },
    stop: i => tone([392, 440, 494][i], 0.08, { type: 'triangle', vol: 0.25 }),
    lamp: () => { tone(700, 0.45, { type: 'sawtooth', vol: 0.07, to: 2400 }); [1568, 2093, 2637].forEach((f, i) => tone(f, 0.5, { type: 'sine', vol: 0.12, at: 0.35 + i * 0.07 })); },
    rainbow: () => { for (let i = 0; i < 12; i++) tone(ALOHA[i % ALOHA.length] * 2, 0.25, { type: 'sine', vol: 0.1, at: i * 0.06 }); tone(500, 1.2, { type: 'sawtooth', vol: 0.06, to: 3000 }); },
    hint: () => { tone(2600, 0.12, { type: 'sine', vol: 0.15 }); tone(3200, 0.2, { type: 'sine', vol: 0.12, at: 0.1 }); },
    freeze: () => { tone(80, 2.2, { type: 'sawtooth', vol: 0.12, to: 40 }); },
    coin: n => { for (let i = 0; i < Math.min(n, 15); i++) tone(1800 + (i % 3) * 200, 0.05, { type: 'square', vol: 0.05, at: i * 0.045 }); },
    reach: () => { tone(880, 0.15, { vol: 0.08 }); tone(1175, 0.25, { vol: 0.08, at: 0.12 }); },
    fanfare: type => {
      const big = [523, 659, 784, 1047, 784, 1047, 1319, 1568], reg = [659, 784, 988, 1319];
      (type === 'big' ? big : reg).forEach((f, i) => { tone(f, 0.22, { type: 'square', vol: 0.09, at: i * 0.13 }); tone(f / 2, 0.22, { type: 'triangle', vol: 0.12, at: i * 0.13 }); });
    },
    firework: () => { tone(300, 0.35, { type: 'sine', vol: 0.06, to: 1400 }); noise(0.35, { vol: 0.22, at: 0.3 }); [2637, 3136].forEach((f, i) => tone(f, 0.25, { type: 'sine', vol: 0.05, at: 0.32 + i * 0.05 })); },
    drumroll: sec => { for (let t = 0, gap = 0.12; t < sec; t += gap, gap = Math.max(0.035, gap * 0.93)) noise(0.04, { vol: 0.15, at: t }); },
    win: () => { [523, 659, 784, 1047, 1319, 1568, 2093].forEach((f, i) => tone(f, 0.6, { type: 'square', vol: 0.07, at: i * 0.07 })); noise(0.5, { vol: 0.2, at: 0.5 }); },
    tease: () => { [1200, 1600, 2000].forEach((f, i) => tone(f, 0.12, { type: 'sine', vol: 0.12, at: i * 0.09 })); tone(300, 0.5, { type: 'sawtooth', vol: 0.05, to: 1200 }); },
    heart: sec => { for (let t = 0; t < sec; t += 0.42) { tone(70, 0.12, { type: 'sine', vol: 0.35, at: t }); tone(60, 0.12, { type: 'sine', vol: 0.3, at: t + 0.16 }); } },
    miss: () => { tone(600, 0.5, { type: 'triangle', vol: 0.15, to: 150 }); },
    jackpot: () => { for (let i = 0; i < 24; i++) tone(2000 + (i % 4) * 300, 0.06, { type: 'square', vol: 0.05, at: i * 0.05 }); noise(0.8, { vol: 0.18, at: 0.1 }); },
    lose: () => { [523, 440, 349].forEach((f, i) => tone(f, 0.35, { type: 'triangle', vol: 0.15, at: i * 0.25 })); },
    bgm: type => {
      Sound.bgmStop(); if (!enabled()) return;
      const melody = type === 'big' ? [0, 1, 3, 4, 5, 4, 3, 1, 2, 3, 1, 0, 1, 3, 4, 8] : [5, 4, 3, 1, 3, 4, 5, 7];
      let step = 0;
      bgmTimer = setInterval(() => {
        const n = melody[step % melody.length];
        tone(ALOHA[n], 0.16, { type: 'square', vol: 0.035 });
        if (step % 2 === 0) tone(ALOHA[n] / 4, 0.18, { type: 'triangle', vol: 0.08 });
        if (step % 4 === 0) noise(0.03, { vol: 0.06 });
        step++;
      }, type === 'big' ? 170 : 210);
    },
    bgmStop: () => { clearInterval(bgmTimer); bgmTimer = null; },
  };
})();

// ================= リール =================
const SYMBOL_HTML = {
  seven: '<span class="sym-seven">7</span>', bar: '<span class="sym-bar">BAR</span>',
  pine: '🍍', grape: '🍇', cherry: '🍒', hibi: '🌺', shell: '🐚',
};
// 各リールは7種類の図柄を3回ずつ並べた21コマ（どの図柄も最大6コマで止められる）
const ORDERS = [
  ['seven', 'grape', 'pine', 'cherry', 'bar', 'hibi', 'shell'],
  ['seven', 'pine', 'cherry', 'grape', 'shell', 'bar', 'hibi'],
  ['seven', 'shell', 'grape', 'hibi', 'pine', 'bar', 'cherry'],
];
const STRIPS = ORDERS.map(o => [...o, ...o, ...o]);
const N = 21, SPEED = 40; // コマ/秒（高速モードでは倍）

class Reel {
  constructor(i) {
    this.i = i; this.strip = STRIPS[i]; this.el = $(`strip${i}`); this.box = this.el.parentElement;
    this.el.innerHTML = [...this.strip, ...this.strip, ...this.strip].map(s => `<div class="cell">${SYMBOL_HTML[s]}</div>`).join('');
    this.pos = Math.floor(Math.random() * N); // 中段に来ているコマ番号（小数あり）
    this.spinning = false; this.render();
  }
  render() {
    const cell = this.el.firstElementChild.getBoundingClientRect().height || 84;
    const top = ((this.pos - 1) % N + N) % N + N; // 上段のコマ（真ん中の束を使う）
    this.el.style.transform = `translateY(${-top * cell}px)`;
  }
  start() { this.spinning = true; this.stopping = null; this.box.classList.remove('landed'); this.box.classList.add('spinning'); }
  tick(dt) {
    if (!this.spinning) return;
    if (this.stopping) {
      const s = this.stopping; s.t += dt;
      const k = Math.min(1, s.t / s.dur), ease = 1 - Math.pow(1 - k, 3);
      this.pos = s.from - (s.from - s.to) * ease;
      if (k >= 1) { this.pos = ((s.to % N) + N) % N; this.spinning = false; this.stopping = null; this.box.classList.remove('spinning'); retrigger(this.box, 'landed'); s.done(); }
    } else this.pos -= SPEED * (turbo ? 2 : 1) * dt; // 図柄は上から下へ流れる
    this.render();
  }
  // 中段に target が来るところまですべらせて止める
  // slow=true はリーチのじらし：同じ図柄をもう1周ぶん通り過ぎながら、ゆっくり止まる
  stop(target, slow = false) {
    return new Promise(done => {
      let p = Math.floor(this.pos);
      while (this.strip[((p % N) + N) % N] !== target) p--;
      if (slow) p -= 7;
      const dist = this.pos - p;
      const dur = slow ? (turbo ? 1.1 : 1.9) : (0.09 + dist / SPEED * 0.9) * (turbo ? 0.3 : 0.5);
      this.stopping = { from: this.pos, to: p, t: 0, dur, done };
    });
  }
}
const reels = [0, 1, 2].map(i => new Reel(i));
let last = performance.now();
// 描画が遅い端末でも実時間どおりに止まるよう、1コマで進める時間の上限は0.2秒
(function loop(now) { const dt = Math.min(0.2, (now - last) / 1000); last = now; reels.forEach(r => r.tick(dt)); requestAnimationFrame(loop); })(last);
addEventListener('resize', () => reels.forEach(r => r.render()));

// ================= 画面 =================
let info = null, state = null, phase = 'idle', current = null, stopped = [], stopQueue = Promise.resolve();
const fmt = n => Number(n).toLocaleString();

async function api(path, options = {}) {
  const res = await fetch(path, { ...options, headers: { 'Content-Type': 'application/json' } });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw Object.assign(Error(data.error || '通信に失敗しました'), { status: res.status });
  return data;
}
function retrigger(el, cls) { el.classList.remove(cls); void el.offsetWidth; el.classList.add(cls); }
function message(html) { const m = $('message'); if (m.innerHTML === html) return; m.innerHTML = html; retrigger(m, 'new'); }
function setLamp(color) { $('lamp').className = 'lamp' + (color === 'rainbow' ? ' rainbow' : color ? ' on' : ''); }
function shake(el) { retrigger(el, 'shake'); }
function setPhase(p) {
  phase = p; document.body.dataset.phase = p === 'spinning' ? 'spin' : p; updateButtons();
  if (p === 'idle' && auto && autoCount && autoLeft <= 0) { setAuto(false); message(`${autoCount}回まわしました`); }
  if (p === 'idle' && auto) setTimeout(() => { if (auto && phase === 'idle' && !$('gamePanel').hidden) lever(); }, 300 * pace());
}
function petals(n = 30) {
  const box = $('petals');
  for (let i = 0; i < n; i++) {
    const s = document.createElement('span');
    s.textContent = ['🌺', '🌸', '✨', '🌴'][i % 4];
    s.style.left = Math.random() * 100 + 'vw';
    s.style.animationDuration = 2.5 + Math.random() * 3 + 's';
    s.style.animationDelay = Math.random() * 1.5 + 's';
    box.appendChild(s); setTimeout(() => s.remove(), 7000);
  }
}
// 画面全体を白く光らせる
function screenFlash(color = '#fff') { const f = document.createElement('div'); f.className = 'screen-flash'; f.style.background = color; $('fx').appendChild(f); setTimeout(() => f.remove(), 700); }
// 画面の上からメダルを降らせる
function coinRain(n = 60) {
  const fx = $('fx');
  for (let i = 0; i < n; i++) {
    const c = document.createElement('i'); c.className = 'coin rain'; fx.appendChild(c);
    const x = Math.random() * innerWidth, d = 1200 + Math.random() * 1400;
    c.animate([{ transform: `translate(${x}px, -40px) rotateY(0)` }, { transform: `translate(${x + (Math.random() - .5) * 160}px, ${innerHeight + 40}px) rotateY(${720 + Math.random() * 720}deg)` }],
      { duration: d, delay: Math.random() * 900, easing: 'cubic-bezier(.4,0,.8,.6)', fill: 'forwards' }).finished.then(() => c.remove());
  }
}
// 花火を打ち上げる（暗い幕の上で光るよう、指定した場所に出す）
function fireworks(times = 6, spanMs = 2400, box = $('overlay')) {
  const colors = ['#ffd84a', '#ff4d6d', '#4dd8ff', '#7dff6a', '#ff9df2', '#ffffff'];
  for (let k = 0; k < times; k++) setTimeout(() => {
    if (box.hidden) return;
    const cx = innerWidth * (0.15 + Math.random() * 0.7), cy = innerHeight * (0.12 + Math.random() * 0.45);
    const col = colors[Math.floor(Math.random() * colors.length)], n = 22, r = 90 + Math.random() * 90;
    Sound.firework();
    for (let i = 0; i < n; i++) {
      const p = document.createElement('i'); p.className = 'spark'; p.style.background = col; p.style.boxShadow = `0 0 8px ${col}`; box.appendChild(p);
      const a = (i / n) * Math.PI * 2, x = Math.cos(a) * r, y = Math.sin(a) * r;
      p.animate([{ transform: `translate(${cx}px, ${cy}px) scale(1)`, opacity: 1 }, { transform: `translate(${cx + x}px, ${cy + y + 40}px) scale(.3)`, opacity: 0 }],
        { duration: 1100, easing: 'cubic-bezier(.1,.8,.3,1)', fill: 'forwards' }).finished.then(() => p.remove());
    }
  }, k * spanMs / times);
}
// 文字を1文字ずつ跳ねさせる
const bounceText = t => [...t].map((c, i) => `<span style="animation-delay:${i * 0.06}s">${c}</span>`).join('');
// 好きな場所に文字を浮かばせる
function floatText(text, el, cls = '') {
  const r = el.getBoundingClientRect(), t = document.createElement('div');
  t.className = 'float-pay ' + cls; t.textContent = text;
  t.style.left = r.left + r.width / 2 + 'px'; t.style.top = r.top + r.height / 2 + 'px';
  $('fx').appendChild(t); setTimeout(() => t.remove(), 1600);
}
async function overlay(html, ms) { $('overlayInner').innerHTML = html; $('overlay').hidden = false; await sleep(ms); }
function closeOverlay() { $('overlay').hidden = true; }

// 台の上の電球を、アーチに沿って並べる
function buildBulbs() {
  const box = $('bulbs'), n = 26;
  box.innerHTML = '';
  for (let k = 0; k < n; k++) {
    const t = Math.PI * (k / (n - 1));           // 左下 → 上 → 右下
    const b = document.createElement('i');
    b.style.left = 50 - 48 * Math.cos(t) + '%';
    b.style.top = 92 - 84 * Math.sin(t) + '%';
    b.style.animationDelay = (k * 0.055).toFixed(3) + 's';
    box.appendChild(b);
  }
}

// 数字をくるくる変える
const rolling = new WeakMap();
function rollNumber(el, to, { prefix = '', suffix = '', ms = 600 } = {}) {
  const from = Number(el.dataset.value ?? to);
  el.dataset.value = to;
  cancelAnimationFrame(rolling.get(el));
  if (from === to) { el.textContent = prefix + fmt(to) + suffix; return; }
  const t0 = performance.now();
  const step = now => {
    const k = Math.min(1, (now - t0) / ms), v = Math.round(from + (to - from) * (1 - Math.pow(1 - k, 3)));
    el.textContent = prefix + fmt(v) + suffix;
    if (k < 1) rolling.set(el, requestAnimationFrame(step));
  };
  rolling.set(el, requestAnimationFrame(step));
}

// 払い出しのメダルを、リールから貸機へ飛ばす
function flyCoins(n) {
  const from = $('reelsFrame').getBoundingClientRect(), to = $('coinSlot').getBoundingClientRect();
  const fx = $('fx');
  const tag = document.createElement('div');
  const g = n * (current?.rate || 1);
  tag.className = 'float-pay' + (g >= 200 ? ' huge' : ''); tag.textContent = `+${fmt(g)}G`;
  tag.style.left = from.left + from.width / 2 + 'px'; tag.style.top = from.top + from.height / 2 + 'px';
  fx.appendChild(tag); setTimeout(() => tag.remove(), 1600);
  for (let i = 0; i < Math.min(n, 14); i++) {
    const c = document.createElement('i'); c.className = 'coin'; fx.appendChild(c);
    const sx = from.left + from.width * (0.25 + Math.random() * 0.5), sy = from.top + from.height * 0.5;
    const ex = to.left + to.width / 2, ey = to.top + to.height / 2;
    const arc = -80 - Math.random() * 90;
    c.animate([
      { transform: `translate(${sx}px, ${sy}px) scale(.4)`, opacity: 0 },
      { transform: `translate(${(sx + ex) / 2}px, ${Math.min(sy, ey) + arc}px) scale(1) rotateY(360deg)`, opacity: 1, offset: .5 },
      { transform: `translate(${ex}px, ${ey}px) scale(.6) rotateY(720deg)`, opacity: .9 },
    ], { duration: 650 + Math.random() * 250, delay: i * 45, easing: 'cubic-bezier(.3,.1,.4,1)', fill: 'forwards' })
      .finished.then(() => c.remove());
  }
}
async function countPay(n) {
  const el = $('payView');
  for (let i = 1; i <= n; i++) { el.textContent = i; retrigger(el, 'bump'); await sleep(Math.max(4, 140 / n) * pace()); }
}

// ---- 1枚の値段 ----
let currentRate = 10;
try { currentRate = Math.min(33, Math.max(10, Number(localStorage.getItem('tida-rate')) || 10)); } catch {}
function rate() { return currentRate; }
function setRate(v) {
  if (state?.lockedRate) return;
  const min = info?.rateMin ?? 10, max = info?.rateMax ?? 33;
  currentRate = Math.min(max, Math.max(min, v));
  try { localStorage.setItem('tida-rate', currentRate); } catch {}
  retrigger($('rateView'), 'tick');
  showRate();
}
function showRate() {
  const locked = state?.lockedRate;
  if (locked) currentRate = locked;
  $('rateView').textContent = currentRate; $('spinCost').textContent = currentRate * 3;
  document.querySelectorAll('.chip').forEach(b => { b.disabled = Boolean(locked); b.classList.toggle('on', Number(b.dataset.rate) === currentRate); });
  $('rateUp').disabled = $('rateDown').disabled = Boolean(locked);
  $('rateLock').hidden = !locked;
  if (phase === 'idle') $('betView').textContent = currentRate * 3;
}

function showBonusBar() {
  const b = state?.bonus;
  if (!b || b.game === 0) { $('bonusBar').hidden = true; return; }
  $('bonusBar').hidden = false;
  $('bonusBar').className = 'bonus-bar ' + b.type;
  $('bonusBar').textContent = `${b.type.toUpperCase()} ${b.game}/${b.total}G ・ ${b.got}枚${b.chain > 1 ? ` ・ ${b.chain}連` : ''}`;
}
function setMode(type) {
  if (type) document.body.dataset.mode = type; else delete document.body.dataset.mode;
}

let lastCounts = null;
function showStats() {
  const s = state.stats;
  if (String(s.since) !== $('since').textContent) { $('since').textContent = s.since; retrigger($('since'), 'tick'); }
  rollNumber($('spins'), s.spins, { ms: 300 });
  $('bigCount').textContent = s.big; $('regCount').textContent = s.reg;
  if (lastCounts) {
    if (s.big > lastCounts.big) retrigger($('bulbBig'), 'on');
    if (s.reg > lastCounts.reg) retrigger($('bulbReg'), 'on');
  }
  lastCounts = { big: s.big, reg: s.reg };
  $('combined').textContent = s.big + s.reg ? '1/' + Math.round((s.normal || 0) / (s.big + s.reg)) : '-';
  // 当たりまでのゲーム数のグラフ（古い順に左から）
  const hits = s.history.slice(0, 20).reverse();
  const max = Math.max(300, ...hits.map(h => h.since));
  const sig = hits.map(h => h.type + h.since).join();
  if ($('graph').dataset.sig !== sig) {
    $('graph').dataset.sig = sig;
    $('graph').innerHTML = hits.length
      ? hits.map((h, i) => `<i class="${h.type}" title="${h.type.toUpperCase()} ${h.since}G" style="height:${Math.max(6, h.since / max * 100)}%;animation-delay:${i * 30}ms"></i>`).join('')
      : '<span class="empty">当たりが出るとグラフが伸びます</span>';
  }
  $('history').innerHTML = s.history.map(h =>
    `<li><span class="t-${h.type}">${h.type.toUpperCase()}</span><span>${h.since}G${h.chain > 1 ? ` ${h.chain}連` : ''}</span><span>${h.got}枚</span></li>`).join('');
  const net = s.payG - s.betG;
  // 負けているときは何も出さない（マイナスは見せない）
  $('sessionNet').innerHTML = net >= 0 ? `この台で <span class="plus">+${fmt(net)}G</span>` : '';
  showBonusBar(); showRate();
}
async function loadBalance() {
  try {
    const u = await api('/api/balance');
    const before = Number($('balance').dataset.value);
    if (before && u.balance > before) floatText(`+${fmt(u.balance - before)}G`, $('balance'), 'gain');
    rollNumber($('balance'), u.balance, { suffix: 'G', ms: 700 });
    $('debt').textContent = u.debt ? `借金 ${fmt(u.debt)}G` : '';
  } catch (err) { if (err.status === 401) return showLogin(err.message); $('balance').textContent = '---'; message(err.message); }
}

function updateButtons() {
  $('lever').disabled = phase !== 'idle';
}

// ================= 1回転の流れ =================
async function lever() {
  if (phase !== 'idle') return;
  Sound.unlock();
  setPhase('requesting');
  if (auto && autoCount) { autoLeft--; autoLabel(); }
  Sound.lever();
  $('reelsFrame').classList.remove('win');
  $('payView').textContent = 0;
  let res;
  try { res = await api('/api/spin', { method: 'POST', body: JSON.stringify({ rate: rate() }) }); }
  catch (err) { if (auto) setAuto(false); setPhase('idle'); if (err.status === 401) showLogin(err.message); else message(err.message); return; }
  current = res; stopped = [false, false, false];
  $('betView').textContent = res.bet;
  message(res.bonus ? `${res.bonus.type.toUpperCase()} ${res.bonus.game}/${res.bonus.total}G` : '・・・');

  // レバーONの演出：フリーズ → 先告知 → 予兆
  if (res.lamp?.freeze) {
    $('freeze').hidden = false; Sound.freeze(); message('……');
    await sleep(2400);
    $('freeze').hidden = true;
  }
  if (res.lamp?.timing === 'lever') {
    setLamp(res.lamp.color);
    res.lamp.color === 'rainbow' ? Sound.rainbow() : Sound.lamp();
    shake($('lamp'));
    if (!res.fanfare) message(res.lamp.next ? '次ゲーム告知！' : 'ボーナス確定！');
  }
  if (res.hint) { Sound.hint(); screenFlash('#ffe9a8'); retrigger($('reelsFrame'), 'flash'); setTimeout(() => $('reelsFrame').classList.remove('flash'), 700); }
  if (res.tease && !res.lamp) { Sound.tease(); retrigger($('lamp'), 'tease'); message('<span class="msg-hot">チャンス!?</span>'); }

  reels.forEach(r => r.start());
  setPhase('spinning');
  // リールは自動で左から順に止まる。7-7 のリーチのときは最後のリールをじらす
  await wait(800);
  for (let i = 0; i < 3; i++) {
    const reach = i === 2 && current.symbols[0] === 'seven' && current.symbols[1] === 'seven';
    if (reach) {
      document.body.classList.add('reaching'); $('reelsFrame').classList.add('reach');
      message('<span class="msg-hot">リーチ!!</span>'); Sound.heart(turbo ? 1.4 : 2.4); retrigger(document.body, 'quake');
      await wait(900);
    }
    await stopReel(i, reach);
    $('reelsFrame').classList.remove('reach'); document.body.classList.remove('reaching');
    if (reach && current.symbols[2] !== 'seven' && !current.fanfare && !current.lamp) {
      Sound.miss(); shake($('reelsFrame'));
      message(current.symbols[2] === 'shell' ? '<span class="msg-hot">おしいっ!! あと1コマ!!</span>' : 'ざんねん…つぎこそ!!');
    }
    if (i < 2) await wait(220);
  }
}

function stopReel(i, slow = false) {
  if (phase !== 'spinning' || stopped[i]) return stopQueue;
  stopped[i] = true;
  stopQueue = stopQueue.then(async () => {
    await reels[i].stop(current.symbols[i], slow);
    Sound.stop(i);
    const shown = current.symbols.filter((_, k) => stopped[k] && !reels[k].spinning);
    if (shown.length === 2 && shown.every(s => s === 'seven')) Sound.reach();
    if (stopped.every(Boolean) && reels.every(r => !r.spinning)) await finish();
  });
  return stopQueue;
}

async function finish() {
  setPhase('result');
  const res = current;
  // 後告知（第3停止）
  if (res.lamp?.timing === 'stop3') {
    await wait(250);
    setLamp(res.lamp.color); res.lamp.color === 'rainbow' ? Sound.rainbow() : Sound.lamp(); shake($('lamp'));
    message('<span class="msg-hot">ボーナス確定!!</span>'); petals(30); screenFlash(); retrigger(document.body, 'quake');
  }
  // ボーナス開始のファンファーレ
  if (res.fanfare) {
    setLamp(null); setMode(res.fanfare); Sound.fanfare(res.fanfare); Sound.jackpot(); petals(80); screenFlash(); coinRain(res.fanfare === 'big' ? 90 : 50); retrigger(document.body, 'quake');
    // 1段目：画面いっぱいに「確定!!」（いくら出るかは見せず、夢をふくらませる）
    await overlay(`<div class="ov-burst rainbow"></div><div class="ov-kakutei">${bounceText('確定!!')}</div>`, 700);
    // 2段目：ファンファーレ＋花火＋金のメッセージ
    screenFlash('#ffd84a'); fireworks(res.fanfare === 'big' ? 8 : 5, 2600); coinRain(res.fanfare === 'big' ? 70 : 40);
    const dream = res.fanfare === 'big' ? ['夢は 無限大!!', 'めざせ 大連チャン!!'] : ['ここから 連チャンへ!!', '夢は まだまだ!!'];
    await overlay(`<div class="ov-burst"></div><div class="ov-fanfare ${res.fanfare}">${res.fanfare === 'big' ? 'BIG<br>BONUS!!' : 'REGULAR<br>BONUS!'}</div>`
      + `<div class="ov-dream">${bounceText(dream[0])}</div><div class="ov-dream sub">${bounceText(dream[1])}</div>`, 2600);
    // 3段目：ルール。ボーナスの最後に継続すれば、もう1回ボーナスがもらえる
    Sound.hint();
    await overlay(`<div class="ov-burst"></div><div class="ov-rule"><div class="ov-rule-head">${bounceText('連チャンのチャンス!!')}</div>`
      + `<p>ボーナスの最後に<br><b>アロハ継続チャレンジ</b></p><p class="ov-rule-big">継続すれば<br><b>もう1回ボーナス!!</b></p><p>何回でも続くよ!!</p></div>`, 2400);
    closeOverlay(); Sound.bgm(res.fanfare);
  }
  if (res.payout > 0) {
    $('reelsFrame').classList.add('win');
    Sound.coin(res.pay);
    flyCoins(res.pay);
    if (!res.bonus) message(`${{ replay: 'リプレイ', grape: 'ブドウ', cherry: 'チェリー' }[res.role] || ''} ${res.pay}枚（${fmt(res.payout)}G）`);
    await countPay(res.pay);
  }
  state = res.state;
  showStats();
  if (res.bonus) message(`${res.bonus.type.toUpperCase()} のこり${res.bonus.left}G ・ +${fmt(res.payout)}G`);
  if (res.chain) await chainChallenge(res);
  if (res.warning) message(res.warning);
  loadBalance();
  setPhase('idle');
}

// ボーナス最終ゲームの継続チャレンジ
async function chainChallenge(res) {
  const { continued, level, next, count } = res.chain;
  const gotG = res.bonus.got * res.rate;
  Sound.bgmStop();
  await sleep(400);
  const labels = { 1: 'チャンス', 2: 'チャンスアップ！', 3: '激アツ!!', 4: '継続確定!!!' };
  for (const n of [3, 2, 1]) {
    await overlay(`<div class="lv${level}"><div class="ov-title">アロハ継続チャレンジ</div><div class="ov-sun"></div><div class="ov-title">${labels[level]}</div><div class="ov-count">${n}</div></div>`, 0);
    Sound.drumroll(0.9); await sleep(900);
  }
  if (continued) {
    Sound.win(); Sound.jackpot(); petals(100); coinRain(120); screenFlash(); fireworks(6, 2400); setLamp(level === 4 ? 'rainbow' : 'sun'); retrigger(document.body, 'quake');
    await overlay(`<div class="ov-burst"></div><div class="ov-result win">継続!!</div><div class="ov-chain">${count + 1}<small>連チャン!!</small></div><div class="ov-sub">ここまで +${fmt(gotG)}G ・ 次は ${next.toUpperCase()}</div><div class="ov-dream">${bounceText('夢は まだまだ 続く!!')}</div>`, 2600);
    message('継続！回してボーナス開始');
  } else {
    Sound.lose(); setMode(null); Sound.coin(15); coinRain(40);
    await overlay(`<div class="ov-sub">${count}連チャン おつかれさま!</div><div class="ov-total-label">TOTAL</div><div class="ov-total">+${fmt(gotG)}G</div><div class="ov-sub">${res.bonus.got}枚 GET!! また当てよう!!</div>`, 2600);
    message(`おつかれさま！ ${count}連チャンでした`);
  }
  closeOverlay();
}

// ================= ログイン =================
// ログインし直したとき、前の画面に残った「ログインしてください」などを消してから見せる
function showGame(user) { message('ボタンを押して回そう'); $('loginMessage').textContent = ''; $('loginPanel').hidden = true; $('gamePanel').hidden = false; $('welcome').textContent = `${user.name} さん`; buildBulbs(); reels.forEach(r => r.render()); }
// ログインが切れた理由は、ゲーム画面ではなくログイン画面に出す
function showLogin(reason = '') { $('loginMessage').textContent = reason; if (auto) setAuto(false); Sound.bgmStop(); setMode(null); $('gamePanel').hidden = true; $('loginPanel').hidden = false; }
function restore(s) {
  state = s; lastCounts = null; showStats();
  if (s.lampOn) { setLamp('sun'); message('ボーナス確定中！回してボーナス開始'); }
  if (s.bonus && s.bonus.game > 0) { setMode(s.bonus.type); message('ボーナス中！'); }
}

$('loginForm').onsubmit = async e => {
  e.preventDefault(); $('loginMessage').textContent = '確認中…';
  try {
    const { user } = await api('/api/login', { method: 'POST', body: JSON.stringify({ username: $('username').value, password: $('password').value }) });
    $('password').value = ''; $('loginMessage').textContent = '';
    const me = await api('/api/me'); showGame(user); restore(me.state); loadBalance();
  } catch (err) { $('loginMessage').textContent = err.message; shake($('loginForm')); }
};
$('logout').onclick = async () => {
  if (phase !== 'idle') return;
  try { await api('/api/logout', { method: 'POST' }); } catch {}
  showLogin();
};

// ================= 操作 =================
$('lever').onclick = lever;
$('auto').onclick = () => { Sound.unlock(); setAuto(!auto); };
// 回数ボタン：押すたびに ∞ → 10 → 30 → 50 → 100 回と切り替わる（オート中に変えると、その回数から数え直す）
$('autoCount').onclick = () => {
  autoCount = AUTO_COUNTS[(AUTO_COUNTS.indexOf(autoCount) + 1) % AUTO_COUNTS.length];
  try { localStorage.setItem('tida-auto-count', autoCount); } catch {}
  autoLeft = autoCount; autoLabel();
};
autoLabel();
$('rateUp').onclick = () => setRate(currentRate + 1);
$('rateDown').onclick = () => setRate(currentRate - 1);
document.querySelectorAll('.chip').forEach(b => b.onclick = () => setRate(Number(b.dataset.rate)));
$('sound').onchange = () => { try { localStorage.setItem('tida-sound', $('sound').checked ? '1' : '0'); } catch {} if (!$('sound').checked) Sound.bgmStop(); else if (state?.bonus?.game > 0) Sound.bgm(state.bonus.type); };
try { $('sound').checked = localStorage.getItem('tida-sound') !== '0'; } catch {}
$('turbo').onchange = () => { turbo = $('turbo').checked; try { localStorage.setItem('tida-turbo', turbo ? '1' : '0'); } catch {} };
try { turbo = $('turbo').checked = localStorage.getItem('tida-turbo') === '1'; } catch {}
addEventListener('keydown', e => {
  if ($('gamePanel').hidden || e.target.tagName === 'INPUT' && e.target.type !== 'checkbox') return;
  if (e.code === 'Space' || e.code === 'Enter') { e.preventDefault(); lever(); }
});

// ================= 起動 =================
api('/api/info').then(i => {
  info = i;
  $('pBig').textContent = `1/${i.big}`; $('pReg').textContent = `1/${i.reg}`;
  $('pAll').textContent = `1/${i.combined}`; $('pCont').textContent = `${i.continueRate}%`;
  $('gBig').textContent = i.bigGames; $('gReg').textContent = i.regGames;
});
api('/api/me').then(me => { showGame(me.user); restore(me.state); loadBalance(); }).catch(() => showLogin());
updateButtons();
