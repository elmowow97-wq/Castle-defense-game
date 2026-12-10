(() => {
  const cloud = window.CastleCloud;
  const button = document.getElementById('accountButton');
  const dialog = document.getElementById('accountDialog');
  const form = document.getElementById('accountForm');
  const title = document.getElementById('accountTitle');
  const nameInput = document.getElementById('playerName');
  const keyInput = document.getElementById('playerKey');
  const keyLabel = document.getElementById('playerKeyLabel');
  const modeButton = document.getElementById('accountMode');
  const submitButton = document.getElementById('accountSubmit');
  const signOut = document.getElementById('accountSignOut');
  const manageSaves = document.getElementById('manageSaves');
  const startLink = document.querySelector('.primary-button');
  const importButton = document.getElementById('importGuestSave');
  const status = document.getElementById('accountStatus');
  const newKey = document.getElementById('newAccountKey');
  const keyPanel = document.getElementById('accountKeyPanel');
  const copyButton = document.getElementById('copyAccountKey');
  let registering = false;
  let pending;

  function renderMode() {
    title.textContent = registering ? '建立玩家帳號' : '玩家登入';
    keyLabel.hidden = registering;
    keyInput.required = !registering;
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
    keyPanel.hidden = true;
    newKey.value = '';
    status.textContent = account ? '已登入 ' + account.name : '';
    if (account) title.textContent = '玩家帳號';
    else renderMode();
    dialog.showModal();
  });

  modeButton.addEventListener('click', () => {
    registering = !registering;
    keyInput.value = '';
    status.textContent = '';
    renderMode();
  });

  form.addEventListener('submit', async event => {
    event.preventDefault();
    const name = cloud.normalizeName(nameInput.value);
    if (!cloud.namePattern.test(name)) {
      status.textContent = '帳號請輸入 2 到 20 個字元，首字為文字或數字，可包含底線與連字號。';
      return;
    }
    if (registering && pending?.name !== name) pending = { name, key: cloud.randomHex(32) };
    const account = registering ? pending : { name, key: keyInput.value.trim().toLowerCase() };
    if (!cloud.keyPattern.test(account.key)) {
      status.textContent = '請貼上建立帳號時拿到的完整登入碼。';
      return;
    }
    submitButton.disabled = true;
    modeButton.disabled = true;
    status.textContent = '正在連線…';
    try {
      await cloud.request(registering ? 'register' : 'login', { account });
      if (registering) {
        newKey.value = account.key;
        keyPanel.hidden = false;
        pending = undefined;
      }
      try {
        cloud.rememberAccount(account);
      } catch {
        if (registering) form.hidden = true;
        status.textContent = '瀏覽器無法保留登入狀態。請確認此網站可以使用瀏覽器儲存空間。';
        return;
      }
      keyInput.value = '';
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
        'Invalid account or key': '帳號或登入碼有誤。',
        'Unknown action': 'Google Apps Script 尚未部署帳號功能。',
        'Invalid save ID': 'Google Apps Script 尚未部署帳號功能。'
      };
      status.textContent = errors[error.message] || '目前無法連線到帳號服務，請再試一次。';
    } finally {
      submitButton.disabled = false;
      modeButton.disabled = false;
    }
  });

  copyButton.addEventListener('click', async () => {
    try {
      await navigator.clipboard.writeText(newKey.value);
      status.textContent = '已複製登入碼。';
    } catch {
      newKey.select();
      status.textContent = '登入碼已選取，請按 Ctrl+C 複製。';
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

  // Keep the registration result visible while the request is pending.
  dialog.addEventListener('cancel', event => {
    if (submitButton.disabled) event.preventDefault();
  });
  document.getElementById('accountClose').addEventListener('click', () => {
    if (!submitButton.disabled) dialog.close();
  });

  refreshAccountButton();
  void cloud.retryVictories(cloud.signedInAccount());
})();
