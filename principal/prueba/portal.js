const SESSION_KEY = "usuario_sesion";
const URL_LOGIN = "https://sorgiosystem.github.io/sigac/inicio";

// Coloca aquí la URL de despliegue (/exec) de tu Apps Script unificado
const APPS_SCRIPT_URL = "https://script.google.com/macros/s/AKfycbxvfGRNe7R-TrOo-l5AXgFZJXc28n3WQHhMv0B6UlLdp83p4nUyTzSfqCgRItWTjQDG9Q/exec";

const ENLACES_MODULOS = Object.freeze({
  inspeccion: {
    url: "https://sorgiosystem.github.io/sigac/presupuesto/index.html"
  },
  presupuesto: {
    url: "https://sorgiosystem.github.io/sigac/ejecucion/index.html"
  },
  contratos: {
    url: "https://sorgiosystem.github.io/sigac/reporte/index.html"
  }
});

let registrosContratos = [];

const estadoActividadOperativa = {
  tab: "tickets",
  tickets: [],
  reportes: []
};

/* ---------------- Sesión (solo sessionStorage) ---------------- */

function leerSessionStorage() {
  try {
    const raw = sessionStorage.getItem(SESSION_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== "object") return null;

    return {
      nombre: String(parsed.nombre || "Usuario").trim(),
      rol: String(parsed.rol || "usuario").trim()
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
  if (!window.history || typeof window.history.replaceState !== "function") return;
  const cleanUrl = `${window.location.pathname}${window.location.hash}`;
  window.history.replaceState({}, document.title, cleanUrl);
}

function obtenerUsuarioSesion() {
  const params = new URLSearchParams(window.location.search);
  const nombreUrl = params.get("nombre");
  const rolUrl = params.get("rol");

  if (nombreUrl !== null || rolUrl !== null) {
    const datosUrl = {
      nombre: String(nombreUrl || "Usuario").trim() || "Usuario",
      rol: String(rolUrl || "usuario").trim() || "usuario"
    };
    guardarSessionStorage(datosUrl);
    limpiarQueryUrl();
    return datosUrl;
  }

  return leerSessionStorage();
}

function renderizarTopbar() {
  const usuario = obtenerUsuarioSesion();
  const elNombre = document.getElementById("topbar-nombre");
  const elRol = document.getElementById("topbar-rol");
  const btnAccion = document.getElementById("btn-topbar-action");

  if (!elNombre || !elRol || !btnAccion) return;

  if (!usuario) {
    elRol.textContent = "SIN SESIÓN";
    elNombre.textContent = "Usuario no identificado";
    btnAccion.textContent = "Iniciar Sesión";
    return;
  }

  elRol.textContent = usuario.rol.toUpperCase();
  elNombre.textContent = usuario.nombre;
  btnAccion.textContent = "Cerrar Sesión";
}

function cerrarSesionPortal() {
  try {
    sessionStorage.removeItem(SESSION_KEY);
  } catch (_) {}

  if (URL_LOGIN) {
    window.location.assign(URL_LOGIN);
  } else {
    renderizarTopbar();
  }
}

/* ---------------- Conexión Google Sheets (Apps Script) ---------------- */

function construirUrlModulo(modulo, extraParams = {}) {
  const base = (APPS_SCRIPT_URL || "").trim();
  if (!base) return "";
  const url = new URL(base);
  url.searchParams.set("modulo", modulo);
  Object.entries(extraParams).forEach(([k, v]) => url.searchParams.set(k, v));
  url.searchParams.set("_ts", String(Date.now()));
  return url.toString();
}

async function fetchJsonSeguro(url) {
  const resp = await fetch(url, { cache: "no-store" });
  if (!resp.ok) throw new Error(`HTTP ${resp.status}`);
  return resp.json();
}

function inferirEstadoPresupuesto(rec) {
  const partidas = Array.isArray(rec.partidas) ? rec.partidas : [];
  if (!partidas.length) return "Activo";
  const hayEnEjecucion = partidas.some((p) => {
    const est = String(p.estado || "").toLowerCase();
    return est === "activo" || est === "en ejecución" || est === "en ejecucion" || est === "pendiente";
  });
  return hayEnEjecucion ? "Activo" : "Cerrado";
}

function mapearPresupuestosAContratos(records, ticketsRows, reportesRows) {
  const ejecucionPorCodigo = new Map();

  (ticketsRows || []).forEach((t) => {
    const cod = String(t.contrato || "").trim();
    if (!cod) return;
    const prev = ejecucionPorCodigo.get(cod) || { tickets: 0, horas: 0 };
    prev.tickets += 1;
    prev.horas += Number(t.totalHoras) || 0;
    ejecucionPorCodigo.set(cod, prev);
  });

  (reportesRows || []).forEach((r) => {
    const cod = String(r.numeroContrato || "").trim();
    if (!cod) return;
    const prev = ejecucionPorCodigo.get(cod) || { tickets: 0, horas: 0 };
    prev.horas += Number(r.totalHoras) || 0;
    ejecucionPorCodigo.set(cod, prev);
  });

  return (records || []).map((rec) => {
    const meta = rec.meta || {};
    const codigo = String(meta.codigoObra || rec.id || "S/C").trim();
    const empresa = String(
      meta.empresaContratista || meta.enteContratante || "Sin empresa"
    ).trim();
    const montoContratado = Number(rec.grandTotal) || 0;
    const execInfo = ejecucionPorCodigo.get(codigo) || { tickets: 0, horas: 0 };

    return {
      codigo,
      empresa,
      objeto: String(meta.objetoObra || "").trim(),
      moneda: String(meta.moneda || "USD").trim(),
      estado: inferirEstadoPresupuesto(rec),
      montoContratado,
      ticketsCount: execInfo.tickets,
      horasReportadas: execInfo.horas
    };
  });
}

function establecerEstadoSheet(texto, esError = false) {
  const el = document.getElementById("sheet-status");
  if (!el) return;
  el.textContent = texto;
  el.style.color = esError ? "#fca5a5" : "#ffffff";
}

function escaparHtmlActividad(valor) {
  return String(valor ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function renderizarTablaActividadOperativa() {
  const thead = document.getElementById("actividad-thead");
  const tbody = document.getElementById("actividad-tbody");
  const tabTickets = document.getElementById("tab-tickets");
  const tabReportes = document.getElementById("tab-reportes");
  if (!thead || !tbody) return;

  const esTickets = estadoActividadOperativa.tab === "tickets";
  if (tabTickets) tabTickets.classList.toggle("active", esTickets);
  if (tabReportes) tabReportes.classList.toggle("active", !esTickets);

  if (esTickets) {
    thead.innerHTML = `
      <tr>
        <th>N° Control</th>
        <th>Fecha</th>
        <th>Contrato / ODS</th>
        <th>Contratante</th>
        <th>Horas / Viajes</th>
        <th>Equipo / Fluidos</th>
      </tr>
    `;

    const lista = estadoActividadOperativa.tickets;
    if (!lista.length) {
      tbody.innerHTML = '<tr><td colspan="6">No hay tickets registrados en la hoja Tickets.</td></tr>';
      return;
    }

    tbody.innerHTML = lista.map((t) => {
      const fluidos = Array.isArray(t.fluidos) ? t.fluidos.join(", ") : (t.fluidos || "");
      const detalle = [t.codigoEquipo, t.placaVacuum, fluidos].filter(Boolean).join(" · ");
      return `
        <tr>
          <td><strong>${escaparHtmlActividad(t.numeroControl || t.id || "-")}</strong></td>
          <td>${escaparHtmlActividad(t.fecha || "-")}</td>
          <td>${escaparHtmlActividad(t.contrato || "-")} / ${escaparHtmlActividad(t.ods || "-")}</td>
          <td>${escaparHtmlActividad(t.contratante || "-")}</td>
          <td>${escaparHtmlActividad(Number(t.totalHoras) || 0)} h · ${escaparHtmlActividad(Number(t.cantViajes) || 0)} viajes</td>
          <td>${escaparHtmlActividad(detalle || "-")}</td>
        </tr>
      `;
    }).join("");
  } else {
    thead.innerHTML = `
      <tr>
        <th>N° Control</th>
        <th>Fecha</th>
        <th>Contrato / ODS</th>
        <th>Empresa</th>
        <th>Horas / Viajes</th>
        <th>SIAHO / Novedad</th>
      </tr>
    `;

    const lista = estadoActividadOperativa.reportes;
    if (!lista.length) {
      tbody.innerHTML = '<tr><td colspan="6">No hay reportes registrados en la hoja Reportes.</td></tr>';
      return;
    }

    tbody.innerHTML = lista.map((r) => {
      const fecha = r.fechaInicio || r.timestamp || "-";
      const detalle = [
        r.charlaSiaho ? `SIAHO: ${r.charlaSiaho}` : "",
        r.incidenteSiaho ? `Inc: ${r.incidenteSiaho}` : "",
        r.novedadParada || ""
      ].filter(Boolean).join(" · ");
      return `
        <tr>
          <td><strong>${escaparHtmlActividad(r.numeroControl || "-")}</strong></td>
          <td>${escaparHtmlActividad(fecha)}</td>
          <td>${escaparHtmlActividad(r.numeroContrato || "-")} / ${escaparHtmlActividad(r.numeroODS || "-")}</td>
          <td>${escaparHtmlActividad(r.empresaContratante || "-")}</td>
          <td>${escaparHtmlActividad(Number(r.totalHoras) || 0)} h · ${escaparHtmlActividad(Number(r.numViajes) || 0)} viajes</td>
          <td>${escaparHtmlActividad(detalle || "-")}</td>
        </tr>
      `;
    }).join("");
  }
}

function actualizarResumenActividadOperativa(ticketsRows, reportesRows) {
  estadoActividadOperativa.tickets = Array.isArray(ticketsRows) ? ticketsRows : [];
  estadoActividadOperativa.reportes = Array.isArray(reportesRows) ? reportesRows : [];

  const horasTickets = estadoActividadOperativa.tickets.reduce((s, t) => s + (Number(t.totalHoras) || 0), 0);
  const horasReportes = estadoActividadOperativa.reportes.reduce((s, r) => s + (Number(r.totalHoras) || 0), 0);
  const viajesTickets = estadoActividadOperativa.tickets.reduce((s, t) => s + (Number(t.cantViajes) || 0), 0);
  const viajesReportes = estadoActividadOperativa.reportes.reduce((s, r) => s + (Number(r.numViajes) || 0), 0);

  const totalRegistros = estadoActividadOperativa.tickets.length + estadoActividadOperativa.reportes.length;
  const totalHoras = horasTickets + horasReportes;
  const totalViajes = viajesTickets + viajesReportes;

  const elTotal = document.getElementById("kpi-tickets-asociados");
  const elSub = document.getElementById("kpi-actividad-sub");
  const elDetalle = document.getElementById("kpi-actividad-detalle");
  const elCountTickets = document.getElementById("count-tickets");
  const elCountReportes = document.getElementById("count-reportes");
  const elResumen = document.getElementById("actividad-resumen-texto");

  if (elTotal) elTotal.textContent = totalRegistros.toLocaleString("es-VE");
  if (elSub) {
    elSub.textContent = `${estadoActividadOperativa.tickets.length} tickets · ${estadoActividadOperativa.reportes.length} reportes`;
  }
  if (elDetalle) {
    elDetalle.textContent = `${totalHoras.toLocaleString("es-VE")} h · ${totalViajes.toLocaleString("es-VE")} viajes`;
  }
  if (elCountTickets) elCountTickets.textContent = String(estadoActividadOperativa.tickets.length);
  if (elCountReportes) elCountReportes.textContent = String(estadoActividadOperativa.reportes.length);
  if (elResumen) {
    elResumen.textContent = `Total acumulado: ${totalHoras.toLocaleString("es-VE")} horas y ${totalViajes.toLocaleString("es-VE")} viajes entre Tickets y Reportes.`;
  }

  renderizarTablaActividadOperativa();
}

async function cargarContratosDesdeSheet() {
  if (!APPS_SCRIPT_URL.trim()) {
    registrosContratos = [];
    establecerEstadoSheet("Configura APPS_SCRIPT_URL");
    actualizarResumenActividadOperativa([], []);
    poblarFiltroEmpresas();
    renderizarPortal();
    return;
  }

  establecerEstadoSheet("Consultando...");

  try {
    const [presRes, tickRes, repRes] = await Promise.allSettled([
      fetchJsonSeguro(construirUrlModulo("presupuestos", { action: "history" })),
      fetchJsonSeguro(construirUrlModulo("tickets")),
      fetchJsonSeguro(construirUrlModulo("reportes"))
    ]);

    const records =
      presRes.status === "fulfilled" && Array.isArray(presRes.value?.records)
        ? presRes.value.records
        : [];
    const ticketsRows =
      tickRes.status === "fulfilled" && Array.isArray(tickRes.value?.data)
        ? tickRes.value.data
        : [];
    const reportesRows =
      repRes.status === "fulfilled" && Array.isArray(repRes.value?.tickets)
        ? repRes.value.tickets
        : [];

    actualizarResumenActividadOperativa(ticketsRows, reportesRows);

    if (presRes.status === "rejected") {
      throw new Error(presRes.reason?.message || "Error al leer presupuestos");
    }

    registrosContratos = mapearPresupuestosAContratos(records, ticketsRows, reportesRows);

    const hora = new Date().toLocaleTimeString("es-VE", {
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit"
    });
    establecerEstadoSheet(`En línea • ${hora}`);
  } catch (err) {
    registrosContratos = [];
    establecerEstadoSheet(`Error: ${err.message}`, true);
  }

  poblarFiltroEmpresas();
  renderizarPortal();
}

/* ---------------- KPIs, Filtros y Tabla ---------------- */

function formatearMonto(valor, moneda = "USD") {
  const num = Number(valor) || 0;
  if (moneda === "Bs." || moneda === "VES" || moneda === "Bs") {
    return `Bs. ${num.toLocaleString("es-VE", { maximumFractionDigits: 2 })}`;
  }
  return new Intl.NumberFormat("es-VE", {
    style: "currency",
    currency: "USD",
    maximumFractionDigits: 0
  }).format(num);
}

function obtenerRegistrosFiltrados() {
  const selectEmpresa = document.getElementById("filtro-empresa");
  const inputBuscar = document.getElementById("filtro-buscar");

  const empresaSel = selectEmpresa ? selectEmpresa.value : "TODAS";
  const texto = inputBuscar ? inputBuscar.value.trim().toLowerCase() : "";

  return registrosContratos.filter((r) => {
    const coincideEmpresa = empresaSel === "TODAS" || r.empresa === empresaSel;
    const coincideTexto =
      !texto ||
      r.codigo.toLowerCase().includes(texto) ||
      r.empresa.toLowerCase().includes(texto) ||
      r.objeto.toLowerCase().includes(texto) ||
      r.estado.toLowerCase().includes(texto);
    return coincideEmpresa && coincideTexto;
  });
}

function poblarFiltroEmpresas() {
  const select = document.getElementById("filtro-empresa");
  if (!select) return;

  const valorActual = select.value || "TODAS";
  const empresas = Array.from(
    new Set(registrosContratos.map((r) => r.empresa).filter(Boolean))
  ).sort((a, b) => a.localeCompare(b, "es"));

  select.innerHTML = '<option value="TODAS">Todas las empresas</option>';
  empresas.forEach((emp) => {
    const opt = document.createElement("option");
    opt.value = emp;
    opt.textContent = emp;
    select.appendChild(opt);
  });

  if (empresas.includes(valorActual)) {
    select.value = valorActual;
  }
}

function renderizarPortal() {
  const filtrados = obtenerRegistrosFiltrados();

  const activos = filtrados.filter((r) => r.estado.toLowerCase() === "activo");
  const empresasUnicas = new Set(filtrados.map((r) => r.empresa).filter(Boolean));
  const montoTotal = filtrados.reduce((acc, r) => acc + r.montoContratado, 0);

  const elActivos = document.getElementById("kpi-contratos-activos");
  const elEmpresas = document.getElementById("kpi-empresas-contratantes");
  const elMonto = document.getElementById("kpi-monto-contratado");

  if (elActivos) elActivos.textContent = String(activos.length);
  if (elEmpresas) elEmpresas.textContent = String(empresasUnicas.size);
  if (elMonto) elMonto.textContent = formatearMonto(montoTotal, filtrados[0]?.moneda);

  const tbody = document.getElementById("contratos-tbody");
  if (!tbody) return;

  if (filtrados.length === 0) {
    tbody.innerHTML =
      '<tr><td colspan="5">No hay contratos para mostrar con los filtros actuales.</td></tr>';
    return;
  }

  tbody.innerHTML = filtrados
    .map(
      (r) => `
      <tr>
        <td>${escaparHtmlActividad(r.codigo)}</td>
        <td>${escaparHtmlActividad(r.empresa)}</td>
        <td>${escaparHtmlActividad(r.estado)}</td>
        <td>${formatearMonto(r.montoContratado, r.moneda)}</td>
        <td>${r.ticketsCount} tickets / ${r.horasReportadas} h</td>
      </tr>
    `
    )
    .join("");
}

/* ---------------- Navegación y Eventos ---------------- */

function marcarModuloActivo(clave) {
  document.querySelectorAll(".sidebar-link[data-module]").forEach((btn) => {
    btn.classList.toggle("active", btn.dataset.module === clave);
  });
}

function abrirModulo(clave) {
  const modulo = ENLACES_MODULOS[clave];
  if (!modulo) return;
  marcarModuloActivo(clave);

  const sidebar = document.getElementById("sidebar");
  if (sidebar) sidebar.classList.remove("is-open");

  if (modulo.url && /^https:\/\//i.test(modulo.url.trim())) {
    window.location.assign(modulo.url.trim());
  }
}

function inicializarEventos() {
  document.querySelectorAll("[data-module]").forEach((btn) => {
    btn.addEventListener("click", () => abrirModulo(btn.dataset.module));
  });

  const btnToggleSidebar = document.getElementById("btn-sidebar-toggle");
  const sidebar = document.getElementById("sidebar");
  if (btnToggleSidebar && sidebar) {
    btnToggleSidebar.addEventListener("click", () => {
      sidebar.classList.toggle("is-open");
    });
  }

  const btnLogout = document.getElementById("btn-topbar-action");
  if (btnLogout) btnLogout.addEventListener("click", cerrarSesionPortal);

  const btnRefresh = document.getElementById("btn-refresh-sheet");
  if (btnRefresh) {
    btnRefresh.addEventListener("click", () => cargarContratosDesdeSheet());
  }

  const selectEmpresa = document.getElementById("filtro-empresa");
  if (selectEmpresa) selectEmpresa.addEventListener("change", renderizarPortal);

  const inputBuscar = document.getElementById("filtro-buscar");
  if (inputBuscar) inputBuscar.addEventListener("input", renderizarPortal);

  const cardActividad = document.getElementById("kpi-actividad-card");
  const panelActividad = document.getElementById("actividad-operativa-panel");
  if (cardActividad) cardActividad.classList.add("kpi-card--clickable");
  if (cardActividad && panelActividad) {
    cardActividad.addEventListener("click", () => {
      panelActividad.scrollIntoView({ behavior: "smooth" });
    });
  }

  const tabTickets = document.getElementById("tab-tickets");
  if (tabTickets) {
    tabTickets.addEventListener("click", () => {
      estadoActividadOperativa.tab = "tickets";
      renderizarTablaActividadOperativa();
    });
  }

  const tabReportes = document.getElementById("tab-reportes");
  if (tabReportes) {
    tabReportes.addEventListener("click", () => {
      estadoActividadOperativa.tab = "reportes";
      renderizarTablaActividadOperativa();
    });
  }
}

document.addEventListener("DOMContentLoaded", () => {
  renderizarTopbar();
  inicializarEventos();
  cargarContratosDesdeSheet();
});
