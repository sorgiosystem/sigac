/**
 * ============================================================================
 * CONFIGURACIÓN INTEGRADA DE GOOGLE SHEETS
 * Completa aquí tu Spreadsheet ID (o URL) y/o URL de Google Apps Script Web App.
 * ============================================================================
 */
const GOOGLE_SHEET_CONFIG = {
  sheetIdOrUrl: "", // Ej.: "1AbCDefGhIjKlMnOpQrStUvWxYz1234567890" o URL completa
  sheetName: "02 - Parámetros",
  webAppUrl: "",    // Ej.: "https://script.google.com/macros/s/AKfycb.../exec"
  autoSyncOnLoad: true,
  pollingIntervalSeconds: 0
};

/**
 * Datos iniciales tomados de:
 * 02 - Parámetros - Control diario de rentabilidad HAXCON-MSA-3-MO-EQ-26
 */
const DEFAULT_DATA = {
  params: {
    tarifaHora: 110.19,
    equipos: 5,
    horasDia: 24,
    topeGastoPct: 50.0,
    imprevistosPct: 5.0,
    fechaInicio: "2026-11-06",
    fechaFin: "2026-11-30",
    fechaCorte: "2026-11-28",
    diasProyectadosOverride: 25,
    filasRegistroDiario: 25
  },
  rubros: [
    { num: 1, nombre: "Personal operativo", periodo: 28660, diario: 1146.4, fuente: "Hoja Presupuesto: Subtotal 3.1." },
    { num: 2, nombre: "Personal administrativo y de coordinación", periodo: 10300, diario: 412, fuente: "Hoja Presupuesto: Subtotal 3.2." },
    { num: 3, nombre: "Alojamiento y vivienda", periodo: 16470, diario: 658.8, fuente: "Hoja Presupuesto: Subtotal 3.3." },
    { num: 4, nombre: "Transporte y logística", periodo: 10547, diario: 421.88, fuente: "Hoja Presupuesto: Subtotal 3.4." },
    { num: 5, nombre: "Combustible gasoil de camiones", periodo: 99360, diario: 3974.4, fuente: "Hoja Presupuesto: Renglón 27 (gasoil)." },
    { num: 6, nombre: "Mantenimiento y repuestos de camiones", periodo: 5000, diario: 200, fuente: "Hoja Presupuesto: Subtotal 3.5 menos el gasoil." },
    { num: 7, nombre: "Seguridad y EPP (SIAHO)", periodo: 7750, diario: 310, fuente: "Hoja Presupuesto: Subtotal 3.6." },
    { num: 8, nombre: "Gastos varios", periodo: 2885.6, diario: 115.424, fuente: "Hoja Presupuesto: Subtotal 3.7." },
    { num: 9, nombre: "Imprevistos", periodo: 9048.63, diario: 361.945, fuente: "Hoja Presupuesto: Subtotal de gastos × % de imprevistos." }
  ],
  totalHojaH82: 190021,
  refProyeccionG23: 186977,
  autoImprevistos: false,
  distribucion: {
    compromisoPct: 25.0,
    utilidadMetaPct: 25.0
  }
};

let state = structuredClone(DEFAULT_DATA);
let rubrosChartInstance = null;
let pollingTimer = null;

/* ============================================================================
 * UTILIDADES DE FORMATO Y FECHA
 * ============================================================================ */
function parseNumber(val, fallback = 0) {
  if (typeof val === "number") return Number.isFinite(val) ? val : fallback;
  if (!val) return fallback;
  const cleaned = String(val).replace(/[^\d.-]/g, "");
  const num = parseFloat(cleaned);
  return Number.isFinite(num) ? num : fallback;
}

function formatUSD(num) {
  return new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: "USD",
    minimumFractionDigits: 2,
    maximumFractionDigits: 2
  }).format(Number.isFinite(num) ? num : 0);
}

function formatNum(num, decimals = 2) {
  return new Intl.NumberFormat("es-VE", {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals
  }).format(Number.isFinite(num) ? num : 0);
}

function diffDaysInclusive(startStr, endStr) {
  const s = new Date(`${startStr}T00:00:00`);
  const e = new Date(`${endStr}T00:00:00`);
  if (Number.isNaN(s.getTime()) || Number.isNaN(e.getTime())) return 0;
  return Math.floor((e - s) / 86400000) + 1;
}

