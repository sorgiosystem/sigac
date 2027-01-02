const DEFAULT_API_URL =
  'https://script.google.com/macros/s/AKfycbxvfGRNe7R-TrOo-l5AXgFZJXc28n3WQHhMv0B6UlLdp83p4nUyTzSfqCgRItWTjQDG9Q/exec';

let apiUrl = localStorage.getItem('sigac_api_url') || DEFAULT_API_URL;
let rawData = { contratos: [], partidas: [], gastos: [] };
let activeTab = 'PARTIDAS';
let groupMode = 'MONTH';

let sCurveChart = null;
let expenseChart = null;
let budgetBarChart = null;

const fmtUSD = (n) =>
  new Intl.NumberFormat('es-VE', {
    style: 'currency',
    currency: 'USD',
    maximumFractionDigits: 2,
  }).format(Number(n) || 0);

function toNum(v) {
  if (typeof v === 'number') return isFinite(v) ? v : 0;
  if (v == null || v === '') return 0;
  const clean = String(v).replace(/[^0-9.,-]/g, '').replace(/,/g, '');
  const n = parseFloat(clean);
  return isFinite(n) ? n : 0;
}

function pick(obj, keys, fallback = '') {
  for (const k of keys) {
    if (obj[k] !== undefined && obj[k] !== null && obj[k] !== '') return obj[k];
    const found = Object.keys(obj).find(
      (ok) => ok.toLowerCase().trim() === k.toLowerCase()
    );
    if (found && obj[found] !== undefined && obj[found] !== null && obj[found] !== '') {
      return obj[found];
    }
  }
  return fallback;
}

function toIsoDate(val) {
  if (!val) return '';
  if (typeof val === 'string' && /^\d{4}-\d{2}-\d{2}/.test(val)) return val.slice(0, 10);
  const d = new Date(val);
  if (isNaN(d.getTime())) return '';
  return d.toISOString().slice(0, 10);
}

function getIsoWeek(dateStr) {
  if (!dateStr) return '';
  const d = new Date(dateStr + 'T12:00:00');
  if (isNaN(d.getTime())) return '';
  const dayNum = d.getUTCDay() || 7;
  d.setUTCDate(d.getUTCDate() + 4 - dayNum);
  const yearStart = new Date(Date.UTC(d.getUTCFullYear(), 0, 1));
  const weekNo = Math.ceil(((d - yearStart) / 86400000 + 1) / 7);
  return `${d.getUTCFullYear()}-W${String(weekNo).padStart(2, '0')}`;
}

function normalizePayload(json) {
  if (!json || typeof json !== 'object') return null;
  const presupuestosRaw = json.presupuestos || json.contratos || (Array.isArray(json) ? json : []);
  const partidasRaw = json.partidas || [];
  const gastosRaw = json.gastos || json.gastosDetalle || [];

  const contratos = presupuestosRaw.map((r) => ({
    id: String(pick(r, ['id', 'codigo', 'contrato', 'id_contrato', 'nro_contrato'], 'SIN-ID')),
    nombre: String(pick(r, ['nombre', 'descripcion', 'titulo', 'proyecto', 'contrato'], 'Contrato')),
    presupuesto: toNum(pick(r, ['presupuesto', 'monto_presupuestado', 'monto_total', 'total', 'monto'], 0)),
    estado: String(pick(r, ['estado', 'estatus', 'status'], 'Activo')),
  }));

  const partidas = partidasRaw.map((r) => {
    const cant = toNum(pick(r, ['cantidad', 'cant_presupuestada', 'veces_periodo'], 1));
    const pu = toNum(pick(r, ['precio_unitario', 'pu', 'costo_unitario'], 0));
    const pres = toNum(
      pick(r, ['presupuestado', 'monto_presupuestado', 'total_parcial', 'total', 'monto'], cant * pu)
    );
    const ejec = toNum(pick(r, ['ejecutado', 'monto_ejecutado', 'valuado', 'avance_monto'], 0));
    return {
      contrato: String(
        pick(r, ['contrato', 'id_presupuesto', 'id_contrato', 'presupuesto_id'], contratos[0]?.id || 'SIN-ID')
      ),
      codigo: String(pick(r, ['codigo', 'id_partida', 'item', 'id'], '')),
      descripcion: String(pick(r, ['descripcion', 'partida', 'nombre', 'concepto'], 'Partida sin descripción')),
      fecha: toIsoDate(pick(r, ['fecha', 'fecha_corte', 'created_at', 'updated_at'], '')),
      presupuestado: pres,
      ejecutado: ejec,
      estado: String(
        pick(r, ['estado', 'estatus', 'status'], ejec >= pres && pres > 0 ? 'Cerrado' : 'Activo')
      ),
    };
  });

  const gastos = gastosRaw.map((r) => ({
    contrato: String(
      pick(r, ['contrato', 'id_presupuesto', 'id_contrato', 'proyecto'], contratos[0]?.id || 'GENERAL')
    ),
    fecha: toIsoDate(pick(r, ['fecha', 'fecha_gasto', 'created_at'], '')),
    categoria: String(pick(r, ['categoria', 'tipo', 'rubro', 'concepto_tipo'], 'Otros')),
    descripcion: String(pick(r, ['descripcion', 'concepto', 'detalle', 'observacion'], 'Gasto')),
    monto: toNum(pick(r, ['monto', 'monto_real', 'total', 'valor', 'importe'], 0)),
  }));

  return { contratos, partidas, gastos };
}

