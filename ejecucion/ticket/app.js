(function () {
  'use strict';

  const STORAGE_KEY = 'sigac_inverazulca_fo_maz_3_001';
  // PEGA AQUÍ LA URL DE TU APLICACIÓN WEB DE GOOGLE APPS SCRIPT
  const GOOGLE_SHEET_URL = 'https://script.google.com/macros/s/AKfycbxtE__xLoSjfD1OCV9gwDKU130me4VSTTo7bUlaIayB82BC_J6V0T_Rp1ReX2VpH4QZ/exec';

  const form = document.getElementById('ticketForm');
  const currentDateEl = document.getElementById('current-date');
  const fechaInput = document.getElementById('fecha');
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
    fechaInput.value = `${yyyy}-${mm}-${dd}`;

    if (currentDateEl) {
      const options = { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric' };
      currentDateEl.textContent = hoy.toLocaleDateString('es-VE', options);
    }
    syncPrintHeader();
  }

  function syncPrintHeader() {
    if (printControlText) printControlText.textContent = numeroControlInput.value.trim() || '—';
    if (printFechaText) printFechaText.textContent = fechaInput.value || '—';
  }

  function setControlLocked(locked) {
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
    const toast = document.createElement('div');
    toast.className = `toast ${tipo}`;
    toast.textContent = mensaje;
    toastContainer.appendChild(toast);
    setTimeout(() => {
      toast.remove();
    }, 3200);
  }

  function syncFluidoOtroState() {
    fluidoOtroTexto.disabled = !fluidoOtroCheck.checked;
    if (!fluidoOtroCheck.checked) {
      fluidoOtroTexto.value = '';
    }
  }

  fluidoOtroCheck.addEventListener('change', () => {
    syncFluidoOtroState();
    if (fluidoOtroCheck.checked) {
      fluidoOtroTexto.focus();
    }
  });

  function parseMinutos(horaStr) {
    if (!horaStr) return null;
    const [hh, mm] = horaStr.split(':').map(Number);
    if (Number.isNaN(hh) || Number.isNaN(mm)) return null;
    return hh * 60 + mm;
  }

  function calcularTotalHoras() {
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
    input.addEventListener('change', calcularTotalHoras);
  });

  numeroControlInput.addEventListener('input', syncPrintHeader);
  fechaInput.addEventListener('change', syncPrintHeader);

  // Botón "+"
  document.getElementById('btnIncrementarControl').addEventListener('click', () => {
    const datosContrato = {};
    CONTRACT_FIELD_IDS.forEach((id) => {
      const el = document.getElementById(id);
      if (el) datosContrato[id] = el.value;
    });

    const valActual = numeroControlInput.value.trim();
    const match = valActual.match(/(\d+)$/);
    let nuevoControl = valActual;
    if (match) {
      const nextNum = parseInt(match[1], 10) + 1;
      nuevoControl = valActual.replace(/\d+$/, String(nextNum).padStart(match[1].length, '0'));
    } else {
      nuevoControl = valActual ? `${valActual} 1` : 'N° 201';
    }

    form.reset();

    CONTRACT_FIELD_IDS.forEach((id) => {
      const el = document.getElementById(id);
      if (el && datosContrato[id] !== undefined) {
        el.value = datosContrato[id];
      }
    });

    numeroControlInput.value = nuevoControl;
    syncFluidoOtroState();
    setControlLocked(false);
    setFechaHoy();

    numeroControlInput.focus();
    showToast(`Ticket limpiado. N° de control desbloqueado y actualizado a ${nuevoControl}.`, 'info');
  });

  function obtenerDatosFormulario() {
    const fluidos = Array.from(document.querySelectorAll('input[name="fluido"]:checked')).map((el) => el.value);
    return {
      id: Date.now().toString(),
      guardadoEn: new Date().toLocaleString('es-VE'),
      numeroControl: numeroControlInput.value.trim() || 'N° 201',
      fecha: fechaInput.value,
      ods: document.getElementById('ods').value,
      contrato: document.getElementById('contrato').value,
      contratante: document.getElementById('contratante').value,
      placaChuto: document.getElementById('placaChuto').value,
      numeroUnidad: document.getElementById('numeroUnidad').value,
      placaVacuum: document.getElementById('placaVacuum').value,
      codigoEquipo: document.getElementById('codigoEquipo').value,
      capacidadBbl: document.getElementById('capacidadBbl').value,
      fluidos,
      fluidoOtroTexto: fluidoOtroTexto.value,
      origenLocacion: document.getElementById('origenLocacion').value,
      tanqueFosa: document.getElementById('tanqueFosa').value,
      destinoDescarga: document.getElementById('destinoDescarga').value,
      nivelInicial: document.getElementById('nivelInicial').value,
      nivelFinal: document.getElementById('nivelFinal').value,
      cantViajes: document.getElementById('cantViajes').value,
      totalHoras: totalHorasInput.value,
      conductor: document.getElementById('conductor').value,
      conductorCI: document.getElementById('conductorCI').value,
      ayudante: document.getElementById('ayudante').value,
      ayudanteCI: document.getElementById('ayudanteCI').value,
      observaciones: document.getElementById('observaciones').value,
      despachadoNombre: document.getElementById('despachadoNombre').value,
      despachadoCI: document.getElementById('despachadoCI').value,
      origenLlegada: origenLlegadaInput.value,
      origenSalida: origenSalidaInput.value,
      recibidoNombre: document.getElementById('recibidoNombre').value,
      recibidoCI: document.getElementById('recibidoCI').value,
      destinoLlegada: destinoLlegadaInput.value,
      destinoSalida: destinoSalidaInput.value
    };
  }

  function cargarDatosFormulario(data) {
    numeroControlInput.value = data.numeroControl || 'N° 201';
    fechaInput.value = data.fecha || '';
    document.getElementById('ods').value = data.ods || '';
    document.getElementById('contrato').value = data.contrato || '';
    document.getElementById('contratante').value = data.contratante || '';
    document.getElementById('placaChuto').value = data.placaChuto || '';
    document.getElementById('numeroUnidad').value = data.numeroUnidad || '';
    document.getElementById('placaVacuum').value = data.placaVacuum || '';
    document.getElementById('codigoEquipo').value = data.codigoEquipo || '';
    document.getElementById('capacidadBbl').value = data.capacidadBbl || '';

    const fluidosGuardados = Array.isArray(data.fluidos) ? data.fluidos : [];
    document.querySelectorAll('input[name="fluido"]').forEach((el) => {
      el.checked = fluidosGuardados.includes(el.value);
    });
    syncFluidoOtroState();
    fluidoOtroTexto.value = fluidoOtroCheck.checked ? (data.fluidoOtroTexto || '') : '';

    document.getElementById('origenLocacion').value = data.origenLocacion || '';
    document.getElementById('tanqueFosa').value = data.tanqueFosa || '';
    document.getElementById('destinoDescarga').value = data.destinoDescarga || '';
    document.getElementById('nivelInicial').value = data.nivelInicial || '';
    document.getElementById('nivelFinal').value = data.nivelFinal || '';
    document.getElementById('cantViajes').value = data.cantViajes || '';
    totalHorasInput.value = data.totalHoras || '';
    document.getElementById('conductor').value = data.conductor || '';
    document.getElementById('conductorCI').value = data.conductorCI || '';
    document.getElementById('ayudante').value = data.ayudante || '';
    document.getElementById('ayudanteCI').value = data.ayudanteCI || '';
    document.getElementById('observaciones').value = data.observaciones || '';
    document.getElementById('despachadoNombre').value = data.despachadoNombre || '';
    document.getElementById('despachadoCI').value = data.despachadoCI || '';
    origenLlegadaInput.value = data.origenLlegada || '';
    origenSalidaInput.value = data.origenSalida || '';
    document.getElementById('recibidoNombre').value = data.recibidoNombre || '';
    document.getElementById('recibidoCI').value = data.recibidoCI || '';
    destinoLlegadaInput.value = data.destinoLlegada || '';
    destinoSalidaInput.value = data.destinoSalida || '';

    setControlLocked(true);
    syncPrintHeader();
  }

  // --- Funciones de LocalStorage (Respaldo) ---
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

  function actualizarBadge(cantidad) {
    badgeHistorial.textContent = String(cantidad !== undefined ? cantidad : historialCache.length);
  }

  // --- Conexión con Google Sheets ---
  async function cargarHistorialDesdeSheets() {
    try {
      const res = await fetch(GOOGLE_SHEET_URL, { method: 'GET' });
      const json = await res.json();
      if (json.status === 'ok' && Array.isArray(json.data)) {
        historialCache = json.data;
        guardarHistorialLocal(historialCache);
        actualizarBadge(historialCache.length);
        return historialCache;
      }
    } catch (err) {
      console.warn('Error conectando con Google Sheets, usando caché local:', err);
    }
    historialCache = obtenerHistorialLocal();
    actualizarBadge(historialCache.length);
    return historialCache;
  }

  async function guardarEnSheets(datos) {
    // Se usa text/plain para evitar problemas de CORS preflight en Apps Script
    const res = await fetch(GOOGLE_SHEET_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      body: JSON.stringify({ action: 'create', data: datos })
    });
    return res.json();
  }

  async function eliminarDeSheets(id) {
    const res = await fetch(GOOGLE_SHEET_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      body: JSON.stringify({ action: 'delete', id })
    });
    return res.json();
  }

  function renderizarHistorial(lista) {
    listaHistorial.innerHTML = '';

    if (!lista || lista.length === 0) {
      listaHistorial.innerHTML =
        '<p style="color:#64748b; text-align:center; padding:24px 0;">No hay tickets guardados todavía.</p>';
      return;
    }

    lista.forEach((item) => {
      const div = document.createElement('div');
      div.className = 'history-item';
      const ruta = [
        item.origenLocacion || 'Sin origen',
        item.destinoDescarga || 'Sin destino'
      ].join(' → ');

      div.innerHTML = `
        <div class="history-meta" style="flex:1; min-width:220px;">
          <h4>${escapeHtml(item.numeroControl || 'Sin N°')} — ${escapeHtml(item.fecha || 'Sin fecha')}</h4>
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

  listaHistorial.addEventListener('click', async (e) => {
    const btn = e.target.closest('button[data-action]');
    if (!btn) return;
    const id = btn.getAttribute('data-id');
    const action = btn.getAttribute('data-action');

    if (action === 'cargar') {
      const encontrado = historialCache.find((i) => String(i.id) === String(id));
      if (encontrado) {
        cargarDatosFormulario(encontrado);
        modalHistorial.classList.remove('open');
        showToast(`Ticket ${encontrado.numeroControl || ''} cargado.`, 'info');
      }
    } else if (action === 'eliminar') {
      btn.disabled = true;
      btn.textContent = 'Eliminando...';
      try {
        await eliminarDeSheets(id);
        historialCache = historialCache.filter((i) => String(i.id) !== String(id));
        guardarHistorialLocal(historialCache);
        actualizarBadge(historialCache.length);
        renderizarHistorial(historialCache);
        showToast('Ticket eliminado de Google Sheets.', 'error');
      } catch (err) {
        showToast('Error al eliminar en Google Sheets.', 'error');
        btn.disabled = false;
        btn.textContent = 'Eliminar';
      }
    }
  });

  document.getElementById('btnNuevo').addEventListener('click', () => {
    form.reset();
    setFechaHoy();
    syncFluidoOtroState();
    setControlLocked(true);
    syncPrintHeader();
    showToast('Formulario reiniciado.', 'info');
  });

  btnGuardar.addEventListener('click', async () => {
    const datos = obtenerDatosFormulario();
    const textoOriginal = btnGuardar.textContent;
    btnGuardar.disabled = true;
    btnGuardar.textContent = 'Guardando...';

    try {
      const resp = await guardarEnSheets(datos);
      if (resp.status === 'ok') {
        historialCache.unshift(datos);
        guardarHistorialLocal(historialCache);
        actualizarBadge(historialCache.length);
        setControlLocked(true);
        syncPrintHeader();
        showToast(`Ticket ${datos.numeroControl} guardado en Google Sheets.`, 'success');
      } else {
        throw new Error(resp.message || 'Respuesta inválida');
      }
    } catch (err) {
      // Si falla la red, lo guarda localmente como respaldo
      const lista = obtenerHistorialLocal();
      lista.unshift(datos);
      guardarHistorialLocal(lista);
      historialCache = lista;
      actualizarBadge(lista.length);
      showToast('Sin conexión: guardado localmente como respaldo.', 'error');
    } finally {
      btnGuardar.disabled = false;
      btnGuardar.textContent = textoOriginal;
    }
  });

  document.getElementById('btnHistorial').addEventListener('click', async () => {
    listaHistorial.innerHTML =
      '<p style="color:#64748b; text-align:center; padding:24px 0;">Cargando desde Google Sheets...</p>';
    modalHistorial.classList.add('open');
    const lista = await cargarHistorialDesdeSheets();
    renderizarHistorial(lista);
  });

  document.getElementById('btnCerrarHistorial').addEventListener('click', () => {
    modalHistorial.classList.remove('open');
  });

  modalHistorial.addEventListener('click', (e) => {
    if (e.target === modalHistorial) {
      modalHistorial.classList.remove('open');
    }
  });

  document.getElementById('btnImprimir').addEventListener('click', () => {
    syncPrintHeader();
    window.print();
  });

  // Inicialización
  setFechaHoy();
  syncFluidoOtroState();
  setControlLocked(true);
  cargarHistorialDesdeSheets();
})();
