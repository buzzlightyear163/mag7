/* MAG7 site: reads the Flap stocks vault on BNB Chain and draws it.
   Modes: before launch (no vault in config), live (vault set), demo (?demo, example numbers). */
(() => {
'use strict';
const C = window.MAG7_CONFIG || {};
const isAddr = a => /^0x[0-9a-fA-F]{40}$/.test(a || '');
const Q = new URLSearchParams(location.search);
const DEMO = Q.has('demo');
// Before launch only: ?vault=0x…&token=0x… reads another Flap stocks vault, to test the site on real data.
const TEST = !DEMO && !isAddr(C.vault) && isAddr(Q.get('vault'));
const VADDR = isAddr(C.vault) ? C.vault : TEST ? Q.get('vault') : '';
const LIVE = !DEMO && isAddr(VADDR);
const VAULT = LIVE ? VADDR.toLowerCase() : '';
const TOKEN = isAddr(C.token) ? C.token.toLowerCase() : TEST && isAddr(Q.get('token')) ? Q.get('token').toLowerCase() : '';
const $ = s => document.querySelector(s);
const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;

/* ---------- assets ---------- */
const KNOWN = {
  '0x431a3bee82e2ca41e49895cbece5bb0f76a89b7a': ['AAPL', 'Apple', 'AAPLB'],
  '0x80106cb3ead06659a5ad19df39d9b4733863b9b0': ['MSFT', 'Microsoft', 'MSFTB'],
  '0x3f53de71c126bdabae20f9cd64848d317f6c3238': ['GOOGL', 'Alphabet', 'GOOGLB'],
  '0x02fca66c1d1afb4e2a7884261eb00f63598a7436': ['NVDA', 'NVIDIA', 'NVDAB'],
  '0x5b1910eaad6450e50f816082aa078c41f10c292f': ['TSLA', 'Tesla', 'TSLAB'],
  '0x205812cdbed920aff76c6580abd681a46d11efc7': ['QQQ', 'Invesco QQQ', 'QQQB'],
  '0x390a684ef9cade28a7ad0dfa61ab1eb3842618c4': ['AAPL', 'Apple', 'AAPLon'],
  '0x6bfe75d1ad432050ea973c3a3dcd88f02e2444c3': ['MSFT', 'Microsoft', 'MSFTon'],
  '0x091fc7778e6932d4009b087b191d1ee3bac5729a': ['GOOGL', 'Alphabet', 'GOOGLon'],
  '0xa9ee28c80f960b889dfbd1902055218cba016f75': ['NVDA', 'NVIDIA', 'NVDAon'],
  '0x2494b603319d4d9f9715c9f4496d9e0364b59d93': ['TSLA', 'Tesla', 'TSLAon'],
  '0x0cde6936d305d5b34667fc46425e852efd73559a': ['QQQ', 'Invesco QQQ', 'QQQon']
};
const PLAN = ['0x431a3bee82e2ca41e49895cbece5bb0f76a89b7a', '0x80106cb3ead06659a5ad19df39d9b4733863b9b0', '0x3f53de71c126bdabae20f9cd64848d317f6c3238', '0x02fca66c1d1afb4e2a7884261eb00f63598a7436', '0x5b1910eaad6450e50f816082aa078c41f10c292f', '0x205812cdbed920aff76c6580abd681a46d11efc7'];
const DEMO_PX = { AAPL: 328.46, MSFT: 424.75, GOOGL: 262.74, NVDA: 119.48, TSLA: 366.49, QQQ: 627.96 };
const DEMO_VAL = { AAPL: 7140, MSFT: 6880, GOOGL: 6710, NVDA: 7420, TSLA: 6570, QQQ: 7210 };
const meta = a => { const k = KNOWN[a.toLowerCase()]; return k ? { tk: k[0], name: k[1], sym: k[2] } : { tk: a.slice(2, 6).toUpperCase(), name: 'Asset ' + a.slice(0, 8), sym: '' }; };
const isFund = tk => tk === 'QQQ';

/* ---------- chain ---------- */
const EPS = ['https://bsc-rpc.publicnode.com', 'https://bsc-dataseed.bnbchain.org', '/api/rpc'];
const LOG_EPS = ['https://bsc-rpc.publicnode.com', '/api/rpc'];
const SEL = {
  supportedAssets: '0xa80ce55c', basketToken: '0xf51ebfe2', totalBNBReceived: '0x287294c8', assetBnbBudgets: '0xa0aa3aa9',
  sharesDeposited: '0xe1da6204', bnbUsdFeed: '0xd8ac81af', withdrawable: '0xdb90127e', withdrawFor: '0x413f18a8',
  comp: '0xba281fc2', assetValueUsd: '0xdd64c75e', totalSupply: '0x18160ddd', balanceOf: '0x70a08231',
  latestRoundData: '0xfeaf968c', decimals: '0x313ce567', unwrap: '0x39f47693'
};
const TRANSFER = '0xddf252ad1be2c89b69c2b068fc378daa952ba7f163c4a11628f55a4df523b3ef';
const ONE = (10n ** 18n).toString(16).padStart(64, '0');

async function post(url, body, ms) {
  const ctl = new AbortController(); const t = setTimeout(() => ctl.abort(), ms || 12000);
  try {
    const r = await fetch(url, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body), signal: ctl.signal });
    if (!r.ok) throw new Error('http ' + r.status);
    return await r.json();
  } finally { clearTimeout(t); }
}
async function batch(calls, eps) {
  const body = calls.map((c, i) => ({ jsonrpc: '2.0', id: i, method: c.method, params: c.params }));
  let err;
  for (const u of (eps || EPS)) {
    try {
      const r = await post(u, body);
      if (!Array.isArray(r)) throw new Error('not a batch');
      const out = new Array(calls.length).fill(null);
      r.forEach(x => { if (x && typeof x.id === 'number') out[x.id] = x.error ? { error: x.error } : x.result; });
      if (out.every(x => x === null || (x && x.error))) throw new Error('all failed');
      return out;
    } catch (e) { err = e; }
  }
  throw err || new Error('rpc');
}
const ec = (to, data) => ({ method: 'eth_call', params: [{ to, data }, 'latest'] });
const hx = r => (typeof r === 'string' && r.startsWith('0x')) ? r.slice(2) : '';
const word = (h, i) => h.slice(i * 64, (i + 1) * 64);
const big = (h, i) => { const w = word(h, i); return w ? BigInt('0x' + w) : 0n; };
const addrAt = (h, i) => '0x' + word(h, i).slice(24);
const arr = (h, offIdx, kind) => {
  if (!h) return [];
  const start = Number(big(h, offIdx)) / 32, n = Number(big(h, start)), out = [];
  for (let k = 0; k < n; k++) out.push(kind === 'a' ? addrAt(h, start + 1 + k) : big(h, start + 1 + k));
  return out;
};
const f18 = b => Number(b) / 1e18;
const pad = a => a.toLowerCase().replace(/^0x/, '').padStart(64, '0');
const u256 = b => b.toString(16).padStart(64, '0');

