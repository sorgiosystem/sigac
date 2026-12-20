const STORAGE_KEY = 'sigac_reporte_servicio_history';
const SHEETS_URL_KEY = 'sigac_reporte_servicio_sheets_url';
const TICKETS_SHEETS_URL_KEY = 'sigac_reporte_servicio_tickets_sheets_url';
const DEFAULT_TICKETS_SHEETS_URL = 'https://script.google.com/macros/s/AKfycbxssD0QJRvcnYRScCXyYsj44_NZSVveDVXc_2T0fSlZfhzGwj_tsaQCJhN6fYp_0p6mpQ/exec';

// Datos extraídos directamente de "reporte diario de servicio.xlsx" (Hoja FORMATO 245)
const DEFAULT_EXCEL_DATA = {
  codigoFormato: 'IAZ-MSA3-FOR-__-__-___',
  revision: '00',
  fechaFormato: '01/11/2027',
  numeroControl: '0245',
  empresaContratante: 'HAXCON INTERNATIONAL',
  numeroContrato: 'HAXCON-MSA-3/MO-EQ-26',
  numeroODS: 'HAXCON-MSA-3/MO-EQ-26/1',
  numeroODT: '',
  lugarTrabajo: 'ESTACION O-16',
  dptoSolicitante: 'LOGISTICA OPERACIONAL',
  personaSolicitante: 'YENNY MACHUCA',
  telefonoContacto: '',
  fechaInicio: '2026-12-10',
  fechaCulminacion: '2026-12-11',
  horaSalidaPatio: '',
  horaLlegadaLocacion: '',
  horaSalidaLocacion: '',
  horaLlegadaPatio: '',
  horasOperativas: 12,
  horasEspera: 0,
  horasFueraServicio: 0,
  numViajes: 2,
  volumenBbl: '',
  sitioCarga: 'PCO',
  sitioDescarga: 'J-20/O-16',
  novedadParada: 'Sin novedad',
  charlaSiaho: 'Sí',
  incidenteSiaho: 'No',
  observaciones: 'TICKET DE SERVICIO Nº 050',
  equipos: [
    { descripcion: 'CHUTO', unidad: '67', placa: 'A62CG5A', observacion: '' },
    { descripcion: 'VACUUM', unidad: '', placa: 'A01CO2S', observacion: '' }
  ],
  actividades: [
    { desde: '19:00', hasta: '', actividad: 'EQUIPOS POSICIONADOS EN LA ESTACIÓN DE FLUJO O-16' },
    { desde: '', hasta: '', actividad: 'SE REALIZÓ CHARLA PRE-OPERACIONAL ENTRE EL PERSONAL INVOLUCRADOS EN LAS OPERACIONES' },
    { desde: '', hasta: '', actividad: 'INICIO DE OPERACIONES DE SUCCION Y DESCARGA EN PCO - J-20' },
    { desde: '', hasta: '07:00', actividad: 'SE FINALIZÓ OPERACIONES DE ACHIQUE POR PARTE DE LA GUARDIA NOCTURNA/ CAMBIO DE GUARDIA EN SITIO.' }
  ],
  personal: [
    { nombre: 'ALEJANDRO CEDEÑO', cedula: '13335221', cargo: 'CHOFER/OPERADOR', horas: 12 },
    { nombre: 'KELWIN ORTIZ', cedula: '26896550', cargo: 'AYUDANTE', horas: 12 }
  ]
};

let equipos = [];
let actividades = [];
let personal = [];
let historyRecords = [];
let sheetsTicketsCache = [];
let isFetchingHistory = false;

document.addEventListener('DOMContentLoaded', () => {
  loadHistoryCountFromCache();
  loadSavedSheetsUrl();
  populateForm(DEFAULT_EXCEL_DATA);
  bindEvents();
});

function setModalOpen(modal, open) {
  if (!modal) return;
  modal.classList.toggle('active', open);
  modal.setAttribute('aria-hidden', String(!open));
}

