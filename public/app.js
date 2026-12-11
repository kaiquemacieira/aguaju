const ARACAJU = [-10.9472, -37.0731];
const map = L.map('map', { zoomControl: false }).setView(ARACAJU, 12);
L.control.zoom({ position: 'bottomright' }).addTo(map);
L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
  maxZoom: 19, attribution: '&copy; contribuidores do OpenStreetMap'
}).addTo(map);

const $ = id => document.getElementById(id);
const layer = L.layerGroup().addTo(map);
let reports = [], kind = null, picked = null, pickMarker = null;

const MOTIVOS = {
  atraso: ['Corte por conta em atraso exige aviso prévio. Se a renda da família é baixa, vale pedir a Tarifa Social.',
    'Procure o CRAS do seu bairro para orientação sobre a Tarifa Social e o Cadastro Único.',
    'A Defensoria Pública e o Procon-SE ajudam quando o corte foi indevido.'],
  manutencao: ['Obras e manutenção devem ser avisadas com antecedência pela concessionária.',
    'Registre o protocolo e, se passar do prazo informado, acione a AGRESE (0800 079 1520).'],
  racionamento: ['O calendário de racionamento deve ser divulgado com 48 horas de antecedência.',
    'Se faltar água fora do calendário, registre a ocorrência aqui e peça protocolo à concessionária.'],
  'nao-sei': ['Peça o motivo e um número de protocolo à concessionária (0800 400-4482, confirme na sua fatura).',
    'Se não houver resposta, a AGRESE recebe reclamações: 0800 079 1520.']
};

function ago(iso) {
  const h = (Date.now() - new Date(iso)) / 36e5;
  if (h < 1) return Math.max(1, Math.round(h * 60)) + ' min';
  if (h < 48) return Math.round(h) + ' h';
  return Math.round(h / 24) + ' dias';
}
function toast(t) { const e = $('toast'); e.textContent = t; e.classList.add('on'); setTimeout(() => e.classList.remove('on'), 2600); }

async function load() {
  try { reports = await (await fetch('/api/reports')).json(); } catch { reports = []; }
  render();
}

function mensagem(r) {
  return `Olá. Estou registrando falta de água em Aracaju${r.bairro ? ', bairro ' + r.bairro : ''}, desde ${new Date(r.started_at).toLocaleString('pt-BR')}. ` +
    `${r.confirmations} moradores da região confirmaram no mapa colaborativo ÁguAju (localização aproximada: ${r.lat}, ${r.lng}). ` +
    `Peço providências e o número de protocolo.`;
}

function render() {
  layer.clearLayers();
  let ativos = 0, conf = 0, horas = 0;
  reports.forEach(r => {
    const aberto = !r.resolved_at;
    if (aberto) { ativos++; conf += r.confirmations; horas += (Date.now() - new Date(r.started_at)) / 36e5; }
    const cls = 'pin ' + (aberto ? (r.kind === 'corte' ? 'corte' : '') : 'ok');
    const m = L.marker([r.lat, r.lng], { icon: L.divIcon({ className: '', html: `<div class="${cls}"></div>`, iconSize: [22, 22] }) });
    const titulo = r.kind === 'corte' ? 'Corte de água' : 'Falta de água';
    let html = `<div class="pop"><b>${titulo}</b><p>${r.bairro || 'Bairro não informado'}<br>` +
      (aberto ? `Sem água há ${ago(r.started_at)}` : 'A água voltou') + `<br>${r.confirmations} confirmação(ões)</p>`;
    if (aberto) html += `<button data-a="confirm" data-id="${r.id}">Também estou sem água</button><button data-a="resolve" data-id="${r.id}">A água voltou</button>`;
    if (aberto && r.confirmations >= 3) html += `<button data-a="msg" data-id="${r.id}">Copiar mensagem para a concessionária</button>`;
    m.bindPopup(html + '</div>').addTo(layer);
  });
  $('s-ativas').textContent = ativos;
  $('s-conf').textContent = conf;
  $('s-media').textContent = ativos ? (horas / ativos).toFixed(1).replace('.', ',') + ' h' : '0 h';
}

