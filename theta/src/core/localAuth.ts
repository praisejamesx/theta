/**
 * Bring-your-own-setup: discover API keys already configured on this machine
 * (environment variables, opencode, codex) through the local dev server and
 * import them into the encrypted vault automatically.
 */
import { useStore } from './store';
import { PROVIDERS, listModels, pickDefaultModel, providerReadiness } from './providers';

export interface LocalCredential {
  provider: string;
  key: string;
  source: string;
}

export async function fetchLocalCredentials(): Promise<LocalCredential[]> {
  try {
    const res = await fetch('/__theta/local-auth', { headers: { 'x-theta-local': '1' } });
    if (!res.ok) return [];
    const j = await res.json();
    const arr: unknown[] = Array.isArray(j?.credentials) ? j.credentials : [];
    return arr.filter(
      (c): c is LocalCredential =>
        !!c &&
        typeof (c as LocalCredential).provider === 'string' &&
        typeof (c as LocalCredential).key === 'string' &&
        (c as LocalCredential).key.trim().length > 0,
    );
  } catch {
    return [];
  }
}

/**
 * Make sure a configured provider has a working default model, and quietly
 * warm the model-list cache so settings and the model switcher open instantly.
 */
export async function ensureModelFor(id: string): Promise<void> {
  const st = useStore.getState();
  const cfg = st.ui.providers[id] ?? {};
  const readiness = providerReadiness(id, cfg);
  if (readiness.ready) {
    void listModels(id, cfg).catch(() => {});
    return;
  }
  if (readiness.missing !== 'model') return;
  try {
    const list = await listModels(id, cfg);
    const cur = (cfg.model ?? '').trim();
    if (list.length && (!cur || !list.includes(cur))) {
      const next = pickDefaultModel(list);
      if (next) useStore.getState().setProviderConfig(id, { model: next });
    }
  } catch {
    /* settings will surface the error */
  }
}

export async function autoImportLocalCredentials(): Promise<void> {
  if (typeof localStorage !== 'undefined' && localStorage.getItem('theta:no-auto-import') === '1') {
    await ensureModelFor(useStore.getState().ui.provider);
    return;
  }
  const creds = await fetchLocalCredentials();
  const st = useStore.getState();
  const beforeReady = providerReadiness(st.ui.provider, st.ui.providers[st.ui.provider]).ready;
  const current = { ...st.ui.providers };
  let firstImported: string | null = null;
  for (const c of creds) {
    if (!PROVIDERS.some((p) => p.id === c.provider)) continue;
    if ((current[c.provider]?.apiKey ?? '').trim()) continue;
    const key = c.key.trim();
    if (!key) continue;
    const source = c.source || 'local setup';
    st.setProviderConfig(c.provider, { apiKey: key, keySource: source });
    current[c.provider] = { ...(current[c.provider] ?? {}), apiKey: key, keySource: source };
    if (!firstImported) firstImported = c.provider;
  }
  if (!beforeReady && firstImported) {
    st.setProvider(firstImported);
    await ensureModelFor(firstImported);
    return;
  }
  await ensureModelFor(useStore.getState().ui.provider);
}