function bindEvents() {
  document.getElementById('btnNuevoReporte').addEventListener('click', crearNuevoReporte);

  document.getElementById('btnAddEquipo').addEventListener('click', () => {
    equipos.push({ descripcion: '', unidad: '', placa: '', observacion: '' });
    renderEquipos();
    updateSummary();
  });
  document.getElementById('btnAddActividad').addEventListener('click', () => {
    actividades.push({ desde: '', hasta: '', actividad: '' });
    renderActividades();
  });
  document.getElementById('btnAddPersonal').addEventListener('click', () => {
    personal.push({ nombre: '', cedula: '', cargo: '', horas: 0 });
    renderPersonal();
    updateSummary();
  });

  ['horasOperativas', 'horasEspera', 'horasFueraServicio', 'numViajes', 'sitioCarga', 'sitioDescarga', 'numeroControl'].forEach(id => {
    document.getElementById(id).addEventListener('input', updateSummary);
  });

  document.getElementById('btnLoadExcelData').addEventListener('click', () => {
    populateForm(DEFAULT_EXCEL_DATA);
    showToast('Datos originales de FORMATO (245) recargados.');
  });
  document.getElementById('btnExportCSV').addEventListener('click', exportCSV);
  document.getElementById('btnPrint').addEventListener('click', () => window.print());
  document.getElementById('btnClearAll').addEventListener('click', clearAll);
  document.getElementById('btnSaveLocal').addEventListener('click', () => saveLocalRecord(false));
  document.getElementById('btnSaveSheets').addEventListener('click', sendToGoogleSheets);

  // Modales
  const historyModal = document.getElementById('historyModal');
  const sheetsModal = document.getElementById('sheetsModal');
  const ticketsSheetsModal = document.getElementById('ticketsSheetsModal');

  document.getElementById('btnOpenHistory').addEventListener('click', () => {
    setModalOpen(historyModal, true);
    fetchHistoryFromSheets();
  });
  document.getElementById('btnCloseHistory').addEventListener('click', () => setModalOpen(historyModal, false));
  historyModal.addEventListener('click', e => { if (e.target === historyModal) setModalOpen(historyModal, false); });

  const searchHistoryInput = document.getElementById('searchHistory');
  if (searchHistoryInput) {
    searchHistoryInput.addEventListener('input', renderHistory);
  }

  document.getElementById('btnOpenSheetsConfig').addEventListener('click', () => setModalOpen(sheetsModal, true));
  document.getElementById('btnCloseSheets').addEventListener('click', () => setModalOpen(sheetsModal, false));
  sheetsModal.addEventListener('click', e => { if (e.target === sheetsModal) setModalOpen(sheetsModal, false); });

  document.getElementById('btnCloseTicketsSheets').addEventListener('click', () => setModalOpen(ticketsSheetsModal, false));
  ticketsSheetsModal.addEventListener('click', e => { if (e.target === ticketsSheetsModal) setModalOpen(ticketsSheetsModal, false); });
  document.getElementById('searchSheetsTicket').addEventListener('input', renderSheetsTickets);
  document.getElementById('btnRefreshSheetsTickets').addEventListener('click', fetchTicketsFromSheets);

  document.getElementById('btnSaveSheetsUrl').addEventListener('click', saveSheetsUrl);
  document.getElementById('btnTestSheets').addEventListener('click', testSheetsConnection);

  // Delegación para cargar tickets desde la otra hoja de Sheets
  document.getElementById('sheetsTicketsList').addEventListener('click', e => {
    const btn = e.target.closest('[data-sheet-index]');
    if (!btn) return;
    const idx = Number(btn.dataset.sheetIndex);
    const ticket = sheetsTicketsCache[idx];
    if (!ticket) return;

    const controlActual = document.getElementById('numeroControl').value.trim();

    populateForm({
      ...ticket,
      fechaFormato: getTodayFormatted(),
      numeroControl: controlActual || ticket.numeroControl || '',
      equipos: Array.isArray(ticket.equipos) ? ticket.equipos : [],
      actividades: Array.isArray(ticket.actividades) ? ticket.actividades : [],
      personal: Array.isArray(ticket.personal) ? ticket.personal : []
    });

    setModalOpen(ticketsSheetsModal, false);
    showToast(`Ticket ${ticket.numeroControl || ''} cargado desde Google Sheets.`);
  });

  document.addEventListener('keydown', e => {
    if (e.key === 'Escape') {
      [historyModal, sheetsModal, ticketsSheetsModal].forEach(m => setModalOpen(m, false));
    }
  });
}

function getMainSheetsUrl() {
  return (localStorage.getItem(SHEETS_URL_KEY) || '').trim();
}

function getTicketsSheetsUrl() {
  return (
    localStorage.getItem(TICKETS_SHEETS_URL_KEY) ||
    DEFAULT_TICKETS_SHEETS_URL ||
    ''
  ).trim();
}

function formatControlNumber(num, prefix = '') {
  const n = Math.max(0, parseInt(num, 10) || 0);
  const width = Math.max(4, String(n).length);
  return `${prefix}${String(n).padStart(width, '0')}`;
}

function extractControlNumber(raw) {
  const match = String(raw || '').match(/(\d+)/);
  return match ? parseInt(match[1], 10) : 0;
}

async function fetchJsonSafe(url) {
  const res = await fetch(url, { cache: 'no-store', redirect: 'follow' });
  const rawText = await res.text();
  if (!res.ok) {
    throw new Error(`HTTP ${res.status}: ${rawText.slice(0, 120)}`);
  }
  try {
    return JSON.parse(rawText);
  } catch {
    throw new Error(`Respuesta no-JSON desde Apps Script: ${rawText.slice(0, 120)}`);
  }
}

function extractHistoryArray(json) {
  if (Array.isArray(json)) return json;
  if (!json || typeof json !== 'object') return [];
  for (const key of ['reportes', 'historial', 'data', 'tickets', 'rows', 'items']) {
    if (Array.isArray(json[key])) return json[key];
  }
  return [];
}

async function fetchNextControlFromReportes() {
  const url = getMainSheetsUrl();
  if (!url) return '';

  try {
    const sep = url.includes('?') ? '&' : '?';
    const json = await fetchJsonSafe(`${url}${sep}action=getUltimoControl`);

    if (typeof json.siguiente === 'number' || (typeof json.siguiente === 'string' && /^\d+$/.test(json.siguiente))) {
      return formatControlNumber(json.siguiente);
    }
    if (json.ultimo !== undefined) {
      return formatControlNumber((parseInt(json.ultimo, 10) || 0) + 1);
    }
    if (json.ultimoControl !== undefined) {
      return formatControlNumber(extractControlNumber(json.ultimoControl) + 1);
    }
    if (Array.isArray(json.tickets) && json.tickets.length) {
      const maxNum = json.tickets.reduce((max, row) => {
        const val = extractControlNumber(row.numeroControl);
        return val > max ? val : max;
      }, 0);
      return formatControlNumber(maxNum + 1);
    }
  } catch (err) {
    console.warn('No se pudo obtener el último N° de control desde Reportes:', err);
  }
  return '';
}

function normalizeTimeValue(val) {
  if (!val) return '';
  const str = String(val).trim();
  const match = str.match(/^(\d{1,2}:\d{2})/);
  return match ? match[1].padStart(5, '0') : '';
}

