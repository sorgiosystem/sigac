const STORAGE_KEY_ROWS = 'sigac_registro_diario_filas_v1';
const STORAGE_KEY_META = 'sigac_registro_diario_meta_v1';
const STORAGE_KEY_HIST = 'sigac_registro_diario_historial_v1';
const STORAGE_KEY_URL  = 'sigac_google_script_url';

// Datos iniciales exactos extraídos de "registro diario.xlsx" (Días 1 al 25)
const DATOS_EXCEL_BASE = [
  { dia: 1,  eqProy: 5, hrsEqProy: 24, eqOper: 0, hrsFactReal: 0,   g1: 0, g2: 0, g3: 90.02,   g4: 0, g5: 0, g6: 0, g7: 0, g8: 0, g9: 0, obs: '' },
  { dia: 2,  eqProy: 5, hrsEqProy: 24, eqOper: 0, hrsFactReal: 0,   g1: 0, g2: 0, g3: 0,       g4: 0, g5: 0, g6: 0, g7: 0, g8: 0, g9: 0, obs: '' },
  { dia: 3,  eqProy: 5, hrsEqProy: 24, eqOper: 0, hrsFactReal: 0,   g1: 0, g2: 0, g3: 0,       g4: 0, g5: 0, g6: 0, g7: 0, g8: 0, g9: 0, obs: '' },
  { dia: 4,  eqProy: 5, hrsEqProy: 24, eqOper: 0, hrsFactReal: 0,   g1: 0, g2: 0, g3: 0,       g4: 0, g5: 0, g6: 0, g7: 0, g8: 0, g9: 0, obs: '' },
  { dia: 5,  eqProy: 5, hrsEqProy: 24, eqOper: 4, hrsFactReal: 54,  g1: 0, g2: 0, g3: 15,      g4: 0, g5: 0, g6: 0, g7: 0, g8: 0, g9: 0, obs: '15+15+12+12 hrs' },
  { dia: 6,  eqProy: 5, hrsEqProy: 24, eqOper: 4, hrsFactReal: 84,  g1: 0, g2: 0, g3: 0,       g4: 0, g5: 0, g6: 0, g7: 0, g8: 0, g9: 0, obs: '' },
  { dia: 7,  eqProy: 5, hrsEqProy: 24, eqOper: 5, hrsFactReal: 108, g1: 0, g2: 0, g3: 293.91,  g4: 0, g5: 0, g6: 0, g7: 0, g8: 0, g9: 0, obs: '' },
  { dia: 8,  eqProy: 5, hrsEqProy: 24, eqOper: 5, hrsFactReal: 96,  g1: 0, g2: 0, g3: 0,       g4: 0, g5: 0, g6: 0, g7: 0, g8: 0, g9: 0, obs: '' },
  { dia: 9,  eqProy: 5, hrsEqProy: 24, eqOper: 5, hrsFactReal: 108, g1: 0, g2: 0, g3: 1420,    g4: 0, g5: 0, g6: 0, g7: 0, g8: 0, g9: 0, obs: '' },
  { dia: 10, eqProy: 5, hrsEqProy: 24, eqOper: 5, hrsFactReal: 108, g1: 0, g2: 0, g3: 0,       g4: 0, g5: 0, g6: 0, g7: 0, g8: 0, g9: 0, obs: '' },
  { dia: 11, eqProy: 5, hrsEqProy: 24, eqOper: 5, hrsFactReal: 108, g1: 0, g2: 0, g3: 0,       g4: 0, g5: 0, g6: 0, g7: 0, g8: 0, g9: 0, obs: '' },
  { dia: 12, eqProy: 5, hrsEqProy: 24, eqOper: 5, hrsFactReal: 108, g1: 0, g2: 0, g3: 35,      g4: 0, g5: 0, g6: 0, g7: 0, g8: 0, g9: 0, obs: '' },
  { dia: 13, eqProy: 5, hrsEqProy: 24, eqOper: 4, hrsFactReal: 96,  g1: 0, g2: 0, g3: 0,       g4: 0, g5: 0, g6: 0, g7: 0, g8: 0, g9: 0, obs: '' },
  { dia: 14, eqProy: 5, hrsEqProy: 24, eqOper: 5, hrsFactReal: 108, g1: 0, g2: 0, g3: 1431.66, g4: 0, g5: 0, g6: 0, g7: 0, g8: 0, g9: 0, obs: '' },
  { dia: 15, eqProy: 5, hrsEqProy: 24, eqOper: 4, hrsFactReal: 84,  g1: 0, g2: 0, g3: 0,       g4: 0, g5: 0, g6: 0, g7: 0, g8: 0, g9: 0, obs: '' },
  { dia: 16, eqProy: 5, hrsEqProy: 24, eqOper: 4, hrsFactReal: 96,  g1: 0, g2: 0, g3: 175.04,  g4: 0, g5: 0, g6: 0, g7: 0, g8: 0, g9: 0, obs: '' },
  { dia: 17, eqProy: 5, hrsEqProy: 24, eqOper: 4, hrsFactReal: 96,  g1: 0, g2: 0, g3: 0,       g4: 0, g5: 0, g6: 0, g7: 0, g8: 0, g9: 0, obs: '' },
  { dia: 18, eqProy: 5, hrsEqProy: 24, eqOper: 4, hrsFactReal: 36,  g1: 0, g2: 0, g3: 0,       g4: 0, g5: 0, g6: 0, g7: 0, g8: 0, g9: 0, obs: '' },
  { dia: 19, eqProy: 5, hrsEqProy: 24, eqOper: 0, hrsFactReal: 0,   g1: 0, g2: 0, g3: 5189.93, g4: 0, g5: 0, g6: 0, g7: 0, g8: 0, g9: 0, obs: '' },
  { dia: 20, eqProy: 5, hrsEqProy: 24, eqOper: 0, hrsFactReal: 0,   g1: 0, g2: 0, g3: 0,       g4: 0, g5: 0, g6: 0, g7: 0, g8: 0, g9: 0, obs: '' },
  { dia: 21, eqProy: 5, hrsEqProy: 24, eqOper: 0, hrsFactReal: 0,   g1: 0, g2: 0, g3: 0,       g4: 0, g5: 0, g6: 0, g7: 0, g8: 0, g9: 0, obs: '' },
  { dia: 22, eqProy: 5, hrsEqProy: 24, eqOper: 0, hrsFactReal: 0,   g1: 0, g2: 0, g3: 936,     g4: 0, g5: 0, g6: 0, g7: 0, g8: 0, g9: 0, obs: '' },
  { dia: 23, eqProy: 5, hrsEqProy: 24, eqOper: 0, hrsFactReal: 0,   g1: 0, g2: 0, g3: 0,       g4: 0, g5: 0, g6: 0, g7: 0, g8: 0, g9: 0, obs: '' },
  { dia: 24, eqProy: 5, hrsEqProy: 24, eqOper: 0, hrsFactReal: 0,   g1: 0, g2: 0, g3: 0,       g4: 0, g5: 0, g6: 0, g7: 0, g8: 0, g9: 0, obs: '' },
  { dia: 25, eqProy: 5, hrsEqProy: 24, eqOper: 0, hrsFactReal: 0,   g1: 0, g2: 0, g3: 0,       g4: 0, g5: 0, g6: 0, g7: 0, g8: 0, g9: 0, obs: '' }
];

