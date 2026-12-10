function onOpen() {
  SpreadsheetApp.getUi().createMenu('城堡守衛戰')
    .addItem('玩家管理', 'showPlayerAdmin')
    .addToUi();
}

function showPlayerAdmin() {
  adminSpreadsheet_();
  SpreadsheetApp.getUi().showSidebar(
    HtmlService.createHtmlOutputFromFile('Admin').setTitle('玩家管理')
  );
}

function adminListPlayers(password) {
  const sheet = requireAdmin_(password).getSheetByName('Players');
  const count = sheet ? sheet.getLastRow() - 1 : 0;
  if (count < 1) return [];
  return sheet.getRange(2, 1, count, 1).getDisplayValues()
    .map(([name]) => name).filter(Boolean).sort();
}

function adminGetPlayer(password, username, slot = 1) {
  const spreadsheet = requireAdmin_(password);
  if (!isPlayerSlot_(slot)) throw new Error('無效的存檔槽。');
  const { sheet, row } = findAdminPlayer_(spreadsheet, adminPlayerName_(username));
  return adminPlayerSummary_(sheet, row, slot);
}

function adminRenamePlayer(password, username, newUsername) {
  const spreadsheet = requireAdmin_(password);
  const name = adminPlayerName_(username);
  const newName = adminPlayerName_(newUsername);
  return withAdminLock_(() => {
    const { sheet, row } = findAdminPlayer_(spreadsheet, name);
    if (newName === name) return name;

    const properties = PropertiesService.getScriptProperties();
    const oldKeyProperty = 'PLAYER_KEY:' + name;
    const newKeyProperty = 'PLAYER_KEY:' + newName;
    const hash = properties.getProperty(oldKeyProperty);
    if (!hash) throw new Error('此帳號缺少登入資料，無法改名。');
    if (findRow_(sheet, newName) || properties.getProperty(newKeyProperty)) {
      throw new Error('新帳號名稱已被使用。');
    }

    const victories = spreadsheet.getSheetByName('Victories');
    const records = victories && victories.getLastRow() > 1
      ? victories.getRange(2, 2, victories.getLastRow() - 1, 1)
        .createTextFinder(name).matchEntireCell(true).matchCase(true).findAll()
      : [];
    const changedRecords = [];
    const nameCell = sheet.getRange(row, 1);
    properties.setProperty(newKeyProperty, hash);
    try {
      for (const match of records) {
        const cells = victories.getRange(match.getRow(), 1, 1, 2);
        const [[recordId, previousName]] = cells.getDisplayValues();
        const newRecordId = recordId.startsWith(name + ':')
          ? newName + recordId.slice(name.length) : recordId;
        changedRecords.push({ cells, recordId, previousName });
        cells.setValues([[newRecordId, newName]]);
      }
      nameCell.setValue(newName);
      SpreadsheetApp.flush();
      properties.deleteProperty(oldKeyProperty);
    } catch (error) {
      properties.setProperty(oldKeyProperty, hash);
      nameCell.setValue(name);
      for (const { cells, recordId, previousName } of changedRecords) {
        cells.setValues([[recordId, previousName]]);
      }
      SpreadsheetApp.flush();
      properties.deleteProperty(newKeyProperty);
      console.error(error);
      throw new Error('帳號改名失敗，請重新查詢玩家。');
    }
    return newName;
  });
}

