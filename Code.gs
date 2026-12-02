/**
 * 城堡守衛戰存檔 API
 * 將此檔案貼入綁定 Google Sheet 的 Apps Script 專案，再部署為網頁應用程式。
 * 表格欄位：saveId、updatedAt、dataJson。
 */
const SAVE_SHEET_NAME = 'GameSaves';
const HEADERS = ['saveId', 'updatedAt', 'dataJson'];
const MAX_SAVE_LENGTH = 45000;

function doGet() {
  return json_({ ok: false, error: 'Use POST to access a save.' });
}

function doPost(e) {
  const contents = e && e.postData && e.postData.contents;
  if (typeof contents !== 'string' || contents.length > MAX_SAVE_LENGTH + 200) {
    return json_({ ok: false, error: 'Invalid request size' });
  }
  let body;
  try {
    body = JSON.parse(contents);
  } catch {
    return json_({ ok: false, error: 'Invalid JSON' });
  }
  if (!body || typeof body.id !== 'string' || !/^[0-9a-f]{32}$/.test(body.id)) {
    return json_({ ok: false, error: 'Invalid save ID' });
  }
  const { id, action, data } = body;
  const writes = ['save', 'create', 'update'];
  if (action !== 'read' && action !== 'delete' && !writes.includes(action)) {
    return json_({ ok: false, error: 'Unknown action' });
  }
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
  } catch {
    return json_({ ok: false, error: 'Unable to access the save' });
  } finally {
    lock.releaseLock();
  }
}

function getSheet_() {
  const spreadsheet = SpreadsheetApp.getActiveSpreadsheet();
  if (!spreadsheet) throw new Error('Bind this Apps Script project to a Google Sheet.');
  let sheet = spreadsheet.getSheetByName(SAVE_SHEET_NAME);
  if (!sheet) sheet = spreadsheet.insertSheet(SAVE_SHEET_NAME);
  if (sheet.getLastRow() === 0) sheet.appendRow(HEADERS);
  return sheet;
}

function findRow_(sheet, id) {
  const lastRow = sheet.getLastRow();
  if (lastRow < 2) return 0;
  const match = sheet.getRange(2, 1, lastRow - 1, 1)
    .createTextFinder(String(id)).matchEntireCell(true).findNext();
  return match ? match.getRow() : 0;
}

function json_(value) {
  return ContentService.createTextOutput(JSON.stringify(value))
    .setMimeType(ContentService.MimeType.JSON);
}