function normalizeDateValue(val) {
  if (!val) return '';
  if (val instanceof Date && !Number.isNaN(val.getTime())) {
    const yyyy = val.getFullYear();
    const mm = String(val.getMonth() + 1).padStart(2, '0');
    const dd = String(val.getDate()).padStart(2, '0');
    return `${yyyy}-${mm}-${dd}`;
  }
  const str = String(val).trim();
  if (/^\d{4}-\d{2}-\d{2}/.test(str)) return str.slice(0, 10);
  const dmy = str.match(/^(\d{1,2})[/-](\d{1,2})[/-](\d{4})$/);
  if (dmy) {
    return `${dmy[3]}-${dmy[2].padStart(2, '0')}-${dmy[1].padStart(2, '0')}`;
  }
  return '';
}

function normalizeDisplayDate(val) {
  if (!val) return '';
  if (val instanceof Date && !Number.isNaN(val.getTime())) {
    const dd = String(val.getDate()).padStart(2, '0');
    const mm = String(val.getMonth() + 1).padStart(2, '0');
    const yyyy = val.getFullYear();
    return `${dd}/${mm}/${yyyy}`;
  }

  const str = String(val).trim();
  const dmy = str.match(/^(\d{1,2})[/-](\d{1,2})[/-](\d{4})$/);
  if (dmy) {
    return `${dmy[1].padStart(2, '0')}/${dmy[2].padStart(2, '0')}/${dmy[3]}`;
  }

  const ymd = str.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (ymd) {
    return `${ymd[3]}/${ymd[2]}/${ymd[1]}`;
  }

  return str;
}

function getTodayFormatted() {
  return new Date().toLocaleDateString('es-VE', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric'
  });
}

function formatReportDate(rec = {}) {
  if (rec.fechaFormato) return normalizeDisplayDate(rec.fechaFormato);
  if (rec.fechaInicio) return normalizeDisplayDate(rec.fechaInicio);
  if (rec.fechaCulminacion) return normalizeDisplayDate(rec.fechaCulminacion);
  return rec.savedAt || rec.timestamp || 'Sin fecha';
}

function parseJsonField(val, fallback = []) {
  if (Array.isArray(val)) return val;
  if (typeof val === 'string' && val.trim()) {
    try {
      const parsed = JSON.parse(val);
      return Array.isArray(parsed) ? parsed : fallback;
    } catch {
      return fallback;
    }
  }
  return fallback;
}

function mapSheetHistoryRecord(row = {}, index = 0) {
  const op = Number(row.horasOperativas) || 0;
  const esp = Number(row.horasEspera) || 0;
  const fs = Number(row.horasFueraServicio) || 0;
  const totalHoras = Number(row.totalHoras) || (op + esp + fs);
  const fechaInicio = normalizeDateValue(row.fechaInicio);
  const fechaCulminacion = normalizeDateValue(row.fechaCulminacion);

  return {
    id: row.id ?? row.rowNumber ?? index,
    timestamp: row.timestamp || '',
    savedAt: row.savedAt || row.timestamp || '',
    codigoFormato: row.codigoFormato || '',
    revision: row.revision || '',
    fechaFormato: row.fechaFormato ? normalizeDisplayDate(row.fechaFormato) : '',
    numeroControl: String(row.numeroControl || row.control || '').trim(),
    empresaContratante: String(row.empresaContratante || row.contratante || '').trim(),
    numeroContrato: String(row.numeroContrato || row.contrato || '').trim(),
    numeroODS: String(row.numeroODS || row.ods || '').trim(),
    numeroODT: String(row.numeroODT || row.odt || '').trim(),
    lugarTrabajo: String(row.lugarTrabajo || row.lugar || '').trim(),
    dptoSolicitante: String(row.dptoSolicitante || '').trim(),
    personaSolicitante: String(row.personaSolicitante || '').trim(),
    telefonoContacto: String(row.telefonoContacto || '').trim(),
    fechaInicio,
    fechaCulminacion,
    horaSalidaPatio: normalizeTimeValue(row.horaSalidaPatio),
    horaLlegadaLocacion: normalizeTimeValue(row.horaLlegadaLocacion),
    horaSalidaLocacion: normalizeTimeValue(row.horaSalidaLocacion),
    horaLlegadaPatio: normalizeTimeValue(row.horaLlegadaPatio),
    horasOperativas: op,
    horasEspera: esp,
    horasFueraServicio: fs,
    totalHoras,
    numViajes: Number(row.numViajes) || 0,
    volumenBbl: row.volumenBbl || '',
    sitioCarga: String(row.sitioCarga || '').trim(),
    sitioDescarga: String(row.sitioDescarga || '').trim(),
    novedadParada: row.novedadParada || 'Sin novedad',
    charlaSiaho: row.charlaSiaho || 'Sí',
    incidenteSiaho: row.incidenteSiaho || 'No',
    observaciones: String(row.observaciones || '').trim(),
    equipos: parseJsonField(row.equipos, []),
    actividades: parseJsonField(row.actividades, []),
    personal: parseJsonField(row.personal, [])
  };
}

