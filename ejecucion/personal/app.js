const STORAGE_KEY = 'sigac_gasto_personal_history';

// Pega aquí tu MISMA URL de tu API Unificada (termina en /exec)
const GOOGLE_SHEET_API_URL = 'https://script.google.com/macros/s/AKfycbxvfGRNe7R-TrOo-l5AXgFZJXc28n3WQHhMv0B6UlLdp83p4nUyTzSfqCgRItWTjQDG9Q/exec';

const CONCEPTOS = [
  'Horas Normales',
  'Horas Extras Diurnas',
  'Horas Extras Nocturnas',
  'Bono / Prima',
  'Feriado / Descanso',
  'Asignación Especial'
];

const UNIDADES = ['Horas', 'Días', 'Unid.'];

let rows = [];
let historyRecords = [];

// Referencias DOM
const tableBody = document.getElementById('tableBody');
const searchInput = document.getElementById('searchInput');
const monedaSelect = document.getElementById('monedaSelect');
const porcentajeCargasInput = document.getElementById('porcentajeCargas');
const historyModal = document.getElementById('historyModal');
const historyList = document.getElementById('historyList');
const historyCount = document.getElementById('historyCount');

// Inicialización
document.addEventListener('DOMContentLoaded', () => {
  document.getElementById('fechaRegistro').valueAsDate = new Date();
  loadHistoryFromStorage();
  loadHistoryFromGoogleSheet();
  addRow();
  bindEvents();
});

function bindEvents() {
  document.getElementById('btnAddRowTop').addEventListener('click', () => addRow());
  document.getElementById('btnAddRowBottom').addEventListener('click', () => addRow());
  document.getElementById('btnLoadSample').addEventListener('click', loadSampleData);
  document.getElementById('btnClearAll').addEventListener('click', clearAll);
  document.getElementById('btnPrint').addEventListener('click', () => window.print());
  document.getElementById('btnExportCSV').addEventListener('click', exportCSV);
  document.getElementById('csvFileInput').addEventListener('change', importCSV);
  document.getElementById('btnSaveRecord').addEventListener('click', saveRecord);

  monedaSelect.addEventListener('change', calculateTotals);
  porcentajeCargasInput.addEventListener('input', calculateTotals);
  searchInput.addEventListener('input', renderTable);

  document.getElementById('btnOpenHistory').addEventListener('click', () => {
    renderHistory();
    historyModal.classList.add('active');
    loadHistoryFromGoogleSheet();
  });
  document.getElementById('btnCloseHistory').addEventListener('click', () => {
    historyModal.classList.remove('active');
  });
  historyModal.addEventListener('click', (e) => {
    if (e.target === historyModal) historyModal.classList.remove('active');
  });
}

function createEmptyRow(data = {}) {
  return {
    id: crypto.randomUUID ? crypto.randomUUID() : String(Date.now() + Math.random()),
    cedula: data.cedula || '',
    nombre: data.nombre || '',
    cargo: data.cargo || '',
    concepto: data.concepto || CONCEPTOS[0],
    unidad: data.unidad || UNIDADES[0],
    cantidad: data.cantidad !== undefined ? Number(data.cantidad) : 0,
    tarifa: data.tarifa !== undefined ? Number(data.tarifa) : 0,
    observacion: data.observacion || ''
  };
}

function addRow(data = {}) {
  rows.push(createEmptyRow(data));
  renderTable();
  calculateTotals();
}

function deleteRow(id) {
  rows = rows.filter(r => r.id !== id);
  renderTable();
  calculateTotals();
}

function formatMoney(value) {
  const currency = monedaSelect.value || 'Bs.';
  const formatted = Number(value || 0).toLocaleString('es-VE', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2
  });
  return `${currency} ${formatted}`;
}

