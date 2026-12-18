(function () {
  'use strict';

  const STORAGE_KEY = 'sigac_inverazulca_fo_maz_3_001';
  const PENDING_KEY = 'sigac_inverazulca_pending_sync_v1';
  // URL de tu aplicación web de Google Apps Script
  const GOOGLE_SHEET_URL = 'https://script.google.com/macros/s/AKfycbwm1WOUHZIIw2L9oc6vR92hy5lfSB9Qm-J7s6287fgu1QhvfNKCw5aysKU9PlvManBSkA/exec';

  const form = document.getElementById('ticketForm');
  const currentDateEl = document.getElementById('current-date');
  const fechaInput = document.getElementById('fecha');
  const contratoInput = document.getElementById('contrato');
  const numeroControlInput = document.getElementById('numeroControl');
  const lockStatusLabel = document.getElementById('lockStatusLabel');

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

  function escapeHtml(text) {
    return String(text || '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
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

  function calcularSiguienteDesdeCache(numeroContrato) {
    const normalizado = String(numeroContrato || '').trim().toLowerCase();
    const registros = historialCache.filter((item) => {
      if (!normalizado) return true;
      return String(item.contrato || '').trim().toLowerCase() === normalizado;
    });

    let maxNum = 0;
    let ancho = 3;

    registros.forEach((item) => {
      const match = String(item.numeroControl || '').match(/(\d+)$/);
      if (match) {
        const num = parseInt(match[1], 10);
        if (num > maxNum) {
          maxNum = num;
          ancho = Math.max(3, match[1].length);
        }
      }
    });

    return String(maxNum + 1).padStart(ancho, '0');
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

      const sep = GOOGLE_SHEET_URL.includes('?') ? '&' : '?';
      const url = `${GOOGLE_SHEET_URL}${sep}action=getUltimoControl&contrato=${encodeURIComponent(contratoLimpio)}&t=${Date.now()}`;
      const response = await fetch(url, {
        method: 'GET',
        cache: 'no-store',
        redirect: 'follow'
      });
      const data = await parseJsonResponse(response);

      const esOk = data?.ok === true || data?.status === 'ok';
      const siguiente = data?.siguiente ?? data?.data?.siguiente;

      if (esOk && siguiente) {
        numeroControlInput.value = String(siguiente);
      } else {
        numeroControlInput.value = calcularSiguienteDesdeCache(contratoLimpio);
      }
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

  // Botón "+"
  document.getElementById('btnIncrementarControl')?.addEventListener('click', () => {
    const datosContrato = {};
    CONTRACT_FIELD_IDS.forEach((id) => {
      const el = document.getElementById(id);
      if (el) datosContrato[id] = el.value;
    });

    const valActual = (numeroControlInput?.value || '').trim();
    const match = valActual.match(/(\d+)$/);
    let nuevoControl = valActual;
    if (match) {
      const nextNum = parseInt(match[1], 10) + 1;
      nuevoControl = valActual.replace(/\d+$/, String(nextNum).padStart(match[1].length, '0'));
    } else {
      nuevoControl = valActual ? `${valActual} 1` : '001';
    }

    form?.reset();

    CONTRACT_FIELD_IDS.forEach((id) => {
      const el = document.getElementById(id);
      if (el && datosContrato[id] !== undefined) {
        el.value = datosContrato[id];
      }
    });

    if (numeroControlInput) numeroControlInput.value = nuevoControl;
    syncFluidoOtroState();
    setControlLocked(false);
    setFechaHoy();

    numeroControlInput?.focus();
    showToast(`Ticket limpiado. N° de control desbloqueado y actualizado a ${nuevoControl}.`, 'info');
  });

  function obtenerDatosFormulario() {
    const fluidos = Array.from(document.querySelectorAll('input[name="fluido"]:checked')).map((el) => el.value);
    const idUnico = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
    return {
      id: idUnico,
      guardadoEn: new Date().toLocaleString('es-VE'),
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
  async function cargarHistorialDesdeSheets() {
    const urlConCacheBuster = `${GOOGLE_SHEET_URL}${GOOGLE_SHEET_URL.includes('?') ? '&' : '?'}t=${Date.now()}`;
    try {
      const res = await fetch(urlConCacheBuster, {
        method: 'GET',
        cache: 'no-store',
        redirect: 'follow'
      });
      const json = await parseJsonResponse(res);
      if (json.status === 'ok' && Array.isArray(json.data)) {
        const pendientes = obtenerPendientes();
        const idsPendientes = new Set(pendientes.map((p) => String(p.id)));
        const remotosFiltrados = json.data.filter((item) => !idsPendientes.has(String(item.id)));

        historialCache = [...pendientes, ...remotosFiltrados];
        guardarHistorialLocal(historialCache);
        actualizarBadge(historialCache.length);
        return historialCache;
      }
      throw new Error(json.message || 'Respuesta inválida de GET');
    } catch (err) {
      console.warn('Error conectando con Google Sheets, usando caché local:', err);
      historialCache = obtenerHistorialLocal();
      actualizarBadge(historialCache.length);
      return historialCache;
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
    if (!json || json.status !== 'ok') {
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
    if (!json || json.status !== 'ok') {
      throw new Error(json?.message || 'Error al eliminar en Google Sheets');
    }
    return json;
  }

  async function sincronizarPendientes() {
    const pendientes = obtenerPendientes();
    if (pendientes.length === 0) return;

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
      await cargarHistorialDesdeSheets();
    }
  }

  function renderizarHistorial(lista) {
    if (!listaHistorial) return;
    listaHistorial.innerHTML = '';

    if (!lista || lista.length === 0) {
      listaHistorial.innerHTML =
        '<p style="color:#64748b; text-align:center; padding:24px 0;">No hay tickets guardados todavía.</p>';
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

      div.innerHTML = `
        <div class="history-meta" style="flex:1; min-width:220px;">
          <h4>${escapeHtml(item.numeroControl || 'Sin N°')} — ${escapeHtml(item.fecha || 'Sin fecha')} ${
            esPendiente ? '<span style="color:#d97706; font-size:0.75rem;">(Pendiente sync)</span>' : ''
          }</h4>
          <p>${escapeHtml(ruta)}</p>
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
        renderizarHistorial(historialCache);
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
      const registroFinal = resp.data && resp.data.id ? resp.data : datos;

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
    if (listaHistorial) {
      listaHistorial.innerHTML =
        '<p style="color:#64748b; text-align:center; padding:24px 0;">Cargando desde Google Sheets...</p>';
    }
    modalHistorial?.classList.add('open');
    await sincronizarPendientes();
    const lista = await cargarHistorialDesdeSheets();
    renderizarHistorial(lista);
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
  setFechaHoy();
  syncFluidoOtroState();
  setControlLocked(true);
  cargarHistorialDesdeSheets().then(() => sincronizarPendientes());
})();