function mapTicketToForm(t = {}) {
  const equiposMapped = [];
  if (t.placaChuto || t.numeroUnidad) {
    equiposMapped.push({
      descripcion: 'CHUTO',
      unidad: String(t.numeroUnidad || ''),
      placa: String(t.placaChuto || ''),
      observacion: t.codigoEquipo ? `Cód: ${t.codigoEquipo}` : ''
    });
  }
  if (t.placaVacuum) {
    equiposMapped.push({
      descripcion: 'VACUUM',
      unidad: '',
      placa: String(t.placaVacuum || ''),
      observacion: t.capacidadBbl ? `${t.capacidadBbl} BBL` : ''
    });
  }

  const personalMapped = [];
  const horasBase = Number(t.totalHoras) || 0;
  if (t.conductor) {
    personalMapped.push({
      nombre: String(t.conductor),
      cedula: String(t.conductorCI || ''),
      cargo: 'CHOFER/OPERADOR',
      horas: horasBase
    });
  }
  if (t.ayudante) {
    personalMapped.push({
      nombre: String(t.ayudante),
      cedula: String(t.ayudanteCI || ''),
      cargo: 'AYUDANTE',
      horas: horasBase
    });
  }

  const actividadesMapped = [];
  if (t.origenLlegada || t.origenSalida) {
    actividadesMapped.push({
      desde: normalizeTimeValue(t.origenLlegada),
      hasta: normalizeTimeValue(t.origenSalida),
      actividad: `OPERACIÓN EN ORIGEN: ${t.origenLocacion || ''}${t.tanqueFosa ? ' / ' + t.tanqueFosa : ''}`.trim()
    });
  }
  if (t.destinoLlegada || t.destinoSalida) {
    actividadesMapped.push({
      desde: normalizeTimeValue(t.destinoLlegada),
      hasta: normalizeTimeValue(t.destinoSalida),
      actividad: `DESCARGA EN DESTINO: ${t.destinoDescarga || ''}`.trim()
    });
  }

  const fluidosText = Array.isArray(t.fluidos)
    ? t.fluidos.join(', ')
    : String(t.fluidos || '');
  const extraObs = [
    t.observaciones || '',
    fluidosText ? `Fluidos: ${fluidosText}` : '',
    t.fluidoOtroTexto ? `Detalle: ${t.fluidoOtroTexto}` : ''
  ].filter(Boolean).join(' | ');

  const fechaIso = normalizeDateValue(t.fecha);
  const controlLimpio = t.numeroControl
    ? String(t.numeroControl).replace(/^N[°º]?\s*/i, '').trim()
    : '';

  return {
    fechaFormato: getTodayFormatted(),
    numeroControl: controlLimpio,
    empresaContratante: t.contratante || t.empresaContratante || '',
    numeroContrato: t.contrato || t.numeroContrato || '',
    numeroODS: t.ods || t.numeroODS || '',
    lugarTrabajo: t.origenLocacion || t.lugarTrabajo || '',
    fechaInicio: fechaIso,
    fechaCulminacion: fechaIso,
    horaSalidaPatio: normalizeTimeValue(t.origenSalida),
    horaLlegadaLocacion: normalizeTimeValue(t.origenLlegada),
    horaSalidaLocacion: normalizeTimeValue(t.destinoLlegada),
    horaLlegadaPatio: normalizeTimeValue(t.destinoSalida),
    horasOperativas: horasBase,
    horasEspera: 0,
    horasFueraServicio: 0,
    totalHoras: horasBase,
    numViajes: Number(t.cantViajes) || 0,
    volumenBbl: t.capacidadBbl || '',
    sitioCarga: t.origenLocacion || '',
    sitioDescarga: t.destinoDescarga || '',
    observaciones: extraObs || (controlLimpio ? `TICKET DE SERVICIO Nº ${controlLimpio}` : ''),
    equipos: equiposMapped.length ? equiposMapped : (Array.isArray(t.equipos) ? t.equipos : []),
    actividades: actividadesMapped.length ? actividadesMapped : (Array.isArray(t.actividades) ? t.actividades : []),
    personal: personalMapped.length ? personalMapped : (Array.isArray(t.personal) ? t.personal : [])
  };
}

async function crearNuevoReporte() {
  populateForm({
    codigoFormato: '',
    revision: '',
    fechaFormato: '',
    numeroControl: '',
    empresaContratante: '',
    numeroContrato: '',
    numeroODS: '',
    numeroODT: '',
    lugarTrabajo: '',
    dptoSolicitante: '',
    personaSolicitante: '',
    telefonoContacto: '',
    fechaInicio: '',
    fechaCulminacion: '',
    horaSalidaPatio: '',
    horaLlegadaLocacion: '',
    horaSalidaLocacion: '',
    horaLlegadaPatio: '',
    horasOperativas: 0,
    horasEspera: 0,
    horasFueraServicio: 0,
    numViajes: 0,
    volumenBbl: '',
    sitioCarga: '',
    sitioDescarga: '',
    novedadParada: 'Sin novedad',
    charlaSiaho: 'Sí',
    incidenteSiaho: 'No',
    observaciones: '',
    equipos: [],
    actividades: [],
    personal: []
  });

  document.getElementById('searchSheetsTicket').value = '';
  setModalOpen(document.getElementById('ticketsSheetsModal'), true);

  const siguienteControl = await fetchNextControlFromReportes();
  if (siguienteControl) {
    document.getElementById('numeroControl').value = siguienteControl;
    updateSummary();
  }

  fetchTicketsFromSheets();
}

async function fetchTicketsFromSheets() {
  const list = document.getElementById('sheetsTicketsList');
  const url = getTicketsSheetsUrl();

  if (!url) {
    list.innerHTML = `
      <div style="text-align:center; padding:20px; color:#64748B;">
        <p style="margin-bottom:10px;">Aún no has configurado la URL de la hoja de tickets en Google Sheets.</p>
        <button type="button" class="btn btn-primary" id="btnOpenSheetsFromEmpty">
          Configurar Google Sheets
        </button>
      </div>
    `;
    document.getElementById('btnOpenSheetsFromEmpty')?.addEventListener('click', () => {
      setModalOpen(document.getElementById('ticketsSheetsModal'), false);
      setModalOpen(document.getElementById('sheetsModal'), true);
    });
    return;
  }

  list.innerHTML = '<p style="color:#64748B; text-align:center; padding:20px;">Buscando tickets en la otra hoja de Google Sheets...</p>';

  try {
    const json = await fetchJsonSafe(url);
    const rawList = extractHistoryArray(json);

    sheetsTicketsCache = rawList
      .filter(row => row && (row.numeroControl || row.id || row.contratante || row.contrato))
      .map(mapTicketToForm);

    renderSheetsTickets();
  } catch (err) {
    console.error('Error fetchTicketsFromSheets:', err);
    list.innerHTML = `
      <p style="color:#DC2626; text-align:center; padding:20px;">
        No se pudo leer los tickets de Google Sheets. Verifique que el Web App esté publicado con acceso para "Cualquier persona".<br>
        <small>${escapeAttr(err.message || '')}</small>
      </p>
    `;
  }
}

