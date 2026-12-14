// Guardado directo en Google Sheets
  async function syncBudgetToGoogleSheets(record) {
    const targetUrl = getActiveScriptUrl();
    if (!targetUrl) {
      showToast('https://script.google.com/macros/s/AKfycbxh-qaYv2yfCkfceJtlzzYLnBbtPU0Zpiju21pLosO3MosLvHXgdiBSGUr6ia5bBV8X/exec', 'error');
      return false;
    }

    const originalText = els.btnSaveBudget.textContent;
    els.btnSaveBudget.disabled = true;
    els.btnSaveBudget.textContent = 'GUARDANDO EN GOOGLE SHEETS...';

    try {
      const response = await fetch(targetUrl, {
        method: 'POST',
        redirect: 'follow',
        headers: { 'Content-Type': 'text/plain;charset=utf-8' },
        body: JSON.stringify({ action: 'save', record })
      });

      if (!response.ok) {
        throw new Error(`HTTP ${response.status}`);
      }

      const rawText = await response.text();
      const data = JSON.parse(rawText);

      if (data && data.ok) {
        refreshSheetsConnectionIndicator(true);
        showToast(`Presupuesto ${record.id} guardado en Google Sheets.`, 'success');
        return true;
      } else {
        throw new Error((data && data.error) || 'Respuesta inválida de Google Sheets');
      }
    } catch (error) {
      console.error('Error al guardar en Google Sheets:', error);
      refreshSheetsConnectionIndicator(false);
      showToast(`Error al guardar en Sheets: ${error.message}`, 'error');
      return false;
    } finally {
      els.btnSaveBudget.disabled = false;
      els.btnSaveBudget.textContent = originalText;
    }
  }

  // Consulta de Historial desde Google Sheets
  async function fetchBudgetsFromGoogleSheets() {
    const targetUrl = getActiveScriptUrl();
    if (!targetUrl) {
      refreshSheetsConnectionIndicator(false);
      return [];
    }

    try {
      const url = new URL(targetUrl);
      url.searchParams.set('action', 'getHistory');
      url.searchParams.set('t', Date.now().toString());

      const response = await fetch(url.toString(), {
        method: 'GET',
        redirect: 'follow'
      });

      if (!response.ok) {
        throw new Error(`HTTP ${response.status}`);
      }

      const rawText = await response.text();
      const result = JSON.parse(rawText);

      if (result && result.ok && Array.isArray(result.data)) {
        remoteBudgetsCache = result.data;
        updateSavedCounter();
        refreshSheetsConnectionIndicator(true);
        return remoteBudgetsCache;
      } else {
        throw new Error((result && result.error) || 'Estructura JSON inesperada');
      }
    } catch (error) {
      console.error('Error al leer historial desde Google Sheets:', error);
      refreshSheetsConnectionIndicator(false);
      showToast(`No se pudo cargar el historial: ${error.message}`, 'error');
      return [];
    }
  }

  async function deleteBudgetFromGoogleSheets(codigoObra) {
    const targetUrl = getActiveScriptUrl();
    if (!targetUrl || !codigoObra) return;

    els.historyListContainer.innerHTML =
      `<p style="color:#64748b; text-align:center; padding:24px 0;">Eliminando expediente ${escapeHtml(codigoObra)} de Google Sheets...</p>`;

    try {
      const response = await fetch(targetUrl, {
        method: 'POST',
        redirect: 'follow',
        headers: { 'Content-Type': 'text/plain;charset=utf-8' },
        body: JSON.stringify({ action: 'delete', codigoObra })
      });

      if (!response.ok) {
        throw new Error(`HTTP ${response.status}`);
      }

      const rawText = await response.text();
      const data = JSON.parse(rawText);

      if (data && data.ok) {
        showToast(`Expediente ${codigoObra} eliminado de Google Sheets.`, 'success');
      } else {
        throw new Error((data && data.error) || 'No se pudo eliminar el registro');
      }
    } catch (error) {
      console.error('Error al eliminar en Google Sheets:', error);
      showToast(`Error al eliminar: ${error.message}`, 'error');
    }

    await renderHistoryModal();
  }

    return jsonResponse_({ ok: false, error: 'Acción POST no soportada' });
  } catch (err) {
    return jsonResponse_({ ok: false, error: err.message });
  }
}