function renderTable() {
  const query = searchInput.value.trim().toLowerCase();
  tableBody.innerHTML = '';

  const filtered = rows.filter(r => {
    if (!query) return true;
    return (
      r.cedula.toLowerCase().includes(query) ||
      r.nombre.toLowerCase().includes(query) ||
      r.cargo.toLowerCase().includes(query) ||
      r.concepto.toLowerCase().includes(query)
    );
  });

  filtered.forEach((row, index) => {
    const totalParcial = (Number(row.cantidad) || 0) * (Number(row.tarifa) || 0);
    const tr = document.createElement('tr');

    tr.innerHTML = `
      <td class="row-num">${index + 1}</td>
      <td><input type="text" value="${escapeAttr(row.cedula)}" placeholder="V-00000000" data-id="${row.id}" data-field="cedula" /></td>
      <td><input type="text" value="${escapeAttr(row.nombre)}" placeholder="Nombre y apellido" data-id="${row.id}" data-field="nombre" /></td>
      <td><input type="text" value="${escapeAttr(row.cargo)}" placeholder="Ej. Albañil / Analista" data-id="${row.id}" data-field="cargo" /></td>
      <td>
        <select data-id="${row.id}" data-field="concepto">
          ${CONCEPTOS.map(c => `<option value="${c}" ${row.concepto === c ? 'selected' : ''}>${c}</option>`).join('')}
        </select>
      </td>
      <td>
        <select data-id="${row.id}" data-field="unidad">
          ${UNIDADES.map(u => `<option value="${u}" ${row.unidad === u ? 'selected' : ''}>${u}</option>`).join('')}
        </select>
      </td>
      <td><input type="number" step="0.5" min="0" value="${row.cantidad}" data-id="${row.id}" data-field="cantidad" /></td>
      <td><input type="number" step="0.01" min="0" value="${row.tarifa}" data-id="${row.id}" data-field="tarifa" /></td>
      <td class="row-total" id="total-${row.id}">${formatMoney(totalParcial)}</td>
      <td><input type="text" value="${escapeAttr(row.observacion)}" placeholder="Nota opcional" data-id="${row.id}" data-field="observacion" /></td>
      <td class="text-right no-print">
        <button type="button" class="btn-delete-row" title="Eliminar fila" data-delete-id="${row.id}">
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polyline points="3 6 5 6 21 6"/><path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6"/><path d="M10 11v6"/><path d="M14 11v6"/></svg>
        </button>
      </td>
    `;
    tableBody.appendChild(tr);
  });

  // Eventos de edición en vivo
  tableBody.querySelectorAll('input, select').forEach(el => {
    el.addEventListener('input', handleCellChange);
    el.addEventListener('change', handleCellChange);
  });

  tableBody.querySelectorAll('[data-delete-id]').forEach(btn => {
    btn.addEventListener('click', () => deleteRow(btn.dataset.deleteId));
  });
}

function handleCellChange(e) {
  const id = e.target.dataset.id;
  const field = e.target.dataset.field;
  const row = rows.find(r => r.id === id);
  if (!row) return;

  if (field === 'cantidad' || field === 'tarifa') {
    row[field] = parseFloat(e.target.value) || 0;
  } else {
    row[field] = e.target.value;
  }

  const totalCell = document.getElementById(`total-${id}`);
  if (totalCell) {
    totalCell.textContent = formatMoney(row.cantidad * row.tarifa);
  }
  calculateTotals();
}

