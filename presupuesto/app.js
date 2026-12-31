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
  const CATEGORIAS_PARTIDA = ['Combustible — Gasoil', 'Combustible — Gasolina de Carros', 'Comida', 'Gastos Administrativos de Oficina', 'Gastos de Mantenimiento y Reparaciones', 'Gastos Varios e Imprevistos', 'Hospedaje', 'Implementos de Seguridad', 'Logística', 'Nómina'];
  const UNIDADES_COVENIN = ['m²', 'm³', 'ml', 'Litro', 'kgf', 'ton', 'und', 'pza', 'pto', 'Global', 'Día', 'Mes', 'hr', 'Persona', 'Cama', 'Equipo', 'Par'];
  const TIPOS_PARTIDA = ['Arranque', 'Diario', 'Mensual', 'Otro'];
  const ESTADOS_PARTIDA = ['Cancelada', 'Confirmado', 'Por confirmar', 'Propuesta', 'Suspendida'];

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
    sidebar: document.getElementById('app-sidebar'),
    sidebarToggle: document.getElementById('btn-sidebar-toggle'),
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

  function getDefaultRate() {
    const raw = els.porcentajeIva ? parseFloat(els.porcentajeIva.value) : 3;
    return Number.isFinite(raw) ? Math.min(100, Math.max(0, raw)) : 3;
  }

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

  function normalizeDateInputValue(rawDate) {
    if (!rawDate) return '';

    if (rawDate instanceof Date && !Number.isNaN(rawDate.getTime())) {
      const year = rawDate.getFullYear();
      const month = String(rawDate.getMonth() + 1).padStart(2, '0');
      const day = String(rawDate.getDate()).padStart(2, '0');
      return `${year}-${month}-${day}`;
    }

    const str = String(rawDate).trim();

    const isoDateMatch = str.match(/^(\d{4})-(\d{2})-(\d{2})/);
    if (isoDateMatch) {
      return `${isoDateMatch[1]}-${isoDateMatch[2]}-${isoDateMatch[3]}`;
    }

    const dmyMatch = str.match(/^(\d{1,2})[\/\-](\d{1,2})[\/\-](\d{4})/);
    if (dmyMatch) {
      const day = dmyMatch[1].padStart(2, '0');
      const month = dmyMatch[2].padStart(2, '0');
      const year = dmyMatch[3];
      return `${year}-${month}-${day}`;
    }

    const parsed = new Date(str);
    if (Number.isNaN(parsed.getTime())) return '';

    const year = parsed.getFullYear();
    const month = String(parsed.getMonth() + 1).padStart(2, '0');
    const day = String(parsed.getDate()).padStart(2, '0');
    return `${year}-${month}-${day}`;
  }

  // Inicialización
  function init() {
    renderizarTopbar();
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
    if (els.currentDate) {
      els.currentDate.textContent = now.toLocaleDateString('es-VE', options);
    }
    if (els.fechaPresupuesto) {
      els.fechaPresupuesto.value = normalizeDateInputValue(now);
    }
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
    if (!els.toastContainer) return;
    const toast = document.createElement('div');
    toast.className = `toast ${type}`;
    toast.textContent = message;
    els.toastContainer.appendChild(toast);
    setTimeout(() => {
      toast.remove();
    }, 3600);
  }

  function closeMobileSidebar() {
    if (els.sidebar && els.sidebar.classList.contains('is-open')) {
      els.sidebar.classList.remove('is-open');
      if (els.sidebarToggle) {
        els.sidebarToggle.setAttribute('aria-expanded', 'false');
      }
    }
  }

  function setHistoryModalOpen(isOpen) {
    if (!els.historyModal) return;
    els.historyModal.classList.toggle('open', isOpen);
    els.historyModal.setAttribute('aria-hidden', String(!isOpen));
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

    const rawCategoria = String(
      data.categoria ?? data.Categoria ?? data.Categoría ?? data.rubro ?? data.Rubro ?? 'General'
    ).trim();
    const matchedCategoria = CATEGORIAS_PARTIDA.find(
      (c) => c.toLowerCase() === rawCategoria.toLowerCase()
    );

    const rawTipo = String(data.tipo || data.Tipo || '').trim();
    const matchedTipo = TIPOS_PARTIDA.find((t) => t.toLowerCase() === rawTipo.toLowerCase());

    const rawEstado = String(data.estado || data.Estado || 'Confirmado').trim();
    const matchedEstado = ESTADOS_PARTIDA.find((e) => e.toLowerCase() === rawEstado.toLowerCase());

    const rawObs =
      data.observacion !== undefined
        ? data.observacion
        : data.Observacion !== undefined
          ? data.Observacion
          : data.Observación;

    return {
      id: typeof crypto !== 'undefined' && crypto.randomUUID
        ? crypto.randomUUID()
        : `row_${Date.now()}_${Math.random().toString(36).slice(2)}`,
      codigo: String(data.codigo || data.Codigo_COVENIN || '').trim(),
      categoria: matchedCategoria || rawCategoria || 'General',
      descripcion: String(data.descripcion || data.Descripcion || '').trim(),
      tipo: matchedTipo || rawTipo || 'Arranque',
      unidad: matchedUnit || rawUnit || 'm²',
      cantidad: cantRaw !== undefined && cantRaw !== '' ? parseNumericValue(cantRaw, 0) : 1,
      veces_periodo: vecesRaw !== undefined && vecesRaw !== '' ? parseNumericValue(vecesRaw, 1) : 1,
      precio: precRaw !== undefined && precRaw !== '' ? parseNumericValue(precRaw, 0) : 0,
      estado: matchedEstado || rawEstado || 'Por confirmar',
      observacion: String(rawObs || '').trim()
    };
  }

  function addEmptyRow(data = {}) {
    partidas.push(createPartidaObject(data));
    renderTable();
    recalculateTotals();
    markAsDraft();
  }

  function duplicateRowById(id) {
    const index = partidas.findIndex((p) => p.id === id);
    if (index === -1) return;
    const source = partidas[index];
    const copy = createPartidaObject({
      codigo: source.codigo,
      categoria: source.categoria,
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

  function removeRowById(id) {
    const index = partidas.findIndex((p) => p.id === id);
    if (index === -1) return;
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
    if (!els.tbody) return;
    const filterText = els.searchPartidas ? els.searchPartidas.value.trim().toLowerCase() : '';
    els.tbody.innerHTML = '';

    let visibleCount = 0;

    partidas.forEach((item, index) => {
      const parcial = calculatePartidaTotal(item);
      const matchesFilter =
        !filterText ||
        item.codigo.toLowerCase().includes(filterText) ||
        String(item.categoria || '').toLowerCase().includes(filterText) ||
        item.descripcion.toLowerCase().includes(filterText) ||
        String(item.tipo || '').toLowerCase().includes(filterText) ||
        String(item.estado || '').toLowerCase().includes(filterText) ||
        String(item.observacion || '').toLowerCase().includes(filterText) ||
        formatCurrency(parcial).toLowerCase().includes(filterText);

      if (!matchesFilter) return;

      visibleCount += 1;
      const tr = document.createElement('tr');
      tr.dataset.id = item.id;
      const catOptions = buildSelectOptions(CATEGORIAS_PARTIDA, item.categoria);
      const tipoOptions = buildSelectOptions(TIPOS_PARTIDA, item.tipo);
      const unitOptions = buildSelectOptions(UNIDADES_COVENIN, item.unidad);
      const estadoOptions = buildSelectOptions(ESTADOS_PARTIDA, item.estado);

      tr.innerHTML = `
        <td class="text-center">
          <span class="item-number-badge">${String(index + 1).padStart(2, '0')}</span>
        </td>
        <td>
          <input type="text" class="cell-input" data-field="codigo" data-id="${item.id}"
            value="${escapeHtml(item.codigo)}" placeholder="C-000-000" />
        </td>
        <td>
          <select class="cell-input" data-field="categoria" data-id="${item.id}">
            ${catOptions}
          </select>
        </td>
        <td>
          <input type="text" class="cell-input" data-field="descripcion" data-id="${item.id}"
            value="${escapeHtml(item.descripcion)}" placeholder="Descripción técnica de la partida..." />
        </td>
        <td>
          <select class="cell-input" data-field="tipo" data-id="${item.id}">
            ${tipoOptions}
          </select>
        </td>
        <td>
          <select class="cell-input" data-field="unidad" data-id="${item.id}">
            ${unitOptions}
          </select>
        </td>
        <td>
          <input type="number" step="0.01" min="0" class="cell-input text-right"
            data-field="cantidad" data-id="${item.id}" value="${item.cantidad}" />
        </td>
        <td>
          <input type="number" step="1" min="1" class="cell-input text-right"
            data-field="veces_periodo" data-id="${item.id}" value="${item.veces_periodo}" />
        </td>
        <td>
          <input type="number" step="0.01" min="0" class="cell-input text-right"
            data-field="precio" data-id="${item.id}" value="${item.precio}" />
        </td>
        <td class="text-right">
          <span class="cell-total-value" id="row-total-${item.id}">${formatCurrency(parcial)}</span>
        </td>
        <td>
          <select class="cell-input" data-field="estado" data-id="${item.id}">
            ${estadoOptions}
          </select>
        </td>
        <td>
          <input type="text" class="cell-input" data-field="observacion" data-id="${item.id}"
            value="${escapeHtml(item.observacion)}" placeholder="Observación..." />
        </td>
        <td class="text-center no-print">
          <div class="row-action-group">
            <button type="button" class="icon-btn" data-action="duplicate" data-id="${item.id}" title="Duplicar partida">⧉</button>
            <button type="button" class="icon-btn delete" data-action="delete" data-id="${item.id}" title="Eliminar partida">✕</button>
          </div>
        </td>
      `;

      els.tbody.appendChild(tr);
    });

    if (visibleCount === 0) {
      const emptyTr = document.createElement('tr');
      emptyTr.innerHTML = `
        <td colspan="13" style="text-align:center; padding:18px; color:#526071;">
          ${filterText ? 'No hay partidas que coincidan con el filtro aplicado.' : 'No hay partidas registradas.'}
        </td>
      `;
      els.tbody.appendChild(emptyTr);
    }
  }

  function escapeHtml(text) {
    return String(text || '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function calculatePartidaTotal(partida) {
    const cantidad = Number(partida.cantidad) || 0;
    const vecesPeriodo = Number(partida.veces_periodo) || 0;
    const precio = Number(partida.precio) || 0;
    return cantidad * vecesPeriodo * precio;
  }

  // Cálculo en tiempo real
  function recalculateTotals() {
    let subtotal = 0;
    let totalQty = 0;
    let maxItemAmount = 0;
    let maxItemLabel = '—';

    partidas.forEach((item, index) => {
      const qty = Number(item.cantidad) || 0;
      const vecesPeriodo = Number(item.veces_periodo) || 0;
      const rowTotal = calculatePartidaTotal(item);

      subtotal += rowTotal;
      if (item.descripcion.trim() !== '' || rowTotal > 0) {
        totalQty += qty * vecesPeriodo;
      }

      if (rowTotal > maxItemAmount) {
        maxItemAmount = rowTotal;
        maxItemLabel = item.codigo
          ? `${item.codigo} (${formatCurrency(rowTotal)})`
          : `Partida #${index + 1}`;
      }

      const rowTotalEl = document.getElementById(`row-total-${item.id}`);
      if (rowTotalEl) {
        rowTotalEl.textContent = formatCurrency(rowTotal);
      }
    });

    const ivaValue = els.porcentajeIva ? (parseFloat(els.porcentajeIva.value) || 0) : 0;
    const ivaRate = Math.min(100, Math.max(0, ivaValue));
    const ivaAmount = subtotal * (ivaRate / 100);

    if (els.statTotalItems) els.statTotalItems.textContent = partidas.length;
    if (els.statTotalQty) els.statTotalQty.textContent = formatNumber(totalQty);
    if (els.statTopItem) els.statTopItem.textContent = maxItemLabel;
    if (els.summarySubtotal) els.summarySubtotal.textContent = formatCurrency(subtotal);
    if (els.summaryIvaRate) els.summaryIvaRate.textContent = ivaRate;
    if (els.summaryIva) els.summaryIva.textContent = formatCurrency(ivaAmount);
    if (els.summaryGrandTotal) els.summaryGrandTotal.textContent = formatCurrency(subtotal + ivaAmount);
  }

  function markAsDraft() {
    if (!els.statusBadge) return;
    els.statusBadge.textContent = 'Borrador Activo';
    els.statusBadge.classList.remove('saved');
  }

  function markAsSaved() {
    if (!els.statusBadge) return;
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

  // Validación y Guardado en la Base de Datos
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
      if (!field) return;
      if (!field.value.trim()) {
        field.classList.add('input-error');
        valid = false;
      } else {
        field.classList.remove('input-error');
      }
    });

    const hasValidPartida = partidas.some((p) =>
      p.descripcion.trim() !== '' &&
      Number(p.cantidad) > 0 &&
      Number(p.veces_periodo) > 0 &&
      Number(p.precio) > 0
    );

    if (!hasValidPartida) {
      showToast('Debe registrar al menos una partida con descripción, cantidad, periodo y precio mayor a cero.', 'error');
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
      showToast('Falta definir APPS_SCRIPT_URL en app.js.', 'error');
      return false;
    }

    const originalText = els.btnSaveBudget ? els.btnSaveBudget.textContent : '';
    if (els.btnSaveBudget) {
      els.btnSaveBudget.disabled = true;
      els.btnSaveBudget.textContent = 'Guardando...';
    }

    try {
      const response = await fetch(targetUrl, {
        method: 'POST',
        headers: { 'Content-Type': 'text/plain;charset=utf-8' },
        body: JSON.stringify({ action: 'save', record })
      });

      const data = await response.json();
      if (data && data.ok) {
        markAsSaved();
        refreshSheetsConnectionIndicator(true);
        showToast(`Presupuesto ${data.codigoObra || record.id} guardado en la Base de Datos.`, 'success');
        await fetchBudgetsFromGoogleSheets({ silent: true });
        return true;
      }
      showToast(`Error al guardar en Sheets: ${(data && data.error) || 'respuesta inválida'}`, 'error');
      return false;
    } catch (_) {
      refreshSheetsConnectionIndicator(false);
      showToast('No se pudo guardar en la Base de Datos. Verifique la conexión.', 'error');
      return false;
    } finally {
      if (els.btnSaveBudget) {
        els.btnSaveBudget.disabled = false;
        els.btnSaveBudget.textContent = originalText;
      }
    }
  }

  async function saveBudgetToStorage() {
    if (!validateForm()) return;

    const partidasLimpias = partidas.filter(
      (p) => p.codigo.trim() !== '' || p.descripcion.trim() !== '' || calculatePartidaTotal(p) > 0
    );
    const partidasGuardar = partidasLimpias.length ? partidasLimpias : partidas;

    const subtotal = partidasGuardar.reduce(
      (acc, partida) => acc + calculatePartidaTotal(partida),
      0
    );

    const ivaValue = parseFloat(els.porcentajeIva.value) || 0;
    const ivaRate = Math.min(100, Math.max(0, ivaValue));
    els.porcentajeIva.value = ivaRate;
    const grandTotal = subtotal * (1 + ivaRate / 100);

    const normalizedFecha = normalizeDateInputValue(els.fechaPresupuesto.value);

    const record = {
      id: els.codigoObra.value.trim(),
      savedAt: new Date().toISOString(),
      meta: {
        codigoObra: els.codigoObra.value.trim(),
        fechaPresupuesto: normalizedFecha,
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
      partidas: JSON.parse(JSON.stringify(partidasGuardar)),
      grandTotal
    };

    await syncBudgetToGoogleSheets(record);
  }

  function updateSavedCounter() {
    if (els.savedCount) {
      els.savedCount.textContent = historyRecords.length;
    }
  }

  async function fetchBudgetsFromGoogleSheets({ silent = false } = {}) {
    const targetUrl = getActiveScriptUrl();
    if (!targetUrl) {
      if (!silent) showToast('Falta definir APPS_SCRIPT_URL en app.js.', 'error');
      return [];
    }

    isLoadingHistory = true;
    try {
      const response = await fetch(`${targetUrl}?action=history&_t=${Date.now()}`, {
        method: 'GET'
      });

      if (!response.ok) throw new Error(`HTTP ${response.status}`);

      const data = await response.json();
      if (!data || !data.ok || !Array.isArray(data.records)) {
        throw new Error((data && data.error) || 'Respuesta inválida de la Base de Datos');
      }

      historyRecords = data.records.map((rec) => ({
        ...rec,
        partidas: Array.isArray(rec.partidas) ? rec.partidas : []
      }));

      updateSavedCounter();
      refreshSheetsConnectionIndicator(true);
      return historyRecords;
    } catch (_) {
      refreshSheetsConnectionIndicator(false);
      if (!silent) {
        showToast('No se pudo cargar el historial desde la Base de Datos.', 'error');
      }
      return historyRecords;
    } finally {
      isLoadingHistory = false;
    }
  }

  function renderHistoryLoading() {
    if (!els.historyListContainer) return;
    els.historyListContainer.innerHTML =
      '<p style="color:#526071; text-align:center; padding:24px 0;">Cargando presupuestos y partidas...</p>';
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
        '<p style="color:#526071; text-align:center; padding:24px 0;">No existen presupuestos registrados en la Base de Datos.</p>';
      return;
    }

    els.historyListContainer.innerHTML = historyRecords
      .map((item, idx) => {
        const meta = item.meta || {};
        const codigo = meta.codigoObra || item.id || `Expediente #${idx + 1}`;
        const empresa = meta.empresaContratista || 'Sin contratista';
        const ente = meta.enteContratante || '';
        const objeto = meta.objetoObra || 'Sin descripción';
        const currency = meta.moneda === 'USD' ? 'USD' : 'Bs.';
        const partidasList = Array.isArray(item.partidas) ? item.partidas : [];
        const partidasCount = partidasList.length;
        const fechaReg = formatDateLabel(item.fechaPresupuesto || meta.fechaPresupuesto);
        const formattedTotal = Number(item.grandTotal || 0).toLocaleString('es-VE', {
          minimumFractionDigits: 2,
          maximumFractionDigits: 2
        });

        return `
          <div class="history-item">
            <div class="history-meta" style="flex:1; min-width:260px;">
              <h4>${escapeHtml(codigo)} — ${escapeHtml(empresa)}</h4>
              <p>${escapeHtml(String(objeto).slice(0, 110))}${String(objeto).length > 110 ? '...' : ''}</p>
              <p>
                <strong>Monto Total:</strong> ${currency} ${formattedTotal} •
                <strong>Partidas:</strong> ${partidasCount} •
                <strong>Plazo:</strong> ${escapeHtml(String(meta.plazoEjecucion || '—'))} días
              </p>
              <p style="font-size:0.75rem; color:#526071;">
                ${ente ? `${escapeHtml(ente)} • ` : ''}${fechaReg ? `Registrado: ${escapeHtml(fechaReg)}` : ''}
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
    const fechaOrigen =
      record.fechaPresupuesto ||
      meta.fechaPresupuesto ||
      record.fecha_presupuesto ||
      meta.fecha_presupuesto ||
      record.Fecha_Presupuesto ||
      meta.Fecha_Presupuesto ||
      '';

    els.codigoObra.value = meta.codigoObra || record.id || '';
    els.fechaPresupuesto.value = normalizeDateInputValue(fechaOrigen);
    els.plazoEjecucion.value = meta.plazoEjecucion || '';
    els.moneda.value = meta.moneda || 'Bs.';
    els.enteContratante.value = meta.enteContratante || '';
    els.ubicacionObra.value = meta.ubicacionObra || '';
    els.objetoObra.value = meta.objetoObra || '';
    els.empresaContratista.value = meta.empresaContratista || '';
    els.rifContratista.value = meta.rifContratista || '';
    els.porcentajeIva.value = meta.porcentajeIva ?? getDefaultRate();
    els.observaciones.value = meta.observaciones || '';

    const rawPartidas = Array.isArray(record.partidas) ? record.partidas : [];
    if (rawPartidas.length > 0) {
      partidas = rawPartidas.map((p) => createPartidaObject(p));
      showToast(`Expediente ${els.codigoObra.value || record.id} (${partidas.length} partidas) cargado desde la Base de Datos.`, 'success');
    } else {
      partidas = [createPartidaObject()];
      showToast('Expediente cargado, pero no se encontraron partidas asociadas en la Base de Datos.', 'error');
    }

    renderTable();
    recalculateTotals();
    markAsSaved();
    setHistoryModalOpen(false);
  }

  async function deleteBudgetFromHistory(index) {
    const record = historyRecords[index];
    if (!record) return;

    const targetUrl = getActiveScriptUrl();
    if (!targetUrl) {
      showToast('Falta definir APPS_SCRIPT_URL en app.js.', 'error');
      return;
    }

    const codigo = String((record.meta && record.meta.codigoObra) || record.id || '').trim();
    if (!codigo) {
      showToast('El registro seleccionado no tiene un código válido para eliminar.', 'error');
      return;
    }

    renderHistoryLoading();

    try {
      const response = await fetch(targetUrl, {
        method: 'POST',
        headers: { 'Content-Type': 'text/plain;charset=utf-8' },
        body: JSON.stringify({ action: 'delete', id: codigo, codigoObra: codigo })
      });

      const data = await response.json();
      if (!data || !data.ok) {
        throw new Error((data && data.error) || 'No se pudo eliminar en la Base de Datos');
      }

      if (els.codigoObra && els.codigoObra.value.trim() === codigo) {
        markAsDraft();
      }

      await fetchBudgetsFromGoogleSheets({ silent: true });
      renderHistoryModal();
      showToast(`Registro ${codigo} eliminado de la Base de Datos.`, 'success');
    } catch (_) {
      renderHistoryModal('No se pudo eliminar el registro en la Base de Datos.');
      showToast('Error al eliminar en la Base de Datos.', 'error');
    }
  }

  function exportToCsv() {
    const headers = [
      'Item',
      'Codigo_COVENIN',
      'Categoria',
      'Descripcion',
      'Tipo',
      'Unidad',
      'Cantidad',
      'veces_periodo',
      'Precio_Unitario',
      'Total_Parcial',
      'estado',
      'observacion'
    ];
    const rows = partidas.map((p, i) => {
      const total = calculatePartidaTotal(p);
      return [
        i + 1,
        `"${(p.codigo || '').replace(/"/g, '""')}"`,
        `"${(p.categoria || '').replace(/"/g, '""')}"`,
        `"${(p.descripcion || '').replace(/"/g, '""')}"`,
        `"${(p.tipo || '').replace(/"/g, '""')}"`,
        `"${p.unidad}"`,
        Number(p.cantidad) || 0,
        Number(p.veces_periodo) || 0,
        Number(p.precio) || 0,
        total.toFixed(2),
        `"${(p.estado || '').replace(/"/g, '""')}"`,
        `"${(p.observacion || '').replace(/"/g, '""')}"`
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
      const hasNamedHeaders = rawHeaders.some((h) =>
        ['codigo', 'codigo_covenin', 'categoria', 'categoría', 'rubro', 'descripcion', 'tipo', 'unidad', 'cantidad', 'veces_periodo', 'precio', 'precio_unitario', 'estado', 'observacion', 'observación'].includes(h)
      );

      const imported = [];

      for (let i = 1; i < lines.length; i++) {
        const cols = lines[i].split(separator).map((c) => c.replace(/^"|"$/g, '').trim());
        const itemData = {};

        if (hasNamedHeaders) {
          rawHeaders.forEach((h, idx) => {
            if (h === 'codigo' || h === 'codigo_covenin') itemData.codigo = cols[idx];
            else if (h === 'categoria' || h === 'categoría' || h === 'rubro') itemData.categoria = cols[idx];
            else if (h === 'descripcion') itemData.descripcion = cols[idx];
            else if (h === 'tipo') itemData.tipo = cols[idx];
            else if (h === 'unidad') itemData.unidad = cols[idx];
            else if (h === 'cantidad') itemData.cantidad = cols[idx];
            else if (h === 'veces_periodo' || h === 'vecesperiodo') itemData.veces_periodo = cols[idx];
            else if (h === 'precio' || h === 'precio_unitario') itemData.precio = cols[idx];
            else if (h === 'estado') itemData.estado = cols[idx];
            else if (h === 'observacion' || h === 'observación') itemData.observacion = cols[idx];
          });
        } else {
          const offset = cols.length >= 7 ? 1 : 0;
          itemData.codigo = cols[offset] || '';
          itemData.categoria = cols[offset + 1] || 'General';
          itemData.descripcion = cols[offset + 2] || '';
          itemData.unidad = UNIDADES_COVENIN.includes(cols[offset + 3]) ? cols[offset + 3] : 'und';
          itemData.cantidad = parseNumericValue(cols[offset + 4], 0);
          itemData.precio = parseNumericValue(cols[offset + 5], 0);
        }

        if (itemData.codigo || itemData.descripcion) {
          imported.push(createPartidaObject(itemData));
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
      if (els.csvFileInput) els.csvFileInput.value = '';
      closeMobileSidebar();
    };
    reader.readAsText(file, 'UTF-8');
  }

  function clearAllForm() {
    const metaForm = document.getElementById('project-meta-form');
    if (metaForm) metaForm.reset();
    if (els.observaciones) els.observaciones.value = '';
    if (els.porcentajeIva) els.porcentajeIva.value = String(getDefaultRate());
    setTodayDates();
    partidas = [createPartidaObject()];
    renderTable();
    recalculateTotals();
    markAsDraft();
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

    if (els.csvFileInput) {
      els.csvFileInput.addEventListener('change', handleCsvImport);
    }

    const btnPrint = document.getElementById('btn-print');
    if (btnPrint) {
      btnPrint.addEventListener('click', () => {
        closeMobileSidebar();
        window.print();
      });
    }

    const btnClearForm = document.getElementById('btn-clear-form');
    if (btnClearForm) btnClearForm.addEventListener('click', clearAllForm);

    if (els.btnSaveBudget) {
      els.btnSaveBudget.addEventListener('click', saveBudgetToStorage);
    }

    if (els.rifContratista) {
      els.rifContratista.addEventListener('input', handleRifMask);
    }

    if (els.moneda) {
      els.moneda.addEventListener('change', () => {
        renderTable();
        recalculateTotals();
      });
    }

    if (els.porcentajeIva) {
      els.porcentajeIva.addEventListener('input', recalculateTotals);
      els.porcentajeIva.addEventListener('change', () => {
        const val = parseFloat(els.porcentajeIva.value) || 0;
        els.porcentajeIva.value = Math.min(100, Math.max(0, val));
        recalculateTotals();
      });
    }

    if (els.searchPartidas) {
      els.searchPartidas.addEventListener('input', renderTable);
    }

    if (els.tbody) {
      els.tbody.addEventListener('input', (e) => {
        const target = e.target;
        const id = target.dataset.id;
        const field = target.dataset.field;
        if (!id || !field) return;
        const item = partidas.find((p) => p.id === id);
        if (!item) return;

        item[field] = target.value;
        recalculateTotals();
        markAsDraft();
      });

      els.tbody.addEventListener('change', (e) => {
        const target = e.target;
        const id = target.dataset.id;
        const field = target.dataset.field;
        if (!id || !field) return;
        const item = partidas.find((p) => p.id === id);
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
      btnCloseHistory.addEventListener('click', () => {
        setHistoryModalOpen(false);
      });
    }

    if (els.historyModal) {
      els.historyModal.addEventListener('click', (e) => {
        if (e.target === els.historyModal) {
          setHistoryModalOpen(false);
        }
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