/* ---------- format ---------- */
const usd = v => {
  if (!isFinite(v) || v <= 0) return '$0';
  if (v >= 1e6) return '$' + (v / 1e6).toFixed(2) + 'M';
  if (v >= 100) return '$' + Math.round(v).toLocaleString('en-US');
  return '$' + v.toFixed(2);
};
const usdK = v => !v ? '—' : v >= 1e4 ? '$' + (v / 1000).toFixed(1) + 'k' : v >= 1000 ? '$' + (v / 1000).toFixed(2) + 'k' : v >= 10 ? '$' + Math.round(v) : '$' + v.toFixed(2);
const amt = v => !v ? '0' : v >= 100 ? v.toFixed(2) : v >= 1 ? v.toFixed(3) : v.toFixed(4);
const bnb = v => (v || 0).toFixed(!v ? 2 : v < 1 ? 3 : 2);
const compact = v => v >= 1e9 ? (v / 1e9).toFixed(2) + 'B' : v >= 1e6 ? (v / 1e6).toFixed(2) + 'M' : v >= 1e3 ? (v / 1e3).toFixed(1) + 'K' : (v || 0).toFixed(0);
const ago = ts => { const s = Math.max(0, Date.now() / 1000 - ts); return s < 60 ? 'now' : s < 3600 ? Math.floor(s / 60) + 'm ago' : s < 86400 ? Math.floor(s / 3600) + 'h ago' : Math.floor(s / 86400) + 'd ago'; };
const short = a => a.slice(0, 6) + '…' + a.slice(-4);
const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

