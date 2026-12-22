// Copyright (c) 2025 Smart Site Team
// https://smartsite.top/
// Contact: zkxxa@qq.com, zcwebms@gmail.com
// Self-contained message box for the plugin SDK (no @scada-editor/core dependency).

interface MessageBoxOptions {
  title?: string;
  message: string;
  type?: 'warning' | 'error' | 'success' | 'info';
  confirmText?: string;
  cancelText?: string;
  showCancelButton?: boolean;
}

const T = {
  title: '提示',
  confirm: '确定',
  cancel: '取消',
  error: '错误',
  success: '成功',
  info: '信息',
};

const STYLE_ID = 'ss-sdk-message-box-style';

function ensureStyle() {
  if (document.getElementById(STYLE_ID)) return;
  const style = document.createElement('style');
  style.id = STYLE_ID;
  style.textContent = `
    .ss-mb-overlay { position: fixed; inset: 0; background: rgba(0,0,0,0.45); display: flex; align-items: center; justify-content: center; z-index: 10000; animation: ss-mb-fade-in 0.2s ease; }
    @keyframes ss-mb-fade-in { from { opacity: 0; } to { opacity: 1; } }
    .ss-mb { width: 380px; border-radius: 8px; background: var(--surface, #fff); box-shadow: 0 8px 30px rgba(0,0,0,0.15); overflow: hidden; animation: ss-mb-scale-in 0.2s ease; }
    @keyframes ss-mb-scale-in { from { transform: scale(0.9); opacity: 0; } to { transform: scale(1); opacity: 1; } }
    .ss-mb-header { display: flex; align-items: center; justify-content: space-between; padding: 16px 20px; border-bottom: 1px solid var(--border, #e5e5e5); }
    .ss-mb-title { font-size: 15px; font-weight: 600; color: var(--text, #333); }
    .ss-mb-close { background: none; border: none; font-size: 20px; cursor: pointer; color: var(--text-secondary, #999); padding: 0 4px; line-height: 1; }
    .ss-mb-close:hover { color: var(--text, #333); }
    .ss-mb-body { padding: 20px 24px; font-size: 14px; line-height: 1.6; color: var(--text-secondary, #666); word-break: break-word; }
    .ss-mb-body input { width: 100%; margin-top: 10px; padding: 8px 10px; border: 1px solid var(--border, #dcdfe6); border-radius: 4px; font-size: 14px; }
    .ss-mb-footer { display: flex; justify-content: flex-end; gap: 10px; padding: 14px 20px; border-top: 1px solid var(--border, #e5e5e5); }
    .ss-mb .btn { padding: 7px 18px; border-radius: 4px; font-size: 13px; cursor: pointer; border: 1px solid var(--border, #dcdfe6); background: var(--surface, #fff); transition: all 0.15s ease; }
    .ss-mb .btn:hover { border-color: var(--primary, #409eff); color: var(--primary, #409eff); }
    .ss-mb .btn-cancel:hover { border-color: var(--border, #dcdfe6); color: var(--text, #333); }
    .ss-mb .btn-confirm { background: var(--primary, #409eff); color: #fff; border-color: var(--primary, #409eff); }
    .ss-mb .btn-confirm:hover { opacity: 0.85; color: #fff; }
    .ss-mb[data-type="warning"] .ss-mb-title, .ss-mb[data-type="error"] .ss-mb-title { color: var(--danger, #e74c3c); }
    .ss-mb[data-type="success"] .ss-mb-title { color: var(--success, #27ae60); }
  `;
  document.head.appendChild(style);
}

export function showMessageBox(options: MessageBoxOptions): Promise<boolean> {
  return new Promise((resolve) => {
    ensureStyle();
    const container = document.createElement('div');
    container.className = 'ss-mb-overlay';
    container.innerHTML = `
      <div class="ss-mb" data-type="${options.type || 'info'}">
        <div class="ss-mb-header">
          <span class="ss-mb-title">${options.title || T.title}</span>
          <button class="ss-mb-close">&times;</button>
        </div>
        <div class="ss-mb-body">${options.message}</div>
        <div class="ss-mb-footer">
          ${options.showCancelButton !== false ? `<button class="btn btn-cancel">${options.cancelText || T.cancel}</button>` : ''}
          <button class="btn btn-confirm">${options.confirmText || T.confirm}</button>
        </div>
      </div>
    `;

    const close = (result: boolean) => {
      resolve(result);
      container.remove();
    };

    container.querySelector('.btn-confirm')!.addEventListener('click', () => close(true));
    container.querySelector('.btn-cancel')?.addEventListener('click', () => close(false));
    container.querySelector('.ss-mb-close')!.addEventListener('click', () => close(false));
    container.addEventListener('click', (e) => { if (e.target === container) close(false); });
    document.body.appendChild(container);
  });
}

export function showAlert(message: string, title?: string, type: 'error' | 'success' | 'info' = 'info'): Promise<void> {
  return showMessageBox({ title: title || T.title, message, type, showCancelButton: false }).then(() => {});
}

export function showConfirm(message: string, title?: string): Promise<boolean> {
  return showMessageBox({ title: title || T.title, message, type: 'warning', showCancelButton: true });
}

export function showPrompt(message: string, title?: string, defaultValue = ''): Promise<string | null> {
  return new Promise((resolve) => {
    ensureStyle();
    const container = document.createElement('div');
    container.className = 'ss-mb-overlay';
    container.innerHTML = `
      <div class="ss-mb" data-type="info">
        <div class="ss-mb-header">
          <span class="ss-mb-title">${title || T.title}</span>
          <button class="ss-mb-close">&times;</button>
        </div>
        <div class="ss-mb-body">${message}<input type="text" class="ss-mb-input" value="${defaultValue}"></div>
        <div class="ss-mb-footer">
          <button class="btn btn-cancel">${T.cancel}</button>
          <button class="btn btn-confirm">${T.confirm}</button>
        </div>
      </div>
    `;
    const input = container.querySelector('.ss-mb-input') as HTMLInputElement;
    const close = (value: string | null) => { resolve(value); container.remove(); };
    container.querySelector('.btn-confirm')!.addEventListener('click', () => close(input.value));
    container.querySelector('.btn-cancel')!.addEventListener('click', () => close(null));
    container.querySelector('.ss-mb-close')!.addEventListener('click', () => close(null));
    container.addEventListener('click', (e) => { if (e.target === container) close(null); });
    input.addEventListener('keydown', (e) => { if (e.key === 'Enter') close(input.value); });
    document.body.appendChild(container);
    input.focus();
  });
}

export function showError(message: string, title?: string): Promise<void> {
  return showAlert(message, title || T.error, 'error');
}

export function showSuccess(message: string, title?: string): Promise<void> {
  return showAlert(message, title || T.success, 'success');
}

export function showInfo(message: string, title?: string): Promise<void> {
  return showAlert(message, title || T.info, 'info');
}