function renderSheetsTickets() {
  const list = document.getElementById('sheetsTicketsList');
  const q = document.getElementById('searchSheetsTicket').value.trim().toLowerCase();

  const items = sheetsTicketsCache
    .map((ticket, realIndex) => ({ ticket, realIndex }))
    .filter(({ ticket }) => {
      if (!q) return true;
      return [
        ticket.numeroControl,
        ticket.empresaContratante,
        ticket.lugarTrabajo,
        ticket.sitioDescarga,
        ticket.observaciones,
        ticket.numeroContrato
      ].some(v => String(v || '').toLowerCase().includes(q));
    });

  if (!items.length) {
    list.innerHTML = '<p style="color:#64748B; text-align:center; padding:20px;">No se encontraron tickets en Google Sheets.</p>';
    return;
  }

  list.innerHTML = items.map(({ ticket, realIndex }) => `
    <div class="history-item">
      <div class="history-item-info">
        <strong>${escapeAttr(ticket.numeroControl || 'Sin N° Control')} — ${escapeAttr(ticket.empresaContratante || 'Sin empresa')}</strong>
        <span>${escapeAttr(ticket.fechaInicio || '')} • ${escapeAttr(ticket.lugarTrabajo || '')} • ${Number(ticket.totalHoras) || 0} hrs ${ticket.observaciones ? '• ' + escapeAttr(ticket.observaciones) : ''}</span>
      </div>
      <div class="history-item-actions">
        <button type="button" class="btn btn-outline" data-sheet-index="${realIndex}">Cargar</button>
      </div>
    </div>
  `).join('');
}

function populateForm(data) {
  document.getElementById('codigoFormato').value = data.codigoFormato || '';
  document.getElementById('revision').value = data.revision || '';
  document.getElementById('fechaFormato').value = normalizeDisplayDate(data.fechaFormato || '');
  document.getElementById('numeroControl').value = data.numeroControl || '';
  document.getElementById('empresaContratante').value = data.empresaContratante || '';
  document.getElementById('numeroContrato').value = data.numeroContrato || '';
  document.getElementById('numeroODS').value = data.numeroODS || '';
  document.getElementById('numeroODT').value = data.numeroODT || '';
  document.getElementById('lugarTrabajo').value = data.lugarTrabajo || '';
  document.getElementById('dptoSolicitante').value = data.dptoSolicitante || '';
  document.getElementById('personaSolicitante').value = data.personaSolicitante || '';
  document.getElementById('telefonoContacto').value = data.telefonoContacto || '';
  document.getElementById('fechaInicio').value = normalizeDateValue(data.fechaInicio || '');
  document.getElementById('fechaCulminacion').value = normalizeDateValue(data.fechaCulminacion || '');
  document.getElementById('horaSalidaPatio').value = data.horaSalidaPatio || '';
  document.getElementById('horaLlegadaLocacion').value = data.horaLlegadaLocacion || '';
  document.getElementById('horaSalidaLocacion').value = data.horaSalidaLocacion || '';
  document.getElementById('horaLlegadaPatio').value = data.horaLlegadaPatio || '';
  document.getElementById('horasOperativas').value = data.horasOperativas ?? 0;
  document.getElementById('horasEspera').value = data.horasEspera ?? 0;
  document.getElementById('horasFueraServicio').value = data.horasFueraServicio ?? 0;
  document.getElementById('numViajes').value = data.numViajes ?? 0;
  document.getElementById('volumenBbl').value = data.volumenBbl || '';
  document.getElementById('sitioCarga').value = data.sitioCarga || '';
  document.getElementById('sitioDescarga').value = data.sitioDescarga || '';
  document.getElementById('novedadParada').value = data.novedadParada || 'Sin novedad';
  document.getElementById('charlaSiaho').value = data.charlaSiaho || 'Sí';
  document.getElementById('incidenteSiaho').value = data.incidenteSiaho || 'No';
  document.getElementById('observacionesGenerales').value = data.observaciones || '';

  equipos = JSON.parse(JSON.stringify(data.equipos || []));
  actividades = JSON.parse(JSON.stringify(data.actividades || []));
  personal = JSON.parse(JSON.stringify(data.personal || []));

  renderEquipos();
  renderActividades();
  renderPersonal();
  updateSummary();
}

function renderEquipos() {
  const tbody = document.getElementById('equiposBody');
  tbody.innerHTML = equipos.map((eq, i) => `
    <tr>
      <td class="row-num">${i + 1}</td>
      <td><input type="text" value="${escapeAttr(eq.descripcion)}" data-eq="${i}" data-field="descripcion" placeholder="Ej. CHUTO / VACUUM" /></td>
      <td><input type="text" value="${escapeAttr(eq.unidad)}" data-eq="${i}" data-field="unidad" placeholder="N° unidad" /></td>
      <td><input type="text" value="${escapeAttr(eq.placa)}" data-eq="${i}" data-field="placa" placeholder="Placa o serial" /></td>
      <td><input type="text" value="${escapeAttr(eq.observacion)}" data-eq="${i}" data-field="observacion" placeholder="Nota opcional" /></td>
      <td class="text-right no-print">
        <button type="button" class="btn-delete-row" onclick="removeEquipo(${i})" title="Eliminar">✕</button>
      </td>
    </tr>
  `).join('');

  tbody.querySelectorAll('input').forEach(inp => {
    inp.addEventListener('input', e => {
      equipos[e.target.dataset.eq][e.target.dataset.field] = e.target.value;
    });
  });
}