/* ---------- state ---------- */
const S = { assets: [], nav: 0, supply: 0, per1m: 0, waitBnb: 0, inBnb: 0, bnbUsd: 0, paidShares: 0, tokenSupply: 1e9, fills: [], ok: false, at: 0, basket: '', feed: '' };

function setAssets(list) {
  S.assets = list.map(a => Object.assign({ addr: a.toLowerCase(), amt: 0, price: 0, value: 0, wait: 0 }, meta(a)));
}

function demoState() {
  setAssets(PLAN);
  S.assets.forEach(a => { a.price = DEMO_PX[a.tk]; a.value = DEMO_VAL[a.tk]; a.amt = a.value / a.price; a.wait = 0.21 + (a.tk.length % 3) * 0.07; });
  S.nav = S.assets.reduce((t, a) => t + a.value, 0); S.supply = S.nav / 7.62; S.per1m = S.nav / 1000;
  S.waitBnb = S.assets.reduce((t, a) => t + a.wait, 0); S.inBnb = 96.4; S.bnbUsd = 612; S.paidShares = S.supply * 3.4; S.ok = true; S.at = Date.now();
  const now = Date.now() / 1000;
  S.fills = [['NVDA', 342, 120], ['AAPL', 198, 540], ['QQQ', 260, 1500], ['TSLA', 184, 2600], ['MSFT', 221, 4100], ['GOOGL', 176, 5900]]
    .map(([tk, v, s], i) => { const a = S.assets.find(x => x.tk === tk); return { addr: a.addr, tk, amt: v / a.price, value: v, ts: now - s, tx: '', id: 'demo' + i }; });
}

/* ---------- live reads ---------- */
async function loadVault() {
  if (!S.basket) {
    const r = await batch([ec(VAULT, SEL.basketToken), ec(VAULT, SEL.supportedAssets), ec(VAULT, SEL.bnbUsdFeed)]);
    S.basket = addrAt(hx(r[0]), 0).toLowerCase();
    setAssets(arr(hx(r[1]), 0, 'a'));
    S.feed = addrAt(hx(r[2]), 0);
    try { const d = await batch([ec(S.feed, SEL.decimals)]); S.feedDec = Number(big(hx(d[0]), 0)) || 8; } catch (e) { S.feedDec = 8; }
    buildBars(); buildTable();
  }
  const calls = [ec(VAULT, SEL.totalBNBReceived), ec(VAULT, SEL.assetBnbBudgets), ec(S.basket, SEL.comp), ec(S.feed, SEL.latestRoundData), ec(VAULT, SEL.sharesDeposited)];
  if (TOKEN) calls.push(ec(TOKEN, SEL.totalSupply));
  const base = calls.length;
  S.assets.forEach(a => calls.push(ec(S.basket, SEL.assetValueUsd + pad(a.addr) + ONE)));
  const r = await batch(calls);
  S.inBnb = f18(big(hx(r[0]), 0));
  const bh = hx(r[1]), bA = arr(bh, 0, 'a'), bV = arr(bh, 1, 'u');
  const ch = hx(r[2]), cA = arr(ch, 0, 'a'), cV = arr(ch, 1, 'u');
  S.supply = f18(big(ch, 2)); S.nav = f18(big(ch, 3));
  const fh = hx(r[3]); S.bnbUsd = fh ? Number(big(fh, 1)) / Math.pow(10, S.feedDec || 8) : 0;
  S.paidShares = f18(big(hx(r[4]), 0));
  if (TOKEN && hx(r[5])) S.tokenSupply = f18(big(hx(r[5]), 0)) || 1e9;
  const had = S.ok; S.bumped = [];
  S.assets.forEach((a, i) => {
    const pr = hx(r[base + i]); if (pr) a.price = f18(big(pr, 0));
    const ci = cA.findIndex(x => x.toLowerCase() === a.addr), prev = a.amt; a.amt = ci >= 0 ? f18(cV[ci]) : 0;
    if (had && a.amt > prev * 1.000001 + 1e-12) S.bumped.push(a.addr);
    const bi = bA.findIndex(x => x.toLowerCase() === a.addr); a.wait = bi >= 0 ? f18(bV[bi]) : 0;
    a.value = a.amt * a.price;
  });
  S.waitBnb = S.assets.reduce((t, a) => t + a.wait, 0);
  S.per1m = S.tokenSupply ? S.nav / (S.tokenSupply / 1e6) : 0;
  S.ok = true; S.at = Date.now();
}

