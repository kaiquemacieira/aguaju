/* =====================================================================
   ÁguAju | lógica do site
   Mapa (Leaflet), registro, confirmações, login por e-mail, aprovação admin
   ===================================================================== */

const ARACAJU = [-10.9472, -37.0731];
const CANAL_OFICIAL = 'https://digiigua.igua.com.br/reportar-falta-de-agua';
const ADMIN_EMAIL = 'kaaiqq@gmail.com';
const TOKEN_KEY = 'aguaju_token';
const EMAIL_KEY = 'aguaju_email';

const $ = id => document.getElementById(id);

/* ---------- Mapa ---------- */
const map = L.map('map').setView(ARACAJU, 12);
L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
  maxZoom: 19, attribution: '&copy; contribuidores do OpenStreetMap'
}).addTo(map);
const layer = L.layerGroup().addTo(map); // pins e áreas aprovadas

let reports = [];
let aba = 'falta';
let picked = null;
let pickMarker = null;
let session = { email: null, isAdmin: false, token: null };

const MOTIVOS = {
  atraso: ['Corte por conta em atraso exige aviso prévio. Se a renda da família é baixa, vale pedir a Tarifa Social.',
    'Procure o CRAS do seu bairro para orientação sobre a Tarifa Social e o Cadastro Único.',
    'A Defensoria Pública e o Procon-SE ajudam quando o corte foi indevido.'],
  manutencao: ['Obras e manutenção devem ser avisadas com antecedência pela concessionária.',
    'Registre o protocolo e, se passar do prazo informado, acione a AGRESE (0800 079 1520).'],
  racionamento: ['O calendário de racionamento deve ser divulgado com 48 horas de antecedência.',
    'Se faltar água fora do calendário, registre aqui e no canal oficial da Iguá.'],
  'nao-sei': ['Peça o motivo e um número de protocolo à concessionária (telefone na sua fatura).',
    'Se não houver resposta, a AGRESE recebe reclamações: 0800 079 1520.']
};

/* ---------- Utilidades ---------- */
function ago(iso) {
  const h = (Date.now() - new Date(iso)) / 36e5;
  if (h < 1) return Math.max(1, Math.round(h * 60)) + ' min';
  if (h < 48) return Math.round(h) + ' h';
  return Math.round(h / 24) + ' dias';
}
function toast(t) {
  const e = $('toast'); e.textContent = t; e.classList.add('on');
  setTimeout(() => e.classList.remove('on'), 3200);
}
function authHeaders() {
  const h = { 'content-type': 'application/json' };
  if (session.token) h.Authorization = 'Bearer ' + session.token;
  return h;
}

/* ---------- Sessão / login ---------- */
async function restoreSession() {
  const token = localStorage.getItem(TOKEN_KEY);
  const email = localStorage.getItem(EMAIL_KEY);
  if (!token || !email) return updateAuthUI();
  session = { email, token, isAdmin: email === ADMIN_EMAIL };
  try {
    const res = await fetch('/api/auth', { headers: authHeaders() });
    const j = await res.json();
    if (j.email) {
      session = { email: j.email, isAdmin: !!j.isAdmin, token };
      localStorage.setItem(EMAIL_KEY, j.email);
    } else {
      clearSession();
    }
  } catch { /* mantém o que está no localStorage se offline */ }
  updateAuthUI();
  if (session.isAdmin) loadPending();
}

function clearSession() {
  session = { email: null, isAdmin: false, token: null };
  localStorage.removeItem(TOKEN_KEY);
  localStorage.removeItem(EMAIL_KEY);
  updateAuthUI();
  $('admin').hidden = true;
}

function updateAuthUI() {
  const btn = $('btn-login');
  const chip = $('user-chip');
  if (session.email) {
    btn.hidden = true;
    chip.hidden = false;
    chip.innerHTML = (session.isAdmin ? '<span class="admin-tag">Admin</span>' : '') +
      '<span>' + session.email + '</span>' +
      '<button type="button" id="btn-sair">Sair</button>';
    const sair = $('btn-sair');
    if (sair) sair.onclick = () => { clearSession(); toast('Você saiu.'); };
  } else {
    btn.hidden = false;
    chip.hidden = true;
    chip.innerHTML = '';
  }
  $('admin').hidden = !session.isAdmin;
}