function renderActividades() {
  const tbody = document.getElementById('actividadesBody');
  tbody.innerHTML = actividades.map((act, i) => `
    <tr>
      <td class="row-num">${i + 1}</td>
      <td><input type="time" value="${escapeAttr(act.desde)}" data-act="${i}" data-field="desde" /></td>
      <td><input type="time" value="${escapeAttr(act.hasta)}" data-act="${i}" data-field="hasta" /></td>
      <td><input type="text" value="${escapeAttr(act.actividad)}" data-act="${i}" data-field="actividad" placeholder="Describa la actividad..." /></td>
      <td class="text-right no-print">
        <button type="button" class="btn-delete-row" onclick="removeActividad(${i})" title="Eliminar">✕</button>
      </td>
    </tr>
  `).join('');

  tbody.querySelectorAll('input').forEach(inp => {
    inp.addEventListener('input', e => {
      actividades[e.target.dataset.act][e.target.dataset.field] = e.target.value;
    });
  });
}

function renderPersonal() {
  const tbody = document.getElementById('personalBody');
  tbody.innerHTML = personal.map((p, i) => `
    <tr>
      <td class="row-num">${i + 1}</td>
      <td><input type="text" value="${escapeAttr(p.nombre)}" data-per="${i}" data-field="nombre" placeholder="Nombre y apellido" /></td>
      <td><input type="text" value="${escapeAttr(p.cedula)}" data-per="${i}" data-field="cedula" placeholder="Cédula" /></td>
      <td><input type="text" value="${escapeAttr(p.cargo)}" data-per="${i}" data-field="cargo" placeholder="Cargo" /></td>
      <td><input type="number" step="0.5" min="0" value="${p.horas}" data-per="${i}" data-field="horas" style="text-align:right; font-weight:700;" /></td>
      <td class="text-right no-print">
        <button type="button" class="btn-delete-row" onclick="removePersonal(${i})" title="Eliminar">✕</button>
      </td>
    </tr>
  `).join('');

  tbody.querySelectorAll('input').forEach(inp => {
    inp.addEventListener('input', e => {
      const field = e.target.dataset.field;
      const val = field === 'horas' ? (parseFloat(e.target.value) || 0) : e.target.value;
      personal[e.target.dataset.per][field] = val;
      if (field === 'horas') updateSummary();
    });
  });
}

window.removeEquipo = (i) => { equipos.splice(i, 1); renderEquipos(); updateSummary(); };
window.removeActividad = (i) => { actividades.splice(i, 1); renderActividades(); };
window.removePersonal = (i) => { personal.splice(i, 1); renderPersonal(); updateSummary(); };

function updateSummary() {
  const op = parseFloat(document.getElementById('horasOperativas').value) || 0;
  const esp = parseFloat(document.getElementById('horasEspera').value) || 0;
  const fs = parseFloat(document.getElementById('horasFueraServicio').value) || 0;
  const totalHoras = op + esp + fs;
  const viajes = document.getElementById('numViajes').value || 0;
  const carga = document.getElementById('sitioCarga').value || '—';
  const descarga = document.getElementById('sitioDescarga').value || '—';
  const horasHombre = personal.reduce((acc, p) => acc + (Number(p.horas) || 0), 0);

  const headerControl = document.getElementById('headerControl');
  if (headerControl) {
    headerControl.textContent = (document.getElementById('numeroControl').value || '0245').replace(/N[°º]\s*/i, '');
  }
  document.getElementById('kpiOperativas').textContent = op;
  document.getElementById('kpiTotalHoras').textContent = totalHoras;
  document.getElementById('kpiViajes').textContent = viajes;
  document.getElementById('kpiRuta').textContent = `${carga} → ${descarga}`;
  document.getElementById('sumEquipos').textContent = equipos.length;
  document.getElementById('sumHorasHombre').textContent = `${horasHombre} hrs`;
  document.getElementById('grandTotalHoras').textContent = `${totalHoras} hrs`;
}

function collectPayload() {
  const op = Number(document.getElementById('horasOperativas').value) || 0;
  const esp = Number(document.getElementById('horasEspera').value) || 0;
  const fs = Number(document.getElementById('horasFueraServicio').value) || 0;

  return {
    timestamp: new Date().toISOString(),
    codigoFormato: document.getElementById('codigoFormato').value,
    revision: document.getElementById('revision').value,
    fechaFormato: normalizeDisplayDate(document.getElementById('fechaFormato').value),
    numeroControl: document.getElementById('numeroControl').value,
    empresaContratante: document.getElementById('empresaContratante').value,
    numeroContrato: document.getElementById('numeroContrato').value,
    numeroODS: document.getElementById('numeroODS').value,
    numeroODT: document.getElementById('numeroODT').value,
    lugarTrabajo: document.getElementById('lugarTrabajo').value,
    dptoSolicitante: document.getElementById('dptoSolicitante').value,
    personaSolicitante: document.getElementById('personaSolicitante').value,
    telefonoContacto: document.getElementById('telefonoContacto').value,
    fechaInicio: document.getElementById('fechaInicio').value,
    fechaCulminacion: document.getElementById('fechaCulminacion').value,
    horaSalidaPatio: document.getElementById('horaSalidaPatio').value,
    horaLlegadaLocacion: document.getElementById('horaLlegadaLocacion').value,
    horaSalidaLocacion: document.getElementById('horaSalidaLocacion').value,
    horaLlegadaPatio: document.getElementById('horaLlegadaPatio').value,
    horasOperativas: op,
    horasEspera: esp,
    horasFueraServicio: fs,
    totalHoras: op + esp + fs,
    numViajes: Number(document.getElementById('numViajes').value) || 0,
    volumenBbl: document.getElementById('volumenBbl').value,
    sitioCarga: document.getElementById('sitioCarga').value,
    sitioDescarga: document.getElementById('sitioDescarga').value,
    novedadParada: document.getElementById('novedadParada').value,
    charlaSiaho: document.getElementById('charlaSiaho').value,
    incidenteSiaho: document.getElementById('incidenteSiaho').value,
    observaciones: document.getElementById('observacionesGenerales').value,
    equipos: JSON.parse(JSON.stringify(equipos)),
    actividades: JSON.parse(JSON.stringify(actividades)),
    personal: JSON.parse(JSON.stringify(personal))
  };
}