const blockTs = {};
let lastLogBlock = 0, fillsBusy = false;
async function loadFills() {
  if (!S.basket || !S.assets.length || fillsBusy) return [];
  fillsBusy = true;
  try {
    const t = await batch([{ method: 'eth_blockNumber', params: [] }], LOG_EPS);
    const tip = Number(BigInt(t[0]));
    const first = !lastLogBlock, wins = [];
    if (first) for (let i = 0; i < 8; i++) { const to = tip - i * 10000; wins.push([to - 9999, to]); }
    else for (let a = lastLogBlock + 1; a <= tip; a += 10000) wins.push([a, Math.min(a + 9999, tip)]);
    const topic = '0x' + pad(S.basket), addrs = S.assets.map(a => a.addr), got = [];
    for (const [a, b] of wins) {
      const r = await batch([{ method: 'eth_getLogs', params: [{ address: addrs, topics: [TRANSFER, null, topic], fromBlock: '0x' + a.toString(16), toBlock: '0x' + b.toString(16) }] }], LOG_EPS);
      if (!Array.isArray(r[0])) break;
      got.push(...r[0]);
      if (first && got.length >= 12) break;
    }
    lastLogBlock = tip;
    const known = new Set(S.fills.map(f => f.id)), fresh = [];
    got.forEach(l => {
      const id = l.transactionHash + ':' + parseInt(l.logIndex, 16);
      if (known.has(id)) return;
      const a = S.assets.find(x => x.addr === l.address.toLowerCase()); if (!a) return;
      const v = f18(BigInt(l.data));
      fresh.push({ id, addr: a.addr, tk: a.tk, amt: v, value: v * a.price, block: parseInt(l.blockNumber, 16), li: parseInt(l.logIndex, 16), tx: l.transactionHash, ts: 0 });
    });
    S.fills = fresh.concat(S.fills).sort((x, y) => (y.block - x.block) || (y.li - x.li)).slice(0, 40);
    const need = [...new Set(S.fills.slice(0, 12).map(f => f.block).filter(b => b && !blockTs[b]))];
    if (need.length) {
      try {
        const r = await batch(need.map(b => ({ method: 'eth_getBlockByNumber', params: ['0x' + b.toString(16), false] })), LOG_EPS);
        r.forEach((x, i) => { if (x && x.timestamp) blockTs[need[i]] = parseInt(x.timestamp, 16); });
      } catch (e) { /* times stay unknown */ }
    }
    S.fills.forEach(f => { if (blockTs[f.block]) f.ts = blockTs[f.block]; });
    return first ? [] : fresh;
  } finally { fillsBusy = false; }
}