function setConnectionStatus(live, message = '') {
  const badge = document.getElementById('connBadge');
  const errBanner = document.getElementById('errorBanner');
  const errText = document.getElementById('errorText');

  if (live) {
    badge.className =
      'inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-medium bg-emerald-500/20 text-emerald-200 border border-emerald-400/40';
    badge.innerHTML = '<span class="w-2 h-2 rounded-full bg-emerald-400"></span> Conectado a Google Sheets';
    errBanner.classList.add('hidden');
  } else {
    badge.className =
      'inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-medium bg-rose-500/20 text-rose-200 border border-rose-400/40';
    badge.innerHTML = '<span class="w-2 h-2 rounded-full bg-rose-400"></span> Sin conexión';
    if (message) errText.textContent = message;
    errBanner.classList.remove('hidden');
  }
}

async function fetchLiveData() {
  const urls = [
    apiUrl + (apiUrl.includes('?') ? '&' : '?') + 'action=getDashboard',
    apiUrl,
  ];
  let lastError = 'No se pudo obtener una respuesta JSON válida desde Apps Script.';

  for (const u of urls) {
    try {
      const res = await fetch(u, { method: 'GET', redirect: 'follow' });
      if (!res.ok) {
        lastError = `HTTP ${res.status} al consultar el Web App.`;
        continue;
      }
      const json = await res.json();
      const norm = normalizePayload(json);
      if (norm) {
        rawData = norm;
        setConnectionStatus(true);
        populateContractSelect();
        renderAll();
        return;
      }
    } catch (err) {
      lastError = err && err.message ? err.message : lastError;
    }
  }

  rawData = { contratos: [], partidas: [], gastos: [] };
  setConnectionStatus(false, lastError);
  populateContractSelect();
  renderAll();
}

function populateContractSelect() {
  const sel = document.getElementById('filterContract');
  const prev = sel.value || 'ALL';
  const ids = new Set();

  rawData.contratos.forEach((c) => ids.add(c.id));
  rawData.partidas.forEach((p) => ids.add(p.contrato));
  rawData.gastos.forEach((g) => ids.add(g.contrato));

  sel.innerHTML = '<option value="ALL">Todos los contratos</option>';
  Array.from(ids)
    .filter(Boolean)
    .sort()
    .forEach((id) => {
      const meta = rawData.contratos.find((c) => c.id === id);
      const opt = document.createElement('option');
      opt.value = id;
      opt.textContent = meta && meta.nombre !== id ? `${id} — ${meta.nombre}` : id;
      sel.appendChild(opt);
    });
  sel.value = Array.from(ids).includes(prev) ? prev : 'ALL';
}

function matchesDateFilter(dateStr) {
  const mode = document.getElementById('filterMode').value;
  if (mode === 'ALL') return true;
  if (!dateStr) return false;
  if (mode === 'RANGE') {
    const from = document.getElementById('filterFrom').value;
    const to = document.getElementById('filterTo').value;
    if (from && dateStr < from) return false;
    if (to && dateStr > to) return false;
    return true;
  }
  if (mode === 'WEEK') {
    const w = document.getElementById('filterWeek').value;
    if (!w) return true;
    return getIsoWeek(dateStr) === w;
  }
  return true;
}