function extractSheetId(input) {
  if (!input) return "";
  const match = String(input).trim().match(/\/spreadsheets\/d\/([a-zA-Z0-9-_]+)/);
  return match ? match[1] : String(input).trim();
}

function showToast(message) {
  const el = document.getElementById("toast");
  el.textContent = message;
  el.classList.add("show");
  clearTimeout(showToast._t);
  showToast._t = setTimeout(() => el.classList.remove("show"), 3200);
}

function setSyncStatus(mode, text) {
  const pill = document.getElementById("sync-status");
  const label = document.getElementById("sync-status-text");
  pill.classList.remove("sync-local", "sync-connected", "sync-error");
  pill.classList.add(mode);
  label.textContent = text;
}

/* ============================================================================
 * CONECTOR A GOOGLE SHEETS
 * ============================================================================ */
const SheetConnector = {
  async readSheet() {
    const webAppUrl = (document.getElementById("cfg-webapp-url")?.value || GOOGLE_SHEET_CONFIG.webAppUrl || "").trim();
    const sheetName = (document.getElementById("cfg-sheet-name")?.value || GOOGLE_SHEET_CONFIG.sheetName || "02 - Parámetros").trim();
    const sheetId = extractSheetId(document.getElementById("cfg-sheet-id")?.value || GOOGLE_SHEET_CONFIG.sheetIdOrUrl || "");

    if (webAppUrl) {
      const url = `${webAppUrl}${webAppUrl.includes("?") ? "&" : "?"}sheet=${encodeURIComponent(sheetName)}&_=${Date.now()}`;
      const res = await fetch(url);
      if (!res.ok) throw new Error(`Error HTTP ${res.status} al consultar Web App`);
      const json = await res.json();
      if (!json.ok || !Array.isArray(json.values)) {
        throw new Error(json.error || "Respuesta inválida desde Google Apps Script");
      }
      return json.values;
    }

    if (!sheetId) {
      throw new Error("Configura un Spreadsheet ID/URL o una URL de Web App en la pestaña Conexión Google Sheets.");
    }

    const gvizUrl = `https://docs.google.com/spreadsheets/d/${encodeURIComponent(sheetId)}/gviz/tq?tqx=out:json&sheet=${encodeURIComponent(sheetName)}`;
    const res = await fetch(gvizUrl);
    if (!res.ok) throw new Error(`Error HTTP ${res.status} al leer Google Sheets (verifica que la hoja sea pública o use Web App)`);
    const text = await res.text();
    const jsonStr = text.replace(/^[^(]+\(/, "").replace(/\);?\s*$/, "");
    const parsed = JSON.parse(jsonStr);
    const cols = parsed.table?.cols || [];
    const rows = parsed.table?.rows || [];

    return rows.map((r) =>
      cols.map((_, idx) => {
        const cell = r.c && r.c[idx];
        return cell ? (cell.f ?? cell.v ?? "") : "";
      })
    );
  },

  applyMatrixToState(matrix) {
    if (!Array.isArray(matrix) || matrix.length === 0) return;

    const paramMap = {
      "Tarifa por hora por equipo (USD)": "tarifaHora",
      "Equipos en servicio": "equipos",
      "Horas facturables por equipo por día": "horasDia",
      "Tope de gastos (% de la facturación)": "topeGastoPct",
      "Imprevistos (% sobre el gasto)": "imprevistosPct",
      "Inicio del período": "fechaInicio",
      "Fin del período": "fechaFin",
      "Fecha de corte (último día cargado en el registro)": "fechaCorte",
      "Días facturables proyectados (equivalentes a la flota completa)": "diasProyectadosOverride",
      "Control: filas de fecha en el registro diario": "filasRegistroDiario"
    };

    matrix.forEach((row) => {
      const keyName = String(row[0] || "").trim();
      const rawVal = row[1];

      if (keyName in paramMap) {
        const field = paramMap[keyName];
        if (field.startsWith("fecha")) {
          state.params[field] = String(rawVal || "").trim();
        } else {
          state.params[field] = parseNumber(rawVal, state.params[field]);
        }
      }

      const numMatch = String(row[0] || "").trim();
      if (/^[1-9]$/.test(numMatch)) {
        const idx = parseInt(numMatch, 10) - 1;
        if (state.rubros[idx]) {
          if (row[1]) state.rubros[idx].nombre = String(row[1]).trim();
          if (row[2] !== "" && row[2] !== undefined) state.rubros[idx].periodo = parseNumber(row[2], state.rubros[idx].periodo);
          if (row[3] !== "" && row[3] !== undefined) state.rubros[idx].diario = parseNumber(row[3], state.rubros[idx].diario);
          if (row[4]) state.rubros[idx].fuente = String(row[4]).trim();
        }
      }

      const labelCol2 = String(row[1] || "").trim();
      if (labelCol2.includes("Total de la hoja Presupuesto") && row[2] !== "") {
        state.totalHojaH82 = parseNumber(row[2], state.totalHojaH82);
      }
      if (labelCol2.includes("Referencia: total de la Proyección") && row[2] !== "") {
        state.refProyeccionG23 = parseNumber(row[2], state.refProyeccionG23);
      }

      const labelCol1 = String(row[0] || "").trim();
      if (labelCol1.startsWith("Compromiso") && row[1] !== "") {
        state.distribucion.compromisoPct = parseNumber(row[1], state.distribucion.compromisoPct);
      }
      if (labelCol1.startsWith("Utilidad meta") && row[1] !== "") {
        state.distribucion.utilidadMetaPct = parseNumber(row[1], state.distribucion.utilidadMetaPct);
      }
    });
  },

  async writeUpdates(updates) {
    const webAppUrl = (document.getElementById("cfg-webapp-url")?.value || GOOGLE_SHEET_CONFIG.webAppUrl || "").trim();
    const sheetName = (document.getElementById("cfg-sheet-name")?.value || GOOGLE_SHEET_CONFIG.sheetName || "02 - Parámetros").trim();
    if (!webAppUrl) {
      throw new Error("Debes configurar la URL de Web App de Google Apps Script para enviar escrituras.");
    }
    const res = await fetch(webAppUrl, {
      method: "POST",
      headers: { "Content-Type": "text/plain;charset=utf-8" },
      body: JSON.stringify({ sheet: sheetName, updates })
    });
    if (!res.ok) throw new Error(`Error HTTP ${res.status} al escribir en Google Sheets`);
    return res.json();
  }
};

/* ============================================================================
 * CÁLCULOS DEL MODELO
 * ============================================================================ */
function computeModel() {
  const p = state.params;
  const diasPeriodo = diffDaysInclusive(p.fechaInicio, p.fechaFin);
  const diasTranscurridos = diffDaysInclusive(p.fechaInicio, p.fechaCorte);
  const diasProyectados = Math.max(0, parseNumber(p.diasProyectadosOverride, diasPeriodo));
  const diffFilas = Math.round(parseNumber(p.filasRegistroDiario, diasPeriodo)) - diasPeriodo;

  if (state.autoImprevistos) {
    const subtotalSinImprev = state.rubros
      .filter((r) => r.num !== 9)
      .reduce((acc, r) => acc + parseNumber(r.periodo), 0);
    const impRubro = state.rubros.find((r) => r.num === 9);
    if (impRubro) {
      impRubro.periodo = Number(((subtotalSinImprev * p.imprevistosPct) / 100).toFixed(2));
    }
  }

  state.rubros.forEach((r) => {
    r.diario = diasPeriodo > 0 ? parseNumber(r.periodo) / diasPeriodo : 0;
  });

  const totalPeriodo = state.rubros.reduce((acc, r) => acc + parseNumber(r.periodo), 0);
  const totalDiario = state.rubros.reduce((acc, r) => acc + parseNumber(r.diario), 0);
  const diffPresupuesto = totalPeriodo - parseNumber(state.totalHojaH82);

  const facturacionDia = p.tarifaHora * p.equipos * p.horasDia;
  const facturacionPeriodo = facturacionDia * diasPeriodo;
  const facturacionProyectada = facturacionDia * diasProyectados;
  const pctGastoProyectado = facturacionProyectada > 0 ? (totalPeriodo / facturacionProyectada) * 100 : 0;

  const topePct = p.topeGastoPct;
  const compPct = state.distribucion.compromisoPct;
  const utilPct = state.distribucion.utilidadMetaPct;
  const sumaPct = topePct + compPct + utilPct;
  const diffPct = 100 - sumaPct;

  const montoTope = facturacionProyectada * (topePct / 100);
  const montoCompromiso = facturacionProyectada * (compPct / 100);
  const excesoSobreTope = Math.max(0, totalPeriodo - montoTope);
  const utilidadMetaAjustada = Math.max(0, facturacionProyectada - totalPeriodo - montoCompromiso);

  return {
    diasPeriodo,
    diasTranscurridos,
    diasProyectados,
    diffFilas,
    totalPeriodo,
    totalDiario,
    diffPresupuesto,
    facturacionDia,
    facturacionPeriodo,
    facturacionProyectada,
    pctGastoProyectado,
    topePct,
    compPct,
    utilPct,
    sumaPct,
    diffPct,
    montoTope,
    montoCompromiso,
    excesoSobreTope,
    utilidadMetaAjustada
  };
}

/* ============================================================================
 * RENDERIZADO
 * ============================================================================ */
function badgeHtml(estado) {
  const e = String(estado || "").toLowerCase();
  if (e.includes("confirmado") || e.includes("indicado")) return `<span class="badge badge-ok">${estado}</span>`;
  if (e.includes("afinar") || e.includes("propuesta") || e.includes("actualizar")) return `<span class="badge badge-warn">${estado}</span>`;
  if (e.includes("control")) return `<span class="badge badge-info">${estado}</span>`;
  return `<span class="badge badge-info">${estado || "Cálculo"}</span>`;
}

function renderAll() {
  const m = computeModel();
  const p = state.params;

  // KPIs
  document.getElementById("kpi-facturacion").textContent = formatUSD(m.facturacionProyectada);
  document.getElementById("kpi-facturacion-meta").textContent =
    `${p.equipos} equipos × ${p.horasDia} h × ${formatUSD(p.tarifaHora)}/h · ${m.diasProyectados} d`;

  document.getElementById("kpi-presupuesto").textContent = formatUSD(m.totalPeriodo);
  document.getElementById("kpi-presupuesto-meta").textContent = `Diario: ${formatUSD(m.totalDiario)}`;

  const ratioEl = document.getElementById("kpi-ratio");
  ratioEl.textContent = `${formatNum(m.pctGastoProyectado, 2)}%`;
  ratioEl.style.color = m.pctGastoProyectado > p.topeGastoPct ? "#991b1b" : "#065f46";
  document.getElementById("kpi-ratio-meta").textContent =
    `Tope Engert Sandrea: ${formatNum(p.topeGastoPct, 1)}% (${formatUSD(m.montoTope)})`;

  document.getElementById("kpi-avance").textContent = `${m.diasTranscurridos} / ${m.diasPeriodo} días`;
  document.getElementById("kpi-avance-meta").textContent = `Corte: ${p.fechaCorte}`;

  // Tabla Parámetros
  const paramRows = [
    { label: "Tarifa por hora por equipo (USD)", field: "tarifaHora", type: "number", step: "0.01", estado: "Confirmado", obs: "MSA, partidas 9.1 a 9.4 (Proyección de gastos, celda G10)." },
    { label: "Equipos en servicio", field: "equipos", type: "number", step: "1", estado: "Confirmado", obs: "Cinco camiones (Proyección de gastos, celda G12)." },
    { label: "Horas facturables por equipo por día", field: "horasDia", type: "number", step: "1", estado: "Por afinar", obs: "Debe quedar expreso en la ODS que el equipo se cobra las 24 horas (Proyección de gastos, celda G11)." },
    { label: "Tope de gastos (% de la facturación)", field: "topeGastoPct", type: "number", step: "0.1", estado: "Confirmado", obs: "Criterio de Engert Sandrea: el gasto no debe pasar del 50 % de lo facturado." },
    { label: "Imprevistos (% sobre el gasto)", field: "imprevistosPct", type: "number", step: "0.1", estado: "Propuesta", obs: "Proyección de gastos, celda G15. Se aplica en la hoja Presupuesto." },
    { label: "Inicio del período", field: "fechaInicio", type: "date", estado: "Confirmado", obs: "Proyección de gastos, celda C6." },
    { label: "Fin del período", field: "fechaFin", type: "date", estado: "Confirmado", obs: "Proyección de gastos, celda G6." },
    { label: "Días del período", calc: m.diasPeriodo, decimals: 0, estado: "Cálculo", obs: "Fin − inicio + 1. El gasto proyectado se reparte en partes iguales entre estos días." },
    { label: "Fecha de corte (último día cargado en el registro)", field: "fechaCorte", type: "date", estado: "Actualizar", obs: "Cámbiela cada día al cargar el registro." },
    { label: "Días transcurridos al corte", calc: m.diasTranscurridos, decimals: 0, estado: "Cálculo", obs: "Fecha de corte − inicio + 1." },
    { label: "Días facturables proyectados (equivalentes a la flota completa)", field: "diasProyectadosOverride", type: "number", step: "0.5", estado: "Cálculo", obs: "Horas proyectadas del registro ÷ (equipos × horas por equipo). Se cambian en las columnas C y D del Registro diario." },
    { label: "Control: filas de fecha en el registro diario", field: "filasRegistroDiario", type: "number", step: "1", estado: "Control", obs: "Cuenta las fechas del registro." },
    { label: "Control: diferencia (debe dar 0)", calc: m.diffFilas, decimals: 0, estado: "Control", obs: "Si no da 0, el período no coincide con las filas del registro." }
  ];

  document.getElementById("tbody-params").innerHTML = paramRows
    .map((r) => {
      let valCell = "";
      if (r.field) {
        const cls = r.type === "date" ? "cell-input date-input" : "cell-input num";
        const stepAttr = r.step ? `step="${r.step}"` : "";
        valCell = `<input type="${r.type}" ${stepAttr} class="${cls}" data-param="${r.field}" value="${p[r.field]}" />`;
      } else {
        valCell = `<strong>${formatNum(r.calc, r.decimals)}</strong>`;
      }
      return `
        <tr>
          <td>${r.label}</td>
          <td class="col-right num">${valCell}</td>
          <td>${badgeHtml(r.estado)}</td>
          <td>${r.obs}</td>
        </tr>
      `;
    })
    .join("");

  // Rubros
  document.getElementById("chk-auto-imprevistos").checked = state.autoImprevistos;
  document.getElementById("input-total-h82").value = state.totalHojaH82;
  document.getElementById("input-ref-g23").value = state.refProyeccionG23;

  document.getElementById("tbody-rubros").innerHTML = state.rubros
    .map(
      (r, idx) => `
      <tr>
        <td class="col-center num">${r.num}</td>
        <td>${r.nombre}</td>
        <td class="col-right num">
          <input type="number" step="0.01" class="cell-input num" data-rubro-idx="${idx}" value="${r.periodo}" />
        </td>
        <td class="col-right num">${formatNum(r.diario, 3)}</td>
        <td>${r.fuente}</td>
      </tr>
    `
    )
    .join("");

  const diffBadge =
    Math.abs(m.diffPresupuesto) < 0.01
      ? `<span class="badge badge-ok">Cuadra (0.00)</span>`
      : `<span class="badge badge-err">Dif: ${formatNum(m.diffPresupuesto, 2)}</span>`;

  document.getElementById("tfoot-rubros").innerHTML = `
    <tr>
      <td></td>
      <td>Total presupuesto del período</td>
      <td class="col-right num">${formatNum(m.totalPeriodo, 2)}</td>
      <td class="col-right num">${formatNum(m.totalDiario, 3)}</td>
      <td>Control: debe ser igual al total de la hoja Presupuesto.</td>
    </tr>
    <tr>
      <td></td>
      <td>Total de la hoja Presupuesto (celda H82)</td>
      <td class="col-right num">${formatNum(state.totalHojaH82, 2)}</td>
      <td></td>
      <td></td>
    </tr>
    <tr>
      <td></td>
      <td>Control: diferencia (debe dar 0)</td>
      <td class="col-right num">${formatNum(m.diffPresupuesto, 2)} ${diffBadge}</td>
      <td></td>
      <td>Si no da 0, revise que los renglones nuevos estén dentro de su sección.</td>
    </tr>
    <tr>
      <td></td>
      <td>Referencia: total de la Proyección de gastos del 07/11 (celda G23)</td>
      <td class="col-right num">${formatNum(state.refProyeccionG23, 2)}</td>
      <td></td>
      <td>Solo referencia. Cambia cuando se modifica el presupuesto.</td>
    </tr>
  `;

  // Distribución 50 / 25 / 25
  document.getElementById("tbody-dist").innerHTML = `
    <tr>
      <td>Tope de gasto</td>
      <td class="col-right num">
        <input type="number" step="0.1" class="cell-input num" data-param="topeGastoPct" value="${p.topeGastoPct}" />
      </td>
      <td>${badgeHtml("Confirmado")}</td>
      <td>Viene de la celda C12 (criterio de Engert Sandrea).</td>
    </tr>
    <tr>
      <td>Compromiso (no negociable)</td>
      <td class="col-right num">
        <input type="number" step="0.1" class="cell-input num" data-dist="compromisoPct" value="${state.distribucion.compromisoPct}" />
      </td>
      <td>${badgeHtml("Indicado por la dirección")}</td>
      <td>Se aparta siempre; no se ajusta.</td>
    </tr>
    <tr>
      <td>Utilidad meta</td>
      <td class="col-right num">
        <input type="number" step="0.1" class="cell-input num" data-dist="utilidadMetaPct" value="${state.distribucion.utilidadMetaPct}" />
      </td>
      <td>${badgeHtml("Indicado por la dirección")}</td>
      <td>Es la parte que se ajusta: si el gasto pasa el tope, el exceso sale de aquí.</td>
    </tr>
  `;

  const pctDiffBadge =
    Math.abs(m.diffPct) < 0.01
      ? `<span class="badge badge-ok">0.0%</span>`
      : `<span class="badge badge-err">${formatNum(m.diffPct, 1)}%</span>`;

  document.getElementById("tfoot-dist").innerHTML = `
    <tr>
      <td>Total</td>
      <td class="col-right num">${formatNum(m.sumaPct, 1)}%</td>
      <td></td>
      <td></td>
    </tr>
    <tr>
      <td>Control: 100 % − total (debe dar 0)</td>
      <td class="col-right num">${pctDiffBadge}</td>
      <td>${badgeHtml("Control")}</td>
      <td>Si no da 0, los tres porcentajes no suman 100 %.</td>
    </tr>
  `;

  document.getElementById("simulator-box").innerHTML = `
    <div><strong>Compromiso reservado:</strong> ${formatUSD(m.montoCompromiso)} (${formatNum(m.compPct, 1)}%)</div>
    <div><strong>Exceso sobre tope (${formatNum(p.topeGastoPct, 1)}%):</strong> ${formatUSD(m.excesoSobreTope)}</div>
    <div><strong>Utilidad meta proyectada tras gasto:</strong> ${formatUSD(m.utilidadMetaAjustada)}</div>
  `;

  renderChart();
}

function renderChart() {
  const ctx = document.getElementById("rubrosChart");
  if (!ctx) return;

  const labels = state.rubros.map((r) => `${r.num}. ${r.nombre.split(" ")[0]}`);
  const data = state.rubros.map((r) => r.periodo);

  if (rubrosChartInstance) {
    rubrosChartInstance.data.labels = labels;
    rubrosChartInstance.data.datasets[0].data = data;
    rubrosChartInstance.update();
    return;
  }

  rubrosChartInstance = new Chart(ctx, {
    type: "doughnut",
    data: {
      labels,
      datasets: [
        {
          data,
          backgroundColor: [
            "#1e3a8a", "#2563eb", "#0284c7", "#0d9488",
            "#16a34a", "#ca8a04", "#ea580c", "#7c3aed", "#64748b"
          ]
        }
      ]
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      plugins: {
        legend: {
          position: "bottom",
          labels: { boxWidth: 10, font: { size: 11 } }
        }
      }
    }
  });
}

/* ============================================================================
 * EVENTOS Y CONTROLES
 * ============================================================================ */
function bindEvents() {
  document.querySelectorAll(".tab-btn").forEach((btn) => {
    btn.addEventListener("click", () => {
      document.querySelectorAll(".tab-btn").forEach((b) => b.classList.remove("active"));
      btn.classList.add("active");
      const tab = btn.dataset.tab;
      document.querySelectorAll(".tab-section").forEach((sec) => {
        const show = tab === "all" || sec.dataset.section === tab;
        sec.classList.toggle("hidden", !show);
      });
    });
  });

  document.addEventListener("input", (e) => {
    const target = e.target;
    if (target.dataset.param) {
      const key = target.dataset.param;
      state.params[key] = target.type === "date" ? target.value : parseNumber(target.value, state.params[key]);
      renderAll();
    } else if (target.dataset.rubroIdx !== undefined) {
      const idx = parseInt(target.dataset.rubroIdx, 10);
      if (state.rubros[idx]) {
        state.rubros[idx].periodo = parseNumber(target.value, 0);
        renderAll();
      }
    } else if (target.dataset.dist) {
      state.distribucion[target.dataset.dist] = parseNumber(target.value, 0);
      renderAll();
    }
  });

  document.getElementById("chk-auto-imprevistos").addEventListener("change", (e) => {
    state.autoImprevistos = e.target.checked;
    renderAll();
  });

  document.getElementById("input-total-h82").addEventListener("input", (e) => {
    state.totalHojaH82 = parseNumber(e.target.value, 0);
    renderAll();
  });

  document.getElementById("input-ref-g23").addEventListener("input", (e) => {
    state.refProyeccionG23 = parseNumber(e.target.value, 0);
    renderAll();
  });

  document.getElementById("btn-reset").addEventListener("click", () => {
    state = structuredClone(DEFAULT_DATA);
    renderAll();
    showToast("Valores restablecidos al respaldo inicial.");
  });

  document.getElementById("btn-export-csv").addEventListener("click", () => {
    const lines = ["Rubro_N,Rubro,Presupuesto_Periodo_USD,Presupuesto_Diario_USD,Fuente"];
    state.rubros.forEach((r) => {
      lines.push(`${r.num},"${r.nombre.replace(/"/g, '""')}",${r.periodo.toFixed(2)},${r.diario.toFixed(3)},"${r.fuente.replace(/"/g, '""')}"`);
    });
    const blob = new Blob([lines.join("\n")], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "control_diario_rentabilidad_HAXCON-MSA-3-MO-EQ-26.csv";
    a.click();
    URL.revokeObjectURL(url);
    showToast("CSV exportado correctamente.");
  });

  const syncHandler = async () => {
    try {
      setSyncStatus("sync-local", "Sincronizando...");
      const matrix = await SheetConnector.readSheet();
      SheetConnector.applyMatrixToState(matrix);
      renderAll();
      setSyncStatus("sync-connected", "Conectado a Google Sheets");
      showToast("Datos cargados desde Google Sheets.");
    } catch (err) {
      setSyncStatus("sync-error", "Error de conexión");
      showToast(err.message);
    }
  };

  document.getElementById("btn-sync-now").addEventListener("click", syncHandler);
  document.getElementById("btn-test-read").addEventListener("click", syncHandler);

  document.getElementById("btn-push-write").addEventListener("click", async () => {
    try {
      const updates = [
        { a1: "B2", value: state.params.tarifaHora },
        { a1: "B3", value: state.params.equipos },
        { a1: "B4", value: state.params.horasDia },
        { a1: "B10", value: state.params.fechaCorte }
      ];
      await SheetConnector.writeUpdates(updates);
      showToast("Parámetros clave enviados a Google Sheets.");
    } catch (err) {
      showToast(err.message);
    }
  });

  document.getElementById("btn-copy-gs").addEventListener("click", async () => {
    const code = document.getElementById("apps-script-code").textContent;
    await navigator.clipboard.writeText(code);
    showToast("Código Google Apps Script copiado al portapapeles.");
  });

  document.getElementById("cfg-poll-sec").addEventListener("change", (e) => {
    clearInterval(pollingTimer);
    const sec = Math.max(0, parseInt(e.target.value, 10) || 0);
    if (sec > 0) {
      pollingTimer = setInterval(syncHandler, sec * 1000);
      showToast(`Sincronización automática cada ${sec}s activada.`);
    }
  });
}

/* ============================================================================
 * INICIALIZACIÓN
 * ============================================================================ */
document.addEventListener("DOMContentLoaded", () => {
  document.getElementById("cfg-sheet-id").value = GOOGLE_SHEET_CONFIG.sheetIdOrUrl;
  document.getElementById("cfg-sheet-name").value = GOOGLE_SHEET_CONFIG.sheetName;
  document.getElementById("cfg-webapp-url").value = GOOGLE_SHEET_CONFIG.webAppUrl;
  document.getElementById("cfg-poll-sec").value = GOOGLE_SHEET_CONFIG.pollingIntervalSeconds;

  bindEvents();
  renderAll();

  if (GOOGLE_SHEET_CONFIG.autoSyncOnLoad && (GOOGLE_SHEET_CONFIG.sheetIdOrUrl || GOOGLE_SHEET_CONFIG.webAppUrl)) {
    document.getElementById("btn-sync-now").click();
  }
});