function calculateTotals() {
  let subtotal = 0;
  let totalUnits = 0;
  const uniqueWorkers = new Set();
  const conceptTotals = {};

  rows.forEach(r => {
    const partial = (Number(r.cantidad) || 0) * (Number(r.tarifa) || 0);
    subtotal += partial;
    totalUnits += Number(r.cantidad) || 0;

    const workerKey = (r.cedula || r.nombre || '').trim().toLowerCase();
    if (workerKey) uniqueWorkers.add(workerKey);

    conceptTotals[r.concepto] = (conceptTotals[r.concepto] || 0) + partial;
  });

  const percent = parseFloat(porcentajeCargasInput.value) || 0;
  const cargas = subtotal * (percent / 100);
  const grandTotal = subtotal + cargas;

  // Concepto con mayor incidencia
  let topConcept = '—';
  let maxVal = 0;
  Object.entries(conceptTotals).forEach(([concept, val]) => {
    if (val > maxVal) {
      maxVal = val;
      topConcept = concept;
    }
  });

  // Actualizar KPIs y resumen
  document.getElementById('kpiUniqueWorkers').textContent = uniqueWorkers.size;
  document.getElementById('kpiTotalRows').textContent = rows.length;
  document.getElementById('kpiTotalUnits').textContent = totalUnits.toLocaleString('es-VE', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  document.getElementById('kpiTopConcept').textContent = topConcept;

  document.getElementById('percentLabel').textContent = percent;
  document.getElementById('subtotalValue').textContent = formatMoney(subtotal);
  document.getElementById('cargasValue').textContent = formatMoney(cargas);
  document.getElementById('grandTotalValue').textContent = formatMoney(grandTotal);

  // Actualizar totales por fila si cambió la moneda
  rows.forEach(r => {
    const cell = document.getElementById(`total-${r.id}`);
    if (cell) cell.textContent = formatMoney((Number(r.cantidad) || 0) * (Number(r.tarifa) || 0));
  });
}

function loadSampleData() {
  document.getElementById('codigoExpediente').value = 'NOM-2026-012';
  document.getElementById('periodoDias').value = 15;
  document.getElementById('enteContratante').value = 'Dirección de Gestión de Personal';
  document.getElementById('ubicacion').value = 'Sede Principal - Área Operativa';
  document.getElementById('denominacion').value = 'Nómina Quincenal de Personal Técnico y Obrero';
  document.getElementById('contratista').value = 'Unidad de Nómina y Control';
  document.getElementById('observacionesGenerales').value = 'Horas extras diurnas y nocturnas autorizadas según reporte de supervisión.';

  rows = [
    createEmptyRow({ cedula: 'V-18452310', nombre: 'Carlos Mendoza', cargo: 'Maestro de Obra', concepto: 'Horas Normales', unidad: 'Horas', cantidad: 80, tarifa: 120, observacion: 'Turno diurno' }),
    createEmptyRow({ cedula: 'V-18452310', nombre: 'Carlos Mendoza', cargo: 'Maestro de Obra', concepto: 'Horas Extras Diurnas', unidad: 'Horas', cantidad: 8, tarifa: 180, observacion: 'Cierre de losa' }),
    createEmptyRow({ cedula: 'V-22671045', nombre: 'Ana Rodríguez', cargo: 'Supervisora', concepto: 'Horas Normales', unidad: 'Horas', cantidad: 80, tarifa: 135, observacion: 'Sin novedad' }),
    createEmptyRow({ cedula: 'V-25901234', nombre: 'Luis Pérez', cargo: 'Ayudante', concepto: 'Feriado / Descanso', unidad: 'Días', cantidad: 2, tarifa: 650, observacion: 'Guardia fin de semana' })
  ];

  renderTable();
  calculateTotals();
  showToast('Datos de ejemplo cargados correctamente.');
}

function clearAll() {
  if (!confirm('¿Desea limpiar todos los campos y filas actuales?')) return;
  document.getElementById('codigoExpediente').value = '';
  document.getElementById('enteContratante').value = '';
  document.getElementById('ubicacion').value = '';
  document.getElementById('denominacion').value = '';
  document.getElementById('contratista').value = '';
  document.getElementById('observacionesGenerales').value = '';
  rows = [createEmptyRow()];
  renderTable();
  calculateTotals();
  showToast('Formulario reiniciado.');
}

function exportCSV() {
  const headers = ['Cedula', 'Nombre', 'Cargo', 'Concepto', 'Unidad', 'Cantidad', 'Tarifa', 'Total', 'Observacion'];
  const lines = [headers.join(',')];

  rows.forEach(r => {
    const total = (Number(r.cantidad) || 0) * (Number(r.tarifa) || 0);
    const vals = [r.cedula, r.nombre, r.cargo, r.concepto, r.unidad, r.cantidad, r.tarifa, total.toFixed(2), r.observacion]
      .map(v => `"${String(v).replace(/"/g, '""')}"`);
    lines.push(vals.join(','));
  });

  const blob = new Blob([lines.join('\n')], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `gasto_personal_${document.getElementById('codigoExpediente').value || 'borrador'}.csv`;
  a.click();
  URL.revokeObjectURL(url);
  showToast('Archivo CSV exportado.');
}

function importCSV(e) {
  const file = e.target.files[0];
  if (!file) return;

  const reader = new FileReader();
  reader.onload = (event) => {
    const text = event.target.result;
    const lines = text.split(/\r?\n/).filter(l => l.trim());
    if (lines.length < 2) return showToast('El archivo CSV no contiene filas válidas.');

    const imported = [];
    for (let i = 1; i < lines.length; i++) {
      const cols = lines[i].split(',').map(c => c.replace(/^"|"$/g, '').trim());
      if (cols.length >= 2) {
        imported.push(createEmptyRow({
          cedula: cols[0] || '',
          nombre: cols[1] || '',
          cargo: cols[2] || '',
          concepto: CONCEPTOS.includes(cols[3]) ? cols[3] : CONCEPTOS[0],
          unidad: UNIDADES.includes(cols[4]) ? cols[4] : UNIDADES[0],
          cantidad: parseFloat(cols[5]) || 0,
          tarifa: parseFloat(cols[6]) || 0,
          observacion: cols[8] || ''
        }));
      }
    }

    if (imported.length) {
      rows = imported;
      renderTable();
      calculateTotals();
      showToast(`${imported.length} registros importados desde CSV.`);
    }
  };
  reader.readAsText(file);
  e.target.value = '';
}

// --- CONEXIÓN A GOOGLE SHEETS (API UNIFICADA - BaseDatos_Portal) ---

async function loadHistoryFromGoogleSheet() {
  if (!GOOGLE_SHEET_API_URL || GOOGLE_SHEET_API_URL.includes('TU_URL_DE_LA_API')) return;

  try {
    const url = `${GOOGLE_SHEET_API_URL}?modulo=gasto_personal&action=history`;
    const response = await fetch(url);
    const data = await response.json();
    if (data.ok && Array.isArray(data.records)) {
      historyRecords = data.records;
      localStorage.setItem(STORAGE_KEY, JSON.stringify(historyRecords));
      updateHistoryCount();
      if (historyModal.classList.contains('active')) {
        renderHistory();
      }
    }
  } catch (err) {
    console.warn('No se pudo conectar con BaseDatos_Portal, usando caché local:', err);
  }
}

async function saveRecord() {
  const codigo = document.getElementById('codigoExpediente').value.trim() || `NOM-${Date.now().toString().slice(-5)}`;
  const record = {
    id: Date.now(),
    savedAt: new Date().toLocaleString('es-VE'),
    codigo,
    fecha: document.getElementById('fechaRegistro').value,
    periodoDias: document.getElementById('periodoDias').value,
    moneda: monedaSelect.value,
    enteContratante: document.getElementById('enteContratante').value,
    ubicacion: document.getElementById('ubicacion').value,
    denominacion: document.getElementById('denominacion').value,
    contratista: document.getElementById('contratista').value,
    porcentajeCargas: porcentajeCargasInput.value,
    observaciones: document.getElementById('observacionesGenerales').value,
    totalDisplay: document.getElementById('grandTotalValue').textContent,
    rows: JSON.parse(JSON.stringify(rows))
  };

  historyRecords.unshift(record);
  localStorage.setItem(STORAGE_KEY, JSON.stringify(historyRecords));
  updateHistoryCount();

  if (!GOOGLE_SHEET_API_URL || GOOGLE_SHEET_API_URL.includes('TU_URL_DE_LA_API')) {
    showToast(`Expediente ${codigo} guardado localmente (falta URL de API).`);
    return;
  }

  try {
    showToast(`Sincronizando ${codigo} con BaseDatos_Portal...`);
    await fetch(GOOGLE_SHEET_API_URL, {
      method: 'POST',
      mode: 'no-cors',
      headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      body: JSON.stringify({
        modulo: 'gasto_personal',
        action: 'save',
        record
      })
    });
    showToast(`Expediente ${codigo} guardado en BaseDatos_Portal.`);
  } catch (err) {
    console.error('Error al guardar en Google Sheet:', err);
    showToast('Guardado localmente. Error al enviar a Google Sheet.');
  }
}

function loadHistoryFromStorage() {
  try {
    historyRecords = JSON.parse(localStorage.getItem(STORAGE_KEY)) || [];
  } catch {
    historyRecords = [];
  }
  updateHistoryCount();
}

function updateHistoryCount() {
  historyCount.textContent = historyRecords.length;
}

function renderHistory() {
  if (!historyRecords.length) {
    historyList.innerHTML = '<p style="color:#64748B; text-align:center; padding:20px;">No hay expedientes guardados todavía.</p>';
    return;
  }

  historyList.innerHTML = historyRecords.map(rec => `
    <div class="history-item">
      <div class="history-item-info">
        <strong>${escapeAttr(rec.codigo)} — ${escapeAttr(rec.denominacion || 'Sin denominación')}</strong>
        <span>${rec.savedAt} • ${rec.rows.length} líneas • Total: ${rec.totalDisplay}</span>
      </div>
      <div class="history-item-actions">
        <button type="button" class="btn btn-outline" onclick="loadRecord(${rec.id})">Cargar</button>
        <button type="button" class="btn btn-danger-outline" onclick="deleteRecord(${rec.id})">Eliminar</button>
      </div>
    </div>
  `).join('');
}

window.loadRecord = function(id) {
  const rec = historyRecords.find(r => String(r.id) === String(id));
  if (!rec) return;

  document.getElementById('codigoExpediente').value = rec.codigo || '';
  document.getElementById('fechaRegistro').value = rec.fecha || '';
  document.getElementById('periodoDias').value = rec.periodoDias || 15;
  monedaSelect.value = rec.moneda || 'Bs.';
  document.getElementById('enteContratante').value = rec.enteContratante || '';
  document.getElementById('ubicacion').value = rec.ubicacion || '';
  document.getElementById('denominacion').value = rec.denominacion || '';
  document.getElementById('contratista').value = rec.contratista || '';
  porcentajeCargasInput.value = rec.porcentajeCargas || 16;
  document.getElementById('observacionesGenerales').value = rec.observaciones || '';
  rows = JSON.parse(JSON.stringify(rec.rows || []));

  renderTable();
  calculateTotals();
  historyModal.classList.remove('active');
  showToast(`Expediente ${rec.codigo} cargado.`);
};

window.deleteRecord = async function(id) {
  if (!confirm('¿Eliminar este registro del historial?')) return;
  historyRecords = historyRecords.filter(r => String(r.id) !== String(id));
  localStorage.setItem(STORAGE_KEY, JSON.stringify(historyRecords));
  updateHistoryCount();
  renderHistory();

  if (GOOGLE_SHEET_API_URL && !GOOGLE_SHEET_API_URL.includes('TU_URL_DE_LA_API')) {
    try {
      await fetch(GOOGLE_SHEET_API_URL, {
        method: 'POST',
        mode: 'no-cors',
        headers: { 'Content-Type': 'text/plain;charset=utf-8' },
        body: JSON.stringify({
          modulo: 'gasto_personal',
          action: 'delete',
          id
        })
      });
      showToast('Registro eliminado de BaseDatos_Portal.');
    } catch (err) {
      console.error('Error al eliminar en Google Sheet:', err);
    }
  }
};

function escapeAttr(str) {
  return String(str || '').replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

function showToast(msg) {
  const container = document.getElementById('toastContainer');
  const toast = document.createElement('div');
  toast.className = 'toast';
  toast.textContent = msg;
  container.appendChild(toast);
  setTimeout(() => toast.remove(), 3000);
}
