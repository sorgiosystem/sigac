const SESSION_KEY = "usuario_sesion";
const URL_LOGIN = "https://sorgiosystem.github.io/sigac/inicio";

// URL de despliegue (/exec) de tu Apps Script unificado
const APPS_SCRIPT_URL = "https://script.google.com/macros/s/AKfycbxvfGRNe7R-TrOo-l5AXgFZJXc28n3WQHhMv0B6UlLdp83p4nUyTzSfqCgRItWTjQDG9Q/exec";

const ENLACES_MODULOS = Object.freeze({
  inicio: { url: "https://sorgiosystem.github.io/sigac/principal/index.html" },
  contrato: { url: "https://sorgiosystem.github.io/sigac/presupuesto/index.html" },
  gastos: { url: "https://sorgiosystem.github.io/sigac/ejecucion/relacion_diaria/index.html" },
  ticket: { url: "https://sorgiosystem.github.io/sigac/ejecucion/operaciones/ticket/index.html" },
  siaho: { url: "https://sorgiosystem.github.io/sigac/ejecucion/operaciones/siaho/index.html" },
  reportes: { url: "https://sorgiosystem.github.io/sigac/reporte/principal/index.html" },
  configuracion: { url: "https://sorgiosystem.github.io/sigac/presupuesto/index.html" }
});

let registrosContratos = [];
let totalTicketsGlobal = 0;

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

function normalizarClaveContrato(valor) {
  return String(valor || "")
    .trim()
    .toUpperCase()
    .replace(/\s+/g, " ");
}

function extraerFilasTickets(payload) {
  if (Array.isArray(payload)) return payload;
  if (!payload || typeof payload !== "object") return [];
  if (Array.isArray(payload.data)) return payload.data;
  if (Array.isArray(payload.records)) return payload.records;
  if (Array.isArray(payload.tickets)) return payload.tickets;
  if (Array.isArray(payload.rows)) return payload.rows;
  return [];
}

function obtenerContratoDeTicket(ticket) {
  if (!ticket || typeof ticket !== "object") return "";
  return (
    ticket.contrato ??
    ticket.numeroContrato ??
    ticket.codigoContrato ??
    ticket.codigoObra ??
    ticket.codigo_obra ??
    ticket.obra ??
    ticket.meta?.codigoObra ??
    ""
  );
}

function obtenerIdentificadorTicket(ticket, index) {
  const id =
    ticket?.folio ??
    ticket?.numeroTicket ??
    ticket?.ticket ??
    ticket?.codigo ??
    ticket?.id ??
    "";
  const limpio = String(id || "").trim();
  return limpio || `Ticket #${index + 1}`;
}

function normalizarTextoEstado(valor) {
  const limpio = String(valor || "").trim().replace(/\s+/g, " ");
  if (!limpio) return "";

  const lower = limpio.toLowerCase();
  const mapaEstados = {
    activo: "Activo",
    activa: "Activo",
    vigente: "Activo",
    "en ejecución": "En ejecución",
    "en ejecucion": "En ejecución",
    cerrado: "Cerrado",
    cerrada: "Cerrado",
    culminado: "Culminado",
    culminada: "Culminado",
    suspendido: "Suspendido",
    suspendida: "Suspendido",
    paralizado: "Paralizado",
    paralizada: "Paralizado"
  };

  if (mapaEstados[lower]) return mapaEstados[lower];
  return limpio.charAt(0).toUpperCase() + limpio.slice(1);
}

function inferirEstadoDesdePartidas(rec) {
  const partidas = Array.isArray(rec?.partidas) ? rec.partidas : [];
  if (!partidas.length) return "Sin estado";
  const hayEnEjecucion = partidas.some((p) => {
    const est = String(p?.estado || "").trim().toLowerCase();
    return (
      est === "activo" ||
      est === "en ejecución" ||
      est === "en ejecucion" ||
      est === "pendiente"
    );
  });
  return hayEnEjecucion ? "Activo" : "Cerrado";
}

function obtenerEstadoDesdeSheet(rec) {
  const meta = rec?.meta && typeof rec.meta === "object" ? rec.meta : {};

  // Prioridad 1: campo estado directo desde la hoja Presupuestos
  const rawEstado =
    meta.estado ??
    meta.Estado ??
    meta.estatus ??
    meta.Estatus ??
    meta.status ??
    meta.estado_contrato ??
    meta.estadoContrato ??
    rec?.estado ??
    rec?.Estado ??
    rec?.estatus ??
    rec?.status ??
    "";

  const normalizado = normalizarTextoEstado(rawEstado);
  if (normalizado) return normalizado;

  // Respaldo solo si la celda en Google Sheets viene vacía
  return inferirEstadoDesdePartidas(rec);
}