const NOMBRES_RUBROS = [
  '1. Personal operativo',
  '2. Personal admin. y coord.',
  '3. Alojamiento y vivienda',
  '4. Transporte y logística',
  '5. Combustible gasoil',
  '6. Mant. y repuestos',
  '7. Seguridad y EPP',
  '8. Gastos varios',
  '9. Imprevistos'
];

let filas = [];

// Utilidades de formato y parseo
function parseNum(val) {
  if (val === null || val === undefined || val === '') return 0;
  if (typeof val === 'number') return isNaN(val) ? 0 : val;
  const limpio = String(val).replace(/\s/g, '').replace(',', '.');
  const num = parseFloat(limpio);
  return isNaN(num) ? 0 : num;
}

function fmtUSD(num) {
  return '$ ' + (num || 0).toLocaleString('es-VE', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2
  });
}

function fmtNum(num) {
  return (num || 0).toLocaleString('es-VE', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2
  });
}

function sumarDiasFecha(fechaBaseStr, diasASumar) {
  if (!fechaBaseStr) return '';
  const [y, m, d] = fechaBaseStr.split('-').map(Number);
  const dt = new Date(y, m - 1, d + diasASumar);
  const dd = String(dt.getDate()).padStart(2, '0');
  const mm = String(dt.getMonth() + 1).padStart(2, '0');
  const yyyy = dt.getFullYear();
  return `${dd}/${mm}/${yyyy}`;
}

