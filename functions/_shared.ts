// Utilidades compartilhadas pelas funções da API (não vira rota, pois não exporta onRequest)
export interface Env {
  SUPABASE_URL: string;          // ex.: https://xxxx.supabase.co (variável comum)
  SUPABASE_SERVICE_KEY: string;  // chave secreta do Supabase (SECRET no Cloudflare, nunca no código)
}

export const ADMIN_EMAIL = 'kaaiqq@gmail.com';

export const json = (data: unknown, status = 200) =>
  new Response(JSON.stringify(data), { status, headers: { 'content-type': 'application/json' } });

// Hash do IP (não guardamos o IP em si)
export async function hashIp(request: Request): Promise<string> {
  const ip = request.headers.get('CF-Connecting-IP') ?? 'local';
  const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(ip + ':aguaju'));
  return [...new Uint8Array(buf)].map(b => b.toString(16).padStart(2, '0')).join('');
}

// Chamada à API REST do Supabase (PostgREST) usando a chave secreta, só no servidor
export function sb(env: Env, path: string, init: RequestInit = {}) {
  const key = env.SUPABASE_SERVICE_KEY;
  // Sempre envia apikey + Authorization (funciona com JWT antigo e chaves sb_secret_ novas)
  const headers: Record<string, string> = {
    apikey: key,
    Authorization: `Bearer ${key}`,
    'content-type': 'application/json'
  };
  return fetch(`${env.SUPABASE_URL}/rest/v1/${path}`, { ...init, headers: { ...headers, ...(init.headers as any) } });
}

export const semConfig = (env: Env) => !env.SUPABASE_URL || !env.SUPABASE_SERVICE_KEY;

// Normaliza e valida e-mail
export function normalizeEmail(raw: unknown): string | null {
  if (typeof raw !== 'string') return null;
  const e = raw.trim().toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e) || e.length > 120) return null;
  return e;
}

// Token simples (HMAC) para sessão: email|exp|sig
export async function makeToken(email: string, secret: string): Promise<string> {
  const exp = Date.now() + 30 * 24 * 3600 * 1000; // 30 dias
  const payload = `${email}|${exp}`;
  const key = await crypto.subtle.importKey(
    'raw', new TextEncoder().encode(secret || 'aguaju-fallback'),
    { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']
  );
  const sig = await crypto.subtle.sign('HMAC', key, new TextEncoder().encode(payload));
  const sigHex = [...new Uint8Array(sig)].map(b => b.toString(16).padStart(2, '0')).join('');
  return btoa(`${payload}|${sigHex}`);
}

export async function readToken(token: string | null, secret: string): Promise<{ email: string; isAdmin: boolean } | null> {
  if (!token) return null;
  try {
    const decoded = atob(token);
    const parts = decoded.split('|');
    if (parts.length !== 3) return null;
    const [email, expStr, sigHex] = parts;
    if (Number(expStr) < Date.now()) return null;
    const payload = `${email}|${expStr}`;
    const key = await crypto.subtle.importKey(
      'raw', new TextEncoder().encode(secret || 'aguaju-fallback'),
      { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']
    );
    const sig = await crypto.subtle.sign('HMAC', key, new TextEncoder().encode(payload));
    const expected = [...new Uint8Array(sig)].map(b => b.toString(16).padStart(2, '0')).join('');
    if (expected !== sigHex) return null;
    return { email, isAdmin: email === ADMIN_EMAIL };
  } catch {
    return null;
  }
}

export function getAuthHeader(request: Request): string | null {
  const h = request.headers.get('Authorization') || '';
  if (h.startsWith('Bearer ')) return h.slice(7).trim();
  return null;
}