/* ---------- drawing ---------- */
const bars = $('#bars');
function buildBars() {
  bars.style.setProperty('--n', S.assets.length || 6);
  bars.innerHTML = '';
  S.assets.forEach(a => {
    const c = document.createElement('div'); c.className = 'col' + (isFund(a.tk) ? ' fund' : ''); c.dataset.addr = a.addr;
    c.innerHTML = `<div class="val">—</div><div class="tube"><div class="fill empty"></div></div><div class="tk">${esc(a.tk)}${isFund(a.tk) ? '<sup>*</sup>' : ''}</div><div class="w">0%</div>`;
    bars.appendChild(c);
  });
}
function bubbles(on) {
  bars.querySelectorAll('.tube').forEach(t => {
    const has = t.querySelector('.bub');
    if (on && !has && !reduce) for (let b = 0; b < 3; b++) { const e = document.createElement('span'); e.className = 'bub'; e.style.left = (25 + Math.random() * 50) + '%'; e.style.animationDuration = (3 + Math.random() * 4) + 's'; e.style.animationDelay = (-Math.random() * 6) + 's'; t.appendChild(e); }
    if (!on && has) t.querySelectorAll('.bub').forEach(e => e.remove());
  });
}
function paintHero() {
  const max = Math.max(0, ...S.assets.map(a => a.value)), tot = S.assets.reduce((t, a) => t + a.value, 0);
  [...bars.children].forEach((c, i) => {
    const a = S.assets[i]; if (!a) return;
    const f = c.querySelector('.fill'), h = max > 0 && a.value > 0 ? Math.max(4, a.value / max * 80) : 0;
    f.style.setProperty('--h', h.toFixed(1) + '%'); f.classList.toggle('empty', h === 0);
    c.querySelector('.val').textContent = a.value > 0 ? usdK(a.value) : '—';
    c.querySelector('.w').textContent = tot > 0 ? (a.value / tot * 100).toFixed(1) + '%' : '0%';
  });
  bubbles(max > 0);
  $('#sNav').textContent = usd(S.nav);
  $('#sPer').textContent = '$' + (S.per1m || 0).toFixed(2);
  $('#sWait').innerHTML = bnb(S.waitBnb) + '<em>BNB</em>';
}
function paintFeed() {
  const feed = $('#feed'), top = S.fills.slice(0, 2);
  if (!top.length) { feed.innerHTML = `<div class="row empty"><span>${LIVE ? 'No keeper fills in the last hour.' : 'The first fill lands minutes after launch.'}</span></div>`; return; }
  feed.innerHTML = top.map(f => `<div class="row"><span><span class="k">Filled</span> <b>${esc(f.tk)}</b> +${usdK(f.value)}<span class="hide-m"> · keeper</span></span><span class="t">${f.ts ? ago(f.ts) : 'recent'}</span></div>`).join('');
}
function paintTape() {
  const tr = $('#track'); let line;
  if (S.ok && S.assets.some(a => a.price)) {
    line = S.assets.map(a => `<span><b>${esc(a.tk)}</b>${a.price ? '$' + a.price.toFixed(2) : ''}<span>${a.amt ? amt(a.amt) + ' held' : 'buying'}</span></span><i></i>`).join('') + `<span><b>BASKET</b>${usd(S.nav)} for holders</span><i></i>`;
  } else {
    line = ['AAPL', 'MSFT', 'GOOGL', 'NVDA', 'TSLA'].map(t => `<span><b>${t}</b>held directly</span><i></i>`).join('') + `<span><b>QQQ</b>holds all seven</span><i></i><span><b>3% TAX</b>all of it to the vault</span><i></i>`;
  }
  if (tr.dataset.line !== line) { tr.dataset.line = line; tr.innerHTML = line + line; }
}
function buildTable() {
  const t = $('#table');
  t.querySelectorAll('.trow:not(.th), .tfoot').forEach(e => e.remove());
  S.assets.forEach(a => {
    const r = document.createElement('div'); r.className = 'trow'; r.setAttribute('role', 'row'); r.dataset.addr = a.addr;
    const sub = esc(a.sym || a.tk) + '<em class="hm"> · ' + (isFund(a.tk) ? 'holds all seven' : (a.sym || '').endsWith('on') ? 'Ondo' : 'bStocks') + '</em>';
    r.innerHTML = `<div class="asset"><span class="chip${isFund(a.tk) ? ' fund' : ''}">${esc(a.tk)}</span><div><b>${esc(a.name)}</b><span>${sub}</span></div></div>
      <span class="num r" data-k="amt">0</span><span class="num r hm" data-k="price">—</span><span class="num r" data-k="value">$0</span>
      <span class="wbar hm"><span class="num" data-k="w">0%</span><i></i></span><span class="num r hm" data-k="wait">0 BNB</span>`;
    t.appendChild(r);
  });
  const f = document.createElement('div'); f.className = 'tfoot';
  f.innerHTML = `<span>In the basket <b id="tNav">$0</b></span><span>Waiting for keepers <b id="tWait">0 BNB</b></span><span>Basket token <b id="tBasket">IB-MAG7</b></span>`;
  t.appendChild(f);
}
function paintTable() {
  const tot = S.assets.reduce((t, a) => t + a.value, 0);
  S.assets.forEach(a => {
    const r = document.querySelector(`.trow[data-addr="${a.addr}"]`); if (!r) return;
    const w = tot > 0 ? a.value / tot * 100 : 0;
    r.querySelector('[data-k=amt]').textContent = amt(a.amt);
    r.querySelector('[data-k=price]').textContent = a.price ? '$' + a.price.toFixed(2) : '—';
    r.querySelector('[data-k=value]').textContent = usd(a.value);
    r.querySelector('[data-k=w]').textContent = w.toFixed(1) + '%';
    r.querySelector('.wbar i').style.setProperty('--w', w.toFixed(1) + '%');
    r.querySelector('[data-k=wait]').textContent = bnb(a.wait) + ' BNB';
  });
  $('#tNav').textContent = usd(S.nav);
  $('#tWait').textContent = bnb(S.waitBnb) + ' BNB';
  if (S.basket) $('#tBasket').innerHTML = `<a href="https://bscscan.com/token/${S.basket}" target="_blank" rel="noopener">IB-MAG7 · ${short(S.basket)}</a>`;
  const st = $('#stamp');
  if (DEMO) st.innerHTML = '<span class="dot"></span>Example data';
  else if (LIVE) st.innerHTML = S.ok ? `<span class="dot"></span>${TEST ? 'Test · another Flap vault' : 'Read from the vault'} · ${new Date(S.at).toLocaleTimeString('en-GB')}` : '<span class="dot off"></span>Reaching BNB Chain…';
}
function paintLog() {
  const log = $('#log');
  log.querySelectorAll('.lrow:not(.th), .lempty').forEach(e => e.remove());
  if (!S.fills.length) { const e = document.createElement('div'); e.className = 'lempty'; e.textContent = LIVE ? 'No keeper fills in the last hour. Public BNB Chain nodes only keep recent logs, so older fills live on BscScan.' : 'The first fill lands minutes after launch.'; log.appendChild(e); return; }
  S.fills.slice(0, 12).forEach(f => {
    const r = document.createElement('div'); r.className = 'lrow';
    r.innerHTML = `<span>${f.ts ? ago(f.ts) : 'recent'}</span><span><span class="k">Filled</span> <b>${esc(f.tk)}</b></span><span class="r">${amt(f.amt)}</span><span class="r hm">${usd(f.value)}</span><span class="r hm">${f.tx ? `<a href="https://bscscan.com/tx/${f.tx}" target="_blank" rel="noopener">${short(f.tx)}</a>` : '—'}</span>`;
    log.appendChild(r);
  });
}
function paintFigs() {
  $('#fIn').innerHTML = (S.inBnb >= 100 ? Math.round(S.inBnb).toLocaleString('en-US') : S.inBnb.toFixed(S.inBnb ? 2 : 0)) + '<em>BNB</em>';
  $('#fNav').textContent = usd(S.nav);
  const perShare = S.supply > 0 ? S.nav / S.supply : 0;
  $('#fPaid').textContent = usd(S.paidShares * perShare);
  $('#fWait').innerHTML = bnb(S.waitBnb) + '<em>BNB</em>';
}
function paintTags() {
  const t = $('#vTags');
  if (DEMO) t.innerHTML = '<span class="tag">Example data</span><span class="tag live"><span class="dot"></span>Live</span>';
  else if (TEST) t.innerHTML = '<span class="tag">Test vault</span>' + (S.ok ? '<span class="tag live"><span class="dot"></span>Live</span>' : '');
  else if (LIVE) t.innerHTML = S.ok ? '<span class="tag live"><span class="dot"></span>Live</span>' : '<span class="tag">Connecting</span>';
  else t.innerHTML = '<span class="tag">Before launch</span>';
  const vl = $('#vaultLink');
  if (LIVE) { vl.textContent = short(VAULT); vl.href = 'https://bscscan.com/address/' + VAULT; vl.target = '_blank'; vl.rel = 'noopener'; }
  else if (DEMO) vl.textContent = '0x5a3e…7777';
}
function paint() { paintTags(); paintHero(); paintFeed(); paintTape(); paintTable(); paintLog(); paintFigs(); }

