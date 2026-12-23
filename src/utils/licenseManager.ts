import { APP_VERSION } from '../version';

export const LICENSE_SHEET_NAME = 'QUẢN LÝ BẢN QUYỀN BHT MATRIX';
export const LICENSE_TAB_NAME = 'DanhSachKey';
export const LICENSE_MENU_TITLE = '🔑 Quản Lý Key BHT';

/**
 * URL Google Apps Script Web App mặc định (kết thúc bằng /exec).
 * Sau khi triển khai Web App từ Google Sheet "QUẢN LÝ BẢN QUYỀN BHT MATRIX",
 * tác giả có thể dán link vào đây (rồi build phát hành) HOẶC dán trực tiếp
 * trong mục "Kết nối Google Sheet (Apps Script)" ở Menu 6.
 */
export const DEFAULT_LICENSE_SCRIPT_URL =
  'https://script.google.com/macros/s/AKfycbyeNzfuvr8gTkEhvco7Ua-eloxybBrNsYNOBCI5ZefQHON6SjwF5ygr4Pkij0GfDSM/exec';

export const LICENSE_STATE_STORAGE_KEY = 'bht_matrix_license_state';
export const LICENSE_SCRIPT_URL_STORAGE_KEY = 'bht_matrix_license_script_url';
export const LICENSE_HWID_STORAGE_KEY = 'bht_matrix_device_hwid';

export const LICENSE_SHEET_COLUMNS = [
  { col: 'A', name: 'Mã Key', desc: 'Mã bản quyền duy nhất (VD: BHT-7F9A-2C4D-8E1B)' },
  { col: 'B', name: 'Tên khách hàng', desc: 'Họ tên giáo viên / đơn vị sử dụng' },
  { col: 'C', name: 'SĐT / Email', desc: 'Số điện thoại hoặc email liên hệ' },
  { col: 'D', name: 'Trạng thái', desc: 'Chưa kích hoạt | Đang hoạt động | Đã khóa | Hết hạn' },
  { col: 'E', name: 'Số ngày (0=Vĩnh viễn)', desc: 'Số ngày sử dụng kể từ lúc kích hoạt (nhập 0 = Vĩnh viễn)' },
  { col: 'F', name: 'Ngày hết hạn', desc: 'Hệ thống tự tính khi kích hoạt (hoặc ghi "Vĩnh viễn")' },
  { col: 'G', name: 'Mã máy (HWID)', desc: 'Tự động khóa chặt theo thiết bị kích hoạt đầu tiên' },
  { col: 'H', name: 'Ngày kích hoạt', desc: 'Thời điểm người dùng kích hoạt Key lần đầu' },
  { col: 'I', name: 'Lần cuối kiểm tra', desc: 'Cập nhật mỗi khi phần mềm xác thực bản quyền' },
  { col: 'J', name: 'Ghi chú', desc: 'Ghi chú thêm của tác giả (gói cafe, nguồn cấp...)' },
] as const;

export interface LicenseInfo {
  active: boolean;
  status: 'unactivated' | 'active' | 'expired' | 'locked' | 'mismatch';
  licenseKey: string;
  customerName?: string;
  contact?: string;
  durationDays?: number;
  activatedAt?: string;
  expiresAt?: string;
  hwid: string;
  lastCheckedAt?: string;
  note?: string;
  scriptUrl?: string;
  message?: string;
}

export interface LicenseActionResult {
  ok: boolean;
  code?: string;
  message: string;
  license?: LicenseInfo;
}

export function maskLicenseKey(key: string): string {
  const clean = String(key || '').trim();
  if (clean.length <= 8) return clean;
  const parts = clean.split('-');
  if (parts.length >= 3) {
    return `${parts[0]}-${'*'.repeat(Math.max(4, parts[1].length))}-${parts.slice(2).join('-')}`;
  }
  return `${clean.slice(0, 4)}****${clean.slice(-4)}`;
}

export function normalizeAppsScriptUrl(rawUrl: string): string {
  const trimmed = String(rawUrl || '').trim();
  if (!trimmed) return '';
  try {
    const u = new URL(trimmed);
    if (u.protocol !== 'https:' && u.protocol !== 'http:') return '';
    return u.toString();
  } catch {
    return '';
  }
}

