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
  const btnImportarTicket = document.getElementById('btnImportarTicket');
  const inputImportarTicket = document.getElementById('inputImportarTicket');
  const toastContainer = document.getElementById('toastContainer');

  const CONTRACT_FIELD_IDS = ['ods', 'contrato', 'contratante'];

  // Exclusivamente en memoria desde Google Sheets
  let historialCache = [];
  let editingRecordId = null;
  let editingRecordKey = null;
  let isSaving = false;
  let isImporting = false;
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
      ods: pickField(item, ['ods', 'n_ods'], ''),
      contrato,
      contratante: pickField(item, ['contratante', 'cliente'], ''),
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
      ods: document.getElementById('ods')?.value || '',
      contrato: document.getElementById('contrato')?.value || '',
      contratante: document.getElementById('contratante')?.value || '',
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

    ['ods', 'contrato', 'contratante', 'placaChuto', 'numeroUnidad', 'placaVacuum', 'codigoEquipo', 'capacidadBbl']
      .forEach((k) => setVal(k, data[k]));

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
        item.contratante,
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

  // --- Importar Ticket desde Imagen (OCR + Llenado + Guardado) ---
  function extraerCampoRegex(texto, patrones) {
    for (const regex of patrones) {
      const match = texto.match(regex);
      if (match && match[1]) {
        return match[1].replace(/^[:\s-]+/, '').trim();
      }
    }
    return '';
  }

  function parsearTextoTicket(textoRaw) {
    const texto = String(textoRaw || '').replace(/\r/g, '');
    const tUpper = texto.toUpperCase();

    const datos = {
      numeroControl: extraerCampoRegex(texto, [
        /(?:N[°ºo.]?\s*(?:DE\s*)?CONTROL|CONTROL|TICKET)\s*[:#-]?\s*([A-Z0-9-]+)/i
      ]),
      fecha: normalizarFechaInput(
        extraerCampoRegex(texto, [
          /FECHA\s*[:#-]?\s*(\d{1,2}\/\d{1,2}\/\d{4}|\d{4}-\d{2}-\d{2})/i,
          /(\d{1,2}\/\d{1,2}\/\d{4})/
        ])
      ),
      ods: extraerCampoRegex(texto, [/(?:N[°ºo.]?\s*)?ODS\s*[:#-]?\s*([A-Z0-9/-]+)/i]),
      contrato: extraerCampoRegex(texto, [/CONTRATO\s*[:#-]?\s*([A-Z0-9/-]+)/i]),
      contratante: extraerCampoRegex(texto, [/CONTRATANTE\s*[:#-]?\s*([^\n]+)/i]),
      placaChuto: extraerCampoRegex(texto, [/PLACA\s*(?:DEL\s*)?CHUTO\s*[:#-]?\s*([A-Z0-9-]+)/i]),
      numeroUnidad: extraerCampoRegex(texto, [/(?:N[°ºo.]?\s*(?:DE\s*)?UNIDAD|UNIDAD)\s*[:#-]?\s*([A-Z0-9-]+)/i]),
      placaVacuum: extraerCampoRegex(texto, [/PLACA\s*VACUUM\s*[:#-]?\s*([A-Z0-9-]+)/i]),
      codigoEquipo: extraerCampoRegex(texto, [/C[ÓO]DIGO\s*[:#-]?\s*([A-Z0-9-]+)/i]),
      capacidadBbl: extraerCampoRegex(texto, [/CAPACIDAD\s*(?:\(BBL\))?\s*[:#-]?\s*(\d+(?:[.,]\d+)?)/i]).replace(',', '.'),
      origenLocacion: extraerCampoRegex(texto, [/ORIGEN\s*(?:\(LOCACI[ÓO]N\))?\s*[:#-]?\s*([^\n]+)/i]),
      tanqueFosa: extraerCampoRegex(texto, [/TANQUE\s*\/?\s*FOSA\s*(?:N[°ºo.])?\s*[:#-]?\s*([^\n]+)/i]),
      destinoDescarga: extraerCampoRegex(texto, [/DESTINO\s*(?:\(DESCARGA\))?\s*[:#-]?\s*([^\n]+)/i]),
      nivelInicial: extraerCampoRegex(texto, [/NIVEL\s*INICIAL\s*[:#-]?\s*([^\n]+)/i]),
      nivelFinal: extraerCampoRegex(texto, [/NIVEL\s*FINAL\s*[:#-]?\s*([^\n]+)/i]),
      cantViajes: extraerCampoRegex(texto, [/CANT\.?\s*(?:DE\s*)?VIAJES\s*[:#-]?\s*(\d+)/i]),
      conductor: extraerCampoRegex(texto, [/CONDUCTOR\s*[:#-]?\s*([^\n]+)/i]),
      conductorCI: extraerCampoRegex(texto, [/CONDUCTOR[\s\S]{0,40}?C\.?I\.?\s*[:#-]?\s*([VE]-?[\d.]+)/i]),
      ayudante: extraerCampoRegex(texto, [/AYUDANTE\s*[:#-]?\s*([^\n]+)/i]),
      ayudanteCI: extraerCampoRegex(texto, [/AYUDANTE[\s\S]{0,40}?C\.?I\.?\s*[:#-]?\s*([VE]-?[\d.]+)/i]),
      observaciones: extraerCampoRegex(texto, [/OBSERVACIONES\s*[:#-]?\s*([\s\S]+?)(?:DESPACHADO|RECIBIDO|$)/i]),
      despachadoNombre: extraerCampoRegex(texto, [/DESPACHADO\s*POR[\s\S]{0,40}?NOMBRE(?:\s*Y\s*APELLIDO)?\s*[:#-]?\s*([^\n]+)/i]),
      despachadoCI: extraerCampoRegex(texto, [/DESPACHADO\s*POR[\s\S]{0,60}?C\.?I\.?\s*[:#-]?\s*([VE]-?[\d.]+)/i]),
      origenLlegada: normalizarHoraInput(extraerCampoRegex(texto, [/DESPACHADO[\s\S]{0,140}?LLEGADA\s*[:#-]?\s*(\d{1,2}:\d{2})/i])),
      origenSalida: normalizarHoraInput(extraerCampoRegex(texto, [/DESPACHADO[\s\S]{0,180}?SALIDA\s*[:#-]?\s*(\d{1,2}:\d{2})/i])),
      recibidoNombre: extraerCampoRegex(texto, [/RECIBIDO\s*POR[\s\S]{0,40}?NOMBRE(?:\s*Y\s*APELLIDO)?\s*[:#-]?\s*([^\n]+)/i]),
      recibidoCI: extraerCampoRegex(texto, [/RECIBIDO\s*POR[\s\S]{0,60}?C\.?I\.?\s*[:#-]?\s*([VE]-?[\d.]+)/i]),
      destinoLlegada: normalizarHoraInput(extraerCampoRegex(texto, [/RECIBIDO[\s\S]{0,140}?LLEGADA\s*[:#-]?\s*(\d{1,2}:\d{2})/i])),
      destinoSalida: normalizarHoraInput(extraerCampoRegex(texto, [/RECIBIDO[\s\S]{0,180}?SALIDA\s*[:#-]?\s*(\d{1,2}:\d{2})/i])),
      fluidos: []
    };

    if (/\bCRUDO\b/.test(tUpper)) datos.fluidos.push('Crudo');
    if (/\bDILUENTE\b/.test(tUpper)) datos.fluidos.push('Diluente');
    if (/\bAGUA\b/.test(tUpper)) datos.fluidos.push('Agua');

    return datos;
  }

  function llenarCamposDesdeOCR(extraidos) {
    const setIfFound = (id, valor) => {
      if (!valor) return;
      const el = document.getElementById(id);
      if (el) el.value = valor;
    };

    [
      'numeroControl', 'fecha', 'ods', 'contrato', 'contratante',
      'placaChuto', 'numeroUnidad', 'placaVacuum', 'codigoEquipo', 'capacidadBbl',
      'origenLocacion', 'tanqueFosa', 'destinoDescarga', 'nivelInicial', 'nivelFinal',
      'cantViajes', 'conductor', 'conductorCI', 'ayudante', 'ayudanteCI',
      'observaciones', 'despachadoNombre', 'despachadoCI', 'origenLlegada', 'origenSalida',
      'recibidoNombre', 'recibidoCI', 'destinoLlegada', 'destinoSalida'
    ].forEach((id) => setIfFound(id, extraidos[id]));

    if (Array.isArray(extraidos.fluidos) && extraidos.fluidos.length > 0) {
      document.querySelectorAll('input[name="fluido"]').forEach((el) => {
        if (extraidos.fluidos.includes(el.value)) el.checked = true;
      });
    }

    syncFluidoOtroState();
    calcularTotalHoras();
    syncPrintHeader();
  }

  btnImportarTicket?.addEventListener('click', () => {
    if (!isImporting) inputImportarTicket?.click();
  });

  inputImportarTicket?.addEventListener('change', async (e) => {
    const file = e.target.files?.[0];
    if (!file || isImporting) return;

    if (typeof Tesseract === 'undefined') {
      showToast('No se cargó el motor OCR (Tesseract). Verifica tu conexión.', 'error');
      inputImportarTicket.value = '';
      return;
    }

    isImporting = true;
    const htmlOriginal = btnImportarTicket.innerHTML;
    btnImportarTicket.disabled = true;
    btnImportarTicket.textContent = 'Analizando...';
    showToast('Analizando imagen del ticket...', 'info');

    try {
      const { data: { text } } = await Tesseract.recognize(file, 'spa');
      const extraidos = parsearTextoTicket(text);

      editingRecordId = null;
      editingRecordKey = null;
      llenarCamposDesdeOCR(extraidos);

      showToast('Campos llenados. Guardando en Google Sheets...', 'info');
      await guardarTicket();
    } catch (err) {
      console.error('Error OCR:', err);
      showToast('No se pudo analizar la imagen del ticket.', 'error');
    } finally {
      isImporting = false;
      btnImportarTicket.disabled = false;
      btnImportarTicket.innerHTML = htmlOriginal;
      inputImportarTicket.value = '';
    }
  });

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

  // --- Arranque inicial (100% Sheets) ---
  renderizarTopbar();
  setFechaHoy();
  syncFluidoOtroState();
  setControlLocked(true);
  actualizarBadge(0);

  sincronizarPendientes().finally(() => {
    cargarHistorialDesdeSheets(true).then(() => {
      if (contratoInput?.value && !editingRecordId) {
        cargarSiguienteControl(contratoInput.value);
      }
    });
  });
})();