/* a gold drop falls into a tube */
function drop(addr) {
  if (reduce) return;
  const c = bars.querySelector(`.col[data-addr="${addr}"]`); if (!c) return;
  const tube = c.querySelector('.tube'), fill = c.querySelector('.fill');
  const br = bars.getBoundingClientRect(), tb = tube.getBoundingClientRect(), fb = fill.getBoundingClientRect();
  const d = document.createElement('div'); d.className = 'drop';
  d.style.left = (tb.left - br.left + tb.width / 2) + 'px'; d.style.top = '0px'; bars.appendChild(d);
  const endY = (fb.height > 0 ? fb.top : tb.bottom) - br.top - 6;
  d.animate([{ transform: 'translateY(-10px)', opacity: 0 }, { transform: 'translateY(0)', opacity: 1, offset: .15 }, { transform: `translateY(${endY}px)`, opacity: 1 }], { duration: 900, easing: 'cubic-bezier(.5,0,.9,.5)' }).onfinish = () => {
    d.remove(); c.classList.add('hit'); setTimeout(() => c.classList.remove('hit'), 1400);
  };
}

/* ---------- claim ---------- */
let account = '', lastCheck = null;
const cmsg = $('#cmsg');
const msg = h => { cmsg.innerHTML = h; };
async function check(addr) {
  if (!isAddr(addr)) { msg('That doesn\'t look like a BNB Chain address.'); return; }
  if (DEMO) { msg('This is example data. Claims open at launch.'); return; }
  if (!LIVE) { msg('Claims open at launch.'); return; }
  msg('Reading the vault…');
  try {
    if (!S.basket) await loadVault();
    const calls = [ec(VAULT, SEL.withdrawable + pad(addr)), ec(S.basket, SEL.balanceOf + pad(addr))];
    if (TOKEN) calls.push(ec(TOKEN, SEL.balanceOf + pad(addr)));
    const r = await batch(calls);
    const claimW = big(hx(r[0]), 0), walletW = big(hx(r[1]), 0), held = TOKEN ? f18(big(hx(r[2]), 0)) : 0;
    const claim = f18(claimW), wallet = f18(walletW), per = S.supply > 0 ? S.nav / S.supply : 0;
    lastCheck = { addr: addr.toLowerCase(), claimW, walletW };
    $('#cHeld').textContent = compact(held);
    $('#cClaim').textContent = usd(claim * per);
    $('#cWallet').textContent = usd(wallet * per);
    const share = S.supply > 0 ? (claim + wallet) / S.supply : 0;
    $('#cparts').innerHTML = S.assets.map(a => `<div><b>${esc(a.tk)}</b>${amt(a.amt * share)}</div>`).join('');
    $('#cres').classList.add('on');
    const mine = account && account.toLowerCase() === addr.toLowerCase();
    $('#claimBtn').disabled = !(mine && claimW > 0n);
    $('#unwrapBtn').disabled = !(mine && walletW > 0n);
    msg(mine ? (claimW > 0n ? 'You have basket shares to claim.' : 'Nothing to claim right now. New shares arrive with every keeper fill.') : 'Connect this wallet to claim.');
  } catch (e) { msg('Couldn\'t reach BNB Chain. Try again in a moment.'); }
}
async function toBsc() {
  try { await window.ethereum.request({ method: 'wallet_switchEthereumChain', params: [{ chainId: '0x38' }] }); } catch (e) { /* wallet may already be on BSC */ }
}
async function send(to, data, label) {
  if (!window.ethereum || !account) return;
  await toBsc();
  const tx = { from: account, to, data };
  try { await window.ethereum.request({ method: 'eth_call', params: [tx, 'latest'] }); }
  catch (e) { msg(label === 'unwrap' ? 'Unwrap isn\'t open from this page yet. Use the basket token on Flap.' : 'The vault said no to this claim. Try again after the next fill.'); return; }
  try {
    const h = await window.ethereum.request({ method: 'eth_sendTransaction', params: [tx] });
    msg(`Sent. <a href="https://bscscan.com/tx/${h}" target="_blank" rel="noopener">View on BscScan</a>`);
    setTimeout(() => check(account), 7000);
  } catch (e) { msg('Cancelled in the wallet.'); }
}
$('#cform').addEventListener('submit', e => { e.preventDefault(); check($('#caddr').value.trim()); });
$('#connect').addEventListener('click', async () => {
  if (!window.ethereum) { msg('No wallet found in this browser. Paste an address instead.'); return; }
  try {
    const acc = await window.ethereum.request({ method: 'eth_requestAccounts' });
    account = acc[0]; $('#caddr').value = account; $('#connect').textContent = 'Connected · ' + short(account);
    check(account);
  } catch (e) { msg('The wallet didn\'t connect.'); }
});
$('#claimBtn').addEventListener('click', () => { if (lastCheck) send(VAULT, SEL.withdrawFor + pad(account), 'claim'); });
$('#unwrapBtn').addEventListener('click', () => { if (lastCheck && S.basket) send(S.basket, SEL.unwrap + pad(account) + u256(lastCheck.walletW), 'unwrap'); });