function mapearPresupuestosAContratos(records, ticketsRows) {
  const ticketsPorClave = new Map();

  (ticketsRows || []).forEach((t, idx) => {
    const clave = normalizarClaveContrato(obtenerContratoDeTicket(t));
    if (!clave) return;

    const lista = ticketsPorClave.get(clave) || [];
    lista.push({
      raw: t,
      etiqueta: obtenerIdentificadorTicket(t, idx)
    });
    ticketsPorClave.set(clave, lista);
  });

  return (records || []).map((rec) => {
    const meta = rec.meta || {};
    const codigo = String(meta.codigoObra || rec.id || "S/C").trim();
    const empresa = String(
      meta.empresaContratista || meta.enteContratante || "Sin empresa"
    ).trim();
    const montoContratado = Number(rec.grandTotal) || 0;

    const candidatosClave = [
      meta.codigoObra,
      meta.numeroContrato,
      rec.codigoContrato,
      rec.id,
      codigo
    ]
      .map(normalizarClaveContrato)
      .filter(Boolean);

    const vistos = new Set();
    const ticketsContrato = [];

    candidatosClave.forEach((clave) => {
      const encontrados = ticketsPorClave.get(clave) || [];
      encontrados.forEach((item) => {
        const huella = JSON.stringify(item.raw);
        if (!vistos.has(huella)) {
          vistos.add(huella);
          ticketsContrato.push(item);
        }
      });
    });

    return {
      codigo,
      empresa,
      objeto: String(meta.objetoObra || "").trim(),
      moneda: String(meta.moneda || "USD").trim(),
      estado: obtenerEstadoDesdeSheet(rec),
      montoContratado,
      ticketsCount: ticketsContrato.length,
      ticketsDetalle: ticketsContrato
    };
  });
}

function establecerEstadoSheet(texto, esError = false) {
  const el = document.getElementById("sheet-status");
  if (!el) return;
  el.textContent = texto;
  el.style.color = esError ? "#fca5a5" : "#ffffff";
}