function openLoginModal() {
  $('login-erro').textContent = '';
  $('login-email').value = session.email || '';
  $('modal-login').hidden = false;
  document.body.classList.add('modal-aberto');
  setTimeout(() => $('login-email').focus(), 50);
}
function closeLoginModal() {
  $('modal-login').hidden = true;
  document.body.classList.remove('modal-aberto');
}
$('btn-login').addEventListener('click', e => {
  e.preventDefault();
  openLoginModal();
});
document.querySelectorAll('[data-close]').forEach(el => {
  el.addEventListener('click', () => {
    if (el.dataset.close === 'modal-login') closeLoginModal();
    else $(el.dataset.close).hidden = true;
  });
});
$('modal-login').addEventListener('click', e => {
  if (e.target === $('modal-login')) closeLoginModal();
});

$('login-enviar').onclick = async () => {
  const erro = $('login-erro');
  const email = ($('login-email').value || '').trim().toLowerCase();
  erro.textContent = '';
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    erro.textContent = 'Informe um e-mail válido.';
    return;
  }
  const btn = $('login-enviar');
  btn.disabled = true; btn.textContent = 'Entrando...';
  try {
    const res = await fetch('/api/auth', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ email })
    });
    const j = await res.json();
    if (!res.ok) throw new Error(j.error || 'Falha no login.');
    session = { email: j.email, isAdmin: !!j.isAdmin, token: j.token };
    localStorage.setItem(TOKEN_KEY, j.token);
    localStorage.setItem(EMAIL_KEY, j.email);
    closeLoginModal();
    updateAuthUI();
    toast(j.isAdmin ? 'Bem-vindo, administrador.' : 'Login realizado.');
    if (j.isAdmin) loadPending();
  } catch (err) {
    erro.textContent = err.message || 'Não foi possível entrar agora.';
  } finally {
    btn.disabled = false; btn.textContent = 'Entrar';
  }
};

/* ---------- Dados públicos (só aprovados) ---------- */
async function load() {
  try { reports = await (await fetch('/api/reports')).json(); } catch { reports = []; }
  if (!Array.isArray(reports)) reports = [];
  render();
}

function mensagem(r) {
  return `Olá. Estou registrando falta de água em Aracaju${r.bairro ? ', bairro ' + r.bairro : ''}, desde ${new Date(r.started_at).toLocaleString('pt-BR')}. ` +
    `${r.confirmations} moradores da região confirmaram no ÁguAju (localização aproximada: ${r.lat}, ${r.lng}). ` +
    `Peço providências e o número de protocolo.`;
}

// Desenha pins + área vermelha nas faltas aprovadas e em aberto
function render() {
  layer.clearLayers();
  let ativos = 0, conf = 0, horas = 0;
  reports.forEach(r => {
    const aberto = !r.resolved_at;
    if (aberto) { ativos++; conf += r.confirmations; horas += (Date.now() - new Date(r.started_at)) / 36e5; }

    // Área vermelha: falta de água aprovada e ainda sem água
    if (aberto && r.kind === 'falta' && r.status === 'approved') {
      L.circle([r.lat, r.lng], {
        radius: 180,
        className: 'area-falta',
        color: '#c62828',
        fillColor: '#c62828',
        fillOpacity: 0.22,
        weight: 2
      }).addTo(layer);
    }

    const cls = 'pin ' + (
      !aberto ? 'ok' :
      r.kind === 'corte' ? 'corte' :
      (r.status === 'approved' ? 'falta-ok' : '')
    );
    const m = L.marker([r.lat, r.lng], {
      icon: L.divIcon({ className: '', html: `<div class="${cls}"></div>`, iconSize: [20, 20] })
    });
    let html = `<div class="pop"><b>${r.kind === 'corte' ? 'Corte de água' : 'Falta de água'}</b>` +
      (r.status === 'approved' && r.kind === 'falta' ? '<p style="color:#c62828;font-weight:700;margin:4px 0 0">● Verificado</p>' : '') +
      `<p>${r.bairro || 'Bairro não informado'}<br>` +
      (aberto ? `Sem água há ${ago(r.started_at)}` : 'A água voltou') +
      `<br>${r.confirmations} confirmação(ões)</p>`;
    if (aberto) {
      html += `<button data-a="confirm" data-id="${r.id}">Também estou sem água</button>` +
        `<button data-a="resolve" data-id="${r.id}">A água voltou</button>`;
    }
    if (aberto && r.confirmations >= 3) {
      html += `<button data-a="msg" data-id="${r.id}">Copiar mensagem para a concessionária</button>`;
    }
    m.bindPopup(html + '</div>').addTo(layer);
  });
  $('s-ativas').textContent = ativos;
  $('s-conf').textContent = conf;
  $('s-media').textContent = ativos ? (horas / ativos).toFixed(1).replace('.', ',') + ' h' : '0 h';
}

