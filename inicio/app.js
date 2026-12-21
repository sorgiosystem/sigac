const SCRIPT_URL = "https://script.google.com/macros/s/AKfycbxvfGRNe7R-TrOo-l5AXgFZJXc28n3WQHhMv0B6UlLdp83p4nUyTzSfqCgRItWTjQDG9Q/exec";
const RUTAS_POR_ROL = {
  administrador: "https://sorgiosystem.github.io/sigac/principal/index.html",
  usuario: "https://sites.google.com/view/sorgiosystem-siac/inicio",
  default: ""
};

let codigoCaptchaActual = "";

function activarConEnter(event, elemento) {
  if (event.key === "Enter" || event.key === " ") elemento.click();
}

function obtenerUrlPorRol(rol) {
  const clave = String(rol || "").trim().toLowerCase();
  return RUTAS_POR_ROL[clave] || RUTAS_POR_ROL.default;
}

function generarCaptcha() {
  const chars = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  let resultado = "";
  const valores = new Uint32Array(5);
  if (window.crypto && window.crypto.getRandomValues) {
    window.crypto.getRandomValues(valores);
    for (let i = 0; i < valores.length; i++) resultado += chars[valores[i] % chars.length];
  } else {
    for (let i = 0; i < 5; i++) resultado += chars[Math.floor(Math.random() * chars.length)];
  }
  codigoCaptchaActual = resultado;
  document.getElementById("captcha-display").textContent = resultado;
}

function mostrarAlerta(mensaje, tipo) {
  const box = document.getElementById("alert-box");
  box.textContent = String(mensaje || "Ocurrió un error.");
  box.className = "alert " + (tipo === "error" ? "alert-error" : "alert-success");
  box.style.display = "block";
}

function ocultarAlerta() {
  document.getElementById("alert-box").style.display = "none";
}

function cambiarVista(vistaId, subtitulo) {
  ocultarAlerta();
  const vista = document.getElementById(vistaId);
  if (!vista) return;
  document.querySelectorAll(".view-section").forEach(el => el.classList.remove("active"));
  vista.classList.add("active");
  document.getElementById("header-subtitle").textContent = subtitulo;
  if (vistaId === "login-view") generarCaptcha();
}

function guardarSesionUsuario(usuario) {
  try {
    sessionStorage.setItem("usuario_sesion", JSON.stringify(usuario));
  } catch (_) {}
}

function construirUrlConUsuario(destino, usuario) {
  try {
    const url = new URL(destino, window.location.href);
    const id = usuario.cedula || usuario.usuario || "";
    if (usuario.nombre) url.searchParams.set("nombre", String(usuario.nombre));
    if (id) url.searchParams.set("cedula", String(id));
    if (usuario.rol) url.searchParams.set("rol", String(usuario.rol));
    return url.toString();
  } catch (_) {
    return destino;
  }
}