function mostrarToast(msg) {
  const toast = document.getElementById('toast');
  toast.textContent = msg;
  toast.classList.add('show');
  setTimeout(() => toast.classList.remove('show'), 3200);
}

// Cálculo individual por fila (replicando fórmulas de Excel)
function calcularFila(fila, index) {
  const fechaInicio = document.getElementById('fechaInicio').value;
  const tarifaHora = parseNum(document.getElementById('tarifaHora').value);
  const gastoProyBase = parseNum(document.getElementById('gastoDiarioProy').value);

  const dia = index + 1;
  const fecha = sumarDiasFecha(fechaInicio, index);

  // Proyección
  const eqProy = parseNum(fila.eqProy);
  const hrsEqProy = parseNum(fila.hrsEqProy);
  const hrsFactProy = eqProy * hrsEqProy;
  const factProy = hrsFactProy * tarifaHora;
  const gastoProy = gastoProyBase;
  const utilProy = factProy - gastoProy;

  // Real
  const eqOper = parseNum(fila.eqOper);
  const hrsFactReal = parseNum(fila.hrsFactReal);
  const factReal = hrsFactReal * tarifaHora;

  const g1 = parseNum(fila.g1);
  const g2 = parseNum(fila.g2);
  const g3 = parseNum(fila.g3);
  const g4 = parseNum(fila.g4);
  const g5 = parseNum(fila.g5);
  const g6 = parseNum(fila.g6);
  const g7 = parseNum(fila.g7);
  const g8 = parseNum(fila.g8);
  const g9 = parseNum(fila.g9);

  const totalGastoReal = g1 + g2 + g3 + g4 + g5 + g6 + g7 + g8 + g9;
  const utilReal = factReal - totalGastoReal;

  return {
    dia,
    fecha,
    eqProy,
    hrsEqProy,
    hrsFactProy,
    factProy,
    gastoProy,
    utilProy,
    eqOper,
    hrsFactReal,
    factReal,
    g1, g2, g3, g4, g5, g6, g7, g8, g9,
    totalGastoReal,
    utilReal,
    obs: fila.obs || ''
  };
}

// Renderizar tabla completa
function renderizarTabla() {
  const tbody = document.getElementById('tbodyDias');
  tbody.innerHTML = '';

  filas.forEach((fila, idx) => {
    const c = calcularFila(fila, idx);
    const tr = document.createElement('tr');

    const claseUtilProy = c.utilProy >= 0 ? 'val-positive' : 'val-negative';
    const claseUtilReal = c.utilReal >= 0 ? 'val-positive' : 'val-negative';

    tr.innerHTML = `
      <td class="sticky-col-1">${c.dia}</td>
      <td class="sticky-col-2">${c.fecha}</td>
      <!-- Proyección -->
      <td class="cell-editable"><input type="number" step="1" data-idx="${idx}" data-field="eqProy" value="${fila.eqProy || ''}" /></td>
      <td class="cell-editable"><input type="number" step="0.5" data-idx="${idx}" data-field="hrsEqProy" value="${fila.hrsEqProy || ''}" /></td>
      <td class="cell-calc" id="c-hrsFactProy-${idx}">${fmtNum(c.hrsFactProy)}</td>
      <td class="cell-calc" id="c-factProy-${idx}">${fmtNum(c.factProy)}</td>
      <td class="cell-calc" id="c-gastoProy-${idx}">${fmtNum(c.gastoProy)}</td>
      <td class="cell-calc-bold ${claseUtilProy}" id="c-utilProy-${idx}">${fmtNum(c.utilProy)}</td>
      <!-- Real -->
      <td class="cell-editable"><input type="number" step="1" data-idx="${idx}" data-field="eqOper" value="${fila.eqOper || ''}" /></td>
      <td class="cell-editable"><input type="number" step="0.5" data-idx="${idx}" data-field="hrsFactReal" value="${fila.hrsFactReal || ''}" /></td>
      <td class="cell-calc" id="c-factReal-${idx}">${fmtNum(c.factReal)}</td>
      <td class="cell-editable"><input type="number" step="0.01" data-idx="${idx}" data-field="g1" value="${fila.g1 || ''}" /></td>
      <td class="cell-editable"><input type="number" step="0.01" data-idx="${idx}" data-field="g2" value="${fila.g2 || ''}" /></td>
      <td class="cell-editable"><input type="number" step="0.01" data-idx="${idx}" data-field="g3" value="${fila.g3 || ''}" /></td>
      <td class="cell-editable"><input type="number" step="0.01" data-idx="${idx}" data-field="g4" value="${fila.g4 || ''}" /></td>
      <td class="cell-editable"><input type="number" step="0.01" data-idx="${idx}" data-field="g5" value="${fila.g5 || ''}" /></td>
      <td class="cell-editable"><input type="number" step="0.01" data-idx="${idx}" data-field="g6" value="${fila.g6 || ''}" /></td>
      <td class="cell-editable"><input type="number" step="0.01" data-idx="${idx}" data-field="g7" value="${fila.g7 || ''}" /></td>
      <td class="cell-editable"><input type="number" step="0.01" data-idx="${idx}" data-field="g8" value="${fila.g8 || ''}" /></td>
      <td class="cell-editable"><input type="number" step="0.01" data-idx="${idx}" data-field="g9" value="${fila.g9 || ''}" /></td>
      <td class="cell-calc-bold" id="c-totalGastoReal-${idx}">${fmtNum(c.totalGastoReal)}</td>
      <td class="cell-calc-bold ${claseUtilReal}" id="c-utilReal-${idx}">${fmtNum(c.utilReal)}</td>
      <td class="cell-editable"><input type="text" class="input-obs" data-idx="${idx}" data-field="obs" value="${fila.obs || ''}" placeholder="Soporte / nota..." /></td>
      <td class="col-action" style="text-align:center;">
        <button type="button" class="btn-del-row" title="Eliminar día" onclick="eliminarFila(${idx})">✕</button>
      </td>
    `;
    tbody.appendChild(tr);
  });

  recalcularTotalesYResumen();
  guardarEstadoLocal();
}

