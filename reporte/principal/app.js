(() => {
  'use strict';

  // URL de implementación Web App (/exec) de Google Apps Script
  const APPS_SCRIPT_URL =
    'https://script.google.com/macros/s/AKfycbxcHaLKLpy-VshRYEFUtslf3QnafiCfywUlt73sCbu4Va1mDYsio4qY6ly2ZKbGRDGknA/exec';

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
      els.sheetsStatusText.textContent =
        text || (online ? 'Conectado a Google Sheets' : 'Sin conexión a Sheets');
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

  function formatListField(val) {
    if (Array.isArray(val)) {
      return val
        .map((item) => (typeof item === 'string' ? item : JSON.stringify(item)))
        .filter(Boolean)
        .join(' | ');
    }
    return String(val ?? '');
  }

  function extractTicketsPayload(data) {
    if (Array.isArray(data)) return data;
    if (!data || typeof data !== 'object') return null;
    const candidates = [
      data.tickets,
      data.records,
      data.data,
      data.items,
      data.reportes,
      data.rows
    ];
    return candidates.find((arr) => Array.isArray(arr)) || null;
  }

  function normalizeTicket(t) {
    const src = t || {};
    return {
      timestamp: String(src.timestamp ?? src.Timestamp ?? ''),
      fechaFormato: String(src.fechaFormato ?? src['Fecha Formato'] ?? ''),
      nControl: String(src.numeroControl ?? src.nControl ?? src['N° Control'] ?? ''),
      empresa: String(src.empresaContratante ?? src.empresa ?? src.Empresa ?? ''),
      contrato: String(src.numeroContrato ?? src.contrato ?? src.Contrato ?? ''),
      ods: String(src.numeroODS ?? src.ods ?? src.ODS ?? ''),
      lugar: String(src.lugarTrabajo ?? src.lugar ?? src.Lugar ?? ''),
      dptoSolicitante: String(src.dptoSolicitante ?? src['Dpto. Solicitante'] ?? ''),
      personaSolicitante: String(src.personaSolicitante ?? src['Persona Solicitante'] ?? ''),
      fechaInicio: String(src.fechaInicio ?? src['Fecha Inicio'] ?? ''),
      fechaCulminacion: String(src.fechaCulminacion ?? src['Fecha Culminación'] ?? ''),
      horasOperativas: toNumber(src.horasOperativas ?? src['Horas Operativas']),
      horasEspera: toNumber(src.horasEspera ?? src['Horas Espera']),
      fueraServicio: toNumber(
        src.horasFueraServicio ?? src.fueraServicio ?? src['Fuera de Servicio']
      ),
      totalHoras: toNumber(src.totalHoras ?? src['Total Horas']),
      nViajes: toNumber(src.numViajes ?? src.nViajes ?? src['N° Viajes']),
      sitioCarga: String(src.sitioCarga ?? src['Sitio Carga'] ?? ''),
      sitioDescarga: String(src.sitioDescarga ?? src['Sitio Descarga'] ?? ''),
      novedad: String(src.novedadParada ?? src.novedad ?? src.Novedad ?? ''),
      charlaSiaho: String(src.charlaSiaho ?? src['Charla SIAHO'] ?? ''),
      incidente: String(src.incidenteSiaho ?? src.incidente ?? src.Incidente ?? ''),
      equipos: formatListField(src.equipos ?? src.Equipos),
      personal: formatListField(src.personal ?? src.Personal),
      observaciones: String(src.observaciones ?? src.Observaciones ?? '')
    };
  }

  async function requestTickets(url) {
    const res = await fetch(url, {
      method: 'GET',
      redirect: 'follow'
    });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);

    const text = await res.text();
    let data;
    try {
      data = JSON.parse(text);
    } catch {
      throw new Error('La respuesta de Apps Script no es JSON válido.');
    }

    if (data && (data.ok === false || data.status === 'error')) {
      throw new Error(data.error || data.message || 'Respuesta de error de Apps Script');
    }

    const rawList = extractTicketsPayload(data);
    if (!rawList) {
      throw new Error('La respuesta no contiene el arreglo tickets');
    }

    return rawList;
  }

  async function fetchSheetData({ silent = false } = {}) {
    isLoading = true;
    renderTable();

    try {
      const stamp = Date.now();
      const primaryUrl = `${APPS_SCRIPT_URL}?action=tickets&_t=${stamp}`;
      let rawList;

      try {
        rawList = await requestTickets(primaryUrl);
      } catch (primaryErr) {
        // Respaldo por si el nuevo despliegue responde en la raíz sin ?action=tickets
        const fallbackUrl = `${APPS_SCRIPT_URL}?_t=${stamp}`;
        try {
          rawList = await requestTickets(fallbackUrl);
        } catch {
          throw primaryErr;
        }
      }

      records = rawList.map(normalizeTicket);

      if (els.savedCount) els.savedCount.textContent = records.length;
      setStatus(true, `Sincronizado (${records.length} reportes)`);
      if (!silent) showToast('Reportes actualizados desde Google Sheets.', 'success');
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
          rec.fechaFormato,
          rec.sitioCarga,
          rec.sitioDescarga,
          rec.novedad,
          rec.equipos,
          rec.personal,
          rec.observaciones
        ]
          .join(' ')
          .toLowerCase();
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
      .map(
        ({ rec, idx }, i) => `
        <tr>
          <td class="text-center"><span class="item-number-badge">${String(i + 1).padStart(2, '0')}</span></td>
          <td class="cell-mono"><strong>${escapeHtml(rec.nControl)}</strong></td>
          <td>${escapeHtml(rec.fechaFormato || rec.fechaInicio)}</td>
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
      `
      )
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
      .map(
        (rec, idx) => `
        <div class="history-item">
          <div class="history-meta" style="flex:1;">
            <h4>N° Control ${escapeHtml(rec.nControl)} — ${escapeHtml(rec.empresa)}</h4>
            <p>${escapeHtml(rec.contrato)} • ODS: ${escapeHtml(rec.ods)}</p>
            <p style="font-size:0.75rem; color:#64748b;">
              Fecha: ${escapeHtml(rec.fechaFormato || rec.fechaInicio)} • Total Horas: ${rec.totalHoras} • Viajes: ${rec.nViajes}
            </p>
          </div>
          <div class="history-actions">
            <button type="button" class="btn btn-primary" data-load-idx="${idx}">Ver</button>
          </div>
        </div>
      `
      )
      .join('');
  }

  function exportToCsv() {
    const filtered = getFilteredRecords();
    const headers = [
      'Timestamp', 'Fecha Formato', 'N° Control', 'Empresa', 'Contrato', 'ODS', 'Lugar',
      'Dpto. Solicitante', 'Persona Solicitante', 'Fecha Inicio', 'Fecha Culminación',
      'Horas Operativas', 'Horas Espera', 'Fuera de Servicio', 'Total Horas',
      'N° Viajes', 'Sitio Carga', 'Sitio Descarga', 'Novedad', 'Charla SIAHO',
      'Incidente', 'Equipos', 'Personal', 'Observaciones'
    ];

    const csvCell = (v) => `"${String(v ?? '').replace(/"/g, '""')}"`;
    const rows = filtered.map(({ rec }) =>
      [
        csvCell(rec.timestamp), csvCell(rec.fechaFormato), csvCell(rec.nControl), csvCell(rec.empresa),
        csvCell(rec.contrato), csvCell(rec.ods), csvCell(rec.lugar),
        csvCell(rec.dptoSolicitante), csvCell(rec.personaSolicitante),
        csvCell(rec.fechaInicio), csvCell(rec.fechaCulminacion),
        rec.horasOperativas, rec.horasEspera, rec.fueraServicio, rec.totalHoras,
        rec.nViajes, csvCell(rec.sitioCarga), csvCell(rec.sitioDescarga),
        csvCell(rec.novedad), csvCell(rec.charlaSiaho), csvCell(rec.incidente),
        csvCell(rec.equipos), csvCell(rec.personal), csvCell(rec.observaciones)
      ].join(';')
    );

    const blob = new Blob(['\uFEFF' + [headers.join(';'), ...rows].join('\n')], {
      type: 'text/csv;charset=utf-8;'
    });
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
        weekday: 'long',
        year: 'numeric',
        month: 'long',
        day: 'numeric'
      });
    }
    bindEvents();
    fetchSheetData({ silent: true });
  }

  init();
})();