/* ---------- Painel admin: pedidos pendentes ---------- */
async function loadPending() {
  if (!session.isAdmin) return;
  const lista = $('admin-lista');
  lista.innerHTML = '<p class="meta">Carregando pedidos...</p>';
  try {
    const res = await fetch('/api/reports?pending=1', { headers: authHeaders() });
    const rows = await res.json();
    if (!res.ok) throw new Error(rows.error || 'Erro ao carregar.');
    if (!Array.isArray(rows) || !rows.length) {
      lista.innerHTML = '<p class="nota">Nenhum pedido pendente no momento.</p>';
      return;
    }
    lista.innerHTML = rows.map(r => `
      <div class="admin-card" data-id="${r.id}">
        <div><b>${r.kind === 'corte' ? 'Corte' : 'Falta de água'}</b> — ${r.bairro || 'Bairro não informado'}</div>
        <div class="meta">Desde ${new Date(r.started_at).toLocaleString('pt-BR')} · enviado ${new Date(r.created_at).toLocaleString('pt-BR')}
          ${r.reporter_email ? ' · por ' + r.reporter_email : ''}
          <br>Lat ${r.lat}, Lng ${r.lng}</div>
        <div class="admin-acoes">
          <button class="btn verde" data-act="approve" data-id="${r.id}">Aprovar (ficar vermelho no mapa)</button>
          <button class="btn vermelho" data-act="reject" data-id="${r.id}">Recusar</button>
          <button class="btn cinza" data-act="ver" data-id="${r.id}" data-lat="${r.lat}" data-lng="${r.lng}">Ver no mapa</button>
        </div>
      </div>`).join('');
  } catch (err) {
    lista.innerHTML = `<p class="erro">${err.message || 'Não foi possível carregar os pedidos.'}</p>`;
  }
}

$('admin-lista').addEventListener('click', async e => {
  const b = e.target.closest('button[data-act]');
  if (!b) return;
  const id = Number(b.dataset.id);
  if (b.dataset.act === 'ver') {
    map.setView([Number(b.dataset.lat), Number(b.dataset.lng)], 15);
    document.getElementById('registrar').scrollIntoView({ behavior: 'smooth' });
    return;
  }
  if (!['approve', 'reject'].includes(b.dataset.act)) return;
  b.disabled = true;
  try {
    const res = await fetch('/api/approve', {
      method: 'POST',
      headers: authHeaders(),
      body: JSON.stringify({ id, action: b.dataset.act })
    });
    const j = await res.json();
    if (!res.ok) throw new Error(j.error || 'Falha.');
    toast(b.dataset.act === 'approve' ? 'Aprovado. O local aparece em vermelho no mapa.' : 'Pedido recusado.');
    loadPending();
    load();
  } catch (err) {
    toast(err.message || 'Erro ao processar.');
    b.disabled = false;
  }
});

