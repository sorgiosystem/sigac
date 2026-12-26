const SESSION_KEY = "usuario_sesion";
const URL_LOGIN = "https://sorgiosystem.github.io/sigac/inicio";

const ENLACES_MODULOS = Object.freeze({
  inspeccion: {
    titulo: "Módulo de Contrataciones — Acceso Operativo",
    descripcion:
      "Aquí puedes conectar el enlace directo a tu formulario o panel de inspecciones técnicas, registro de actas y reportes de supervisión.",
    url: "https://sorgiosystem.github.io/sigac/presupuesto/index.html"
  },
  presupuesto: {
    titulo: "Módulo de Presupuesto — Acceso Operativo",
    descripcion:
      "Aquí puedes conectar el enlace directo a tu control de partidas presupuestarias, disponibilidad financiera y reportes de ejecución.",
    url: "https://sorgiosystem.github.io/sigac/ejecucion/index.html"
  },
  contratos: {
    titulo: "Módulo de Administración de Contratos — Acceso Operativo",
    descripcion:
      "Aquí puedes conectar el enlace directo al expediente de contratos, control de valuaciones, fianzas y vencimientos.",
    url: "https://sorgiosystem.github.io/sigac/reporte/index.html"
  }
});[cite: 1]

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
  if (sidebar) {
    sidebar.classList.remove("is-open");
  }

  if (modulo.url && /^https:\/\//i.test(modulo.url.trim())) {
    window.location.assign(modulo.url.trim());
    return;
  }

  const panel = document.getElementById("detail-panel");
  document.getElementById("detail-title").textContent = modulo.titulo;
  document.getElementById("detail-content").textContent = modulo.descripcion;
  panel.classList.add("active");
  panel.scrollIntoView({ behavior: "smooth", block: "nearest" });
}

function cerrarDetalle() {
  document.getElementById("detail-panel").classList.remove("active");
  marcarModuloActivo(null);
}

function inicializarEventos() {
  document
    .querySelectorAll(".btn-module[data-module], .sidebar-link[data-module]")
    .forEach((btn) => {
      btn.addEventListener("click", () => abrirModulo(btn.dataset.module));
    });

  const btnToggleSidebar = document.getElementById("btn-sidebar-toggle");
  const sidebar = document.getElementById("sidebar");
  if (btnToggleSidebar && sidebar) {
    btnToggleSidebar.addEventListener("click", () => {
      sidebar.classList.toggle("is-open");
    });
  }

  document
    .getElementById("btn-topbar-action")
    .addEventListener("click", cerrarSesionPortal);

  document
    .getElementById("btn-close-detail")
    .addEventListener("click", cerrarDetalle);
}

document.addEventListener("DOMContentLoaded", () => {
  renderizarTopbar();
  inicializarEventos();
});