// --- CONEXIÓN GOOGLE SHEETS ---
function loadSavedSheetsUrl() {
  const url = getMainSheetsUrl();
  const ticketsUrl = getTicketsSheetsUrl();
  document.getElementById('sheetsUrlInput').value = url;
  const ticketsInput = document.getElementById('ticketsSheetsUrlInput');
  if (ticketsInput) ticketsInput.value = ticketsUrl;
  updateSheetsBadge(Boolean(url));
}

function saveSheetsUrl() {
  const url = document.getElementById('sheetsUrlInput').value.trim();
  localStorage.setItem(SHEETS_URL_KEY, url);

  const ticketsInput = document.getElementById('ticketsSheetsUrlInput');
  if (ticketsInput) {
    const ticketsUrl = ticketsInput.value.trim();
    localStorage.setItem(TICKETS_SHEETS_URL_KEY, ticketsUrl);
  }

  updateSheetsBadge(Boolean(url));
  setModalOpen(document.getElementById('sheetsModal'), false);
  showToast(url ? 'URLs de Google Sheets guardadas.' : 'URL principal eliminada.');
}

function updateSheetsBadge(connected) {
  const badge = document.getElementById('gsStatusBadge');
  const text = document.getElementById('gsStatusText');
  text.textContent = connected ? 'Google Sheets conectado' : 'Sin conectar a Sheets';
  if (badge) {
    badge.style.background = connected ? 'rgba(16, 185, 129, 0.18)' : 'rgba(245, 158, 11, 0.2)';
    badge.style.color = connected ? '#A7F3D0' : '#FDE68A';
  }
}

async function testSheetsConnection() {
  const url = document.getElementById('sheetsUrlInput').value.trim();
  if (!url) return showToast('Ingrese primero una URL de Apps Script.');
  try {
    await fetchJsonSafe(url);
    showToast('Conexión verificada con Google Sheets.');
  } catch (err) {
    showToast('No se pudo verificar la conexión (revise permisos, doGet o CORS).');
  }
}

async function sendToGoogleSheets() {
  const url = getMainSheetsUrl();
  if (!url) {
    setModalOpen(document.getElementById('sheetsModal'), true);
    return showToast('Configure la URL de Google Sheets antes de guardar.');
  }

  const btn = document.getElementById('btnSaveSheets');
  btn.disabled = true;
  btn.textContent = 'ENVIANDO...';

  try {
    const payload = collectPayload();
    const res = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      body: JSON.stringify(payload)
    });

    if (!res.ok) throw new Error(`HTTP ${res.status}`);

    saveLocalRecord(true);
    showToast(`Reporte ${payload.numeroControl || ''} enviado a Google Sheets.`);
  } catch (err) {
    showToast('Error al enviar a Google Sheets. Revise su Web App de Apps Script.');
  } finally {
    btn.disabled = false;
    btn.textContent = 'GUARDAR EN GOOGLE SHEETS';
  }
}