export function getSavedLicenseScriptUrl(): string {
  if (typeof window === 'undefined') return DEFAULT_LICENSE_SCRIPT_URL;
  return (
    localStorage.getItem(LICENSE_SCRIPT_URL_STORAGE_KEY) ||
    DEFAULT_LICENSE_SCRIPT_URL ||
    ''
  ).trim();
}

export function saveLicenseScriptUrl(url: string): void {
  if (typeof window === 'undefined') return;
  const clean = String(url || '').trim();
  if (clean) {
    localStorage.setItem(LICENSE_SCRIPT_URL_STORAGE_KEY, clean);
  } else {
    localStorage.removeItem(LICENSE_SCRIPT_URL_STORAGE_KEY);
  }
}

export function getOrCreateClientHwid(): string {
  if (typeof window === 'undefined') return 'BHT-NODE-SERVER';
  const saved = localStorage.getItem(LICENSE_HWID_STORAGE_KEY);
  if (saved && saved.trim().length >= 8) return saved.trim();

  // Tạo mã định danh ổn định trên trình duyệt hiện tại
  const nav = typeof navigator !== 'undefined' ? navigator : null;
  const seed = [
    nav?.userAgent || '',
    nav?.language || '',
    nav?.platform || '',
    typeof screen !== 'undefined' ? `${screen.width}x${screen.height}` : '',
    String(Date.now()),
    Math.random().toString(36).slice(2, 10),
  ].join('|');

  let h1 = 0x811c9dc5;
  let h2 = 0x9e3779b9;
  for (let i = 0; i < seed.length; i++) {
    const c = seed.charCodeAt(i);
    h1 ^= c;
    h1 = Math.imul(h1, 0x01000193);
    h2 ^= (c << 5) ^ i;
    h2 = Math.imul(h2, 0x85ebca6b);
  }
  const seg1 = (h1 >>> 0).toString(16).toUpperCase().padStart(8, '0').slice(0, 4);
  const seg2 = ((h1 >>> 16) ^ (h2 >>> 0)).toString(16).toUpperCase().padStart(8, '0').slice(0, 4);
  const seg3 = (h2 >>> 0).toString(16).toUpperCase().padStart(8, '0').slice(4, 8);
  const hwid = `BHT-WEB-${seg1}-${seg2}-${seg3}`;
  try {
    localStorage.setItem(LICENSE_HWID_STORAGE_KEY, hwid);
  } catch {
    // Ignore storage quota issues
  }
  return hwid;
}

export function loadSavedLicenseInfo(): LicenseInfo {
  const fallbackHwid = getOrCreateClientHwid();
  if (typeof window === 'undefined') {
    return { active: false, status: 'unactivated', licenseKey: '', hwid: fallbackHwid };
  }
  try {
    const raw = localStorage.getItem(LICENSE_STATE_STORAGE_KEY);
    if (!raw) {
      return { active: false, status: 'unactivated', licenseKey: '', hwid: fallbackHwid };
    }
    const parsed = JSON.parse(raw);
    return {
      active: Boolean(parsed?.active),
      status: parsed?.status || (parsed?.active ? 'active' : 'unactivated'),
      licenseKey: String(parsed?.licenseKey || ''),
      customerName: String(parsed?.customerName || ''),
      contact: String(parsed?.contact || ''),
      durationDays: typeof parsed?.durationDays === 'number' ? parsed.durationDays : undefined,
      activatedAt: String(parsed?.activatedAt || ''),
      expiresAt: String(parsed?.expiresAt || ''),
      hwid: String(parsed?.hwid || fallbackHwid),
      lastCheckedAt: String(parsed?.lastCheckedAt || ''),
      note: String(parsed?.note || ''),
      scriptUrl: String(parsed?.scriptUrl || ''),
      message: String(parsed?.message || ''),
    };
  } catch {
    return { active: false, status: 'unactivated', licenseKey: '', hwid: fallbackHwid };
  }
}

