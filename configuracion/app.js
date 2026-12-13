/**
 * Configuración de Google Sheets integrada en el código fuente.
 */
const GOOGLE_SHEET_CONFIG = {
  sheetIdOrUrl: "",
  sheetName: "02 - Parámetros",
  webAppUrl: "",
  autoReadOnLoad: false
};

/**
 * Estructura exacta de filas (1..34) y columnas (A..E) del sheet.
 * Los valores se dejan vacíos ("") para que los completes en la web o desde el sheet.
 */
function createEmptySheetStructure() {
  return [
    // Fila 1: Encabezado Bloque 1
    ["Dato", "Valor", "Estado", "Fuente u observación", ""],
    // Filas 2..14: Parámetros y Controles
    ["Tarifa por hora por equipo (USD)", "", "", "", ""],
    ["Equipos en servicio", "", "", "", ""],
    ["Horas facturables por equipo por día", "", "", "", ""],
    ["Tope de gastos (% de la facturación)", "", "", "", ""],
    ["Imprevistos (% sobre el gasto)", "", "", "", ""],
    ["Inicio del período", "", "", "", ""],
    ["Fin del período", "", "", "", ""],
    ["Días del período", "", "", "", ""],
    ["Fecha de corte (último día cargado en el registro)", "", "", "", ""],
    ["Días transcurridos al corte", "", "", "", ""],
    ["Días facturables proyectados (equivalentes a la flota completa)", "", "", "", ""],
    ["Control: filas de fecha en el registro diario", "", "", "", ""],
    ["Control: diferencia (debe dar 0)", "", "", "", ""],
    // Fila 15: Encabezado Bloque 2
    ["N°", "Rubro", "Presupuesto del período (USD)", "Presupuesto diario (USD)", "De dónde sale"],
    // Filas 16..24: Rubros 1..9
    ["1", "Personal operativo", "", "", ""],
    ["2", "Personal administrativo y de coordinación", "", "", ""],
    ["3", "Alojamiento y vivienda", "", "", ""],
    ["4", "Transporte y logística", "", "", ""],
    ["5", "Combustible gasoil de camiones", "", "", ""],
    ["6", "Mantenimiento y repuestos de camiones", "", "", ""],
    ["7", "Seguridad y EPP (SIAHO)", "", "", ""],
    ["8", "Gastos varios", "", "", ""],
    ["9", "Imprevistos", "", "", ""],
    // Filas 25..28: Totales y Referencias
    ["", "Total presupuesto del período", "", "", ""],
    ["", "Total de la hoja Presupuesto (celda H82)", "", "", ""],
    ["", "Control: diferencia (debe dar 0)", "", "", ""],
    ["", "Referencia: total de la Proyección de gastos del 07/11 (celda G23)", "", "", ""],
    // Fila 29: Encabezado Bloque 3
    ["Parte de la facturación", "%", "Estado", "Observación", ""],
    // Filas 30..34: Distribución y Control %
    ["Tope de gasto", "", "", "", ""],
    ["Compromiso (no negociable)", "", "", "", ""],
    ["Utilidad meta", "", "", "", ""],
    ["Total", "", "", "", ""],
    ["Control: 100 % − total (debe dar 0)", "", "", "", ""]
  ];
}

let sheetRows = createEmptySheetStructure();

function colLetter(index) {
  return String.fromCharCode(65 + index);
}

function extractSheetId(val) {
  if (!val) return "";
  const m = String(val).trim().match(/\/spreadsheets\/d\/([a-zA-Z0-9-_]+)/);
  return m ? m[1] : String(val).trim();
}

function showToast(msg) {
  const el = document.getElementById("toast");
  el.textContent = msg;
  el.classList.add("show");
  clearTimeout(showToast._timer);
  showToast._timer = setTimeout(() => el.classList.remove("show"), 2800);
}

function setBadge(type, text) {
  const badge = document.getElementById("conn-badge");
  badge.className = `badge badge-${type}`;
  badge.textContent = text;
}

function renderStructure() {
  const b1 = [];
  for (let r = 1; r <= 13; r++) {
    const rowNum = r + 1;
    b1.push(`
      <tr>
        <td class="cell-ref">A${rowNum}:D${rowNum}</td>
        <td><input class="cell-input" data-r="${r}" data-c="0" value="${escapeAttr(sheetRows[r][0])}" /></td>
        <td><input class="cell-input" data-r="${r}" data-c="1" value="${escapeAttr(sheetRows[r][1])}" /></td>
        <td><input class="cell-input" data-r="${r}" data-c="2" value="${escapeAttr(sheetRows[r][2])}" /></td>
        <td><input class="cell-input" data-r="${r}" data-c="3" value="${escapeAttr(sheetRows[r][3])}" /></td>
      </tr>
    `);
  }
  document.getElementById("tbody-block-1").innerHTML = b1.join("");

  const b2 = [];
  for (let r = 15; r <= 27; r++) {
    const rowNum = r + 1;
    b2.push(`
      <tr>
        <td class="cell-ref">A${rowNum}:E${rowNum}</td>
        <td><input class="cell-input" data-r="${r}" data-c="0" value="${escapeAttr(sheetRows[r][0])}" /></td>
        <td><input class="cell-input" data-r="${r}" data-c="1" value="${escapeAttr(sheetRows[r][1])}" /></td>
        <td><input class="cell-input" data-r="${r}" data-c="2" value="${escapeAttr(sheetRows[r][2])}" /></td>
        <td><input class="cell-input" data-r="${r}" data-c="3" value="${escapeAttr(sheetRows[r][3])}" /></td>
        <td><input class="cell-input" data-r="${r}" data-c="4" value="${escapeAttr(sheetRows[r][4])}" /></td>
      </tr>
    `);
  }
  document.getElementById("tbody-block-2").innerHTML = b2.join("");

  const b3 = [];
  for (let r = 29; r <= 33; r++) {
    const rowNum = r + 1;
    b3.push(`
      <tr>
        <td class="cell-ref">A${rowNum}:D${rowNum}</td>
        <td><input class="cell-input" data-r="${r}" data-c="0" value="${escapeAttr(sheetRows[r][0])}" /></td>
        <td><input class="cell-input" data-r="${r}" data-c="1" value="${escapeAttr(sheetRows[r][1])}" /></td>
        <td><input class="cell-input" data-r="${r}" data-c="2" value="${escapeAttr(sheetRows[r][2])}" /></td>
        <td><input class="cell-input" data-r="${r}" data-c="3" value="${escapeAttr(sheetRows[r][3])}" /></td>
      </tr>
    `);
  }
  document.getElementById("tbody-block-3").innerHTML = b3.join("");

  const sheetName = document.getElementById("cfg-sheet-name").value || GOOGLE_SHEET_CONFIG.sheetName;
  document.getElementById("sheet-meta-label").textContent = `Pestaña: ${sheetName} · Rango A1:E34`;
}