/* ---------- chrome ---------- */
const buyUrl = TOKEN ? 'https://flap.sh/bnb/' + TOKEN : 'https://flap.sh/bnb/board';
document.querySelectorAll('[data-buy]').forEach(a => { a.href = buyUrl; });
if (C.x) { const x = $('#xLink'); if (x) { x.href = C.x; x.hidden = false; } }
const ca = $('#caLine');
if (ca && TOKEN) { ca.innerHTML = `CA <a href="#" title="Copy">${TOKEN}</a>`; ca.querySelector('a').addEventListener('click', e => { e.preventDefault(); navigator.clipboard && navigator.clipboard.writeText(TOKEN); e.target.textContent = 'Copied'; setTimeout(() => { e.target.textContent = TOKEN; }, 1400); }); }
const nav = $('#nav'), mb = $('#menuBtn');
if (mb) mb.addEventListener('click', () => { const o = nav.classList.toggle('open'); mb.setAttribute('aria-expanded', o); });
if (nav) nav.addEventListener('click', e => { if (e.target.tagName === 'A') nav.classList.remove('open'); });
const secs = ['portfolio', 'buys', 'claim'].map(id => document.getElementById(id)).filter(Boolean);
if ('IntersectionObserver' in window && nav) {
  const io = new IntersectionObserver(es => es.forEach(e => { if (e.isIntersecting) nav.querySelectorAll('a').forEach(a => a.classList.toggle('on', a.getAttribute('href') === '#' + e.target.id)); }), { rootMargin: '-45% 0px -50% 0px' });
  secs.forEach(s => io.observe(s));
}

