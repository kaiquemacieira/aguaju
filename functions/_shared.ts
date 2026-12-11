// Utilidades compartilhadas pelas funções da API (não vira rota, pois não exporta onRequest)
export interface Env {
  SUPABASE_URL: string;          // ex.: https://xxxx.supabase.co (variável comum)
  SUPABASE_SERVICE_KEY: string;  // chave secreta do Supabase (SECRET no Cloudflare, nunca no código)
}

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
  const headers: Record<string, string> = { apikey: key, 'content-type': 'application/json' };
  if (!key.startsWith('sb_')) headers.Authorization = `Bearer ${key}`; // chaves antigas (JWT) também vão em Authorization
  return fetch(`${env.SUPABASE_URL}/rest/v1/${path}`, { ...init, headers: { ...headers, ...(init.headers as any) } });
}

export const semConfig = (env: Env) => !env.SUPABASE_URL || !env.SUPABASE_SERVICE_KEY;