function escapeAttr(val) {
  return String(val ?? "").replace(/"/g, "&quot;");
}

async function readFromSheet() {
  const webAppUrl = document.getElementById("cfg-webapp-url").value.trim();
  const sheetName = document.getElementById("cfg-sheet-name").value.trim() || "02 - Parámetros";
  const sheetId = extractSheetId(document.getElementById("cfg-sheet-id").value);

  setBadge("idle", "Leyendo...");
  if (webAppUrl) {
    const res = await fetch(`${webAppUrl}${webAppUrl.includes("?") ? "&" : "?"}sheet=${encodeURIComponent(sheetName)}`);
    const data = await res.json();
    if (!data.ok || !Array.isArray(data.values)) throw new Error(data.error || "Respuesta inválida");
    mergeIncomingMatrix(data.values);
  } else if (sheetId) {
    const url = `https://docs.google.com/spreadsheets/d/${encodeURIComponent(sheetId)}/gviz/tq?tqx=out:json&sheet=${encodeURIComponent(sheetName)}`;
    const res = await fetch(url);
    const raw = await res.text();
    const json = JSON.parse(raw.replace(/^[^(]+\(/, "").replace(/\);?\s*$/, ""));
    const cols = json.table?.cols || [];
    const rows = (json.table?.rows || []).map((r) =>
      cols.map((_, i) => {
        const c = r.c && r.c[i];
        return c ? (c.f ?? c.v ?? "") : "";
      })
    );
    mergeIncomingMatrix(rows);
  } else {
    throw new Error("Ingresa un Spreadsheet ID o URL de Web App.");
  }

  renderStructure();
  setBadge("ok", "Conectado");
  showToast("Estructura sincronizada desde Google Sheets.");
}

function mergeIncomingMatrix(matrix) {
  for (let r = 0; r < sheetRows.length; r++) {
    const incomingRow = matrix[r] || [];
    for (let c = 0; c < 5; c++) {
      if (incomingRow[c] !== undefined && incomingRow[c] !== null) {
        sheetRows[r][c] = String(incomingRow[c]);
      }
    }
  }
}

async function writeToSheet() {
  const webAppUrl = document.getElementById("cfg-webapp-url").value.trim();
  const sheetName = document.getElementById("cfg-sheet-name").value.trim() || "02 - Parámetros";
  if (!webAppUrl) {
    throw new Error("Configura la URL de Web App de Google Apps Script para guardar.");
  }

  const updates = [];
  for (let r = 0; r < sheetRows.length; r++) {
    for (let c = 0; c < 5; c++) {
      updates.push({
        a1: `${colLetter(c)}${r + 1}`,
        value: sheetRows[r][c]
      });
    }
  }

  const res = await fetch(webAppUrl, {
    method: "POST",
    headers: { "Content-Type": "text/plain;charset=utf-8" },
    body: JSON.stringify({ sheet: sheetName, updates })
  });
  const data = await res.json();
  if (!data.ok) throw new Error(data.error || "No se pudo guardar en el sheet");

  setBadge("ok", "Guardado");
  showToast(`Se enviaron ${updates.length} celdas a ${sheetName}.`);
}

document.addEventListener("DOMContentLoaded", () => {
  document.getElementById("cfg-sheet-id").value = GOOGLE_SHEET_CONFIG.sheetIdOrUrl;
  document.getElementById("cfg-sheet-name").value = GOOGLE_SHEET_CONFIG.sheetName;
  document.getElementById("cfg-webapp-url").value = GOOGLE_SHEET_CONFIG.webAppUrl;

  renderStructure();

  document.addEventListener("input", (e) => {
    const el = e.target;
    if (el.dataset.r !== undefined && el.dataset.c !== undefined) {
      sheetRows[Number(el.dataset.r)][Number(el.dataset.c)] = el.value;
    }
  });

  document.getElementById("cfg-sheet-name").addEventListener("input", renderStructure);

  document.getElementById("btn-read-sheet").addEventListener("click", async () => {
    try {
      await readFromSheet();
    } catch (err) {
      setBadge("err", "Error");
      showToast(err.message);
    }
  });

  document.getElementById("btn-save-sheet").addEventListener("click", async () => {
    try {
      await writeToSheet();
    } catch (err) {
      setBadge("err", "Error");
      showToast(err.message);
    }
  });

  if (GOOGLE_SHEET_CONFIG.autoReadOnLoad && (GOOGLE_SHEET_CONFIG.sheetIdOrUrl || GOOGLE_SHEET_CONFIG.webAppUrl)) {
    document.getElementById("btn-read-sheet").click();
  }
});
