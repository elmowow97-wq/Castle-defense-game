/**
 * 城堡守衛戰存檔 API
 * 將此檔案貼入 Apps Script，並在指令碼屬性設定 SPREADSHEET_ID。
 * 表格欄位：saveId、updatedAt、dataJson。
 */
const SAVE_SHEET_NAME = 'GameSaves';
const HEADERS = ['saveId', 'updatedAt', 'dataJson'];
const PLAYER_HEADERS = ['玩家帳號', '建立時間', '上次存檔到第幾晚', '存檔階段', '上次存檔時間', '存檔資料'];
const PLAYER_SLOT_COUNT = 3;
const SLOT_FIELDS = ['晚數', '階段', '存檔時間', '存檔資料'];
const VICTORY_HEADERS = ['對局編號', '玩家帳號', '難度', '通關時間（秒）', '擊殺數', '登錄時間'];
const MAX_SAVE_LENGTH = 45000;
const PLAYER_KEY_PATTERN = /^[0-9a-f]{64}$/;
const PASSWORD_SALT_PATTERN = /^[0-9a-f]{32}$/;

function doGet() {
  return json_({ ok: false, error: 'Use POST to access a save.' });
}

function doPost(e) {
  const contents = e && e.postData && e.postData.contents;
  if (typeof contents !== 'string' || contents.length > MAX_SAVE_LENGTH + 1000) {
    return json_({ ok: false, error: 'Invalid request size' });
  }
  let body;
  try {
    body = JSON.parse(contents);
  } catch {
    return json_({ ok: false, error: 'Invalid JSON' });
  }
  const action = body?.action;
  const account = body?.account;
  const name = typeof account?.name === 'string' ? account.name.trim().normalize('NFC').toLowerCase() : '';
  if (account && !/^[\p{L}\p{N}][\p{L}\p{N}_-]{1,19}$/u.test(name)) {
    return json_({ ok: false, error: 'Invalid account format' });
  }
  if (account && action === 'loginParams') {
    const properties = PropertiesService.getScriptProperties();
    const credential = readPlayerCredential_(properties.getProperty('PLAYER_KEY:' + name));
    return json_({ ok: true, data: { salt: credential?.salt ?? null } });
  }
  if (account && (typeof account.key !== 'string' || !PLAYER_KEY_PATTERN.test(account.key))) {
    return json_({ ok: false, error: 'Invalid account format' });
  }
  if (action === 'registerPassword' &&
      (typeof account?.salt !== 'string' || !PASSWORD_SALT_PATTERN.test(account.salt))) {
    return json_({ ok: false, error: 'Invalid account format' });
  }
  if (!account && (typeof body?.id !== 'string' || !/^[0-9a-f]{32}$/.test(body.id))) {
    return json_({ ok: false, error: 'Invalid save ID' });
  }
  const { id, data, slot = 1, expectedSavedAt } = body;
  const writes = ['save', 'create', 'update'];
  const accountActions = ['register', 'registerPassword', 'login', 'victory', 'listSaves'];
  if (action !== 'read' && action !== 'delete' && !writes.includes(action) &&
      !(account && accountActions.includes(action))) {
    return json_({ ok: false, error: 'Unknown action' });
  }
  if (account && !isPlayerSlot_(slot)) return json_({ ok: false, error: 'Invalid save slot' });
  let dataJson;
  if (writes.includes(action)) {
    if (!data || !Number.isInteger(data.day) || data.day < 1 || data.day > 10) {
      return json_({ ok: false, error: 'Invalid save data' });
    }
    dataJson = JSON.stringify(data);
    if (dataJson.length > MAX_SAVE_LENGTH) return json_({ ok: false, error: 'Save is too large' });
  }

  const lock = LockService.getScriptLock();
  if (!lock.tryLock(5000)) return json_({ ok: false, error: 'Please retry' });
  try {
    if (account) return json_(handlePlayer_(name, account, action, data, dataJson, slot, expectedSavedAt));
    const sheet = getSheet_();
    const row = findRow_(sheet, id);
    if (action === 'read') {
      const saved = row ? JSON.parse(sheet.getRange(row, 3).getValue()) : null;
      return json_({ ok: true, data: saved });
    }
    if (action === 'delete') {
      if (row) sheet.deleteRow(row);
      SpreadsheetApp.flush();
      return json_({ ok: true, action: 'delete' });
    }
    if (action === 'create' && row) return json_({ ok: false, error: 'Save already exists' });
    if (action === 'update' && !row) return json_({ ok: false, error: 'Save not found' });
    const values = [id, new Date(), dataJson];
    // Keep the entire identifier as text, including identifiers made only of digits.
    const targetRow = row || sheet.getLastRow() + 1;
    sheet.getRange(targetRow, 1).setNumberFormat('@');
    sheet.getRange(targetRow, 1, 1, HEADERS.length).setValues([values]);
    SpreadsheetApp.flush();
    return json_({ ok: true, action: row ? 'update' : 'create' });
  } catch (error) {
    console.error(error);
    return json_({ ok: false, error: 'Unable to access the save' });
  } finally {
    lock.releaseLock();
  }
}