function getFilteredData() {
  const contract = document.getElementById('filterContract').value;
  const q = document.getElementById('searchInput').value.trim().toLowerCase();

  const partidas = rawData.partidas.filter((p) => {
    if (contract !== 'ALL' && p.contrato !== contract) return false;
    if (!matchesDateFilter(p.fecha)) return false;
    if (q && !`${p.contrato} ${p.codigo} ${p.descripcion} ${p.estado}`.toLowerCase().includes(q)) return false;
    return true;
  });

  const gastos = rawData.gastos.filter((g) => {
    if (contract !== 'ALL' && g.contrato !== contract) return false;
    if (!matchesDateFilter(g.fecha)) return false;
    if (q && !`${g.contrato} ${g.categoria} ${g.descripcion}`.toLowerCase().includes(q)) return false;
    return true;
  });

  return { partidas, gastos };
}

function renderKPIs(partidas, gastos) {
  const budget = partidas.reduce((a, b) => a + b.presupuestado, 0);
  const executed = partidas.reduce((a, b) => a + b.ejecutado, 0);
  const spent = gastos.reduce((a, b) => a + b.monto, 0);
  const variance = executed - spent;
  const pct = budget > 0 ? Math.min(100, (executed / budget) * 100) : 0;

  document.getElementById('kpiBudget').textContent = fmtUSD(budget);
  document.getElementById('kpiExecuted').textContent = fmtUSD(executed);
  document.getElementById('kpiSpent').textContent = fmtUSD(spent);
  const varEl = document.getElementById('kpiVariance');
  varEl.textContent = fmtUSD(variance);
  varEl.className = `kpi-value ${variance >= 0 ? 'text-emerald-700' : 'text-rose-600'}`;
  document.getElementById('kpiProgress').textContent = `${pct.toFixed(1)}%`;
  document.getElementById('kpiProgressBar').style.width = `${pct.toFixed(1)}%`;
}

function renderSCurve(partidas, gastos) {
  const keyOf = (d) => (!d ? 'Sin fecha' : groupMode === 'WEEK' ? getIsoWeek(d) : d.slice(0, 7));
  const map = new Map();
  const ensure = (k) => {
    if (!map.has(k)) map.set(k, { pres: 0, ejec: 0, gasto: 0 });
    return map.get(k);
  };

  partidas.forEach((p) => {
    const b = ensure(keyOf(p.fecha));
    b.pres += p.presupuestado;
    b.ejec += p.ejecutado;
  });
  gastos.forEach((g) => {
    const b = ensure(keyOf(g.fecha));
    b.gasto += g.monto;
  });

  const labels = Array.from(map.keys()).sort();
  let cPres = 0, cEjec = 0, cGasto = 0;
  const sPres = [], sEjec = [], sGasto = [];
  labels.forEach((k) => {
    const v = map.get(k);
    cPres += v.pres; cEjec += v.ejec; cGasto += v.gasto;
    sPres.push(cPres); sEjec.push(cEjec); sGasto.push(cGasto);
  });

  const ctx = document.getElementById('sCurveChart');
  if (sCurveChart) sCurveChart.destroy();
  sCurveChart = new Chart(ctx, {
    type: 'line',
    data: {
      labels,
      datasets: [
        { label: 'Presupuestado Acum.', data: sPres, borderColor: '#082944', backgroundColor: 'rgba(8,41,68,0.08)', tension: 0.3, fill: true, borderWidth: 2.5 },
        { label: 'Ejecutado Acum.', data: sEjec, borderColor: '#059669', backgroundColor: 'transparent', tension: 0.3, borderWidth: 2.5 },
        { label: 'Gasto Real Acum.', data: sGasto, borderColor: '#d97706', backgroundColor: 'transparent', tension: 0.3, borderDash: [5, 5], borderWidth: 2 },
      ],
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      interaction: { mode: 'index', intersect: false },
      plugins: { legend: { position: 'bottom' } },
      scales: { y: { beginAtZero: true } },
    },
  });
}

function renderExpenseChart(gastos) {
  const catMap = {};
  gastos.forEach((g) => {
    catMap[g.categoria] = (catMap[g.categoria] || 0) + g.monto;
  });
  const labels = Object.keys(catMap);
  const data = Object.values(catMap);

  const ctx = document.getElementById('expenseChart');
  if (expenseChart) expenseChart.destroy();
  expenseChart = new Chart(ctx, {
    type: 'doughnut',
    data: {
      labels: labels.length ? labels : ['Sin datos'],
      datasets: [{
        data: data.length ? data : [0],
        backgroundColor: ['#082944', '#0284c7', '#059669', '#d97706', '#dc2626', '#64748b'],
      }],
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      plugins: { legend: { position: 'bottom' } },
    },
  });
}

