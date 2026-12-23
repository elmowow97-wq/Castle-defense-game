(() => {
  const SCRIPT_URL = 'https://script.google.com/macros/s/AKfycbxyez690Byj4oU93TcxElxSuiq9MnNHr-8b2lLyVWjQm2Yvh_xSQ8nGhOIrhO4cxLbT/exec';
  const SESSION_KEY = 'castle-guard-account';
  const GUEST_SAVE_KEY = 'castle-guard-save-explore';
  const GUEST_ID_KEY = 'castle-guard-cloud-id';
  const namePattern = /^[\p{L}\p{N}][\p{L}\p{N}_-]{1,19}$/u;
  const keyPattern = /^[0-9a-f]{64}$/;
  const normalizeName = name => name.trim().normalize('NFC').toLowerCase();

  function randomHex(bytes) {
    return Array.from(crypto.getRandomValues(new Uint8Array(bytes)), byte => byte.toString(16).padStart(2, '0')).join('');
  }

  async function derivePasswordKey(password, salt) {
    if (!/^[0-9a-f]{32}$/.test(salt)) throw new Error('Invalid password salt');
    const encoded = new TextEncoder().encode(password.normalize('NFC'));
    const saltBytes = Uint8Array.from(salt.match(/../g), byte => Number.parseInt(byte, 16));
    const secret = await crypto.subtle.importKey('raw', encoded, 'PBKDF2', false, ['deriveBits']);
    const bits = await crypto.subtle.deriveBits(
      { name: 'PBKDF2', hash: 'SHA-256', salt: saltBytes, iterations: 600000 }, secret, 256
    );
    return Array.from(new Uint8Array(bits), byte => byte.toString(16).padStart(2, '0')).join('');
  }

  function signedInAccount() {
    try {
      const account = JSON.parse(sessionStorage.getItem(SESSION_KEY));
      if (typeof account?.name === 'string' && typeof account.key === 'string' &&
          namePattern.test(account.name) && keyPattern.test(account.key)) return account;
    } catch {}
    return null;
  }

  function rememberAccount(account) {
    if (account) sessionStorage.setItem(SESSION_KEY, JSON.stringify(account));
    else sessionStorage.removeItem(SESSION_KEY);
  }

  async function request(action, identity, data) {
    if (!SCRIPT_URL) throw new Error('Cloud service is not configured');
    const response = await fetch(SCRIPT_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'text/plain' },
      body: JSON.stringify({ action, ...identity, data }),
      signal: AbortSignal.timeout(15000),
      keepalive: action === 'victory'
    });
    if (!response.ok) throw new Error('Cloud request failed');
    const result = await response.json();
    if (!result.ok) throw new Error(result.error || 'Cloud request rejected');
    return result.data;
  }

  function hasGuestSaveSource() {
    try {
      return Boolean(localStorage.getItem(GUEST_SAVE_KEY) || localStorage.getItem(GUEST_ID_KEY));
    } catch {
      return false;
    }
  }

  function requestSlot(action, account, slot, data, expectedSavedAt) {
    return request(action, { account, slot, expectedSavedAt }, data);
  }

  async function importGuestSave(account, slot = 1) {
    const isSave = data => Number.isInteger(data?.day) && data.day >= 1 && data.day <= 10;
    let data;
    try { data = JSON.parse(localStorage.getItem(GUEST_SAVE_KEY)); } catch {}
    if (!isSave(data)) {
      const id = localStorage.getItem(GUEST_ID_KEY);
      data = id ? await request('read', { id }) : null;
    }
    if (!isSave(data)) throw new Error('Guest save not found');
    const phase = data.phase === 'night' && data.version === 2 ? 'night' : 'day';
    return requestSlot('create', account, slot, { ...data, phase });
  }

  function victoryStorageKey(account, runId) {
    return 'castle-guard-victory:' + account.name + ':' + runId;
  }

  async function submitVictory(account, data) {
    await request('victory', { account }, data);
    try { localStorage.removeItem(victoryStorageKey(account, data.runId)); } catch {}
  }

  async function saveVictory(account, data) {
    try { localStorage.setItem(victoryStorageKey(account, data.runId), JSON.stringify(data)); } catch {}
    await submitVictory(account, data);
  }

  async function retryVictories(account) {
    if (!account) return;
    const prefix = victoryStorageKey(account, '');
    let keys;
    try { keys = Object.keys(localStorage).filter(key => key.startsWith(prefix)); }
    catch { return; }
    for (const key of keys) {
      try {
        const data = JSON.parse(localStorage.getItem(key));
        if (data) await submitVictory(account, data);
      } catch {
        break;
      }
    }
  }

  window.CastleCloud = {
    configured: Boolean(SCRIPT_URL),
    request, requestSlot, signedInAccount, rememberAccount, randomHex, derivePasswordKey, namePattern, keyPattern, normalizeName,
    saveVictory, retryVictories, hasGuestSaveSource, importGuestSave
  };
})();