function readPlayerCredential_(value) {
  if (!value) return null;
  return value.startsWith('{') ? JSON.parse(value) : { hash: value, salt: null };
}

function handlePlayer_(name, account, action, data, dataJson, slot, expectedSavedAt) {
  const properties = PropertiesService.getScriptProperties();
  const credentialName = 'PLAYER_KEY:' + name;
  const hash = Utilities.base64Encode(Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, account.key));
  const stored = readPlayerCredential_(properties.getProperty(credentialName));
  const registering = action === 'register' || action === 'registerPassword';
  const salt = action === 'registerPassword' ? account.salt : null;
  const failure = { ok: false, error: 'Invalid account or key' };
  if (!registering && stored?.hash !== hash) return failure;
  if (registering && stored && (stored.hash !== hash || stored.salt !== salt)) {
    return { ok: false, error: 'Account already exists' };
  }
  const spreadsheet = openSaveSpreadsheet_();
  const players = getOrCreateSheet_(spreadsheet, 'Players', PLAYER_HEADERS);
  const row = findRow_(players, name);
  if (registering) {
    if (row && !stored) return { ok: false, error: 'Account already exists' };
    if (!stored) properties.setProperty(credentialName, salt ? JSON.stringify({ hash, salt }) : hash);
    if (!row) {
      const target = players.getLastRow() + 1;
      players.getRange(target, 1).setNumberFormat('@');
      players.getRange(target, 1, 1, 2).setValues([[name, new Date()]]);
      SpreadsheetApp.flush();
    }
    return { ok: true };
  }
  if (!row) return failure;
  if (action === 'login') return { ok: true };
  if (action === 'victory') return recordVictory_(spreadsheet, name, data);

  const slots = readPlayerSlots_(players, row);
  const previousSave = slots[slot - 1];
  if (action === 'listSaves') return { ok: true, data: slots.map(playerSlotInfo_) };
  if (action === 'read') return { ok: true, data: previousSave ? JSON.parse(previousSave[3]) : null };
  if (expectedSavedAt !== undefined && expectedSavedAt !== playerSlotInfo_(previousSave, slot - 1).savedAt) {
    return { ok: false, error: 'Save has changed' };
  }
  if (action === 'delete') {
    if (previousSave) {
      slots[slot - 1] = null;
      writePlayerSlots_(players, row, slots);
    }
    return { ok: true, action: 'delete' };
  }
  if (action === 'create' && previousSave) return { ok: false, error: 'Save already exists' };
  if (action === 'update' && !previousSave) return { ok: false, error: 'Save not found' };
  if (!['day', 'night'].includes(data.phase)) return { ok: false, error: 'Invalid save data' };
  const atNight = data.phase === 'night';
  slots[slot - 1] = [atNight ? data.day : data.day - 1, atNight ? '夜晚' : '白天', new Date(), dataJson];
  writePlayerSlots_(players, row, slots);
  return { ok: true, action: previousSave ? 'update' : 'create' };
}

function isPlayerSlot_(slot) {
  return Number.isInteger(slot) && slot >= 1 && slot <= PLAYER_SLOT_COUNT;
}

function readPlayerSlots_(sheet, row) {
  const width = Math.min(sheet.getMaxColumns() - 2, SLOT_FIELDS.length * (PLAYER_SLOT_COUNT + 1));
  const [cells] = sheet.getRange(row, 3, 1, width).getValues();
  const slots = Array.from({ length: PLAYER_SLOT_COUNT }, (_, index) => {
    const offset = (index + 1) * SLOT_FIELDS.length;
    const values = cells.slice(offset, offset + SLOT_FIELDS.length);
    return values[3] ? values : null;
  });
  if (!slots.some(Boolean) && cells[3]) slots[0] = cells.slice(0, SLOT_FIELDS.length);
  return slots;
}

