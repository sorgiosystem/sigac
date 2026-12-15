(() => {
  'use strict';

  // URL de implementación Web App (/exec) de Google Apps Script
  const APPS_SCRIPT_URL = 'https://script.google.com/macros/s/AKfycbzjUCHqFCP7RqiNEm1rbfOXoaFjw1m-Ffg1eolTIl8TMC33H8Wmq6GY4pF8wFsvhqo/exec';

  const UNIDADES_COVENIN = [
    'm²', 'm³', 'ml', 'kgf', 'ton', 'und', 'pza', 'pto', 'sg', 'gl', 'día', 'hr', 'ha'
  ];

  const TIPOS_PARTIDA = [
    'Ejecución', 'Suministro', 'Servicio', 'Inspección', 'Otro'
  ];

  const ESTADOS_PARTIDA = [
    'Pendiente', 'En ejecución', 'Ejecutada', 'Suspendida', 'Cancelada'
  ];

  // Estado principal de la aplicación
  let partidas = [];
  let historyRecords = [];
  let isLoadingHistory = false;

  // Referencias del DOM
  const els = {
    currentDate: document.getElementById('current-date'),
    savedCount: document.getElementById('saved-count'),
    statusBadge: document.getElementById('budget-status-badge'),
    sheetsStatusDot: document.getElementById('sheets-status-dot'),
    sheetsStatusText: document.getElementById('sheets-status-text'),
    codigoObra: document.getElementById('codigo-obra'),
    fechaPresupuesto: document.getElementById('fecha-presupuesto'),
    plazoEjecucion: document.getElementById('plazo-ejecucion'),
    moneda: document.getElementById('moneda'),
    enteContratante: document.getElementById('ente-contratante'),
    ubicacionObra: document.getElementById('ubicacion-obra'),
    objetoObra: document.getElementById('objeto-obra'),
    empresaContratista: document.getElementById('empresa-contratista'),
    rifContratista: document.getElementById('rif-contratista'),
    porcentajeIva: document.getElementById('porcentaje-iva'),
    observaciones: document.getElementById('observaciones-tecnicas'),
    searchPartidas: document.getElementById('search-partidas'),
    tbody: document.getElementById('partidas-tbody'),
    statTotalItems: document.getElementById('stat-total-items'),
    statTotalQty: document.getElementById('stat-total-qty'),
    statTopItem: document.getElementById('stat-top-item'),
    summarySubtotal: document.getElementById('summary-subtotal'),
    summaryIvaRate: document.getElementById('summary-iva-rate'),
    summaryIva: document.getElementById('summary-iva'),
    summaryGrandTotal: document.getElementById('summary-grand-total'),
    historyModal: document.getElementById('history-modal'),
    historyListContainer: document.getElementById('history-list-container'),
    csvFileInput: document.getElementById('csv-file-input'),
    toastContainer: document.getElementById('toast-container'),
    btnSaveBudget: document.getElementById('btn-save-budget')
  };

  function getActiveScriptUrl() {
    const url = (APPS_SCRIPT_URL || '').trim();
    if (!url || url.startsWith('PEGA_AQUI')) return '';
    return url;
  }

  function refreshSheetsConnectionIndicator(online = true, customText = '') {
    if (!els.sheetsStatusText) return;
    els.sheetsStatusText.textContent = customText || (online ? 'Sistema en línea' : 'Sin conexión a Sheets');
    if (els.sheetsStatusDot) {
      els.sheetsStatusDot.style.backgroundColor = online ? '#10b981' : '#ef4444';
    }
  }

  function parseNumericValue(val, fallback = 0) {
    if (typeof val === 'number') return Number.isFinite(val) ? val : fallback;
    if (val === '' || val === null || val === undefined) return fallback;
    const cleaned = String(val).trim().replace(/\s+/g, '');
    const normalized = cleaned.includes(',') && !cleaned.includes('.')
      ? cleaned.replace(',', '.')
      : cleaned.replace(/,/g, '');
    const parsed = Number(normalized);
    return Number.isFinite(parsed) ? parsed : fallback;
  }

  // Inicialización
  function init() {
    setTodayDates();
    bindEvents();
    addEmptyRow();
    updateSavedCounter();
    refreshSheetsConnectionIndicator();
    recalculateTotals();
    fetchBudgetsFromGoogleSheets({ silent: true });
  }

  function setTodayDates() {
    const now = new Date();
    const options = { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric' };
    els.currentDate.textContent = now.toLocaleDateString('es-VE', options);
    els.fechaPresupuesto.value = now.toISOString().split('T')[0];
  }

  // Formateo numérico estándar venezolano
  function formatCurrency(amount, currencyOverride = null) {
    const currency = currencyOverride || (els.moneda.value === 'USD' ? 'USD' : 'Bs.');
    const formatted = Number(amount || 0).toLocaleString('es-VE', {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2
    });
    return `${currency} ${formatted}`;
  }

  function formatNumber(num) {
    return Number(num || 0).toLocaleString('es-VE', {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2
    });
  }

  function formatDateLabel(isoOrDate) {
    if (!isoOrDate) return '';
    const d = new Date(isoOrDate);
    if (isNaN(d.getTime())) return String(isoOrDate);
    return d.toLocaleString('es-VE', {
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit'
    });
  }

  function showToast(message, type = 'info') {
    const toast = document.createElement('div');
    toast.className = `toast ${type}`;
    toast.textContent = message;
    els.toastContainer.appendChild(toast);
    setTimeout(() => {
      toast.remove();
    }, 3600);
  }

  // Gestión de filas de partidas
  function createPartidaObject(data = {}) {
    const rawUnit = String(data.unidad || data.Unidad || 'm²').trim();
    const matchedUnit = UNIDADES_COVENIN.find((u) => u.toLowerCase() === rawUnit.toLowerCase());
    const cantRaw = data.cantidad !== undefined ? data.cantidad : data.Cantidad;
    const vecesRaw =
      data.veces_periodo !== undefined
        ? data.veces_periodo
        : data.Veces_Periodo !== undefined
          ? data.Veces_Periodo
          : data.vecesPeriodo;
    const precRaw = data.precio !== undefined ? data.precio : data.Precio_Unitario;

    const rawTipo = String(data.tipo || data.Tipo || '').trim();
    const matchedTipo = TIPOS_PARTIDA.find((t) => t.toLowerCase() === rawTipo.toLowerCase());

    const rawEstado = String(data.estado || data.Estado || 'Pendiente').trim();
    const matchedEstado = ESTADOS_PARTIDA.find((e) => e.toLowerCase() === rawEstado.toLowerCase());

    const rawObs =
      data.observacion !== undefined
        ? data.observacion
        : data.Observacion !== undefined
          ? data.Observacion
          : data.Observación;

    return {
      id: crypto.randomUUID ? crypto.randomUUID() : `row_${Date.now()}_${Math.random()}`,
      codigo: String(data.codigo || data.Codigo_COVENIN || '').trim(),
      descripcion: String(data.descripcion || data.Descripcion || '').trim(),
      tipo: matchedTipo || rawTipo || 'Ejecución',
      unidad: matchedUnit || rawUnit || 'm²',
      cantidad: cantRaw !== undefined && cantRaw !== '' ? parseNumericValue(cantRaw, 0) : 1,
      veces_periodo: vecesRaw !== undefined && vecesRaw !== '' ? parseNumericValue(vecesRaw, 1) : 1,
      precio: precRaw !== undefined && precRaw !== '' ? parseNumericValue(precRaw, 0) : 0,
      estado: matchedEstado || rawEstado || 'Pendiente',
      observacion: String(rawObs || '').trim()
    };
  }

  function addEmptyRow(data = {}) {
    partidas.push(createPartidaObject(data));
    renderTable();
    recalculateTotals();
    markAsDraft();
  }

  function duplicateRow(index) {
    const source = partidas[index];
    if (!source) return;
    const copy = createPartidaObject({
      codigo: source.codigo,
      descripcion: source.descripcion,
      tipo: source.tipo,
      unidad: source.unidad,
      cantidad: source.cantidad,
      veces_periodo: source.veces_periodo,
      precio: source.precio,
      estado: source.estado,
      observacion: source.observacion
    });
    partidas.splice(index + 1, 0, copy);
    renderTable();
    recalculateTotals();
    markAsDraft();
    showToast('Partida duplicada correctamente.');
  }

  function removeRow(index) {
    if (partidas.length === 1) {
      partidas[0] = createPartidaObject();
    } else {
      partidas.splice(index, 1);
    }
    renderTable();
    recalculateTotals();
    markAsDraft();
  }

  function buildSelectOptions(optionsList, currentValue) {
    const baseOptions = optionsList
      .map((opt) => `<option value="${escapeHtml(opt)}" ${currentValue === opt ? 'selected' : ''}>${escapeHtml(opt)}</option>`)
      .join('');
    const hasCustom = currentValue && !optionsList.includes(currentValue);
    return hasCustom
      ? `<option value="${escapeHtml(currentValue)}" selected>${escapeHtml(currentValue)}</option>${baseOptions}`
      : baseOptions;
  }

  function renderTable() {
    const filterText = els.searchPartidas.value.trim().toLowerCase();
    els.tbody.innerHTML = '';

    partidas.forEach((item, index) => {
      if (
        filterText &&
        !item.codigo.toLowerCase().includes(filterText) &&
        !item.descripcion.toLowerCase().includes(filterText) &&
        !String(item.tipo || '').toLowerCase().includes(filterText) &&
        !String(item.estado || '').toLowerCase().includes(filterText) &&
        !String(item.observacion || '').toLowerCase().includes(filterText)
      ) {
        return;
      }

      const tr = document.createElement('tr');
      const parcial = (Number(item.cantidad) || 0) * (Number(item.precio) || 0);
      const tipoOptions = buildSelectOptions(TIPOS_PARTIDA, item.tipo);
      const unitOptions = buildSelectOptions(UNIDADES_COVENIN, item.unidad);
      const estadoOptions = buildSelectOptions(ESTADOS_PARTIDA, item.estado);

      tr.innerHTML = `
        <td class="text-center">
          <span class="item-number-badge">${String(index + 1).padStart(2, '0')}</span>
        </td>
        <td>
          <input type="text" class="cell-input cell-mono" data-field="codigo" data-index="${index}"
            value="${escapeHtml(item.codigo)}" placeholder="C-000-000" />
        </td>
        <td>
          <input type="text" class="cell-input" data-field="descripcion" data-index="${index}"
            value="${escapeHtml(item.descripcion)}" placeholder="Descripción técnica de la partida..." />
        </td>
        <td>
          <select class="cell-input" data-field="tipo" data-index="${index}">
            ${tipoOptions}
          </select>
        </td>
        <td>
          <select class="cell-input" data-field="unidad" data-index="${index}">
            ${unitOptions}
          </select>
        </td>
        <td>
          <input type="number" step="0.01" min="0" class="cell-input cell-mono text-right"
            data-field="cantidad" data-index="${index}" value="${item.cantidad}" />
        </td>
        <td>
          <input type="number" step="1" min="0" class="cell-input cell-mono text-right"
            data-field="veces_periodo" data-index="${index}" value="${item.veces_periodo}" />
        </td>
        <td>
          <input type="number" step="0.01" min="0" class="cell-input cell-mono text-right"
            data-field="precio" data-index="${index}" value="${item.precio}" />
        </td>
        <td class="text-right">
          <span class="cell-total-value" id="row-total-${index}">${formatCurrency(parcial)}</span>
        </td>
        <td>
          <select class="cell-input" data-field="estado" data-index="${index}">
            ${estadoOptions}
          </select>
        </td>
        <td>
          <input type="text" class="cell-input" data-field="observacion" data-index="${index}"
            value="${escapeHtml(item.observacion)}" placeholder="Observación..." />
        </td>
        <td class="text-center no-print">
          <div class="row-action-group">
            <button type="button" class="icon-btn" data-action="duplicate" data-index="${index}" title="Duplicar partida">⧉</button>
            <button type="button" class="icon-btn delete" data-action="delete" data-index="${index}" title="Eliminar partida">✕</button>
          </div>
        </td>
      `;

      els.tbody.appendChild(tr);
    });
  }

  function escapeHtml(text) {
    return String(text || '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  // Cálculo en tiempo real
  function recalculateTotals() {
    let subtotal = 0;
    let totalQty = 0;
    let maxItemAmount = 0;
    let maxItemLabel = '—';

    partidas.forEach((item, index) => {
      const qty = parseFloat(item.cantidad) || 0;
      const price = parseFloat(item.precio) || 0;
      const rowTotal = qty * price;

      subtotal += rowTotal;
      totalQty += qty;

      if (rowTotal > maxItemAmount) {
        maxItemAmount = rowTotal;
        maxItemLabel = item.codigo ? `${item.codigo} (${formatCurrency(rowTotal)})` : `Partida #${index + 1}`;
      }

      const rowTotalEl = document.getElementById(`row-total-${index}`);
      if (rowTotalEl) {
        rowTotalEl.textContent = formatCurrency(rowTotal);
      }
    });

    const ivaRate = Math.max(0, parseFloat(els.porcentajeIva.value) || 0);
    const ivaAmount = subtotal * (ivaRate / 100);
    const grandTotal = subtotal + ivaAmount;

  document.addEventListener('DOMContentLoaded', init);
})();