function navegarDestino(destino) {
  if (!/^https:\/\//i.test(destino)) return;
  try {
    if (window.top && window.top !== window.self) window.top.location.assign(destino);
    else window.location.assign(destino);
  } catch (_) {
    window.location.assign(destino);
  }
}

function redirigirPorRol(usuario) {
  if (!usuario || typeof usuario !== "object") {
    mostrarAlerta("Respuesta de usuario inválida.", "error");
    return;
  }
  guardarSesionUsuario(usuario);

  const destino = obtenerUrlPorRol(usuario.rol);
  if (destino) {
    const destinoFinal = construirUrlConUsuario(destino, usuario);
    mostrarAlerta("Acceso autorizado. Redirigiendo...", "success");
    setTimeout(() => navegarDestino(destinoFinal), 250);
  } else {
    mostrarDashboard(usuario);
  }
}

async function enviarPeticion(payload, boton, textoOriginal, onSuccess) {
  boton.disabled = true;
  boton.textContent = "PROCESANDO...";
  ocultarAlerta();

  try {
    const bodyConModulo = Object.assign({ modulo: "portal" }, payload);
    const response = await fetch(SCRIPT_URL, {
      method: "POST",
      headers: { "Content-Type": "text/plain;charset=utf-8" },
      body: JSON.stringify(bodyConModulo)
    });

    if (!response.ok) throw new Error("HTTP " + response.status);
    const texto = await response.text();
    let data;
    try { data = JSON.parse(texto); }
    catch (_) { throw new Error("Respuesta no JSON del servidor"); }
    onSuccess(data);
  } catch (error) {
    mostrarAlerta("Error de conexión con el servidor.", "error");
    console.error(error);
  } finally {
    boton.disabled = false;
    boton.textContent = textoOriginal;
  }
}

function obtenerCedula(prefixId, cedulaId) {
  const nacionalidad = document.getElementById(prefixId).value;
  const cedula = document.getElementById(cedulaId).value.trim().replace(/\D/g, "");
  if (cedula.length < 5 || cedula.length > 9) return null;
  return nacionalidad + cedula;
}

document.getElementById("login-form").addEventListener("submit", function(event) {
  event.preventDefault();
  const captcha = document.getElementById("captcha-input");
  if (captcha.value.trim().toUpperCase() !== codigoCaptchaActual) {
    mostrarAlerta("El código de seguridad no coincide.", "error");
    generarCaptcha();
    captcha.value = "";
    captcha.focus();
    return;
  }

  const usuario = obtenerCedula("login-nac", "login-cedula");
  if (!usuario) {
    mostrarAlerta("Ingrese una cédula válida.", "error");
    return;
  }

  const contrasena = document.getElementById("login-pass").value;
  enviarPeticion({ accion: "login", usuario, contrasena }, document.getElementById("btn-login"), "ENTRAR", function(data) {
    if (data && data.status === "success" && data.usuario) {
      redirigirPorRol(data.usuario);
    } else {
      mostrarAlerta(data && data.mensaje ? data.mensaje : "No fue posible iniciar sesión.", "error");
      generarCaptcha();
      captcha.value = "";
    }
  });
});

document.getElementById("registro-form").addEventListener("submit", function(event) {
  event.preventDefault();
  const usuario = obtenerCedula("reg-nac", "reg-cedula");
  if (!usuario) {
    mostrarAlerta("Ingrese una cédula válida.", "error");
    return;
  }

  const nombre = document.getElementById("reg-nombre").value.trim();
  const contrasena = document.getElementById("reg-pass").value;
  const claveSecreta = document.getElementById("reg-secreta").value.trim();

  if (!nombre || !contrasena || !claveSecreta) {
    mostrarAlerta("Complete todos los campos.", "error");
    return;
  }

  enviarPeticion({ accion: "registro", usuario, nombre, contrasena, claveSecreta }, document.getElementById("btn-registro"), "COMPLETAR REGISTRO", function(data) {
    if (data && data.status === "success") {
      event.target.reset();
      cambiarVista("login-view", "Autenticación de Usuario");
      mostrarAlerta(data.mensaje || "Registro completado.", "success");
    } else {
      mostrarAlerta(data && data.mensaje ? data.mensaje : "No fue posible completar el registro.", "error");
    }
  });
});

document.getElementById("recuperar-form").addEventListener("submit", function(event) {
  event.preventDefault();
  const usuario = obtenerCedula("rec-nac", "rec-cedula");
  if (!usuario) {
    mostrarAlerta("Ingrese una cédula válida.", "error");
    return;
  }

  const claveSecreta = document.getElementById("rec-secreta").value.trim();
  const nuevaContrasena = document.getElementById("rec-nueva-pass").value;

  enviarPeticion({ accion: "recuperar", usuario, claveSecreta, nuevaContrasena }, document.getElementById("btn-recuperar"), "RESTABLECER CONTRASEÑA", function(data) {
    if (data && data.status === "success") {
      event.target.reset();
      cambiarVista("login-view", "Autenticación de Usuario");
      mostrarAlerta(data.mensaje || "Contraseña restablecida.", "success");
    } else {
      mostrarAlerta(data && data.mensaje ? data.mensaje : "No fue posible restablecer la contraseña.", "error");
    }
  });
});

function mostrarDashboard(usuario) {
  cambiarVista("dashboard-view", "Panel de Usuario");
  document.getElementById("user-name").textContent = String(usuario.nombre || "Usuario");
  document.getElementById("user-id").textContent = "Identificación: " + String(usuario.cedula || usuario.usuario || "No disponible");
  document.getElementById("user-rol").textContent = String(usuario.rol || "usuario").toUpperCase();
}

function cerrarSesion() {
  try {
    sessionStorage.removeItem("usuario_sesion");
  } catch (_) {}
  document.getElementById("login-form").reset();
  cambiarVista("login-view", "Autenticación de Usuario");
}

document.addEventListener("DOMContentLoaded", generarCaptcha);
