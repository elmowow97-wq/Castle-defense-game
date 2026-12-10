(() => {
  const cloud = window.CastleCloud;
  const dialog = document.createElement('dialog');
  dialog.className = 'modal save-slots';
  dialog.setAttribute('aria-labelledby', 'saveSlotsTitle');
  dialog.innerHTML = `
    <button class="quiet-button slots-close" type="button" aria-label="關閉">×</button>
    <h2 id="saveSlotsTitle"></h2>
    <p class="slots-status" role="status"></p>
    <div class="slots-list"></div>
    <button class="quiet-button slots-refresh" type="button" hidden>重新載入清單</button>
  `;
  document.body.append(dialog);
  const title = dialog.querySelector('h2');
  const status = dialog.querySelector('.slots-status');
  const list = dialog.querySelector('.slots-list');
  const close = dialog.querySelector('.slots-close');
  const refresh = dialog.querySelector('.slots-refresh');
  const dateFormat = new Intl.DateTimeFormat('zh-TW', { dateStyle: 'short', timeStyle: 'short' });
  let busy = false;
  let options;

  function message(text) { status.textContent = text; }

  function setBusy(value) {
    busy = value;
    for (const button of dialog.querySelectorAll('button')) {
      button.disabled = value || button.hasAttribute('data-unavailable');
    }
  }

  function errorMessage(error) {
    return {
      'Unknown action': '請先把 Apps Script 更新為支援多存檔的版本。',
      'Invalid account or key': '登入已失效，請回首頁重新登入。',
      'Save already exists': '此槽已有存檔，請重新載入清單後再選擇。',
      'Save has changed': '存檔已變更，請重新載入清單後再操作。',
      'Guest save not found': '找不到此瀏覽器的訪客存檔。'
    }[error.message] || '操作未獲確認，請重新載入清單後再試。';
  }

  async function perform(action) {
    if (busy) return;
    setBusy(true);
    message('處理中…');
    try { await action(); }
    catch (error) { message(errorMessage(error)); }
    finally { setBusy(false); }
  }

  function actionButton(label, action, unavailable = false) {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'quiet-button';
    button.textContent = label;
    button.toggleAttribute('data-unavailable', unavailable);
    button.disabled = busy || unavailable;
    button.addEventListener('click', action);
    return button;
  }

  function addSlot(slot) {
    const card = document.createElement('section');
    const heading = document.createElement('h3');
    heading.textContent = '存檔 ' + slot.slot + (slot.slot === options.activeSlot ? '（本局）' : '');
    const detail = document.createElement('p');
    if (!slot.occupied) detail.textContent = '空存檔';
    else {
      const date = new Date(slot.savedAt);
      const time = slot.savedAt && Number.isFinite(date.getTime()) ? ' · ' + dateFormat.format(date) : '';
      const night = slot.night === 0 ? '第 1 天' : '第 ' + slot.night + ' 晚';
      detail.textContent = night + ' · ' + slot.phase + time;
    }
    const actions = document.createElement('div');
    actions.className = 'slot-actions';
    if (options.mode === 'save') {
      actions.append(actionButton(slot.occupied ? '覆蓋存檔' : '儲存至此', () => {
        if (slot.occupied && !window.confirm('確定覆蓋存檔 ' + slot.slot + '？')) return;
        void perform(async () => {
          await options.save(slot);
          dialog.close();
        });
      }));
    } else if (options.mode === 'import') {
      actions.append(actionButton('匯入至此', () => {
        void perform(async () => {
          await cloud.importGuestSave(options.account, slot.slot);
          options.mode = 'manage';
          renderTitle();
          await loadSlots();
          message('已匯入到存檔 ' + slot.slot + '。');
        });
      }, slot.occupied));
    } else {
      actions.append(actionButton(slot.occupied ? '讀取存檔' : '開始新局', () => {
        if (options.activeSlot && !window.confirm('要切換遊戲嗎？本局尚未儲存的進度會消失。')) return;
        const url = new URL(options.gameUrl, location.href);
        url.searchParams.set('slot', slot.slot);
        url.searchParams.delete('retry');
        location.assign(url.href);
      }));
      if (slot.occupied) actions.append(actionButton('刪除', () => {
        if (!window.confirm('確定刪除存檔 ' + slot.slot + '？')) return;
        void perform(async () => {
          await cloud.requestSlot('delete', options.account, slot.slot, undefined, slot.savedAt);
          await loadSlots();
          message('已刪除存檔 ' + slot.slot + '。');
        });
      }));
    }
    card.append(heading, detail, actions);
    list.append(card);
  }

  function renderTitle() {
    title.textContent = { manage: '選擇存檔', save: '選擇儲存位置', import: '匯入訪客存檔' }[options.mode];
  }

  async function loadSlots() {
    list.replaceChildren();
    refresh.hidden = false;
    const slots = await cloud.request('listSaves', { account: options.account });
    if (!Array.isArray(slots)) throw new Error('Unknown action');
    for (const slot of slots) addSlot(slot);
    message(options.mode === 'import' ? '選一個空槽來保留原本的訪客進度。' : '');
  }

  close.addEventListener('click', () => { if (!busy) dialog.close(); });
  dialog.addEventListener('cancel', event => { if (busy) event.preventDefault(); });
  refresh.addEventListener('click', () => void perform(loadSlots));
  window.CastleSlots = {
    isOpen: () => dialog.open,
    open(settings) {
      if (dialog.open) return;
      options = settings;
      renderTitle();
      dialog.showModal();
      void perform(loadSlots);
    }
  };
})();