function renderBudgetBars(partidas) {
  const grp = {};
  partidas.forEach((p) => {
    const key = document.getElementById('filterContract').value === 'ALL'
      ? p.contrato
      : p.codigo || p.descripcion.slice(0, 22);
    if (!grp[key]) grp[key] = { pres: 0, ejec: 0 };
    grp[key].pres += p.presupuestado;
    grp[key].ejec += p.ejecutado;
  });

  const labels = Object.keys(grp);
  const ctx = document.getElementById('budgetBarChart');
  if (budgetBarChart) budgetBarChart.destroy();
  budgetBarChart = new Chart(ctx, {
    type: 'bar',
    data: {
      labels,
      datasets: [
        { label: 'Presupuestado', data: labels.map((k) => grp[k].pres), backgroundColor: '#082944', borderRadius: 6 },
        { label: 'Ejecutado', data: labels.map((k) => grp[k].ejec), backgroundColor: '#059669', borderRadius: 6 },
      ],
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      plugins: { legend: { position: 'bottom' } },
      scales: { y: { beginAtZero: true } },
    },
  });
}

function renderTable(partidas, gastos) {
  const head = document.getElementById('tableHead');
  const body = document.getElementById('tableBody');

  if (activeTab === 'PARTIDAS') {
    head.innerHTML = `<tr>
      <th class="px-4 py-3 text-left">Contrato</th>
      <th class="px-4 py-3 text-left">Código</th>
      <th class="px-4 py-3 text-left">Descripción</th>
      <th class="px-4 py-3 text-left">Fecha</th>
      <th class="px-4 py-3 text-right">Presupuestado</th>
      <th class="px-4 py-3 text-right">Ejecutado</th>
      <th class="px-4 py-3 text-center">Estado</th>
    </tr>`;
    body.innerHTML = partidas.length
      ? partidas.map((p) => {
          const badge = p.estado.toLowerCase().includes('cerr')
            ? 'bg-slate-200 text-slate-700'
            : 'bg-emerald-100 text-emerald-800';
          return `<tr class="hover:bg-slate-50">
            <td class="px-4 py-3 font-medium text-navy">${p.contrato}</td>
            <td class="px-4 py-3 text-slate-600">${p.codigo || '—'}</td>
            <td class="px-4 py-3">${p.descripcion}</td>
            <td class="px-4 py-3 text-slate-500">${p.fecha || '—'}</td>
            <td class="px-4 py-3 text-right font-medium">${fmtUSD(p.presupuestado)}</td>
            <td class="px-4 py-3 text-right font-medium text-emerald-700">${fmtUSD(p.ejecutado)}</td>
            <td class="px-4 py-3 text-center"><span class="px-2.5 py-0.5 rounded-full text-xs font-semibold ${badge}">${p.estado}</span></td>
          </tr>`;
        }).join('')
      : `<tr><td colspan="7" class="px-4 py-8 text-center text-slate-400">No hay partidas cargadas desde Google Sheets para este filtro.</td></tr>`;
  } else {
    head.innerHTML = `<tr>
      <th class="px-4 py-3 text-left">Contrato</th>
      <th class="px-4 py-3 text-left">Fecha</th>
      <th class="px-4 py-3 text-left">Categoría</th>
      <th class="px-4 py-3 text-left">Descripción</th>
      <th class="px-4 py-3 text-right">Monto Real</th>
    </tr>`;
    body.innerHTML = gastos.length
      ? gastos.map((g) => `<tr class="hover:bg-slate-50">
          <td class="px-4 py-3 font-medium text-navy">${g.contrato}</td>
          <td class="px-4 py-3 text-slate-500">${g.fecha || '—'}</td>
          <td class="px-4 py-3"><span class="px-2.5 py-0.5 rounded-full text-xs font-semibold bg-amber-100 text-amber-800">${g.categoria}</span></td>
          <td class="px-4 py-3">${g.descripcion}</td>
          <td class="px-4 py-3 text-right font-semibold text-amber-700">${fmtUSD(g.monto)}</td>
        </tr>`).join('')
      : `<tr><td colspan="5" class="px-4 py-8 text-center text-slate-400">No hay movimientos de gasto cargados desde Google Sheets para este filtro.</td></tr>`;
  }
}