// Actualizar solo celdas calculadas al tipear (sin perder el foco del input)
function actualizarFilaEnVivo(idx) {
  const c = calcularFila(filas[idx], idx);
  document.getElementById(`c-hrsFactProy-${idx}`).textContent = fmtNum(c.hrsFactProy);
  document.getElementById(`c-factProy-${idx}`).textContent = fmtNum(c.factProy);
  document.getElementById(`c-gastoProy-${idx}`).textContent = fmtNum(c.gastoProy);

  const elUtilProy = document.getElementById(`c-utilProy-${idx}`);
  elUtilProy.textContent = fmtNum(c.utilProy);
  elUtilProy.className = `cell-calc-bold ${c.utilProy >= 0 ? 'val-positive' : 'val-negative'}`;

  document.getElementById(`c-factReal-${idx}`).textContent = fmtNum(c.factReal);
  document.getElementById(`c-totalGastoReal-${idx}`).textContent = fmtNum(c.totalGastoReal);

  const elUtilReal = document.getElementById(`c-utilReal-${idx}`);
  elUtilReal.textContent = fmtNum(c.utilReal);
  elUtilReal.className = `cell-calc-bold ${c.utilReal >= 0 ? 'val-positive' : 'val-negative'}`;

  recalcularTotalesYResumen();
  guardarEstadoLocal();
}

