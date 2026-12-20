(() => {
  'use strict';

  // URL de implementación Web App (/exec) de Google Apps Script
  const APPS_SCRIPT_URL = 'https://script.google.com/macros/s/AKfycbxssD0QJRvcnYRScCXyYsj44_NZSVveDVXc_2T0fSlZfhzGwj_tsaQCJhN6fYp_0p6mpQ/exec';

  let records = [];
  let isLoading = false;

  const els = {
    currentDate: document.getElementById('current-date'),
    savedCount: document.getElementById('saved-count'),
    statusBadge: document.getElementById('report-status-badge'),
    sheetsStatusDot: document.getElementById('sheets-status-dot'),
    sheetsStatusText: document.getElementById('sheets-status-text'),

    // Campos de detalle
    nControl: document.getElementById('n-control'),
    timestamp: document.getElementById('timestamp'),
    fechaInicio: document.getElementById('fecha-inicio'),
    fechaCulminacion: document.getElementById('fecha-culminacion'),
    empresa: document.getElementById('empresa'),
    contrato: document.getElementById('contrato'),
    ods: document.getElementById('ods'),
    lugar: document.getElementById('lugar'),
    dptoSolicitante: document.getElementById('dpto-solicitante'),
    personaSolicitante: document.getElementById('persona-solicitante'),
    nViajes: document.getElementById('n-viajes'),
    sitioCarga: document.getElementById('sitio-carga'),
    sitioDescarga: document.getElementById('sitio-descarga'),
    horasOperativas: document.getElementById('horas-operativas'),
    horasEspera: document.getElementById('horas-espera'),
    fueraServicio: document.getElementById('fuera-servicio'),
    totalHoras: document.getElementById('total-horas'),
    novedad: document.getElementById('novedad'),
    charlaSiaho: document.getElementById('charla-siaho'),
    incidente: document.getElementById('incidente'),
    equipos: document.getElementById('equipos'),
    personal: document.getElementById('personal'),
    observaciones: document.getElementById('observaciones'),

    // Tabla y buscador
    searchReportes: document.getElementById('search-reportes'),
    btnRefreshReportes: document.getElementById('btn-refresh-reportes'),
    tbodyReportes: document.getElementById('reportes-tbody'),
    reportesFooterInfo: document.getElementById('reportes-footer-info'),

    // Estadísticas y totales
    statTotalReportes: document.getElementById('stat-total-reportes'),
    statSiahoSi: document.getElementById('stat-siaho-si'),
    statIncidentes: document.getElementById('stat-incidentes'),
    summaryHorasOp: document.getElementById('summary-horas-op'),
    summaryHorasEspera: document.getElementById('summary-horas-espera'),
    summaryFueraServicio: document.getElementById('summary-fuera-servicio'),
    summaryViajes: document.getElementById('summary-viajes'),
    summaryTotalHoras: document.getElementById('summary-total-horas'),

    // Modal y toast
    historyModal: document.getElementById('history-modal'),
    historyListContainer: document.getElementById('history-list-container'),
    toastContainer: document.getElementById('toast-container')
  };

  function setStatus(online, text) {
    if (els.sheetsStatusText) {
      els.sheetsStatusText.textContent = text || (online ? 'Conectado a Google Sheets' : 'Sin conexión a Sheets');
    }
    if (els.sheetsStatusDot) {
      els.sheetsStatusDot.style.backgroundColor = online ? '#10b981' : '#ef4444';
    }
  }

  function showToast(message, type = 'info') {
    if (!els.toastContainer) return;
    const toast = document.createElement('div');
    toast.className = `toast ${type}`;
    toast.textContent = message;
    els.toastContainer.appendChild(toast);
    setTimeout(() => toast.remove(), 3500);
  }

  function escapeHtml(text) {
    return String(text ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function toNumber(val) {
    if (typeof val === 'number') return Number.isFinite(val) ? val : 0;
    const cleaned = String(val ?? '').trim().replace(',', '.');
    const n = Number(cleaned);
    return Number.isFinite(n) ? n : 0;
  }

  function normalizeDateInput(val) {
    if (!val) return '';
    const str = String(val).trim();
    const iso = str.match(/^(\d{4})-(\d{2})-(\d{2})/);
    if (iso) return `${iso[1]}-${iso[2]}-${iso[3]}`;
    const dmy = str.match(/^(\d{1,2})[\/\-](\d{1,2})[\/\-](\d{4})/);
    if (dmy) return `${dmy[3]}-${dmy[2].padStart(2, '0')}-${dmy[1].padStart(2, '0')}`;
    const parsed = new Date(str);
    if (Number.isNaN(parsed.getTime())) return '';
    return `${parsed.getFullYear()}-${String(parsed.getMonth() + 1).padStart(2, '0')}-${String(parsed.getDate()).padStart(2, '0')}`;
  }

  function pick(obj, keys, fallback = '') {
    for (const k of keys) {
      if (obj && obj[k] !== undefined && obj[k] !== null && obj[k] !== '') {
        return obj[k];
      }
    }
    return fallback;
  }

  function extractRecordsPayload(data) {
    if (Array.isArray(data)) return data;
    if (!data || typeof data !== 'object') return null;
    const candidates = [data.records, data.data, data.items, data.reportes, data.rows];
    return candidates.find((arr) => Array.isArray(arr)) || null;
  }

  function normalizeRecord(raw) {
    const src = raw && typeof raw.meta === 'object' && raw.meta !== null ? { ...raw, ...raw.meta } : (raw || {});
    return {
      timestamp: String(pick(src, ['Timestamp', 'timestamp', 'savedAt'])),
      nControl: String(pick(src, ['N° Control', 'nControl', 'n_control', 'numeroControl', 'codigoObra', 'id'])),
      empresa: String(pick(src, ['Empresa', 'empresa', 'empresaContratista'])),
      contrato: String(pick(src, ['Contrato', 'contrato'])),
      ods: String(pick(src, ['ODS', 'ods'])),
      lugar: String(pick(src, ['Lugar', 'lugar', 'ubicacionObra'])),
      dptoSolicitante: String(pick(src, ['Dpto. Solicitante', 'dptoSolicitante', 'dpto_solicitante'])),
      personaSolicitante: String(pick(src, ['Persona Solicitante', 'personaSolicitante', 'persona_solicitante'])),
      fechaInicio: String(pick(src, ['Fecha Inicio', 'fechaInicio', 'fecha_inicio', 'fechaPresupuesto'])),
      fechaCulminacion: String(pick(src, ['Fecha Culminación', 'fechaCulminacion', 'fecha_culminacion'])),
      horasOperativas: toNumber(pick(src, ['Horas Operativas', 'horasOperativas', 'horas_operativas'], 0)),
      horasEspera: toNumber(pick(src, ['Horas Espera', 'horasEspera', 'horas_espera'], 0)),
      fueraServicio: toNumber(pick(src, ['Fuera de Servicio', 'fueraServicio', 'fuera_servicio'], 0)),
      totalHoras: toNumber(pick(src, ['Total Horas', 'totalHoras', 'total_horas'], 0)),
      nViajes: toNumber(pick(src, ['N° Viajes', 'nViajes', 'n_viajes', 'viajes'], 0)),
      sitioCarga: String(pick(src, ['Sitio Carga', 'sitioCarga', 'sitio_carga'])),
      sitioDescarga: String(pick(src, ['Sitio Descarga', 'sitioDescarga', 'sitio_descarga'])),
      novedad: String(pick(src, ['Novedad', 'novedad'])),
      charlaSiaho: String(pick(src, ['Charla SIAHO', 'charlaSiaho', 'charla_siaho'])),
      incidente: String(pick(src, ['Incidente', 'incidente'])),
      equipos: String(pick(src, ['Equipos', 'equipos'])),
      personal: String(pick(src, ['Personal', 'personal'])),
      observaciones: String(pick(src, ['Observaciones', 'observaciones', 'observacion']))
    };
  }

  async function fetchSheetData({ silent = false } = {}) {
    if (!APPS_SCRIPT_URL) {
      setStatus(false, 'Falta APPS_SCRIPT_URL');
      return;
    }

    isLoading = true;
    renderTable();

    try {
      const url = `${APPS_SCRIPT_URL}?action=history&_t=${Date.now()}`;
      const res = await fetch(url, { method: 'GET' });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);

      const data = await res.json();
      if (data && data.ok === false) {
        throw new Error(data.error || 'Respuesta inválida de Apps Script');
      }

      const rawList = extractRecordsPayload(data);
      if (!rawList) {
        throw new Error('La respuesta del script no contiene un arreglo de registros');
      }

      records = rawList.map(normalizeRecord);

      if (els.savedCount) els.savedCount.textContent = records.length;
      setStatus(true, `Sincronizado (${records.length} reportes)`);
      if (!silent) showToast('Reportes actualizados desde Apps Script.', 'success');
    } catch (err) {
      setStatus(false, 'Error al conectar con Apps Script');
      if (!silent) showToast(`Error: ${err.message}`, 'error');
    } finally {
      isLoading = false;
      renderTable();
      recalculateSummary();
    }
  }

  function getFilteredRecords() {
    const q = (els.searchReportes ? els.searchReportes.value : '').trim().toLowerCase();
    if (!q) return records.map((rec, idx) => ({ rec, idx }));

    return records
      .map((rec, idx) => ({ rec, idx }))
      .filter(({ rec }) => {
        const haystack = [
          rec.nControl,
          rec.empresa,
          rec.contrato,
          rec.ods,
          rec.lugar,
          rec.fechaInicio,
          rec.sitioCarga,
          rec.sitioDescarga,
          rec.novedad,
          rec.equipos,
          rec.personal,
          rec.observaciones
        ].join(' ').toLowerCase();
        return haystack.includes(q);
      });
  }

  function renderTable() {
    if (!els.tbodyReportes) return;

    if (isLoading) {
      els.tbodyReportes.innerHTML =
        '<tr><td colspan="15" class="text-center" style="padding:24px; color:#64748b;">Cargando reportes desde Google Apps Script...</td></tr>';
      return;
    }

    const filtered = getFilteredRecords();
    if (!filtered.length) {
      els.tbodyReportes.innerHTML =
        '<tr><td colspan="15" class="text-center" style="padding:24px; color:#64748b;">No se encontraron reportes.</td></tr>';
      if (els.reportesFooterInfo) els.reportesFooterInfo.textContent = 'Mostrando 0 reportes diarios.';
      return;
    }

    els.tbodyReportes.innerHTML = filtered
      .map(({ rec, idx }, i) => `
        <tr>
          <td class="text-center"><span class="item-number-badge">${String(i + 1).padStart(2, '0')}</span></td>
          <td class="cell-mono"><strong>${escapeHtml(rec.nControl)}</strong></td>
          <td>${escapeHtml(rec.fechaInicio)}</td>
          <td>${escapeHtml(rec.empresa)}</td>
          <td class="cell-mono">${escapeHtml(rec.contrato)}</td>
          <td class="cell-mono">${escapeHtml(rec.ods)}</td>
          <td>${escapeHtml(rec.lugar)}</td>
          <td class="text-center">${rec.horasOperativas}</td>
          <td class="text-center"><strong>${rec.totalHoras}</strong></td>
          <td class="text-center">${rec.nViajes}</td>
          <td>${escapeHtml(rec.sitioCarga)} → ${escapeHtml(rec.sitioDescarga)}</td>
          <td class="text-center">${escapeHtml(rec.charlaSiaho)}</td>
          <td class="text-center">${escapeHtml(rec.incidente)}</td>
          <td>${escapeHtml(rec.novedad)}</td>
          <td class="text-center no-print">
            <button type="button" class="btn btn-outline-primary" style="padding:4px 10px; font-size:0.75rem;" data-load-idx="${idx}">Ver</button>
          </td>
        </tr>
      `)
      .join('');

    if (els.reportesFooterInfo) {
      els.reportesFooterInfo.textContent = `Mostrando ${filtered.length} de ${records.length} reportes diarios.`;
    }
  }

  function recalculateSummary() {
    const filtered = getFilteredRecords();
    let horasOp = 0;
    let horasEspera = 0;
    let fueraServicio = 0;
    let totalHoras = 0;
    let totalViajes = 0;
    let siahoSi = 0;
    let incidentes = 0;

    filtered.forEach(({ rec }) => {
      horasOp += rec.horasOperativas;
      horasEspera += rec.horasEspera;
      fueraServicio += rec.fueraServicio;
      totalHoras += rec.totalHoras;
      totalViajes += rec.nViajes;
      if (String(rec.charlaSiaho).trim().toLowerCase().startsWith('s')) siahoSi += 1;
      if (String(rec.incidente).trim().toLowerCase().startsWith('s')) incidentes += 1;
    });

    if (els.statTotalReportes) els.statTotalReportes.textContent = filtered.length;
    if (els.statSiahoSi) els.statSiahoSi.textContent = siahoSi;
    if (els.statIncidentes) els.statIncidentes.textContent = incidentes;

    if (els.summaryHorasOp) els.summaryHorasOp.textContent = `${horasOp} h`;
    if (els.summaryHorasEspera) els.summaryHorasEspera.textContent = `${horasEspera} h`;
    if (els.summaryFueraServicio) els.summaryFueraServicio.textContent = `${fueraServicio} h`;
    if (els.summaryViajes) els.summaryViajes.textContent = totalViajes;
    if (els.summaryTotalHoras) els.summaryTotalHoras.textContent = `${totalHoras} h`;
  }

  function loadRecordIntoForm(index) {
    const rec = records[index];
    if (!rec) return;

    els.nControl.value = rec.nControl;
    els.timestamp.value = rec.timestamp;
    els.fechaInicio.value = normalizeDateInput(rec.fechaInicio);
    els.fechaCulminacion.value = normalizeDateInput(rec.fechaCulminacion);
    els.empresa.value = rec.empresa;
    els.contrato.value = rec.contrato;
    els.ods.value = rec.ods;
    els.lugar.value = rec.lugar;
    els.dptoSolicitante.value = rec.dptoSolicitante;
    els.personaSolicitante.value = rec.personaSolicitante;
    els.nViajes.value = rec.nViajes;
    els.sitioCarga.value = rec.sitioCarga;
    els.sitioDescarga.value = rec.sitioDescarga;
    els.horasOperativas.value = rec.horasOperativas;
    els.horasEspera.value = rec.horasEspera;
    els.fueraServicio.value = rec.fueraServicio;
    els.totalHoras.value = rec.totalHoras;
    els.novedad.value = rec.novedad;
    els.charlaSiaho.value = rec.charlaSiaho;
    els.incidente.value = rec.incidente;
    els.equipos.value = rec.equipos;
    els.personal.value = rec.personal;
    els.observaciones.value = rec.observaciones;

    if (els.statusBadge) {
      els.statusBadge.textContent = `Control #${rec.nControl}`;
      els.statusBadge.classList.add('saved');
    }

    if (els.historyModal) els.historyModal.classList.remove('open');
    showToast(`Reporte #${rec.nControl} cargado.`, 'success');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  function clearForm() {
    document.getElementById('report-detail-form').reset();
    if (els.statusBadge) {
      els.statusBadge.textContent = 'Sin selección';
      els.statusBadge.classList.remove('saved');
    }
    showToast('Vista limpiada.');
  }

  function renderHistoryModal() {
    if (!els.historyListContainer) return;
    if (!records.length) {
      els.historyListContainer.innerHTML =
        '<p style="color:#64748b; text-align:center; padding:24px 0;">No hay registros cargados.</p>';
      return;
    }

    els.historyListContainer.innerHTML = records
      .map((rec, idx) => `
        <div class="history-item">
          <div class="history-meta" style="flex:1;">
            <h4>N° Control ${escapeHtml(rec.nControl)} — ${escapeHtml(rec.empresa)}</h4>
            <p>${escapeHtml(rec.contrato)} • ODS: ${escapeHtml(rec.ods)}</p>
            <p style="font-size:0.75rem; color:#64748b;">
              Fecha: ${escapeHtml(rec.fechaInicio)} • Total Horas: ${rec.totalHoras} • Viajes: ${rec.nViajes}
            </p>
          </div>
          <div class="history-actions">
            <button type="button" class="btn btn-primary" data-load-idx="${idx}">Ver</button>
          </div>
        </div>
      `)
      .join('');
  }

  function exportToCsv() {
    const filtered = getFilteredRecords();
    const headers = [
      'Timestamp', 'N° Control', 'Empresa', 'Contrato', 'ODS', 'Lugar',
      'Dpto. Solicitante', 'Persona Solicitante', 'Fecha Inicio', 'Fecha Culminación',
      'Horas Operativas', 'Horas Espera', 'Fuera de Servicio', 'Total Horas',
      'N° Viajes', 'Sitio Carga', 'Sitio Descarga', 'Novedad', 'Charla SIAHO',
      'Incidente', 'Equipos', 'Personal', 'Observaciones'
    ];

    const csvCell = (v) => `"${String(v ?? '').replace(/"/g, '""')}"`;
    const rows = filtered.map(({ rec }) => [
      csvCell(rec.timestamp), csvCell(rec.nControl), csvCell(rec.empresa),
      csvCell(rec.contrato), csvCell(rec.ods), csvCell(rec.lugar),
      csvCell(rec.dptoSolicitante), csvCell(rec.personaSolicitante),
      csvCell(rec.fechaInicio), csvCell(rec.fechaCulminacion),
      rec.horasOperativas, rec.horasEspera, rec.fueraServicio, rec.totalHoras,
      rec.nViajes, csvCell(rec.sitioCarga), csvCell(rec.sitioDescarga),
      csvCell(rec.novedad), csvCell(rec.charlaSiaho), csvCell(rec.incidente),
      csvCell(rec.equipos), csvCell(rec.personal), csvCell(rec.observaciones)
    ].join(';'));

    const blob = new Blob(['\uFEFF' + [headers.join(';'), ...rows].join('\n')], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = 'Reportes_Diarios_SIGAC.csv';
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
    showToast('Archivo CSV descargado.');
  }

  function bindEvents() {
    document.getElementById('btn-export-csv').addEventListener('click', exportToCsv);
    document.getElementById('btn-print').addEventListener('click', () => window.print());
    document.getElementById('btn-clear-form').addEventListener('click', clearForm);

    if (els.btnRefreshReportes) {
      els.btnRefreshReportes.addEventListener('click', () => fetchSheetData({ silent: false }));
    }

    if (els.searchReportes) {
      els.searchReportes.addEventListener('input', () => {
        renderTable();
        recalculateSummary();
      });
    }

    if (els.tbodyReportes) {
      els.tbodyReportes.addEventListener('click', (e) => {
        const btn = e.target.closest('[data-load-idx]');
        if (btn) loadRecordIntoForm(Number(btn.dataset.loadIdx));
      });
    }

    document.getElementById('btn-open-history').addEventListener('click', () => {
      renderHistoryModal();
      els.historyModal.classList.add('open');
    });

    document.getElementById('btn-close-history').addEventListener('click', () => {
      els.historyModal.classList.remove('open');
    });

    els.historyModal.addEventListener('click', (e) => {
      if (e.target === els.historyModal) els.historyModal.classList.remove('open');
    });

    els.historyListContainer.addEventListener('click', (e) => {
      const btn = e.target.closest('[data-load-idx]');
      if (btn) loadRecordIntoForm(Number(btn.dataset.loadIdx));
    });
  }

  function init() {
    if (els.currentDate) {
      els.currentDate.textContent = new Date().toLocaleDateString('es-VE', {
        weekday: 'long', year: 'numeric', month: 'long', day: 'numeric'
      });
    }
    bindEvents();
    fetchSheetData({ silent: true });
  }

  init();
})();
