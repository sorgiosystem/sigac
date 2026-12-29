(function () {
  'use strict';
  const SESSION_KEY = 'usuario_sesion';
  const URL_LOGIN = 'https://sorgiosystem.github.io/sigac/inicio';
  const PENDING_KEY = 'sigac_invermaraca_pending_sync_v1';
  const GOOGLE_SHEET_URL = 'https://script.google.com/macros/s/AKfycbxvfGRNe7R-TrOo-l5AXgFZJXc28n3WQHhMv0B6UlLdp83p4nUyTzSfqCgRItWTjQDG9Q/exec';
  const API_MODULO = 'tickets';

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
    const hasNombre = params.has('nombre');
    const hasRol = params.has('rol');

    if (hasNombre || hasRol) {
      const prev = leerSessionStorage();
      const nombreRaw = (params.get('nombre') || '').trim();
      const rolRaw = (params.get('rol') || '').trim();
      const datosUrl = {
        nombre: nombreRaw || prev?.nombre || 'Usuario',
        rol: rolRaw || prev?.rol || 'usuario'
      };
      guardarSessionStorage(datosUrl);
      limpiarQueryUrl();
      return datosUrl;
    }
    return leerSessionStorage();
  }

  function obtenerUsuarioActual() {
    return leerSessionStorage() || { nombre: 'Sin sesión', rol: 'sin sesión' };
  }

  function renderizarTopbar() {
    const usuario = obtenerUsuarioSesion();
    const elNombre = document.getElementById('topbar-nombre');
    const elRol = document.getElementById('topbar-rol');
    const btnAccion = document.getElementById('btn-topbar-action');

    if (elRol) elRol.textContent = usuario ? usuario.rol.toUpperCase() : 'SIN ROL';
    if (elNombre) elNombre.textContent = usuario ? usuario.nombre : 'Usuario Invitado';
    if (btnAccion) btnAccion.textContent = usuario ? 'Cerrar Sesión' : 'Iniciar Sesión';
  }

  document.getElementById('btn-topbar-action')?.addEventListener('click', () => {
    try {
      sessionStorage.removeItem(SESSION_KEY);
    } catch (_) {}
    window.location.href = URL_LOGIN;
  });

  const form = document.getElementById('ticketForm');
  const fechaInput = document.getElementById('fecha');
  const contratoInput = document.getElementById('contrato');
  const numeroControlInput = document.getElementById('numeroControl');
  const lockStatusLabel = document.getElementById('lockStatusLabel');
  const btnIncrementarControl = document.getElementById('btnIncrementarControl');

  const printControlText = document.getElementById('printControlText');
  const printFechaText = document.getElementById('printFechaText');

  const fluidoOtroCheck = document.getElementById('fluidoOtroCheck');
  const fluidoOtroTexto = document.getElementById('fluidoOtroTexto');
  const totalHorasInput = document.getElementById('totalHoras');
  const origenLlegadaInput = document.getElementById('origenLlegada');
  const origenSalidaInput = document.getElementById('origenSalida');
  const destinoLlegadaInput = document.getElementById('destinoLlegada');
  const destinoSalidaInput = document.getElementById('destinoSalida');

  const badgeHistorial = document.getElementById('badgeHistorial');
  const modalHistorial = document.getElementById('modalHistorial');
  const listaHistorial = document.getElementById('listaHistorial');
  const historialItems = document.getElementById('historialItems');
  const buscarHistorialInput = document.getElementById('buscarHistorialInput');
  const historialSyncStatus = document.getElementById('historialSyncStatus');
  const btnAbrirHistorial = document.getElementById('btnHistorial') || document.getElementById('btnAbrirHistorial');
  const btnCerrarHistorial = document.getElementById('btnCerrarHistorial') || document.getElementById('btnCerrarModal');
  const btnRecargarHistorialSheet = document.getElementById('btnRecargarHistorialSheet');
  const btnNuevo = document.getElementById('btnNuevo');
  const btnGuardar = document.getElementById('btnGuardar');
  const toastContainer = document.getElementById('toastContainer');

  const CONTRACT_FIELD_IDS = [
    'codigoFormato',
    'revision',
    'fechaFormato',
    'ods',
    'contrato',
    'contratante'
  ];

  // Exclusivamente en memoria desde Google Sheets
  let historialCache = [];
  let editingRecordId = null;
  let editingRecordKey = null;
  let isSaving = false;
  let isIncrementandoControl = false;
  let origenUltimoHistorial = 'sheets'; // 'sheets' | 'error'
  let errorUltimoHistorial = '';
  let cargaHistorialEnCurso = null;

  function escapeHtml(text) {
    return String(text || '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function normalizarClaveControl(valor) {
    return String(valor || '').replace(/\s+/g, ' ').trim().toLowerCase();
  }

  function construirClaveTicket(contrato, numeroControl) {
    return `${normalizarClaveControl(contrato)}::${normalizarClaveControl(numeroControl)}`;
  }

  function normalizarFechaInput(valor) {
    const raw = String(valor || '').trim();
    if (!raw) return '';
    if (/^\d{4}-\d{2}-\d{2}$/.test(raw)) return raw;
    const matchIso = raw.match(/^(\d{4}-\d{2}-\d{2})[T\s]/);
    if (matchIso) return matchIso[1];
    const matchLatam = raw.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/);
    if (matchLatam) {
      return `${matchLatam[3]}-${matchLatam[2].padStart(2, '0')}-${matchLatam[1].padStart(2, '0')}`;
    }
    return raw;
  }

  function normalizarHoraInput(valor) {
    const raw = String(valor || '').trim();
    if (!raw) return '';
    const match = raw.match(/(\d{1,2}):(\d{2})/);
    if (!match) return '';
    return `${match[1].padStart(2, '0')}:${match[2]}`;
  }

  function normalizarFluidos(valor) {
    if (Array.isArray(valor)) return valor.map((v) => String(v || '').trim()).filter(Boolean);
    if (typeof valor === 'string' && valor.trim()) {
      return valor.split(/[,;|]/).map((s) => s.trim()).filter(Boolean);
    }
    return [];
  }

  function pickField(item, keys, fallback = '') {
    for (const k of keys) {
      if (item[k] !== undefined && item[k] !== null && String(item[k]).trim() !== '') {
        return String(item[k]).trim();
      }
    }
    return fallback;
  }

  function normalizarRegistroSheet(item) {
    if (!item || typeof item !== 'object') return item;
    const numeroControl = pickField(item, ['numeroControl', 'numero_control', 'control'], '');
    const fecha = normalizarFechaInput(pickField(item, ['fecha', 'fecha_ticket'], ''));
    const contrato = pickField(item, ['contrato', 'n_contrato'], '');
    const rawId = pickField(item, ['id', 'ticketId', 'ticket_id'], '');
    const id = rawId || `${normalizarClaveControl(contrato)}::${normalizarClaveControl(numeroControl || 'sin-num')}`;
    const fluidos = normalizarFluidos(item.fluidos ?? item.fluido ?? '');

    return {
      ...item,
      id,
      numeroControl,
      fecha,
      codigoFormato: pickField(item, ['codigoFormato', 'codigo_formato'], ''),
      revision: pickField(item, ['revision'], ''),
      fechaFormato: pickField(item, ['fechaFormato', 'fecha_formato'], ''),
      ods: pickField(item, ['ods', 'n_ods'], ''),
      contrato,
      contratante: pickField(item, ['contratante', 'cliente'], ''),
      numeroODT: pickField(item, ['numeroODT', 'numero_odt', 'odt'], ''),
      lugarTrabajo: pickField(item, ['lugarTrabajo', 'lugar_trabajo', 'lugar'], ''),
      dptoSolicitante: pickField(item, ['dptoSolicitante', 'dpto_solicitante'], ''),
      personaSolicitante: pickField(item, ['personaSolicitante', 'persona_solicitante'], ''),
      telefonoContacto: pickField(item, ['telefonoContacto', 'telefono_contacto', 'telefono'], ''),
      fechaInicio: normalizarFechaInput(pickField(item, ['fechaInicio', 'fecha_inicio'], '')),
      fechaCulminacion: normalizarFechaInput(pickField(item, ['fechaCulminacion', 'fecha_culminacion'], '')),
      placaChuto: pickField(item, ['placaChuto', 'placa_chuto'], ''),
      numeroUnidad: pickField(item, ['numeroUnidad', 'numero_unidad', 'unidad'], ''),
      placaVacuum: pickField(item, ['placaVacuum', 'placa_vacuum'], ''),
      codigoEquipo: pickField(item, ['codigoEquipo', 'codigo_equipo', 'codigo'], ''),
      capacidadBbl: pickField(item, ['capacidadBbl', 'capacidad_bbl', 'capacidad'], ''),
      fluidos,
      fluidoOtroTexto: pickField(item, ['fluidoOtroTexto', 'fluido_otro_texto', 'otroFluido', 'otro_fluido'], ''),
      origenLocacion: pickField(item, ['origenLocacion', 'origen_locacion', 'origen'], ''),
      tanqueFosa: pickField(item, ['tanqueFosa', 'tanque_fosa'], ''),
      destinoDescarga: pickField(item, ['destinoDescarga', 'destino_descarga', 'destino'], ''),
      nivelInicial: pickField(item, ['nivelInicial', 'nivel_inicial'], ''),
      nivelFinal: pickField(item, ['nivelFinal', 'nivel_final'], ''),
      cantViajes: pickField(item, ['cantViajes', 'cant_viajes', 'viajes'], ''),
      totalHoras: pickField(item, ['totalHoras', 'total_horas', 'horas'], ''),
      conductor: pickField(item, ['conductor', 'chofer'], ''),
      conductorCI: pickField(item, ['conductorCI', 'conductor_ci', 'ci_conductor'], ''),
      ayudante: pickField(item, ['ayudante'], ''),
      ayudanteCI: pickField(item, ['ayudanteCI', 'ayudante_ci', 'ci_ayudante'], ''),
      observaciones: pickField(item, ['observaciones', 'observacion', 'notas'], ''),
      despachadoNombre: pickField(item, ['despachadoNombre', 'despachado_nombre'], ''),
      despachadoCI: pickField(item, ['despachadoCI', 'despachado_ci'], ''),
      origenLlegada: normalizarHoraInput(pickField(item, ['origenLlegada', 'origen_llegada'], '')),
      origenSalida: normalizarHoraInput(pickField(item, ['origenSalida', 'origen_salida'], '')),
      recibidoNombre: pickField(item, ['recibidoNombre', 'recibido_nombre'], ''),
      recibidoCI: pickField(item, ['recibidoCI', 'recibido_ci'], ''),
      destinoLlegada: normalizarHoraInput(pickField(item, ['destinoLlegada', 'destino_llegada'], '')),
      destinoSalida: normalizarHoraInput(pickField(item, ['destinoSalida', 'destino_salida'], '')),
      guardadoEn: pickField(item, ['guardadoEn', 'guardado_en', 'timestamp'], '')
    };
  }

  function buscarRegistroExistenteEnLista(lista, { id = null, numeroControl = '', contrato = '' } = {}) {
    const candidatos = Array.isArray(lista) ? lista : [];
    const idLimpio = String(id || '').trim();
    if (idLimpio) {
      const porId = candidatos.find((item) => String(item.id || '').trim() === idLimpio);
      if (porId) return porId;
    }

    const ctrlKey = normalizarClaveControl(numeroControl);
    if (!ctrlKey) return null;
    const contratoKey = normalizarClaveControl(contrato);

    if (contratoKey) {
      const exacto = candidatos.find(
        (item) =>
          normalizarClaveControl(item.numeroControl) === ctrlKey &&
          normalizarClaveControl(item.contrato) === contratoKey
      );
      if (exacto) return exacto;
    }

    return candidatos.find((item) => normalizarClaveControl(item.numeroControl) === ctrlKey) || null;
  }

  function buscarDuplicadoEnLista(lista, numeroControl, contrato) {
    return buscarRegistroExistenteEnLista(lista, { numeroControl, contrato });
  }

  function setFechaHoy() {
    const hoy = new Date();
    const yyyy = hoy.getFullYear();
    const mm = String(hoy.getMonth() + 1).padStart(2, '0');
    const dd = String(hoy.getDate()).padStart(2, '0');
    if (fechaInput) fechaInput.value = `${yyyy}-${mm}-${dd}`;
    syncPrintHeader();
  }

  function syncPrintHeader() {
    if (printControlText && numeroControlInput) {
      printControlText.textContent = numeroControlInput.value.trim() || '—';
    }
    if (printFechaText && fechaInput) {
      printFechaText.textContent = fechaInput.value || '—';
    }
  }

  function setControlLocked(locked) {
    if (!numeroControlInput) return;
    numeroControlInput.readOnly = locked;
    numeroControlInput.setAttribute('aria-readonly', String(locked));
    if (locked) {
      numeroControlInput.classList.add('control-locked');
      if (lockStatusLabel) {
        lockStatusLabel.textContent = '(Bloqueado)';
        lockStatusLabel.classList.remove('unlocked');
      }
    } else {
      numeroControlInput.classList.remove('control-locked');
      if (lockStatusLabel) {
        lockStatusLabel.textContent = '(Editable)';
        lockStatusLabel.classList.add('unlocked');
      }
    }
  }

  function showToast(mensaje, tipo = 'info') {
    if (!toastContainer) return;
    const toast = document.createElement('div');
    toast.className = `toast ${tipo}`;
    toast.textContent = mensaje;
    toastContainer.appendChild(toast);
    setTimeout(() => toast.remove(), 3600);
  }

  function syncFluidoOtroState() {
    if (!fluidoOtroCheck || !fluidoOtroTexto) return;
    fluidoOtroTexto.disabled = !fluidoOtroCheck.checked;
    if (!fluidoOtroCheck.checked) fluidoOtroTexto.value = '';
  }

  fluidoOtroCheck?.addEventListener('change', () => {
    syncFluidoOtroState();
    if (fluidoOtroCheck.checked) fluidoOtroTexto?.focus();
  });

  function parseMinutos(horaStr) {
    if (!horaStr) return null;
    const [hh, mm] = horaStr.split(':').map(Number);
    if (Number.isNaN(hh) || Number.isNaN(mm)) return null;
    return hh * 60 + mm;
  }

  function calcularTotalHoras() {
    if (!origenLlegadaInput || !destinoLlegadaInput || !destinoSalidaInput || !origenSalidaInput || !totalHorasInput) {
      return;
    }
    const inicio = parseMinutos(origenLlegadaInput.value) ?? parseMinutos(destinoLlegadaInput.value);
    const fin = parseMinutos(destinoSalidaInput.value) ?? parseMinutos(origenSalidaInput.value);
    if (inicio === null || fin === null) {
      totalHorasInput.value = '';
      return;
    }
    let diff = fin - inicio;
    if (diff < 0) diff += 24 * 60;
    totalHorasInput.value = `${(diff / 60).toFixed(2).replace(/\.00$/, '')} hrs`;
  }

  [origenLlegadaInput, origenSalidaInput, destinoLlegadaInput, destinoSalidaInput].forEach((input) => {
    input?.addEventListener('change', calcularTotalHoras);
  });

  numeroControlInput?.addEventListener('input', syncPrintHeader);
  fechaInput?.addEventListener('change', syncPrintHeader);

  async function parseJsonResponse(res) {
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const text = await res.text();
    const limpio = text.replace(/^\)\]\}',?\s*/, '').trim();
    try {
      return JSON.parse(limpio);
    } catch (_) {
      throw new Error('Respuesta no JSON de Apps Script (revisa permisos o URL de despliegue).');
    }
  }

  function extraerNumeroYAncho(valor, anchoMinimo = 3) {
    const match = String(valor || '').trim().match(/(\d+)$/);
    if (!match) return null;
    return { num: parseInt(match[1], 10), ancho: Math.max(anchoMinimo, match[1].length) };
  }

  function formatearSiguienteControl(ultimoValor, anchoMinimo = 3) {
    const texto = String(ultimoValor || '').trim();
    const parsed = extraerNumeroYAncho(texto, anchoMinimo);
    if (!parsed) return texto ? `${texto} 1` : String(1).padStart(anchoMinimo, '0');
    return texto.replace(/\d+$/, String(parsed.num + 1).padStart(parsed.ancho, '0'));
  }

  function obtenerUltimoControlDesdeLista(lista, numeroContrato) {
    const normalizado = normalizarClaveControl(numeroContrato);
    const candidatos = Array.isArray(lista) ? lista : [];
    const filtrados = normalizado
      ? candidatos.filter((item) => normalizarClaveControl(item.contrato) === normalizado)
      : candidatos;
    const fuente = filtrados.length > 0 ? filtrados : candidatos;
    let mejorValor = '';
    let maxNum = -1;

    fuente.forEach((item) => {
      const candidato = String(item?.numeroControl ?? item?.numero_control ?? '').trim();
      const parsed = extraerNumeroYAncho(candidato);
      if (parsed && parsed.num > maxNum) {
        maxNum = parsed.num;
        mejorValor = candidato;
      }
    });
    return mejorValor;
  }

  function calcularSiguienteDesdeCache(numeroContrato) {
    const ultimo = obtenerUltimoControlDesdeLista(historialCache, numeroContrato);
    return ultimo ? formatearSiguienteControl(ultimo) : '001';
  }

  async function consultarSheet(paramsObj = {}) {
    const sep = GOOGLE_SHEET_URL.includes('?') ? '&' : '?';
    const params = new URLSearchParams({
      modulo: API_MODULO,
      ...paramsObj,
      t: String(Date.now())
    });
    const response = await fetch(`${GOOGLE_SHEET_URL}${sep}${params.toString()}`, {
      method: 'GET',
      cache: 'no-store',
      redirect: 'follow'
    });
    return parseJsonResponse(response);
  }

  function extraerListaRegistros(json) {
    if (Array.isArray(json)) return json;
    if (!json || typeof json !== 'object') return null;
    const candidatos = [
      json.data,
      json.registros,
      json.items,
      json.rows,
      json.tickets,
      json.data?.data,
      json.data?.registros,
      json.data?.items,
      json.data?.rows
    ];
    return candidatos.find((c) => Array.isArray(c)) || null;
  }

  async function consultarUltimoControlEnSheets(numeroContrato) {
    const contratoLimpio = String(numeroContrato || '').trim();
    try {
      const data = await consultarSheet({ action: 'getUltimoControl', contrato: contratoLimpio });
      const esOk = data?.ok === true || data?.status === 'ok' || data?.status === 'success';
      if (esOk) {
        const siguienteDirecto = data?.siguiente ?? data?.data?.siguiente;
        if (siguienteDirecto) return { siguiente: String(siguienteDirecto).trim(), origen: 'Google Sheets' };
        const ultimoDirecto = data?.ultimo ?? data?.ultimoControl ?? data?.data?.ultimo ?? data?.data?.ultimoControl;
        if (ultimoDirecto !== undefined && ultimoDirecto !== null && String(ultimoDirecto).trim() !== '') {
          return { siguiente: formatearSiguienteControl(ultimoDirecto), origen: 'Google Sheets' };
        }
      }
    } catch (err) {
      console.warn('getUltimoControl falló:', err);
    }

    const lista = historialCache.length > 0 ? historialCache : await cargarHistorialDesdeSheets();
    const ultimoEnHistorial = obtenerUltimoControlDesdeLista(lista, contratoLimpio);
    return ultimoEnHistorial
      ? { siguiente: formatearSiguienteControl(ultimoEnHistorial), origen: 'Sheets (historial)' }
      : { siguiente: '001', origen: 'por defecto' };
  }

  async function cargarSiguienteControl(numeroContrato) {
    if (!numeroControlInput) return;
    const contratoLimpio = String(numeroContrato || '').trim();
    if (!contratoLimpio) {
      numeroControlInput.value = '001';
      syncPrintHeader();
      setControlLocked(true);
      return;
    }
    try {
      if (lockStatusLabel) lockStatusLabel.textContent = '(Consultando...)';
      const { siguiente } = await consultarUltimoControlEnSheets(contratoLimpio);
      numeroControlInput.value = siguiente;
    } catch (_) {
      numeroControlInput.value = calcularSiguienteDesdeCache(contratoLimpio);
    } finally {
      syncPrintHeader();
      setControlLocked(true);
    }
  }

  contratoInput?.addEventListener('change', (e) => {
    editingRecordId = null;
    editingRecordKey = null;
    cargarSiguienteControl(e.target.value);
  });

  btnIncrementarControl?.addEventListener('click', async () => {
    if (isIncrementandoControl) return;
    isIncrementandoControl = true;
    const textoOriginalBtn = btnIncrementarControl.textContent;
    btnIncrementarControl.disabled = true;
    btnIncrementarControl.textContent = '…';
    if (lockStatusLabel) lockStatusLabel.textContent = '(Consultando Sheet...)';

    const datosContrato = {};
    CONTRACT_FIELD_IDS.forEach((id) => {
      const el = document.getElementById(id);
      if (el) datosContrato[id] = el.value;
    });

    try {
      const { siguiente, origen } = await consultarUltimoControlEnSheets(datosContrato.contrato ?? contratoInput?.value ?? '');
      editingRecordId = null;
      editingRecordKey = null;
      form?.reset();
      CONTRACT_FIELD_IDS.forEach((id) => {
        const el = document.getElementById(id);
        if (el && datosContrato[id] !== undefined) el.value = datosContrato[id];
      });
      if (numeroControlInput) numeroControlInput.value = siguiente;
      syncFluidoOtroState();
      setFechaHoy();
      setControlLocked(false);
      syncPrintHeader();
      numeroControlInput?.focus();
      showToast(`Último control leído (${origen}). Nuevo N°: ${siguiente}.`, 'info');
    } catch (_) {
      editingRecordId = null;
      editingRecordKey = null;
      const fallback = calcularSiguienteDesdeCache(datosContrato.contrato);
      if (numeroControlInput) numeroControlInput.value = fallback;
      setControlLocked(false);
      syncPrintHeader();
      showToast(`Sin conexión con Sheets; usando respaldo en caché: ${fallback}.`, 'error');
    } finally {
      isIncrementandoControl = false;
      btnIncrementarControl.disabled = false;
      btnIncrementarControl.textContent = textoOriginalBtn;
    }
  });

  function obtenerDatosFormulario(forzarId = null) {
    const fluidos = Array.from(document.querySelectorAll('input[name="fluido"]:checked')).map((el) => el.value);
    const idUnico = forzarId || editingRecordId || `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
    const sesionActual = obtenerUsuarioActual();
    return {
      id: idUnico,
      guardadoEn: new Date().toLocaleString('es-VE'),
      usuarioNombre: sesionActual.nombre,
      usuarioRol: sesionActual.rol,
      numeroControl: (numeroControlInput?.value || '').trim() || '001',
      fecha: normalizarFechaInput(fechaInput?.value || ''),
      codigoFormato: document.getElementById('codigoFormato')?.value || '',
      revision: document.getElementById('revision')?.value || '',
      fechaFormato: document.getElementById('fechaFormato')?.value || '',
      ods: document.getElementById('ods')?.value || '',
      contrato: document.getElementById('contrato')?.value || '',
      contratante: document.getElementById('contratante')?.value || '',
      numeroODT: document.getElementById('numeroODT')?.value || '',
      lugarTrabajo: document.getElementById('lugarTrabajo')?.value || '',
      dptoSolicitante: document.getElementById('dptoSolicitante')?.value || '',
      personaSolicitante: document.getElementById('personaSolicitante')?.value || '',
      telefonoContacto: document.getElementById('telefonoContacto')?.value || '',
      fechaInicio: normalizarFechaInput(document.getElementById('fechaInicio')?.value || ''),
      fechaCulminacion: normalizarFechaInput(document.getElementById('fechaCulminacion')?.value || ''),
      placaChuto: document.getElementById('placaChuto')?.value || '',
      numeroUnidad: document.getElementById('numeroUnidad')?.value || '',
      placaVacuum: document.getElementById('placaVacuum')?.value || '',
      codigoEquipo: document.getElementById('codigoEquipo')?.value || '',
      capacidadBbl: document.getElementById('capacidadBbl')?.value || '',
      fluidos,
      fluidoOtroTexto: fluidoOtroTexto?.value || '',
      origenLocacion: document.getElementById('origenLocacion')?.value || '',
      tanqueFosa: document.getElementById('tanqueFosa')?.value || '',
      destinoDescarga: document.getElementById('destinoDescarga')?.value || '',
      nivelInicial: document.getElementById('nivelInicial')?.value || '',
      nivelFinal: document.getElementById('nivelFinal')?.value || '',
      cantViajes: document.getElementById('cantViajes')?.value || '',
      totalHoras: totalHorasInput?.value || '',
      conductor: document.getElementById('conductor')?.value || '',
      conductorCI: document.getElementById('conductorCI')?.value || '',
      ayudante: document.getElementById('ayudante')?.value || '',
      ayudanteCI: document.getElementById('ayudanteCI')?.value || '',
      observaciones: document.getElementById('observaciones')?.value || '',
      despachadoNombre: document.getElementById('despachadoNombre')?.value || '',
      despachadoCI: document.getElementById('despachadoCI')?.value || '',
      origenLlegada: normalizarHoraInput(origenLlegadaInput?.value || ''),
      origenSalida: normalizarHoraInput(origenSalidaInput?.value || ''),
      recibidoNombre: document.getElementById('recibidoNombre')?.value || '',
      recibidoCI: document.getElementById('recibidoCI')?.value || '',
      destinoLlegada: normalizarHoraInput(destinoLlegadaInput?.value || ''),
      destinoSalida: normalizarHoraInput(destinoSalidaInput?.value || '')
    };
  }

  function cargarDatosFormulario(rawData) {
    const data = normalizarRegistroSheet(rawData);
    editingRecordId = data.id || null;
    editingRecordKey = construirClaveTicket(data.contrato, data.numeroControl);

    if (numeroControlInput) numeroControlInput.value = data.numeroControl || '001';
    if (fechaInput) fechaInput.value = normalizarFechaInput(data.fecha);

    const setVal = (id, val) => {
      const el = document.getElementById(id);
      if (el) el.value = val || '';
    };

    [
      'codigoFormato', 'revision', 'fechaFormato',
      'ods', 'contrato', 'contratante', 'numeroODT',
      'lugarTrabajo', 'dptoSolicitante', 'personaSolicitante',
      'telefonoContacto', 'fechaInicio', 'fechaCulminacion',
      'placaChuto', 'numeroUnidad', 'placaVacuum', 'codigoEquipo', 'capacidadBbl'
    ].forEach((k) => setVal(k, data[k]));

    const fluidosGuardados = normalizarFluidos(data.fluidos).map((f) => f.toLowerCase());
    const conocidos = ['crudo', 'diluente', 'agua', 'otro'];
    const fluidosNoEstandar = normalizarFluidos(data.fluidos).filter((f) => !conocidos.includes(f.toLowerCase()));

    document.querySelectorAll('input[name="fluido"]').forEach((el) => {
      el.checked = fluidosGuardados.includes(String(el.value || '').toLowerCase());
    });

    const textoOtroFinal = String(data.fluidoOtroTexto || '').trim() || fluidosNoEstandar.join(', ');
    if (fluidoOtroCheck && (textoOtroFinal || fluidosNoEstandar.length > 0)) fluidoOtroCheck.checked = true;
    if (fluidoOtroTexto) {
      fluidoOtroTexto.disabled = !fluidoOtroCheck?.checked;
      fluidoOtroTexto.value = fluidoOtroCheck?.checked ? textoOtroFinal : '';
    }

    ['origenLocacion', 'tanqueFosa', 'destinoDescarga', 'nivelInicial', 'nivelFinal', 'cantViajes', 'conductor', 'conductorCI', 'ayudante', 'ayudanteCI', 'observaciones', 'despachadoNombre', 'despachadoCI', 'recibidoNombre', 'recibidoCI']
      .forEach((k) => setVal(k, data[k]));

    if (totalHorasInput) totalHorasInput.value = data.totalHoras || '';
    if (origenLlegadaInput) origenLlegadaInput.value = normalizarHoraInput(data.origenLlegada);
    if (origenSalidaInput) origenSalidaInput.value = normalizarHoraInput(data.origenSalida);
    if (destinoLlegadaInput) destinoLlegadaInput.value = normalizarHoraInput(data.destinoLlegada);
    if (destinoSalidaInput) destinoSalidaInput.value = normalizarHoraInput(data.destinoSalida);

    setControlLocked(true);
    syncPrintHeader();
  }

  function obtenerPendientes() {
    try {
      const raw = localStorage.getItem(PENDING_KEY);
      return raw ? JSON.parse(raw) : [];
    } catch (_) {
      return [];
    }
  }

  function guardarPendientes(lista) {
    try {
      localStorage.setItem(PENDING_KEY, JSON.stringify(lista));
    } catch (_) {}
  }

  function encolarPendiente(datos) {
    const pendientes = obtenerPendientes().filter(
      (item) =>
        String(item.id) !== String(datos.id) &&
        !(
          normalizarClaveControl(item.numeroControl) === normalizarClaveControl(datos.numeroControl) &&
          normalizarClaveControl(item.contrato) === normalizarClaveControl(datos.contrato)
        )
    );
    pendientes.unshift(datos);
    guardarPendientes(pendientes);
  }

  function quitarPendiente(id) {
    guardarPendientes(obtenerPendientes().filter((item) => String(item.id) !== String(id)));
  }

  function actualizarBadge(cantidad) {
    if (badgeHistorial) badgeHistorial.textContent = String(cantidad ?? historialCache.length);
  }

  // --- Conexión EXCLUSIVA con Google Sheets (con modulo=tickets) ---
  async function cargarHistorialDesdeSheets(forzar = false) {
    if (cargaHistorialEnCurso && !forzar) return cargaHistorialEnCurso;

    const ejecutar = async () => {
      const consultas = [
        { action: 'getHistorial' },
        { accion: 'getHistorial' },
        { action: 'listar' },
        {}
      ];
      let ultimoError = null;

      for (const params of consultas) {
        try {
          const json = await consultarSheet(params);

          let listaRemota = extraerListaRegistros(json);
          if (!listaRemota && typeof json?.data === 'string') {
            try {
              listaRemota = extraerListaRegistros(JSON.parse(json.data));
            } catch (_) {}
          }

          if (Array.isArray(listaRemota)) {
            historialCache = listaRemota.map(normalizarRegistroSheet);
            actualizarBadge(historialCache.length);
            origenUltimoHistorial = 'sheets';
            errorUltimoHistorial = '';
            return historialCache;
          }

          const mensajeError = json?.message || json?.error || json?.msg || json?.mensaje;
          ultimoError = new Error(mensajeError || 'La API no devolvió arreglo de tickets');
        } catch (err) {
          ultimoError = err;
        }
      }

      historialCache = [];
      actualizarBadge(0);
      origenUltimoHistorial = 'error';
      errorUltimoHistorial = ultimoError?.message || 'Sin conexión con Google Sheets';
      return historialCache;
    };

    cargaHistorialEnCurso = ejecutar().finally(() => {
      cargaHistorialEnCurso = null;
    });
    return cargaHistorialEnCurso;
  }

  async function guardarEnSheets(datos, modo = 'create') {
    const res = await fetch(GOOGLE_SHEET_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      redirect: 'follow',
      body: JSON.stringify({
        modulo: API_MODULO,
        action: modo,
        upsertBy: ['id', 'contrato', 'numeroControl'],
        data: datos
      })
    });
    const json = await parseJsonResponse(res);
    if (!json || (json.status !== 'ok' && json.status !== 'success' && json.ok !== true)) {
      throw new Error(json?.message || json?.error || 'Error al guardar en Google Sheets');
    }
    return json;
  }

  async function eliminarDeSheets(id) {
    const res = await fetch(GOOGLE_SHEET_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      redirect: 'follow',
      body: JSON.stringify({ modulo: API_MODULO, action: 'delete', id })
    });
    const json = await parseJsonResponse(res);
    if (!json || (json.status !== 'ok' && json.status !== 'success' && json.ok !== true)) {
      throw new Error(json?.message || json?.error || 'Error al eliminar en Google Sheets');
    }
    return json;
  }

  async function sincronizarPendientes() {
    const pendientes = obtenerPendientes();
    if (!pendientes.length) return 0;
    let sincronizados = 0;
    for (const item of [...pendientes]) {
      try {
        await guardarEnSheets(item, 'upsert');
        quitarPendiente(item.id);
        sincronizados += 1;
      } catch (_) {}
    }
    if (sincronizados > 0) {
      showToast(`Se sincronizaron ${sincronizados} ticket(s) pendiente(s) con Sheets.`, 'success');
    }
    return sincronizados;
  }

  function filtrarHistorial(lista, termino) {
    const q = String(termino || '').trim().toLowerCase();
    if (!q) return lista;
    return lista.filter((item) =>
      [
        item.numeroControl,
        item.fecha,
        item.contrato,
        item.ods,
        item.numeroODT,
        item.contratante,
        item.lugarTrabajo,
        item.personaSolicitante,
        item.origenLocacion,
        item.destinoDescarga,
        item.conductor,
        item.placaChuto,
        item.placaVacuum
      ]
        .join(' ')
        .toLowerCase()
        .includes(q)
    );
  }

  function renderizarHistorial(lista = historialCache, filtro = '') {
    if (!historialItems) return;

    if (origenUltimoHistorial === 'error') {
      if (historialSyncStatus) {
        historialSyncStatus.textContent = `Error al cargar desde Google Sheets: ${errorUltimoHistorial}`;
      }
      historialItems.innerHTML = `<div class="historial-empty">No se pudo cargar desde Google Sheets (${escapeHtml(errorUltimoHistorial)}).</div>`;
      return;
    }

    const filtrados = filtrarHistorial(lista, filtro);
    if (historialSyncStatus) {
      historialSyncStatus.textContent = `Google Sheets (${API_MODULO}) · ${filtrados.length} de ${lista.length} registro(s).`;
    }

    if (!filtrados.length) {
      historialItems.innerHTML = '<div class="historial-empty">No hay tickets en Google Sheets para este criterio.</div>';
      return;
    }

    historialItems.innerHTML = filtrados
      .map((item) => {
        const idSafe = escapeHtml(item.id);
        return `
          <div class="history-item" data-id="${idSafe}">
            <div class="history-meta">
              <h4>Control: ${escapeHtml(item.numeroControl || '—')}</h4>
              <p>Fecha: ${escapeHtml(item.fecha || '—')} · Contrato: ${escapeHtml(item.contrato || '—')} · Chofer: ${escapeHtml(item.conductor || '—')}</p>
            </div>
            <div class="history-actions">
              <button type="button" class="btn btn-outline-primary" data-action="cargar" data-id="${idSafe}">Cargar</button>
              <button type="button" class="btn btn-danger-ghost" data-action="eliminar" data-id="${idSafe}">Eliminar</button>
            </div>
          </div>
        `;
      })
      .join('');
  }

  function abrirModalHistorial() {
    if (!modalHistorial) return;
    modalHistorial.classList.add('open');
    modalHistorial.setAttribute('aria-hidden', 'false');
  }

  function cerrarModalHistorial() {
    if (!modalHistorial) return;
    modalHistorial.classList.remove('open');
    modalHistorial.setAttribute('aria-hidden', 'true');
  }

  async function refrescarModalHistorial() {
    if (historialItems) {
      historialItems.innerHTML = '<div class="historial-empty">Consultando Google Sheets...</div>';
    }
    if (historialSyncStatus) {
      historialSyncStatus.textContent = 'Consultando Google Sheets...';
    }
    await cargarHistorialDesdeSheets(true);
    renderizarHistorial(historialCache, buscarHistorialInput?.value || '');
  }

  btnAbrirHistorial?.addEventListener('click', async () => {
    abrirModalHistorial();
    await refrescarModalHistorial();
  });

  btnCerrarHistorial?.addEventListener('click', cerrarModalHistorial);

  modalHistorial?.addEventListener('click', (e) => {
    if (e.target === modalHistorial) cerrarModalHistorial();
  });

  btnRecargarHistorialSheet?.addEventListener('click', refrescarModalHistorial);

  buscarHistorialInput?.addEventListener('input', () => {
    renderizarHistorial(historialCache, buscarHistorialInput.value);
  });

  (listaHistorial || historialItems)?.addEventListener('click', async (e) => {
    const btn = e.target.closest('button[data-action]');
    if (!btn) return;
    const registro = historialCache.find((item) => String(item.id) === String(btn.dataset.id));
    if (!registro) return;

    if (btn.dataset.action === 'cargar') {
      cargarDatosFormulario(registro);
      cerrarModalHistorial();
      showToast(`Ticket N° ${registro.numeroControl} cargado desde Sheets.`, 'info');
    } else if (btn.dataset.action === 'eliminar') {
      btn.disabled = true;
      try {
        await eliminarDeSheets(registro.id);
        quitarPendiente(registro.id);
        if (String(editingRecordId) === String(registro.id)) {
          editingRecordId = null;
          editingRecordKey = null;
        }
        await cargarHistorialDesdeSheets(true);
        renderizarHistorial(historialCache, buscarHistorialInput?.value || '');
        showToast('Ticket eliminado de Google Sheets.', 'success');
      } catch (err) {
        showToast(`Error al eliminar: ${err.message}`, 'error');
      } finally {
        btn.disabled = false;
      }
    }
  });

  btnNuevo?.addEventListener('click', () => {
    const datosContrato = {};
    CONTRACT_FIELD_IDS.forEach((id) => {
      const el = document.getElementById(id);
      if (el) datosContrato[id] = el.value;
    });
    editingRecordId = null;
    editingRecordKey = null;
    form?.reset();
    CONTRACT_FIELD_IDS.forEach((id) => {
      const el = document.getElementById(id);
      if (el && datosContrato[id] !== undefined) el.value = datosContrato[id];
    });
    syncFluidoOtroState();
    setFechaHoy();
    cargarSiguienteControl(datosContrato.contrato);
  });

  document.getElementById('btnImprimir')?.addEventListener('click', () => {
    syncPrintHeader();
    window.print();
  });

  async function guardarTicket() {
    if (isSaving) return;
    isSaving = true;
    const textoOriginal = btnGuardar?.textContent;
    if (btnGuardar) {
      btnGuardar.disabled = true;
      btnGuardar.textContent = 'Guardando...';
    }

    const numeroControlActual = (numeroControlInput?.value || '').trim() || '001';
    const contratoActual = (contratoInput?.value || '').trim();

    let listaReferencia = historialCache;
    if (!editingRecordId || listaReferencia.length === 0) {
      try {
        listaReferencia = await cargarHistorialDesdeSheets(true);
      } catch (_) {}
    }

    const existente = buscarRegistroExistenteEnLista(listaReferencia, {
      id: editingRecordId,
      numeroControl: numeroControlActual,
      contrato: contratoActual
    });

    const idAUsar = existente?.id || editingRecordId || null;
    const datos = obtenerDatosFormulario(idAUsar);
    const esActualizacion = Boolean(existente || editingRecordId);
    const modo = esActualizacion ? 'update' : 'create';

    try {
      await guardarEnSheets(datos, modo);
      quitarPendiente(datos.id);
      editingRecordId = datos.id;
      editingRecordKey = construirClaveTicket(datos.contrato, datos.numeroControl);
      setControlLocked(true);
      await cargarHistorialDesdeSheets(true);
      if (modalHistorial?.classList.contains('open')) {
        renderizarHistorial(historialCache, buscarHistorialInput?.value || '');
      }
      showToast(
        esActualizacion
          ? `Ticket N° ${datos.numeroControl} actualizado en Google Sheets.`
          : `Ticket N° ${datos.numeroControl} guardado en Google Sheets.`,
        'success'
      );
    } catch (_) {
      encolarPendiente(datos);
      showToast('Sin conexión con Sheets. Ticket guardado en cola pendiente.', 'error');
    } finally {
      isSaving = false;
      if (btnGuardar) {
        btnGuardar.disabled = false;
        btnGuardar.textContent = textoOriginal || 'Guardar';
      }
    }
  }

  btnGuardar?.addEventListener('click', guardarTicket);
  form?.addEventListener('submit', (e) => {
    e.preventDefault();
    guardarTicket();
  });

  window.addEventListener('online', () => {
    sincronizarPendientes().then((n) => {
      if (n > 0) cargarHistorialDesdeSheets(true);
    });
  });

  // =========================================================
  // Importación de Ticket desde Imagen (OCR Local + IA opcional)
  // =========================================================
  const TESSERACT_CDN_URL = 'https://cdn.jsdelivr.net/npm/tesseract.js@5/dist/tesseract.min.js';
  const GEMINI_KEY_STORAGE = 'sigac_gemini_api_key_v1';

  const CAMPOS_IMPORTABLES = [
    { key: 'codigoFormato', label: 'Código de Formato', type: 'text' },
    { key: 'revision', label: 'Revisión', type: 'text' },
    { key: 'fechaFormato', label: 'Fecha de Formato', type: 'text' },
    { key: 'numeroControl', label: 'N° de Control', type: 'text' },
    { key: 'fecha', label: 'Fecha del Ticket', type: 'date' },
    { key: 'contratante', label: 'Empresa Contratante', type: 'text' },
    { key: 'ods', label: 'N° ODS', type: 'text' },
    { key: 'numeroODT', label: 'N° ODT / Permiso', type: 'text' },
    { key: 'contrato', label: 'N° de Contrato', type: 'text' },
    { key: 'lugarTrabajo', label: 'Lugar / Área de Trabajo', type: 'text' },
    { key: 'dptoSolicitante', label: 'Dpto. Solicitante', type: 'text' },
    { key: 'personaSolicitante', label: 'Persona Solicitante', type: 'text' },
    { key: 'telefonoContacto', label: 'Teléfono Contacto', type: 'text' },
    { key: 'fechaInicio', label: 'Fecha de Inicio', type: 'date' },
    { key: 'fechaCulminacion', label: 'Fecha de Culminación', type: 'date' },
    { key: 'placaChuto', label: 'Placa del Chuto', type: 'text' },
    { key: 'numeroUnidad', label: 'N° de Unidad', type: 'text' },
    { key: 'placaVacuum', label: 'Placa Vacuum', type: 'text' },
    { key: 'codigoEquipo', label: 'Código Equipo', type: 'text' },
    { key: 'capacidadBbl', label: 'Capacidad (bbl)', type: 'number' },
    { key: 'fluidos', label: 'Fluido transportado', type: 'fluidos' },
    { key: 'fluidoOtroTexto', label: 'Otro fluido (texto)', type: 'text' },
    { key: 'origenLocacion', label: 'Origen (locación)', type: 'text' },
    { key: 'tanqueFosa', label: 'Tanque / Fosa N°', type: 'text' },
    { key: 'destinoDescarga', label: 'Destino (descarga)', type: 'text' },
    { key: 'nivelInicial', label: 'Nivel inicial', type: 'text' },
    { key: 'nivelFinal', label: 'Nivel final', type: 'text' },
    { key: 'cantViajes', label: 'Cant. de viajes', type: 'number' },
    { key: 'totalHoras', label: 'Total de horas', type: 'text' },
    { key: 'conductor', label: 'Conductor', type: 'text' },
    { key: 'conductorCI', label: 'C.I. (Conductor)', type: 'text' },
    { key: 'ayudante', label: 'Ayudante', type: 'text' },
    { key: 'ayudanteCI', label: 'C.I. (Ayudante)', type: 'text' },
    { key: 'observaciones', label: 'Observaciones', type: 'textarea' },
    { key: 'despachadoNombre', label: 'Despachado (Nombre)', type: 'text' },
    { key: 'despachadoCI', label: 'Despachado (C.I.)', type: 'text' },
    { key: 'origenLlegada', label: 'Origen: Hora llegada', type: 'time' },
    { key: 'origenSalida', label: 'Origen: Hora salida', type: 'time' },
    { key: 'recibidoNombre', label: 'Recibido (Nombre)', type: 'text' },
    { key: 'recibidoCI', label: 'Recibido (C.I.)', type: 'text' },
    { key: 'destinoLlegada', label: 'Destino: Hora llegada', type: 'time' },
    { key: 'destinoSalida', label: 'Destino: Hora salida', type: 'time' }
  ];

  const PLACEHOLDER_PATTERNS = [
    /^ej[:.]?\s*/i,
    /^especifique\s+fluido$/i,
    /^indique\s+locaci[oó]n/i,
    /^nombre\s+y\s+apellido$/i,
    /^nombre\s+completo$/i,
    /^v-?0{1,2}\.?0{3}\.?0{3}$/i,
    /^registre\s+novedades/i,
    /^[—–-]+$/
  ];

  const MESES_ES = {
    enero: '01', ene: '01',
    febrero: '02', feb: '02',
    marzo: '03', mar: '03',
    abril: '04', abr: '04',
    mayo: '05', may: '05',
    junio: '06', jun: '06',
    julio: '07', jul: '07',
    agosto: '08', ago: '08',
    septiembre: '09', setiembre: '09', sep: '09', set: '09',
    octubre: '10', oct: '10',
    noviembre: '11', nov: '11',
    diciembre: '12', dic: '12'
  };

  function stripAccents(str) {
    return String(str || '')
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .toLowerCase();
  }

  function limpiarValorOcr(val) {
    const limpio = String(val || '')
      .replace(/^[|\[\](){}:;.,\s]+/, '')
      .replace(/[|\s\-–—]+$/, '')
      .replace(/\s+/g, ' ')
      .trim();
    if (!limpio) return '';
    if (PLACEHOLDER_PATTERNS.some((re) => re.test(limpio))) return '';
    return limpio;
  }

  function corregirDigitosOcr(str) {
    return String(str || '')
      .replace(/[Oo]/g, '0')
      .replace(/[Il|]/g, '1');
  }

  function normalizarFechaTexto(valor) {
    const raw = limpiarValorOcr(valor);
    if (!raw) return '';

    const mIso = raw.match(/\b(\d{4})[\/\-.\s](\d{1,2})[\/\-.\s](\d{1,2})\b/);
    if (mIso) {
      const mm = mIso[2].padStart(2, '0');
      const dd = mIso[3].padStart(2, '0');
      if (Number(mm) >= 1 && Number(mm) <= 12 && Number(dd) >= 1 && Number(dd) <= 31) {
        return `${mIso[1]}-${mm}-${dd}`;
      }
    }

    const rawDigitFix = raw.replace(/\b([0-9OolI]{1,2})[\/\-.]([0-9OolI]{1,2})[\/\-.]([0-9OolI]{2,4})\b/, (_, d, m, y) => {
      return `${corregirDigitosOcr(d)}/${corregirDigitosOcr(m)}/${corregirDigitosOcr(y)}`;
    });
    const mLat = rawDigitFix.match(/\b(\d{1,2})[\/\-.](\d{1,2})[\/\-.](\d{2,4})\b/);
    if (mLat) {
      const dd = mLat[1].padStart(2, '0');
      const mm = mLat[2].padStart(2, '0');
      let yyyy = mLat[3];
      if (yyyy.length === 2) yyyy = `20${yyyy}`;
      if (Number(mm) >= 1 && Number(mm) <= 12 && Number(dd) >= 1 && Number(dd) <= 31) {
        return `${yyyy}-${mm}-${dd}`;
      }
    }

    const mEs = stripAccents(raw).match(/\b(\d{1,2})\s+(?:de\s+)?([a-z]{3,12})\s+(?:de\s+|del\s+)?(\d{4})\b/);
    if (mEs && MESES_ES[mEs[2]]) {
      const dd = mEs[1].padStart(2, '0');
      return `${mEs[3]}-${MESES_ES[mEs[2]]}-${dd}`;
    }

    return '';
  }

  function normalizarHoraTexto(valor) {
    const raw = limpiarValorOcr(valor);
    if (!raw) return '';
    const match = raw.match(/([0-9OolI]{1,2})\s*[:;.]\s*([0-9OolI]{2})(?:\s*(a\.?\s*m\.?|p\.?\s*m\.?))?/i);
    if (!match) return '';
    let hh = parseInt(corregirDigitosOcr(match[1]), 10);
    const mm = parseInt(corregirDigitosOcr(match[2]), 10);
    const sufijo = (match[3] || '').replace(/[.\s]/g, '').toLowerCase();
    if (Number.isNaN(hh) || Number.isNaN(mm) || mm < 0 || mm > 59) return '';
    if (sufijo === 'pm' && hh < 12) hh += 12;
    if (sufijo === 'am' && hh === 12) hh = 0;
    if (hh < 0 || hh > 23) return '';
    return `${String(hh).padStart(2, '0')}:${String(mm).padStart(2, '0')}`;
  }

  function normalizarCedulaTexto(valor) {
    const raw = limpiarValorOcr(valor);
    if (!raw) return '';
    const m = raw.match(/\b([VEve])?\s*[-.]?\s*(\d[\d.\s]{4,11}\d)\b/);
    if (!m) return '';
    const digits = m[2].replace(/[^\d]/g, '');
    if (digits.length < 6 || digits.length > 9) return '';
    if (/^0+$/.test(digits)) return '';
    const prefijo = (m[1] || 'V').toUpperCase();
    const formateada = digits.replace(/\B(?=(\d{3})+(?!\d))/g, '.');
    return `${prefijo}-${formateada}`;
  }

  function normalizarNumeroTexto(valor, entero = false) {
    const raw = limpiarValorOcr(valor);
    if (!raw) return '';
    const m = raw.match(/(\d+(?:[.,]\d+)?)/);
    if (!m) return '';
    const norm = m[1].replace(',', '.');
    const num = Number(norm);
    if (Number.isNaN(num) || num < 0) return '';
    return entero ? String(Math.round(num)) : String(num);
  }

  function extraerFluidosTexto(valor) {
    const raw = String(valor || '').replace(/\s+/g, ' ').trim();
    const resultado = { fluidos: [], fluidoOtroTexto: '' };
    if (!raw) return resultado;

    const conocidos = [
      { key: 'Crudo', re: /crudo/i },
      { key: 'Diluente', re: /diluente/i },
      { key: 'Agua', re: /\bagua\b/i },
      { key: 'Otro', re: /\botro\b/i }
    ];

    const checkedPattern = /(?:[\[({]\s*[xX✓✔■●☒]\s*[\])}]|[☑✓✔☒■●])\s*(crudo|diluente|agua|otro)/gi;
    let mCheck;
    while ((mCheck = checkedPattern.exec(raw)) !== null) {
      const token = mCheck[1].toLowerCase();
      const hit = conocidos.find((c) => c.key.toLowerCase() === token);
      if (hit && !resultado.fluidos.includes(hit.key)) resultado.fluidos.push(hit.key);
    }

    if (resultado.fluidos.length === 0) {
      const presentes = conocidos.filter((c) => c.re.test(raw)).map((c) => c.key);
      const soloNombres = presentes.filter((k) => k !== 'Otro');
      if (soloNombres.length >= 1 && soloNombres.length <= 2) {
        resultado.fluidos.push(...soloNombres);
      }
      if (presentes.includes('Otro')) {
        const mOtroCheck = raw.match(/otro\s*[:\-]\s*(.+)$/i);
        if (mOtroCheck && limpiarValorOcr(mOtroCheck[1])) {
          resultado.fluidos.push('Otro');
        }
      }
    }

    const mOtro = raw.match(/otro\s*[:\-]\s*(.+)$/i);
    if (mOtro) {
      const extra = limpiarValorOcr(mOtro[1]);
      if (extra && !/^especifique/i.test(extra)) {
        resultado.fluidoOtroTexto = extra;
        if (!resultado.fluidos.includes('Otro')) resultado.fluidos.push('Otro');
      }
    }

    return resultado;
  }

  function esLineaEncabezadoOSeccion(linea) {
    const s = stripAccents(linea).trim();
    if (!s) return true;
    return /^(0?[1-4]\s+)?(identificacion del contrato|datos del contrato|equipo y carga|datos de la unidad|despachado por|recibido por|ticket de servicio|modulo operativo|servicio en linea|inversiones mara|rif\s+[jvge]-?|datos de entrega|datos de recepcion)/.test(s);
  }

  const NRO_TOKEN = 'n(?:[°ºo*\\.]|ro\\.?)?';
  const CI_TOKEN = 'c\\.?\\s*[il1|]\\.?';

  const LABEL_DEFS = [
    { key: 'numeroControl', re: new RegExp(`\\b(?:${NRO_TOKEN}\\s*(?:de\\s*)?control|control\\s*(?:${NRO_TOKEN})?|ticket\\s*(?:${NRO_TOKEN})?)(?:\\s*\\((?:bloqueado|editable)\\))?(?:\\s*[:#]|\\s+-\\s+|\\s*$|\\s+)`, 'gi') },
    { key: 'fecha', re: /\bfecha(?:\s+del\s+ticket)?(?:\s*[:#]|\s+-\s+|\s*$|\s+)/gi },
    { key: 'contratante', re: /\b(?:contratante|cliente)(?:\s*[:#]|\s+-\s+|\s*$|\s+)/gi },
    { key: 'ods', re: new RegExp(`\\b(?:${NRO_TOKEN}\\s*(?:de\\s*)?)?o\\.?\\s*d\\.?\\s*s\\.?(?:\\s*[:#]|\\s+-\\s+|\\s*$|\\s+)`, 'gi') },
    { key: 'contrato', re: new RegExp(`\\b(?:${NRO_TOKEN}\\s*(?:de\\s*)?)?contrato(?:\\s*[:#]|\\s+-\\s+|\\s*$|\\s+)`, 'gi') },
    { key: 'placaChuto', re: /\bplaca\s*(?:del\s*)?chuto(?:\s*[:#]|\s+-\s+|\s*$|\s+)/gi },
    { key: 'numeroUnidad', re: new RegExp(`\\b(?:${NRO_TOKEN}\\s*(?:de\\s*)?unidad|unidad\\s*${NRO_TOKEN})(?:\\s*[:#]|\\s+-\\s+|\\s*$|\\s+)`, 'gi') },
    { key: 'placaVacuum', re: /\bplaca\s*(?:del\s*)?vacuum(?:\s*[:#]|\s+-\s+|\s*$|\s+)/gi },
    { key: 'codigoEquipo', re: /\bc[oó]digo(?:\s*(?:de\\s*)?equipo)?(?:\s*[:#]|\s+-\s+|\s*$|\s+)/gi },
    { key: 'capacidadBbl', re: /\bcapacidad(?:\s*\(?\s*bbl\s*\)?)?(?:\s*[:#]|\s+-\s+|\s*$|\s+)/gi },
    { key: 'fluidos', re: /\bfluido\s*transportado(?:\s*[:#]|\s+-\s+|\s*$|\s+)/gi },
    { key: 'origenLocacion', re: /\borigen\s*\(\s*locaci[oó]n\s*\)(?:\s*[:#]|\s+-\s+|\s*$|\s+)|\borigen\s*[:#]\s*/gi },
    { key: 'tanqueFosa', re: new RegExp(`\\btanque\\s*(?:\\/|\\s+o\\s+)\\s*fosa(?:\\s*${NRO_TOKEN})?(?:\\s*[:#]|\\s+-\\s+|\\s*$|\\s+)`, 'gi') },
    { key: 'destinoDescarga', re: /\bdestino\s*\(\s*descarga\s*\)(?:\s*[:#]|\s+-\s+|\s*$|\s+)|\bdestino\s*[:#]\s*/gi },
    { key: 'nivelInicial', re: /\bnivel\s*inicial(?:\s*[:#]|\s+-\s+|\s*$|\s+)/gi },
    { key: 'nivelFinal', re: /\bnivel\s*final(?:\s*[:#]|\s+-\s+|\s*$|\s+)/gi },
    { key: 'cantViajes', re: /\bcant(?:idad)?\.?\s*(?:de\s*)?viajes(?:\s*[:#]|\s+-\s+|\s*$|\s+)|\bviajes\s*[:#]\s*/gi },
    { key: 'totalHoras', re: /\btotal\s*(?:de\s*)?horas(?:\s+auto)?(?:\s*[:#]|\s+-\s+|\s*$|\s+)/gi },
    { key: 'conductorCI', re: new RegExp(`\\b${CI_TOKEN}\\s*\\(\\s*(?:conductor|chofer)\\s*\\)(?:\\s*[:#]|\\s+-\\s+|\\s*$|\\s+)`, 'gi') },
    { key: 'ayudanteCI', re: new RegExp(`\\b${CI_TOKEN}\\s*\\(\\s*ayudante\\s*\\)(?:\\s*[:#]|\\s+-\\s+|\\s*$|\\s+)`, 'gi') },
    { key: 'conductor', re: /\b(?:conductor|chofer)(?:\s*[:#]|\s+-\s+|\s*$|\s+)/gi },
    { key: 'ayudante', re: /\bayudante(?:\s*[:#]|\s+-\s+|\s*$|\s+)/gi },
    { key: 'observaciones', re: /\bobservaci[oó]n(?:es)?(?:\s*[:#]|\s+-\s+|\s*$|\s+)/gi },
    { key: 'horaLlegada', re: /\bhora\s*(?:de\s*)?llegada(?:\s*[:#]|\s+-\s+|\s*$|\s+)/gi },
    { key: 'horaSalida', re: /\bhora\s*(?:de\s*)?salida(?:\s*[:#]|\s+-\s+|\s*$|\s+)/gi },
    { key: 'nombreApellido', re: /\bnombre\s*y\s*apellido(?:\s*[:#]|\s+-\s+|\s*$|\s+)/gi },
    { key: 'ciGenerica', re: new RegExp(`\\b${CI_TOKEN}(?:\\s*[:#]|\\s+-\\s+|\\s*$|\\s+)`, 'gi') }
  ];

  function encontrarEtiquetasEnLinea(linea) {
    const matches = [];
    for (const def of LABEL_DEFS) {
      def.re.lastIndex = 0;
      let m;
      while ((m = def.re.exec(linea)) !== null) {
        const prevChar = m.index > 0 ? linea[m.index - 1] : '';
        if (prevChar && /[A-Za-z0-9\-/]/.test(prevChar)) continue;
        matches.push({
          key: def.key,
          start: m.index,
          end: m.index + m[0].length,
          raw: m[0]
        });
      }
    }
    matches.sort((a, b) => a.start - b.start || b.end - a.end);
    const filtrados = [];
    for (const item of matches) {
      const prev = filtrados[filtrados.length - 1];
      if (!prev || item.start >= prev.end) {
        filtrados.push(item);
      }
    }
    return filtrados;
  }

  function parsearTextoTicket(rawText) {
    const resultado = {};
    const textNorm = String(rawText || '')
      .replace(/\r\n/g, '\n')
      .replace(/\r/g, '\n')
      .replace(/[–—]/g, '-')
      .replace(/\u00A0/g, ' ');

    const lines = textNorm
      .split('\n')
      .map((l) => l.replace(/\s+/g, ' ').trim())
      .filter(Boolean);

    let seccion = 'general';
    let modoDosColumnas = false;
    let capturandoObs = false;
    const obsLines = [];

    const asignarSiVacio = (key, val) => {
      if (!val) return;
      if (key === 'fluidos') return;
      if (!resultado[key]) resultado[key] = val;
    };

    const asignarCampo = (key, rawVal, sec, idxEnLinea = 0, totalMismaKey = 1) => {
      if (key === 'fluidos') {
        const parsed = extraerFluidosTexto(rawVal);
        if (parsed.fluidos.length > 0) {
          resultado.fluidos = Array.from(new Set([...(resultado.fluidos || []), ...parsed.fluidos]));
        }
        if (parsed.fluidoOtroTexto) {
          asignarSiVacio('fluidoOtroTexto', parsed.fluidoOtroTexto);
        }
        return parsed.fluidos.length > 0 || Boolean(parsed.fluidoOtroTexto);
      }

      const v = limpiarValorOcr(rawVal);
      if (!v) return false;

      if (key === 'fecha') {
        const f = normalizarFechaTexto(v);
        if (f) { asignarSiVacio('fecha', f); return true; }
        return false;
      }
      if (key === 'numeroControl') {
        const limpioCtrl = v.replace(/\s*\+\s*$/, '').replace(/\s+(bloqueado|editable)$/i, '').trim();
        if (limpioCtrl && !/^(fecha|contratante|ods|contrato)$/i.test(stripAccents(limpioCtrl))) {
          asignarSiVacio('numeroControl', limpioCtrl);
          return true;
        }
        return false;
      }
      if (key === 'capacidadBbl') {
        const n = normalizarNumeroTexto(v, false);
        if (n) { asignarSiVacio('capacidadBbl', n); return true; }
        return false;
      }
      if (key === 'cantViajes') {
        const n = normalizarNumeroTexto(v, true);
        if (n) { asignarSiVacio('cantViajes', n); return true; }
        return false;
      }
      if (key === 'conductorCI' || key === 'ayudanteCI') {
        const ci = normalizarCedulaTexto(v);
        asignarSiVacio(key, ci || v);
        return true;
      }
      if (key === 'placaChuto' || key === 'placaVacuum' || key === 'codigoEquipo') {
        asignarSiVacio(key, v.toUpperCase());
        return true;
      }
      if (key === 'observaciones') {
        obsLines.push(v);
        capturandoObs = true;
        return true;
      }
      if (key === 'nombreApellido') {
        if (modoDosColumnas && totalMismaKey >= 2) {
          asignarSiVacio(idxEnLinea === 0 ? 'despachadoNombre' : 'recibidoNombre', v);
        } else if (sec === 'recibido') {
          asignarSiVacio('recibidoNombre', v);
        } else if (sec === 'despachado') {
          asignarSiVacio('despachadoNombre', v);
        } else if (!resultado.despachadoNombre) {
          resultado.despachadoNombre = v;
        } else {
          asignarSiVacio('recibidoNombre', v);
        }
        return true;
      }
      if (key === 'ciGenerica') {
        const ci = normalizarCedulaTexto(v) || v;
        if (modoDosColumnas && totalMismaKey >= 2) {
          asignarSiVacio(idxEnLinea === 0 ? 'despachadoCI' : 'recibidoCI', ci);
        } else if (sec === 'recibido') {
          asignarSiVacio('recibidoCI', ci);
        } else if (sec === 'despachado') {
          asignarSiVacio('despachadoCI', ci);
        } else if (resultado.conductor && !resultado.conductorCI) {
          resultado.conductorCI = ci;
        } else if (resultado.ayudante && !resultado.ayudanteCI) {
          resultado.ayudanteCI = ci;
        } else if (!resultado.despachadoCI) {
          resultado.despachadoCI = ci;
        } else {
          asignarSiVacio('recibidoCI', ci);
        }
        return true;
      }
      if (key === 'horaLlegada') {
        const h = normalizarHoraTexto(v);
        if (!h) return false;
        if (modoDosColumnas && totalMismaKey >= 2) {
          asignarSiVacio(idxEnLinea === 0 ? 'origenLlegada' : 'destinoLlegada', h);
        } else if (sec === 'recibido') {
          asignarSiVacio('destinoLlegada', h);
        } else if (sec === 'despachado') {
          asignarSiVacio('origenLlegada', h);
        } else if (!resultado.origenLlegada) {
          resultado.origenLlegada = h;
        } else {
          asignarSiVacio('destinoLlegada', h);
        }
        return true;
      }
      if (key === 'horaSalida') {
        const h = normalizarHoraTexto(v);
        if (!h) return false;
        if (modoDosColumnas && totalMismaKey >= 2) {
          asignarSiVacio(idxEnLinea === 0 ? 'origenSalida' : 'destinoSalida', h);
        } else if (sec === 'recibido') {
          asignarSiVacio('destinoSalida', h);
        } else if (sec === 'despachado') {
          asignarSiVacio('origenSalida', h);
        } else if (!resultado.origenSalida) {
          resultado.origenSalida = h;
        } else {
          asignarSiVacio('destinoSalida', h);
        }
        return true;
      }

      asignarSiVacio(key, v);
      return true;
    };

    for (let i = 0; i < lines.length; i += 1) {
      const linea = lines[i];
      const lineaSinAcentos = stripAccents(linea);

      const tieneDespachado = /despachad[oa]\s*por/.test(lineaSinAcentos);
      const tieneRecibido = /recibid[oa]\s*por/.test(lineaSinAcentos);
      if (tieneDespachado && tieneRecibido) {
        seccion = 'despachado';
        modoDosColumnas = true;
        capturandoObs = false;
        continue;
      }
      if (tieneDespachado) {
        seccion = 'despachado';
        modoDosColumnas = false;
        capturandoObs = false;
        continue;
      }
      if (tieneRecibido) {
        seccion = 'recibido';
        modoDosColumnas = false;
        capturandoObs = false;
        continue;
      }
      if (/equipo\s*y\s*carga|datos\s*de\s*la\s*unidad/.test(lineaSinAcentos)) {
        seccion = 'general';
        modoDosColumnas = false;
        capturandoObs = false;
        continue;
      }

      if (esLineaEncabezadoOSeccion(linea)) {
        capturandoObs = false;
        continue;
      }

      const tags = encontrarEtiquetasEnLinea(linea);

      if (capturandoObs) {
        if (tags.length === 0 && !esLineaEncabezadoOSeccion(linea)) {
          const obsLine = limpiarValorOcr(linea);
          if (obsLine) obsLines.push(obsLine);
          continue;
        }
        capturandoObs = false;
      }

      if (tags.length === 0) {
        if ((/\b(crudo|diluente)\b/i.test(linea) && /[\[({☑✓✔☒■●]|otro\s*:/i.test(linea)) || /^otro\s*[:\-]\s*\S/i.test(linea)) {
          asignarCampo('fluidos', linea, seccion);
        }
        continue;
      }

      const conteoPorKey = {};
      tags.forEach((t) => {
        conteoPorKey[t.key] = (conteoPorKey[t.key] || 0) + 1;
      });
      const vistosPorKey = {};

      for (let tIdx = 0; tIdx < tags.length; tIdx += 1) {
        const tag = tags[tIdx];
        const nextTag = tags[tIdx + 1];
        const occurrence = vistosPorKey[tag.key] || 0;
        vistosPorKey[tag.key] = occurrence + 1;

        let valorSegmento = linea.slice(tag.end, nextTag ? nextTag.start : linea.length).trim();

        if (!valorSegmento && !nextTag && i + 1 < lines.length) {
          const sigLinea = lines[i + 1];
          const sigTags = encontrarEtiquetasEnLinea(sigLinea);
          if (sigTags.length === 0 && !esLineaEncabezadoOSeccion(sigLinea)) {
            valorSegmento = sigLinea;
            if (tag.key !== 'observaciones') i += 1;
          }
        }

        if (modoDosColumnas && tag.key === 'ciGenerica' && conteoPorKey.ciGenerica === 1) {
          const todasCI = valorSegmento.match(/[VEve]?\s*[-.]?\s*\d[\d.\s]{4,11}\d/g) || [];
          if (todasCI.length >= 2) {
            asignarSiVacio('despachadoCI', normalizarCedulaTexto(todasCI[0]) || todasCI[0]);
            asignarSiVacio('recibidoCI', normalizarCedulaTexto(todasCI[1]) || todasCI[1]);
            continue;
          }
        }

        if (tag.key === 'horaLlegada' && !valorSegmento && i + 1 < lines.length) {
          const horas = lines[i + 1].match(/\d{1,2}[:;.]\d{2}(?:\s*(?:a\.?m\.?|p\.?m\.?))?/gi);
          if (horas && horas.length >= 1) {
            asignarCampo('horaLlegada', horas[0], seccion, 0, conteoPorKey.horaLlegada);
            if (horas[1] && !resultado.origenSalida) {
              asignarCampo('horaSalida', horas[1], seccion, 0, 1);
            }
          }
          continue;
        }

        asignarCampo(tag.key, valorSegmento, seccion, occurrence, conteoPorKey[tag.key]);
      }
    }

    if (obsLines.length > 0 && !resultado.observaciones) {
      resultado.observaciones = obsLines.join('\n').trim();
    }

    if (!resultado.fecha) {
      const mFechaGlobal = textNorm.match(/\b(\d{4}-\d{2}-\d{2}|\d{1,2}[\/\-]\d{1,2}[\/\-]\d{2,4})\b/);
      if (mFechaGlobal) {
        const f = normalizarFechaTexto(mFechaGlobal[1]);
        if (f) resultado.fecha = f;
      }
    }

    if (!resultado.numeroControl) {
      const mCtrl = textNorm.match(/(?:control|ticket)\s*(?:n[°ºo*.\s]*|ro\.?\s*)?[:#]\s*(?:n[°ºo*.\s]*)?([A-Za-z0-9\-/]+)/i);
      if (mCtrl) resultado.numeroControl = limpiarValorOcr(mCtrl[1]);
    }
    if (resultado.numeroControl) {
      resultado.numeroControl = resultado.numeroControl.replace(/^n[°ºo*.\s]+(?=\d)/i, '').trim();
    }
    if (!resultado.contrato) {
      const mContrato = textNorm.match(/\bcontrato\s+([A-Z0-9][A-Z0-9\-\/]{4,})/i);
      if (mContrato) resultado.contrato = limpiarValorOcr(mContrato[1]);
    }

    Object.keys(resultado).forEach((k) => {
      if (Array.isArray(resultado[k])) {
        if (resultado[k].length === 0) delete resultado[k];
      } else if (!String(resultado[k] || '').trim()) {
        delete resultado[k];
      }
    });

    return resultado;
  }

  // --- Referencias del modal de importación ---
  const btnImportarTicket = document.getElementById('btnImportarTicket');
  const modalImportarTicket = document.getElementById('modalImportarTicket');
  const btnCerrarImportar = document.getElementById('btnCerrarImportar');
  const btnCancelarImportar = document.getElementById('btnCancelarImportar');
  const inputImagenTicket = document.getElementById('inputImagenTicket');
  const inputCamaraTicket = document.getElementById('inputCamaraTicket');
  const importDropzone = document.getElementById('importDropzone');
  const btnSeleccionarImagen = document.getElementById('btnSeleccionarImagen');
  const btnTomarFoto = document.getElementById('btnTomarFoto');
  const importWorkspace = document.getElementById('importWorkspace');
  const importPreviewImg = document.getElementById('importPreviewImg');
  const importImageName = document.getElementById('importImageName');
  const btnRotarIzq = document.getElementById('btnRotarIzq');
  const btnRotarDer = document.getElementById('btnRotarDer');
  const btnCambiarImagen = document.getElementById('btnCambiarImagen');
  const ocrFormato = document.getElementById('ocrFormato');
  const ocrFiltroImagen = document.getElementById('ocrFiltroImagen');
  const ocrMotor = document.getElementById('ocrMotor');
  const importGeminiConfig = document.getElementById('importGeminiConfig');
  const geminiApiKeyInput = document.getElementById('geminiApiKey');
  const geminiModelSelect = document.getElementById('geminiModel');
  const btnBorrarGeminiKey = document.getElementById('btnBorrarGeminiKey');
  const importProgress = document.getElementById('importProgress');
  const importProgressLabel = document.getElementById('importProgressLabel');
  const importProgressPct = document.getElementById('importProgressPct');
  const importProgressBar = document.getElementById('importProgressBar');
  const importAlert = document.getElementById('importAlert');
  const importPlaceholder = document.getElementById('importPlaceholder');
  const importFieldsSection = document.getElementById('importFieldsSection');
  const importFieldsCount = document.getElementById('importFieldsCount');
  const importFieldsList = document.getElementById('importFieldsList');
  const btnToggleTodosCampos = document.getElementById('btnToggleTodosCampos');
  const optConservarContrato = document.getElementById('optConservarContrato');
  const optLimpiarAntes = document.getElementById('optLimpiarAntes');
  const importRawDetails = document.getElementById('importRawDetails');
  const ocrTextoRaw = document.getElementById('ocrTextoRaw');
  const btnReanalizarTexto = document.getElementById('btnReanalizarTexto');
  const btnEjecutarOcr = document.getElementById('btnEjecutarOcr');
  const btnAplicarOcr = document.getElementById('btnAplicarOcr');

  let importImageDataUrl = null;
  let importImageRotation = 0;
  let importDatosDetectados = {};
  let importEnProceso = false;
  let tesseractLoadPromise = null;

  function cargarGeminiKeyGuardada() {
    try {
      const k = localStorage.getItem(GEMINI_KEY_STORAGE);
      if (k && geminiApiKeyInput) geminiApiKeyInput.value = k;
    } catch (_) {}
  }

  function actualizarVisibilidadMotor() {
    const usarGemini = ocrMotor?.value === 'gemini';
    if (importGeminiConfig) importGeminiConfig.hidden = !usarGemini;
    if (usarGemini) cargarGeminiKeyGuardada();
  }

  function setImportAlert(mensaje, tipo = 'info') {
    if (!importAlert) return;
    if (!mensaje) {
      importAlert.hidden = true;
      importAlert.textContent = '';
      importAlert.className = 'import-alert';
      return;
    }
    importAlert.hidden = false;
    importAlert.className = `import-alert ${tipo}`;
    importAlert.textContent = mensaje;
  }

  function setImportProgress(visible, label = '', pct = 0) {
    if (!importProgress) return;
    importProgress.hidden = !visible;
    if (importProgressLabel) importProgressLabel.textContent = label;
    const clamped = Math.max(0, Math.min(100, Math.round(pct)));
    if (importProgressPct) importProgressPct.textContent = `${clamped}%`;
    if (importProgressBar) importProgressBar.style.width = `${clamped}%`;
  }

  function resetearVistaImportacion() {
    importImageDataUrl = null;
    importImageRotation = 0;
    importDatosDetectados = {};
    if (importDropzone) importDropzone.hidden = false;
    if (importWorkspace) importWorkspace.hidden = true;
    if (importPreviewImg) {
      importPreviewImg.src = '';
      importPreviewImg.style.transform = '';
    }
    if (importFieldsSection) importFieldsSection.hidden = true;
    if (importFieldsList) importFieldsList.innerHTML = '';
    if (importPlaceholder) importPlaceholder.hidden = false;
    if (importRawDetails) {
      importRawDetails.hidden = true;
      importRawDetails.open = false;
    }
    if (ocrTextoRaw) ocrTextoRaw.value = '';
    if (inputImagenTicket) inputImagenTicket.value = '';
    if (inputCamaraTicket) inputCamaraTicket.value = '';
    setImportProgress(false);
    setImportAlert('');
    if (btnEjecutarOcr) btnEjecutarOcr.disabled = true;
    if (btnAplicarOcr) btnAplicarOcr.disabled = true;
  }

  function abrirModalImportar() {
    if (!modalImportarTicket) return;
    modalImportarTicket.classList.add('open');
    modalImportarTicket.setAttribute('aria-hidden', 'false');
    actualizarVisibilidadMotor();
  }

  function cerrarModalImportar() {
    if (!modalImportarTicket) return;
    modalImportarTicket.classList.remove('open');
    modalImportarTicket.setAttribute('aria-hidden', 'true');
  }

  function cargarArchivoImagen(file) {
    if (!file) return;
    if (!file.type || !file.type.startsWith('image/')) {
      showToast('Por favor selecciona un archivo de imagen válido (JPG, PNG, WebP).', 'error');
      return;
    }
    const reader = new FileReader();
    reader.onload = (ev) => {
      importImageDataUrl = ev.target?.result || null;
      importImageRotation = 0;
      importDatosDetectados = {};
      if (!importImageDataUrl) return;
      if (importPreviewImg) {
        importPreviewImg.src = importImageDataUrl;
        importPreviewImg.style.transform = 'rotate(0deg)';
      }
      if (importImageName) importImageName.textContent = file.name || 'imagen-ticket';
      if (importDropzone) importDropzone.hidden = true;
      if (importWorkspace) importWorkspace.hidden = false;
      if (importFieldsSection) importFieldsSection.hidden = true;
      if (importPlaceholder) importPlaceholder.hidden = false;
      if (importRawDetails) importRawDetails.hidden = true;
      setImportAlert('');
      setImportProgress(false);
      if (btnEjecutarOcr) btnEjecutarOcr.disabled = false;
      if (btnAplicarOcr) btnAplicarOcr.disabled = true;
    };
    reader.onerror = () => {
      showToast('No se pudo leer el archivo de imagen seleccionado.', 'error');
    };
    reader.readAsDataURL(file);
  }

  function rotarVistaPrevia(delta) {
    if (!importImageDataUrl || !importPreviewImg) return;
    importImageRotation = (importImageRotation + delta + 360) % 360;
    importPreviewImg.style.transform = `rotate(${importImageRotation}deg)`;
  }

  function calcularUmbralOtsu(grayData) {
    const hist = new Uint32Array(256);
    for (let i = 0; i < grayData.length; i += 1) hist[grayData[i]] += 1;
    const total = grayData.length;
    let sum = 0;
    for (let t = 0; t < 256; t += 1) sum += t * hist[t];
    let sumB = 0;
    let wB = 0;
    let maxVar = 0;
    let threshold = 128;
    for (let t = 0; t < 256; t += 1) {
      wB += hist[t];
      if (wB === 0) continue;
      const wF = total - wB;
      if (wF === 0) break;
      sumB += t * hist[t];
      const mB = sumB / wB;
      const mF = (sum - sumB) / wF;
      const varBetween = wB * wF * (mB - mF) * (mB - mF);
      if (varBetween > maxVar) {
        maxVar = varBetween;
        threshold = t;
      }
    }
    return threshold;
  }

  function crearCanvasImagen(dataUrl, rotationDeg = 0, modoFiltro = 'auto', maxSide = 2200) {
    return new Promise((resolve, reject) => {
      const img = new Image();
      img.onload = () => {
        const rotRad = (rotationDeg * Math.PI) / 180;
        const rotated = rotationDeg === 90 || rotationDeg === 270;
        const origW = rotated ? img.naturalHeight : img.naturalWidth;
        const origH = rotated ? img.naturalWidth : img.naturalHeight;

        let scale = 1;
        const longest = Math.max(origW, origH);
        if (origW < 1400 && modoFiltro !== 'jpeg_ia') {
          scale = Math.min(2.2, 1600 / Math.max(1, origW));
        }
        if (longest * scale > maxSide) {
          scale = maxSide / Math.max(1, longest);
        }

        const outW = Math.max(1, Math.round(origW * scale));
        const outH = Math.max(1, Math.round(origH * scale));
        const canvas = document.createElement('canvas');
        canvas.width = outW;
        canvas.height = outH;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          reject(new Error('No se pudo inicializar el lienzo de imagen.'));
          return;
        }

        ctx.fillStyle = '#ffffff';
        ctx.fillRect(0, 0, outW, outH);
        ctx.save();
        ctx.translate(outW / 2, outH / 2);
        ctx.rotate(rotRad);
        ctx.drawImage(
          img,
          -(img.naturalWidth * scale) / 2,
          -(img.naturalHeight * scale) / 2,
          img.naturalWidth * scale,
          img.naturalHeight * scale
        );
        ctx.restore();

        if (modoFiltro === 'auto' || modoFiltro === 'binario') {
          const imageData = ctx.getImageData(0, 0, outW, outH);
          const d = imageData.data;
          const totalPx = outW * outH;
          const gray = new Uint8Array(totalPx);
          const hist = new Uint32Array(256);

          for (let i = 0, p = 0; i < d.length; i += 4, p += 1) {
            const g = Math.round(0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2]);
            gray[p] = g;
            hist[g] += 1;
          }

          if (modoFiltro === 'binario') {
            const umbral = calcularUmbralOtsu(gray);
            for (let i = 0, p = 0; i < d.length; i += 4, p += 1) {
              const v = gray[p] >= umbral ? 255 : 0;
              d[i] = v; d[i + 1] = v; d[i + 2] = v;
            }
          } else {
            const lowCut = Math.floor(totalPx * 0.02);
            const highCut = Math.floor(totalPx * 0.98);
            let acc = 0; let minG = 0; let maxG = 255;
            for (let t = 0; t < 256; t += 1) {
              acc += hist[t];
              if (acc >= lowCut) { minG = t; break; }
            }
            acc = 0;
            for (let t = 255; t >= 0; t -= 1) {
              acc += hist[t];
              if (acc >= totalPx - highCut) { maxG = t; break; }
            }
            const span = Math.max(20, maxG - minG);
            for (let i = 0, p = 0; i < d.length; i += 4, p += 1) {
              const norm = Math.max(0, Math.min(255, Math.round(((gray[p] - minG) * 255) / span)));
              d[i] = norm; d[i + 1] = norm; d[i + 2] = norm;
            }
          }
          ctx.putImageData(imageData, 0, 0);
        }

        resolve(canvas);
      };
      img.onerror = () => reject(new Error('No se pudo procesar la imagen.'));
      img.src = dataUrl;
    });
  }

  function cargarTesseract() {
    if (window.Tesseract && typeof window.Tesseract.recognize === 'function') {
      return Promise.resolve(window.Tesseract);
    }
    if (tesseractLoadPromise) return tesseractLoadPromise;
    tesseractLoadPromise = new Promise((resolve, reject) => {
      const script = document.createElement('script');
      script.src = TESSERACT_CDN_URL;
      script.async = true;
      script.onload = () => {
        if (window.Tesseract && typeof window.Tesseract.recognize === 'function') {
          resolve(window.Tesseract);
        } else {
          reject(new Error('No se pudo inicializar el motor OCR Tesseract.'));
        }
      };
      script.onerror = () => {
        tesseractLoadPromise = null;
        reject(new Error('No se pudo descargar el motor OCR. Verifica tu conexión a internet.'));
      };
      document.head.appendChild(script);
    });
    return tesseractLoadPromise;
  }

  const INVERAZULCA_CELLS = [
    { key: 'headerContrato',   rect: [0.300, 0.072, 0.755, 0.140], kind: 'header', psm: '6' },
    { key: 'ods',              rect: [0.834, 0.025, 0.994, 0.068], kind: 'code',   psm: '7' },
    { key: 'fecha',            rect: [0.834, 0.068, 0.994, 0.106], kind: 'date',   psm: '7' },
    { key: 'numeroControl',    rect: [0.834, 0.106, 0.994, 0.150], kind: 'ctrl',   psm: '7' },

    { key: 'placaChuto',       rect: [0.008, 0.242, 0.288, 0.309], kind: 'plate',  psm: '7', hand: true },
    { key: 'numeroUnidad',     rect: [0.296, 0.242, 0.362, 0.309], kind: 'digits', psm: '7', hand: true },
    { key: 'placaVacuum',      rect: [0.369, 0.242, 0.508, 0.309], kind: 'plate',  psm: '7', hand: true },
    { key: 'codigoEquipo',     rect: [0.516, 0.242, 0.680, 0.309], kind: 'code',   psm: '7', hand: true },
    { key: 'capacidadBbl',     rect: [0.690, 0.242, 0.830, 0.309], kind: 'number', psm: '7', hand: true },

    { key: 'fluidoOtroTexto',  rect: [0.415, 0.320, 0.680, 0.362], kind: 'text',   psm: '7', hand: true, onlyIfOtro: true },

    { key: 'origenLocacion',   rect: [0.180, 0.372, 0.506, 0.428], kind: 'loc',    psm: '7', hand: true },
    { key: 'destinoDescarga',  rect: [0.688, 0.372, 0.990, 0.428], kind: 'loc',    psm: '7', hand: true },

    { key: 'tanqueFosa',       rect: [0.184, 0.438, 0.285, 0.482], kind: 'loc',    psm: '7', hand: true },
    { key: 'nivelInicial',     rect: [0.372, 0.432, 0.436, 0.486], kind: 'text',   psm: '7', hand: true },
    { key: 'totalHoras',       rect: [0.764, 0.432, 0.990, 0.486], kind: 'hours',  psm: '7', hand: true },

    { key: 'conductor',        rect: [0.176, 0.494, 0.506, 0.546], kind: 'name',   psm: '7', hand: true },
    { key: 'conductorCI',      rect: [0.610, 0.494, 0.755, 0.546], kind: 'ci',     psm: '7', hand: true },
    { key: 'cantViajes',       rect: [0.840, 0.494, 0.990, 0.546], kind: 'digits', psm: '7', hand: true },

    { key: 'ayudante',         rect: [0.176, 0.553, 0.506, 0.606], kind: 'name',   psm: '7', hand: true },
    { key: 'ayudanteCI',       rect: [0.610, 0.553, 0.755, 0.606], kind: 'ci',     psm: '7', hand: true },

    { key: 'observaciones',    rect: [0.014, 0.652, 0.360, 0.978], kind: 'multi',  psm: '6', hand: true },

    { key: 'despachadoNombre', rect: [0.374, 0.672, 0.678, 0.715], kind: 'name',   psm: '7', hand: true },
    { key: 'despachadoCI',     rect: [0.374, 0.739, 0.678, 0.782], kind: 'ci',     psm: '7', hand: true },
    { key: 'origenLlegada',    rect: [0.374, 0.880, 0.678, 0.923], kind: 'time',   psm: '7', hand: true },
    { key: 'origenSalida',     rect: [0.374, 0.948, 0.678, 0.989], kind: 'time',   psm: '7', hand: true },

    { key: 'recibidoNombre',   rect: [0.688, 0.672, 0.990, 0.715], kind: 'name',   psm: '7', hand: true },
    { key: 'recibidoCI',       rect: [0.688, 0.739, 0.990, 0.782], kind: 'ci',     psm: '7', hand: true },
    { key: 'destinoLlegada',   rect: [0.688, 0.880, 0.990, 0.923], kind: 'time',   psm: '7', hand: true },
    { key: 'destinoSalida',    rect: [0.688, 0.948, 0.990, 0.989], kind: 'time',   psm: '7', hand: true }
  ];

  const INVERAZULCA_CHECKBOXES = [
    { key: 'Crudo',    rect: [0.178, 0.326, 0.193, 0.355] },
    { key: 'Diluente', rect: [0.241, 0.326, 0.256, 0.355] },
    { key: 'Agua',     rect: [0.305, 0.326, 0.321, 0.355] },
    { key: 'Otro',     rect: [0.359, 0.326, 0.374, 0.355] }
  ];

  function analizarTintaRegion(ctx, x, y, w, h, darkThreshold = 165) {
    const ix = Math.max(0, Math.round(x));
    const iy = Math.max(0, Math.round(y));
    const iw = Math.max(1, Math.round(w));
    const ih = Math.max(1, Math.round(h));
    const data = ctx.getImageData(ix, iy, iw, ih).data;
    let dark = 0;
    let minX = iw; let maxX = -1;
    let minY = ih; let maxY = -1;

    for (let py = 0; py < ih; py += 1) {
      for (let px = 0; px < iw; px += 1) {
        const idx = (py * iw + px) * 4;
        const lum = 0.299 * data[idx] + 0.587 * data[idx + 1] + 0.114 * data[idx + 2];
        if (lum < darkThreshold) {
          dark += 1;
          if (px < minX) minX = px;
          if (px > maxX) maxX = px;
          if (py < minY) minY = py;
          if (py > maxY) maxY = py;
        }
      }
    }

    const total = iw * ih;
    const density = dark / Math.max(1, total);
    const bboxW = maxX >= minX ? (maxX - minX + 1) / iw : 0;
    const bboxH = maxY >= minY ? (maxY - minY + 1) / ih : 0;
    return { dark, density, bboxW, bboxH };
  }

  function esCeldaVaciaORaya(stats) {
    if (stats.density < 0.006) return true;
    if (stats.density < 0.045 && stats.bboxH < 0.36 && stats.bboxW > 0.14) return true;
    return false;
  }

  function detectarFluidosInverazulca(sourceCanvas) {
    const ctx = sourceCanvas.getContext('2d');
    const W = sourceCanvas.width;
    const H = sourceCanvas.height;
    const scores = INVERAZULCA_CHECKBOXES.map(({ key, rect }) => {
      const [x0, y0, x1, y1] = rect;
      const inner = analizarTintaRegion(ctx, x0 * W, y0 * H, (x1 - x0) * W, (y1 - y0) * H, 165);
      const tail = analizarTintaRegion(ctx, x0 * W, (y0 - 0.018) * H, (x1 - x0 + 0.012) * W, 0.018 * H, 165);
      const score = inner.density + tail.density * 1.4;
      return { key, inner: inner.density, tail: tail.density, score };
    });

    const scoresOrdenados = scores.map((s) => s.score).sort((a, b) => a - b);
    const mediana = (scoresOrdenados[1] + scoresOrdenados[2]) / 2;
    const marcados = scores
      .filter((s) => s.score > Math.max(mediana * 1.32, mediana + 0.065))
      .map((s) => s.key);

    return { marcados, scores };
  }

  function recortarCeldaCanvas(sourceCanvas, rect, scale = 2.0, padPx = 10, suave = false) {
    const W = sourceCanvas.width;
    const H = sourceCanvas.height;
    const [x0, y0, x1, y1] = rect;
    const sx = Math.max(0, Math.round(x0 * W));
    const sy = Math.max(0, Math.round(y0 * H));
    const sw = Math.max(2, Math.round((x1 - x0) * W));
    const sh = Math.max(2, Math.round((y1 - y0) * H));

    const out = document.createElement('canvas');
    out.width = Math.round(sw * scale) + padPx * 2;
    out.height = Math.round(sh * scale) + padPx * 2;
    const ctx = out.getContext('2d');
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, out.width, out.height);
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(sourceCanvas, sx, sy, sw, sh, padPx, padPx, Math.round(sw * scale), Math.round(sh * scale));

    if (!suave) {
      const imgData = ctx.getImageData(0, 0, out.width, out.height);
      const d = imgData.data;
      for (let i = 0; i < d.length; i += 4) {
        const g = Math.round(0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2]);
        const v = g > 205 ? 255 : Math.max(0, Math.round((g - 40) * 1.25));
        d[i] = v; d[i + 1] = v; d[i + 2] = v;
      }
      ctx.putImageData(imgData, 0, 0);
    }
    return out;
  }

  function limpiarValorCelda(kind, textoRaw) {
    const t = String(textoRaw || '').replace(/\r?\n/g, ' ').replace(/\s+/g, ' ').trim();
    if (!t) return '';
    if (/^[_\-–—.=|]{1,10}$/.test(t)) return '';

    if (kind === 'ctrl') {
      const m = t.replace(/^n[°ºo*.\s]+/i, '').match(/(\d{1,8})/);
      return m ? m[1] : limpiarValorOcr(t);
    }
    if (kind === 'digits') {
      const digits = t.replace(/[^\d]/g, '');
      return digits || '';
    }
    if (kind === 'number') {
      return normalizarNumeroTexto(t, false);
    }
    if (kind === 'hours') {
      const n = normalizarNumeroTexto(t, false);
      return n ? `${n} hrs` : '';
    }
    if (kind === 'ci') {
      return normalizarCedulaTexto(t) || t.replace(/[^0-9VEve.\-]/g, '').trim();
    }
    if (kind === 'date') {
      return normalizarFechaTexto(t);
    }
    if (kind === 'time') {
      return normalizarHoraTexto(t);
    }
    if (kind === 'plate') {
      const clean = t.toUpperCase().replace(/[^A-Z0-9]/g, '');
      return clean.length >= 4 ? clean : '';
    }
    if (kind === 'code') {
      const clean = t.toUpperCase().replace(/\s+/g, '').replace(/[^A-Z0-9\-\/]/g, '');
      return clean.length >= 2 ? clean : '';
    }
    if (kind === 'loc') {
      const clean = t.replace(/[|~_]+/g, '').replace(/\s+/g, ' ').trim();
      return clean.length >= 2 ? clean : '';
    }
    if (kind === 'name') {
      const clean = t.replace(/[^A-Za-zÁÉÍÓÚÜÑáéíóúüñ\s.'-]/g, '').replace(/\s+/g, ' ').trim();
      return clean.length >= 3 ? clean : '';
    }
    if (kind === 'multi') {
      return limpiarValorOcr(textoRaw);
    }
    return limpiarValorOcr(t);
  }

  let ultimoFuePlantillaManusc = false;

  async function leerPlantillaInverazulca(Tesseract, canvas) {
    ultimoFuePlantillaManusc = true;
    const ctx = canvas.getContext('2d');
    const W = canvas.width;
    const H = canvas.height;
    const resultado = {};
    const logLines = ['=== MODO PLANTILLA: INVERAZULCA (por celdas) ==='];

    setImportProgress(true, 'Detectando casillas de fluido...', 22);
    const { marcados, scores } = detectarFluidosInverazulca(canvas);
    if (marcados.length > 0) resultado.fluidos = marcados;
    logLines.push(`Fluidos detectados: ${marcados.join(', ') || '(ninguno)'} [${scores.map((s) => `${s.key}:${(s.score * 100).toFixed(1)}%`).join(' ')}]`);

    const celdasActivas = INVERAZULCA_CELLS.filter((cell) => {
      if (cell.onlyIfOtro && !marcados.includes('Otro')) return false;
      const [x0, y0, x1, y1] = cell.rect;
      const stats = analizarTintaRegion(
        ctx,
        (x0 + 0.005) * W,
        (y0 + 0.006) * H,
        Math.max(2, (x1 - x0 - 0.010) * W),
        Math.max(2, (y1 - y0 - 0.012) * H),
        170
      );
      if (esCeldaVaciaORaya(stats)) {
        logLines.push(`[vacía/raya] ${cell.key} (tinta ${(stats.density * 100).toFixed(2)}%)`);
        return false;
      }
      return true;
    });

    setImportProgress(true, 'Inicializando lector de celdas...', 28);
    const worker = await Tesseract.createWorker('spa');

    try {
      for (let i = 0; i < celdasActivas.length; i += 1) {
        const cell = celdasActivas[i];
        const pct = 30 + ((i + 1) / Math.max(1, celdasActivas.length)) * 65;
        setImportProgress(true, `Leyendo celda ${i + 1}/${celdasActivas.length}: ${cell.key}...`, pct);

        const esImpreso = !cell.hand;
        const cropCanvas = recortarCeldaCanvas(
          canvas,
          cell.rect,
          esImpreso ? 3.2 : 2.5,
          12,
          esImpreso
        );

        const params = { tessedit_pageseg_mode: cell.psm || '7' };
        if (cell.kind === 'digits' || cell.kind === 'ctrl') {
          params.tessedit_char_whitelist = cell.kind === 'ctrl' ? 'N°0123456789' : '0123456789';
        } else if (cell.kind === 'ci') {
          params.tessedit_char_whitelist = 'VE0123456789.-';
        } else if (cell.kind === 'plate') {
          params.tessedit_char_whitelist = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789';
        } else if (cell.kind === 'hours' || cell.kind === 'number') {
          params.tessedit_char_whitelist = '0123456789.,';
        } else if (cell.kind === 'time') {
          params.tessedit_char_whitelist = '0123456789:ampAMP. ';
        } else if (cell.key === 'ods') {
          params.tessedit_char_whitelist = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789-/';
        } else {
          params.tessedit_char_whitelist = '';
        }

        await worker.setParameters(params);
        const { data } = await worker.recognize(cropCanvas);
        const rawCell = (data?.text || '').trim();
        logLines.push(`${cell.key}: ${JSON.stringify(rawCell)}`);

        if (cell.kind === 'header') {
          const mContrato = rawCell.match(/contrato\s*[:\-]?\s*(.+?)(?=\s+contratante|\n|$)/i);
          if (mContrato && !resultado.contrato) {
            const cVal = limpiarValorOcr(mContrato[1]).replace(/\s+/g, '');
            if (cVal.length >= 6) resultado.contrato = cVal;
          }
          const mContratante = rawCell.match(/contratante\s*[:\-]?\s*([A-ZÁÉÍÓÚÑ0-9 ,.&\-]{3,})/i);
          if (mContratante && !resultado.contratante) resultado.contratante = limpiarValorOcr(mContratante[1]);
        } else {
          const val = limpiarValorCelda(cell.kind, rawCell);
          if (val) resultado[cell.key] = val;
        }
      }
    } finally {
      await worker.terminate();
    }

    if (ocrTextoRaw) ocrTextoRaw.value = logLines.join('\n');
    if (importRawDetails) importRawDetails.hidden = false;
    return resultado;
  }

  async function leerImagenConTesseract() {
    ultimoFuePlantillaManusc = false;
    setImportProgress(true, 'Cargando motor OCR (español)...', 8);
    const Tesseract = await cargarTesseract();
    setImportProgress(true, 'Preprocesando imagen...', 18);
    const filtro = ocrFiltroImagen?.value || 'auto';
    const canvas = await crearCanvasImagen(importImageDataUrl, importImageRotation, filtro, 2200);

    if (ocrFormato?.value === 'inverazulca') {
      return leerPlantillaInverazulca(Tesseract, canvas);
    }

    const statusLabels = {
      'loading tesseract core': 'Cargando núcleo OCR...',
      'initializing tesseract': 'Inicializando OCR...',
      'loading language traineddata': 'Descargando diccionario español...',
      'initializing api': 'Preparando reconocimiento...',
      'recognizing text': 'Leyendo texto del ticket...'
    };

    const result = await Tesseract.recognize(canvas, 'spa', {
      logger: (info) => {
        if (!info) return;
        const pctBase = typeof info.progress === 'number' ? info.progress : 0;
        const statusKey = String(info.status || '').toLowerCase();
        const label = statusLabels[statusKey] || 'Procesando imagen...';
        const pctGlobal = statusKey === 'recognizing text'
          ? 35 + pctBase * 60
          : 15 + pctBase * 20;
        setImportProgress(true, label, pctGlobal);
      }
    });

    const texto = result?.data?.text || '';
    if (ocrTextoRaw) ocrTextoRaw.value = texto;
    if (importRawDetails) importRawDetails.hidden = false;
    return parsearTextoTicket(texto);
  }

  async function leerImagenConGemini() {
    ultimoFuePlantillaManusc = false;
    const apiKey = (geminiApiKeyInput?.value || '').trim();
    if (!apiKey) {
      throw new Error('Ingresa tu clave API de Gemini para usar el modo IA, o cambia a OCR Local.');
    }
    try { localStorage.setItem(GEMINI_KEY_STORAGE, apiKey); } catch (_) {}

    const model = geminiModelSelect?.value || 'gemini-2.5-flash';
    setImportProgress(true, 'Optimizando imagen...', 20);
    const canvas = await crearCanvasImagen(importImageDataUrl, importImageRotation, 'jpeg_ia', 1600);
    const base64Data = canvas.toDataURL('image/jpeg', 0.85).split(',')[1];

    setImportProgress(true, `Analizando ticket con ${model}...`, 55);
    const prompt = [
      'Analiza esta imagen de un Ticket de Servicio / Descarga venezolano (formato INVERSIONES AZUL C.A. / INVERAZULCA o similar).',
      'Muchos campos están escritos a mano (placas, unidad, fluido marcado con check, origen, destino, horas, conductor, ayudante, cédulas, viajes).',
      'Reglas importantes:',
      '- En "N° de control", quita el prefijo "N° " (ej: "N° 201" -> "201").',
      '- En el encabezado central lee "Contrato ..." y "Contratante: ...".',
      '- En el recuadro superior derecho lee "N° ODS:" y "FECHA" (si está en blanco devuelve "").',
      '- Si una celda tiene solo una raya horizontal "—" (como Código o Capacidad), devuelve "".',
      '- En "Fluido transportado", devuelve en el arreglo SOLO la(s) opción(es) con marca/check/X dibujada: "Crudo", "Diluente", "Agua", "Otro".',
      '- En "Total de horas", si hay un número como "12", devuelve "12 hrs".',
      '- En las cédulas ("C.I."), devuelve el formato "V-13.056.938" (si no hay prefijo E/V, usa "V-").',
      '- Ignora la fila "Firma:" en Despachado por / Recibido por.',
      'Devuelve ÚNICAMENTE un objeto JSON válido con estas claves exactas (deja "" o [] si está vacío):',
      'codigoFormato, revision, fechaFormato, numeroControl, fecha (YYYY-MM-DD), contratante, ods, numeroODT, contrato,',
      'lugarTrabajo, dptoSolicitante, personaSolicitante, telefonoContacto, fechaInicio (YYYY-MM-DD), fechaCulminacion (YYYY-MM-DD),',
      'placaChuto, numeroUnidad, placaVacuum, codigoEquipo, capacidadBbl (solo número),',
      'fluidos (arreglo), fluidoOtroTexto,',
      'origenLocacion, tanqueFosa, destinoDescarga, nivelInicial, nivelFinal, cantViajes (solo entero), totalHoras,',
      'conductor, conductorCI, ayudante, ayudanteCI, observaciones,',
      'despachadoNombre, despachadoCI, origenLlegada (HH:MM 24h), origenSalida (HH:MM 24h),',
      'recibidoNombre, recibidoCI, destinoLlegada (HH:MM 24h), destinoSalida (HH:MM 24h).'
    ].join(' ');

    const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(apiKey)}`;
    const res = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        contents: [
          {
            parts: [
              { text: prompt },
              { inlineData: { mimeType: 'image/jpeg', data: base64Data } }
            ]
          }
        ],
        generationConfig: {
          temperature: 0,
          responseMimeType: 'application/json'
        }
      })
    });

    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      throw new Error(data?.error?.message || `Error HTTP ${res.status} al consultar Gemini.`);
    }

    const rawText = data?.candidates?.[0]?.content?.parts?.[0]?.text || '';
    if (ocrTextoRaw) ocrTextoRaw.value = rawText;
    if (importRawDetails) importRawDetails.hidden = false;

    let parsed;
    try {
      const cleaned = rawText.replace(/^```json\s*/i, '').replace(/```\s*$/, '').trim();
      parsed = JSON.parse(cleaned);
    } catch (_) {
      throw new Error('La respuesta de IA no tuvo formato JSON válido.');
    }

    const limpio = {};
    CAMPOS_IMPORTABLES.forEach(({ key, type }) => {
      const val = parsed?.[key];
      if (val === undefined || val === null) return;
      if (type === 'fluidos') {
        const arr = normalizarFluidos(val).filter((f) => ['Crudo', 'Diluente', 'Agua', 'Otro'].includes(f));
        if (arr.length > 0) limpio.fluidos = arr;
      } else if (type === 'date') {
        const f = normalizarFechaTexto(val);
        if (f) limpio[key] = f;
      } else if (type === 'time') {
        const h = normalizarHoraTexto(val);
        if (h) limpio[key] = h;
      } else if (type === 'number') {
        const n = normalizarNumeroTexto(val, key === 'cantViajes');
        if (n) limpio[key] = n;
      } else {
        const s = limpiarValorOcr(val);
        if (s) limpio[key] = s;
      }
    });
    return limpio;
  }

  function actualizarBotonToggleCampos() {
    if (!btnToggleTodosCampos || !importFieldsList) return;
    const checks = Array.from(importFieldsList.querySelectorAll('input[type="checkbox"][data-import-check]'));
    const todosMarcados = checks.length > 0 && checks.every((c) => c.checked);
    btnToggleTodosCampos.textContent = todosMarcados ? 'Desmarcar todos' : 'Marcar todos';
    if (btnAplicarOcr) btnAplicarOcr.disabled = !checks.some((c) => c.checked);
  }

  function renderizarCamposImportados(datos) {
    importDatosDetectados = { ...datos };
    if (!importFieldsList || !importFieldsSection || !importPlaceholder) return;

    const entradas = CAMPOS_IMPORTABLES.filter((c) => {
      const v = datos[c.key];
      return Array.isArray(v) ? v.length > 0 : Boolean(v && String(v).trim());
    });

    if (importFieldsCount) importFieldsCount.textContent = String(entradas.length);
    importFieldsList.innerHTML = '';

    if (entradas.length === 0) {
      importFieldsSection.hidden = true;
      importPlaceholder.hidden = false;
      if (btnAplicarOcr) btnAplicarOcr.disabled = true;
      setImportAlert(
        'No se pudieron identificar campos con claridad. Prueba rotar la imagen, cambiar "Mejora de imagen" a "Alto contraste B/N", usar el modo IA para texto escrito a mano o revisar el texto OCR.',
        'warning'
      );
      if (importRawDetails) importRawDetails.open = true;
      return;
    }

    importPlaceholder.hidden = true;
    importFieldsSection.hidden = false;

    entradas.forEach(({ key, label, type }) => {
      const val = Array.isArray(datos[key]) ? datos[key].join(', ') : String(datos[key] || '');
      const row = document.createElement('div');
      row.className = 'import-field-row';
      row.dataset.fieldKey = key;

      const check = document.createElement('input');
      check.type = 'checkbox';
      const elActual = document.getElementById(key);
      const valorActual = elActual ? String(elActual.value || '').trim() : '';
      const sospechosoContrato =
        ultimoFuePlantillaManusc &&
        (key === 'ods' || key === 'contrato') &&
        valorActual.length > 0 &&
        !val.includes('/');
      check.checked = !sospechosoContrato;
      if (sospechosoContrato) row.classList.add('unchecked');
      check.dataset.importCheck = key;
      check.setAttribute('aria-label', `Aplicar ${label}`);
      check.addEventListener('change', () => {
        row.classList.toggle('unchecked', !check.checked);
        actualizarBotonToggleCampos();
      });

      const lbl = document.createElement('label');
      lbl.className = 'import-field-label';
      lbl.textContent = label;
      lbl.addEventListener('click', () => {
        check.checked = !check.checked;
        row.classList.toggle('unchecked', !check.checked);
        actualizarBotonToggleCampos();
      });

      let input;
      if (type === 'textarea') {
        input = document.createElement('textarea');
        input.rows = 2;
      } else {
        input = document.createElement('input');
        input.type = type === 'date' || type === 'time' || type === 'number' ? type : 'text';
        if (type === 'number') input.step = 'any';
      }
      input.className = 'import-field-input';
      input.value = val;
      input.dataset.importValue = key;
      if (type === 'fluidos') {
        input.placeholder = 'Crudo, Diluente, Agua, Otro';
      }

      row.appendChild(check);
      row.appendChild(lbl);
      row.appendChild(input);
      importFieldsList.appendChild(row);
    });

    setImportAlert(
      ultimoFuePlantillaManusc
        ? `Se detectaron ${entradas.length} campo(s) con la plantilla INVERAZULCA. Por ser datos manuscritos, revisa placas/nombres o usa "IA Gemini Vision" para máxima precisión.`
        : `Se detectaron ${entradas.length} campo(s). Verifica los valores y pulsa "Aplicar al Formulario".`,
      ultimoFuePlantillaManusc ? 'info' : 'success'
    );
    actualizarBotonToggleCampos();
  }

  async function ejecutarLecturaTicket() {
    if (!importImageDataUrl || importEnProceso) return;
    importEnProceso = true;
    setImportAlert('');
    if (btnEjecutarOcr) {
      btnEjecutarOcr.disabled = true;
      btnEjecutarOcr.textContent = 'Leyendo...';
    }
    if (btnAplicarOcr) btnAplicarOcr.disabled = true;

    try {
      const usarGemini = ocrMotor?.value === 'gemini';
      const datos = usarGemini ? await leerImagenConGemini() : await leerImagenConTesseract();
      setImportProgress(true, 'Lectura completada', 100);
      renderizarCamposImportados(datos);
      setTimeout(() => {
        if (!importEnProceso) setImportProgress(false);
      }, 900);
    } catch (err) {
      setImportProgress(false);
      setImportAlert(err?.message || 'Error al leer la imagen del ticket.', 'error');
      showToast(err?.message || 'Error al leer la imagen.', 'error');
    } finally {
      importEnProceso = false;
      if (btnEjecutarOcr) {
        btnEjecutarOcr.disabled = !importImageDataUrl;
        btnEjecutarOcr.textContent = 'Leer Imagen';
      }
    }
  }

  function marcarCampoImportado(el) {
    if (!el) return;
    el.classList.add('campo-importado');
    const limpiar = () => el.classList.remove('campo-importado');
    el.addEventListener('input', limpiar, { once: true });
    el.addEventListener('change', limpiar, { once: true });
    setTimeout(limpiar, 12000);
  }

  function aplicarDatosImportados() {
    if (!importFieldsList) return;
    const checks = Array.from(importFieldsList.querySelectorAll('input[type="checkbox"][data-import-check]:checked'));
    if (checks.length === 0) {
      showToast('Marca al menos un campo para aplicar al formulario.', 'error');
      return;
    }

    const conservarContrato = Boolean(optConservarContrato?.checked);
    const limpiarAntes = Boolean(optLimpiarAntes?.checked);
    const contratoRespaldo = {};
    if (conservarContrato) {
      CONTRACT_FIELD_IDS.forEach((id) => {
        const el = document.getElementById(id);
        if (el) contratoRespaldo[id] = el.value;
      });
    }

    if (limpiarAntes) {
      form?.reset();
      if (conservarContrato) {
        CONTRACT_FIELD_IDS.forEach((id) => {
          const el = document.getElementById(id);
          if (el && contratoRespaldo[id] !== undefined) el.value = contratoRespaldo[id];
        });
      }
      syncFluidoOtroState();
    }

    editingRecordId = null;
    editingRecordKey = null;

    const seleccionados = {};
    checks.forEach((check) => {
      const key = check.dataset.importCheck;
      const valueEl = importFieldsList.querySelector(`[data-import-value="${key}"]`);
      if (key && valueEl) {
        seleccionados[key] = valueEl.value.trim();
      }
    });

    let aplicados = 0;

    if (seleccionados.fluidos !== undefined) {
      const lista = normalizarFluidos(seleccionados.fluidos).map((f) => f.toLowerCase());
      document.querySelectorAll('input[name="fluido"]').forEach((cb) => {
        const debeMarcar = lista.some((item) => item === String(cb.value || '').toLowerCase());
        cb.checked = debeMarcar;
        if (debeMarcar) marcarCampoImportado(cb.closest('.fluid-pill'));
      });
      aplicados += 1;
    }

    Object.entries(seleccionados).forEach(([key, val]) => {
      if (key === 'fluidos') return;
      if (key === 'fluidoOtroTexto') {
        if (fluidoOtroCheck) {
          fluidoOtroCheck.checked = Boolean(val);
          if (val) marcarCampoImportado(fluidoOtroCheck.closest('.fluid-pill'));
        }
        if (fluidoOtroTexto) {
          fluidoOtroTexto.disabled = !fluidoOtroCheck?.checked;
          fluidoOtroTexto.value = val;
          marcarCampoImportado(fluidoOtroTexto);
          aplicados += 1;
        }
        return;
      }
      if (key === 'numeroControl') {
        if (numeroControlInput) {
          numeroControlInput.value = val;
          setControlLocked(false);
          marcarCampoImportado(numeroControlInput);
          aplicados += 1;
        }
        return;
      }
      if (key === 'fecha' || key === 'fechaInicio' || key === 'fechaCulminacion') {
        const el = document.getElementById(key);
        const f = normalizarFechaInput(val);
        if (el && f) {
          el.value = f;
          marcarCampoImportado(el);
          aplicados += 1;
        }
        return;
      }
      if (['origenLlegada', 'origenSalida', 'destinoLlegada', 'destinoSalida'].includes(key)) {
        const el = document.getElementById(key);
        const h = normalizarHoraInput(val);
        if (el && h) {
          el.value = h;
          marcarCampoImportado(el);
          aplicados += 1;
        }
        return;
      }
      const el = document.getElementById(key);
      if (el) {
        el.value = val;
        marcarCampoImportado(el);
        aplicados += 1;
      }
    });

    syncFluidoOtroState();
    if (seleccionados.fluidoOtroTexto && fluidoOtroTexto && fluidoOtroCheck?.checked) {
      fluidoOtroTexto.value = seleccionados.fluidoOtroTexto;
    }

    if (!seleccionados.totalHoras && (seleccionados.origenLlegada || seleccionados.destinoLlegada || seleccionados.origenSalida || seleccionados.destinoSalida)) {
      calcularTotalHoras();
    }

    syncPrintHeader();
    cerrarModalImportar();
    showToast(`Ticket importado: ${aplicados} campo(s) rellenado(s). Revisa antes de guardar.`, 'success');
  }

  // Eventos del modal de importación
  btnImportarTicket?.addEventListener('click', abrirModalImportar);
  btnCerrarImportar?.addEventListener('click', cerrarModalImportar);
  btnCancelarImportar?.addEventListener('click', cerrarModalImportar);
  modalImportarTicket?.addEventListener('click', (e) => {
    if (e.target === modalImportarTicket) cerrarModalImportar();
  });

  btnSeleccionarImagen?.addEventListener('click', (e) => {
    e.stopPropagation();
    inputImagenTicket?.click();
  });
  btnTomarFoto?.addEventListener('click', (e) => {
    e.stopPropagation();
    inputCamaraTicket?.click();
  });
  importDropzone?.addEventListener('click', () => inputImagenTicket?.click());
  importDropzone?.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      inputImagenTicket?.click();
    }
  });
  btnCambiarImagen?.addEventListener('click', resetearVistaImportacion);

  inputImagenTicket?.addEventListener('change', (e) => {
    const file = e.target.files?.[0];
    if (file) cargarArchivoImagen(file);
  });
  inputCamaraTicket?.addEventListener('change', (e) => {
    const file = e.target.files?.[0];
    if (file) cargarArchivoImagen(file);
  });

  ['dragenter', 'dragover'].forEach((evtName) => {
    importDropzone?.addEventListener(evtName, (e) => {
      e.preventDefault();
      importDropzone.classList.add('dragover');
    });
  });
  ['dragleave', 'drop'].forEach((evtName) => {
    importDropzone?.addEventListener(evtName, (e) => {
      e.preventDefault();
      importDropzone.classList.remove('dragover');
    });
  });
  importDropzone?.addEventListener('drop', (e) => {
    const file = e.dataTransfer?.files?.[0];
    if (file) cargarArchivoImagen(file);
  });

  document.addEventListener('paste', (e) => {
    if (!modalImportarTicket?.classList.contains('open')) return;
    const items = Array.from(e.clipboardData?.items || []);
    const imgItem = items.find((item) => item.type.startsWith('image/'));
    if (imgItem) {
      const file = imgItem.getAsFile();
      if (file) {
        cargarArchivoImagen(file);
        showToast('Imagen pegada desde el portapapeles.', 'info');
      }
    }
  });

  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && modalImportarTicket?.classList.contains('open')) {
      cerrarModalImportar();
    }
  });

  btnRotarIzq?.addEventListener('click', () => rotarVistaPrevia(-90));
  btnRotarDer?.addEventListener('click', () => rotarVistaPrevia(90));
  ocrMotor?.addEventListener('change', actualizarVisibilidadMotor);
  btnBorrarGeminiKey?.addEventListener('click', () => {
    try { localStorage.removeItem(GEMINI_KEY_STORAGE); } catch (_) {}
    if (geminiApiKeyInput) geminiApiKeyInput.value = '';
    showToast('Clave API de Gemini eliminada del navegador.', 'info');
  });

  btnEjecutarOcr?.addEventListener('click', ejecutarLecturaTicket);
  btnReanalizarTexto?.addEventListener('click', () => {
    const raw = ocrTextoRaw?.value || '';
    if (!raw.trim()) {
      showToast('No hay texto para analizar.', 'error');
      return;
    }
    const datos = parsearTextoTicket(raw);
    renderizarCamposImportados(datos);
  });

  btnToggleTodosCampos?.addEventListener('click', () => {
    if (!importFieldsList) return;
    const checks = Array.from(importFieldsList.querySelectorAll('input[type="checkbox"][data-import-check]'));
    const marcar = !checks.every((c) => c.checked);
    checks.forEach((c) => {
      c.checked = marcar;
      c.closest('.import-field-row')?.classList.toggle('unchecked', !marcar);
    });
    actualizarBotonToggleCampos();
  });

  btnAplicarOcr?.addEventListener('click', () => {
    window.__sigacTicketImportado = true;
    aplicarDatosImportados();
  });
// =========================================================
  // Modal "Crear Nuevo Reporte" (Hoja: Reportes )
  // =========================================================
  const API_MODULO_REPORTES = 'reportes';
  const btnCrearNuevoReporte = document.getElementById('btnCrearNuevoReporte');
  const modalReportes = document.getElementById('modalReportes');
  const btnCerrarReportes = document.getElementById('btnCerrarReportes');
  const btnCerrarReportesFooter = document.getElementById('btnCerrarReportesFooter');
  const btnRecargarReportesSheet = document.getElementById('btnRecargarReportesSheet');
  const buscarReportesInput = document.getElementById('buscarReportesInput');
  const reportesSyncStatus = document.getElementById('reportesSyncStatus');
  const reportesItems = document.getElementById('reportesItems');

  let reportesCache = [];
  let origenUltimoReportes = 'sheets';
  let errorUltimoReportes = '';
  let cargaReportesEnCurso = null;

  async function consultarHojaReportes(paramsObj = {}) {
    const sep = GOOGLE_SHEET_URL.includes('?') ? '&' : '?';
    const params = new URLSearchParams({
      modulo: API_MODULO_REPORTES,
      hoja: 'Reportes',
      ...paramsObj,
      t: String(Date.now())
    });
    const response = await fetch(`${GOOGLE_SHEET_URL}${sep}${params.toString()}`, {
      method: 'GET',
      cache: 'no-store',
      redirect: 'follow'
    });
    return parseJsonResponse(response);
  }

  async function cargarReportesDesdeSheets(forzar = false) {
    if (cargaReportesEnCurso && !forzar) return cargaReportesEnCurso;

    const ejecutar = async () => {
      const consultas = [
        { action: 'getReportes' },
        { action: 'getHistorial' },
        { action: 'listar' },
        {}
      ];
      let ultimoError = null;

      for (const params of consultas) {
        try {
          const json = await consultarHojaReportes(params);
          let listaRemota = extraerListaRegistros(json);
          if (!listaRemota && typeof json?.data === 'string') {
            try {
              listaRemota = extraerListaRegistros(JSON.parse(json.data));
            } catch (_) {}
          }

          if (Array.isArray(listaRemota)) {
            reportesCache = listaRemota;
            origenUltimoReportes = 'sheets';
            errorUltimoReportes = '';
            return reportesCache;
          }

          const mensajeError = json?.message || json?.error || json?.msg || json?.mensaje;
          ultimoError = new Error(mensajeError || 'La API no devolvió registros para la hoja Reportes');
        } catch (err) {
          ultimoError = err;
        }
      }

      reportesCache = [];
      origenUltimoReportes = 'error';
      errorUltimoReportes = ultimoError?.message || 'Sin conexión con Google Sheets';
      return reportesCache;
    };

    cargaReportesEnCurso = ejecutar().finally(() => {
      cargaReportesEnCurso = null;
    });
    return cargaReportesEnCurso;
  }

  function filtrarReportes(lista, termino) {
    const q = String(termino || '').trim().toLowerCase();
    if (!q) return lista;
    return lista.filter((item) => {
      if (item && typeof item === 'object') {
        return Object.values(item).join(' ').toLowerCase().includes(q);
      }
      return String(item || '').toLowerCase().includes(q);
    });
  }

  function renderizarReportes(lista = reportesCache, filtro = '') {
    if (!reportesItems) return;

    if (origenUltimoReportes === 'error') {
      if (reportesSyncStatus) {
        reportesSyncStatus.textContent = `Error al cargar la hoja Reportes: ${errorUltimoReportes}`;
      }
      reportesItems.innerHTML = `<div class="reportes-empty">No se pudo cargar desde Google Sheets (${escapeHtml(errorUltimoReportes)}).</div>`;
      return;
    }

    const filtrados = filtrarReportes(lista, filtro);
    if (reportesSyncStatus) {
      reportesSyncStatus.textContent = `Google Sheets (Hoja: Reportes) · ${filtrados.length} de ${lista.length} registro(s).`;
    }

    if (!filtrados.length) {
      reportesItems.innerHTML = '<div class="reportes-empty">No hay registros en la hoja Reportes para este criterio.</div>';
      return;
    }

    // Obtener columnas dinámicamente de los datos recibidos
    const columnas = [];
    filtrados.forEach((row) => {
      if (row && typeof row === 'object') {
        Object.keys(row).forEach((key) => {
          if (!columnas.includes(key)) columnas.push(key);
        });
      }
    });

    const thead = `<thead><tr>${columnas.map((col) => `<th>${escapeHtml(col)}</th>`).join('')}</tr></thead>`;
    const tbody = `<tbody>${filtrados
      .map((row) => {
        const celdas = columnas
          .map((col) => {
            const val = row?.[col];
            const texto = Array.isArray(val) ? val.join(', ') : val ?? '';
            return `<td>${escapeHtml(String(texto))}</td>`;
          })
          .join('');
        return `<tr>${celdas}</tr>`;
      })
      .join('')}</tbody>`;

    reportesItems.innerHTML = `<table class="reportes-table">${thead}${tbody}</table>`;
  }

  function abrirModalReportes() {
    if (!modalReportes) return;
    modalReportes.classList.add('open');
    modalReportes.setAttribute('aria-hidden', 'false');
  }

  function cerrarModalReportes() {
    if (!modalReportes) return;
    modalReportes.classList.remove('open');
    modalReportes.setAttribute('aria-hidden', 'true');
  }

  async function refrescarModalReportes() {
    if (reportesItems) {
      reportesItems.innerHTML = '<div class="reportes-empty">Consultando hoja Reportes en Google Sheets...</div>';
    }
    if (reportesSyncStatus) {
      reportesSyncStatus.textContent = 'Consultando Google Sheets...';
    }
    await cargarReportesDesdeSheets(true);
    renderizarReportes(reportesCache, buscarReportesInput?.value || '');
  }

  btnCrearNuevoReporte?.addEventListener('click', async () => {
    abrirModalReportes();
    await refrescarModalReportes();
  });

  btnCerrarReportes?.addEventListener('click', cerrarModalReportes);
  btnCerrarReportesFooter?.addEventListener('click', cerrarModalReportes);
  modalReportes?.addEventListener('click', (e) => {
    if (e.target === modalReportes) cerrarModalReportes();
  });

  btnRecargarReportesSheet?.addEventListener('click', refrescarModalReportes);
  buscarReportesInput?.addEventListener('input', () => {
    renderizarReportes(reportesCache, buscarReportesInput.value);
  });
  // --- Arranque inicial (100% Sheets) ---
  renderizarTopbar();
  setFechaHoy();
  syncFluidoOtroState();
  setControlLocked(true);
  actualizarBadge(0);

  sincronizarPendientes().finally(() => {
    cargarHistorialDesdeSheets(true).then(() => {
      if (contratoInput?.value && !editingRecordId && !window.__sigacTicketImportado) {
        cargarSiguienteControl(contratoInput.value);
      }
    });
  });
})();