// Totales consolidados (Fila 34 del Excel) y tarjetas KPI / Resumen Financiero
function recalcularTotalesYResumen() {
  const tot = {
    hrsFactProy: 0, factProy: 0, gastoProy: 0, utilProy: 0,
    hrsFactReal: 0, factReal: 0,
    g1: 0, g2: 0, g3: 0, g4: 0, g5: 0, g6: 0, g7: 0, g8: 0, g9: 0,
    totalGastoReal: 0, utilReal: 0
  };

  filas.forEach((f, idx) => {
    const c = calcularFila(f, idx);
    tot.hrsFactProy += c.hrsFactProy;
    tot.factProy += c.factProy;
    tot.gastoProy += c.gastoProy;
    tot.utilProy += c.utilProy;
    tot.hrsFactReal += c.hrsFactReal;
    tot.factReal += c.factReal;
    tot.g1 += c.g1; tot.g2 += c.g2; tot.g3 += c.g3;
    tot.g4 += c.g4; tot.g5 += c.g5; tot.g6 += c.g6;
    tot.g7 += c.g7; tot.g8 += c.g8; tot.g9 += c.g9;
    tot.totalGastoReal += c.totalGastoReal;
    tot.utilReal += c.utilReal;
  });

  const tfoot = document.getElementById('tfootTotales');
  tfoot.innerHTML = `
    <tr>
      <td class="sticky-col-1">TOTAL</td>
      <td class="sticky-col-2">${filas.length} días</td>
      <td>—</td>
      <td>—</td>
      <td>${fmtNum(tot.hrsFactProy)}</td>
      <td>${fmtNum(tot.factProy)}</td>
      <td>${fmtNum(tot.gastoProy)}</td>
      <td>${fmtNum(tot.utilProy)}</td>
      <td>—</td>
      <td>${fmtNum(tot.hrsFactReal)}</td>
      <td>${fmtNum(tot.factReal)}</td>
      <td>${fmtNum(tot.g1)}</td>
      <td>${fmtNum(tot.g2)}</td>
      <td>${fmtNum(tot.g3)}</td>
      <td>${fmtNum(tot.g4)}</td>
      <td>${fmtNum(tot.g5)}</td>
      <td>${fmtNum(tot.g6)}</td>
      <td>${fmtNum(tot.g7)}</td>
      <td>${fmtNum(tot.g8)}</td>
      <td>${fmtNum(tot.g9)}</td>
      <td>${fmtNum(tot.totalGastoReal)}</td>
      <td>${fmtNum(tot.utilReal)}</td>
      <td></td>
      <td class="col-action"></td>
    </tr>
  `;

  // Sección 03: KPIs
  document.getElementById('kpiDias').textContent = filas.length;
  document.getElementById('kpiHorasProy').textContent = `${fmtNum(tot.hrsFactProy)} h`;
  document.getElementById('kpiHorasReal').textContent = `${fmtNum(tot.hrsFactReal)} h`;

  const arregloRubros = [tot.g1, tot.g2, tot.g3, tot.g4, tot.g5, tot.g6, tot.g7, tot.g8, tot.g9];
  const maxGasto = Math.max(...arregloRubros);
  if (maxGasto > 0) {
    const idxMax = arregloRubros.indexOf(maxGasto);
    document.getElementById('kpiMayorRubro').textContent = `${NOMBRES_RUBROS[idxMax]} (${fmtUSD(maxGasto)})`;
  } else {
    document.getElementById('kpiMayorRubro').textContent = '—';
  }

  // Sección 04: Resumen Financiero
  document.getElementById('resFactProy').textContent = fmtUSD(tot.factProy);
  document.getElementById('resGastoProy').textContent = fmtUSD(tot.gastoProy);
  document.getElementById('resUtilProy').textContent = fmtUSD(tot.utilProy);

  document.getElementById('resFactReal').textContent = fmtUSD(tot.factReal);
  document.getElementById('resGastoReal').textContent = fmtUSD(tot.totalGastoReal);

  const margen = tot.factReal > 0 ? (tot.utilReal / tot.factReal) * 100 : 0;
  document.getElementById('resMargenReal').textContent = `${fmtNum(margen)} %`;
  document.getElementById('resUtilRealTotal').textContent = fmtUSD(tot.utilReal);

  return tot;
}

// Persistencia automática en localStorage
function guardarEstadoLocal() {
  const meta = {
    contrato: document.getElementById('contrato').value,
    ods: document.getElementById('ods').value,
    contratista: document.getElementById('contratista').value,
    rif: document.getElementById('rif').value,
    fechaInicio: document.getElementById('fechaInicio').value,
    tarifaHora: document.getElementById('tarifaHora').value,
    gastoDiarioProy: document.getElementById('gastoDiarioProy').value,
    estadoRegistro: document.getElementById('estadoRegistro').value,
    observacionesGenerales: document.getElementById('observacionesGenerales').value,
    elaboradoPor: document.getElementById('elaboradoPor').value,
    revisadoPor: document.getElementById('revisadoPor').value,
    aprobadoPor: document.getElementById('aprobadoPor').value
  };
  localStorage.setItem(STORAGE_KEY_META, JSON.stringify(meta));
  localStorage.setItem(STORAGE_KEY_ROWS, JSON.stringify(filas));
}