/* ---------- Botões do popup do mapa ---------- */
document.addEventListener('click', async e => {
  const b = e.target.closest('.pop button'); if (!b) return;
  const id = Number(b.dataset.id), r = reports.find(x => x.id === id);
  if (b.dataset.a === 'msg') {
    await navigator.clipboard.writeText(mensagem(r));
    return toast('Mensagem copiada. Cole no atendimento e anote o protocolo.');
  }
  const res = await fetch('/api/vote', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ id, action: b.dataset.a })
  });
  const j = await res.json();
  toast(res.ok ? 'Obrigado, registrado.' : j.error);
  map.closePopup(); load();
});

/* ---------- Formulário de registro ---------- */
function setAba(a) {
  aba = a;
  document.querySelectorAll('#abas button').forEach(b => b.classList.toggle('on', b.dataset.aba === a));
  const corte = a === 'corte';
  $('l-motivo').hidden = !corte; $('l-apoio').hidden = !corte; $('info-corte').hidden = !corte;
  $('dica').textContent = corte
    ? '1. Clique no mapa para marcar onde fica a casa, de forma aproximada.'
    : '1. Clique no mapa para marcar o local aproximado.';
  if (corte) mostraInfo();
}
function mostraInfo() {
  $('info-corte').innerHTML = '<b>O que você pode fazer</b><ul>' +
    MOTIVOS[$('f-motivo').value].map(t => `<li>${t}</li>`).join('') + '</ul>';
}
$('f-motivo').addEventListener('change', mostraInfo);
document.querySelectorAll('#abas button').forEach(b => b.onclick = () => setAba(b.dataset.aba));
document.querySelectorAll('[data-aba]').forEach(a => {
  if (a.tagName === 'A') a.addEventListener('click', () => setAba(a.dataset.aba));
});

function pick(latlng) {
  picked = latlng;
  if (pickMarker) map.removeLayer(pickMarker);
  pickMarker = L.circleMarker(latlng, {
    radius: 10, color: '#fff', weight: 3, fillColor: '#013E7F', fillOpacity: 1
  }).addTo(map);
  $('ponto').classList.add('ok');
  $('ponto').textContent = 'Ponto marcado. A localização é arredondada antes de salvar.';
}
map.on('click', e => pick(e.latlng));

$('ponto').addEventListener('click', e => {
  if (e.target.id !== 'geo') return;
  e.preventDefault();
  navigator.geolocation.getCurrentPosition(
    p => { const ll = L.latLng(p.coords.latitude, p.coords.longitude); pick(ll); map.setView(ll, 15); },
    () => $('m-erro').textContent = 'Não consegui pegar sua localização. Clique no mapa.');
});

const agora = new Date(Date.now() - new Date().getTimezoneOffset() * 6e4).toISOString().slice(0, 16);
$('f-inicio').value = agora; $('f-inicio').max = agora;

$('enviar').onclick = async () => {
  const erro = $('m-erro'), btn = $('enviar');
  erro.textContent = '';
  if (!picked) return erro.textContent = 'Clique no mapa ou use sua localização para marcar o local antes de registrar.';
  const inicio = new Date($('f-inicio').value);
  if (isNaN(inicio.getTime())) return erro.textContent = 'Informe desde quando está sem água.';

  // Se não estiver logado, pede login para vincular o e-mail (verificação)
  if (!session.email) {
    erro.textContent = 'Entre com seu e-mail antes de registrar (botão Entrar no menu). Isso ajuda na verificação.';
    openLoginModal();
    return;
  }

  const body = {
    kind: aba, lat: picked.lat, lng: picked.lng, bairro: $('f-bairro').value.trim(),
    started_at: inicio.toISOString(),
    reason: aba === 'corte' ? $('f-motivo').value : 'sem-agua',
    support: $('f-apoio').checked,
    email: session.email
  };
  btn.disabled = true; btn.textContent = 'Enviando...';
  try {
    const res = await fetch('/api/reports', {
      method: 'POST', headers: authHeaders(), body: JSON.stringify(body)
    });
    const j = await res.json().catch(() => null);
    if (!res.ok) throw new Error((j?.error || 'Não foi possível registrar agora.') + (j?.detalhe ? ' | ' + j.detalhe : ''));
    if (pickMarker) map.removeLayer(pickMarker);
    picked = null; $('ponto').classList.remove('ok');
    $('ponto').innerHTML = 'Nenhum ponto marcado. <a href="#" id="geo">Usar minha localização</a>';
    toast('Pedido enviado. Após a verificação do administrador, o local fica vermelho no mapa.');
    load();
    if (session.isAdmin) loadPending();
  } catch (err) {
    erro.textContent = err.message || 'Não foi possível registrar agora.';
  } finally {
    btn.disabled = false; btn.textContent = 'Registrar ocorrência';
  }
};