function playerSlotInfo_(values, index) {
  const date = values?.[2] ? new Date(values[2]) : null;
  return {
    slot: index + 1,
    occupied: Boolean(values),
    night: values?.[0] ?? null,
    phase: values?.[1] ?? '',
    savedAt: date && Number.isFinite(date.getTime()) ? date.toISOString() : null
  };
}

function writePlayerSlots_(sheet, row, slots) {
  const blank = ['', '', '', ''];
  const newest = slots.filter(Boolean).sort((a, b) => new Date(b[2]) - new Date(a[2]))[0];
  const cells = [...(newest || blank), ...slots.flatMap(values => values || blank)];
  const lastColumn = 2 + cells.length;
  const currentColumns = sheet.getMaxColumns();
  if (currentColumns < lastColumn) sheet.insertColumnsAfter(currentColumns, lastColumn - currentColumns);
  if (!sheet.getRange(1, PLAYER_HEADERS.length + 1).getValue()) {
    const headers = slots.flatMap((_, index) => SLOT_FIELDS.map(label => '存檔 ' + (index + 1) + ' ' + label));
    sheet.getRange(1, PLAYER_HEADERS.length + 1, 1, headers.length).setValues([headers]);
  }
  sheet.getRange(row, 3, 1, cells.length).setValues([cells]);
  SpreadsheetApp.flush();
}

function recordVictory_(spreadsheet, name, data) {
  const difficulty = { easy: '簡單', medium: '中等', hard: '困難' };
  if (typeof data?.runId !== 'string' || !/^[0-9a-f]{32}$/.test(data.runId) ||
      !Object.prototype.hasOwnProperty.call(difficulty, data.difficulty) ||
      !Number.isSafeInteger(data.seconds) || data.seconds < 0 ||
      !Number.isSafeInteger(data.enemies) || data.enemies < 1) {
    return { ok: false, error: 'Invalid victory data' };
  }
  const sheet = getOrCreateSheet_(spreadsheet, 'Victories', VICTORY_HEADERS);
  const recordId = name + ':' + data.runId;
  if (!findRow_(sheet, recordId)) {
    const row = sheet.getLastRow() + 1;
    sheet.getRange(row, 2).setNumberFormat('@');
    sheet.getRange(row, 1, 1, VICTORY_HEADERS.length)
      .setValues([[recordId, name, difficulty[data.difficulty], data.seconds, data.enemies, new Date()]]);
    SpreadsheetApp.flush();
  }
  return { ok: true };
}

function openSaveSpreadsheet_() {
  const id = PropertiesService.getScriptProperties().getProperty('SPREADSHEET_ID')?.trim();
  if (!id || !/^[\w-]+$/.test(id)) {
    throw new Error('請在專案設定的指令碼屬性填入 SPREADSHEET_ID，也就是試算表網址中 /d/ 和 /edit 之間的部分。');
  }
  return SpreadsheetApp.openById(id);
}

function checkSpreadsheetConnection() {
  const spreadsheet = openSaveSpreadsheet_();
  console.log('已連上 Google 試算表：' + spreadsheet.getName());
}

function getSheet_() {
  return getOrCreateSheet_(openSaveSpreadsheet_(), SAVE_SHEET_NAME, HEADERS);
}

function getOrCreateSheet_(spreadsheet, name, headers) {
  let sheet = spreadsheet.getSheetByName(name);
  if (!sheet) sheet = spreadsheet.insertSheet(name);
  if (sheet.getLastRow() === 0) sheet.appendRow(headers);
  return sheet;
}

function findRow_(sheet, id) {
  const lastRow = sheet.getLastRow();
  if (lastRow < 2) return 0;
  const match = sheet.getRange(2, 1, lastRow - 1, 1)
    .createTextFinder(String(id)).matchEntireCell(true).matchCase(true).findNext();
  return match ? match.getRow() : 0;
}

function json_(value) {
  return ContentService.createTextOutput(JSON.stringify(value))
    .setMimeType(ContentService.MimeType.JSON);
}