function escaparHtml(valor) {
  return String(valor ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function actualizarResumenActividadOperativa(ticketsRows = []) {
  const tickets = Array.isArray(ticketsRows) ? ticketsRows : [];
  totalTicketsGlobal = tickets.length;

  const elTotal = document.getElementById("kpi-tickets-asociados");
  if (elTotal) elTotal.textContent = totalTicketsGlobal.toLocaleString("es-VE");
}

async function cargarContratosDesdeSheet() {
  if (!APPS_SCRIPT_URL.trim()) {
    registrosContratos = [];
    establecerEstadoSheet("Configura APPS_SCRIPT_URL");
    actualizarResumenActividadOperativa([]);
    poblarFiltroEmpresas();
    renderizarPortal();
    return;
  }

  establecerEstadoSheet("Consultando...");

  try {
    const [presRes, tickRes] = await Promise.allSettled([
      fetchJsonSeguro(construirUrlModulo("presupuestos", { action: "history" })),
      fetchJsonSeguro(construirUrlModulo("tickets"))
    ]);

    const records =
      presRes.status === "fulfilled" && Array.isArray(presRes.value?.records)
        ? presRes.value.records
        : [];
    const ticketsRows =
      tickRes.status === "fulfilled" ? extraerFilasTickets(tickRes.value) : [];

    actualizarResumenActividadOperativa(ticketsRows);

    if (presRes.status === "rejected") {
      throw new Error(presRes.reason?.message || "Error al leer presupuestos");
    }

    registrosContratos = mapearPresupuestosAContratos(records, ticketsRows);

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
  const mon = String(moneda || "USD").trim().toUpperCase();
  if (mon === "BS." || mon === "VES" || mon === "BS") {
    return `Bs. ${num.toLocaleString("es-VE", { maximumFractionDigits: 2 })}`;
  }
  return new Intl.NumberFormat("es-VE", {
    style: "currency",
    currency: "USD",
    maximumFractionDigits: 0
  }).format(num);
}

function formatearMontoConsolidado(registros) {
  if (!registros.length) return formatearMonto(0, "USD");

  const porMoneda = new Map();
  registros.forEach((r) => {
    const mon = String(r.moneda || "USD").trim().toUpperCase();
    const clave = mon === "BS." || mon === "VES" || mon === "BS" ? "VES" : "USD";
    porMoneda.set(clave, (porMoneda.get(clave) || 0) + (Number(r.montoContratado) || 0));
  });

  if (porMoneda.size === 1) {
    const [mon, total] = Array.from(porMoneda.entries())[0];
    return formatearMonto(total, mon);
  }

  return Array.from(porMoneda.entries())
    .map(([mon, total]) => formatearMonto(total, mon))
    .join(" / ");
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
  const ticketsFiltrados = filtrados.reduce((acc, r) => acc + (Number(r.ticketsCount) || 0), 0);

  const elActivos = document.getElementById("kpi-contratos-activos");
  const elEmpresas = document.getElementById("kpi-empresas-contratantes");
  const elMonto = document.getElementById("kpi-monto-contratado");
  const elTickets = document.getElementById("kpi-tickets-asociados");

  if (elActivos) elActivos.textContent = String(activos.length);
  if (elEmpresas) elEmpresas.textContent = String(empresasUnicas.size);
  if (elMonto) elMonto.textContent = formatearMontoConsolidado(filtrados);
  if (elTickets) {
    const hayFiltroActivo =
      (document.getElementById("filtro-empresa")?.value || "TODAS") !== "TODAS" ||
      Boolean(document.getElementById("filtro-buscar")?.value.trim());
    const valorTickets = hayFiltroActivo ? ticketsFiltrados : totalTicketsGlobal;
    elTickets.textContent = valorTickets.toLocaleString("es-VE");
  }

  const tbody = document.getElementById("contratos-tbody");
  if (!tbody) return;

  if (filtrados.length === 0) {
    tbody.innerHTML =
      '<tr><td colspan="4">No hay contratos para mostrar con los filtros actuales.</td></tr>';
    return;
  }

  tbody.innerHTML = filtrados
    .map(
      (r) => `
      <tr>
        <td>${escaparHtml(r.codigo)}</td>
        <td>${escaparHtml(r.empresa)}</td>
        <td>${escaparHtml(r.estado)}</td>
        <td>${formatearMonto(r.montoContratado, r.moneda)}</td>
      </tr>
    `
    )
    .join("");
}

/* ---------------- Navegación, Submenús y Eventos ---------------- */

function marcarModuloActivo(clave) {
  const items = document.querySelectorAll(
    ".sidebar-link[data-module], .sidebar-sublink[data-module]"
  );

  items.forEach((btn) => {
    const esActivo = btn.dataset.module === clave;
    btn.classList.toggle("active", esActivo);

    if (esActivo) {
      let dropdown = btn.parentElement?.closest(".sidebar-dropdown");
      while (dropdown) {
        dropdown.classList.add("is-open");
        const toggle = dropdown.querySelector(":scope > .sidebar-dropdown-toggle");
        if (toggle) toggle.setAttribute("aria-expanded", "true");
        dropdown = dropdown.parentElement?.closest(".sidebar-dropdown");
      }
    }
  });
}

function alternarSubmenu(botonToggle) {
  const dropdown = botonToggle.closest(".sidebar-dropdown");
  if (!dropdown) return;

  const abierto = dropdown.classList.toggle("is-open");
  botonToggle.setAttribute("aria-expanded", String(abierto));
}

function abrirModulo(clave) {
  const modulo = ENLACES_MODULOS[clave];
  if (!modulo) return;
  marcarModuloActivo(clave);

  const sidebar = document.getElementById("sidebar");
  const btnToggleSidebar = document.getElementById("btn-sidebar-toggle");
  if (sidebar) sidebar.classList.remove("is-open");
  if (btnToggleSidebar) btnToggleSidebar.setAttribute("aria-expanded", "false");

  if (modulo.url && /^https:\/\//i.test(modulo.url.trim())) {
    window.location.assign(modulo.url.trim());
  }
}

function inicializarEventos() {
  document.querySelectorAll("[data-submenu-toggle]").forEach((btn) => {
    btn.addEventListener("click", (e) => {
      e.preventDefault();
      e.stopPropagation();
      alternarSubmenu(btn);
    });
  });

  document.querySelectorAll("[data-module]").forEach((btn) => {
    btn.addEventListener("click", () => abrirModulo(btn.dataset.module));
  });

  const btnToggleSidebar = document.getElementById("btn-sidebar-toggle");
  const sidebar = document.getElementById("sidebar");
  if (btnToggleSidebar && sidebar) {
    btnToggleSidebar.addEventListener("click", () => {
      const abierto = sidebar.classList.toggle("is-open");
      btnToggleSidebar.setAttribute("aria-expanded", String(abierto));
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
}

document.addEventListener("DOMContentLoaded", () => {
  renderizarTopbar();
  inicializarEventos();
  cargarContratosDesdeSheet();
});
