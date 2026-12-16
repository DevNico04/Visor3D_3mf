export type ToastKind = 'info' | 'success' | 'warn' | 'error';

const AUTO_CLOSE_MS = 4000;

function getStack(): HTMLElement {
  let stack = document.querySelector<HTMLElement>('.toast-stack');
  if (!stack) {
    stack = document.createElement('div');
    stack.className = 'toast-stack';
    stack.setAttribute('role', 'status');
    stack.setAttribute('aria-live', 'polite');
    document.body.appendChild(stack);
  }
  return stack;
}

export function showToast(message: string, kind: ToastKind = 'info', durationMs = AUTO_CLOSE_MS): void {
  const stack = getStack();
  const toast = document.createElement('div');
  toast.className = `toast toast--${kind}`;
  toast.setAttribute('role', 'status');

  const text = document.createElement('span');
  text.className = 'toast__message';
  text.textContent = message;

  const close = document.createElement('button');
  close.type = 'button';
  close.className = 'toast__close';
  close.setAttribute('aria-label', 'Cerrar aviso');
  close.textContent = '×';

  let timer = 0;
  const dismiss = () => {
    window.clearTimeout(timer);
    if (toast.classList.contains('is-leaving')) return;
    toast.classList.add('is-leaving');
    window.setTimeout(() => toast.remove(), 200);
  };
  close.addEventListener('click', dismiss);
  timer = window.setTimeout(dismiss, durationMs);

  toast.append(text, close);
  stack.appendChild(toast);
}
