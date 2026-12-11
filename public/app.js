/* =====================================================================
   ÁguAju | lógica do site
   Mapa (Leaflet), registro de ocorrências, confirmações, banner e contato
   ===================================================================== */

// Centro de Aracaju, usado como posição inicial do mapa
const ARACAJU = [-10.9472, -37.0731];
// Página oficial da Iguá para relatar falta de água
const CANAL_OFICIAL = 'https://digiigua.igua.com.br/reportar-falta-de-agua';

const $ = id => document.getElementById(id);

/* ---------- Mapa ---------- */
const map = L.map('map').setView(ARACAJU, 12);
L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
  maxZoom: 19, attribution: '&copy; contribuidores do OpenStreetMap'
}).addTo(map);
const layer = L.layerGroup().addTo(map); // camada com os pontos vindos da API

// Estado da tela
let reports = [];      // ocorrências carregadas da API
let aba = 'falta';     // aba atual: 'falta' ou 'corte'
let picked = null;     // ponto escolhido pelo usuário no mapa
let pickMarker = null; // marcador do ponto escolhido

// Orientações mostradas para cada motivo de corte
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
// Texto "há X min/h/dias" a partir de uma data ISO
function ago(iso) {
  const h = (Date.now() - new Date(iso)) / 36e5;
  if (h < 1) return Math.max(1, Math.round(h * 60)) + ' min';
  if (h < 48) return Math.round(h) + ' h';
  return Math.round(h / 24) + ' dias';
}
// Aviso rápido no rodapé da tela
function toast(t) {
  const e = $('toast'); e.textContent = t; e.classList.add('on');
  setTimeout(() => e.classList.remove('on'), 3000);
}

/* ---------- Dados ---------- */
// Busca as ocorrências na API (functions/api/reports.ts)
async function load() {
  try { reports = await (await fetch('/api/reports')).json(); } catch { reports = []; }
  render();
}

// Mensagem pronta para colar no atendimento da concessionária
function mensagem(r) {
  return `Olá. Estou registrando falta de água em Aracaju${r.bairro ? ', bairro ' + r.bairro : ''}, desde ${new Date(r.started_at).toLocaleString('pt-BR')}. ` +
    `${r.confirmations} moradores da região confirmaram no ÁguAju (localização aproximada: ${r.lat}, ${r.lng}). ` +
    `Peço providências e o número de protocolo.`;
}

// Desenha os pontos no mapa e atualiza os números do topo
function render() {
  layer.clearLayers();
  let ativos = 0, conf = 0, horas = 0;
  reports.forEach(r => {
    const aberto = !r.resolved_at;
    if (aberto) { ativos++; conf += r.confirmations; horas += (Date.now() - new Date(r.started_at)) / 36e5; }
    const cls = 'pin ' + (aberto ? (r.kind === 'corte' ? 'corte' : '') : 'ok');
    const m = L.marker([r.lat, r.lng], { icon: L.divIcon({ className: '', html: `<div class="${cls}"></div>`, iconSize: [20, 20] }) });
    let html = `<div class="pop"><b>${r.kind === 'corte' ? 'Corte de água' : 'Falta de água'}</b><p>${r.bairro || 'Bairro não informado'}<br>` +
      (aberto ? `Sem água há ${ago(r.started_at)}` : 'A água voltou') + `<br>${r.confirmations} confirmação(ões)</p>`;
    if (aberto) html += `<button data-a="confirm" data-id="${r.id}">Também estou sem água</button><button data-a="resolve" data-id="${r.id}">A água voltou</button>`;
    if (aberto && r.confirmations >= 3) html += `<button data-a="msg" data-id="${r.id}">Copiar mensagem para a concessionária</button>`;
    m.bindPopup(html + '</div>').addTo(layer);
  });
  $('s-ativas').textContent = ativos;
  $('s-conf').textContent = conf;
  $('s-media').textContent = ativos ? (horas / ativos).toFixed(1).replace('.', ',') + ' h' : '0 h';
}

// Botões dentro do balão do mapa: confirmar, encerrar ou copiar mensagem
document.addEventListener('click', async e => {
  const b = e.target.closest('.pop button'); if (!b) return;
  const id = Number(b.dataset.id), r = reports.find(x => x.id === id);
  if (b.dataset.a === 'msg') {
    await navigator.clipboard.writeText(mensagem(r));
    return toast('Mensagem copiada. Cole no atendimento e anote o protocolo.');
  }
  const res = await fetch('/api/vote', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ id, action: b.dataset.a }) });
  const j = await res.json();
  toast(res.ok ? 'Obrigado, registrado.' : j.error);
  map.closePopup(); load();
});

/* ---------- Formulário de registro ---------- */
// Troca entre as abas "Faltou água" e "Houve corte"
function setAba(a) {
  aba = a;
  document.querySelectorAll('#abas button').forEach(b => b.classList.toggle('on', b.dataset.aba === a));
  const corte = a === 'corte';
  $('l-motivo').hidden = !corte; $('l-apoio').hidden = !corte; $('info-corte').hidden = !corte;
  $('dica').textContent = corte ? '1. Clique no mapa para marcar onde fica a casa, de forma aproximada.' : '1. Clique no mapa para marcar o local aproximado.';
  if (corte) mostraInfo();
}
// Mostra as orientações do motivo escolhido
function mostraInfo() {
  $('info-corte').innerHTML = '<b>O que você pode fazer</b><ul>' + MOTIVOS[$('f-motivo').value].map(t => `<li>${t}</li>`).join('') + '</ul>';
}
$('f-motivo').addEventListener('change', mostraInfo);
document.querySelectorAll('#abas button').forEach(b => b.onclick = () => setAba(b.dataset.aba));
// Botões do banner levam ao formulário já na aba certa
document.querySelectorAll('[data-aba]').forEach(a => { if (a.tagName === 'A') a.addEventListener('click', () => setAba(a.dataset.aba)); });