function cargarEstadoLocal() {
  const metaStr = localStorage.getItem(STORAGE_KEY_META);
  const rowsStr = localStorage.getItem(STORAGE_KEY_ROWS);

  if (metaStr) {
    const meta = JSON.parse(metaStr);
    Object.keys(meta).forEach(k => {
      const el = document.getElementById(k);
      if (el) el.value = meta[k];
    });
  }

  if (rowsStr) {
    filas = JSON.parse(rowsStr);
  } else {
    filas = JSON.parse(JSON.stringify(DATOS_EXCEL_BASE));
  }
}

// Acciones de filas
function agregarDia() {
  filas.push({
    dia: filas.length + 1,
    eqProy: 5,
    hrsEqProy: 24,
    eqOper: 0,
    hrsFactReal: 0,
    g1: 0, g2: 0, g3: 0, g4: 0, g5: 0, g6: 0, g7: 0, g8: 0, g9: 0,
    obs: ''
  });
  renderizarTabla();
  mostrarToast('Nuevo día agregado al cronograma');
}

window.eliminarFila = function(idx) {
  if (filas.length <= 1) {
    mostrarToast('Debe existir al menos un día en el registro.');
    return;
  }
  filas.splice(idx, 1);
  renderizarTabla();
};

// Exportar e Importar CSV
function exportarCSV() {
  const encabezados = [
    'N°', 'Fecha', 'Equipos_Proyectados', 'Horas_Equipo_Proyectadas',
    'Horas_Facturables_Proyectadas', 'Facturacion_Proyectada', 'Gasto_Proyectado', 'Utilidad_Proyectada',
    'Equipos_Operativos', 'Horas_Facturables_Reales', 'Facturacion_Real',
    '1_Personal_Operativo', '2_Personal_Admin_Coord', '3_Alojamiento_Vivienda',
    '4_Transporte_Logistica', '5_Combustible_Gasoil', '6_Mantenimiento_Repuestos',
    '7_Seguridad_EPP_SIAHO', '8_Gastos_Varios', '9_Imprevistos',
    'Total_Gasto_Real', 'Utilidad_Real', 'Observaciones_Soporte'
  ];

  const lineas = [encabezados.join(';')];
  filas.forEach((f, idx) => {
    const c = calcularFila(f, idx);
    lineas.push([
      c.dia, c.fecha, c.eqProy, c.hrsEqProy, c.hrsFactProy,
      c.factProy.toFixed(2), c.gastoProy.toFixed(2), c.utilProy.toFixed(2),
      c.eqOper, c.hrsFactReal, c.factReal.toFixed(2),
      c.g1, c.g2, c.g3, c.g4, c.g5, c.g6, c.g7, c.g8, c.g9,
      c.totalGastoReal.toFixed(2), c.utilReal.toFixed(2),
      `"${(c.obs || '').replace(/"/g, '""')}"`
    ].join(';'));
  });

  const blob = new Blob(['\uFEFF' + lineas.join('\n')], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `SIGAC_Registro_Diario_${document.getElementById('ods').value.replace(/\//g, '-')}.csv`;
  a.click();
  URL.revokeObjectURL(url);
  mostrarToast('Archivo CSV exportado correctamente');
}

function importarCSV(file) {
  const reader = new FileReader();
  reader.onload = function(e) {
    const texto = e.target.result;
    const sep = texto.includes(';') ? ';' : ',';
    const lineas = texto.split(/\r?\n/).filter(l => l.trim() !== '');
    if (lineas.length < 2) return;

    const nuevasFilas = [];
    for (let i = 1; i < lineas.length; i++) {
      const cols = lineas[i].split(sep);
      if (cols.length < 10) continue;
      if (cols[0].toUpperCase().includes('TOTAL')) continue;

      nuevasFilas.push({
        dia: i,
        eqProy: parseNum(cols[2]),
        hrsEqProy: parseNum(cols[3]),
        eqOper: parseNum(cols[8]),
        hrsFactReal: parseNum(cols[9]),
        g1: parseNum(cols[11]),
        g2: parseNum(cols[12]),
        g3: parseNum(cols[13]),
        g4: parseNum(cols[14]),
        g5: parseNum(cols[15]),
        g6: parseNum(cols[16]),
        g7: parseNum(cols[17]),
        g8: parseNum(cols[18]),
        g9: parseNum(cols[19]),
        obs: (cols[22] || '').replace(/^"|"$/g, '')
      });
    }

    if (nuevasFilas.length > 0) {
      filas = nuevasFilas;
      renderizarTabla();
      mostrarToast(`Se importaron ${nuevasFilas.length} días desde el CSV`);
    }
  };
  reader.readAsText(file, 'UTF-8');
}

// Guardado en Historial Local + Envío a Google Sheets (Apps Script)
async function guardarEnGoogleSheets() {
  const totales = recalcularTotalesYResumen();
  const payload = {
    fechaGuardado: new Date().toISOString(),
    contrato: document.getElementById('contrato').value,
    ods: document.getElementById('ods').value,
    contratista: document.getElementById('contratista').value,
    rif: document.getElementById('rif').value,
    fechaInicio: document.getElementById('fechaInicio').value,
    tarifaHora: parseNum(document.getElementById('tarifaHora').value),
    gastoDiarioProy: parseNum(document.getElementById('gastoDiarioProy').value),
    estado: document.getElementById('estadoRegistro').value,
    observacionesGenerales: document.getElementById('observacionesGenerales').value,
    elaboradoPor: document.getElementById('elaboradoPor').value,
    revisadoPor: document.getElementById('revisadoPor').value,
    aprobadoPor: document.getElementById('aprobadoPor').value,
    totales,
    filas: filas.map((f, idx) => calcularFila(f, idx)),
    filasRaw: filas
  };

  // Guardar copia en historial local
  const hist = JSON.parse(localStorage.getItem(STORAGE_KEY_HIST) || '[]');
  hist.unshift(payload);
  localStorage.setItem(STORAGE_KEY_HIST, JSON.stringify(hist.slice(0, 20)));
  actualizarContadorHistorial();

  const scriptUrl = localStorage.getItem(STORAGE_KEY_URL);
  if (!scriptUrl) {
    mostrarToast('Guardado en Historial Local. Configure la URL de Google Sheets para envío remoto.');
    document.getElementById('modalConfig').hidden = false;
    return;
  }

  const btn = document.getElementById('btnGuardarSheets');
  btn.disabled = true;
  btn.textContent = 'SINCRONIZANDO CON GOOGLE SHEETS...';

  try {
    await fetch(scriptUrl, {
      method: 'POST',
      mode: 'no-cors',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload)
    });
    mostrarToast('✓ Registro diario enviado exitosamente a Google Sheets');
  } catch (error) {
    console.error(error);
    mostrarToast('Error de red al conectar con Google Sheets. Copia guardada localmente.');
  } finally {
    btn.disabled = false;
    btn.textContent = 'GUARDAR EN GOOGLE SHEETS';
  }
}