function renderAll() {
  const { partidas, gastos } = getFilteredData();
  renderKPIs(partidas, gastos);
  renderSCurve(partidas, gastos);
  renderExpenseChart(gastos);
  renderBudgetBars(partidas);
  renderTable(partidas, gastos);
}

function exportCsv() {
  const { partidas, gastos } = getFilteredData();
  const rows = [];
  if (activeTab === 'PARTIDAS') {
    rows.push(['Contrato', 'Codigo', 'Descripcion', 'Fecha', 'Presupuestado', 'Ejecutado', 'Estado']);
    partidas.forEach((p) =>
      rows.push([p.contrato, p.codigo, p.descripcion, p.fecha, p.presupuestado, p.ejecutado, p.estado])
    );
  } else {
    rows.push(['Contrato', 'Fecha', 'Categoria', 'Descripcion', 'Monto']);
    gastos.forEach((g) => rows.push([g.contrato, g.fecha, g.categoria, g.descripcion, g.monto]));
  }
  const csv = rows.map((r) => r.map((v) => `"${String(v ?? '').replace(/"/g, '""')}"`).join(',')).join('\n');
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `sigac_${activeTab.toLowerCase()}_filtrado.csv`;
  a.click();
  URL.revokeObjectURL(url);
}

// Eventos UI
document.getElementById('filterMode').addEventListener('change', (e) => {
  const m = e.target.value;
  document.getElementById('rangeFromWrap').classList.toggle('hidden', m !== 'RANGE');
  document.getElementById('rangeToWrap').classList.toggle('hidden', m !== 'RANGE');
  document.getElementById('weekWrap').classList.toggle('hidden', m !== 'WEEK');
  renderAll();
});

['filterContract', 'filterFrom', 'filterTo', 'filterWeek', 'searchInput'].forEach((id) => {
  document.getElementById(id).addEventListener('input', renderAll);
  document.getElementById(id).addEventListener('change', renderAll);
});

document.getElementById('btnClearFilters').addEventListener('click', () => {
  document.getElementById('filterContract').value = 'ALL';
  document.getElementById('filterMode').value = 'ALL';
  document.getElementById('filterFrom').value = '';
  document.getElementById('filterTo').value = '';
  document.getElementById('filterWeek').value = '';
  document.getElementById('searchInput').value = '';
  document.getElementById('rangeFromWrap').classList.add('hidden');
  document.getElementById('rangeToWrap').classList.add('hidden');
  document.getElementById('weekWrap').classList.add('hidden');
  renderAll();
});

document.getElementById('btnGroupMonth').addEventListener('click', () => {
  groupMode = 'MONTH';
  document.getElementById('btnGroupMonth').classList.add('toggle-active');
  document.getElementById('btnGroupWeek').classList.remove('toggle-active');
  renderAll();
});

document.getElementById('btnGroupWeek').addEventListener('click', () => {
  groupMode = 'WEEK';
  document.getElementById('btnGroupWeek').classList.add('toggle-active');
  document.getElementById('btnGroupMonth').classList.remove('toggle-active');
  renderAll();
});

document.getElementById('tabPartidas').addEventListener('click', () => {
  activeTab = 'PARTIDAS';
  document.getElementById('tabPartidas').classList.add('toggle-active');
  document.getElementById('tabGastos').classList.remove('toggle-active');
  renderAll();
});

document.getElementById('tabGastos').addEventListener('click', () => {
  activeTab = 'GASTOS';
  document.getElementById('tabGastos').classList.add('toggle-active');
  document.getElementById('tabPartidas').classList.remove('toggle-active');
  renderAll();
});

document.getElementById('btnSync').addEventListener('click', fetchLiveData);
document.getElementById('btnRetry').addEventListener('click', fetchLiveData);
document.getElementById('btnExportCsv').addEventListener('click', exportCsv);

// Modal URL
const modal = document.getElementById('configModal');
document.getElementById('btnConfigUrl').addEventListener('click', () => {
  document.getElementById('inputApiUrl').value = apiUrl;
  modal.classList.remove('hidden');
});
document.getElementById('btnCancelConfig').addEventListener('click', () => modal.classList.add('hidden'));
document.getElementById('btnSaveConfig').addEventListener('click', () => {
  const v = document.getElementById('inputApiUrl').value.trim();
  if (v) {
    apiUrl = v;
    localStorage.setItem('sigac_api_url', apiUrl);
  }
  modal.classList.add('hidden');
  fetchLiveData();
});

// Arranque
fetchLiveData();