document.addEventListener('click', async e => {
  const b = e.target.closest('.pop button'); if (!b) return;
  const id = Number(b.dataset.id), r = reports.find(x => x.id === id);
  if (b.dataset.a === 'msg') { await navigator.clipboard.writeText(mensagem(r)); return toast('Mensagem copiada. Cole no atendimento e anote o protocolo.'); }
  const res = await fetch('/api/vote', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ id, action: b.dataset.a }) });
  const j = await res.json();
  toast(res.ok ? 'Obrigado, registrado.' : j.error);
  map.closePopup(); load();
});

function abrir(k) {
  kind = k; picked = null;
  const corte = k === 'corte';
  $('m-titulo').textContent = corte ? 'Houve corte na sua casa' : 'Faltou água';
  $('m-dica').textContent = 'Toque no mapa para marcar o local aproximado, ou use sua localização.';
  $('l-motivo').style.display = corte ? 'grid' : 'none';
  $('l-apoio').style.display = corte ? 'flex' : 'none';
  $('info-corte').style.display = 'none';
  $('m-erro').textContent = '';
  $('m-mapa-aviso').innerHTML = 'Nenhum ponto marcado. <a href="#" id="geo" style="color:#35d0c4">Usar minha localização</a>';
  const agora = new Date(Date.now() - new Date().getTimezoneOffset() * 6e4).toISOString().slice(0, 16);
  $('f-inicio').value = agora; $('f-inicio').max = agora;
  if (corte) mostraInfo();
  $('modal').hidden = false;
}
function mostraInfo() {
  const l = MOTIVOS[$('f-motivo').value];
  const box = $('info-corte'); box.style.display = 'block';
  box.innerHTML = '<b>O que você pode fazer</b><ul>' + l.map(t => `<li>${t}</li>`).join('') + '</ul>';
}
$('f-motivo').addEventListener('change', mostraInfo);

function pick(latlng) {
  picked = latlng;
  if (pickMarker) map.removeLayer(pickMarker);
  pickMarker = L.circleMarker(latlng, { radius: 9, color: '#fff', fillColor: '#35d0c4', fillOpacity: 1 }).addTo(map);
  $('m-mapa-aviso').textContent = 'Ponto marcado. A localização é arredondada antes de salvar.';
}
map.on('click', e => { if (!$('modal').hidden) return; if (kind) pick(e.latlng); });

document.querySelectorAll('[data-kind]').forEach(b => b.addEventListener('click', () => {
  abrir(b.dataset.kind);
  $('modal').hidden = true; // mapa fica livre para marcar o ponto
  $('modal').hidden = false;
}));
$('modal').addEventListener('click', e => {
  if (e.target.id === 'geo') {
    e.preventDefault();
    navigator.geolocation.getCurrentPosition(p => { const ll = L.latLng(p.coords.latitude, p.coords.longitude); pick(ll); map.setView(ll, 15); },
      () => $('m-erro').textContent = 'Não consegui pegar sua localização.');
  }
  if (e.target.id === 'modal') $('modal').hidden = true;
});
$('fechar').onclick = () => { $('modal').hidden = true; };

// no celular o modal cobre o mapa: botão para marcar no mapa
const marcar = document.createElement('button');
marcar.className = 'btn'; marcar.type = 'button'; marcar.textContent = 'Marcar o ponto no mapa';
marcar.onclick = () => { $('modal').hidden = true; toast('Toque no mapa e depois no botão de registrar de novo.'); document.getElementById('map').scrollIntoView({ behavior: 'smooth' }); };
$('m-mapa-aviso').after(marcar);

$('enviar').onclick = async () => {
  if (!picked) return $('m-erro').textContent = 'Marque o local no mapa antes de registrar.';
  const body = {
    kind, lat: picked.lat, lng: picked.lng, bairro: $('f-bairro').value.trim(),
    started_at: new Date($('f-inicio').value).toISOString(),
    reason: kind === 'corte' ? $('f-motivo').value : 'sem-agua', support: $('f-apoio').checked
  };
  const res = await fetch('/api/reports', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) });
  const j = await res.json();
  if (!res.ok) return $('m-erro').textContent = j.error;
  $('modal').hidden = true; kind = null;
  if (pickMarker) map.removeLayer(pickMarker);
  toast('Registrado. Avise seus vizinhos para confirmarem.'); load();
};

load(); setInterval(load, 60000);
