(() => {
  'use strict';

  // URL de implementación Web App (/exec) de Google Apps Script
  const APPS_SCRIPT_URL = 'https://script.google.com/macros/s/AKfycbzOZAtibZuU1WVLK4IHsy4sVv3HNiQhe6o0rUHSCxvflGjOBtRLbWDWk9Zg0FwykZVb/exec';

  const UNIDADES_COVENIN = [
    'm²', 'm³', 'ml', 'kgf', 'ton', 'und', 'pza', 'pto', 'sg', 'gl', 'día', 'hr', 'ha'
  ];

  // Estado principal de la aplicación
  let partidas = [];
  let remoteBudgetsCache = [];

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

  function refreshSheetsConnectionIndicator(isOnline = true) {
    if (!els.sheetsStatusText) return;
    els.sheetsStatusText.textContent = isOnline ? 'Conectado a Google Sheets' : 'Sin conexión a Sheets';
    if (els.sheetsStatusDot) {
      els.sheetsStatusDot.style.backgroundColor = isOnline ? '#10b981' : '#ef4444';
    }
  }

  // Inicialización
  function init() {
    setTodayDates();
    bindEvents();
    addEmptyRow();
    fetchBudgetsFromGoogleSheets();
    recalculateTotals();
  }

  function setTodayDates() {
    const now = new Date();
    const options = { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric' };
    els.currentDate.textContent = now.toLocaleDateString('es-VE', options);
    els.fechaPresupuesto.value = now.toISOString().split('T')[0];
  }

  // Formateo numérico estándar venezolano
  function formatCurrency(amount) {
    const currency = els.moneda.value === 'USD' ? 'USD' : 'Bs.';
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
    return {
      id: crypto.randomUUID ? crypto.randomUUID() : `row_${Date.now()}_${Math.random()}`,
      codigo: data.codigo || '',
      descripcion: data.descripcion || '',
      unidad: data.unidad || 'm²',
      cantidad: data.cantidad !== undefined ? Number(data.cantidad) : 1,
      precio: data.precio !== undefined ? Number(data.precio) : 0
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
      unidad: source.unidad,
      cantidad: source.cantidad,
      precio: source.precio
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

  function renderTable() {
    const filterText = els.searchPartidas.value.trim().toLowerCase();
    els.tbody.innerHTML = '';

    partidas.forEach((item, index) => {
      if (
        filterText &&
        !item.codigo.toLowerCase().includes(filterText) &&
        !item.descripcion.toLowerCase().includes(filterText)
      ) {
        return;
      }

      const tr = document.createElement('tr');
      const parcial = (Number(item.cantidad) || 0) * (Number(item.precio) || 0);

      const unitOptions = UNIDADES_COVENIN.map(
        (u) => `<option value="${u}" ${item.unidad === u ? 'selected' : ''}>${u}</option>`
      ).join('');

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
          <select class="cell-input" data-field="unidad" data-index="${index}">
            ${unitOptions}
          </select>
        </td>
        <td>
          <input type="number" step="0.01" min="0" class="cell-input cell-mono text-right"
            data-field="cantidad" data-index="${index}" value="${item.cantidad}" />
        </td>
        <td>
          <input type="number" step="0.01" min="0" class="cell-input cell-mono text-right"
            data-field="precio" data-index="${index}" value="${item.precio}" />
        </td>
        <td class="text-right">
          <span class="cell-total-value" id="row-total-${index}">${formatCurrency(parcial)}</span>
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

    els.statTotalItems.textContent = partidas.length;
    els.statTotalQty.textContent = formatNumber(totalQty);
    els.statTopItem.textContent = maxItemLabel;

    els.summarySubtotal.textContent = formatCurrency(subtotal);
    els.summaryIvaRate.textContent = ivaRate;
    els.summaryIva.textContent = formatCurrency(ivaAmount);
    els.summaryGrandTotal.textContent = formatCurrency(grandTotal);
  }

  function markAsDraft() {
    els.statusBadge.textContent = 'Borrador Activo';
    els.statusBadge.classList.remove('saved');
  }

  function markAsSaved() {
    els.statusBadge.textContent = 'Registrado en SIGAC';
    els.statusBadge.classList.add('saved');
  }

  // Formateo automático de RIF venezolano (J-12345678-9)
  function handleRifMask(e) {
    let raw = e.target.value.toUpperCase().replace(/[^JVEGP0-9]/g, '');
    if (!raw) {
      e.target.value = '';
      return;
    }
    const letter = /^[JVEGP]/.test(raw) ? raw[0] : 'J';
    const digits = raw.replace(/[^0-9]/g, '').slice(0, 9);

    if (digits.length <= 8) {
      e.target.value = `${letter}-${digits}`;
    } else {
      e.target.value = `${letter}-${digits.slice(0, 8)}-${digits.slice(8, 9)}`;
    }
  }

  // Validación del formulario
  function validateForm() {
    const requiredFields = [
      els.codigoObra,
      els.fechaPresupuesto,
      els.plazoEjecucion,
      els.enteContratante,
      els.ubicacionObra,
      els.objetoObra,
      els.empresaContratista,
      els.rifContratista
    ];

    let valid = true;
    requiredFields.forEach((field) => {
      if (!field.value.trim()) {
        field.classList.add('input-error');
        valid = false;
      } else {
        field.classList.remove('input-error');
      }
    });

    const hasValidPartida = partidas.some(
      (p) => p.descripcion.trim() !== '' && Number(p.cantidad) > 0 && Number(p.precio) > 0
    );

    if (!hasValidPartida) {
      showToast('Debe registrar al menos una partida con descripción, cantidad y precio mayor a cero.', 'error');
      return false;
    }

    if (!valid) {
      showToast('Complete los campos obligatorios marcados en rojo antes de guardar.', 'error');
      return false;
    }

    return true;
  }

  // Guardado directo en Google Sheets
  async function syncBudgetToGoogleSheets(record) {
    const targetUrl = getActiveScriptUrl();
    if (!targetUrl) {
      showToast('Falta definir APPS_SCRIPT_URL en app.js.', 'error');
      return false;
    }

    const originalText = els.btnSaveBudget.textContent;
    els.btnSaveBudget.disabled = true;
    els.btnSaveBudget.textContent = 'GUARDANDO EN GOOGLE SHEETS...';

    try {
      const response = await fetch(targetUrl, {
        method: 'POST',
        headers: { 'Content-Type': 'text/plain;charset=utf-8' },
        body: JSON.stringify({ action: 'save', record })
      });

      const data = await response.json();
      if (data && data.ok) {
        refreshSheetsConnectionIndicator(true);
        showToast(`Presupuesto ${record.id} guardado en Google Sheets.`, 'success');
        return true;
      } else {
        showToast(`Error al guardar en Sheets: ${(data && data.error) || 'respuesta inválida'}`, 'error');
        return false;
      }
    } catch (error) {
      refreshSheetsConnectionIndicator(false);
      showToast('Error de conexión con Google Sheets al guardar.', 'error');
      return false;
    } finally {
      els.btnSaveBudget.disabled = false;
      els.btnSaveBudget.textContent = originalText;
    }
  }

  async function saveBudgetToStorage() {
    if (!validateForm()) return;

    const subtotal = partidas.reduce((acc, p) => acc + (Number(p.cantidad) || 0) * (Number(p.precio) || 0), 0);
    const ivaRate = parseFloat(els.porcentajeIva.value) || 0;
    const grandTotal = subtotal * (1 + ivaRate / 100);

    const record = {
      id: els.codigoObra.value.trim(),
      savedAt: new Date().toISOString(),
      meta: {
        codigoObra: els.codigoObra.value.trim(),
        fechaPresupuesto: els.fechaPresupuesto.value,
        plazoEjecucion: els.plazoEjecucion.value,
        moneda: els.moneda.value,
        enteContratante: els.enteContratante.value.trim(),
        ubicacionObra: els.ubicacionObra.value.trim(),
        objetoObra: els.objetoObra.value.trim(),
        empresaContratista: els.empresaContratista.value.trim(),
        rifContratista: els.rifContratista.value.trim(),
        porcentajeIva: ivaRate,
        observaciones: els.observaciones.value.trim()
      },
      partidas: JSON.parse(JSON.stringify(partidas)),
      grandTotal
    };

    const ok = await syncBudgetToGoogleSheets(record);
    if (ok) {
      markAsSaved();
      await fetchBudgetsFromGoogleSheets();
    }
  }

  // Consulta de Historial desde Google Sheets
  async function fetchBudgetsFromGoogleSheets() {
    const targetUrl = getActiveScriptUrl();
    if (!targetUrl) return [];

    try {
      const response = await fetch(`${targetUrl}?action=getHistory&t=${Date.now()}`, {
        method: 'GET'
      });
      const result = await response.json();

      if (result && result.ok && Array.isArray(result.data)) {
        remoteBudgetsCache = result.data;
        updateSavedCounter();
        refreshSheetsConnectionIndicator(true);
        return remoteBudgetsCache;
      } else {
        throw new Error((result && result.error) || 'Respuesta inválida de Google Sheets');
      }
    } catch (error) {
      refreshSheetsConnectionIndicator(false);
      showToast('No se pudo cargar el historial desde Google Sheets.', 'error');
      return [];
    }
  }

  function updateSavedCounter() {
    els.savedCount.textContent = remoteBudgetsCache.length;
  }

  async function renderHistoryModal() {
    els.historyListContainer.innerHTML =
      '<p style="color:#64748b; text-align:center; padding:24px 0;">Consultando presupuestos en Google Sheets...</p>';

    const list = await fetchBudgetsFromGoogleSheets();

    if (list.length === 0) {
      els.historyListContainer.innerHTML =
        '<p style="color:#64748b; text-align:center; padding:24px 0;">No existen presupuestos registrados en Google Sheets.</p>';
      return;
    }

    els.historyListContainer.innerHTML = list
      .map((item, idx) => {
        const meta = item.meta || {};
        const currency = meta.moneda === 'USD' ? 'USD' : 'Bs.';
        const formattedTotal = Number(item.grandTotal || 0).toLocaleString('es-VE', {
          minimumFractionDigits: 2,
          maximumFractionDigits: 2
        });
        const objetoTexto = meta.objetoObra || '';
        const objetoCorto = objetoTexto.slice(0, 95);
        const cantPartidas = Array.isArray(item.partidas) ? item.partidas.length : 0;

        return `
          <div class="history-item">
            <div class="history-meta">
              <h4>${escapeHtml(meta.codigoObra)} — ${escapeHtml(meta.empresaContratista)}</h4>
              <p>${escapeHtml(objetoCorto)}${objetoTexto.length > 95 ? '...' : ''}</p>
              <p><strong>Monto Total:</strong> ${currency} ${formattedTotal} • <strong>Partidas:</strong> ${cantPartidas}</p>
            </div>
            <div class="history-actions">
              <button type="button" class="btn btn-primary" data-history-load="${idx}">Cargar</button>
              <button type="button" class="btn btn-danger-ghost" data-history-delete="${escapeHtml(meta.codigoObra)}">Eliminar</button>
            </div>
          </div>
        `;
      })
      .join('');
  }

  function loadBudgetFromHistory(index) {
    const record = remoteBudgetsCache[index];
    if (!record) return;

    const meta = record.meta || {};
    els.codigoObra.value = meta.codigoObra || '';
    els.fechaPresupuesto.value = meta.fechaPresupuesto || '';
    els.plazoEjecucion.value = meta.plazoEjecucion || '';
    els.moneda.value = meta.moneda || 'Bs.';
    els.enteContratante.value = meta.enteContratante || '';
    els.ubicacionObra.value = meta.ubicacionObra || '';
    els.objetoObra.value = meta.objetoObra || '';
    els.empresaContratista.value = meta.empresaContratista || '';
    els.rifContratista.value = meta.rifContratista || '';
    els.porcentajeIva.value = meta.porcentajeIva ?? 16;
    els.observaciones.value = meta.observaciones || '';

    partidas = Array.isArray(record.partidas) && record.partidas.length > 0
      ? record.partidas.map((p) => createPartidaObject(p))
      : [createPartidaObject()];

    renderTable();
    recalculateTotals();
    markAsSaved();
    els.historyModal.classList.remove('open');
    showToast(`Expediente ${meta.codigoObra} cargado desde Google Sheets.`, 'success');
  }

  async function deleteBudgetFromGoogleSheets(codigoObra) {
    const targetUrl = getActiveScriptUrl();
    if (!targetUrl || !codigoObra) return;

    els.historyListContainer.innerHTML =
      `<p style="color:#64748b; text-align:center; padding:24px 0;">Eliminando expediente ${escapeHtml(codigoObra)} de Google Sheets...</p>`;

    try {
      const response = await fetch(targetUrl, {
        method: 'POST',
        headers: { 'Content-Type': 'text/plain;charset=utf-8' },
        body: JSON.stringify({ action: 'delete', codigoObra })
      });
      const data = await response.json();

      if (data && data.ok) {
        showToast(`Expediente ${codigoObra} eliminado de Google Sheets.`, 'success');
      } else {
        showToast(`No se pudo eliminar: ${(data && data.error) || 'error desconocido'}`, 'error');
      }
    } catch (error) {
      showToast('Error de conexión al intentar eliminar en Google Sheets.', 'error');
    }

    await renderHistoryModal();
  }

  function loadSampleProject() {
    els.codigoObra.value = 'OBR-2026-014';
    els.plazoEjecucion.value = '60';
    els.moneda.value = 'Bs.';
    els.enteContratante.value = 'Alcaldía Bolivariana • Dirección de Ingeniería y Obras Públicas';
    els.ubicacionObra.value = 'Av. Principal Los Puertos de Altagracia, Parroquia Altagracia';
    els.objetoObra.value =
      'Rehabilitación de carpeta asfáltica, bacheo mecanizado y demarcación vial en tramo urbano principal.';
    els.empresaContratista.value = 'Constructora Vial del Zulia, C.A.';
    els.rifContratista.value = 'J-40892314-5';
    els.porcentajeIva.value = '16';
    els.observaciones.value =
      'Precios unitarios formulados según tabulador referencial vigente. Sujeto a inspección y medición en sitio.';

    partidas = [
      createPartidaObject({
        codigo: 'E-311.110.110',
        descripcion: 'Demolición de pavimentos de concreto asfáltico con equipo liviano (compresor), incluye bote hasta 5 km.',
        unidad: 'm³',
        cantidad: 85.5,
        precio: 1450.0
      }),
      createPartidaObject({
        codigo: 'C-121.300.101',
        descripcion: 'Suministro, transporte y colocación de mezcla asfáltica en caliente tipo IV para bacheo mecanizado.',
        unidad: 'ton',
        cantidad: 210.0,
        precio: 4850.0
      }),
      createPartidaObject({
        codigo: 'C-120.100.050',
        descripcion: 'Riego de adherencia con emulsión asfáltica catiónica de rotura rápida (RC-250).',
        unidad: 'm²',
        cantidad: 1850.0,
        precio: 95.5
      }),
      createPartidaObject({
        codigo: 'C-200.410.012',
        descripcion: 'Demarcación vial continua y discontinua con pintura de tráfico acrílica reflectorizada (ancho 12 cm).',
        unidad: 'ml',
        cantidad: 1240.0,
        precio: 140.0
      })
    ];

    renderTable();
    recalculateTotals();
    markAsDraft();
    showToast('Obra de ejemplo cargada para pruebas.', 'success');
  }

  function exportToCsv() {
    const headers = ['Item', 'Codigo_COVENIN', 'Descripcion', 'Unidad', 'Cantidad', 'Precio_Unitario', 'Total_Parcial'];
    const rows = partidas.map((p, i) => {
      const total = (Number(p.cantidad) || 0) * (Number(p.precio) || 0);
      return [
        i + 1,
        `"${(p.codigo || '').replace(/"/g, '""')}"`,
        `"${(p.descripcion || '').replace(/"/g, '""')}"`,
        `"${p.unidad}"`,
        Number(p.cantidad) || 0,
        Number(p.precio) || 0,
        total.toFixed(2)
      ].join(';');
    });

    const csvContent = '\uFEFF' + [headers.join(';'), ...rows].join('\n');
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    const filename = `${els.codigoObra.value.trim() || 'Presupuesto_SIGAC'}.csv`;

    link.href = url;
    link.setAttribute('download', filename);
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
    showToast(`Archivo ${filename} descargado.`);
  }

  function handleCsvImport(e) {
    const file = e.target.files[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = (event) => {
      const text = event.target.result;
      const lines = text.split(/\r?\n/).filter((l) => l.trim() !== '');
      if (lines.length < 2) {
        showToast('El archivo CSV no contiene filas de datos válidas.', 'error');
        return;
      }

      const separator = lines[0].includes(';') ? ';' : ',';
      const imported = [];

      for (let i = 1; i < lines.length; i++) {
        const cols = lines[i].split(separator).map((c) => c.replace(/^"|"$/g, '').trim());
        const offset = cols.length >= 6 ? 1 : 0;
        const codigo = cols[offset] || '';
        const descripcion = cols[offset + 1] || '';
        const unidad = UNIDADES_COVENIN.includes(cols[offset + 2]) ? cols[offset + 2] : 'und';
        const cantidad = parseFloat((cols[offset + 3] || '0').replace(',', '.')) || 0;
        const precio = parseFloat((cols[offset + 4] || '0').replace(',', '.')) || 0;

        if (codigo || descripcion) {
          imported.push(createPartidaObject({ codigo, descripcion, unidad, cantidad, precio }));
        }
      }

      if (imported.length > 0) {
        partidas = imported;
        renderTable();
        recalculateTotals();
        markAsDraft();
        showToast(`${imported.length} partidas importadas desde CSV.`, 'success');
      } else {
        showToast('No se pudieron interpretar partidas válidas en el CSV.', 'error');
      }
      els.csvFileInput.value = '';
    };
    reader.readAsText(file, 'UTF-8');
  }

  function clearAllForm() {
    document.getElementById('project-meta-form').reset();
    els.observaciones.value = '';
    els.porcentajeIva.value = '16';
    setTodayDates();
    partidas = [createPartidaObject()];
    renderTable();
    recalculateTotals();
    markAsDraft();
    showToast('Formulario reiniciado.');
  }

  function bindEvents() {
    document.getElementById('btn-add-row').addEventListener('click', () => addEmptyRow());
    document.getElementById('btn-add-row-bottom').addEventListener('click', () => addEmptyRow());
    document.getElementById('btn-load-sample').addEventListener('click', loadSampleProject);
    document.getElementById('btn-export-csv').addEventListener('click', exportToCsv);
    document.getElementById('btn-import-csv').addEventListener('click', () => els.csvFileInput.click());
    els.csvFileInput.addEventListener('change', handleCsvImport);
    document.getElementById('btn-print').addEventListener('click', () => window.print());
    document.getElementById('btn-clear-form').addEventListener('click', clearAllForm);
    els.btnSaveBudget.addEventListener('click', saveBudgetToStorage);

    els.rifContratista.addEventListener('input', handleRifMask);
    els.moneda.addEventListener('change', () => {
      renderTable();
      recalculateTotals();
    });
    els.porcentajeIva.addEventListener('input', recalculateTotals);
    els.searchPartidas.addEventListener('input', renderTable);

    els.tbody.addEventListener('input', (e) => {
      const target = e.target;
      const index = Number(target.dataset.index);
      const field = target.dataset.field;
      if (Number.isNaN(index) || !field || !partidas[index]) return;

      partidas[index][field] = target.value;
      recalculateTotals();
      markAsDraft();
    });

    els.tbody.addEventListener('change', (e) => {
      const target = e.target;
      const index = Number(target.dataset.index);
      const field = target.dataset.field;
      if (Number.isNaN(index) || !field || !partidas[index]) return;

      partidas[index][field] = target.value;
      recalculateTotals();
    });

    els.tbody.addEventListener('click', (e) => {
      const btn = e.target.closest('button[data-action]');
      if (!btn) return;
      const index = Number(btn.dataset.index);
      const action = btn.dataset.action;

      if (action === 'duplicate') duplicateRow(index);
      if (action === 'delete') removeRow(index);
    });

    document.getElementById('btn-open-history').addEventListener('click', () => {
      els.historyModal.classList.add('open');
      renderHistoryModal();
    });

    document.getElementById('btn-close-history').addEventListener('click', () => {
      els.historyModal.classList.remove('open');
    });

    els.historyModal.addEventListener('click', (e) => {
      if (e.target === els.historyModal) {
        els.historyModal.classList.remove('open');
      }
    });

    els.historyListContainer.addEventListener('click', (e) => {
      const loadBtn = e.target.closest('[data-history-load]');
      const delBtn = e.target.closest('[data-history-delete]');
      if (loadBtn) loadBudgetFromHistory(Number(loadBtn.dataset.historyLoad));
      if (delBtn) deleteBudgetFromGoogleSheets(delBtn.dataset.historyDelete);
    });
  }

  document.addEventListener('DOMContentLoaded', init);
})();
