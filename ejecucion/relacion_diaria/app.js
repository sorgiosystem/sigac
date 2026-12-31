(() => {
  'use strict';
  const SESSION_KEY = 'usuario_sesion';
  const URL_LOGIN = 'https://sorgiosystem.github.io/sigac/inicio';

  /* ---------------- Sesión (solo sessionStorage) ---------------- */
  function leerSessionStorage() {
    try {
      const raw = sessionStorage.getItem(SESSION_KEY);
      if (!raw) return null;
      const parsed = JSON.parse(raw);
      if (!parsed || typeof parsed !== 'object') return null;
      return {
        nombre: String(parsed.nombre || 'Usuario').trim(),
        rol: String(parsed.rol || 'usuario').trim()
      };
    } catch (_) {
      return null;
    }
  }

  function guardarSessionStorage(usuario) {
    try {
      sessionStorage.setItem(SESSION_KEY, JSON.stringify(usuario));
    } catch (_) {}
  }

  function limpiarQueryUrl() {
    if (!window.history || typeof window.history.replaceState !== 'function') return;
    const cleanUrl = `${window.location.pathname}${window.location.hash}`;
    window.history.replaceState({}, document.title, cleanUrl);
  }

  function obtenerUsuarioSesion() {
    const params = new URLSearchParams(window.location.search);
    const nombreUrl = params.get('nombre');
    const rolUrl = params.get('rol');
    if (nombreUrl !== null || rolUrl !== null) {
      const datosUrl = {
        nombre: String(nombreUrl || 'Usuario').trim() || 'Usuario',
        rol: String(rolUrl || 'usuario').trim() || 'usuario'
      };
      guardarSessionStorage(datosUrl);
      limpiarQueryUrl();
      return datosUrl;
    }
    return leerSessionStorage();
  }

  function renderizarTopbar() {
    const usuario = obtenerUsuarioSesion();
    const elNombre = document.getElementById('topbar-nombre');
    const elRol = document.getElementById('topbar-rol');
    const btnAccion = document.getElementById('btn-topbar-action');

    if (!elNombre || !elRol || !btnAccion) return;

    if (!usuario) {
      elRol.textContent = 'SIN SESIÓN';
      elNombre.textContent = 'Usuario no identificado';
      btnAccion.textContent = 'Iniciar Sesión';
      return;
    }

    elRol.textContent = usuario.rol.toUpperCase();
    elNombre.textContent = usuario.nombre;
    btnAccion.textContent = 'Cerrar Sesión';
  }

  function cerrarSesionPortal() {
    try {
      sessionStorage.removeItem(SESSION_KEY);
    } catch (_) {}

    if (URL_LOGIN) {
      window.location.assign(URL_LOGIN);
    } else {
      renderizarTopbar();
    }
  }

  // URL de implementación Web App (/exec) de Google Apps Script
  const APPS_SCRIPT_URL = 'https://script.google.com/macros/s/AKfycbxvfGRNe7R-TrOo-l5AXgFZJXc28n3WQHhMv0B6UlLdp83p4nUyTzSfqCgRItWTjQDG9Q/exec';

  // Listas desplegables basadas en el formato del Excel
  const RUBROS_GASTO = [
    'Materiales de Construcción',
    'Mano de Obra',
    'Equipos y Maquinaria',
    'Subcontratos y Servicios',
    'Gastos Administrativos y Legales',
    'Otros'
  ];

  const FORMAS_PAGO = [
    'Transferencia',
    'Pago Móvil',
    'Efectivo',
    'Tarjeta de Débito/Crédito',
    'Zelle / Divisas',
    'Otro'
  ];

  const ESTADOS_GASTO = [
    'Pagado',
    'Pendiente',
    'Abonado',
    'Por confirmar',
    'Anulado'
  ];

  // Estado principal de la aplicación
  let gastos = [];
  let historyRecords = [];
  let isLoadingHistory = false;

  // Referencias del DOM
  const els = {
    savedCount: document.getElementById('saved-count'),
    sidebar: document.getElementById('app-sidebar'),
    sidebarToggle: document.getElementById('btn-sidebar-toggle'),
    codigoObra: document.getElementById('codigo-obra'),
    fechaPresupuesto: document.getElementById('fecha-presupuesto'),
    moneda: document.getElementById('moneda'),
    enteContratante: document.getElementById('ente-contratante'),
    ubicacionObra: document.getElementById('ubicacion-obra'),
    empresaContratista: document.getElementById('empresa-contratista'),
    observaciones: document.getElementById('observaciones-tecnicas'),
    searchPartidas: document.getElementById('search-partidas'),
    tbody: document.getElementById('partidas-tbody'),
    statTotalItems: document.getElementById('stat-total-items'),
    statSubtotal: document.getElementById('stat-subtotal'),
    statIvaTotal: document.getElementById('stat-iva-total'),
    summarySubtotal: document.getElementById('summary-subtotal'),
    summaryIva: document.getElementById('summary-iva'),
    summaryGrandTotal: document.getElementById('summary-grand-total'),
    summaryTotalFooter: document.getElementById('summary-total-footer'),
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

  function normalizeDateInputValue(rawDate) {
    if (!rawDate) return '';
    if (rawDate instanceof Date && !Number.isNaN(rawDate.getTime())) {
      return `${rawDate.getFullYear()}-${String(rawDate.getMonth() + 1).padStart(2, '0')}-${String(rawDate.getDate()).padStart(2, '0')}`;
    }
    const str = String(rawDate).trim();
    const isoDateMatch = str.match(/^(\d{4})-(\d{2})-(\d{2})/);
    if (isoDateMatch) return `${isoDateMatch[1]}-${isoDateMatch[2]}-${isoDateMatch[3]}`;
    const dmyMatch = str.match(/^(\d{1,2})[\/\-](\d{1,2})[\/\-](\d{4})/);
    if (dmyMatch) return `${dmyMatch[3]}-${dmyMatch[2].padStart(2, '0')}-${dmyMatch[1].padStart(2, '0')}`;
    const parsed = new Date(str);
    if (Number.isNaN(parsed.getTime())) return '';
    return `${parsed.getFullYear()}-${String(parsed.getMonth() + 1).padStart(2, '0')}-${String(parsed.getDate()).padStart(2, '0')}`;
  }

  function getTodayIso() {
    return normalizeDateInputValue(new Date());
  }

  function generateNextGastoId() {
    const nextNum = gastos.length + 1;
    return `G-${String(nextNum).padStart(3, '0')}`;
  }

  // Inicialización
  function init() {
    renderizarTopbar();
    if (els.fechaPresupuesto) els.fechaPresupuesto.value = getTodayIso();
    bindEvents();
    addEmptyRow();
    updateSavedCounter();
    recalculateTotals();
    fetchBudgetsFromGoogleSheets({ silent: true });
  }

  function formatCurrency(amount, currencyOverride = null) {
    const selectedCurrency = els.moneda && els.moneda.value === 'USD' ? 'USD' : 'Bs.';
    const currency = currencyOverride || selectedCurrency;
    const formatted = Number(amount || 0).toLocaleString('es-VE', {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2
    });
    return `${currency} ${formatted}`;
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
    if (!els.toastContainer) return;
    const toast = document.createElement('div');
    toast.className = `toast ${type}`;
    toast.textContent = message;
    els.toastContainer.appendChild(toast);
    setTimeout(() => toast.remove(), 3600);
  }

  function closeMobileSidebar() {
    if (els.sidebar && els.sidebar.classList.contains('is-open')) {
      els.sidebar.classList.remove('is-open');
      if (els.sidebarToggle) els.sidebarToggle.setAttribute('aria-expanded', 'false');
    }
  }

  function setHistoryModalOpen(isOpen) {
    if (!els.historyModal) return;
    els.historyModal.classList.toggle('open', isOpen);
    els.historyModal.setAttribute('aria-hidden', String(!isOpen));
  }

  // Gestión de filas de gastos (estructura exacta de gastos.xlsx)
  function createGastoObject(data = {}) {
    const rawRubro = String(data.rubro ?? data.Rubro ?? '').trim();
    const matchedRubro = RUBROS_GASTO.find((r) => r.toLowerCase() === rawRubro.toLowerCase());

    const rawFormaPago = String(data.forma_pago ?? data['Forma de Pago'] ?? data.formaPago ?? '').trim();
    const matchedFormaPago = FORMAS_PAGO.find((f) => f.toLowerCase() === rawFormaPago.toLowerCase());

    const rawEstado = String(data.estado ?? data.Estado ?? '').trim();
    const matchedEstado = ESTADOS_GASTO.find((e) => e.toLowerCase() === rawEstado.toLowerCase());

    return {
      rowId: typeof crypto !== 'undefined' && crypto.randomUUID
        ? crypto.randomUUID()
        : `row_${Date.now()}_${Math.random().toString(36).slice(2)}`,
      id_gasto: String(data.id_gasto ?? data.ID ?? data.id ?? '').trim() || generateNextGastoId(),
      fecha: normalizeDateInputValue(data.fecha ?? data.Fecha ?? '') || getTodayIso(),
      nro_factura: String(data.nro_factura ?? data['N° Factura / Rec.'] ?? data.factura ?? '').trim(),
      proveedor: String(data.proveedor ?? data['Proveedor / Beneficiario'] ?? '').trim(),
      rubro: matchedRubro || rawRubro || RUBROS_GASTO[0],
      concepto: String(data.concepto ?? data['Partida / Concepto'] ?? data.descripcion ?? '').trim(),
      cantidad: data.cantidad !== undefined && data.cantidad !== ''
        ? parseNumericValue(data.cantidad ?? data['Cant.'], 1)
        : 1,
      costo_unit: data.costo_unit !== undefined && data.costo_unit !== ''
        ? parseNumericValue(data.costo_unit ?? data['Costo Unit.'], 0)
        : 0,
      iva: data.iva !== undefined && data.iva !== ''
        ? parseNumericValue(data.iva ?? data['IVA / Imp.'], 0)
        : 0,
      forma_pago: matchedFormaPago || rawFormaPago || FORMAS_PAGO[0],
      estado: matchedEstado || rawEstado || ESTADOS_GASTO[0],
      observaciones: String(data.observaciones ?? data.Observaciones ?? data.observacion ?? '').trim()
    };
  }

  function calculateGastoSubtotal(item) {
    return (Number(item.cantidad) || 0) * (Number(item.costo_unit) || 0);
  }

  function calculateGastoTotal(item) {
    return calculateGastoSubtotal(item) + (Number(item.iva) || 0);
  }

  function addEmptyRow(data = {}) {
    gastos.push(createGastoObject(data));
    renderTable();
    recalculateTotals();
  }

  function duplicateRowById(rowId) {
    const index = gastos.findIndex((g) => g.rowId === rowId);
    if (index === -1) return;
    const source = gastos[index];
    const copy = createGastoObject({
      ...source,
      id_gasto: generateNextGastoId()
    });
    gastos.splice(index + 1, 0, copy);
    renderTable();
    recalculateTotals();
    showToast('Registro de gasto duplicado.');
  }

  function removeRowById(rowId) {
    const index = gastos.findIndex((g) => g.rowId === rowId);
    if (index === -1) return;
    if (gastos.length === 1) {
      gastos[0] = createGastoObject({ id_gasto: 'G-001' });
    } else {
      gastos.splice(index, 1);
    }
    renderTable();
    recalculateTotals();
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

  function escapeHtml(text) {
    return String(text || '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function renderTable() {
    if (!els.tbody) return;
    const filterText = els.searchPartidas ? els.searchPartidas.value.trim().toLowerCase() : '';
    els.tbody.innerHTML = '';

    let visibleCount = 0;

    gastos.forEach((item) => {
      const subtotal = calculateGastoSubtotal(item);
      const total = calculateGastoTotal(item);

      const matchesFilter =
        !filterText ||
        item.id_gasto.toLowerCase().includes(filterText) ||
        item.nro_factura.toLowerCase().includes(filterText) ||
        item.proveedor.toLowerCase().includes(filterText) ||
        item.rubro.toLowerCase().includes(filterText) ||
        item.concepto.toLowerCase().includes(filterText) ||
        item.forma_pago.toLowerCase().includes(filterText) ||
        item.estado.toLowerCase().includes(filterText) ||
        item.observaciones.toLowerCase().includes(filterText);

      if (!matchesFilter) return;

      visibleCount += 1;
      const tr = document.createElement('tr');
      tr.dataset.id = item.rowId;

      tr.innerHTML = `
        <td>
          <input type="text" class="cell-input" data-field="id_gasto" data-id="${item.rowId}"
            value="${escapeHtml(item.id_gasto)}" placeholder="G-001" />
        </td>
        <td>
          <input type="date" class="cell-input" data-field="fecha" data-id="${item.rowId}"
            value="${escapeHtml(item.fecha)}" />
        </td>
        <td>
          <input type="text" class="cell-input" data-field="nro_factura" data-id="${item.rowId}"
            value="${escapeHtml(item.nro_factura)}" placeholder="FAC-0000" />
        </td>
        <td>
          <input type="text" class="cell-input" data-field="proveedor" data-id="${item.rowId}"
            value="${escapeHtml(item.proveedor)}" placeholder="Nombre del proveedor..." />
        </td>
        <td>
          <select class="cell-input" data-field="rubro" data-id="${item.rowId}">
            ${buildSelectOptions(RUBROS_GASTO, item.rubro)}
          </select>
        </td>
        <td>
          <input type="text" class="cell-input" data-field="concepto" data-id="${item.rowId}"
            value="${escapeHtml(item.concepto)}" placeholder="Descripción del gasto..." />
        </td>
        <td>
          <input type="number" step="0.01" min="0" class="cell-input text-right"
            data-field="cantidad" data-id="${item.rowId}" value="${item.cantidad}" />
        </td>
        <td>
          <input type="number" step="0.01" min="0" class="cell-input text-right"
            data-field="costo_unit" data-id="${item.rowId}" value="${item.costo_unit}" />
        </td>
        <td class="text-right">
          <span class="cell-total-value" id="row-subtotal-${item.rowId}">${formatCurrency(subtotal)}</span>
        </td>
        <td>
          <input type="number" step="0.01" min="0" class="cell-input text-right"
            data-field="iva" data-id="${item.rowId}" value="${item.iva}" />
        </td>
        <td class="text-right">
          <span class="cell-total-value" id="row-total-${item.rowId}">${formatCurrency(total)}</span>
        </td>
        <td>
          <select class="cell-input" data-field="forma_pago" data-id="${item.rowId}">
            ${buildSelectOptions(FORMAS_PAGO, item.forma_pago)}
          </select>
        </td>
        <td>
          <select class="cell-input" data-field="estado" data-id="${item.rowId}">
            ${buildSelectOptions(ESTADOS_GASTO, item.estado)}
          </select>
        </td>
        <td>
          <input type="text" class="cell-input" data-field="observaciones" data-id="${item.rowId}"
            value="${escapeHtml(item.observaciones)}" placeholder="Observación..." />
        </td>
        <td class="text-center no-print">
          <div class="row-action-group">
            <button type="button" class="icon-btn" data-action="duplicate" data-id="${item.rowId}" title="Duplicar gasto">⧉</button>
            <button type="button" class="icon-btn delete" data-action="delete" data-id="${item.rowId}" title="Eliminar gasto">✕</button>
          </div>
        </td>
      `;

      els.tbody.appendChild(tr);
    });

    if (visibleCount === 0) {
      const emptyTr = document.createElement('tr');
      emptyTr.innerHTML = `
        <td colspan="15" style="text-align:center; padding:18px; color:#526071;">
          ${filterText ? 'No hay gastos que coincidan con el filtro aplicado.' : 'No hay gastos registrados.'}
        </td>
      `;
      els.tbody.appendChild(emptyTr);
    }
  }

  // Cálculo en tiempo real
  function recalculateTotals() {
    let totalSubtotal = 0;
    let totalIva = 0;
    let grandTotal = 0;

    gastos.forEach((item) => {
      const subtotal = calculateGastoSubtotal(item);
      const iva = Number(item.iva) || 0;
      const total = subtotal + iva;

      totalSubtotal += subtotal;
      totalIva += iva;
      grandTotal += total;

      const subEl = document.getElementById(`row-subtotal-${item.rowId}`);
      const totEl = document.getElementById(`row-total-${item.rowId}`);
      if (subEl) subEl.textContent = formatCurrency(subtotal);
      if (totEl) totEl.textContent = formatCurrency(total);
    });

    if (els.statTotalItems) els.statTotalItems.textContent = gastos.length;
    if (els.statSubtotal) els.statSubtotal.textContent = formatCurrency(totalSubtotal);
    if (els.statIvaTotal) els.statIvaTotal.textContent = formatCurrency(totalIva);
    if (els.summarySubtotal) els.summarySubtotal.textContent = formatCurrency(totalSubtotal);
    if (els.summaryIva) els.summaryIva.textContent = formatCurrency(totalIva);
    if (els.summaryGrandTotal) els.summaryGrandTotal.textContent = formatCurrency(grandTotal);
    if (els.summaryTotalFooter) els.summaryTotalFooter.textContent = formatCurrency(grandTotal);
  }

  // Validación y Guardado en Google Sheets
  function validateForm() {
    let valid = true;
    [els.codigoObra, els.fechaPresupuesto].forEach((field) => {
      if (!field) return;
      if (!field.value.trim()) {
        field.classList.add('input-error');
        valid = false;
      } else {
        field.classList.remove('input-error');
      }
    });

    const hasValidGasto = gastos.some(
      (g) => (g.proveedor.trim() !== '' || g.concepto.trim() !== '') && calculateGastoTotal(g) > 0
    );

    if (!hasValidGasto) {
      showToast('Registre al menos un gasto con proveedor o concepto y un monto mayor a cero.', 'error');
      return false;
    }

    if (!valid) {
      showToast('Complete los campos obligatorios marcados en rojo antes de guardar.', 'error');
      return false;
    }
    return true;
  }

  async function saveBudgetToStorage() {
    if (!validateForm()) return;

    const targetUrl = getActiveScriptUrl();
    if (!targetUrl) {
      showToast('Falta definir APPS_SCRIPT_URL en app.js.', 'error');
      return;
    }

    const gastosLimpios = gastos.filter(
      (g) => g.proveedor.trim() !== '' || g.concepto.trim() !== '' || g.nro_factura.trim() !== '' || calculateGastoTotal(g) > 0
    );

    const grandTotal = gastosLimpios.reduce((acc, g) => acc + calculateGastoTotal(g), 0);

    const record = {
      id: els.codigoObra.value.trim(),
      savedAt: new Date().toISOString(),
      meta: {
        codigoObra: els.codigoObra.value.trim(),
        fechaPresupuesto: normalizeDateInputValue(els.fechaPresupuesto.value),
        moneda: els.moneda.value,
        enteContratante: els.enteContratante.value.trim(),
        ubicacionObra: els.ubicacionObra.value.trim(),
        empresaContratista: els.empresaContratista.value.trim(),
        observaciones: els.observaciones.value.trim()
      },
      gastos: JSON.parse(JSON.stringify(gastosLimpios)),
      grandTotal
    };

    const originalText = els.btnSaveBudget ? els.btnSaveBudget.textContent : '';
    if (els.btnSaveBudget) {
      els.btnSaveBudget.disabled = true;
      els.btnSaveBudget.textContent = 'Guardando...';
    }

    try {
      const response = await fetch(targetUrl, {
        method: 'POST',
        headers: { 'Content-Type': 'text/plain;charset=utf-8' },
        body: JSON.stringify({ modulo: 'gastos', action: 'save', record })
      });

      const data = await response.json();
      if (data && data.ok) {
        showToast(`Registro ${data.codigoObra || record.id} guardado en la Base de Datos.`, 'success');
        await fetchBudgetsFromGoogleSheets({ silent: true });
      } else {
        showToast(`Error al guardar en Sheets: ${(data && data.error) || 'respuesta inválida'}`, 'error');
      }
    } catch (_) {
      showToast('No se pudo guardar en la Base de Datos. Verifique la conexión.', 'error');
    } finally {
      if (els.btnSaveBudget) {
        els.btnSaveBudget.disabled = false;
        els.btnSaveBudget.textContent = originalText;
      }
    }
  }

  function updateSavedCounter() {
    if (els.savedCount) els.savedCount.textContent = historyRecords.length;
  }

  async function fetchBudgetsFromGoogleSheets({ silent = false } = {}) {
    const targetUrl = getActiveScriptUrl();
    if (!targetUrl) return [];

    isLoadingHistory = true;
    try {
      const response = await fetch(`${targetUrl}?modulo=gastos&action=history&_t=${Date.now()}`, {
        method: 'GET'
      });
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      const data = await response.json();
      if (!data || !data.ok || !Array.isArray(data.records)) {
        throw new Error((data && data.error) || 'Respuesta inválida');
      }

      historyRecords = data.records.map((rec) => ({
        ...rec,
        gastos: Array.isArray(rec.gastos) ? rec.gastos : []
      }));

      updateSavedCounter();
      return historyRecords;
    } catch (_) {
      if (!silent) showToast('No se pudo cargar el historial de Gastos desde la Base de Datos.', 'error');
      return historyRecords;
    } finally {
      isLoadingHistory = false;
    }
  }

  function renderHistoryLoading() {
    if (!els.historyListContainer) return;
    els.historyListContainer.innerHTML =
      '<p style="color:#526071; text-align:center; padding:24px 0;">Cargando registros de Gastos...</p>';
  }

  function renderHistoryModal(errorMessage = '') {
    if (!els.historyListContainer) return;
    if (isLoadingHistory) {
      renderHistoryLoading();
      return;
    }
    if (errorMessage) {
      els.historyListContainer.innerHTML =
        `<p style="color:#dc2626; text-align:center; padding:24px 0;">${escapeHtml(errorMessage)}</p>`;
      return;
    }
    if (!historyRecords.length) {
      els.historyListContainer.innerHTML =
        '<p style="color:#526071; text-align:center; padding:24px 0;">No existen registros guardados en la hoja Gastos.</p>';
      return;
    }

    els.historyListContainer.innerHTML = historyRecords
      .map((item, idx) => {
        const meta = item.meta || {};
        const codigo = meta.codigoObra || item.id || `Registro #${idx + 1}`;
        const empresa = meta.empresaContratista || 'Sin responsable';
        const currency = meta.moneda === 'USD' ? 'USD' : 'Bs.';
        const itemsCount = Array.isArray(item.gastos) ? item.gastos.length : 0;
        const fechaReg = formatDateLabel(item.fechaPresupuesto || meta.fechaPresupuesto);
        const formattedTotal = Number(item.grandTotal || 0).toLocaleString('es-VE', {
          minimumFractionDigits: 2,
          maximumFractionDigits: 2
        });

        return `
          <div class="history-item">
            <div class="history-meta" style="flex:1; min-width:260px;">
              <h4>${escapeHtml(codigo)} — ${escapeHtml(empresa)}</h4>
              <p>
                <strong>Total General:</strong> ${currency} ${formattedTotal} •
                <strong>Gastos:</strong> ${itemsCount}
              </p>
              <p style="font-size:0.75rem; color:#526071;">
                ${fechaReg ? `Fecha: ${escapeHtml(fechaReg)}` : ''}
              </p>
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
    const record = historyRecords[index];
    if (!record) return;
    const meta = record.meta || {};

    els.codigoObra.value = meta.codigoObra || record.id || '';
    els.fechaPresupuesto.value = normalizeDateInputValue(meta.fechaPresupuesto || '');
    els.moneda.value = meta.moneda || 'Bs.';
    els.enteContratante.value = meta.enteContratante || '';
    els.ubicacionObra.value = meta.ubicacionObra || '';
    els.empresaContratista.value = meta.empresaContratista || '';
    els.observaciones.value = meta.observaciones || '';

    const rawGastos = Array.isArray(record.gastos) ? record.gastos : [];
    gastos = rawGastos.length ? rawGastos.map((g) => createGastoObject(g)) : [createGastoObject()];

    renderTable();
    recalculateTotals();
    setHistoryModalOpen(false);
    showToast(`Registro ${els.codigoObra.value || record.id} cargado.`, 'success');
  }

  async function deleteBudgetFromHistory(index) {
    const record = historyRecords[index];
    if (!record) return;
    const targetUrl = getActiveScriptUrl();
    if (!targetUrl) return;

    const codigo = String((record.meta && record.meta.codigoObra) || record.id || '').trim();
    if (!codigo) return;

    renderHistoryLoading();
    try {
      const response = await fetch(targetUrl, {
        method: 'POST',
        headers: { 'Content-Type': 'text/plain;charset=utf-8' },
        body: JSON.stringify({ modulo: 'gastos', action: 'delete', id: codigo, codigoObra: codigo })
      });
      const data = await response.json();
      if (!data || !data.ok) throw new Error((data && data.error) || 'No se pudo eliminar');
      await fetchBudgetsFromGoogleSheets({ silent: true });
      renderHistoryModal();
      showToast(`Registro ${codigo} eliminado.`, 'success');
    } catch (_) {
      renderHistoryModal('No se pudo eliminar el registro en la Base de Datos.');
      showToast('Error al eliminar en la Base de Datos.', 'error');
    }
  }

  function exportToCsv() {
    const headers = [
      'ID',
      'Fecha',
      'N° Factura / Rec.',
      'Proveedor / Beneficiario',
      'Rubro',
      'Partida / Concepto',
      'Cant.',
      'Costo Unit.',
      'Subtotal',
      'IVA / Imp.',
      'Total',
      'Forma de Pago',
      'Estado',
      'Observaciones'
    ];

    const rows = gastos.map((g) => {
      const subtotal = calculateGastoSubtotal(g);
      const total = calculateGastoTotal(g);
      return [
        `"${(g.id_gasto || '').replace(/"/g, '""')}"`,
        `"${g.fecha || ''}"`,
        `"${(g.nro_factura || '').replace(/"/g, '""')}"`,
        `"${(g.proveedor || '').replace(/"/g, '""')}"`,
        `"${(g.rubro || '').replace(/"/g, '""')}"`,
        `"${(g.concepto || '').replace(/"/g, '""')}"`,
        Number(g.cantidad) || 0,
        Number(g.costo_unit) || 0,
        subtotal.toFixed(2),
        Number(g.iva) || 0,
        total.toFixed(2),
        `"${(g.forma_pago || '').replace(/"/g, '""')}"`,
        `"${(g.estado || '').replace(/"/g, '""')}"`,
        `"${(g.observaciones || '').replace(/"/g, '""')}"`
      ].join(';');
    });

    const csvContent = '\uFEFF' + [headers.join(';'), ...rows].join('\n');
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    const filename = `${els.codigoObra.value.trim() || 'Registro_Gastos'}.csv`;

    link.href = url;
    link.setAttribute('download', filename);
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
    closeMobileSidebar();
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
      const rawHeaders = lines[0].split(separator).map((h) => h.replace(/^"|"$/g, '').trim().toLowerCase());
      const imported = [];

      for (let i = 1; i < lines.length; i++) {
        const cols = lines[i].split(separator).map((c) => c.replace(/^"|"$/g, '').trim());
        const itemData = {};

        rawHeaders.forEach((h, idx) => {
          if (h === 'id') itemData.id_gasto = cols[idx];
          else if (h === 'fecha') itemData.fecha = cols[idx];
          else if (h.includes('factura') || h.includes('rec')) itemData.nro_factura = cols[idx];
          else if (h.includes('proveedor') || h.includes('beneficiario')) itemData.proveedor = cols[idx];
          else if (h === 'rubro') itemData.rubro = cols[idx];
          else if (h.includes('partida') || h.includes('concepto')) itemData.concepto = cols[idx];
          else if (h.startsWith('cant')) itemData.cantidad = cols[idx];
          else if (h.includes('costo')) itemData.costo_unit = cols[idx];
          else if (h.includes('iva') || h.includes('imp')) itemData.iva = cols[idx];
          else if (h.includes('forma')) itemData.forma_pago = cols[idx];
          else if (h === 'estado') itemData.estado = cols[idx];
          else if (h.includes('observ')) itemData.observaciones = cols[idx];
        });

        if (itemData.proveedor || itemData.concepto || itemData.nro_factura) {
          imported.push(createGastoObject(itemData));
        }
      }

      if (imported.length > 0) {
        gastos = imported;
        renderTable();
        recalculateTotals();
        showToast(`${imported.length} gastos importados desde CSV.`, 'success');
      } else {
        showToast('No se pudieron interpretar gastos válidos en el CSV.', 'error');
      }
      if (els.csvFileInput) els.csvFileInput.value = '';
      closeMobileSidebar();
    };
    reader.readAsText(file, 'UTF-8');
  }

  function clearAllForm() {
    const metaForm = document.getElementById('project-meta-form');
    if (metaForm) metaForm.reset();
    if (els.observaciones) els.observaciones.value = '';
    if (els.fechaPresupuesto) els.fechaPresupuesto.value = getTodayIso();
    gastos = [createGastoObject({ id_gasto: 'G-001' })];
    renderTable();
    recalculateTotals();
    closeMobileSidebar();
    showToast('Formulario reiniciado.');
  }

  function bindEvents() {
    const btnTopbarAction = document.getElementById('btn-topbar-action');
    if (btnTopbarAction) {
      btnTopbarAction.addEventListener('click', () => {
        const usuario = leerSessionStorage();
        if (!usuario && URL_LOGIN) {
          window.location.assign(URL_LOGIN);
          return;
        }
        cerrarSesionPortal();
      });
    }

    if (els.sidebarToggle && els.sidebar) {
      els.sidebarToggle.addEventListener('click', () => {
        const isOpen = els.sidebar.classList.toggle('is-open');
        els.sidebarToggle.setAttribute('aria-expanded', String(isOpen));
      });
    }

    document.querySelectorAll('.sidebar-link[href^="#"]').forEach((link) => {
      link.addEventListener('click', () => {
        document.querySelectorAll('.sidebar-link[href^="#"]').forEach((el) => el.classList.remove('active'));
        link.classList.add('active');
        closeMobileSidebar();
      });
    });

    const btnAddRow = document.getElementById('btn-add-row');
    if (btnAddRow) btnAddRow.addEventListener('click', () => addEmptyRow());

    const btnExportCsv = document.getElementById('btn-export-csv');
    if (btnExportCsv) btnExportCsv.addEventListener('click', exportToCsv);

    const btnImportCsv = document.getElementById('btn-import-csv');
    if (btnImportCsv && els.csvFileInput) {
      btnImportCsv.addEventListener('click', () => els.csvFileInput.click());
    }

    if (els.csvFileInput) els.csvFileInput.addEventListener('change', handleCsvImport);

    const btnPrint = document.getElementById('btn-print');
    if (btnPrint) {
      btnPrint.addEventListener('click', () => {
        closeMobileSidebar();
        window.print();
      });
    }

    const btnClearForm = document.getElementById('btn-clear-form');
    if (btnClearForm) btnClearForm.addEventListener('click', clearAllForm);

    if (els.btnSaveBudget) els.btnSaveBudget.addEventListener('click', saveBudgetToStorage);

    if (els.moneda) {
      els.moneda.addEventListener('change', () => {
        renderTable();
        recalculateTotals();
      });
    }

    if (els.searchPartidas) els.searchPartidas.addEventListener('input', renderTable);

    if (els.tbody) {
      els.tbody.addEventListener('input', (e) => {
        const target = e.target;
        const id = target.dataset.id;
        const field = target.dataset.field;
        if (!id || !field) return;
        const item = gastos.find((g) => g.rowId === id);
        if (!item) return;

        item[field] = target.value;
        recalculateTotals();
      });

      els.tbody.addEventListener('change', (e) => {
        const target = e.target;
        const id = target.dataset.id;
        const field = target.dataset.field;
        if (!id || !field) return;
        const item = gastos.find((g) => g.rowId === id);
        if (!item) return;

        item[field] = target.value;
        recalculateTotals();
      });

      els.tbody.addEventListener('click', (e) => {
        const btn = e.target.closest('button[data-action]');
        if (!btn) return;
        const id = btn.dataset.id;
        const action = btn.dataset.action;
        if (!id) return;

        if (action === 'duplicate') duplicateRowById(id);
        if (action === 'delete') removeRowById(id);
      });
    }

    const btnOpenHistory = document.getElementById('btn-open-history');
    if (btnOpenHistory) {
      btnOpenHistory.addEventListener('click', async () => {
        closeMobileSidebar();
        setHistoryModalOpen(true);
        renderHistoryLoading();
        await fetchBudgetsFromGoogleSheets({ silent: false });
        renderHistoryModal();
      });
    }

    const btnCloseHistory = document.getElementById('btn-close-history');
    if (btnCloseHistory) {
      btnCloseHistory.addEventListener('click', () => setHistoryModalOpen(false));
    }

    if (els.historyModal) {
      els.historyModal.addEventListener('click', (e) => {
        if (e.target === els.historyModal) setHistoryModalOpen(false);
      });
    }

    if (els.historyListContainer) {
      els.historyListContainer.addEventListener('click', async (e) => {
        const loadBtn = e.target.closest('[data-history-load]');
        const delBtn = e.target.closest('[data-history-delete]');
        if (loadBtn) loadBudgetFromHistory(Number(loadBtn.dataset.historyLoad));
        if (delBtn) await deleteBudgetFromHistory(Number(delBtn.dataset.historyDelete));
      });
    }
  }

  init();
})();