// --- HISTORIAL DESDE GOOGLE SHEETS + RESPALDO LOCAL ---
function readLocalHistory() {
  try {
    const parsed = JSON.parse(localStorage.getItem(STORAGE_KEY) || '[]');
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function loadHistoryCountFromCache() {
  historyRecords = readLocalHistory();
  document.getElementById('historyCount').textContent = historyRecords.length;
}

function saveLocalRecord(silent = false) {
  const current = readLocalHistory();
  const payload = collectPayload();
  payload.id = Date.now();
  payload.savedAt = new Date().toLocaleString('es-VE');
  current.unshift(payload);
  historyRecords = current;
  localStorage.setItem(STORAGE_KEY, JSON.stringify(historyRecords));
  document.getElementById('historyCount').textContent = historyRecords.length;
  if (!silent) showToast(`Reporte ${payload.numeroControl || ''} guardado en historial local.`);
}

async function fetchHistoryFromSheets() {
  if (isFetchingHistory) return;
  isFetchingHistory = true;

  const list = document.getElementById('historyList');
  const url = getMainSheetsUrl();
  const localCache = readLocalHistory();

  if (!url) {
    historyRecords = localCache;
    document.getElementById('historyCount').textContent = historyRecords.length;
    isFetchingHistory = false;

    if (historyRecords.length) {
      renderHistory();
      return;
    }

    list.innerHTML = `
      <div style="text-align:center; padding:20px; color:#64748B;">
        <p style="margin-bottom:10px;">Configure la URL de Google Sheets para consultar el historial en la nube.</p>
        <button type="button" class="btn btn-primary" id="btnOpenSheetsFromHistory">
          Configurar Google Sheets
        </button>
      </div>
    `;
    document.getElementById('btnOpenSheetsFromHistory')?.addEventListener('click', () => {
      setModalOpen(document.getElementById('historyModal'), false);
      setModalOpen(document.getElementById('sheetsModal'), true);
    });
    return;
  }

  list.innerHTML = '<p style="color:#64748B; text-align:center; padding:20px;">Consultando historial en Google Sheets...</p>';

  try {
    const sep = url.includes('?') ? '&' : '?';
    let json = await fetchJsonSafe(`${url}${sep}action=getHistorial`);
    let rawList = extractHistoryArray(json);

    if (!rawList.length && json?.ok !== true) {
      json = await fetchJsonSafe(url);
      rawList = extractHistoryArray(json);
    }

    historyRecords = rawList
      .filter(row => row && typeof row === 'object')
      .map((row, idx) => mapSheetHistoryRecord(row, idx));

    document.getElementById('historyCount').textContent = historyRecords.length;
    renderHistory();
  } catch (err) {
    console.error('Error fetchHistoryFromSheets:', err);
    if (localCache.length) {
      historyRecords = localCache;
      document.getElementById('historyCount').textContent = historyRecords.length;
      showToast('Sin conexión con Sheets; mostrando caché local.');
      renderHistory();
      return;
    }
    list.innerHTML = `
      <p style="color:#DC2626; text-align:center; padding:20px;">
        No se pudo cargar el historial desde Google Sheets.<br>
        <small>${escapeAttr(err.message || 'Revise doGet(), permisos "Cualquier persona" y CORS.')}</small>
      </p>
    `;
  } finally {
    isFetchingHistory = false;
  }
}

function renderHistory() {
  const list = document.getElementById('historyList');
  const q = (document.getElementById('searchHistory')?.value || '').trim().toLowerCase();

  const items = historyRecords
    .map((r, realIndex) => ({ r, realIndex }))
    .filter(({ r }) => {
      if (!q) return true;
      return [
        r.numeroControl,
        r.empresaContratante,
        r.lugarTrabajo,
        r.fechaFormato,
        r.fechaInicio,
        r.observaciones
      ].some(v => String(v || '').toLowerCase().includes(q));
    });

  if (!items.length) {
    list.innerHTML = '<p style="color:#64748B; text-align:center; padding:20px;">No hay reportes para mostrar.</p>';
    return;
  }

  list.innerHTML = items.map(({ r, realIndex }) => {
    const fechaReporte = formatReportDate(r);
    return `
      <div class="history-item">
        <div class="history-item-info">
          <strong>${escapeAttr(r.numeroControl || 'Sin N° Control')} — ${escapeAttr(r.empresaContratante || 'Sin empresa')}</strong>
          <span>Fecha reporte: ${escapeAttr(fechaReporte)} • ${escapeAttr(r.lugarTrabajo || '')} • Total: ${Number(r.totalHoras) || 0} hrs</span>
        </div>
        <div class="history-item-actions">
          <button type="button" class="btn btn-outline" onclick="loadRecord(${realIndex})">Cargar</button>
        </div>
      </div>
    `;
  }).join('');
}

window.loadRecord = (index) => {
  const rec = historyRecords[Number(index)];
  if (!rec) return;
  const fechaReporte = formatReportDate(rec);
  populateForm({
    ...rec,
    fechaFormato: rec.fechaFormato || (rec.fechaInicio || rec.fechaCulminacion ? fechaReporte : '')
  });
  setModalOpen(document.getElementById('historyModal'), false);
  showToast(`Reporte ${rec.numeroControl || ''} (${fechaReporte}) cargado.`);
};

function clearAll() {
  if (!confirm('¿Desea limpiar todos los campos del reporte?')) return;
  populateForm({
    equipos: [],
    actividades: [],
    personal: [],
    horasOperativas: 0,
    horasEspera: 0,
    horasFueraServicio: 0,
    numViajes: 0,
    novedadParada: 'Sin novedad',
    charlaSiaho: 'Sí',
    incidenteSiaho: 'No'
  });
  showToast('Formulario reiniciado.');
}

function exportCSV() {
  const p = collectPayload();
  const headers = [
    'N° Control', 'Empresa', 'Contrato', 'ODS', 'Lugar', 'Inicio', 'Culminación',
    'Salida Patio', 'Llegada Locación', 'Salida Locación', 'Llegada Patio',
    'Horas Op', 'Viajes', 'Carga', 'Descarga', 'Equipos', 'Personal', 'Observaciones'
  ];
  const eqText = p.equipos.map(e => `${e.descripcion} (${e.unidad || '-'} / ${e.placa || '-'})`).join('; ');
  const perText = p.personal.map(x => `${x.nombre} (${x.cedula} - ${x.horas}h)`).join('; ');
  const row = [
    p.numeroControl, p.empresaContratante, p.numeroContrato, p.numeroODS, p.lugarTrabajo,
    p.fechaInicio, p.fechaCulminacion, p.horaSalidaPatio, p.horaLlegadaLocacion,
    p.horaSalidaLocacion, p.horaLlegadaPatio, p.horasOperativas, p.numViajes,
    p.sitioCarga, p.sitioDescarga, eqText, perText, p.observaciones
  ].map(v => `"${String(v || '').replace(/"/g, '""')}"`).join(',');

  const blob = new Blob(['\uFEFF' + headers.join(',') + '\n' + row], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  const safeControl = (p.numeroControl || 'borrador').replace(/[^\w-]+/g, '_');
  a.href = url;
  a.download = `reporte_servicio_${safeControl}.csv`;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
  showToast('CSV exportado.');
}

function escapeAttr(str) {
  return String(str || '')
    .replace(/&/g, '&amp;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

function showToast(msg) {
  const container = document.getElementById('toastContainer');
  const toast = document.createElement('div');
  toast.className = 'toast';
  toast.textContent = msg;
  container.appendChild(toast);
  setTimeout(() => toast.remove(), 3200);
}
