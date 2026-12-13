(() => {
  'use strict';

  const STORAGE_KEY = 'sigac_presupuestos_guardados_v1';
  const SCRIPT_URL_KEY = 'sigac_apps_script_url_v1';

  // URL base opcional; si configuras una nueva desde la interfaz, se prioriza automáticamente
  const DEFAULT_APPS_SCRIPT_URL = 'https://script.google.com/macros/s/AKfycbzOZAtibZuU1WVLK4IHsy4sVv3HNiQhe6o0rUHSCxvflGjOBtRLbWDWk9Zg0FwykZVb/exec';

  const UNIDADES_COVENIN = [
    'm²', 'm³', 'ml', 'kgf', 'ton', 'und', 'pza', 'pto', 'sg', 'gl', 'día', 'hr', 'ha'
  ];

  // Estado principal de la aplicación
  let partidas = [];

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
    sheetsConfigModal: document.getElementById('sheets-config-modal'),
    inputAppsScriptUrl: document.getElementById('input-apps-script-url'),
    csvFileInput: document.getElementById('csv-file-input'),
    toastContainer: document.getElementById('toast-container'),
    btnSaveBudget: document.getElementById('btn-save-budget')
  };

  // Obtiene siempre la URL activa más reciente (prioriza la guardada en el navegador)
  function getActiveScriptUrl() {
    const savedUrl = (localStorage.getItem(SCRIPT_URL_KEY) || '').trim();
    if (savedUrl) return savedUrl;

    const fallbackUrl = (DEFAULT_APPS_SCRIPT_URL || '').trim();
    if (fallbackUrl && !fallbackUrl.startsWith('PEGA_AQUI')) {
      return fallbackUrl;
    }
    return '';
  }

  function refreshSheetsConnectionIndicator() {
    const activeUrl = getActiveScriptUrl();
    if (!els.sheetsStatusText) return;

    if (activeUrl) {
      els.sheetsStatusText.textContent = 'Sistema en línea • Google Sheets: Conectado';
      if (els.sheetsStatusDot) els.sheetsStatusDot.style.backgroundColor = '#10b981';
    } else {
      els.sheetsStatusText.textContent = 'Sistema en línea • Google Sheets: Pendiente de configurar URL';
      if (els.sheetsStatusDot) els.sheetsStatusDot.style.backgroundColor = '#f59e0b';
    }
  }

  function openSheetsConfigModal() {
    if (!els.sheetsConfigModal || !els.inputAppsScriptUrl) return;
    els.inputAppsScriptUrl.value = getActiveScriptUrl();
    els.sheetsConfigModal.classList.add('open');
    els.inputAppsScriptUrl.focus();
  }

  function saveSheetsUrlFromModal() {
    if (!els.inputAppsScriptUrl) return;
    const cleanUrl = els.inputAppsScriptUrl.value.trim();

    if (!cleanUrl) {
      localStorage.removeItem(SCRIPT_URL_KEY);
      refreshSheetsConnectionIndicator();
      els.sheetsConfigModal.classList.remove('open');
      showToast('URL de Google Sheets limpiada.');
      return;
    }

    if (!/^https:\/\/script\.google\.com\/macros\/s\/.+\/exec$/i.test(cleanUrl)) {
      showToast('Verifique que la URL termine en /exec y provenga de Google Apps Script.', 'error');
      return;
    }

    localStorage.setItem(SCRIPT_URL_KEY, cleanUrl);
    refreshSheetsConnectionIndicator();
    els.sheetsConfigModal.classList.remove('open');
    showToast('Nueva implementación de Google Sheets vinculada correctamente.', 'success');
  }

  // Inicialización
  function init() {
    setTodayDates();
    bindEvents();
    addEmptyRow();
    updateSavedCounter();
    refreshSheetsConnectionIndicator();
    recalculateTotals();
  }

  function formatLocalDateISO(date = new Date()) {
    const year = date.getFullYear();
    const month = String(date.getMonth() + 1).padStart(2, '0');
    const day = String(date.getDate()).padStart(2, '0');
    return `${year}-${month}-${day}`;
  }

  function formatShortDateVE(date = new Date()) {
    return date.toLocaleDateString('es-VE', {
      day: '2-digit',
      month: '2-digit',
      year: 'numeric'
    });
  }

  function setTodayDates() {
    const now = new Date();
    if (els.currentDate) {
      els.currentDate.textContent = formatShortDateVE(now);
    }
    if (els.fechaPresupuesto) {
      els.fechaPresupuesto.value = formatLocalDateISO(now);
    }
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

  // Validación y Guardado en LocalStorage + Google Sheets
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

  async function syncBudgetToGoogleSheets(record) {
    const targetUrl = getActiveScriptUrl();
    if (!targetUrl) {
      showToast('Configure primero la URL de implementación (/exec) en "Conexión Sheets".', 'error');
      return;
    }

    const originalText = els.btnSaveBudget.textContent;
    els.btnSaveBudget.disabled = true;
    els.btnSaveBudget.textContent = 'SINCRONIZANDO CON GOOGLE SHEETS...';

    try {
      const response = await fetch(targetUrl, {
        method: 'POST',
        headers: { 'Content-Type': 'text/plain;charset=utf-8' },
        body: JSON.stringify(record)
      });

      const data = await response.json();
      if (data && data.ok) {
        showToast(`Sincronizado en Google Sheets (${data.codigoObra}).`, 'success');
      } else {
        showToast(`Error al guardar en Sheets: ${(data && data.error) || 'respuesta inválida'}`, 'error');
      }
    } catch (error) {
      showToast('Guardado local OK, pero falló la conexión con Google Sheets.', 'error');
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
    const fechaSoloFecha = formatLocalDateISO(new Date());

    const record = {
      id: els.codigoObra.value.trim(),
      savedAt: fechaSoloFecha,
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

    const existing = getSavedBudgets();
    const idx = existing.findIndex((item) => item.id === record.id);
    if (idx >= 0) {
      existing[idx] = record;
    } else {
      existing.unshift(record);
    }

    localStorage.setItem(STORAGE_KEY, JSON.stringify(existing));
    updateSavedCounter();
    markAsSaved();
    showToast(`Presupuesto ${record.id} guardado localmente en SIGAC.`, 'success');

    await syncBudgetToGoogleSheets(record);
  }

  function getSavedBudgets() {
    try {
      return JSON.parse(localStorage.getItem(STORAGE_KEY)) || [];
    } catch {
      return [];
    }
  }

  function updateSavedCounter() {
    els.savedCount.textContent = getSavedBudgets().length;
  }

  function renderHistoryModal() {
    const list = getSavedBudgets();
    if (list.length === 0) {
      els.historyListContainer.innerHTML =
        '<p style="color:#64748b; text-align:center; padding:24px 0;">No existen presupuestos registrados en este navegador.</p>';
      return;
    }

    els.historyListContainer.innerHTML = list
      .map((item, idx) => {
        const currency = item.meta.moneda === 'USD' ? 'USD' : 'Bs.';
        const formattedTotal = Number(item.grandTotal || 0).toLocaleString('es-VE', {
          minimumFractionDigits: 2,
          maximumFractionDigits: 2
        });
        return `
          <div class="history-item">
            <div class="history-meta">
              <h4>${escapeHtml(item.meta.codigoObra)} — ${escapeHtml(item.meta.empresaContratista)}</h4>
              <p>${escapeHtml(item.meta.objetoObra.slice(0, 95))}...</p>
              <p><strong>Monto Total:</strong> ${currency} ${formattedTotal} • <strong>Partidas:</strong> ${item.partidas.length}</p>
            </div>
            <div class="history-actions">
              <button type="button" class="btn btn-primary" data-history-load="${idx}">Cargar</button>
              <button type="button" class="btn btn-danger-ghost" data-history-delete="${idx}">Eliminar</button>
            </div>
          </div>
        `;
      })
      .join('');
  }

  function loadBudgetFromHistory(index) {
    const list = getSavedBudgets();
    const record = list[index];
    if (!record) return;

    els.codigoObra.value = record.meta.codigoObra || '';
    els.fechaPresupuesto.value = record.meta.fechaPresupuesto || '';
    els.plazoEjecucion.value = record.meta.plazoEjecucion || '';
    els.moneda.value = record.meta.moneda || 'Bs.';
    els.enteContratante.value = record.meta.enteContratante || '';
    els.ubicacionObra.value = record.meta.ubicacionObra || '';
    els.objetoObra.value = record.meta.objetoObra || '';
    els.empresaContratista.value = record.meta.empresaContratista || '';
    els.rifContratista.value = record.meta.rifContratista || '';
    els.porcentajeIva.value = record.meta.porcentajeIva ?? 16;
    els.observaciones.value = record.meta.observaciones || '';

    partidas = record.partidas.map((p) => createPartidaObject(p));
    renderTable();
    recalculateTotals();
    markAsSaved();
    els.historyModal.classList.remove('open');
    showToast(`Expediente ${record.id} cargado en pantalla.`, 'success');
  }

  function deleteBudgetFromHistory(index) {
    const list = getSavedBudgets();
    list.splice(index, 1);
    localStorage.setItem(STORAGE_KEY, JSON.stringify(list));
    updateSavedCounter();
    renderHistoryModal();
    showToast('Registro eliminado del historial.');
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

    const btnConfigSheets = document.getElementById('btn-config-sheets');
    const btnCloseSheetsConfig = document.getElementById('btn-close-sheets-config');
    const btnSaveSheetsUrl = document.getElementById('btn-save-sheets-url');

    if (btnConfigSheets) btnConfigSheets.addEventListener('click', openSheetsConfigModal);
    if (btnCloseSheetsConfig) {
      btnCloseSheetsConfig.addEventListener('click', () => els.sheetsConfigModal.classList.remove('open'));
    }
    if (btnSaveSheetsUrl) btnSaveSheetsUrl.addEventListener('click', saveSheetsUrlFromModal);
    if (els.sheetsConfigModal) {
      els.sheetsConfigModal.addEventListener('click', (e) => {
        if (e.target === els.sheetsConfigModal) els.sheetsConfigModal.classList.remove('open');
      });
    }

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
      renderHistoryModal();
      els.historyModal.classList.add('open');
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
      if (delBtn) deleteBudgetFromHistory(Number(delBtn.dataset.historyDelete));
    });
  }

  document.addEventListener('DOMContentLoaded', init);
})();
