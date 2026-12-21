(function () {
  'use strict';
  const SESSION_KEY = 'usuario_sesion';
  const URL_LOGIN = 'https://sorgiosystem.github.io/sigac/inicio';
  const STORAGE_KEY = 'sigac_inverazulca_fo_maz_3_001';
  const PENDING_KEY = 'sigac_inverazulca_pending_sync_v1';
  // URL de tu aplicación web de Google Apps Script
  const GOOGLE_SHEET_URL = 'https://script.google.com/macros/s/AKfycbx7pFI0xuGNqowpq1QyqotfdT2WUMhfmmKGZqLgOYcXnlJCpAI776OIwrMIrOAZI8iyZA/exec';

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
    return obtenerUsuarioSesion() || leerSessionStorage() || { nombre: 'Sin sesión', rol: 'sin sesión' };
  }

  function renderizarTopbar() {
    const usuario = obtenerUsuarioSesion();
    const elNombre = document.getElementById('topbar-nombre');
    const elRol = document.getElementById('topbar-rol');
    const btnAccion = document.getElementById('btn-topbar-action');

    if (elRol) {
      elRol.textContent = usuario ? usuario.rol.toUpperCase() : 'SIN SESIÓN';
    }
    if (elNombre) {
      elNombre.textContent = usuario ? usuario.nombre : 'Usuario no identificado';
    }
    if (btnAccion) {
      btnAccion.textContent = usuario ? 'Cerrar Sesión' : 'Iniciar Sesión';
    }
  }

  document.getElementById('btn-topbar-action')?.addEventListener('click', () => {
    try {
      sessionStorage.removeItem(SESSION_KEY);
    } catch (_) {}
    window.location.href = URL_LOGIN;
  });

  const form = document.getElementById('ticketForm');
  const currentDateEl = document.getElementById('current-date');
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
  const toastContainer = document.getElementById('toastContainer');
  const btnGuardar = document.getElementById('btnGuardar');

  // Campos del contrato que SE CONSERVAN al presionar "+"
  const CONTRACT_FIELD_IDS = ['ods', 'contrato', 'contratante'];

  // Caché en memoria sincronizada con Google Sheets
  let historialCache = [];
  let isSaving = false;
  let isIncrementandoControl = false;
  let origenUltimoHistorial = 'local'; // 'sheets' | 'local'
  let errorUltimoHistorial = '';
  let inputBuscarHistorial = null;

  function escapeHtml(text) {
    return String(text || '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function normalizarRegistroSheet(item) {
    if (!item || typeof item !== 'object') return item;
    const numeroControl = String(item.numeroControl ?? item.numero_control ?? '').trim();
    const fecha = String(item.fecha ?? '').trim();
    return {
      ...item,
      id: item.id ?? `${numeroControl}-${fecha}-${Math.random().toString(36).slice(2, 6)}`,
      numeroControl,
      fecha,
      contrato: String(item.contrato ?? '').trim(),
      ods: String(item.ods ?? '').trim(),
      contratante: String(item.contratante ?? '').trim(),
      origenLocacion: String(item.origenLocacion ?? item.origen_locacion ?? '').trim(),
      destinoDescarga: String(item.destinoDescarga ?? item.destino_descarga ?? '').trim(),
      conductor: String(item.conductor ?? '').trim(),
      placaChuto: String(item.placaChuto ?? item.placa_chuto ?? '').trim(),
      placaVacuum: String(item.placaVacuum ?? item.placa_vacuum ?? '').trim(),
      guardadoEn: String(item.guardadoEn ?? item.guardado_en ?? '').trim()
    };
  }

  function setFechaHoy() {
    const hoy = new Date();
    const yyyy = hoy.getFullYear();
    const mm = String(hoy.getMonth() + 1).padStart(2, '0');
    const dd = String(hoy.getDate()).padStart(2, '0');
    if (fechaInput) fechaInput.value = `${yyyy}-${mm}-${dd}`;

    if (currentDateEl) {
      const options = { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric' };
      currentDateEl.textContent = hoy.toLocaleDateString('es-VE', options);
    }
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
    setTimeout(() => {
      toast.remove();
    }, 3600);
  }

  function syncFluidoOtroState() {
    if (!fluidoOtroCheck || !fluidoOtroTexto) return;
    fluidoOtroTexto.disabled = !fluidoOtroCheck.checked;
    if (!fluidoOtroCheck.checked) {
      fluidoOtroTexto.value = '';
    }
  }

  fluidoOtroCheck?.addEventListener('change', () => {
    syncFluidoOtroState();
    if (fluidoOtroCheck.checked) {
      fluidoOtroTexto?.focus();
    }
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
    const oLleg = parseMinutos(origenLlegadaInput.value);
    const dLleg = parseMinutos(destinoLlegadaInput.value);
    const dSal = parseMinutos(destinoSalidaInput.value);
    const oSal = parseMinutos(origenSalidaInput.value);

    const inicio = oLleg !== null ? oLleg : dLleg;
    const fin = dSal !== null ? dSal : oSal;

    if (inicio === null || fin === null) return;

    let diff = fin - inicio;
    if (diff < 0) diff += 24 * 60;

    const horasDecimales = (diff / 60).toFixed(2).replace(/\.00$/, '');
    totalHorasInput.value = `${horasDecimales} hrs`;
  }

  [origenLlegadaInput, origenSalidaInput, destinoLlegadaInput, destinoSalidaInput].forEach((input) => {
    input?.addEventListener('change', calcularTotalHoras);
  });

  numeroControlInput?.addEventListener('input', syncPrintHeader);
  fechaInput?.addEventListener('change', syncPrintHeader);

  async function parseJsonResponse(res) {
    if (!res.ok) {
      throw new Error(`HTTP ${res.status}`);
    }
    const text = await res.text();
    try {
      return JSON.parse(text);
    } catch (err) {
      throw new Error('Respuesta no JSON de Apps Script (revisa permisos o URL de despliegue).');
    }
  }

  function extraerNumeroYAncho(valor, anchoMinimo = 3) {
    const match = String(valor || '').trim().match(/(\d+)$/);
    if (!match) return null;
    return {
      num: parseInt(match[1], 10),
      ancho: Math.max(anchoMinimo, match[1].length)
    };
  }

  function formatearSiguienteControl(ultimoValor, anchoMinimo = 3) {
    const texto = String(ultimoValor || '').trim();
    const parsed = extraerNumeroYAncho(texto, anchoMinimo);
    if (!parsed) {
      return texto ? `${texto} 1` : String(1).padStart(anchoMinimo, '0');
    }
    const siguienteNum = parsed.num + 1;
    return texto.replace(/\d+$/, String(siguienteNum).padStart(parsed.ancho, '0'));
  }

  function obtenerUltimoControlDesdeLista(lista, numeroContrato) {
    const normalizado = String(numeroContrato || '').replace(/\s+/g, ' ').trim().toLowerCase();
    const candidatos = Array.isArray(lista) ? lista : [];

    const filtrados = normalizado
      ? candidatos.filter(
          (item) => String(item.contrato || '').replace(/\s+/g, ' ').trim().toLowerCase() === normalizado
        )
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
    if (!ultimo) return '001';
    return formatearSiguienteControl(ultimo);
  }

  async function consultarUltimoControlEnSheets(numeroContrato) {
    const contratoLimpio = String(numeroContrato || '').trim();
    const sep = GOOGLE_SHEET_URL.includes('?') ? '&' : '?';

    // 1. Consulta directa por acción dedicada en Apps Script
    try {
      const url = `${GOOGLE_SHEET_URL}${sep}action=getUltimoControl&contrato=${encodeURIComponent(contratoLimpio)}&t=${Date.now()}`;
      const response = await fetch(url, {
        method: 'GET',
        cache: 'no-store',
        redirect: 'follow'
      });
      const data = await parseJsonResponse(response);
      const esOk = data?.ok === true || data?.status === 'ok';

      if (esOk) {
        const siguienteDirecto = data?.siguiente ?? data?.data?.siguiente;
        if (siguienteDirecto) {
          return { siguiente: String(siguienteDirecto).trim(), origen: 'Google Sheets' };
        }

        const ultimoDirecto =
          data?.ultimo ??
          data?.ultimoControl ??
          data?.data?.ultimo ??
          data?.data?.ultimoControl;
        if (ultimoDirecto !== undefined && ultimoDirecto !== null && String(ultimoDirecto).trim() !== '') {
          return { siguiente: formatearSiguienteControl(ultimoDirecto), origen: 'Google Sheets' };
        }
      }
    } catch (err) {
      console.warn('getUltimoControl falló, se intentará leer desde historial:', err);
    }

    // 2. Respaldo: recargar historial completo desde Sheets y buscar el mayor numeroControl
    const lista = await cargarHistorialDesdeSheets();
    const ultimoEnHistorial = obtenerUltimoControlDesdeLista(lista, contratoLimpio);
    if (ultimoEnHistorial) {
      return { siguiente: formatearSiguienteControl(ultimoEnHistorial), origen: 'Sheets (historial)' };
    }

    return { siguiente: '001', origen: 'por defecto' };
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
    } catch (error) {
      console.warn('Error consultando siguiente N° de control en Sheets, usando caché:', error);
      numeroControlInput.value = calcularSiguienteDesdeCache(contratoLimpio);
    } finally {
      syncPrintHeader();
      setControlLocked(true);
    }
  }

  contratoInput?.addEventListener('change', (e) => {
    cargarSiguienteControl(e.target.value);
  });

  // Botón "+": lee el último valor guardado en Google Sheets y prepara el siguiente control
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
      const contratoActual = datosContrato.contrato ?? contratoInput?.value ?? '';
      const { siguiente, origen } = await consultarUltimoControlEnSheets(contratoActual);

      form?.reset();

      CONTRACT_FIELD_IDS.forEach((id) => {
        const el = document.getElementById(id);
        if (el && datosContrato[id] !== undefined) {
          el.value = datosContrato[id];
        }
      });

      if (numeroControlInput) numeroControlInput.value = siguiente;
      syncFluidoOtroState();
      setFechaHoy();
      setControlLocked(false);
      syncPrintHeader();

      numeroControlInput?.focus();
      showToast(`Último control leído (${origen}). Nuevo N°: ${siguiente}.`, 'info');
    } catch (err) {
      console.error('Error al consultar último control:', err);
      const fallback = calcularSiguienteDesdeCache(datosContrato.contrato);
      if (numeroControlInput) numeroControlInput.value = fallback;
      setControlLocked(false);
      syncPrintHeader();
      showToast(`Sin conexión con Sheets; usando respaldo local: ${fallback}.`, 'error');
    } finally {
      isIncrementandoControl = false;
      btnIncrementarControl.disabled = false;
      btnIncrementarControl.textContent = textoOriginalBtn;
    }
  });

  function obtenerDatosFormulario() {
    const fluidos = Array.from(document.querySelectorAll('input[name="fluido"]:checked')).map((el) => el.value);
    const idUnico = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
    const sesionActual = obtenerUsuarioActual();
    return {
      id: idUnico,
      guardadoEn: new Date().toLocaleString('es-VE'),
      usuarioNombre: sesionActual.nombre,
      usuarioRol: sesionActual.rol,
      numeroControl: (numeroControlInput?.value || '').trim() || '001',
      fecha: fechaInput?.value || '',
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
      origenLlegada: origenLlegadaInput?.value || '',
      origenSalida: origenSalidaInput?.value || '',
      recibidoNombre: document.getElementById('recibidoNombre')?.value || '',
      recibidoCI: document.getElementById('recibidoCI')?.value || '',
      destinoLlegada: destinoLlegadaInput?.value || '',
      destinoSalida: destinoSalidaInput?.value || ''
    };
  }

  function cargarDatosFormulario(data) {
    if (numeroControlInput) numeroControlInput.value = data.numeroControl || '001';
    if (fechaInput) fechaInput.value = data.fecha || '';
    const setVal = (id, val) => {
      const el = document.getElementById(id);
      if (el) el.value = val || '';
    };

    setVal('ods', data.ods);
    setVal('contrato', data.contrato);
    setVal('contratante', data.contratante);
    setVal('placaChuto', data.placaChuto);
    setVal('numeroUnidad', data.numeroUnidad);
    setVal('placaVacuum', data.placaVacuum);
    setVal('codigoEquipo', data.codigoEquipo);
    setVal('capacidadBbl', data.capacidadBbl);

    const fluidosGuardados = Array.isArray(data.fluidos)
      ? data.fluidos
      : typeof data.fluidos === 'string' && data.fluidos.trim()
        ? data.fluidos.split(',').map((s) => s.trim())
        : [];

    document.querySelectorAll('input[name="fluido"]').forEach((el) => {
      el.checked = fluidosGuardados.includes(el.value);
    });
    syncFluidoOtroState();
    if (fluidoOtroTexto) {
      fluidoOtroTexto.value = fluidoOtroCheck?.checked ? (data.fluidoOtroTexto || '') : '';
    }

    setVal('origenLocacion', data.origenLocacion);
    setVal('tanqueFosa', data.tanqueFosa);
    setVal('destinoDescarga', data.destinoDescarga);
    setVal('nivelInicial', data.nivelInicial);
    setVal('nivelFinal', data.nivelFinal);
    setVal('cantViajes', data.cantViajes);
    if (totalHorasInput) totalHorasInput.value = data.totalHoras || '';
    setVal('conductor', data.conductor);
    setVal('conductorCI', data.conductorCI);
    setVal('ayudante', data.ayudante);
    setVal('ayudanteCI', data.ayudanteCI);
    setVal('observaciones', data.observaciones);
    setVal('despachadoNombre', data.despachadoNombre);
    setVal('despachadoCI', data.despachadoCI);
    if (origenLlegadaInput) origenLlegadaInput.value = data.origenLlegada || '';
    if (origenSalidaInput) origenSalidaInput.value = data.origenSalida || '';
    setVal('recibidoNombre', data.recibidoNombre);
    setVal('recibidoCI', data.recibidoCI);
    if (destinoLlegadaInput) destinoLlegadaInput.value = data.destinoLlegada || '';
    if (destinoSalidaInput) destinoSalidaInput.value = data.destinoSalida || '';

    setControlLocked(true);
    syncPrintHeader();
  }

  // --- Funciones de LocalStorage (Respaldo y cola de pendientes) ---
  function obtenerHistorialLocal() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      return raw ? JSON.parse(raw) : [];
    } catch (e) {
      return [];
    }
  }

  function guardarHistorialLocal(lista) {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(lista));
    } catch (e) {
      console.warn('No se pudo guardar en localStorage.', e);
    }
  }

  function obtenerPendientes() {
    try {
      const raw = localStorage.getItem(PENDING_KEY);
      return raw ? JSON.parse(raw) : [];
    } catch (e) {
      return [];
    }
  }

  function guardarPendientes(lista) {
    try {
      localStorage.setItem(PENDING_KEY, JSON.stringify(lista));
    } catch (e) {
      console.warn('No se pudieron guardar pendientes en localStorage.', e);
    }
  }

  function encolarPendiente(datos) {
    const pendientes = obtenerPendientes();
    if (!pendientes.some((item) => String(item.id) === String(datos.id))) {
      pendientes.unshift(datos);
      guardarPendientes(pendientes);
    }
  }

  function quitarPendiente(id) {
    const pendientes = obtenerPendientes().filter((item) => String(item.id) !== String(id));
    guardarPendientes(pendientes);
  }

  function actualizarBadge(cantidad) {
    if (!badgeHistorial) return;
    const pendientesCount = obtenerPendientes().length;
    const total = cantidad !== undefined ? cantidad : historialCache.length;
    badgeHistorial.textContent = pendientesCount > 0 ? `${total} (${pendientesCount} pend.)` : String(total);
  }

  // --- Conexión con Google Sheets ---
  async function cargarHistorialDesdeSheets(terminoBusqueda = '') {
    const q = String(terminoBusqueda || '').trim();
    const sep = GOOGLE_SHEET_URL.includes('?') ? '&' : '?';
    const params = new URLSearchParams({ t: String(Date.now()) });
    if (q) {
      params.set('action', 'buscar');
      params.set('q', q);
    }
    const urlConCacheBuster = `${GOOGLE_SHEET_URL}${sep}${params.toString()}`;

    try {
      const res = await fetch(urlConCacheBuster, {
        method: 'GET',
        cache: 'no-store',
        redirect: 'follow'
      });
      const json = await parseJsonResponse(res);
      const esOk = json?.status === 'ok' || json?.ok === true;
      const listaRemota = Array.isArray(json?.data)
        ? json.data
        : Array.isArray(json?.registros)
          ? json.registros
          : null;

      if (esOk && listaRemota) {
        const pendientes = obtenerPendientes().map(normalizarRegistroSheet);
        const idsPendientes = new Set(pendientes.map((p) => String(p.id)));
        const remotosFiltrados = listaRemota
          .map(normalizarRegistroSheet)
          .filter((item) => !idsPendientes.has(String(item.id)));

        const combinados = [...pendientes, ...remotosFiltrados];
        if (!q) {
          historialCache = combinados;
          guardarHistorialLocal(historialCache);
          actualizarBadge(historialCache.length);
        }
        origenUltimoHistorial = 'sheets';
        errorUltimoHistorial = '';
        return combinados;
      }

      throw new Error(json?.message || 'Respuesta inválida de Google Sheets');
    } catch (err) {
      console.warn('Error conectando con Google Sheets, usando caché local:', err);
      const local = obtenerHistorialLocal().map(normalizarRegistroSheet);
      if (!q) {
        historialCache = local;
        actualizarBadge(historialCache.length);
      }
      origenUltimoHistorial = 'local';
      errorUltimoHistorial = err.message || 'Sin conexión';
      return q ? filtrarHistorial(local, q) : local;
    }
  }

  async function guardarEnSheets(datos) {
    const res = await fetch(GOOGLE_SHEET_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      redirect: 'follow',
      body: JSON.stringify({ action: 'create', data: datos })
    });
    const json = await parseJsonResponse(res);
    if (!json || (json.status !== 'ok' && json.ok !== true)) {
      throw new Error(json?.message || 'Error al guardar en Google Sheets');
    }
    return json;
  }

  async function eliminarDeSheets(id) {
    const res = await fetch(GOOGLE_SHEET_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      redirect: 'follow',
      body: JSON.stringify({ action: 'delete', id })
    });
    const json = await parseJsonResponse(res);
    if (!json || (json.status !== 'ok' && json.ok !== true)) {
      throw new Error(json?.message || 'Error al eliminar en Google Sheets');
    }
    return json;
  }

  async function sincronizarPendientes() {
    const pendientes = obtenerPendientes();
    if (pendientes.length === 0) return 0;

    let sincronizados = 0;
    for (const item of [...pendientes]) {
      try {
        await guardarEnSheets(item);
        quitarPendiente(item.id);
        sincronizados += 1;
      } catch (err) {
        console.warn('Pendiente aún sin sincronizar:', item.id, err);
      }
    }

    if (sincronizados > 0) {
      showToast(`Se sincronizaron ${sincronizados} ticket(s) pendiente(s) con Sheets.`, 'success');
    }
    return sincronizados;
  }

  function filtrarHistorial(lista, termino) {
    const q = String(termino || '').trim().toLowerCase();
    if (!q) return lista;

    return lista.filter((item) => {
      const texto = [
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
        .toLowerCase();
      return texto.includes(q);
    });
  }

  function asegurarControlesModalHistorial() {
    if (!listaHistorial || !listaHistorial.parentNode) return;
    if (document.getElementById('historialToolbar')) {
      inputBuscarHistorial = document.getElementById('buscarHistorialInput');
      return;
    }

    const toolbar = document.createElement('div');
    toolbar.id = 'historialToolbar';
    toolbar.style.cssText = 'display:flex; flex-direction:column; gap:8px; margin-bottom:14px;';
    toolbar.innerHTML = `
      <div style="display:flex; gap:8px; flex-wrap:wrap; align-items:center;">
        <input
          type="search"
          id="buscarHistorialInput"
          placeholder="Buscar en Sheet por N° control, contrato, fecha, ruta o conductor..."
          style="flex:1; min-width:220px; padding:8px 12px; border:1px solid #cbd5e1; border-radius:6px; font-size:0.9rem;"
        />
        <button type="button" id="btnRecargarHistorialSheet" class="btn btn-primary" style="white-space:nowrap;">
          Actualizar Sheet
        </button>
      </div>
      <div id="historialSyncStatus" style="font-size:0.78rem; color:#64748b;"></div>
    `;

    listaHistorial.parentNode.insertBefore(toolbar, listaHistorial);
    inputBuscarHistorial = document.getElementById('buscarHistorialInput');

    let debounceTimer = null;
    inputBuscarHistorial?.addEventListener('input', () => {
      clearTimeout(debounceTimer);
      const termino = inputBuscarHistorial.value;
      // Filtro inmediato sobre caché local
      renderizarHistorial(filtrarHistorial(historialCache, termino));

      // Consulta en Sheet con debounce para traer coincidencias de toda la hoja
      debounceTimer = setTimeout(async () => {
        const resultadosSheet = await cargarHistorialDesdeSheets(termino);
        actualizarEstadoSyncModal(resultadosSheet.length, termino);
        renderizarHistorial(resultadosSheet);
      }, 350);
    });

    document.getElementById('btnRecargarHistorialSheet')?.addEventListener('click', async () => {
      await cargarYMostrarHistorial();
    });
  }

  function actualizarEstadoSyncModal(totalMostrados = historialCache.length, termino = '') {
    const statusEl = document.getElementById('historialSyncStatus');
    if (!statusEl) return;

    const sufijoFiltro = termino.trim() ? ` para "${escapeHtml(termino.trim())}"` : '';
    if (origenUltimoHistorial === 'sheets') {
      statusEl.innerHTML = `<span style="color:#15803d; font-weight:600;">● Conectado a Google Sheets</span> — ${totalMostrados} registro(s)${sufijoFiltro}.`;
    } else {
      statusEl.innerHTML = `<span style="color:#b45309; font-weight:600;">● Respaldo local</span> — No se pudo leer Sheets (${escapeHtml(errorUltimoHistorial)}).`;
    }
  }

  async function cargarYMostrarHistorial() {
    asegurarControlesModalHistorial();
    if (listaHistorial) {
      listaHistorial.innerHTML =
        '<p style="color:#64748b; text-align:center; padding:24px 0;">Buscando información en Google Sheets...</p>';
    }

    await sincronizarPendientes();
    const termino = inputBuscarHistorial?.value || '';
    const lista = await cargarHistorialDesdeSheets(termino);
    actualizarEstadoSyncModal(lista.length, termino);
    renderizarHistorial(lista);
  }

  function renderizarHistorial(lista) {
    if (!listaHistorial) return;
    listaHistorial.innerHTML = '';

    if (!lista || lista.length === 0) {
      const tieneFiltro = Boolean(inputBuscarHistorial?.value?.trim());
      listaHistorial.innerHTML = tieneFiltro
        ? '<p style="color:#64748b; text-align:center; padding:24px 0;">No se encontraron tickets en Google Sheets con ese criterio.</p>'
        : '<p style="color:#64748b; text-align:center; padding:24px 0;">No hay tickets guardados todavía.</p>';
      return;
    }

    const pendientesIds = new Set(obtenerPendientes().map((p) => String(p.id)));

    lista.forEach((item) => {
      const div = document.createElement('div');
      div.className = 'history-item';
      const ruta = [
        item.origenLocacion || 'Sin origen',
        item.destinoDescarga || 'Sin destino'
      ].join(' → ');
      const esPendiente = pendientesIds.has(String(item.id));
      const infoExtra = [
        item.contrato ? `Contrato: ${item.contrato}` : '',
        item.conductor ? `Conductor: ${item.conductor}` : ''
      ]
        .filter(Boolean)
        .join(' | ');

      div.innerHTML = `
        <div class="history-meta" style="flex:1; min-width:220px;">
          <h4>${escapeHtml(item.numeroControl || 'Sin N°')} — ${escapeHtml(item.fecha || 'Sin fecha')} ${
            esPendiente ? '<span style="color:#d97706; font-size:0.75rem;">(Pendiente sync)</span>' : ''
          }</h4>
          <p>${escapeHtml(ruta)}</p>
          ${infoExtra ? `<p style="font-size:0.78rem; color:#475569;">${escapeHtml(infoExtra)}</p>` : ''}
          <p style="font-size:0.75rem; color:#64748b;">Guardado: ${escapeHtml(item.guardadoEn || '')}</p>
        </div>
        <div class="history-actions">
          <button type="button" class="btn btn-primary" data-action="cargar" data-id="${escapeHtml(item.id)}">Cargar</button>
          <button type="button" class="btn btn-danger-ghost" data-action="eliminar" data-id="${escapeHtml(item.id)}">Eliminar</button>
        </div>
      `;
      listaHistorial.appendChild(div);
    });
  }

  listaHistorial?.addEventListener('click', async (e) => {
    const btn = e.target.closest('button[data-action]');
    if (!btn) return;
    const id = btn.getAttribute('data-id');
    const action = btn.getAttribute('data-action');

    if (action === 'cargar') {
      const encontrado = historialCache.find((i) => String(i.id) === String(id));
      if (encontrado) {
        cargarDatosFormulario(encontrado);
        modalHistorial?.classList.remove('open');
        showToast(`Ticket ${encontrado.numeroControl || ''} cargado.`, 'info');
      }
    } else if (action === 'eliminar') {
      const textoOriginal = btn.textContent;
      btn.disabled = true;
      btn.textContent = 'Eliminando...';

      const eraPendiente = obtenerPendientes().some((p) => String(p.id) === String(id));
      try {
        if (!eraPendiente) {
          await eliminarDeSheets(id);
        }
        quitarPendiente(id);
        historialCache = historialCache.filter((i) => String(i.id) !== String(id));
        guardarHistorialLocal(historialCache);
        actualizarBadge(historialCache.length);
        const termino = inputBuscarHistorial?.value || '';
        renderizarHistorial(filtrarHistorial(historialCache, termino));
        showToast('Ticket eliminado correctamente.', 'error');
      } catch (err) {
        console.error('Error al eliminar:', err);
        showToast(`Error al eliminar: ${err.message}`, 'error');
        btn.disabled = false;
        btn.textContent = textoOriginal;
      }
    }
  });

  document.getElementById('btnNuevo')?.addEventListener('click', () => {
    form?.reset();
    setFechaHoy();
    syncFluidoOtroState();
    setControlLocked(true);
    syncPrintHeader();
    showToast('Formulario reiniciado.', 'info');
  });

  btnGuardar?.addEventListener('click', async () => {
    if (isSaving) return;
    isSaving = true;

    const datos = obtenerDatosFormulario();
    const textoOriginal = btnGuardar.textContent;
    btnGuardar.disabled = true;
    btnGuardar.textContent = 'Guardando...';

    try {
      const resp = await guardarEnSheets(datos);
      const registroFinal = normalizarRegistroSheet(resp.data && resp.data.id ? resp.data : datos);

      historialCache = [
        registroFinal,
        ...historialCache.filter((i) => String(i.id) !== String(datos.id))
      ];
      quitarPendiente(datos.id);
      guardarHistorialLocal(historialCache);
      actualizarBadge(historialCache.length);
      setControlLocked(true);
      syncPrintHeader();
      showToast(`Ticket ${registroFinal.numeroControl} guardado en Google Sheets.`, 'success');
    } catch (err) {
      console.error('Fallo al guardar en Sheets:', err);
      encolarPendiente(datos);
      historialCache = [
        datos,
        ...historialCache.filter((i) => String(i.id) !== String(datos.id))
      ];
      guardarHistorialLocal(historialCache);
      actualizarBadge(historialCache.length);
      showToast('Sin conexión o error de Sheets: guardado como pendiente.', 'error');
    } finally {
      isSaving = false;
      btnGuardar.disabled = false;
      btnGuardar.textContent = textoOriginal;
    }
  });

  document.getElementById('btnHistorial')?.addEventListener('click', async () => {
    modalHistorial?.classList.add('open');
    await cargarYMostrarHistorial();
  });

  document.getElementById('btnCerrarHistorial')?.addEventListener('click', () => {
    modalHistorial?.classList.remove('open');
  });

  modalHistorial?.addEventListener('click', (e) => {
    if (e.target === modalHistorial) {
      modalHistorial.classList.remove('open');
    }
  });

  document.getElementById('btnImprimir')?.addEventListener('click', () => {
    syncPrintHeader();
    window.print();
  });

  // Inicialización
  renderizarTopbar();
  setFechaHoy();
  syncFluidoOtroState();
  setControlLocked(true);
  cargarHistorialDesdeSheets().then(() => sincronizarPendientes());
})();