/* ---------- Banner ---------- */
const slides = [...document.querySelectorAll('.slide')];
const pts = [...document.querySelectorAll('#pontos button')];
const falas = ['Faltou água? Fala comigo!', 'Houve corte? Me conta o que aconteceu.'];
let atual = 0, timer;
function vai(i) {
  atual = i;
  slides.forEach((s, k) => s.classList.toggle('on', k === i));
  pts.forEach(p => p.classList.remove('on'));
  void $('pontos').offsetWidth;
  pts[i].classList.add('on');
  const b = $('balao'); b.textContent = falas[i];
  b.style.animation = 'none'; void b.offsetWidth; b.style.animation = '';
}
function auto() { clearInterval(timer); timer = setInterval(() => vai((atual + 1) % slides.length), 6000); }
pts.forEach((p, k) => p.onclick = () => { vai(k); auto(); });
auto();

/* ---------- Menu celular ---------- */
$('menu-btn').onclick = () => $('menu').classList.toggle('on');
$('menu').addEventListener('click', e => {
  if (e.target.tagName === 'A' && e.target.id !== 'btn-login') $('menu').classList.remove('on');
});

/* ---------- Revela ao rolar ---------- */
const io = new IntersectionObserver(es => es.forEach(e => {
  if (e.isIntersecting) { e.target.classList.add('vis'); io.unobserve(e.target); }
}), { threshold: .12 });
document.querySelectorAll('.bloco .card, .bloco h2').forEach(el => {
  el.classList.add('revela'); io.observe(el);
});

/* ---------- Contato ---------- */
$('form-contato').addEventListener('submit', async e => {
  e.preventDefault();
  const st = $('c-status');
  const btn = e.target.querySelector('button[type="submit"]');
  st.textContent = 'Enviando...';
  st.style.color = '';
  if (btn) { btn.disabled = true; }
  const data = Object.fromEntries(new FormData(e.target));
  // honeypot: se preenchido, ignora (bot)
  if (data._honey) {
    st.textContent = 'Mensagem enviada. Obrigado!';
    e.target.reset();
    if (btn) btn.disabled = false;
    return;
  }
  try {
    const res = await fetch('https://formsubmit.co/ajax/kaaiqq@gmail.com', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Accept': 'application/json'
      },
      body: JSON.stringify({
        name: data.name || '',
        email: data.email || '',
        message: data.message || '',
        _subject: 'Contato pelo ÁguAju',
        _template: 'table',
        _captcha: 'false',
        _replyto: data.email || ''
      })
    });
    const j = await res.json().catch(() => ({}));
    if (!res.ok) {
      // FormSubmit costuma exigir confirmação do e-mail na 1ª vez
      if (res.status === 403 || (j && /activate|confirm|blacklist/i.test(JSON.stringify(j)))) {
        throw new Error('Confirme o e-mail kaaiqq@gmail.com na mensagem que o FormSubmit envia (só na 1ª vez). Depois tente de novo.');
      }
      throw new Error(j.message || j.error || 'Falha no envio.');
    }
    st.style.color = '#2e9e5b';
    st.textContent = 'Mensagem enviada. Obrigado!';
    e.target.reset();
  } catch (err) {
    st.style.color = '#c62828';
    st.textContent = (err && err.message) ? err.message : 'Não foi possível enviar agora. Escreva para kaaiqq@gmail.com.';
  } finally {
    if (btn) btn.disabled = false;
  }
});

/* ---------- Start ---------- */
restoreSession().then(() => {
  load();
  setInterval(load, 60000);
  if (session.isAdmin) setInterval(loadPending, 60000);
});