/* ---------- run ---------- */
if (DEMO) {
  demoState(); buildBars(); buildTable(); paint();
  if (!reduce) setInterval(() => {
    const a = S.assets[Math.floor(Math.random() * S.assets.length)], add = 120 + Math.round(Math.random() * 280);
    drop(a.addr);
    setTimeout(() => {
      a.value += add; a.amt = a.value / a.price; S.nav += add; S.per1m = S.nav / 1000; S.waitBnb = Math.max(0.3, S.waitBnb - add / 900);
      S.fills.unshift({ id: 'd' + Date.now(), addr: a.addr, tk: a.tk, amt: add / a.price, value: add, ts: Date.now() / 1000, tx: '' });
      S.fills = S.fills.slice(0, 40); paint();
    }, 900);
  }, 4200);
  setInterval(() => { S.waitBnb += 0.03 + Math.random() * 0.05; paintHero(); }, 1500);
} else if (LIVE) {
  setAssets(PLAN); buildBars(); buildTable(); paint();
  // a tube gets a gold drop whenever its holding grows between two reads
  const tick = async () => { try { await loadVault(); paint(); (S.bumped || []).slice(0, 3).forEach((a, i) => setTimeout(() => drop(a), i * 700)); } catch (e) { S.ok = false; paintTags(); paintTable(); } };
  const fills = async () => { try { await loadFills(); paintFeed(); paintLog(); } catch (e) { /* next round */ } };
  tick().then(fills);
  setInterval(tick, 15000);
  setInterval(fills, 30000);
  setInterval(() => { paintFeed(); paintLog(); }, 30000);
} else {
  setAssets(PLAN); buildBars(); buildTable(); paint();
}
})();
