(function () {
  'use strict';

  const STORAGE_KEY = 'sigac_inverazulca_fo_maz_3_001';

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

  // Campos del contrato que SE CONSERVAN al presionar "+"
  const CONTRACT_FIELD_IDS = ['ods', 'contrato', 'contratante'];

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

  // Botón "+": Desbloquea N° de control, lo incrementa y limpia todo conservando solo los datos del contrato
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

  function obtenerHistorial() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      return raw ? JSON.parse(raw) : [];
    } catch (e) {
      return [];
    }
  }

  function guardarHistorial(lista) {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(lista));
    } catch (e) {
      showToast('No se pudo guardar en localStorage.', 'error');
    }
  }

  function actualizarBadge() {
    badgeHistorial.textContent = String(obtenerHistorial().length);
  }

  function renderizarHistorial() {
    const lista = obtenerHistorial();
    listaHistorial.innerHTML = '';

    if (lista.length === 0) {
      listaHistorial.innerHTML =
        '<p style="color:#64748b; text-align:center; padding:24px 0;">No hay borradores guardados todavía.</p>';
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

  listaHistorial.addEventListener('click', (e) => {
    const btn = e.target.closest('button[data-action]');
    if (!btn) return;
    const id = btn.getAttribute('data-id');
    const action = btn.getAttribute('data-action');
    const lista = obtenerHistorial();

    if (action === 'cargar') {
      const encontrado = lista.find((i) => i.id === id);
      if (encontrado) {
        cargarDatosFormulario(encontrado);
        modalHistorial.classList.remove('open');
        showToast(`Ticket ${encontrado.numeroControl || ''} cargado.`, 'info');
      }
    } else if (action === 'eliminar') {
      const nuevaLista = lista.filter((i) => i.id !== id);
      guardarHistorial(nuevaLista);
      actualizarBadge();
      renderizarHistorial();
      showToast('Borrador eliminado del historial.', 'error');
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

  document.getElementById('btnGuardar').addEventListener('click', () => {
    const datos = obtenerDatosFormulario();
    const lista = obtenerHistorial();
    lista.unshift(datos);
    guardarHistorial(lista);
    actualizarBadge();
    setControlLocked(true);
    syncPrintHeader();
    showToast(`Borrador ${datos.numeroControl || ''} guardado localmente.`, 'success');
  });

  document.getElementById('btnHistorial').addEventListener('click', () => {
    renderizarHistorial();
    modalHistorial.classList.add('open');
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
  actualizarBadge();
})();
