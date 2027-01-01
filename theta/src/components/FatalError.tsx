import { Component, ErrorInfo, ReactNode } from 'react';
import { clear as clearIdb } from 'idb-keyval';
import { clearVault } from '../core/vault';

/**
 * Last-resort recovery UI. theta should never show a blank page — if anything
 * throws during render or in a promise, a panel explains what happened and
 * offers a one-click local reset.
 */

export async function resetLocalData(): Promise<void> {
  try {
    await clearIdb();
  } catch {
    /* idb unavailable — ignore */
  }
  try {
    await clearVault();
  } catch {
    /* vault unavailable — ignore */
  }
  try {
    localStorage.removeItem('theta-storage');
    localStorage.removeItem('theta:sidebarOpen');
    localStorage.removeItem('theta:sidebarWidth');
    localStorage.removeItem('theta:railWidth');
  } catch {
    /* storage unavailable — ignore */
  }
  window.location.reload();
}

export function FatalPanel({ message }: { message: string }) {
  return (
    <div className="fatal-overlay">
      <div className="fatal-card">
        <div className="fatal-kicker">theta — something broke</div>
        <h2 className="fatal-title">the page couldn't finish loading</h2>
        <p className="fatal-hint">
          your documents are saved on this device; nothing was lost. you can reload,
          or clear this browser's local theta data and start fresh.
        </p>
        <pre className="fatal-msg">{message}</pre>
        <div className="fatal-actions">
          <button className="mini-btn" onClick={() => window.location.reload()}>
            reload
          </button>
          <button className="mini-btn primary" onClick={() => void resetLocalData()}>
            reset local data
          </button>
        </div>
      </div>
    </div>
  );
}

interface Props {
  children: ReactNode;
}

interface State {
  error: Error | null;
}

export class ErrorBoundary extends Component<Props, State> {
  state: State = { error: null };

  static getDerivedStateFromError(error: Error): State {
    return { error };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    // eslint-disable-next-line no-console
    console.error('[theta] render error:', error, info.componentStack);
  }

  render() {
    if (this.state.error) {
      return <FatalPanel message={this.state.error.message || String(this.state.error)} />;
    }
    return this.props.children;
  }
}

/** Global handler for async errors / unhandled rejections outside React. */
export function installGlobalErrorOverlay(): void {
  const show = (message: string) => {
    if (document.getElementById('theta-global-fatal')) return;
    const host = document.createElement('div');
    host.id = 'theta-global-fatal';
    const panel = document.createElement('div');
    panel.className = 'fatal-overlay';
    panel.innerHTML =
      '<div class="fatal-card">' +
      '<div class="fatal-kicker">theta — runtime error</div>' +
      '<h2 class="fatal-title">something failed after loading</h2>' +
      '<p class="fatal-hint">the app tried to continue, but an error got loose. reload, or clear local data.</p>' +
      '<pre class="fatal-msg"></pre>' +
      '<div class="fatal-actions">' +
      '<button class="mini-btn">reload</button>' +
      '<button class="mini-btn primary">reset local data</button>' +
      '</div></div>';
    panel.querySelector('.fatal-msg')!.textContent = message;
    const [reloadBtn, resetBtn] = panel.querySelectorAll('button');
    reloadBtn.addEventListener('click', () => window.location.reload());
    resetBtn.addEventListener('click', () => void resetLocalData());
    host.appendChild(panel);
    document.body.appendChild(host);
  };
  window.addEventListener('error', (e) => {
    show(e.message || String(e.error));
  });
  window.addEventListener('unhandledrejection', (e) => {
    const reason = e.reason as { message?: string } | undefined;
    show(reason?.message || String(e.reason ?? 'unknown error'));
  });
}