// Guarda o ponto escolhido e desenha um marcador (CORREÇÃO: o clique no mapa agora funciona, pois não há janela por cima)
function pick(latlng) {
  picked = latlng;
  if (pickMarker) map.removeLayer(pickMarker);
  pickMarker = L.circleMarker(latlng, { radius: 10, color: '#fff', weight: 3, fillColor: '#013E7F', fillOpacity: 1 }).addTo(map);
  $('ponto').classList.add('ok');
  $('ponto').textContent = 'Ponto marcado. A localização é arredondada antes de salvar.';
}
map.on('click', e => pick(e.latlng));

// Usar a localização do aparelho (delegação, pois o texto do aviso é trocado ao marcar)
$('ponto').addEventListener('click', e => {
  if (e.target.id !== 'geo') return;
  e.preventDefault();
  navigator.geolocation.getCurrentPosition(
    p => { const ll = L.latLng(p.coords.latitude, p.coords.longitude); pick(ll); map.setView(ll, 15); },
    () => $('m-erro').textContent = 'Não consegui pegar sua localização. Clique no mapa.');
});

// Horário inicial: agora (e não permite data no futuro)
const agora = new Date(Date.now() - new Date().getTimezoneOffset() * 6e4).toISOString().slice(0, 16);
$('f-inicio').value = agora; $('f-inicio').max = agora;

// Envia o registro para a API
$('enviar').onclick = async () => {
  const erro = $('m-erro'), btn = $('enviar');
  erro.textContent = '';
  if (!picked) return erro.textContent = 'Clique no mapa ou use sua localização para marcar o local antes de registrar.';
  const inicio = new Date($('f-inicio').value);
  if (isNaN(inicio.getTime())) return erro.textContent = 'Informe desde quando está sem água.';
  const body = {
    kind: aba, lat: picked.lat, lng: picked.lng, bairro: $('f-bairro').value.trim(),
    started_at: inicio.toISOString(),
    reason: aba === 'corte' ? $('f-motivo').value : 'sem-agua', support: $('f-apoio').checked
  };
  btn.disabled = true; btn.textContent = 'Enviando...';
  try {
    const res = await fetch('/api/reports', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) });
    const j = await res.json().catch(() => null);
    if (!res.ok) throw new Error((j?.error || 'Não foi possível registrar agora.') + (j?.detalhe ? ' | ' + j.detalhe : ''));
    if (pickMarker) map.removeLayer(pickMarker);
    picked = null; $('ponto').classList.remove('ok');
    $('ponto').innerHTML = 'Nenhum ponto marcado. <a href="#" id="geo">Usar minha localização</a>';
    toast('Registrado. Avise seus vizinhos e registre também no canal oficial da Iguá.');
    load();
  } catch (err) {
    erro.textContent = err.message || 'Não foi possível registrar agora.';
  } finally {
    btn.disabled = false; btn.textContent = 'Registrar ocorrência';
  }
};

/* ---------- Banner com slides e mascote ---------- */
const slides = [...document.querySelectorAll('.slide')];
const pts = [...document.querySelectorAll('#pontos button')];
const falas = ['Faltou água? Fala comigo!', 'Houve corte? Me conta o que aconteceu.'];
let atual = 0, timer;
// Mostra o slide i e troca a fala do mascote
function vai(i) {
  atual = i;
  slides.forEach((s, k) => s.classList.toggle('on', k === i));
  pts.forEach(p => p.classList.remove('on'));
  void $('pontos').offsetWidth; // reinicia a animação da barrinha
  pts[i].classList.add('on');
  const b = $('balao'); b.textContent = falas[i];
  b.style.animation = 'none'; void b.offsetWidth; b.style.animation = ''; // reinicia o "pop"
}
// Troca automática a cada 6 segundos
function auto() { clearInterval(timer); timer = setInterval(() => vai((atual + 1) % slides.length), 6000); }
pts.forEach((p, k) => p.onclick = () => { vai(k); auto(); });
auto();

/* ---------- Menu no celular ---------- */
$('menu-btn').onclick = () => $('menu').classList.toggle('on');
$('menu').addEventListener('click', () => $('menu').classList.remove('on'));

/* ---------- Blocos aparecem ao rolar a página ---------- */
const io = new IntersectionObserver(es => es.forEach(e => { if (e.isIntersecting) { e.target.classList.add('vis'); io.unobserve(e.target); } }), { threshold: .12 });
document.querySelectorAll('.bloco .card, .bloco h2').forEach(el => { el.classList.add('revela'); io.observe(el); });

/* ---------- Formulário de contato (envia para o e-mail via FormSubmit) ---------- */
$('form-contato').addEventListener('submit', async e => {
  e.preventDefault();
  const st = $('c-status'); st.textContent = 'Enviando...';
  try {
    const res = await fetch('https://formsubmit.co/ajax/kaaiqq@gmail.com', {
      method: 'POST', headers: { 'content-type': 'application/json', Accept: 'application/json' },
      body: JSON.stringify({ ...Object.fromEntries(new FormData(e.target)), _subject: 'Contato pelo ÁguAju' })
    });
    if (!res.ok) throw new Error();
    st.textContent = 'Mensagem enviada. Obrigado!'; e.target.reset();
  } catch { st.textContent = 'Não foi possível enviar agora. Escreva para kaaiqq@gmail.com.'; }
});

load(); setInterval(load, 60000); // atualiza os pontos a cada minuto
