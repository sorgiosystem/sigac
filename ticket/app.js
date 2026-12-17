```javascript
(function () {
  const STORAGE_KEY = 'sigac_inverazulca_fo_maz_3_001';

  const form = document.getElementById('ticketForm');
  const fechaInput = document.getElementById('fecha');
  const numeroControlInput = document.getElementById('numeroControl');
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

  // Establecer fecha actual por defecto
  function setFechaHoy() {
    const hoy = new Date();
    const yyyy = hoy.getFullYear();
    const mm = String(hoy.getMonth() + 1).padStart(2, '0');
    const dd = String(hoy.getDate()).padStart(2, '0');
    fechaInput.value = `${yyyy}-${mm}-${dd}`;
  }

  // Notificaciones toast discretas
  function showToast(mensaje, tipo = 'success') {
    const estilos = {
      success: 'bg-slate-900 text-white border-slate-700',
      info: 'bg-blue-900 text-white border-blue-800',
      danger: 'bg-red-700 text-white border-red-800'
    };
    const toast = document.createElement('div');
    toast.className = `toast-animate pointer-events-auto px-4 py-2.5 rounded-lg border shadow-lg text-xs font-semibold flex items-center gap-2 ${estilos[tipo] || estilos.success}`;
    toast.textContent = mensaje;
    toastContainer.appendChild(toast);
    setTimeout(() => {
      toast.style.opacity = '0';
      toast.style.transition = 'opacity 0.25s ease';
      setTimeout(() => toast.remove(), 250);
    }, 2600);
  }

  // Habilitar/deshabilitar campo "Otro" fluido
  fluidoOtroCheck.addEventListener('change', () => {
    fluidoOtroTexto.disabled = !fluidoOtroCheck.checked;
    if (!fluidoOtroCheck.checked) {
      fluidoOtroTexto.value = '';
    } else {
      fluidoOtroTexto.focus();
    }
  });

  // Cálculo automático de Total de Horas
  function parseMinutos(horaStr) {
    if (!horaStr) return null;
    const [hh, mm] = horaStr.split(':').map(Number);
    if (Number.isNaN(hh) || Number.isNaN(mm)) return null;
    return hh * 60 + mm;
  }

  function calcularTotalHoras() {
    var oLleg = parseMinutos(origenLlegadaInput.value);
    var dLleg = parseMinutos(destinoLlegadaInput.value);
    var dSal = parseMinutos(destinoSalidaInput.value);
    var oSal = parseMinutos(origenSalidaInput.value);

    var inicio = oLleg !== null ? oLleg : dLleg;
    var fin = dSal !== null ? dSal : oSal;

    if (inicio === null || fin === null) return;

    let diff = fin - inicio;
    if (diff < 0) diff += 24 * 60; // Cruce de medianoche

    const horasDecimales = (diff / 60).toFixed(2).replace(/\.00$/, '');
    totalHorasInput.value = `${horasDecimales} hrs`;
  }

  [origenLlegadaInput, origenSalidaInput, destinoLlegadaInput, destinoSalidaInput].forEach((input) => {
    input.addEventListener('change', calcularTotalHoras);
  });

  // Incrementar N° de control
  document.getElementById('btnIncrementarControl').addEventListener('click', () => {
    const val = numeroControlInput.value.trim();
    const match = val.match(/(\d+)$/);
    if (match) {
      const nextNum = parseInt(match[1], 10) + 1;
      numeroControlInput.value = val.replace(/\d+$/, String(nextNum));
      showToast(`N° de control actualizado a ${numeroControlInput.value}`, 'info');
    }
  });

  // Serializar formulario
  function obtenerDatosFormulario() {
    const fluidos = Array.from(document.querySelectorAll('input[name="fluido"]:checked')).map((el) => el.value);
    return {
      id: Date.now().toString(),
      guardadoEn: new Date().toLocaleString('es-VE'),
      numeroControl: numeroControlInput.value.trim(),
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

  // Cargar datos en formulario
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
    fluidoOtroTexto.disabled = !fluidoOtroCheck.checked;
    fluidoOtroTexto.value = data.fluidoOtroTexto || '';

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
  }

  // Manejo de localStorage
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
      showToast('No se pudo guardar en localStorage.', 'danger');
    }
  }

  function actualizarBadge() {
    const total = obtenerHistorial().length;
    badgeHistorial.textContent = String(total);
  }

  function renderizarHistorial() {
    const lista = obtenerHistorial();
    listaHistorial.innerHTML = '';

    if (lista.length === 0) {
      listaHistorial.innerHTML = `
        <div class="text-center py-8 text-slate-500 text-xs">
          No hay borradores guardados todavía.<br>
          Presione <strong class="text-slate-700">Guardar</strong> para almacenar el ticket actual.
        </div>
      `;
      return;
    }

    lista.forEach((item) => {
      const card = document.createElement('div');
      card.className = 'border border-slate-200 rounded-lg p-3 bg-white hover:border-slate-300 transition flex flex-col sm:flex-row sm:items-center justify-between gap-3';

      const ruta = [item.origenLocacion || 'Sin origen', item.destinoDescarga || 'Sin destino'].join(' → ');

      card.innerHTML = `
        <div class="min-w-0">
          <div class="flex items-center gap-2 flex-wrap">
            <span class="text-xs font-bold text-blue-900 bg-blue-50 border border-blue-200 rounded px-2 py-0.5">${item.numeroControl || 'Sin N°'}</span>
            <span class="text-xs font-semibold text-slate-700">${item.fecha || 'Sin fecha'}</span>
            <span class="text-[11px] text-slate-400">${item.guardadoEn || ''}</span>
          </div>
          <p class="text-xs text-slate-600 mt-1 truncate">${ruta}</p>
        </div>
        <div class="flex items-center gap-2 shrink-0">
          <button type="button" data-action="cargar" data-id="${item.id}"
            class="px-3 py-1 text-xs font-semibold text-blue-900 bg-blue-50 border border-blue-200 rounded-md hover:bg-blue-100 transition">
            Cargar
          </button>
          <button type="button" data-action="eliminar" data-id="${item.id}"
            class="px-3 py-1 text-xs font-semibold text-red-700 bg-red-50 border border-red-200 rounded-md hover:bg-red-100 transition">
            Eliminar
          </button>
        </div>
      `;

      listaHistorial.appendChild(card);
    });
  }

  // Acciones dentro del modal de historial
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
        modalHistorial.classList.add('hidden');
        modalHistorial.classList.remove('flex');
        showToast(`Ticket ${encontrado.numeroControl || ''} cargado.`, 'info');
      }
    } else if (action === 'eliminar') {
      const nuevaLista = lista.filter((i) => i.id !== id);
      guardarHistorial(nuevaLista);
      actualizarBadge();
      renderizarHistorial();
      showToast('Borrador eliminado del historial.', 'danger');
    }
  });

  // Botones principales de la barra superior
  document.getElementById('btnNuevo').addEventListener('click', () => {
    form.reset();
    setFechaHoy();
    fluidoOtroTexto.disabled = true;
    showToast('Formulario limpiado para un nuevo ticket.', 'info');
  });

  document.getElementById('btnGuardar').addEventListener('click', () => {
    const datos = obtenerDatosFormulario();
    const lista = obtenerHistorial();
    lista.unshift(datos);
    guardarHistorial(lista);
    actualizarBadge();
    showToast(`Borrador ${datos.numeroControl || ''} guardado localmente.`, 'success');
  });

  document.getElementById('btnHistorial').addEventListener('click', () => {
    renderizarHistorial();
    modalHistorial.classList.remove('hidden');
    modalHistorial.classList.add('flex');
  });

  document.getElementById('btnCerrarHistorial').addEventListener('click', () => {
    modalHistorial.classList.add('hidden');
    modalHistorial.classList.remove('flex');
  });

  modalHistorial.addEventListener('click', (e) => {
    if (e.target === modalHistorial) {
      modalHistorial.classList.add('hidden');
      modalHistorial.classList.remove('flex');
    }
  });

  document.getElementById('btnImprimir').addEventListener('click', () => {
    window.print();
  });

  // Inicialización
  setFechaHoy();
  actualizarBadge();
})();
```