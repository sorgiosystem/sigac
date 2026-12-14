const SHEET_NAME = 'Presupuestos_SIGAC';

function getOrCreateSheet_() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  let sheet = ss.getSheetByName(SHEET_NAME);
  if (!sheet) {
    sheet = ss.insertSheet(SHEET_NAME);
    sheet.appendRow([
      'Codigo_Obra',
      'Fecha_Registro',
      'Empresa_Contratista',
      'Monto_Total',
      'Payload_JSON'
    ]);
  }
  return sheet;
}

function jsonResponse_(obj) {
  return ContentService
    .createTextOutput(JSON.stringify(obj))
    .setMimeType(ContentService.MimeType.JSON);
}

function doGet(e) {
  try {
    const action = (e && e.parameter && e.parameter.action) || 'getHistory';
    if (action === 'getHistory') {
      const sheet = getOrCreateSheet_();
      const lastRow = sheet.getLastRow();
      if (lastRow < 2) {
        return jsonResponse_({ ok: true, data: [] });
      }

      const values = sheet.getRange(2, 5, lastRow - 1, 1).getValues();
      const records = [];

      for (let i = 0; i < values.length; i++) {
        const raw = values[i][0];
        if (!raw) continue;
        try {
          records.push(JSON.parse(raw));
        } catch (parseErr) {
          // Ignora filas corruptas si las hubiera
        }
      }

      return jsonResponse_({ ok: true, data: records.reverse() });
    }

    return jsonResponse_({ ok: false, error: 'Acción GET no soportada' });
  } catch (err) {
    return jsonResponse_({ ok: false, error: err.message });
  }
}

function doPost(e) {
  try {
    const body = JSON.parse((e && e.postData && e.postData.contents) || '{}');
    const action = body.action;
    const sheet = getOrCreateSheet_();

    if (action === 'save' && body.record) {
      const record = body.record;
      const codigo = String(record.id || (record.meta && record.meta.codigoObra) || '').trim();
      if (!codigo) {
        return jsonResponse_({ ok: false, error: 'Falta el código de obra' });
      }

      const lastRow = sheet.getLastRow();
      let existingRow = -1;

      if (lastRow >= 2) {
        const codes = sheet.getRange(2, 1, lastRow - 1, 1).getValues();
        for (let i = 0; i < codes.length; i++) {
          if (String(codes[i][0]).trim() === codigo) {
            existingRow = i + 2;
            break;
          }
        }
      }

      const rowData = [
        codigo,
        record.savedAt || new Date().toISOString(),
        (record.meta && record.meta.empresaContratista) || '',
        Number(record.grandTotal || 0),
        JSON.stringify(record)
      ];

      if (existingRow > 0) {
        sheet.getRange(existingRow, 1, 1, 5).setValues([rowData]);
      } else {
        sheet.appendRow(rowData);
      }

      return jsonResponse_({ ok: true, id: codigo });
    }

    if (action === 'delete' && body.codigoObra) {
      const targetCode = String(body.codigoObra).trim();
      const lastRow = sheet.getLastRow();
      if (lastRow >= 2) {
        const codes = sheet.getRange(2, 1, lastRow - 1, 1).getValues();
        for (let i = codes.length - 1; i >= 0; i--) {
          if (String(codes[i][0]).trim() === targetCode) {
            sheet.deleteRow(i + 2);
          }
        }
      }
      return jsonResponse_({ ok: true });
    }

    return jsonResponse_({ ok: false, error: 'Acción POST no soportada' });
  } catch (err) {
    return jsonResponse_({ ok: false, error: err.message });
  }
}
