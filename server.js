'use strict';

/**
 * Запуск: скопируйте .env.example в .env, укажите BOT_TOKEN от @BotFather.
 * Разместите сервер с HTTPS (Telegram требует https для Mini App).
 * В @BotFather: /newapp → укажите URL вашего сайта (корень отдаёт страницу из public/).
 * Кнопку мини-приложения: Bot Settings → Menu Button → Web App URL = тот же https URL.
 */

const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const express = require('express');

(function loadDotEnv() {
  const envPath = path.join(__dirname, '.env');
  if (!fs.existsSync(envPath)) return;
  for (const line of fs.readFileSync(envPath, 'utf8').split(/\r?\n/)) {
    const t = line.trim();
    if (!t || t.startsWith('#')) continue;
    const i = t.indexOf('=');
    if (i <= 0) continue;
    const k = t.slice(0, i).trim();
    let v = t.slice(i + 1).trim();
    if (
      (v.startsWith('"') && v.endsWith('"')) ||
      (v.startsWith("'") && v.endsWith("'"))
    ) {
      v = v.slice(1, -1);
    }
    if (process.env[k] === undefined) process.env[k] = v;
  }
})();

const PORT = Number(process.env.PORT) || 3000;
const BOT_TOKEN = process.env.BOT_TOKEN || '';
const DATA_FILE = path.join(__dirname, 'data', 'tickets.json');
const COOLDOWN_MS = 12 * 60 * 60 * 1000;

function ensureDataFile() {
  const dir = path.dirname(DATA_FILE);
  if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
  if (!fs.existsSync(DATA_FILE)) {
    fs.writeFileSync(DATA_FILE, JSON.stringify({ nextNumber: 1, users: {} }, null, 2), 'utf8');
  }
}

function loadStore() {
  ensureDataFile();
  try {
    const raw = fs.readFileSync(DATA_FILE, 'utf8');
    const data = JSON.parse(raw);
    if (typeof data.nextNumber !== 'number') data.nextNumber = 1;
    if (!data.users || typeof data.users !== 'object') data.users = {};
    return data;
  } catch {
    return { nextNumber: 1, users: {} };
  }
}

function saveStore(data) {
  fs.writeFileSync(DATA_FILE, JSON.stringify(data, null, 2), 'utf8');
}

/** Проверка initData Telegram Web App (документация: Validating data received via the Mini App) */
function verifyInitData(initData, botToken) {
  if (!initData || !botToken) return null;
  const params = new URLSearchParams(initData);
  const hash = params.get('hash');
  if (!hash) return null;

  const pairs = [];
  for (const key of params.keys()) {
    if (key === 'hash') continue;
    const val = params.get(key);
    if (val === null) continue;
    pairs.push([key, val]);
  }
  pairs.sort((a, b) => (a[0] === b[0] ? 0 : a[0] < b[0] ? -1 : 1));
  const dataCheckString = pairs.map(([k, v]) => `${k}=${v}`).join('\n');

  const secretKey = crypto.createHmac('sha256', 'WebAppData').update(botToken).digest();
  const hmac = crypto.createHmac('sha256', secretKey).update(dataCheckString).digest('hex');
  if (hmac !== hash) return null;

  const userRaw = params.get('user');
  if (!userRaw) return null;
  let user;
  try {
    user = JSON.parse(userRaw);
  } catch {
    return null;
  }
  if (!user || typeof user.id !== 'number') return null;
  return { telegramUserId: user.id, authDate: params.get('auth_date') };
}

function issueTicket(telegramUserId) {
  const store = loadStore();
  const key = String(telegramUserId);
  const now = Date.now();
  const prev = store.users[key];

  if (prev && now - prev.issuedAt < COOLDOWN_MS) {
    return {
      number: prev.number,
      reused: true,
      cooldownEndsAt: prev.issuedAt + COOLDOWN_MS,
    };
  }

  const number = store.nextNumber++;
  store.users[key] = { number, issuedAt: now };
  saveStore(store);
  return { number, reused: false, cooldownEndsAt: now + COOLDOWN_MS };
}

function allTicketNumbers() {
  const store = loadStore();
  const nums = Object.values(store.users).map((u) => u.number);
  nums.sort((a, b) => a - b);
  return nums;
}

const app = express();
app.use(express.json({ limit: '100kb' }));

app.use((req, res, next) => {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
  if (req.method === 'OPTIONS') return res.sendStatus(204);
  next();
});

app.use(express.static(path.join(__dirname, 'public')));

app.get('/api/health', (_req, res) => {
  res.json({ ok: true, botConfigured: Boolean(BOT_TOKEN) });
});

/** Список номеров талонов для отображения в Roblox */
app.get('/api/tickets', (_req, res) => {
  res.json({ numbers: allTicketNumbers() });
});

app.post('/api/ticket', (req, res) => {
  if (!BOT_TOKEN) {
    return res.status(503).json({ ok: false, error: 'BOT_TOKEN не задан' });
  }
  const initData = typeof req.body?.initData === 'string' ? req.body.initData : '';
  const verified = verifyInitData(initData, BOT_TOKEN);
  if (!verified) {
    return res.status(401).json({ ok: false, error: 'Неверные данные Telegram' });
  }

  const result = issueTicket(verified.telegramUserId);
  res.json({
    ok: true,
    number: result.number,
    reused: result.reused,
    cooldownEndsAt: result.cooldownEndsAt,
  });
});

app.listen(PORT, () => {
  // eslint-disable-next-line no-console
  console.log(`Сервер: http://localhost:${PORT}`);
});
