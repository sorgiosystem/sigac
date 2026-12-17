const SESSION_KEY = "usuario_sesion";
const URL_LOGIN = "https://sorgiosystem.github.io/sigac/inicio";

const ENLACES_MODULOS = Object.freeze({
  personal: {
    titulo: "Módulo de Gastos de Personal",
    descripcion:
      "Aquí puedes conectar el enlace directo a tu formulario o panel de Gasto de Personal.",
    url: "https://sorgiosystem.github.io/sigac/ejecucion/personal/index.html"
  },
  alojamiento: {
    titulo: "Módulo de Gasto de Alojamiento",
    descripcion:
      "Aquí puedes conectar el enlace directo a tu control de partidas presupuestarias, disponibilidad financiera y reportes de ejecución.",
    url: "https://sorgiosystem.github.io/sigac/presupuesto/index.html"
  },
  maquinaria: {
    titulo: "Módulo de Administración de Contratos — Acceso Operativo",
    descripcion:
      "Aquí puedes conectar el enlace directo al expediente de contratos, control de valuaciones, fianzas y vencimientos.",
    url: "https://github.com/sorgiosystem/sigac/tree/main/ticket"
  }


seguridad: {
    titulo: "Módulo de Administración de Contratos — Acceso Operativo",
    descripcion:
      "Aquí puedes conectar el enlace directo al expediente de contratos, control de valuaciones, fianzas y vencimientos.",
    url: ""
  }

gastos: {
    titulo: "Módulo de Administración de Contratos — Acceso Operativo",
    descripcion:
      "Aquí puedes conectar el enlace directo al expediente de contratos, control de valuaciones, fianzas y vencimientos.",
    url: ""
  }

hidratacion: {
    titulo: "Módulo de Administración de Contratos — Acceso Operativo",
    descripcion:
      "Aquí puedes conectar el enlace directo al expediente de contratos, control de valuaciones, fianzas y vencimientos.",
    url: ""
  }
});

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

function abrirModulo(clave) {
  const modulo = ENLACES_MODULOS[clave];
  if (!modulo) return;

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
}

function inicializarEventos() {
  document.querySelectorAll(".btn-module[data-module]").forEach((btn) => {
    btn.addEventListener("click", () => abrirModulo(btn.dataset.module));
  });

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