function actualizarContadorHistorial() {
  const hist = JSON.parse(localStorage.getItem(STORAGE_KEY_HIST) || '[]');
  document.getElementById('historialCount').textContent = hist.length;
}

function renderizarHistorial() {
  const hist = JSON.parse(localStorage.getItem(STORAGE_KEY_HIST) || '[]');
  const cont = document.getElementById('listaHistorial');
  if (hist.length === 0) {
    cont.innerHTML = '<p style="color:#64748b;">No hay expedientes guardados en el historial local todavía.</p>';
    return;
  }
  cont.innerHTML = hist.map((item, idx) => `
    <div class="historial-item">
      <div>
        <strong>${item.ods}</strong> — ${item.contratista}<br/>
        <small style="color:#64748b;">
          Guardado: ${new Date(item.fechaGuardado).toLocaleString('es-VE')} • 
          Utilidad Real: <strong>${fmtUSD(item.totales.utilReal)}</strong>
        </small>
      </div>
      <button type="button" class="btn btn-primary" onclick="cargarDesdeHistorial(${idx})">Cargar</button>
    </div>
  `).join('');
}

window.cargarDesdeHistorial = function(idx) {
  const hist = JSON.parse(localStorage.getItem(STORAGE_KEY_HIST) || '[]');
  const item = hist[idx];
  if (!item) return;

  document.getElementById('contrato').value = item.contrato;
  document.getElementById('ods').value = item.ods;
  document.getElementById('contratista').value = item.contratista;
  document.getElementById('rif').value = item.rif;
  document.getElementById('fechaInicio').value = item.fechaInicio;
  document.getElementById('tarifaHora').value = item.tarifaHora;
  document.getElementById('gastoDiarioProy').value = item.gastoDiarioProy;
  document.getElementById('estadoRegistro').value = item.estado;
  document.getElementById('observacionesGenerales').value = item.observacionesGenerales || '';

  filas = item.filasRaw;
  renderizarTabla();
  document.getElementById('modalHistorial').hidden = true;
  mostrarToast(`Expediente ${item.ods} restaurado`);
};

