(() => {
  const cloud = window.CastleCloud;
  const button = document.getElementById('accountButton');
  const dialog = document.getElementById('accountDialog');
  const form = document.getElementById('accountForm');
  const title = document.getElementById('accountTitle');
  const nameInput = document.getElementById('playerName');
  const keyInput = document.getElementById('playerKey');
  const keyLabel = document.getElementById('playerKeyLabel');
  const confirmInput = document.getElementById('playerPasswordConfirm');
  const confirmGroup = document.getElementById('passwordConfirmGroup');
  const legacyChoice = document.getElementById('legacyKeyChoice');
  const useLegacyKey = document.getElementById('useLegacyKey');
  const modeButton = document.getElementById('accountMode');
  const submitButton = document.getElementById('accountSubmit');
  const signOut = document.getElementById('accountSignOut');
  const manageSaves = document.getElementById('manageSaves');
  const startLink = document.querySelector('.primary-button');
  const importButton = document.getElementById('importGuestSave');
  const status = document.getElementById('accountStatus');
  let registering = false;
  let pending;

  function renderMode() {
    title.textContent = registering ? '建立玩家帳號' : '玩家登入';
    keyLabel.textContent = !registering && useLegacyKey.checked ? '舊登入碼' : '密碼';
    keyInput.autocomplete = registering ? 'new-password' : 'current-password';
    if (registering) keyInput.setAttribute('aria-describedby', 'passwordHint');
    else keyInput.removeAttribute('aria-describedby');
    confirmGroup.hidden = !registering;
    confirmInput.required = registering;
    legacyChoice.hidden = registering;
    submitButton.textContent = registering ? '建立帳號' : '登入';
    modeButton.textContent = registering ? '已有帳號，回到登入' : '建立新帳號';
  }

  function refreshAccountButton() {
    const account = cloud.signedInAccount();
    button.textContent = account ? '帳號 ' + account.name : '登入／建立帳號';
    button.title = button.textContent;
  }

  button.addEventListener('click', () => {
    const account = cloud.signedInAccount();
    form.hidden = Boolean(account);
    signOut.hidden = !account;
    manageSaves.hidden = !account;
    importButton.hidden = !account || !cloud.hasGuestSaveSource();
    status.textContent = account ? '已登入 ' + account.name : '';
    if (account) title.textContent = '玩家帳號';
    else renderMode();
    dialog.showModal();
  });

  modeButton.addEventListener('click', () => {
    registering = !registering;
    keyInput.value = '';
    confirmInput.value = '';
    useLegacyKey.checked = false;
    status.textContent = '';
    renderMode();
  });

  useLegacyKey.addEventListener('change', () => {
    keyInput.value = '';
    status.textContent = '';
    renderMode();
    keyInput.focus();
  });

  form.addEventListener('submit', async event => {
    event.preventDefault();
    if (submitButton.disabled) return;
    const name = cloud.normalizeName(nameInput.value);
    if (!cloud.namePattern.test(name)) {
      status.textContent = '帳號請輸入 2 到 20 個字元，首字為文字或數字，可包含底線與連字號。';
      return;
    }
    const legacy = !registering && useLegacyKey.checked;
    const secret = legacy ? keyInput.value.trim().toLowerCase() : keyInput.value.normalize('NFC');
    if (legacy) {
      if (!cloud.keyPattern.test(secret)) {
        status.textContent = '請貼上原本的完整登入碼。';
        return;
      }
    } else if (registering) {
      const length = Array.from(secret).length;
      if (length < 15) {
        status.textContent = '請設定至少 15 個字元的密碼。';
        return;
      }
      if (secret !== confirmInput.value.normalize('NFC')) {
        status.textContent = '兩次輸入的密碼不一致。';
        return;
      }
      if (pending?.name !== name) pending = { name, salt: cloud.randomHex(16) };
    }
    submitButton.disabled = true;
    modeButton.disabled = true;
    useLegacyKey.disabled = true;
    status.textContent = '正在連線…';
    try {
      const account = { name, key: secret };
      if (!legacy) {
        const params = registering ? pending : await cloud.request('loginParams', { account: { name } });
        if (!params?.salt) throw new Error('Invalid account or password');
        account.key = await cloud.derivePasswordKey(secret, params.salt);
        if (registering) {
          await cloud.request('registerPassword', { account: { ...account, salt: params.salt } });
          pending = undefined;
        }
      }
      if (!registering) await cloud.request('login', { account });
      try {
        cloud.rememberAccount(account);
      } catch {
        if (registering) form.hidden = true;
        status.textContent = '瀏覽器無法保留登入狀態。請確認此網站可以使用瀏覽器儲存空間。';
        return;
      }
      keyInput.value = '';
      confirmInput.value = '';
      title.textContent = '玩家帳號';
      status.textContent = '已登入 ' + name;
      form.hidden = true;
      signOut.hidden = false;
      manageSaves.hidden = false;
      importButton.hidden = !cloud.hasGuestSaveSource();
      refreshAccountButton();
      void cloud.retryVictories(account);
    } catch (error) {
      const errors = {
        'Account already exists': '這個帳號已被使用，請換一個名稱或登入。',
        'Invalid account or key': '帳號或登入資料有誤。',
        'Invalid account or password': '帳號或密碼有誤。舊帳號請勾選「使用舊登入碼」。',
        'Unknown action': 'Google Apps Script 尚未部署密碼登入功能。',
        'Invalid account format': '請確認 Google Apps Script 已部署密碼登入功能。'
      };
      status.textContent = errors[error.message] || '目前無法連線到帳號服務，請再試一次。';
    } finally {
      submitButton.disabled = false;
      modeButton.disabled = false;
      useLegacyKey.disabled = false;
    }
  });

  signOut.addEventListener('click', () => {
    cloud.rememberAccount(null);
    registering = false;
    refreshAccountButton();
    dialog.close();
  });

  function openSaveList(mode) {
    const account = cloud.signedInAccount();
    if (!account) return false;
    if (dialog.open) dialog.close();
    window.CastleSlots.open({ mode, account, gameUrl: startLink.href });
    return true;
  }

  manageSaves.addEventListener('click', () => openSaveList('manage'));
  importButton.addEventListener('click', () => openSaveList('import'));
  startLink.addEventListener('click', event => {
    if (openSaveList('manage')) event.preventDefault();
  });

  dialog.addEventListener('cancel', event => {
    if (submitButton.disabled) event.preventDefault();
  });
  document.getElementById('accountClose').addEventListener('click', () => {
    if (!submitButton.disabled) dialog.close();
  });
  dialog.addEventListener('close', () => {
    keyInput.value = '';
    confirmInput.value = '';
  });

  refreshAccountButton();
  void cloud.retryVictories(cloud.signedInAccount());
})();