function adminUpdatePlayerSave(password, username, gold, castleHp, expectedValues, slot = 1) {
  const spreadsheet = requireAdmin_(password);
  if (!isPlayerSlot_(slot)) throw new Error('無效的存檔槽。');
  const name = adminPlayerName_(username);
  if (!Number.isSafeInteger(gold) || gold < 0 ||
      !Number.isFinite(castleHp) || castleHp < 1 || castleHp > 100) {
    throw new Error('金幣須為 0 以上的整數，城堡生命值須介於 1 到 100。');
  }
  return withAdminLock_(() => {
    const { sheet, row } = findAdminPlayer_(spreadsheet, name);
    const slots = readPlayerSlots_(sheet, row);
    const slotValues = slots[slot - 1];
    const data = readAdminSave_(slotValues?.[3]);
    if (!data) throw new Error('此玩家目前沒有可編輯的存檔。');
    if (data.gold !== expectedValues?.gold || data.castleHp !== expectedValues?.castleHp ||
        (expectedValues.savedAt !== undefined &&
          playerSlotInfo_(slotValues, slot - 1).savedAt !== expectedValues.savedAt)) {
      throw new Error('存檔已更新，請重新載入玩家資料。');
    }
    data.gold = gold;
    data.castleHp = castleHp;
    const serialized = JSON.stringify(data);
    if (serialized.length > MAX_SAVE_LENGTH) throw new Error('調整後的存檔太大。');
    slotValues[3] = serialized;
    writePlayerSlots_(sheet, row, slots);
    return adminPlayerSummary_(sheet, row, slot);
  });
}

function adminSpreadsheet_() {
  const sheetId = PropertiesService.getScriptProperties().getProperty('SPREADSHEET_ID')?.trim();
  const spreadsheet = SpreadsheetApp.getActiveSpreadsheet();
  if (!sheetId || spreadsheet?.getId() !== sheetId) {
    throw new Error('請從遊戲存檔試算表開啟玩家管理，並確認 SPREADSHEET_ID。');
  }
  return spreadsheet;
}

function requireAdmin_(password) {
  const spreadsheet = adminSpreadsheet_();
  const expected = PropertiesService.getScriptProperties().getProperty('ADMIN_PASSWORD');
  if (!expected || expected.length < 12 || expected.length > 256) {
    throw new Error('請先在 Apps Script 指令碼屬性設定 12 到 256 字元的 ADMIN_PASSWORD。');
  }
  if (typeof password !== 'string' || password.length > 256) throw new Error('管理密碼不正確。');
  const algorithm = Utilities.DigestAlgorithm.SHA_256;
  const suppliedDigest = Utilities.computeDigest(algorithm, password);
  const expectedDigest = Utilities.computeDigest(algorithm, expected);
  let mismatch = 0;
  for (let i = 0; i < expectedDigest.length; i++) mismatch |= expectedDigest[i] ^ suppliedDigest[i];
  if (mismatch) throw new Error('管理密碼不正確。');
  return spreadsheet;
}

function adminPlayerName_(input) {
  const name = typeof input === 'string' ? input.trim().normalize('NFC').toLowerCase() : '';
  if (!/^[\p{L}\p{N}][\p{L}\p{N}_-]{1,19}$/u.test(name)) {
    throw new Error('帳號請輸入 2 到 20 個字元，首字為文字或數字，可包含底線與連字號。');
  }
  return name;
}

function findAdminPlayer_(spreadsheet, name) {
  const sheet = spreadsheet.getSheetByName('Players');
  const row = sheet ? findRow_(sheet, name) : 0;
  if (!row) throw new Error('找不到這個玩家，請重新整理名單。');
  return { sheet, row };
}

function readAdminSave_(value) {
  if (!value) return null;
  try { return JSON.parse(value); }
  catch { throw new Error('此玩家的存檔格式有誤。'); }
}

function adminPlayerSummary_(sheet, row, slot) {
  const name = sheet.getRange(row, 1).getDisplayValue();
  const values = readPlayerSlots_(sheet, row)[slot - 1];
  const { night, phase, savedAt } = playerSlotInfo_(values, slot - 1);
  const save = readAdminSave_(values?.[3]);
  return {
    name, night, phase, savedAt,
    save: Number.isSafeInteger(save?.gold) && Number.isFinite(save.castleHp)
      ? { gold: save.gold, castleHp: save.castleHp, savedAt } : null
  };
}

function withAdminLock_(operation) {
  const lock = LockService.getScriptLock();
  if (!lock.tryLock(5000)) throw new Error('目前有存檔操作正在進行，請稍後再試。');
  try { return operation(); }
  finally { lock.releaseLock(); }
}
