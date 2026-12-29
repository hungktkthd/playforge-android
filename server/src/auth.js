import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

// Minimal zero-dependency .env loader
export function loadEnvFile() {
  const envPath = path.join(__dirname, '..', '.env');
  if (!fs.existsSync(envPath)) return;
  const lines = fs.readFileSync(envPath, 'utf8').split(/\r?\n/);
  for (const raw of lines) {
    const line = raw.trim();
    if (!line || line.startsWith('#')) continue;
    const eq = line.indexOf('=');
    if (eq === -1) continue;
    const key = line.slice(0, eq).trim();
    let val = line.slice(eq + 1).trim();
    if ((val.startsWith('"') && val.endsWith('"')) || (val.startsWith("'") && val.endsWith("'"))) {
      val = val.slice(1, -1);
    }
    if (key && process.env[key] === undefined) {
      process.env[key] = val;
    }
  }
}

loadEnvFile();

const AUTH_SECRET = process.env.AUTH_SECRET || 'playforge-local-secret-key-v1';

export function isGoogleOAuthConfigured() {
  return Boolean(
    process.env.GOOGLE_CLIENT_ID &&
      process.env.GOOGLE_CLIENT_ID.trim() &&
      process.env.GOOGLE_CLIENT_SECRET &&
      process.env.GOOGLE_CLIENT_SECRET.trim()
  );
}

export function getGoogleConfig(req) {
  const host = req.get('host') || `localhost:${process.env.PORT || 4000}`;
  const proto = req.get('x-forwarded-proto') || req.protocol || 'http';
  const publicBase = (process.env.PUBLIC_SERVER_URL || `${proto}://${host}`).replace(/\/+$/, '');
  return {
    configured: isGoogleOAuthConfigured(),
    clientId: process.env.GOOGLE_CLIENT_ID || '',
    redirectUri: `${publicBase}/api/auth/google/callback`,
    publicBase,
  };
}

function base64UrlEncode(strOrBuf) {
  return Buffer.from(strOrBuf)
    .toString('base64')
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/, '');
}

function base64UrlDecode(str) {
  let s = str.replace(/-/g, '+').replace(/_/g, '/');
  while (s.length % 4) s += '=';
  return Buffer.from(s, 'base64').toString('utf8');
}

export function signSessionToken(payload, expiresInSec = 60 * 60 * 24 * 30) {
  const header = base64UrlEncode(JSON.stringify({ alg: 'HS256', typ: 'JWT' }));
  const body = base64UrlEncode(
    JSON.stringify({
      ...payload,
      iat: Math.floor(Date.now() / 1000),
      exp: Math.floor(Date.now() / 1000) + expiresInSec,
    })
  );
  const sig = base64UrlEncode(
    crypto.createHmac('sha256', AUTH_SECRET).update(`${header}.${body}`).digest()
  );
  return `${header}.${body}.${sig}`;
}

export function verifySessionToken(token) {
  if (!token || typeof token !== 'string') return null;
  const parts = token.split('.');
  if (parts.length !== 3) return null;
  const [header, body, sig] = parts;
  const expected = base64UrlEncode(
    crypto.createHmac('sha256', AUTH_SECRET).update(`${header}.${body}`).digest()
  );
  if (sig.length !== expected.length) return null;
  if (!crypto.timingSafeEqual(Buffer.from(sig), Buffer.from(expected))) return null;
  try {
    const parsed = JSON.parse(base64UrlDecode(body));
    if (parsed.exp && parsed.exp < Math.floor(Date.now() / 1000)) return null;
    return parsed;
  } catch {
    return null;
  }
}

export function extractBearerToken(req) {
  const auth = req.get('authorization') || '';
  if (auth.startsWith('Bearer ')) return auth.slice(7).trim();
  if (req.query?.token) return String(req.query.token);
  return null;
}

// Temporary OAuth state map (prevents CSRF & remembers return URL for web/Android deep link)
const oauthStates = new Map();

export function createOAuthState(returnUrl) {
  const state = crypto.randomBytes(18).toString('hex');
  oauthStates.set(state, {
    returnUrl,
    createdAt: Date.now(),
  });
  // Clean up expired states (>10 min)
  const cutoff = Date.now() - 10 * 60 * 1000;
  for (const [k, v] of oauthStates.entries()) {
    if (v.createdAt < cutoff) oauthStates.delete(k);
  }
  return state;
}

export function consumeOAuthState(state) {
  const entry = oauthStates.get(state);
  if (!entry) return null;
  oauthStates.delete(state);
  return entry;
}

export function buildGoogleAuthUrl(req, returnUrl) {
  const cfg = getGoogleConfig(req);
  if (!cfg.configured) return null;
  const state = createOAuthState(returnUrl);
  const params = new URLSearchParams({
    client_id: cfg.clientId,
    redirect_uri: cfg.redirectUri,
    response_type: 'code',
    scope: 'openid email profile',
    access_type: 'offline',
    prompt: 'select_account',
    state,
  });
  return `https://accounts.google.com/o/oauth2/v2/auth?${params.toString()}`;
}

export async function exchangeGoogleCode(req, code) {
  const cfg = getGoogleConfig(req);
  const tokenRes = await fetch('https://oauth2.googleapis.com/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      code,
      client_id: cfg.clientId,
      client_secret: process.env.GOOGLE_CLIENT_SECRET || '',
      redirect_uri: cfg.redirectUri,
      grant_type: 'authorization_code',
    }),
  });
  const tokenData = await tokenRes.json();
  if (!tokenRes.ok || !tokenData.access_token) {
    throw new Error(tokenData.error_description || tokenData.error || 'Không thể trao đổi mã xác thực Google.');
  }

  const userRes = await fetch('https://www.googleapis.com/oauth2/v3/userinfo', {
    headers: { Authorization: `Bearer ${tokenData.access_token}` },
  });
  const profile = await userRes.json();
  if (!userRes.ok || !profile.sub) {
    throw new Error('Không thể lấy thông tin tài khoản Google.');
  }

  return {
    googleId: profile.sub,
    email: profile.email || '',
    name: profile.name || profile.given_name || 'Google Gamer',
    picture: profile.picture || '',
  };
}

export async function verifyGoogleIdToken(idToken) {
  const res = await fetch(
    `https://oauth2.googleapis.com/tokeninfo?id_token=${encodeURIComponent(idToken)}`
  );
  const info = await res.json();
  if (!res.ok || !info.sub) {
    throw new Error('Google ID Token không hợp lệ.');
  }
  if (process.env.GOOGLE_CLIENT_ID && info.aud !== process.env.GOOGLE_CLIENT_ID) {
    throw new Error('Google Client ID không khớp.');
  }
  return {
    googleId: info.sub,
    email: info.email || '',
    name: info.name || info.given_name || 'Google Gamer',
    picture: info.picture || '',
  };
}
