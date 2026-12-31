/** The keeps made on this phone, so a buyer without an account can find them again. */
const KEY = 'ethionext-kept';

export function keptTokens() {
    try { return JSON.parse(localStorage.getItem(KEY) || '[]').filter(token => /^[A-Za-z0-9]{40}$/.test(token)); } catch { return []; }
}

export function rememberKeep(token) {
    try { localStorage.setItem(KEY, JSON.stringify([token, ...keptTokens().filter(other => other !== token)].slice(0, 5))); } catch { /* The page still works; only the link back is lost. */ }
}