// Inicialización de eventos
document.addEventListener('DOMContentLoaded', () => {
  cargarEstadoLocal();
  renderizarTabla();
  actualizarContadorHistorial();

  document.getElementById('scriptUrlInput').value = localStorage.getItem(STORAGE_KEY_URL) || '';

  // Delegación de eventos en celdas editables
  document.getElementById('tbodyDias').addEventListener('input', (e) => {
    const idx = e.target.dataset.idx;
    const field = e.target.dataset.field;
    if (idx === undefined || !field) return;
    filas[idx][field] = e.target.value;
    actualizarFilaEnVivo(Number(idx));
  });

  // Recalcular al cambiar parámetros globales
  ['fechaInicio', 'tarifaHora', 'gastoDiarioProy'].forEach(id => {
    document.getElementById(id).addEventListener('input', () => renderizarTabla());
  });

  document.getElementById('estadoRegistro').addEventListener('change', (e) => {
    document.getElementById('estadoBorrador').textContent = e.target.options[e.target.selectedIndex].text.split('—')[0].trim();
    guardarEstadoLocal();
  });

  document.getElementById('btnAgregarDia').addEventListener('click', agregarDia);
  document.getElementById('btnAgregarDiaInferior').addEventListener('click', agregarDia);

  document.getElementById('btnCargarExcel').addEventListener('click', () => {
    filas = JSON.parse(JSON.stringify(DATOS_EXCEL_BASE));
    document.getElementById('contrato').value = 'HAXCON-MSA-3/MO-EQ-26';
    document.getElementById('ods').value = 'HAXCON-MSA-3/MO-EQ-26/1';
    document.getElementById('contratista').value = 'INVERSIONES AZUL, C.A.';
    document.getElementById('rif').value = 'J-30670005-6';
    document.getElementById('fechaInicio').value = '2026-11-06';
    document.getElementById('tarifaHora').value = '110.19';
    document.getElementById('gastoDiarioProy').value = '7600.8492';
    renderizarTabla();
    mostrarToast('Datos originales de registro diario.xlsx (25 días) cargados');
  });

  document.getElementById('btnLimpiar').addEventListener('click', () => {
    if (!confirm('¿Desea reiniciar la tabla dejando 1 día en blanco?')) return;
    filas = [{ dia: 1, eqProy: 5, hrsEqProy: 24, eqOper: 0, hrsFactReal: 0, g1: 0, g2: 0, g3: 0, g4: 0, g5: 0, g6: 0, g7: 0, g8: 0, g9: 0, obs: '' }];
    renderizarTabla();
    mostrarToast('Tabla reiniciada');
  });

  document.getElementById('btnExportarCSV').addEventListener('click', exportarCSV);
  document.getElementById('btnImportarCSV').addEventListener('click', () => document.getElementById('inputCSV').click());
  document.getElementById('inputCSV').addEventListener('change', (e) => {
    if (e.target.files[0]) importarCSV(e.target.files[0]);
  });

  document.getElementById('btnGuardarSheets').addEventListener('click', guardarEnGoogleSheets);

  // Modales
  document.getElementById('btnConfigSheets').addEventListener('click', () => {
    document.getElementById('modalConfig').hidden = false;
  });

  document.getElementById('btnHistorial').addEventListener('click', () => {
    renderizarHistorial();
    document.getElementById('modalHistorial').hidden = false;
  });

  document.querySelectorAll('.modal-close').forEach(btn => {
    btn.addEventListener('click', () => {
      document.getElementById(btn.dataset.close).hidden = true;
    });
  });

  document.getElementById('btnGuardarUrlScript').addEventListener('click', () => {
    const url = document.getElementById('scriptUrlInput').value.trim();
    localStorage.setItem(STORAGE_KEY_URL, url);
    document.getElementById('modalConfig').hidden = true;
    mostrarToast('URL de Google Apps Script guardada');
  });

  document.getElementById('btnCopiarCodeGs').addEventListener('click', () => {
    const code = document.getElementById('codeGsBlock').textContent;
    navigator.clipboard.writeText(code);
    mostrarToast('Código Code.gs copiado al portapapeles');
  });
});