export function saveLicenseInfo(info: LicenseInfo): void {
  if (typeof window === 'undefined') return;
  try {
    localStorage.setItem(LICENSE_STATE_STORAGE_KEY, JSON.stringify(info));
    if (info.hwid) {
      localStorage.setItem(LICENSE_HWID_STORAGE_KEY, info.hwid);
    }
  } catch {
    // Ignore storage error
  }
}

export function clearSavedLicenseInfo(): void {
  if (typeof window === 'undefined') return;
  try {
    localStorage.removeItem(LICENSE_STATE_STORAGE_KEY);
  } catch {
    // Ignore
  }
}

/**
 * Gọi Google Apps Script trực tiếp từ trình duyệt (dùng text/plain để tránh preflight OPTIONS CORS).
 */
export async function callLicenseAppsScriptDirect(
  scriptUrl: string,
  payload: {
    action: 'ping' | 'activate' | 'verify';
    licenseKey?: string;
    hwid?: string;
  }
): Promise<any> {
  const cleanUrl = normalizeAppsScriptUrl(scriptUrl);
  if (!cleanUrl) {
    throw new Error('Chưa cấu hình đường dẫn Google Apps Script (/exec) hợp lệ.');
  }

  if (payload.action === 'ping') {
    const sep = cleanUrl.includes('?') ? '&' : '?';
    const res = await fetch(`${cleanUrl}${sep}action=ping&_t=${Date.now()}`, {
      method: 'GET',
      redirect: 'follow',
    });
    if (!res.ok) {
      throw new Error(`Không kết nối được Apps Script (HTTP ${res.status}).`);
    }
    return await res.json();
  }

  const res = await fetch(cleanUrl, {
    method: 'POST',
    headers: {
      // Dùng text/plain để Google Apps Script nhận trực tiếp không bị chặn CORS preflight trên Web tĩnh
      'Content-Type': 'text/plain;charset=utf-8',
    },
    redirect: 'follow',
    body: JSON.stringify({
      ...payload,
      sheetName: LICENSE_SHEET_NAME,
      tabName: LICENSE_TAB_NAME,
      appName: 'BHT MATRIX',
      appVersion: APP_VERSION,
    }),
  });

  if (!res.ok) {
    throw new Error(`Lỗi phản hồi từ Google Apps Script (HTTP ${res.status}).`);
  }
  const text = await res.text();
  try {
    return JSON.parse(text);
  } catch {
    throw new Error(
      'Google Apps Script chưa trả về JSON hợp lệ. Kiểm tra lại bước Triển khai (Deploy → Web app → Ai có quyền truy cập: Bất kỳ ai / Anyone).'
    );
  }
}

/**
 * Gọi API backend Node/Windows nếu server hiện tại đã hỗ trợ tuyến /api/license/*;
 * trả về handled=false khi chạy Web tĩnh hoặc backend cũ (404/non-JSON) để fallback gọi trực tiếp Apps Script.
 */
export async function postBackendLicenseApi(
  endpoint: '/api/license/ping' | '/api/license/activate' | '/api/license/verify',
  body: Record<string, unknown>,
  baseUrl = ''
): Promise<{ handled: boolean; ok: boolean; payload: any }> {
  try {
    const target = baseUrl ? `${baseUrl.replace(/\/+$/, '')}${endpoint}` : endpoint;
    const resp = await fetch(target, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    });
    const isMissingApi =
      resp.status === 404 || resp.status === 405 || resp.status === 501 || resp.status === 502;
    const ctype = resp.headers.get('content-type') || '';
    if (isMissingApi || !ctype.includes('application/json')) {
      return { handled: false, ok: false, payload: null };
    }
    const payload = await resp.json();
    const errText = String(payload?.error || '');
    if (errText.includes('Không tìm thấy đường dẫn API')) {
      return { handled: false, ok: false, payload: null };
    }
    return { handled: true, ok: resp.ok, payload };
  } catch {
    return { handled: false, ok: false, payload: null };
  }
}

/**
 * Mã Google Apps Script hoàn chỉnh (Code.gs) dành cho Google Sheet:
 * "QUẢN LÝ BẢN QUYỀN BHT MATRIX" (Tab "DanhSachKey", 10 cột chuẩn).
 */
