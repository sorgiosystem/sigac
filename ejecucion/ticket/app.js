(function () {
  'use strict';
  const SESSION_KEY = 'usuario_sesion';
  const URL_LOGIN = 'https://sorgiosystem.github.io/sigac/inicio';
  const STORAGE_KEY = 'sigac_invermaraca_haxcon_msa_3_tickets_v1';
  const PENDING_KEY = 'sigac_invermaraca_pending_sync_v1';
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
    return leerSessionStorage() || { nombre: 'Sin sesión', rol: 'sin sesión' };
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

  // Caché en memoria sincronizada EXCLUSIVAMENTE con Google Sheets para el historial
  let historialCache = [];
  let editingRecordId = null;
  let editingRecordKey = null;
  let isSaving = false;
  let isIncrementandoControl = false;
  let origenUltimoHistorial = 'sheets'; // 'sheets' | 'error'
  let errorUltimoHistorial = '';
  let inputBuscarHistorial = null;
  let contenedorItemsHistorial = null;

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
      const dd = matchLatam[1].padStart(2, '0');
      const mm = matchLatam[2].padStart(2, '0');
      return `${matchLatam[3]}-${mm}-${dd}`;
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
    if (Array.isArray(valor)) {
      return valor.map((v) => String(v || '').trim()).filter(Boolean);
    }
    if (typeof valor === 'string' && valor.trim()) {
      return valor
        .split(/[,;|]/)
        .map((s) => s.trim())
        .filter(Boolean);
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

    const fluidosRaw = item.fluidos ?? item.fluido ?? '';
    const fluidos = normalizarFluidos(fluidosRaw);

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

  function buscarDuplicadoEnLista(lista, numeroControl, contrato) {
    const ctrlKey = normalizarClaveControl(numeroControl);
    if (!ctrlKey) return null;
    const contratoKey = normalizarClaveControl(contrato);

    const candidatos = Array.isArray(lista) ? lista : [];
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

    if (inicio === null || fin === null) {
      totalHorasInput.value = '';
      return;
    }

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
    if (!ultimo) return '001';
    return formatearSiguienteControl(ultimo);
  }

  async function consultarSheet(paramsObj = {}) {
    const sep = GOOGLE_SHEET_URL.includes('?') ? '&' : '?';
    const params = new URLSearchParams({
      ...paramsObj,
      t: String(Date.now())
    });
    const url = `${GOOGLE_SHEET_URL}${sep}${params.toString()}`;
    const response = await fetch(url, {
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

    for (const c of candidatos) {
      if (Array.isArray(c)) return c;
    }
    return null;
  }

  async function consultarUltimoControlEnSheets(numeroContrato) {
    const contratoLimpio = String(numeroContrato || '').trim();

    try {
      const data = await consultarSheet({
        action: 'getUltimoControl',
        contrato: contratoLimpio
      });
      const esOk = data?.ok === true || data?.status === 'ok' || data?.status === 'success';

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

    const lista = historialCache.length > 0 ? historialCache : await cargarHistorialDesdeSheets();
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
      const contratoActual = datosContrato.contrato ?? contratoInput?.value ?? '';
      const { siguiente, origen } = await consultarUltimoControlEnSheets(contratoActual);

      editingRecordId = null;
      editingRecordKey = null;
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
      editingRecordId = null;
      editingRecordKey = null;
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

    setVal('ods', data.ods);
    setVal('contrato', data.contrato);
    setVal('contratante', data.contratante);
    setVal('placaChuto', data.placaChuto);
    setVal('numeroUnidad', data.numeroUnidad);
    setVal('placaVacuum', data.placaVacuum);
    setVal('codigoEquipo', data.codigoEquipo);
    setVal('capacidadBbl', data.capacidadBbl);

    const fluidosGuardados = normalizarFluidos(data.fluidos).map((f) => f.toLowerCase());
    const otroTextoGuardado = String(data.fluidoOtroTexto || '').trim();
    const conocidos = ['crudo', 'diluente', 'agua', 'otro'];
    const fluidosNoEstandar = normalizarFluidos(data.fluidos).filter(
      (f) => !conocidos.includes(String(f).toLowerCase())
    );

    document.querySelectorAll('input[name="fluido"]').forEach((el) => {
      const valLower = String(el.value || '').toLowerCase();
      el.checked = fluidosGuardados.includes(valLower);
    });

    const textoOtroFinal = otroTextoGuardado || fluidosNoEstandar.join(', ');
    if (fluidoOtroCheck && (textoOtroFinal || fluidosNoEstandar.length > 0)) {
      fluidoOtroCheck.checked = true;
    }

    if (fluidoOtroTexto) {
      fluidoOtroTexto.disabled = !fluidoOtroCheck?.checked;
      fluidoOtroTexto.value = fluidoOtroCheck?.checked ? textoOtroFinal : '';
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
    if (origenLlegadaInput) origenLlegadaInput.value = normalizarHoraInput(data.origenLlegada);
    if (origenSalidaInput) origenSalidaInput.value = normalizarHoraInput(data.origenSalida);
    setVal('recibidoNombre', data.recibidoNombre);
    setVal('recibidoCI', data.recibidoCI);
    if (destinoLlegadaInput) destinoLlegadaInput.value = normalizarHoraInput(data.destinoLlegada);
    if (destinoSalidaInput) destinoSalidaInput.value = normalizarHoraInput(data.destinoSalida);

    setControlLocked(true);
    syncPrintHeader();
  }

  // --- Funciones de LocalStorage (Solo cola de pendientes offline al guardar) ---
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
    const filtrados = pendientes.filter((item) => {
      const mismoId = String(item.id) === String(datos.id);
      const mismoControl =
        normalizarClaveControl(item.numeroControl) === normalizarClaveControl(datos.numeroControl) &&
        normalizarClaveControl(item.contrato) === normalizarClaveControl(datos.contrato);
      return !mismoId && !mismoControl;
    });
    filtrados.unshift(datos);
    guardarPendientes(filtrados);
  }

  function quitarPendiente(id) {
    const pendientes = obtenerPendientes().filter((item) => String(item.id) !== String(id));
    guardarPendientes(pendientes);
  }

  function actualizarBadge(cantidad) {
    if (!badgeHistorial) return;
    const total = cantidad !== undefined ? cantidad : historialCache.length;
    badgeHistorial.textContent = String(total);
  }

  // --- Conexión con Google Sheets ---
  async function cargarHistorialDesdeSheets() {
    const consultas = [
      { action: 'getHistorial' },
      {}
    ];

    let ultimoError = null;

    for (const params of consultas) {
      try {
        const json = await consultarSheet(params);
        const tieneErrorExplicito =
          json && typeof json === 'object' && (json.ok === false || json.status === 'error');

        if (tieneErrorExplicito) {
          ultimoError = new Error(json?.message || 'Error reportado por Google Sheets');
          continue;
        }

        const listaRemota = extraerListaRegistros(json);
        if (listaRemota) {
          historialCache = listaRemota.map(normalizarRegistroSheet);
          actualizarBadge(historialCache.length);
          origenUltimoHistorial = 'sheets';
          errorUltimoHistorial = '';
          return historialCache;
        }

        ultimoError = new Error(json?.message || 'Respuesta inválida de Google Sheets');
      } catch (err) {
        ultimoError = err;
      }
    }

    console.warn('Error conectando con Google Sheets:', ultimoError);
    historialCache = [];
    actualizarBadge(0);
    origenUltimoHistorial = 'error';
    errorUltimoHistorial = ultimoError?.message || 'Sin conexión';
    return historialCache;
  }

  async function guardarEnSheets(datos, modo = 'create') {
    const res = await fetch(GOOGLE_SHEET_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      redirect: 'follow',
      body: JSON.stringify({
        action: modo,
        upsertBy: ['id'],
        data: datos
      })
    });
    const json = await parseJsonResponse(res);
    if (!json || (json.status !== 'ok' && json.status !== 'success' && json.ok !== true)) {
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
    if (!json || (json.status !== 'ok' && json.status !== 'success' && json.ok !== true)) {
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
        await guardarEnSheets(item, 'upsert');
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
    if (!listaHistorial) return;

    contenedorItemsHistorial = document.getElementById('historialItems');
    if (!contenedorItemsHistorial) {
      contenedorItemsHistorial = document.createElement('div');
      contenedorItemsHistorial.id = 'historialItems';
      listaHistorial.appendChild(contenedorItemsHistorial);
    }

    inputBuscarHistorial = document.getElementById('buscarHistorialInput');

    if (inputBuscarHistorial && !inputBuscarHistorial.dataset.bound) {
      inputBuscarHistorial.dataset.bound = '1';
      inputBuscarHistorial.addEventListener('input', () => {
        const termino = inputBuscarHistorial.value;
        const filtrados = filtrarHistorial(historialCache, termino);
        actualizarEstadoSyncModal(filtrados.length, termino);
        renderizarHistorial(filtrados);
      });
    }

    const btnRecargar = document.getElementById('btnRecargarHistorialSheet');
    if (btnRecargar && !btnRecargar.dataset.bound) {
      btnRecargar.dataset.bound = '1';
      btnRecargar.addEventListener('click', async () => {
        await cargarYMostrarHistorial();
      });
    }
  }

  function actualizarEstadoSyncModal(totalMostrados = historialCache.length, termino = '') {
    const statusEl = document.getElementById('historialSyncStatus');
    if (!statusEl) return;

    const sufijoFiltro = termino.trim() ? ` para "${escapeHtml(termino.trim())}"` : '';
    if (origenUltimoHistorial === 'sheets') {
      statusEl.innerHTML = `<span style="color:#15803d; font-weight:600;">● Google Sheets</span> — ${totalMostrados} registro(s)${sufijoFiltro}.`;
    } else {
      statusEl.innerHTML = `<span style="color:#dc2626; font-weight:600;">● Error al consultar Google Sheets</span> — ${escapeHtml(errorUltimoHistorial)}.`;
    }
  }

  async function cargarYMostrarHistorial() {
    asegurarControlesModalHistorial();
    if (contenedorItemsHistorial) {
      contenedorItemsHistorial.innerHTML =
        '<p style="color:#64748b; text-align:center; padding:24px 0;">Buscando información en Google Sheets...</p>';
    }

    const lista = await cargarHistorialDesdeSheets();
    const termino = inputBuscarHistorial?.value || '';
    const filtrados = filtrarHistorial(lista, termino);
    actualizarEstadoSyncModal(filtrados.length, termino);
    renderizarHistorial(filtrados);
  }

  function renderizarHistorial(lista) {
    asegurarControlesModalHistorial();
    if (!contenedorItemsHistorial) return;
    contenedorItemsHistorial.innerHTML = '';

    if (origenUltimoHistorial === 'error') {
      contenedorItemsHistorial.innerHTML =
        '<p style="color:#dc2626; text-align:center; padding:24px 0;">No se pudo obtener la información de Google Sheets. Presiona "Actualizar Sheet" para reintentar.</p>';
      return;
    }

    if (!lista || lista.length === 0) {
      const tieneFiltro = Boolean(inputBuscarHistorial?.value?.trim());
      contenedorItemsHistorial.innerHTML = tieneFiltro
        ? '<p style="color:#64748b; text-align:center; padding:24px 0;">No se encontraron tickets con ese criterio.</p>'
        : '<p style="color:#64748b; text-align:center; padding:24px 0;">No hay tickets guardados en Google Sheets todavía.</p>';
      return;
    }

    lista.forEach((item) => {
      const div = document.createElement('div');
      div.className = 'history-item';
      const ruta = [
        item.origenLocacion || 'Sin origen',
        item.destinoDescarga || 'Sin destino'
      ].join(' → ');
      const infoExtra = [
        item.contrato ? `Contrato: ${item.contrato}` : '',
        item.conductor ? `Conductor: ${item.conductor}` : ''
      ]
        .filter(Boolean)
        .join(' | ');

      div.innerHTML = `
        <div class="history-meta" style="flex:1; min-width:220px;">
          <h4>${escapeHtml(item.numeroControl || 'Sin N°')} — ${escapeHtml(item.fecha || 'Sin fecha')}</h4>
          <p>${escapeHtml(ruta)}</p>
          ${infoExtra ? `<p style="font-size:0.78rem; color:#475569;">${escapeHtml(infoExtra)}</p>` : ''}
          <p style="font-size:0.75rem; color:#64748b;">Guardado: ${escapeHtml(item.guardadoEn || '')}</p>
        </div>
        <div class="history-actions">
          <button type="button" class="btn btn-primary" data-action="cargar" data-id="${escapeHtml(item.id)}">Cargar</button>
          <button type="button" class="btn btn-danger-ghost" data-action="eliminar" data-id="${escapeHtml(item.id)}">Eliminar</button>
        </div>
      `;
      contenedorItemsHistorial.appendChild(div);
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
        cerrarModalHistorial();
        showToast(`Ticket ${encontrado.numeroControl || ''} cargado.`, 'info');
      }
    } else if (action === 'eliminar') {
      const textoOriginal = btn.textContent;
      btn.disabled = true;
      btn.textContent = 'Eliminando...';

      try {
        await eliminarDeSheets(id);
        quitarPendiente(id);
        if (String(editingRecordId) === String(id)) {
          editingRecordId = null;
          editingRecordKey = null;
        }
        historialCache = historialCache.filter((i) => String(i.id) !== String(id));
        actualizarBadge(historialCache.length);
        const termino = inputBuscarHistorial?.value || '';
        const filtrados = filtrarHistorial(historialCache, termino);
        actualizarEstadoSyncModal(filtrados.length, termino);
        renderizarHistorial(filtrados);
        showToast('Ticket eliminado de Google Sheets.', 'error');
      } catch (err) {
        console.error('Error al eliminar:', err);
        showToast(`Error al eliminar: ${err.message}`, 'error');
        btn.disabled = false;
        btn.textContent = textoOriginal;
      }
    }
  });

  document.getElementById('btnNuevo')?.addEventListener('click', async () => {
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
      if (el && datosContrato[id] !== undefined) {
        el.value = datosContrato[id];
      }
    });

    setFechaHoy();
    syncFluidoOtroState();
    await cargarSiguienteControl(datosContrato.contrato);
    showToast('Formulario reiniciado.', 'info');
  });

  btnGuardar?.addEventListener('click', async () => {
    if (isSaving) return;
    isSaving = true;

    const textoOriginal = btnGuardar.textContent;
    btnGuardar.disabled = true;
    btnGuardar.textContent = 'Verificando...';

    const numeroControlActual = (numeroControlInput?.value || '').trim() || '001';
    const contratoActual = (contratoInput?.value || '').trim();
    const claveActual = construirClaveTicket(contratoActual, numeroControlActual);

    let existente = null;
    try {
      const listaRemota = await cargarHistorialDesdeSheets();
      existente = buscarDuplicadoEnLista(listaRemota, numeroControlActual, contratoActual);
    } catch (_) {
      existente = buscarDuplicadoEnLista(historialCache, numeroControlActual, contratoActual);
    }

    const esMismoRegistroEnEdicion = Boolean(
      editingRecordId &&
      editingRecordKey &&
      editingRecordKey === claveActual
    );

    const esActualizacion = Boolean(esMismoRegistroEnEdicion || (existente && String(existente.id) === String(editingRecordId)));

    if (existente && !esActualizacion) {
      const confirmar = window.confirm(
        `Ya existe un ticket con N° de control "${numeroControlActual}" en el contrato "${contratoActual}". ¿Deseas sobrescribirlo?`
      );
      if (!confirmar) {
        isSaving = false;
        btnGuardar.disabled = false;
        btnGuardar.textContent = textoOriginal;
        return;
      }
    }

    const idObjetivo = esActualizacion ? (editingRecordId || existente?.id || null) : (existente?.id || null);
    const datos = obtenerDatosFormulario(idObjetivo);
    const modoEnvio = (esActualizacion || Boolean(existente)) ? 'update' : 'create';

    btnGuardar.textContent = modoEnvio === 'update' ? 'Actualizando...' : 'Guardando...';

    try {
      const resp = await guardarEnSheets(datos, modoEnvio);
      const registroFinal = normalizarRegistroSheet(resp.data && resp.data.id ? resp.data : datos);
      editingRecordId = registroFinal.id;
      editingRecordKey = construirClaveTicket(registroFinal.contrato, registroFinal.numeroControl);

      historialCache = [
        registroFinal,
        ...historialCache.filter(
          (i) =>
            String(i.id) !== String(registroFinal.id) &&
            !(
              normalizarClaveControl(i.numeroControl) === normalizarClaveControl(registroFinal.numeroControl) &&
              normalizarClaveControl(i.contrato) === normalizarClaveControl(registroFinal.contrato)
            )
        )
      ];
      quitarPendiente(registroFinal.id);
      guardarHistorialLocal(historialCache);
      actualizarBadge(historialCache.length);
      setControlLocked(true);
      syncPrintHeader();

      showToast(
        modoEnvio === 'update'
          ? `Registro N° ${registroFinal.numeroControl} actualizado en Google Sheets.`
          : `Ticket ${registroFinal.numeroControl} guardado en Google Sheets.`,
        'success'
      );
    } catch (err) {
      console.error('Fallo al guardar/actualizar en Sheets:', err);
      encolarPendiente(datos);
      editingRecordId = null;
      editingRecordKey = null;
      showToast('Sin conexión o error de Sheets: guardado como pendiente para sincronizar.', 'error');
    } finally {
      isSaving = false;
      btnGuardar.disabled = false;
      btnGuardar.textContent = textoOriginal;
    }
  });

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

  document.getElementById('btnHistorial')?.addEventListener('click', async () => {
    abrirModalHistorial();
    await cargarYMostrarHistorial();
  });

  document.getElementById('btnCerrarHistorial')?.addEventListener('click', () => {
    cerrarModalHistorial();
  });

  modalHistorial?.addEventListener('click', (e) => {
    if (e.target === modalHistorial) {
      cerrarModalHistorial();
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
  cargarHistorialDesdeSheets()
    .then(() => sincronizarPendientes())
    .then((sincronizados) => {
      if (sincronizados > 0) {
        return cargarHistorialDesdeSheets();
      }
      return null;
    })
    .finally(() => {
      cargarSiguienteControl(contratoInput?.value);
    });
})();
Ícono de HTML
index
 HTML 
Listo, ya generé index.html y app.js con las correcciones aplicadas:

Confirmación anti-sobrescritura: Se valida editingRecordId y editingRecordKey antes de actualizar; si el numeroControl + contrato ya existe en otro registro, pide confirmación antes de sobrescribir.

Correlativo al iniciar y al limpiar: Se llama a cargarSiguienteControl(contratoInput?.value) al finalizar la inicialización y tras Limpiar Todo (conservando los datos del contrato).

Fluidos personalizados: cargarDatosFormulario detecta fluidos fuera del catálogo estándar y activa fluidoOtroCheck antes de asignar fluidoOtroTexto.value.

Sincronización y cálculo: Se redujeron los reintentos GET del historial a getHistorial y {}, se limpia totalHoras si faltan horas de inicio/fin y se actualizó escapeHtml para escapar comillas simples.

Alineación HTML/JS: Se sincronizó #printControlText a 001, se eliminó la referencia a #current-date, se alinearon las claves de localStorage y se corrigió el año del footer a 2026.

Gemini es una IA y puede cometer errores.


Se alcanzó el límite. Se restablece el 3:20 a.m.
Se alcanzó el límite · Se restablece el 3:20 a.m.
Ver uso





Analizando