// デモモード：先生の銀行サーバーがなくても、このPCだけで遊べる
// 使い方: npm run demo  → http://localhost:3001 を開き、ID「demo」パスワード「demo」で入店
// 銀行はメモリ上のニセモノなので、止めるとお金は元に戻る。本番では使わないこと。
import express from 'express';
import crypto from 'node:crypto';
import path from 'node:path';
import fs from 'node:fs';

const BANK_PORT = Number(process.env.DEMO_BANK_PORT || 3999);
const GAME_KEY = crypto.randomBytes(16).toString('hex');
const users = new Map([
  [1, { id: 1, name: 'demo', password: 'demo', balance: 10000, debt: 0 }],
  [2, { id: 2, name: 'demo2', password: 'demo2', balance: 10000, debt: 0 }],
  [99, { id: 99, name: '店長', password: null, balance: 10000, debt: 0 }],
]);
const OWNER = 99;
const tokens = new Map(), plays = new Map(), requests = new Map();
let nextPlay = 1;

const bank = express();
bank.use(express.json());
bank.use('/api', (req, res, next) => req.get('x-game-key') === GAME_KEY ? next() : res.status(401).json({ error: 'invalid game key' }));
const pub = u => ({ id: u.id, name: u.name, balance: u.balance, debt: u.debt, netWorth: u.balance - u.debt });
function move(id, delta) { const u = users.get(id), net = u.balance - u.debt + delta; u.balance = Math.max(0, net); u.debt = Math.max(0, -net); }
function player(req, res) { const u = users.get(tokens.get(req.get('x-player-token'))); if (!u) res.status(401).json({ error: 'ログインが必要です' }); return u; }

bank.post('/api/login', (req, res) => {
  const u = [...users.values()].find(x => x.name === req.body?.username && x.password && x.password === req.body?.password);
  if (!u) return res.status(401).json({ error: 'IDまたはパスワードが違います' });
  const token = crypto.randomBytes(16).toString('hex'); tokens.set(token, u.id);
  res.json({ token, user: { id: u.id, name: u.name } });
});
bank.post('/api/logout', (req, res) => { tokens.delete(req.body?.token); res.json({ ok: true }); });
bank.post('/api/verify', (req, res) => { const u = users.get(tokens.get(req.body?.token)); u ? res.json({ id: u.id, name: u.name }) : res.status(401).json({ error: 'ログインが必要です' }); });
bank.get('/api/balance/:id', (req, res) => { const u = player(req, res); if (u) res.json(pub(u)); });
bank.post('/api/bet', (req, res) => {
  const u = player(req, res); if (!u) return;
  const { bet, maxPayout, requestId } = req.body ?? {};
  if (!Number.isInteger(bet) || bet < 1 || bet > 100) return res.status(400).json({ error: 'invalid bet data' });
  if (requests.has(requestId)) { const p = plays.get(requests.get(requestId)); return res.json({ playId: p.id, status: p.status, bet: p.bet }); }
  const p = { id: nextPlay++, player: u.id, bet, maxPayout, status: 'open' };
  plays.set(p.id, p); requests.set(requestId, p.id);
  move(u.id, -bet); move(OWNER, bet);
  res.json({ playId: p.id, status: p.status, bet });
});
bank.post('/api/payout', (req, res) => {
  const u = player(req, res); if (!u) return;
  const p = plays.get(req.body?.playId), payout = req.body?.payout;
  if (!p || p.player !== u.id) return res.status(404).json({ error: 'play not found' });
  if (p.status === 'finished') return res.json({ playId: p.id, status: p.status, payout: p.payout });
  if (payout > p.maxPayout) return res.status(400).json({ error: 'payout exceeds declared maximum' });
  move(OWNER, -payout); move(u.id, payout);
  Object.assign(p, { status: 'finished', payout });
  res.json({ playId: p.id, status: p.status, payout });
});

bank.listen(BANK_PORT, '127.0.0.1', async () => {
  process.env.BANK_URL = `http://127.0.0.1:${BANK_PORT}`;
  process.env.GAME_KEY = GAME_KEY;
  // 銀行と同じく、台の状態も毎回まっさらから始める
  process.env.DATA_DIR = path.join(import.meta.dirname, '..', 'data-demo');
  fs.rmSync(process.env.DATA_DIR, { recursive: true, force: true });
  await import('../server.js');
  console.log('デモモード：ID「demo」パスワード「demo」で入店できます（お金は止めると元に戻ります）');
  console.log(`お店の売上を見る: http://localhost:${process.env.PORT || 3001}/api/shop`);
});