export const GOOGLE_SHEET_APPS_SCRIPT_CODE = `/**
 * =========================================================================
 * GOOGLE APPS SCRIPT - QUẢN LÝ BẢN QUYỀN BHT MATRIX
 * Tên Google Sheet: QUẢN LÝ BẢN QUYỀN BHT MATRIX
 * Tên trang tính (Tab): DanhSachKey
 * Cấu trúc 10 cột:
 * A: Mã Key | B: Tên khách hàng | C: SĐT / Email | D: Trạng thái
 * E: Số ngày (0=Vĩnh viễn) | F: Ngày hết hạn | G: Mã máy (HWID)
 * H: Ngày kích hoạt | I: Lần cuối kiểm tra | J: Ghi chú
 * =========================================================================
 */

const SHEET_TITLE = 'QUẢN LÝ BẢN QUYỀN BHT MATRIX';
const TAB_NAME = 'DanhSachKey';
const HEADERS = [
  'Mã Key',
  'Tên khách hàng',
  'SĐT / Email',
  'Trạng thái',
  'Số ngày (0=Vĩnh viễn)',
  'Ngày hết hạn',
  'Mã máy (HWID)',
  'Ngày kích hoạt',
  'Lần cuối kiểm tra',
  'Ghi chú',
];

function onOpen() {
  SpreadsheetApp.getUi()
    .createMenu('🔑 Quản Lý Key BHT')
    .addItem('1. Khởi tạo bảng QUẢN LÝ BẢN QUYỀN BHT MATRIX', 'initLicenseSheet')
    .addSeparator()
    .addItem('➕ Tạo Key mới (Nhập thông tin)', 'promptCreateSingleKey')
    .addItem('⚡ Tạo nhanh 5 Key dùng thử (30 ngày)', 'createBatch30DaysKeys')
    .addItem('♾️ Tạo nhanh 1 Key Vĩnh viễn (0 ngày)', 'createLifetimeKey')
    .addSeparator()
    .addItem('🔄 Reset Mã máy (HWID) dòng đang chọn', 'resetSelectedRowHwid')
    .addItem('🔒 Khóa / Mở khóa Key dòng đang chọn', 'toggleLockSelectedRow')
    .addItem('⏰ Quét & đánh dấu Key hết hạn', 'scanExpiredKeys')
    .addToUi();
}

function getOrCreateLicenseTab_() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  let sheet = ss.getSheetByName(TAB_NAME);
  if (!sheet) {
    sheet = ss.insertSheet(TAB_NAME);
  }
  return sheet;
}

function initLicenseSheet() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  try {
    if (ss.getName() !== SHEET_TITLE) {
      ss.rename(SHEET_TITLE);
    }
  } catch (e) {}

  const sheet = getOrCreateLicenseTab_();
  const headerRange = sheet.getRange(1, 1, 1, HEADERS.length);
  headerRange.setValues([HEADERS]);
  headerRange
    .setBackground('#1e3a8a')
    .setFontColor('#ffffff')
    .setFontWeight('bold')
    .setHorizontalAlignment('center')
    .setVerticalAlignment('middle');
  sheet.setRowHeight(1, 34);
  sheet.setFrozenRows(1);

  const widths = [195, 190, 175, 135, 155, 145, 195, 145, 150, 210];
  widths.forEach((w, idx) => sheet.setColumnWidth(idx + 1, w));

  // Dropdown trạng thái cho cột D (từ dòng 2 tới dòng 1000)
  const statusRule = SpreadsheetApp.newDataValidation()
    .requireValueInList(['Chưa kích hoạt', 'Đang hoạt động', 'Đã khóa', 'Hết hạn'], true)
    .setAllowInvalid(false)
    .build();
  sheet.getRange('D2:D1000').setDataValidation(statusRule);
  sheet.getRange('E2:E1000').setHorizontalAlignment('center');

  SpreadsheetApp.getUi().alert(
    'Đã khởi tạo xong bảng "' + SHEET_TITLE + '" (Tab: ' + TAB_NAME + ') với đầy đủ 10 cột chuẩn!'
  );
}

function generateRandomKey_() {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  const seg = () => {
    let out = '';
    for (let i = 0; i < 4; i++) {
      out += chars.charAt(Math.floor(Math.random() * chars.length));
    }
    return out;
  };
  return 'BHT-' + seg() + '-' + seg() + '-' + seg();
}

function appendLicenseRow_(customer, contact, days, note) {
  const sheet = getOrCreateLicenseTab_();
  if (sheet.getLastRow() === 0) initLicenseSheet();
  const key = generateRandomKey_();
  sheet.appendRow([
    key,
    customer || '',
    contact || '',
    'Chưa kích hoạt',
    Number(days) || 0,
    '',
    '',
    '',
    '',
    note || '',
  ]);
  return key;
}

function promptCreateSingleKey() {
  const ui = SpreadsheetApp.getUi();
  const nameResp = ui.prompt('Tạo Key Bản Quyền Mới', 'Nhập Tên khách hàng / Trường:', ui.ButtonSet.OK_CANCEL);
  if (nameResp.getSelectedButton() !== ui.Button.OK) return;
  const contactResp = ui.prompt('Thông tin liên hệ', 'Nhập SĐT hoặc Email khách hàng:', ui.ButtonSet.OK_CANCEL);
  if (contactResp.getSelectedButton() !== ui.Button.OK) return;
  const daysResp = ui.prompt('Thời hạn sử dụng (Số ngày)', 'Nhập số ngày (nhập 0 = Vĩnh viễn, 30 = 1 tháng, 365 = 1 năm):', ui.ButtonSet.OK_CANCEL);
  if (daysResp.getSelectedButton() !== ui.Button.OK) return;

  const days = Math.max(0, parseInt(daysResp.getResponseText().trim(), 10) || 0);
  const newKey = appendLicenseRow_(nameResp.getResponseText().trim(), contactResp.getResponseText().trim(), days, '');
  ui.alert('Tạo Key thành công!\\n\\nMã Key: ' + newKey + '\\nThời hạn: ' + (days === 0 ? 'Vĩnh viễn' : days + ' ngày'));
}

function createBatch30DaysKeys() {
  const keys = [];
  for (let i = 0; i < 5; i++) {
    keys.push(appendLicenseRow_('', '', 30, 'Gói 30 ngày tạo nhanh'));
  }
  SpreadsheetApp.getUi().alert('Đã tạo 5 Key (30 ngày):\\n\\n' + keys.join('\\n'));
}

function createLifetimeKey() {
  const ui = SpreadsheetApp.getUi();
  const nameResp = ui.prompt('Tạo Key Vĩnh Viễn (0 ngày)', 'Nhập Tên khách hàng (có thể bỏ trống):', ui.ButtonSet.OK_CANCEL);
  if (nameResp.getSelectedButton() !== ui.Button.OK) return;
  const key = appendLicenseRow_(nameResp.getResponseText().trim(), '', 0, 'Bản quyền vĩnh viễn');
  ui.alert('Key Vĩnh viễn mới:\\n\\n' + key);
}

function resetSelectedRowHwid() {
  const sheet = getOrCreateLicenseTab_();
  const row = sheet.getActiveRange().getRow();
  if (row < 2) {
    SpreadsheetApp.getUi().alert('Vui lòng chọn một dòng Key từ dòng 2 trở xuống.');
    return;
  }
  sheet.getRange(row, 7).setValue('');
  const statusVal = String(sheet.getRange(row, 4).getValue() || '');
  if (statusVal !== 'Đã khóa' && statusVal !== 'Hết hạn') {
    sheet.getRange(row, 4).setValue('Chưa kích hoạt');
  }
  SpreadsheetApp.getUi().alert('Đã xóa Mã máy (HWID) ở dòng ' + row + '. Khách hàng có thể kích hoạt lại trên máy mới.');
}

function toggleLockSelectedRow() {
  const sheet = getOrCreateLicenseTab_();
  const row = sheet.getActiveRange().getRow();
  if (row < 2) {
    SpreadsheetApp.getUi().alert('Vui lòng chọn một dòng Key từ dòng 2 trở xuống.');
    return;
  }
  const cell = sheet.getRange(row, 4);
  const current = String(cell.getValue() || '');
  const next = current === 'Đã khóa' ? 'Đang hoạt động' : 'Đã khóa';
  cell.setValue(next);
  SpreadsheetApp.getUi().alert('Đã đổi trạng thái dòng ' + row + ' thành: ' + next);
}

function formatVnDate_(date, withTime) {
  return Utilities.formatDate(date, 'Asia/Ho_Chi_Minh', withTime ? 'dd/MM/yyyy HH:mm' : 'dd/MM/yyyy');
}

function parseSheetDate_(val) {
  if (!val) return null;
  if (Object.prototype.toString.call(val) === '[object Date]' && !isNaN(val.getTime())) {
    return val;
  }
  const s = String(val).trim();
  if (!s || s.toLowerCase().includes('vĩnh viễn')) return null;
  const m = s.match(/^(\\d{1,2})\\/(\\d{1,2})\\/(\\d{4})(?:\\s+(\\d{1,2}):(\\d{1,2}))?/);
  if (m) {
    return new Date(Number(m[3]), Number(m[2]) - 1, Number(m[1]), Number(m[4] || 23), Number(m[5] || 59), 59);
  }
  const parsed = new Date(s);
  return isNaN(parsed.getTime()) ? null : parsed;
}

function scanExpiredKeys() {
  const sheet = getOrCreateLicenseTab_();
  const lastRow = sheet.getLastRow();
  if (lastRow < 2) return;
  const now = new Date();
  let count = 0;
  const values = sheet.getRange(2, 1, lastRow - 1, 10).getValues();
  for (let i = 0; i < values.length; i++) {
    const expDate = parseSheetDate_(values[i][5]);
    if (expDate && expDate.getTime() < now.getTime() && values[i][3] !== 'Đã khóa') {
      sheet.getRange(i + 2, 4).setValue('Hết hạn');
      count++;
    }
  }
  SpreadsheetApp.getUi().alert('Đã quét xong! Có ' + count + ' Key hết hạn được cập nhật trạng thái.');
}

function jsonOut_(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(ContentService.MimeType.JSON);
}

function handleLicenseRequest_(params) {
  const action = String(params.action || 'verify').trim().toLowerCase();
  if (action === 'ping') {
    const sheet = getOrCreateLicenseTab_();
    return jsonOut_({
      ok: true,
      sheetTitle: SpreadsheetApp.getActiveSpreadsheet().getName(),
      tabName: sheet.getName(),
      totalKeys: Math.max(0, sheet.getLastRow() - 1),
      message: 'Kết nối thành công tới Google Sheet ' + SHEET_TITLE,
    });
  }

  const keyInput = String(params.licenseKey || '').trim().toUpperCase();
  const hwidInput = String(params.hwid || '').trim();
  if (!keyInput) {
    return jsonOut_({ ok: false, code: 'EMPTY_KEY', message: 'Vui lòng nhập Mã Key bản quyền.' });
  }
  if (!hwidInput) {
    return jsonOut_({ ok: false, code: 'EMPTY_HWID', message: 'Thiếu thông tin Mã máy (HWID).' });
  }

  const lock = LockService.getScriptLock();
  lock.waitLock(10000);
  try {
    const sheet = getOrCreateLicenseTab_();
    const lastRow = sheet.getLastRow();
    if (lastRow < 2) {
      return jsonOut_({ ok: false, code: 'NOT_FOUND', message: 'Chưa có dữ liệu Key nào trong ' + TAB_NAME + '.' });
    }

    const rows = sheet.getRange(2, 1, lastRow - 1, 10).getValues();
    let foundIndex = -1;
    for (let i = 0; i < rows.length; i++) {
      if (String(rows[i][0] || '').trim().toUpperCase() === keyInput) {
        foundIndex = i;
        break;
      }
    }
    if (foundIndex === -1) {
      return jsonOut_({ ok: false, code: 'NOT_FOUND', message: 'Mã Key không tồn tại trên hệ thống ' + SHEET_TITLE + '.' });
    }

    const rowNum = foundIndex + 2;
    const row = rows[foundIndex];
    const status = String(row[3] || '').trim();
    const durationDays = Math.max(0, Number(row[4]) || 0);
    const savedExp = row[5];
    const savedHwid = String(row[6] || '').trim();
    const savedActivatedAt = row[7] ? String(row[7]).trim() : '';
    const note = String(row[9] || '').trim();

    if (status === 'Đã khóa') {
      return jsonOut_({ ok: false, code: 'LOCKED', message: 'Mã Key này đã bị khóa bởi quản trị viên.' });
    }

    if (savedHwid && savedHwid !== hwidInput) {
      return jsonOut_({
        ok: false,
        code: 'HWID_MISMATCH',
        message: 'Mã Key này đã kích hoạt trên thiết bị khác (' + savedHwid + '). Liên hệ tác giả để Reset HWID nếu đổi máy.',
      });
    }

    const now = new Date();
    const nowTimeText = formatVnDate_(now, true);
    let finalActivatedAt = savedActivatedAt;
    let finalExpiresText = savedExp
      ? Object.prototype.toString.call(savedExp) === '[object Date]'
        ? formatVnDate_(savedExp, false)
        : String(savedExp).trim()
      : '';

    // Kiểm tra hết hạn nếu không phải Vĩnh viễn (0 ngày)
    if (durationDays > 0 && finalExpiresText) {
      const expDateObj = parseSheetDate_(savedExp);
      if (expDateObj && expDateObj.getTime() < now.getTime()) {
        sheet.getRange(rowNum, 4).setValue('Hết hạn');
        sheet.getRange(rowNum, 9).setValue(nowTimeText);
        return jsonOut_({ ok: false, code: 'EXPIRED', message: 'Mã Key đã hết hạn vào ngày ' + finalExpiresText + '.' });
      }
    }

    // Lần đầu kích hoạt -> ghi Ngày kích hoạt, Ngày hết hạn & khóa vào Mã máy (HWID)
    if (!finalActivatedAt || !savedHwid) {
      if (!finalActivatedAt) finalActivatedAt = nowTimeText;
      if (durationDays === 0) {
        finalExpiresText = 'Vĩnh viễn';
      } else if (!finalExpiresText) {
        const expDate = new Date(now.getTime() + durationDays * 24 * 60 * 60 * 1000);
        finalExpiresText = formatVnDate_(expDate, false);
      }
      sheet.getRange(rowNum, 4).setValue('Đang hoạt động');
      sheet.getRange(rowNum, 6).setValue(finalExpiresText);
      sheet.getRange(rowNum, 7).setValue(hwidInput);
      sheet.getRange(rowNum, 8).setValue(finalActivatedAt);
    }

    sheet.getRange(rowNum, 9).setValue(nowTimeText);

    return jsonOut_({
      ok: true,
      code: 'ACTIVE',
      status: 'active',
      licenseKey: String(row[0] || keyInput).trim(),
      customerName: String(row[1] || '').trim(),
      contact: String(row[2] || '').trim(),
      durationDays: durationDays,
      expiresAt: finalExpiresText || (durationDays === 0 ? 'Vĩnh viễn' : ''),
      hwid: hwidInput,
      activatedAt: finalActivatedAt,
      lastCheckedAt: nowTimeText,
      note: note,
      message: action === 'activate' ? 'Kích hoạt bản quyền thành công!' : 'Bản quyền đang hoạt động hợp lệ.',
    });
  } finally {
    lock.releaseLock();
  }
}

function doGet(e) {
  return handleLicenseRequest_((e && e.parameter) || {});
}

function doPost(e) {
  let payload = {};
  try {
    if (e && e.postData && e.postData.contents) {
      payload = JSON.parse(e.postData.contents);
    }
  } catch (err) {
    return jsonOut_({ ok: false, code: 'BAD_JSON', message: 'Dữ liệu gửi lên không đúng định dạng JSON.' });
  }
  return handleLicenseRequest_(payload);
}
`;
