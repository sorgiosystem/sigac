(() => {
  'use strict';

  // URL de implementación Web App (/exec) de Google Apps Script
  const APPS_SCRIPT_URL = 'https://script.google.com/macros/s/AKfycbxssD0QJRvcnYRScCXyYsj44_NZSVveDVXc_2T0fSlZfhzGwj_tsaQCJhN6fYp_0p6mpQ/exec';
  const UNIDADES_COVENIN = ['m²', 'm³', 'ml', 'Litro', 'kgf', 'ton', 'und', 'pza', 'pto', 'Global', 'Día', 'Mes', 'hr', 'Persona', 'Cama', 'Equipo', 'Par'];
  const TIPOS_PARTIDA = ['Arranque', 'Diario', 'Mensual', 'Otro'];
  const ESTADOS_PARTIDA = ['Cancelada', 'Confirmado', 'Por confirmar', 'Propuesta', 'Suspendida'];

  // Estado principal de la aplicación
  let partidas = [];
  let historyRecords = [];
  let isLoadingHistory = false;

  // Referencias del DOM (alineadas con index.html)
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

    // Tabla de Reportes Diarios
    searchReportes: document.getElementById('search-reportes'),
    btnRefreshReportes: document.getElementById('btn-refresh-reportes'),
    tbodyReportes: document.getElementById('reportes-tbody'),
    reportesFooterInfo: document.getElementById('reportes-footer-info'),

    // Estadísticas
    statTotalReportes: document.getElementById('stat-total-reportes'),
    statTotalPartidas: document.getElementById('stat-total-partidas'),
    statLastReport: document.getElementById('stat-last-report'),

    // Resumen Financiero
    summarySubtotal: document.getElementById('summary-subtotal'),
    summaryIvaRate: document.getElementById('summary-iva-rate'),
    summaryIva: document.getElementById('summary-iva'),
    summaryGrandTotal: document.getElementById('summary-grand-total'),

    // Modal y notificaciones
    historyModal: document.getElementById('history-modal'),
    historyListContainer: document.getElementById('history-list-container'),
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

  function clampIvaRate(raw) {
    const num = parseFloat(raw);
    if (!Number.isFinite(num)) return 0;
    return Math.min(100, Math.max(0, num));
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

  function init() {
    setTodayDates();
    bindEvents();
    updateSavedCounter();
    refreshSheetsConnectionIndicator();
    renderReportesTable();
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
    const currency = currencyOverride || (els.moneda.value === 'USD' ? 'USD' : 'Bs.');
    const formatted = Number(amount || 0).toLocaleString('es-VE', {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2
    });
    return `${currency} ${formatted}`;
  }

  function formatDateLabel(isoOrDate) {
    if (!isoOrDate) return '—';
    const d = new Date(isoOrDate);
    if (isNaN(d.getTime())) return String(isoOrDate);
    return d.toLocaleDateString('es-VE', {
      year: 'numeric',
      month: '2-digit',
      day: '2-digit'
    });
  }

  function escapeHtml(text) {
    return String(text || '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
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

    const rawEstado = String(data.estado || data.Estado || 'Confirmado').trim();
    const matchedEstado = ESTADOS_PARTIDA.find((e) => e.toLowerCase() === rawEstado.toLowerCase());

    const rawObs =
      data.observacion !== undefined
        ? data.observacion
        : data.Observacion !== undefined
          ? data.Observacion
          : data.Observación;

    const uid =
      typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
        ? crypto.randomUUID()
        : `row_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;

    return {
      id: uid,
      codigo: String(data.codigo || data.Codigo_COVENIN || '').trim(),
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

  function calculatePartidaTotal(partida) {
    const cantidad = Number(partida.cantidad) || 0;
    const vecesPeriodo = Number(partida.veces_periodo) || 1;
    const precio = Number(partida.precio) || 0;
    return cantidad * vecesPeriodo * precio;
  }

  function extractRecordsPayload(data) {
    if (Array.isArray(data)) return data;
    if (!data || typeof data !== 'object') return null;

    const candidates = [data.records, data.data, data.items, data.reportes, data.rows];
    return candidates.find((arr) => Array.isArray(arr)) || null;
  }

  function getRecordKey(rec) {
    if (!rec) return '';
    return String((rec.meta && rec.meta.codigoObra) || rec.id || '').trim();
  }

  function findRecordIndexByKey(key) {
    const target = String(key || '').trim();
    if (!target) return -1;
    return historyRecords.findIndex((rec) => getRecordKey(rec) === target);
  }

  function normalizeSheetRecord(rec, idx) {
    const meta = rec && typeof rec.meta === 'object' && rec.meta !== null ? rec.meta : rec || {};
    const codigo =
      meta.codigoObra ||
      meta.codigo_obra ||
      meta.Codigo_Obra ||
      meta.codigo ||
      rec.id ||
      `REP-${idx + 1}`;

    const fecha =
      rec.fechaPresupuesto ||
      rec.fecha_presupuesto ||
      meta.fechaPresupuesto ||
      meta.fecha_presupuesto ||
      meta.fecha ||
      rec.savedAt ||
      '';

    const rawPartidas = Array.isArray(rec.partidas)
      ? rec.partidas
      : Array.isArray(meta.partidas)
        ? meta.partidas
        : [];

    const montoRaw =
      rec.grandTotal ??
      rec.total ??
      meta.grandTotal ??
      meta.montoTotal ??
      meta.monto_total ??
      0;

    return {
      ...rec,
      id: codigo,
      fechaPresupuesto: fecha,
      meta: {
        codigoObra: codigo,
        fechaPresupuesto: normalizeDateInputValue(fecha),
        plazoEjecucion: meta.plazoEjecucion ?? meta.plazo_ejecucion ?? meta.plazo ?? '',
        moneda: meta.moneda === 'USD' ? 'USD' : 'Bs.',
        enteContratante: meta.enteContratante || meta.ente_contratante || meta.ente || '',
        ubicacionObra: meta.ubicacionObra || meta.ubicacion_obra || meta.ubicacion || '',
        objetoObra: meta.objetoObra || meta.objeto_obra || meta.objeto || meta.descripcion || '',
        empresaContratista:
          meta.empresaContratista || meta.empresa_contratista || meta.empresa || meta.contratista || '',
        rifContratista: meta.rifContratista || meta.rif_contratista || meta.rif || '',
        porcentajeIva: clampIvaRate(meta.porcentajeIva ?? meta.porcentaje_iva ?? meta.iva ?? 16),
        observaciones: meta.observaciones || meta.observacion || ''
      },
      partidas: rawPartidas,
      grandTotal: parseNumericValue(montoRaw, 0)
    };
  }

  function getFilteredReportes() {
    const filterText = (els.searchReportes ? els.searchReportes.value : '').trim().toLowerCase();
    if (!filterText) return historyRecords.map((rec, idx) => ({ rec, idx }));

    return historyRecords
      .map((rec, idx) => ({ rec, idx }))
      .filter(({ rec }) => {
        const meta = rec.meta || {};
        const codigo = String(meta.codigoObra || rec.id || '').toLowerCase();
        const empresa = String(meta.empresaContratista || '').toLowerCase();
        const ente = String(meta.enteContratante || '').toLowerCase();
        const objeto = String(meta.objetoObra || '').toLowerCase();
        const fecha = String(rec.fechaPresupuesto || meta.fechaPresupuesto || '').toLowerCase();
        return (
          codigo.includes(filterText) ||
          empresa.includes(filterText) ||
          ente.includes(filterText) ||
          objeto.includes(filterText) ||
          fecha.includes(filterText)
        );
      });
  }

  function renderReportesTable() {
    if (!els.tbodyReportes) return;

    if (isLoadingHistory) {
      els.tbodyReportes.innerHTML =
        '<tr><td colspan="10" class="text-center" style="padding:24px; color:#64748b;">Cargando reportes diarios desde Google Sheets...</td></tr>';
      return;
    }

    const filtered = getFilteredReportes();

    if (!filtered.length) {
      els.tbodyReportes.innerHTML =
        '<tr><td colspan="10" class="text-center" style="padding:24px; color:#64748b;">No se encontraron reportes diarios registrados.</td></tr>';
      if (els.reportesFooterInfo) {
        els.reportesFooterInfo.textContent = 'Mostrando 0 reportes diarios sincronizados.';
      }
      return;
    }

    els.tbodyReportes.innerHTML = filtered
      .map(({ rec, idx }, displayIndex) => {
        const meta = rec.meta || {};
        const codigo = meta.codigoObra || rec.id || `REP-${idx + 1}`;
        const fecha = formatDateLabel(rec.fechaPresupuesto || meta.fechaPresupuesto || rec.savedAt);
        const objeto = meta.objetoObra || 'Sin descripción';
        const empresa = meta.empresaContratista || '—';
        const ente = meta.enteContratante || '—';
        const plazo = meta.plazoEjecucion || '—';
        const currency = meta.moneda === 'USD' ? 'USD' : 'Bs.';
        const partidasCount = Array.isArray(rec.partidas) ? rec.partidas.length : 0;
        const montoTotal = Number(rec.grandTotal || 0);
        const encodedKey = escapeHtml(codigo);

        return `
          <tr>
            <td class="text-center">
              <span class="item-number-badge">${String(displayIndex + 1).padStart(2, '0')}</span>
            </td>
            <td class="cell-mono"><strong>${encodedKey}</strong></td>
            <td>${escapeHtml(fecha)}</td>
            <td>${escapeHtml(objeto)}</td>
            <td>${escapeHtml(empresa)}</td>
            <td>${escapeHtml(ente)}</td>
            <td class="text-center">${escapeHtml(String(plazo))}</td>
            <td class="text-center">${partidasCount}</td>
            <td class="text-right">
              <span class="cell-total-value">${formatCurrency(montoTotal, currency)}</span>
            </td>
            <td class="text-center no-print">
              <div class="row-action-group">
                <button type="button" class="btn btn-outline-primary" style="padding:4px 8px; font-size:0.75rem;" data-report-key="${encodedKey}" data-report-load="${idx}">Cargar</button>
                <button type="button" class="icon-btn delete" data-report-key="${encodedKey}" data-report-delete="${idx}" title="Eliminar reporte">✕</button>
              </div>
            </td>
          </tr>
        `;
      })
      .join('');

    if (els.reportesFooterInfo) {
      els.reportesFooterInfo.textContent = `Mostrando ${filtered.length} de ${historyRecords.length} reportes diarios sincronizados.`;
    }
  }

  function recalculateTotals({ normalizeInput = false } = {}) {
    const filtered = getFilteredReportes();
    let subtotal = 0;
    let totalPartidasCount = 0;
    let lastReportLabel = '—';
    const currencies = new Set();

    filtered.forEach(({ rec }) => {
      subtotal += Number(rec.grandTotal || 0);
      totalPartidasCount += Array.isArray(rec.partidas) ? rec.partidas.length : 0;
      currencies.add((rec.meta && rec.meta.moneda) === 'USD' ? 'USD' : 'Bs.');
    });

    if (filtered.length > 0) {
      const latest = filtered[0].rec;
      lastReportLabel = (latest.meta && latest.meta.codigoObra) || latest.id || '—';
    }

    const ivaRate = clampIvaRate(els.porcentajeIva.value);
    if (normalizeInput) {
      els.porcentajeIva.value = ivaRate;
    }

    const ivaAmount = subtotal * (ivaRate / 100);
    const displayCurrency = currencies.size === 1 ? [...currencies][0] : null;

    if (els.statTotalReportes) els.statTotalReportes.textContent = filtered.length;
    if (els.statTotalPartidas) els.statTotalPartidas.textContent = totalPartidasCount;
    if (els.statLastReport) els.statLastReport.textContent = lastReportLabel;

    els.summarySubtotal.textContent = formatCurrency(subtotal, displayCurrency);
    els.summaryIvaRate.textContent = ivaRate;
    els.summaryIva.textContent = formatCurrency(ivaAmount, displayCurrency);
    els.summaryGrandTotal.textContent = formatCurrency(subtotal + ivaAmount, displayCurrency);
  }

  function markAsDraft() {
    els.statusBadge.textContent = 'Borrador Activo';
    els.statusBadge.classList.remove('saved');
  }

  function markAsSaved() {
    els.statusBadge.textContent = 'Registrado en SIGAC';
    els.statusBadge.classList.add('saved');
  }

  function handleRifMask(e) {
    const raw = e.target.value.toUpperCase().replace(/[^JVEGP0-9]/g, '');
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

  function clearValidationErrors() {
    document.querySelectorAll('#project-meta-form .input-error').forEach((el) => {
      el.classList.remove('input-error');
    });
  }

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

    let firstInvalid = null;
    requiredFields.forEach((field) => {
      if (!field.value.trim()) {
        field.classList.add('input-error');
        if (!firstInvalid) firstInvalid = field;
      } else {
        field.classList.remove('input-error');
      }
    });

    if (firstInvalid) {
      firstInvalid.focus();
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

    const originalText = els.btnSaveBudget.textContent;
    els.btnSaveBudget.disabled = true;
    els.btnSaveBudget.textContent = 'Guardando...';

    try {
      const response = await fetch(targetUrl, {
        method: 'POST',
        headers: { 'Content-Type': 'text/plain;charset=utf-8' },
        body: JSON.stringify({ action: 'save', record })
      });

      if (!response.ok) {
        throw new Error(`HTTP ${response.status}`);
      }

      const data = await response.json();
      if (data && data.ok !== false) {
        markAsSaved();
        refreshSheetsConnectionIndicator(true);
        showToast(`Reporte ${data.codigoObra || record.id} guardado en Google Sheets.`, 'success');
        await fetchBudgetsFromGoogleSheets({ silent: true });
        return true;
      }

      showToast(`Error al guardar en Sheets: ${(data && data.error) || 'respuesta inválida'}`, 'error');
      return false;
    } catch (error) {
      refreshSheetsConnectionIndicator(false);
      showToast('No se pudo guardar en Google Sheets. Verifique la conexión o el script.', 'error');
      return false;
    } finally {
      els.btnSaveBudget.disabled = false;
      els.btnSaveBudget.textContent = originalText;
    }
  }

  async function saveBudgetToStorage() {
    if (!validateForm()) return;

    const subtotal = partidas.reduce(
      (acc, partida) => acc + calculatePartidaTotal(partida),
      0
    );

    const ivaRate = clampIvaRate(els.porcentajeIva.value);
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
      partidas: JSON.parse(JSON.stringify(partidas)),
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
    renderReportesTable();

    try {
      const response = await fetch(`${targetUrl}?action=history&_t=${Date.now()}`, {
        method: 'GET'
      });

      if (!response.ok) {
        throw new Error(`HTTP ${response.status}`);
      }

      const data = await response.json();
      if (data && data.ok === false) {
        throw new Error(data.error || 'Respuesta inválida de Google Sheets');
      }

      const rawList = extractRecordsPayload(data);
      if (!rawList) {
        throw new Error('No se encontró un arreglo de registros en la respuesta de Sheets');
      }

      historyRecords = rawList.map((rec, idx) => normalizeSheetRecord(rec, idx));

      updateSavedCounter();
      refreshSheetsConnectionIndicator(true);
      return historyRecords;
    } catch (error) {
      refreshSheetsConnectionIndicator(false);
      if (!silent) {
        showToast(`No se pudo cargar desde Google Sheets: ${error.message}`, 'error');
      }
      return historyRecords;
    } finally {
      isLoadingHistory = false;
      renderReportesTable();
      recalculateTotals();
    }
  }

  function openHistoryModal() {
    els.historyModal.classList.add('open');
    els.historyModal.setAttribute('aria-hidden', 'false');
  }

  function closeHistoryModal() {
    els.historyModal.classList.remove('open');
    els.historyModal.setAttribute('aria-hidden', 'true');
  }

  function renderHistoryLoading() {
    els.historyListContainer.innerHTML =
      '<p style="color:#64748b; text-align:center; padding:24px 0;">Cargando presupuestos y partidas...</p>';
  }

  function renderHistoryModal(errorMessage = '') {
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
        '<p style="color:#64748b; text-align:center; padding:24px 0;">No existen presupuestos registrados en Google Sheets.</p>';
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
        const partidasCount = Array.isArray(item.partidas) ? item.partidas.length : 0;
        const fechaReg = formatDateLabel(item.fechaPresupuesto || meta.fechaPresupuesto);
        const formattedTotal = Number(item.grandTotal || 0).toLocaleString('es-VE', {
          minimumFractionDigits: 2,
          maximumFractionDigits: 2
        });
        const encodedKey = escapeHtml(codigo);

        return `
          <div class="history-item">
            <div class="history-meta" style="flex:1; min-width:260px;">
              <h4>${encodedKey} — ${escapeHtml(empresa)}</h4>
              <p>${escapeHtml(String(objeto).slice(0, 110))}${String(objeto).length > 110 ? '...' : ''}</p>
              <p>
                <strong>Monto Total:</strong> ${currency} ${formattedTotal} •
                <strong>Partidas:</strong> ${partidasCount} •
                <strong>Plazo:</strong> ${escapeHtml(String(meta.plazoEjecucion || '—'))} días
              </p>
              <p style="font-size:0.75rem; color:#64748b;">
                ${ente ? `${escapeHtml(ente)} • ` : ''}${fechaReg ? `Registrado: ${escapeHtml(fechaReg)}` : ''}
              </p>
            </div>
            <div class="history-actions">
              <button type="button" class="btn btn-primary" data-history-key="${encodedKey}" data-history-load="${idx}">Cargar</button>
              <button type="button" class="btn btn-danger-ghost" data-history-key="${encodedKey}" data-history-delete="${idx}">Eliminar</button>
            </div>
          </div>
        `;
      })
      .join('');
  }

  function loadBudgetFromHistory(index, key = '') {
    const resolvedIndex = key ? findRecordIndexByKey(key) : index;
    const record = historyRecords[resolvedIndex];
    if (!record) return;

    clearValidationErrors();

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
    els.moneda.value = meta.moneda === 'USD' ? 'USD' : 'Bs.';
    els.enteContratante.value = meta.enteContratante || '';
    els.ubicacionObra.value = meta.ubicacionObra || '';
    els.objetoObra.value = meta.objetoObra || '';
    els.empresaContratista.value = meta.empresaContratista || '';
    els.rifContratista.value = meta.rifContratista || '';
    els.porcentajeIva.value = clampIvaRate(meta.porcentajeIva ?? 16);
    els.observaciones.value = meta.observaciones || '';

    partidas = Array.isArray(record.partidas)
      ? record.partidas.map((p) => createPartidaObject(p))
      : [];

    markAsSaved();
    recalculateTotals();
    closeHistoryModal();
    showToast(`Expediente ${els.codigoObra.value || record.id} cargado en el formulario.`, 'success');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  async function deleteBudgetFromHistory(index, key = '', { fromModal = false } = {}) {
    const resolvedIndex = key ? findRecordIndexByKey(key) : index;
    const record = historyRecords[resolvedIndex];
    if (!record) return;

    const targetUrl = getActiveScriptUrl();
    if (!targetUrl) {
      showToast('Falta definir APPS_SCRIPT_URL en app.js.', 'error');
      return;
    }

    const codigo = getRecordKey(record);
    if (fromModal) {
      renderHistoryLoading();
    }

    try {
      const response = await fetch(targetUrl, {
        method: 'POST',
        headers: { 'Content-Type': 'text/plain;charset=utf-8' },
        body: JSON.stringify({ action: 'delete', id: codigo, codigoObra: codigo })
      });

      if (!response.ok) {
        throw new Error(`HTTP ${response.status}`);
      }

      const data = await response.json();
      if (!data || data.ok === false) {
        throw new Error((data && data.error) || 'No se pudo eliminar en Google Sheets');
      }

      await fetchBudgetsFromGoogleSheets({ silent: true });
      if (fromModal) {
        renderHistoryModal();
      }
      showToast(`Registro ${codigo} eliminado de Google Sheets.`, 'success');
    } catch (error) {
      if (fromModal) {
        renderHistoryModal('No se pudo eliminar el registro en Google Sheets.');
      }
      showToast('Error al eliminar en Google Sheets.', 'error');
    }
  }

  function loadSampleProject() {
    clearValidationErrors();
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
        descripcion: 'Demolición de pavimentos de concreto asfáltico con equipo liviano.',
        tipo: 'Arranque',
        unidad: 'm³',
        cantidad: 85.5,
        veces_periodo: 1,
        precio: 1450.0,
        estado: 'Confirmado',
        observacion: 'Requiere permiso de intervención vial.'
      })
    ];

    markAsDraft();
    recalculateTotals();
    showToast('Obra de ejemplo cargada en el formulario.', 'success');
  }

  function exportToCsv() {
    const filtered = getFilteredReportes();
    const headers = [
      'N',
      'Codigo_Expediente',
      'Fecha_Reporte',
      'Objeto_Obra',
      'Empresa_Contratista',
      'Ente_Contratante',
      'Plazo_Dias',
      'Partidas',
      'Monto_Total'
    ];

    const rows = filtered.map(({ rec }, i) => {
      const meta = rec.meta || {};
      return [
        i + 1,
        `"${String(meta.codigoObra || rec.id || '').replace(/"/g, '""')}"`,
        `"${String(rec.fechaPresupuesto || meta.fechaPresupuesto || '').replace(/"/g, '""')}"`,
        `"${String(meta.objetoObra || '').replace(/"/g, '""')}"`,
        `"${String(meta.empresaContratista || '').replace(/"/g, '""')}"`,
        `"${String(meta.enteContratante || '').replace(/"/g, '""')}"`,
        meta.plazoEjecucion || '',
        Array.isArray(rec.partidas) ? rec.partidas.length : 0,
        Number(rec.grandTotal || 0).toFixed(2)
      ].join(';');
    });

    const csvContent = '\uFEFF' + [headers.join(';'), ...rows].join('\n');
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    const filename = 'Reportes_Diarios_SIGAC.csv';

    link.href = url;
    link.setAttribute('download', filename);
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
    showToast(`Archivo ${filename} descargado.`);
  }

  function clearAllForm() {
    clearValidationErrors();
    document.getElementById('project-meta-form').reset();
    els.observaciones.value = '';
    els.porcentajeIva.value = '16';
    setTodayDates();
    partidas = [];
    recalculateTotals({ normalizeInput: true });
    markAsDraft();
    showToast('Formulario reiniciado.');
  }

  function bindEvents() {
    document.getElementById('btn-load-sample').addEventListener('click', loadSampleProject);
    document.getElementById('btn-export-csv').addEventListener('click', exportToCsv);
    document.getElementById('btn-print').addEventListener('click', () => window.print());
    document.getElementById('btn-clear-form').addEventListener('click', clearAllForm);
    els.btnSaveBudget.addEventListener('click', saveBudgetToStorage);

    document.getElementById('project-meta-form').addEventListener('input', (e) => {
      if (e.target.classList.contains('input-error') && e.target.value.trim()) {
        e.target.classList.remove('input-error');
      }
    });

    if (els.btnRefreshReportes) {
      els.btnRefreshReportes.addEventListener('click', async () => {
        await fetchBudgetsFromGoogleSheets({ silent: false });
        showToast('Reportes diarios actualizados.', 'info');
      });
    }

    if (els.searchReportes) {
      els.searchReportes.addEventListener('input', () => {
        renderReportesTable();
        recalculateTotals();
      });
    }

    if (els.tbodyReportes) {
      els.tbodyReportes.addEventListener('click', async (e) => {
        const loadBtn = e.target.closest('[data-report-load]');
        const delBtn = e.target.closest('[data-report-delete]');
        if (loadBtn) {
          loadBudgetFromHistory(Number(loadBtn.dataset.reportLoad), loadBtn.dataset.reportKey || '');
        }
        if (delBtn) {
          await deleteBudgetFromHistory(
            Number(delBtn.dataset.reportDelete),
            delBtn.dataset.reportKey || '',
            { fromModal: false }
          );
        }
      });
    }

    els.rifContratista.addEventListener('input', handleRifMask);
    els.moneda.addEventListener('change', () => recalculateTotals());
    els.porcentajeIva.addEventListener('input', () => recalculateTotals());
    els.porcentajeIva.addEventListener('blur', () => recalculateTotals({ normalizeInput: true }));

    document.getElementById('btn-open-history').addEventListener('click', async () => {
      openHistoryModal();
      renderHistoryLoading();
      await fetchBudgetsFromGoogleSheets({ silent: false });
      renderHistoryModal();
    });

    document.getElementById('btn-close-history').addEventListener('click', closeHistoryModal);

    els.historyModal.addEventListener('click', (e) => {
      if (e.target === els.historyModal) {
        closeHistoryModal();
      }
    });

    els.historyListContainer.addEventListener('click', async (e) => {
      const loadBtn = e.target.closest('[data-history-load]');
      const delBtn = e.target.closest('[data-history-delete]');
      if (loadBtn) {
        loadBudgetFromHistory(Number(loadBtn.dataset.historyLoad), loadBtn.dataset.historyKey || '');
      }
      if (delBtn) {
        await deleteBudgetFromHistory(
          Number(delBtn.dataset.historyDelete),
          delBtn.dataset.historyKey || '',
          { fromModal: true }
        );
      }
    });
  }

  init();
})();
