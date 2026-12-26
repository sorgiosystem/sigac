:root {
  --ivss-navy: #0b3b60;
  --ivss-blue: #155b94;
  --ivss-blue-hover: #0e436e;
  --ivss-light-blue: #e8f1f8;
  --bg-page: #eef2f6;
  --border-color: #cbd5e1;
  --text-main: #1e293b;
  --text-muted: #526071;
}

*,
*::before,
*::after {
  box-sizing: border-box;
  margin: 0;
  padding: 0;
}

html {
  scroll-behavior: smooth;
}

body {
  font-family: "Segoe UI", Tahoma, Geneva, Verdana, sans-serif;
  background-color: var(--bg-page);
  background-image: linear-gradient(180deg, #dde6f0 0%, var(--bg-page) 40%);
  color: var(--text-main);
  min-height: 100vh;
  display: flex;
  flex-direction: column;
}

/* Barra superior */
.user-topbar {
  background-color: #082944;
  color: #ffffff;
  border-bottom: 1px solid rgba(255, 255, 255, 0.14);
  padding: 8px 24px;
  font-size: 0.82rem;
}

.user-topbar-inner,
.header-inner {
  max-width: 1360px;
  margin: 0 auto;
  display: flex;
  flex-wrap: wrap;
  justify-content: space-between;
  align-items: center;
  gap: 12px;
}

.user-session-info {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px;
}

.status-dot {
  width: 9px;
  height: 9px;
  border-radius: 50%;
  background-color: #10b981;
  display: inline-block;
}

.user-role-badge {
  background-color: #d97706;
  color: #ffffff;
  padding: 2px 9px;
  border-radius: 3px;
  font-size: 0.72rem;
  font-weight: 700;
  letter-spacing: 0.8px;
  text-transform: uppercase;
}

.user-role-badge.saved {
  background-color: #0f766e;
}

.topbar-meta {
  color: #d6e6f5;
}

.btn-sidebar-toggle {
  display: none;
  background-color: rgba(255, 255, 255, 0.14);
  color: #ffffff;
  border: 1px solid rgba(255, 255, 255, 0.28);
  padding: 4px 10px;
  border-radius: 3px;
  font-size: 0.78rem;
  font-weight: 600;
  cursor: pointer;
}

/* Encabezado */
.portal-header {
  background: linear-gradient(135deg, var(--ivss-navy) 0%, var(--ivss-blue) 100%);
  color: #ffffff;
  border-bottom: 4px solid #082944;
  padding: 20px 24px;
  box-shadow: 0 4px 12px rgba(11, 59, 96, 0.15);
}

.inst-tag {
  display: inline-block;
  font-size: 0.72rem;
  letter-spacing: 1.4px;
  text-transform: uppercase;
  padding: 4px 10px;
  border-radius: 3px;
  margin-bottom: 6px;
  font-weight: 600;
  background-color: rgba(255, 255, 255, 0.14);
}

.portal-header h1 {
  font-size: 1.4rem;
  font-weight: 700;
  letter-spacing: 0.5px;
}

.portal-header p {
  font-size: 0.85rem;
  color: #d6e6f5;
  margin-top: 3px;
}

.header-status {
  background-color: rgba(8, 41, 68, 0.6);
  border: 1px solid rgba(255, 255, 255, 0.22);
  padding: 10px 16px;
  border-radius: 4px;
  font-size: 1.15rem;
  text-align: right;
}

.header-status span {
  display: block;
  color: #bae6fd;
  font-size: 0.7rem;
  text-transform: uppercase;
  letter-spacing: 0.8px;
  margin-bottom: 2px;
}

/* Layout con Sidebar */
.portal-layout {
  width: 100%;
  max-width: 1360px;
  margin: 0 auto;
  padding: 24px 18px 0;
  display: flex;
  align-items: flex-start;
  gap: 22px;
  flex: 1;
}

.sidebar {
  width: 250px;
  flex-shrink: 0;
  background-color: #082944;
  color: #ffffff;
  border-radius: 5px;
  overflow: hidden;
  border: 1px solid #0b3b60;
  box-shadow: 0 6px 16px rgba(11, 59, 96, 0.12);
  position: sticky;
  top: 18px;
}

.sidebar-header {
  background-color: var(--ivss-navy);
  padding: 14px 16px;
  border-bottom: 1px solid rgba(255, 255, 255, 0.14);
}

.sidebar-title {
  font-size: 0.76rem;
  font-weight: 700;
  letter-spacing: 1px;
  text-transform: uppercase;
  color: #e2edf7;
}

.sidebar-nav {
  display: flex;
  flex-direction: column;
  padding: 10px;
  gap: 6px;
}

.sidebar-link {
  width: 100%;
  display: flex;
  align-items: center;
  padding: 10px 12px;
  background-color: transparent;
  color: #e2edf7;
  border: 1px solid transparent;
  border-radius: 4px;
  font-size: 0.85rem;
  font-weight: 600;
  text-align: left;
  text-decoration: none;
  cursor: pointer;
}

.sidebar-link:hover,
.sidebar-link.active {
  background-color: var(--ivss-blue);
  border-color: rgba(255, 255, 255, 0.22);
  color: #ffffff;
}

.sidebar-link--danger {
  margin-top: 6px;
  border-color: rgba(248, 113, 113, 0.35);
  color: #fecaca;
}

.sidebar-link--danger:hover {
  background-color: #991b1b;
  color: #ffffff;
}

.main-container {
  flex: 1;
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: 18px;
}

/* Cinta informativa */
.section-banner {
  background-color: #ffffff;
  border: 1px solid #d5dfe9;
  border-left: 5px solid var(--ivss-blue);
  color: var(--ivss-navy);
  padding: 14px 18px;
  border-radius: 4px;
  display: flex;
  flex-wrap: wrap;
  justify-content: space-between;
  align-items: center;
  gap: 12px;
  box-shadow: 0 2px 6px rgba(11, 59, 96, 0.05);
}

.section-banner strong {
  display: block;
  font-size: 0.95rem;
}

.section-banner span {
  font-size: 0.82rem;
  color: var(--text-muted);
}

.btn-refresh {
  background: linear-gradient(180deg, var(--ivss-blue) 0%, var(--ivss-navy) 100%);
  color: #ffffff;
  border: 1px solid #082944;
  padding: 8px 14px;
  border-radius: 4px;
  font-size: 0.82rem;
  font-weight: 700;
  cursor: pointer;
}

.btn-refresh:hover {
  background: var(--ivss-blue-hover);
}

/* KPIs */
.kpi-grid {
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  gap: 16px;
}

.kpi-card {
  background-color: #ffffff;
  border: 1px solid #d5dfe9;
  border-top: 4px solid var(--ivss-navy);
  border-radius: 5px;
  padding: 16px;
  box-shadow: 0 4px 12px rgba(11, 59, 96, 0.07);
  display: flex;
  flex-direction: column;
  gap: 5px;
}

.kpi-blue { border-top-color: #0369a1; }
.kpi-slate { border-top-color: #243b53; }
.kpi-teal { border-top-color: #0f766e; }
.kpi-navy { border-top-color: var(--ivss-navy); }

.kpi-label {
  font-size: 0.74rem;
  font-weight: 700;
  text-transform: uppercase;
  letter-spacing: 0.8px;
  color: var(--text-muted);
}

.kpi-value {
  font-size: 1.55rem;
  font-weight: 800;
  color: var(--ivss-navy);
  line-height: 1.15;
}

.kpi-value--sm {
  font-size: 1.1rem;
}

.kpi-sub {
  font-size: 0.76rem;
  color: var(--text-muted);
}

.text-truncate {
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

/* Paneles y formularios */
.panel-card {
  background-color: #ffffff;
  border: 1px solid #d5dfe9;
  border-radius: 5px;
  padding: 18px;
  box-shadow: 0 4px 12px rgba(11, 59, 96, 0.07);
}

.panel-header {
  padding-bottom: 12px;
  margin-bottom: 16px;
  border-bottom: 1px solid #e2e8f0;
}

.panel-header--split {
  display: flex;
  flex-wrap: wrap;
  justify-content: space-between;
  align-items: center;
  gap: 12px;
}

.panel-header h2 {
  font-size: 1rem;
  color: var(--ivss-navy);
}

.panel-header p {
  font-size: 0.82rem;
  color: var(--text-muted);
  margin-top: 2px;
}

.filters-inline {
  display: flex;
  flex-wrap: wrap;
  gap: 10px;
  align-items: center;
}

.filters-inline input {
  width: 260px;
  padding: 8px 11px;
  border: 1px solid var(--border-color);
  border-radius: 4px;
  font-size: 0.85rem;
}

.form-grid {
  display: grid;
  grid-template-columns: repeat(4, 1fr);
  gap: 14px;
}

.span-2 { grid-column: span 2; }
.span-4 { grid-column: span 4; }

.form-group {
  display: flex;
  flex-direction: column;
  gap: 5px;
}

.form-group label {
  font-size: 0.76rem;
  font-weight: 700;
  color: var(--ivss-navy);
  text-transform: uppercase;
  letter-spacing: 0.4px;
}

input,
select,
textarea {
  font-family: inherit;
  font-size: 0.86rem;
  color: var(--text-main);
  background-color: #ffffff;
  border: 1px solid var(--border-color);
  border-radius: 4px;
  padding: 9px 11px;
}

input:focus,
select:focus,
textarea:focus {
  outline: none;
  border-color: var(--ivss-blue);
  box-shadow: 0 0 0 3px rgba(21, 91, 148, 0.14);
}

input.input-error,
textarea.input-error {
  border-color: #dc2626;
  background-color: #fef2f2;
}

/* Tabla */
.table-wrapper {
  overflow-x: auto;
}

.data-table {
  width: 100%;
  min-width: 1240px;
  border-collapse: collapse;
  font-size: 0.85rem;
}

.data-table th,
.data-table td {
  padding: 9px 10px;
  border-bottom: 1px solid #e2e8f0;
  text-align: left;
  vertical-align: middle;
}

.data-table th {
  background-color: var(--ivss-light-blue);
  color: var(--ivss-navy);
  font-size: 0.74rem;
  text-transform: uppercase;
  letter-spacing: 0.5px;
  font-weight: 700;
}

.data-table tbody tr:hover {
  background-color: #f8fafc;
}

.text-right { text-align: right !important; }
.text-center { text-align: center !important; }

.item-number-badge {
  display: inline-block;
  font-size: 0.78rem;
  font-weight: 700;
  color: var(--ivss-navy);
  background-color: var(--ivss-light-blue);
  padding: 2px 7px;
  border-radius: 3px;
}

.cell-input {
  width: 100%;
  padding: 6px 8px !important;
  font-size: 0.83rem !important;
  border-color: transparent !important;
  background-color: transparent !important;
}

.cell-input:hover,
.cell-input:focus {
  border-color: var(--border-color) !important;
  background-color: #ffffff !important;
}

.cell-total-value {
  font-weight: 700;
  color: var(--ivss-navy);
  white-space: nowrap;
}

.row-action-group {
  display: inline-flex;
  gap: 4px;
}

.icon-btn {
  width: 28px;
  height: 28px;
  border-radius: 3px;
  border: 1px solid var(--border-color);
  background-color: #ffffff;
  color: var(--ivss-navy);
  cursor: pointer;
  font-weight: 700;
}

.icon-btn.delete:hover {
  background-color: #fef2f2;
  color: #b91c1c;
  border-color: #fca5a5;
}

/* Resumen */
.summary-grid {
  display: grid;
  grid-template-columns: 1.35fr 1fr;
  gap: 18px;
  align-items: start;
}

.financial-panel {
  border-top: 4px solid var(--ivss-navy);
}

.financial-rows {
  display: flex;
  flex-direction: column;
  gap: 12px;
  margin-bottom: 18px;
}

.financial-row {
  display: flex;
  justify-content: space-between;
  align-items: center;
  padding: 10px 12px;
  background-color: #f8fafc;
  border: 1px solid #e2e8f0;
  border-radius: 4px;
}

.btn-save-primary {
  width: 100%;
  background: linear-gradient(180deg, var(--ivss-blue) 0%, var(--ivss-navy) 100%);
  color: #ffffff;
  border: 1px solid #082944;
  padding: 12px 16px;
  border-radius: 4px;
  font-size: 0.92rem;
  font-weight: 700;
  cursor: pointer;
}

.btn-save-primary:hover {
  background: var(--ivss-blue-hover);
}

/* Botones modal */
.btn {
  padding: 7px 12px;
  border-radius: 4px;
  font-size: 0.82rem;
  font-weight: 700;
  border: 1px solid var(--border-color);
  cursor: pointer;
}

.btn-primary {
  background-color: var(--ivss-blue);
  border-color: var(--ivss-navy);
  color: #ffffff;
}

.btn-danger-ghost {
  background-color: #fef2f2;
  border-color: #fca5a5;
  color: #b91c1c;
}

/* Footer */
.portal-footer {
  background-color: #f1f5f9;
  padding: 14px 18px;
  text-align: center;
  font-size: 0.78rem;
  color: var(--text-muted);
  border-top: 1px solid #dce4ee;
  margin-top: 28px;
}

/* Modal */
.modal-backdrop {
  position: fixed;
  inset: 0;
  background: rgba(8, 41, 68, 0.65);
  display: none;
  align-items: center;
  justify-content: center;
  padding: 20px;
  z-index: 1000;
}

.modal-backdrop.open {
  display: flex;
}

.modal-dialog {
  background: #ffffff;
  border-radius: 5px;
  border: 1px solid var(--ivss-navy);
  width: 100%;
  max-width: 720px;
  max-height: 85vh;
  display: flex;
  flex-direction: column;
  overflow: hidden;
}

.modal-header {
  padding: 16px 20px;
  background: var(--ivss-navy);
  color: #ffffff;
  display: flex;
  justify-content: space-between;
  align-items: center;
}

.modal-close {
  background: none;
  border: none;
  color: #ffffff;
  font-size: 1.5rem;
  cursor: pointer;
}

.modal-body {
  padding: 18px;
  overflow-y: auto;
  display: flex;
  flex-direction: column;
  gap: 10px;
}

.history-item {
  border: 1px solid #d5dfe9;
  border-left: 4px solid var(--ivss-blue);
  border-radius: 4px;
  padding: 12px 14px;
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 12px;
  flex-wrap: wrap;
}

.history-actions {
  display: flex;
  gap: 8px;
}

/* Toast */
.toast-container {
  position: fixed;
  bottom: 20px;
  right: 20px;
  display: flex;
  flex-direction: column;
  gap: 8px;
  z-index: 1200;
}

.toast {
  background: #082944;
  color: #ffffff;
  padding: 11px 15px;
  border-radius: 4px;
  font-size: 0.84rem;
  border-left: 4px solid var(--ivss-blue);
}

.toast.success { border-left-color: #10b981; }
.toast.error { border-left-color: #ef4444; }

.signatures-print-only {
  display: none;
}

@media (max-width: 1100px) {
  .kpi-grid {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
}

@media (max-width: 920px) {
  .btn-sidebar-toggle {
    display: inline-block;
  }

  .portal-layout {
    flex-direction: column;
  }

  .sidebar {
    width: 100%;
    position: static;
    display: none;
  }

  .sidebar.is-open {
    display: block;
  }

  .form-grid {
    grid-template-columns: repeat(2, 1fr);
  }

  .span-4 {
    grid-column: span 2;
  }

  .summary-grid {
    grid-template-columns: 1fr;
  }
}

@media (max-width: 560px) {
  .kpi-grid,
  .form-grid {
    grid-template-columns: 1fr;
  }

  .span-2,
  .span-4 {
    grid-column: span 1;
  }
}

@media print {
  .user-topbar,
  .sidebar,
  .section-banner,
  .filters-inline,
  .no-print {
    display: none !important;
  }

  .portal-layout {
    padding: 0;
  }

  .panel-card,
  .kpi-card {
    box-shadow: none;
  }

  .signatures-print-only {
    display: grid;
    grid-template-columns: repeat(3, 1fr);
    gap: 24px;
    margin-top: 32px;
    text-align: center;
    font-size: 0.78rem;
  }

  .sig-line {
    border-top: 1px solid #1e293b;
    margin-bottom: 6px;
  }
}
