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

export const DEFAULT_TRIAL_DAYS = 7;

export const LICENSE_STATE_STORAGE_KEY = 'bht_matrix_license_state';
export const LICENSE_TRIAL_ANCHOR_KEY = 'bht_matrix_trial_anchor';
export const LICENSE_SCRIPT_URL_STORAGE_KEY = 'bht_matrix_license_script_url';
export const LICENSE_HWID_STORAGE_KEY = 'bht_matrix_device_hwid';
export const LICENSE_FINGERPRINT_STORAGE_KEY = 'bht_matrix_device_fp';
export const LICENSE_PERSIST_DB_NAME = 'BHTMatrixLicenseDB';
export const LICENSE_PERSIST_STORE_NAME = 'anchors';
export const LICENSE_CACHE_NAME = 'bht-matrix-sys-v1';
export const LICENSE_CACHE_REQ_PATH = '/__bht_license_anchor_v1.json';
export const LICENSE_COOKIE_NAME = 'bht_mt_anchor';

const ONE_DAY_MS = 24 * 60 * 60 * 1000;
const CLOCK_ROLLBACK_TOLERANCE_MS = 5 * 60 * 1000;
const CLIENT_ANCHOR_PEPPER = 'BHT-MATRIX::GDPT2018::CLIENT-GUARD::v1.2.7';

export type LicenseStatus =
  | 'trial'
  | 'trial_expired'
  | 'active'
  | 'expired'
  | 'locked'
  | 'mismatch'
  | 'unactivated';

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
  status: LicenseStatus;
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
  // Trial, anti-tamper & access tracking
  trialStartedAtMs?: number;
  trialExpiresAtMs?: number;
  trialDaysRemaining?: number;
  trialUsed?: boolean;
  lastSeenMs?: number;
  clockTampered?: boolean;
  accessAllowed?: boolean;
  daysRemaining?: number | null;
  serverNowMs?: number;
}

export interface SignedClientTrialAnchor {
  v: 1;
  fp: string;
  hwid: string;
  tStart: number;
  tEnd: number;
  tUsed: boolean;
  lSeen: number;
  lKey: string;
  lStat: LicenseStatus;
  lExp: string;
  lDur?: number;
  lAct?: string;
  lCust?: string;
  lCont?: string;
  lChk?: string;
  lNote?: string;
  sig: string;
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

function hashString64Hex(input: string): string {
  let h1 = 0x811c9dc5;
  let h2 = 0x9e3779b9;
  let h3 = 0x243f6a88;
  let h4 = 0xb7e15162;
  for (let i = 0; i < input.length; i++) {
    const c = input.charCodeAt(i);
    h1 = Math.imul(h1 ^ c, 0x01000193);
    h2 = Math.imul(h2 ^ ((c << 5) ^ i), 0x85ebca6b);
    h3 = Math.imul(h3 ^ (c + i * 17), 0xc2b2ae35);
    h4 = Math.imul(h4 ^ (c * 31 + h1), 0x27d4eb2f);
  }
  return [h1, h2, h3, h4]
    .map((n) => (n >>> 0).toString(16).toUpperCase().padStart(8, '0'))
    .join('');
}

export function getStableBrowserFingerprint(): string {
  if (typeof window === 'undefined') return 'BHT-FP-NODE';
  try {
    const saved = localStorage.getItem(LICENSE_FINGERPRINT_STORAGE_KEY);
    if (saved && saved.startsWith('BHT-FP-')) return saved;
  } catch {}
  const nav = typeof navigator !== 'undefined' ? navigator : null;
  const scr = typeof screen !== 'undefined' ? screen : null;
  const tz = (() => {
    try {
      return Intl.DateTimeFormat().resolvedOptions().timeZone || '';
    } catch {
      return '';
    }
  })();
  const seed = [
    nav?.platform || '',
    String((nav as any)?.hardwareConcurrency || ''),
    String((nav as any)?.deviceMemory || ''),
    nav?.language || '',
    scr ? `${scr.width}x${scr.height}x${scr.colorDepth}` : '',
    typeof window !== 'undefined' ? String(window.devicePixelRatio || '') : '',
    tz,
    nav?.vendor || '',
  ].join('|');
  const digest = hashString64Hex(`${CLIENT_ANCHOR_PEPPER}::FP::${seed}`);
  const fp = `BHT-FP-${digest.slice(0, 4)}-${digest.slice(4, 8)}-${digest.slice(8, 12)}`;
  try {
    localStorage.setItem(LICENSE_FINGERPRINT_STORAGE_KEY, fp);
  } catch {}
  return fp;
}

export function getOrCreateClientHwid(): string {
  if (typeof window === 'undefined') return 'BHT-NODE-SERVER';
  const saved = localStorage.getItem(LICENSE_HWID_STORAGE_KEY);
  if (saved && saved.trim().length >= 8) return saved.trim();

  // Tạo mã định danh ổn định trên trình duyệt hiện tại dựa trên thông số thiết bị (không phụ thuộc ngẫu nhiên)
  const nav = typeof navigator !== 'undefined' ? navigator : null;
  const seed = [
    nav?.userAgent || '',
    nav?.language || '',
    nav?.platform || '',
    String((nav as any)?.hardwareConcurrency || ''),
    String((nav as any)?.deviceMemory || ''),
    typeof screen !== 'undefined' ? `${screen.width}x${screen.height}x${screen.colorDepth}` : '',
    getStableBrowserFingerprint(),
  ].join('|');

  const hex = hashString64Hex(seed);
  const hwid = `BHT-WEB-${hex.slice(0, 4)}-${hex.slice(4, 8)}-${hex.slice(8, 12)}`;
  try {
    localStorage.setItem(LICENSE_HWID_STORAGE_KEY, hwid);
  } catch {
    // Ignore storage quota issues
  }
  return hwid;
}

/**
 * Chuyển đổi chuỗi Ngày hết hạn từ Google Sheet ("dd/MM/yyyy", ISO, "Vĩnh viễn") thành epoch ms.
 * Ngày dạng dd/MM/yyyy hoặc yyyy-MM-dd không kèm giờ được hiểu là cuối ngày (23:59:59.999 giờ Việt Nam UTC+7).
 */
export function parseLicenseDateMs(expiresAt?: string, durationDays?: number): number | null {
  const s = String(expiresAt || '').trim();
  if (durationDays === 0 && !s) return Number.POSITIVE_INFINITY;
  if (s.toLowerCase().includes('vĩnh viễn') || s.toLowerCase() === 'lifetime') {
    return Number.POSITIVE_INFINITY;
  }
  if (!s) return null;

  const vnMatch = s.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})(?:\s+(\d{1,2}):(\d{1,2})(?::(\d{1,2}))?)?/);
  if (vnMatch) {
    const day = Number(vnMatch[1]);
    const month = Number(vnMatch[2]);
    const year = Number(vnMatch[3]);
    const hour = vnMatch[4] !== undefined ? Number(vnMatch[4]) : 23;
    const min = vnMatch[5] !== undefined ? Number(vnMatch[5]) : 59;
    const sec = vnMatch[6] !== undefined ? Number(vnMatch[6]) : 59;
    const ms = vnMatch[4] !== undefined ? 0 : 999;
    return Date.UTC(year, month - 1, day, hour - 7, min, sec, ms);
  }

  const isoDateOnly = s.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (isoDateOnly) {
    return Date.UTC(Number(isoDateOnly[1]), Number(isoDateOnly[2]) - 1, Number(isoDateOnly[3]), 16, 59, 59, 999);
  }

  const parsed = Date.parse(s);
  return Number.isFinite(parsed) ? parsed : null;
}

export function formatVnDateFromMs(ms: number): string {
  const shifted = new Date(ms + 7 * 60 * 60 * 1000);
  const dd = String(shifted.getUTCDate()).padStart(2, '0');
  const mm = String(shifted.getUTCMonth() + 1).padStart(2, '0');
  const yyyy = shifted.getUTCFullYear();
  return `${dd}/${mm}/${yyyy}`;
}

export function evaluateLicenseAccess(
  rawInfo: Partial<LicenseInfo>,
  nowMs: number = Date.now(),
  trialDays: number = DEFAULT_TRIAL_DAYS
): LicenseInfo {
  const fallbackHwid = rawInfo.hwid || getOrCreateClientHwid();
  const prevLastSeen = typeof rawInfo.lastSeenMs === 'number' && Number.isFinite(rawInfo.lastSeenMs) ? rawInfo.lastSeenMs : 0;
  const authoritativeNowMs =
    typeof rawInfo.serverNowMs === 'number' && Number.isFinite(rawInfo.serverNowMs) ? rawInfo.serverNowMs : 0;
  const clockRolledBack = prevLastSeen > 0 && nowMs < prevLastSeen - CLOCK_ROLLBACK_TOLERANCE_MS && !authoritativeNowMs;
  const clockTampered = Boolean(rawInfo.clockTampered) || clockRolledBack;
  const effectiveNow = Math.max(nowMs, prevLastSeen, authoritativeNowMs);

  let trialStartedAtMs =
    typeof rawInfo.trialStartedAtMs === 'number' && Number.isFinite(rawInfo.trialStartedAtMs) && rawInfo.trialStartedAtMs > 0
      ? rawInfo.trialStartedAtMs
      : undefined;
  let trialExpiresAtMs =
    typeof rawInfo.trialExpiresAtMs === 'number' && Number.isFinite(rawInfo.trialExpiresAtMs) && rawInfo.trialExpiresAtMs > 0
      ? rawInfo.trialExpiresAtMs
      : undefined;

  if (!trialStartedAtMs && !trialExpiresAtMs && !rawInfo.trialUsed && rawInfo.status !== 'trial_expired') {
    trialStartedAtMs = effectiveNow;
    trialExpiresAtMs = effectiveNow + trialDays * ONE_DAY_MS;
  } else if (trialStartedAtMs && !trialExpiresAtMs) {
    trialExpiresAtMs = trialStartedAtMs + trialDays * ONE_DAY_MS;
  }

  const cleanKey = String(rawInfo.licenseKey || '').trim();
  const baseFields: LicenseInfo = {
    active: false,
    status: (rawInfo.status as LicenseStatus) || 'unactivated',
    licenseKey: cleanKey,
    customerName: String(rawInfo.customerName || ''),
    contact: String(rawInfo.contact || ''),
    durationDays: typeof rawInfo.durationDays === 'number' ? rawInfo.durationDays : undefined,
    activatedAt: String(rawInfo.activatedAt || ''),
    expiresAt: String(rawInfo.expiresAt || ''),
    hwid: String(fallbackHwid),
    lastCheckedAt: String(rawInfo.lastCheckedAt || ''),
    note: String(rawInfo.note || ''),
    scriptUrl: String(rawInfo.scriptUrl || ''),
    message: String(rawInfo.message || ''),
    trialStartedAtMs,
    trialExpiresAtMs,
    trialUsed: Boolean(rawInfo.trialUsed),
    lastSeenMs: effectiveNow,
    clockTampered,
    accessAllowed: false,
    trialDaysRemaining: 0,
    daysRemaining: null,
  };

  if (cleanKey) {
    if (baseFields.status === 'locked' || baseFields.status === 'mismatch' || baseFields.status === 'expired') {
      return {
        ...baseFields,
        active: false,
        trialUsed: true,
        accessAllowed: false,
        trialDaysRemaining: 0,
        daysRemaining: 0,
      };
    }

    if (rawInfo.active && (rawInfo.status === 'active' || !rawInfo.status)) {
      const expMs = parseLicenseDateMs(baseFields.expiresAt, baseFields.durationDays);
      if (expMs !== null && Number.isFinite(expMs) && effectiveNow > expMs) {
        return {
          ...baseFields,
          active: false,
          status: 'expired',
          trialUsed: true,
          accessAllowed: false,
          trialDaysRemaining: 0,
          daysRemaining: 0,
          message: `Mã Key bản quyền đã hết hạn${baseFields.expiresAt ? ` vào ngày ${baseFields.expiresAt}` : ''}. Vui lòng nhập Key mới hoặc liên hệ tác giả gia hạn.`,
        };
      }
      if (clockTampered && expMs !== Number.POSITIVE_INFINITY) {
        return {
          ...baseFields,
          active: false,
          status: 'expired',
          trialUsed: true,
          accessAllowed: false,
          trialDaysRemaining: 0,
          daysRemaining: 0,
          message: 'Phát hiện đồng hồ hệ thống bị chỉnh lùi bất thường. Vui lòng kết nối Internet và bấm "Kiểm tra gia hạn".',
        };
      }
      const daysLeft =
        expMs === Number.POSITIVE_INFINITY || expMs === null
          ? null
          : Math.max(1, Math.ceil((expMs - effectiveNow) / ONE_DAY_MS));
      return {
        ...baseFields,
        active: true,
        status: 'active',
        accessAllowed: true,
        trialDaysRemaining: 0,
        daysRemaining: daysLeft,
      };
    }
  }

  // Không có Key đang hoạt động -> kiểm tra quyền Dùng thử
  if (baseFields.trialUsed || baseFields.status === 'trial_expired' || clockTampered || !trialExpiresAtMs) {
    return {
      ...baseFields,
      active: false,
      status: 'trial_expired',
      trialUsed: true,
      accessAllowed: false,
      trialDaysRemaining: 0,
      daysRemaining: 0,
      message: clockTampered
        ? 'Phát hiện đồng hồ hệ thống bị chỉnh lùi thời gian. Vui lòng nhập Key bản quyền để tiếp tục sử dụng.'
        : baseFields.message ||
          `Thời gian dùng thử miễn phí (${trialDays} ngày) đã hết. Vui lòng nhập Mã Key bản quyền hoặc liên hệ tác giả để gia hạn.`,
    };
  }

  if (effectiveNow > trialExpiresAtMs || (trialStartedAtMs && trialExpiresAtMs <= trialStartedAtMs)) {
    return {
      ...baseFields,
      active: false,
      status: 'trial_expired',
      trialUsed: true,
      accessAllowed: false,
      trialDaysRemaining: 0,
      daysRemaining: 0,
      message: `Đã hết ${trialDays} ngày dùng thử miễn phí. Vui lòng nhập Mã Key bản quyền hoặc liên hệ tác giả để tiếp tục sử dụng.`,
    };
  }

  const remainingDays = Math.max(1, Math.ceil((trialExpiresAtMs - effectiveNow) / ONE_DAY_MS));
  return {
    ...baseFields,
    active: false,
    status: 'trial',
    trialUsed: false,
    accessAllowed: true,
    trialDaysRemaining: remainingDays,
    daysRemaining: remainingDays,
    expiresAt: formatVnDateFromMs(trialExpiresAtMs),
    message: `Đang dùng thử miễn phí (còn ${remainingDays} ngày, hết hạn ${formatVnDateFromMs(trialExpiresAtMs)}).`,
  };
}

export function isSoftwareAccessAllowed(info: Partial<LicenseInfo>, nowMs: number = Date.now()): boolean {
  return Boolean(evaluateLicenseAccess(info, nowMs).accessAllowed);
}

function buildClientAnchorSig(a: Omit<SignedClientTrialAnchor, 'sig'>): string {
  const canonical = [
    CLIENT_ANCHOR_PEPPER,
    a.fp,
    a.hwid,
    a.tStart,
    a.tEnd,
    a.tUsed ? '1' : '0',
    a.lSeen,
    a.lKey,
    a.lStat,
    a.lExp,
  ].join('|');
  return hashString64Hex(canonical);
}

function createSignedAnchorFromLicense(info: LicenseInfo): SignedClientTrialAnchor {
  const fp = getStableBrowserFingerprint();
  const hwid = info.hwid || getOrCreateClientHwid();
  const tStart = info.trialStartedAtMs || Date.now();
  const tEnd = info.trialExpiresAtMs || tStart + DEFAULT_TRIAL_DAYS * ONE_DAY_MS;
  const payload: Omit<SignedClientTrialAnchor, 'sig'> = {
    v: 1,
    fp,
    hwid,
    tStart,
    tEnd,
    tUsed: Boolean(
      info.trialUsed ||
        info.status === 'trial_expired' ||
        info.status === 'expired' ||
        info.status === 'locked' ||
        info.status === 'mismatch'
    ),
    lSeen: info.lastSeenMs || Date.now(),
    lKey: info.licenseKey || '',
    lStat: info.status,
    lExp: info.expiresAt || '',
    lDur: info.durationDays,
    lAct: info.activatedAt,
    lCust: info.customerName,
    lCont: info.contact,
    lChk: info.lastCheckedAt,
    lNote: info.note,
  };
  return { ...payload, sig: buildClientAnchorSig(payload) };
}

function verifyClientAnchor(raw: any): { valid: boolean; anchor: SignedClientTrialAnchor | null } {
  if (!raw || typeof raw !== 'object' || raw.v !== 1 || typeof raw.sig !== 'string') {
    return { valid: false, anchor: null };
  }
  const { sig, ...rest } = raw;
  const expected = buildClientAnchorSig(rest as Omit<SignedClientTrialAnchor, 'sig'>);
  if (sig !== expected) {
    return { valid: false, anchor: null };
  }
  return { valid: true, anchor: raw as SignedClientTrialAnchor };
}

/**
 * Hợp nhất dữ liệu bản quyền & neo dùng thử từ nhiều nguồn lưu trữ (luôn ưu tiên mốc dùng thử sớm nhất và trạng thái khóa chặt nhất).
 */
export function mergeLicenseRecords(
  records: Array<Partial<LicenseInfo> | null | undefined>,
  hwid: string,
  nowMs: number = Date.now(),
  tamperedDetected: boolean = false
): LicenseInfo {
  let minTrialStart = 0;
  let minTrialEnd = 0;
  let maxLastSeen = nowMs;
  let anyTrialUsed = tamperedDetected;
  let bestKeyRecord: Partial<LicenseInfo> | null = null;
  let bestKeyPriority = -1;
  let latestScriptUrl = '';

  for (const r of records) {
    if (!r || typeof r !== 'object') continue;
    if (r.scriptUrl && !latestScriptUrl) latestScriptUrl = String(r.scriptUrl);
    if (typeof r.trialStartedAtMs === 'number' && r.trialStartedAtMs > 0) {
      minTrialStart = minTrialStart === 0 ? r.trialStartedAtMs : Math.min(minTrialStart, r.trialStartedAtMs);
    }
    if (typeof r.trialExpiresAtMs === 'number' && r.trialExpiresAtMs > 0) {
      minTrialEnd = minTrialEnd === 0 ? r.trialExpiresAtMs : Math.min(minTrialEnd, r.trialExpiresAtMs);
    }
    if (typeof r.lastSeenMs === 'number' && r.lastSeenMs > maxLastSeen) {
      maxLastSeen = r.lastSeenMs;
    }
    if (
      r.trialUsed ||
      r.status === 'trial_expired' ||
      r.status === 'expired' ||
      r.status === 'locked' ||
      r.status === 'mismatch' ||
      r.clockTampered
    ) {
      anyTrialUsed = true;
    }
    if (r.licenseKey && String(r.licenseKey).trim()) {
      const seen = Number(r.lastSeenMs) || 0;
      if (seen >= bestKeyPriority) {
        bestKeyPriority = seen;
        bestKeyRecord = r;
      }
    }
  }

  const base: Partial<LicenseInfo> = {
    ...(bestKeyRecord || {}),
    hwid: hwid || bestKeyRecord?.hwid || getOrCreateClientHwid(),
    scriptUrl: bestKeyRecord?.scriptUrl || latestScriptUrl,
    trialStartedAtMs: minTrialStart || undefined,
    trialExpiresAtMs: minTrialEnd || undefined,
    trialUsed: anyTrialUsed,
    lastSeenMs: maxLastSeen,
    clockTampered: tamperedDetected,
  };

  return evaluateLicenseAccess(base, nowMs);
}

function readAnchorFromCookie(): { found: boolean; valid: boolean; info: Partial<LicenseInfo> | null } {
  if (typeof document === 'undefined') return { found: false, valid: true, info: null };
  try {
    const pairs = document.cookie ? document.cookie.split(';') : [];
    for (const p of pairs) {
      const idx = p.indexOf('=');
      if (idx === -1) continue;
      const name = p.slice(0, idx).trim();
      if (name === LICENSE_COOKIE_NAME) {
        const val = decodeURIComponent(p.slice(idx + 1).trim());
        const parsed = JSON.parse(val);
        const check = verifyClientAnchor(parsed);
        if (!check.valid || !check.anchor) return { found: true, valid: false, info: null };
        const a = check.anchor;
        return {
          found: true,
          valid: true,
          info: {
            hwid: a.hwid,
            trialStartedAtMs: a.tStart,
            trialExpiresAtMs: a.tEnd,
            trialUsed: a.tUsed,
            lastSeenMs: a.lSeen,
            licenseKey: a.lKey,
            status: a.lStat,
            expiresAt: a.lExp,
            active: a.lStat === 'active',
            durationDays: a.lDur,
            activatedAt: a.lAct,
            customerName: a.lCust,
            contact: a.lCont,
            lastCheckedAt: a.lChk,
            note: a.lNote,
          },
        };
      }
    }
  } catch {
    return { found: false, valid: true, info: null };
  }
  return { found: false, valid: true, info: null };
}

function writeAnchorToCookie(anchor: SignedClientTrialAnchor): void {
  if (typeof document === 'undefined') return;
  try {
    const encoded = encodeURIComponent(JSON.stringify(anchor));
    if (encoded.length < 3600) {
      document.cookie = `${LICENSE_COOKIE_NAME}=${encoded}; max-age=315360000; path=/; SameSite=Lax`;
    }
  } catch {}
}

function anchorToLicensePartial(a: SignedClientTrialAnchor): Partial<LicenseInfo> {
  return {
    hwid: a.hwid,
    trialStartedAtMs: a.tStart,
    trialExpiresAtMs: a.tEnd,
    trialUsed: a.tUsed,
    lastSeenMs: a.lSeen,
    licenseKey: a.lKey,
    status: a.lStat,
    expiresAt: a.lExp,
    active: a.lStat === 'active',
    durationDays: a.lDur,
    activatedAt: a.lAct,
    customerName: a.lCust,
    contact: a.lCont,
    lastCheckedAt: a.lChk,
    note: a.lNote,
  };
}

function openLicenseIdb(): Promise<IDBDatabase | null> {
  if (typeof indexedDB === 'undefined') return Promise.resolve(null);
  return new Promise((resolve) => {
    try {
      const req = indexedDB.open(LICENSE_PERSIST_DB_NAME, 1);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(LICENSE_PERSIST_STORE_NAME)) {
          db.createObjectStore(LICENSE_PERSIST_STORE_NAME);
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

async function readAnchorFromIdb(): Promise<{ found: boolean; valid: boolean; info: Partial<LicenseInfo> | null }> {
  const db = await openLicenseIdb();
  if (!db) return { found: false, valid: true, info: null };
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(LICENSE_PERSIST_STORE_NAME, 'readonly');
      const req = tx.objectStore(LICENSE_PERSIST_STORE_NAME).get('primary');
      req.onsuccess = () => {
        db.close();
        if (!req.result) return resolve({ found: false, valid: true, info: null });
        const check = verifyClientAnchor(req.result);
        if (!check.valid || !check.anchor) return resolve({ found: true, valid: false, info: null });
        resolve({ found: true, valid: true, info: anchorToLicensePartial(check.anchor) });
      };
      req.onerror = () => {
        db.close();
        resolve({ found: false, valid: true, info: null });
      };
    } catch {
      resolve({ found: false, valid: true, info: null });
    }
  });
}

async function writeAnchorToIdb(anchor: SignedClientTrialAnchor): Promise<void> {
  const db = await openLicenseIdb();
  if (!db) return;
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(LICENSE_PERSIST_STORE_NAME, 'readwrite');
      tx.objectStore(LICENSE_PERSIST_STORE_NAME).put(anchor, 'primary');
      tx.oncomplete = () => {
        db.close();
        resolve();
      };
      tx.onerror = () => {
        db.close();
        resolve();
      };
    } catch {
      resolve();
    }
  });
}

async function readAnchorFromCache(): Promise<{ found: boolean; valid: boolean; info: Partial<LicenseInfo> | null }> {
  if (typeof caches === 'undefined') return { found: false, valid: true, info: null };
  try {
    const cache = await caches.open(LICENSE_CACHE_NAME);
    const match = await cache.match(LICENSE_CACHE_REQ_PATH);
    if (!match) return { found: false, valid: true, info: null };
    const parsed = await match.json();
    const check = verifyClientAnchor(parsed);
    if (!check.valid || !check.anchor) return { found: true, valid: false, info: null };
    return { found: true, valid: true, info: anchorToLicensePartial(check.anchor) };
  } catch {
    return { found: false, valid: true, info: null };
  }
}

async function writeAnchorToCache(anchor: SignedClientTrialAnchor): Promise<void> {
  if (typeof caches === 'undefined') return;
  try {
    const cache = await caches.open(LICENSE_CACHE_NAME);
    await cache.put(
      LICENSE_CACHE_REQ_PATH,
      new Response(JSON.stringify(anchor), {
        headers: { 'Content-Type': 'application/json' },
      })
    );
  } catch {}
}

export interface SyncLicenseOptions {
  forceOverrideKey?: boolean;
  clearClockTamper?: boolean;
}

export function loadSavedLicenseInfo(): LicenseInfo {
  const fallbackHwid = getOrCreateClientHwid();
  if (typeof window === 'undefined') {
    return evaluateLicenseAccess({ hwid: fallbackHwid });
  }
  try {
    const candidates: Array<Partial<LicenseInfo>> = [];
    let tampered = false;

    const rawState = localStorage.getItem(LICENSE_STATE_STORAGE_KEY);
    if (rawState) {
      const parsed = JSON.parse(rawState);
      if (parsed && typeof parsed === 'object') {
        candidates.push({
          ...parsed,
          hwid: String(parsed?.hwid || fallbackHwid),
        });
      }
    }

    const rawAnchor = localStorage.getItem(LICENSE_TRIAL_ANCHOR_KEY);
    if (rawAnchor) {
      const parsedAnchor = JSON.parse(rawAnchor);
      const check = verifyClientAnchor(parsedAnchor);
      if (!check.valid || !check.anchor) {
        tampered = true;
      } else {
        candidates.push(anchorToLicensePartial(check.anchor));
      }
    }

    const cookieCheck = readAnchorFromCookie();
    if (cookieCheck.found) {
      if (!cookieCheck.valid) tampered = true;
      else if (cookieCheck.info) candidates.push(cookieCheck.info);
    }

    const merged = mergeLicenseRecords(candidates, fallbackHwid, Date.now(), tampered);
    saveLicenseInfo(merged);
    return merged;
  } catch {
    const initial = evaluateLicenseAccess({ hwid: fallbackHwid });
    saveLicenseInfo(initial);
    return initial;
  }
}

export function saveLicenseInfo(info: LicenseInfo, emitEvent = true): void {
  if (typeof window === 'undefined') return;
  const evaluated = evaluateLicenseAccess(info, Math.max(Date.now(), Number(info.serverNowMs) || 0));
  const anchor = createSignedAnchorFromLicense(evaluated);
  try {
    localStorage.setItem(LICENSE_STATE_STORAGE_KEY, JSON.stringify(evaluated));
    localStorage.setItem(LICENSE_TRIAL_ANCHOR_KEY, JSON.stringify(anchor));
    if (evaluated.hwid) {
      localStorage.setItem(LICENSE_HWID_STORAGE_KEY, evaluated.hwid);
    }
    writeAnchorToCookie(anchor);
    void writeAnchorToIdb(anchor);
    void writeAnchorToCache(anchor);
    if (emitEvent) {
      window.dispatchEvent(new CustomEvent('bht-license-updated', { detail: evaluated }));
    }
  } catch {
    // Ignore storage error
  }
}

function stripCachedKeyFields(record: Partial<LicenseInfo> | null | undefined): Partial<LicenseInfo> | null {
  if (!record || typeof record !== 'object') return null;
  return {
    hwid: record.hwid,
    scriptUrl: record.scriptUrl,
    trialStartedAtMs: record.trialStartedAtMs,
    trialExpiresAtMs: record.trialExpiresAtMs,
    trialUsed: Boolean(
      record.trialUsed ||
        record.status === 'trial_expired' ||
        record.status === 'expired' ||
        record.status === 'locked' ||
        record.status === 'mismatch'
    ),
    lastSeenMs: record.lastSeenMs,
  };
}

export async function syncAndLoadPersistentLicenseInfo(
  serverLicense?: Partial<LicenseInfo> | null,
  options?: SyncLicenseOptions
): Promise<LicenseInfo> {
  if (typeof window === 'undefined') {
    return evaluateLicenseAccess(serverLicense || {});
  }
  const syncLocal = loadSavedLicenseInfo();
  const [idbRes, cacheRes] = await Promise.all([readAnchorFromIdb(), readAnchorFromCache()]);

  const forceOverride = Boolean(options?.forceOverrideKey);
  const clearTamper = Boolean(options?.clearClockTamper);

  const tampered = clearTamper
    ? false
    : Boolean(syncLocal.clockTampered) ||
      (idbRes.found && !idbRes.valid) ||
      (cacheRes.found && !cacheRes.valid);

  const priorRecords = [syncLocal, idbRes.valid ? idbRes.info : null, cacheRes.valid ? cacheRes.info : null];
  const maxLocalSeen = priorRecords.reduce((acc, r) => Math.max(acc, Number(r?.lastSeenMs) || 0), 0);

  const candidates: Array<Partial<LicenseInfo>> = [];
  if (forceOverride && serverLicense) {
    for (const r of priorRecords) {
      const stripped = stripCachedKeyFields(r);
      if (stripped) candidates.push(stripped);
    }
    const authoritativeNow = Math.max(
      Date.now(),
      Number(serverLicense.serverNowMs) || 0,
      Number(serverLicense.lastSeenMs) || 0,
      maxLocalSeen + 1
    );
    candidates.push({
      ...serverLicense,
      trialUsed: true,
      clockTampered: clearTamper ? false : Boolean(serverLicense.clockTampered),
      lastSeenMs: authoritativeNow,
    });
  } else {
    candidates.push(syncLocal);
    if (idbRes.valid && idbRes.info) candidates.push(idbRes.info);
    if (cacheRes.valid && cacheRes.info) candidates.push(cacheRes.info);
    if (serverLicense) candidates.push(serverLicense);
  }

  const effectiveHwid = serverLicense?.hwid || syncLocal.hwid || getOrCreateClientHwid();
  const evalNow = Math.max(Date.now(), Number(serverLicense?.serverNowMs) || 0);
  const merged = mergeLicenseRecords(candidates, effectiveHwid, evalNow, tampered);
  saveLicenseInfo(merged);
  return merged;
}

export function clearSavedLicenseInfo(): void {
  if (typeof window === 'undefined') return;
  // Gỡ Key KHÔNG được xóa dấu vết dùng thử -> khóa quyền dùng thử ngay lập tức
  const current = loadSavedLicenseInfo();
  const revoked: LicenseInfo = evaluateLicenseAccess({
    ...current,
    active: false,
    status: 'trial_expired',
    licenseKey: '',
    customerName: '',
    contact: '',
    durationDays: undefined,
    activatedAt: '',
    expiresAt: '',
    trialUsed: true,
    message: 'Đã gỡ Key bản quyền khỏi máy. Vui lòng nhập Mã Key mới để tiếp tục sử dụng.',
  });
  saveLicenseInfo(revoked);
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
  const dateHeader = res.headers.get('date');
  const parsedDateHeader = dateHeader ? Date.parse(dateHeader) : NaN;
  const text = await res.text();
  try {
    const parsed = JSON.parse(text);
    if (parsed && typeof parsed === 'object' && Number.isFinite(parsedDateHeader) && !parsed.serverNowMs) {
      parsed.serverNowMs = parsedDateHeader;
    }
    return parsed;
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

export async function activateLicenseShared(
  rawKey: string,
  customScriptUrl?: string
): Promise<LicenseActionResult> {
  const cleanKey = String(rawKey || '').trim().toUpperCase();
  if (!cleanKey) {
    return { ok: false, code: 'EMPTY_KEY', message: 'Vui lòng nhập Mã Key bản quyền.' };
  }

  const effectiveScriptUrl = normalizeAppsScriptUrl(customScriptUrl || getSavedLicenseScriptUrl() || DEFAULT_LICENSE_SCRIPT_URL);
  if (effectiveScriptUrl) saveLicenseScriptUrl(effectiveScriptUrl);

  const backend = await postBackendLicenseApi('/api/license/activate', {
    licenseKey: cleanKey,
    scriptUrl: effectiveScriptUrl,
  });

  if (backend.handled) {
    if (!backend.ok || !backend.payload?.ok) {
      return {
        ok: false,
        code: backend.payload?.code || 'ACTIVATION_FAILED',
        message: backend.payload?.error || 'Kích hoạt bản quyền thất bại.',
        license: backend.payload?.license
          ? await syncAndLoadPersistentLicenseInfo(backend.payload.license, { forceOverrideKey: true })
          : undefined,
      };
    }
    const rawLic = backend.payload.license as LicenseInfo;
    const synced = await syncAndLoadPersistentLicenseInfo(
      {
        ...rawLic,
        trialUsed: true,
        clockTampered: false,
        lastSeenMs: Math.max(Date.now(), Number(rawLic?.serverNowMs) || 0, Number(rawLic?.lastSeenMs) || 0),
      },
      { forceOverrideKey: true, clearClockTamper: true }
    );
    if (!synced.accessAllowed) {
      return {
        ok: false,
        code: synced.status === 'expired' ? 'EXPIRED' : 'ACTIVATION_FAILED',
        message: synced.message || 'Mã Key bản quyền đã hết hạn hoặc không hợp lệ.',
        license: synced,
      };
    }
    return {
      ok: true,
      code: 'ACTIVE',
      message: backend.payload.message || 'Kích hoạt bản quyền thành công!',
      license: synced,
    };
  }

  if (!effectiveScriptUrl) {
    return {
      ok: false,
      code: 'NO_SCRIPT_URL',
      message: 'Hệ thống bản quyền trực tuyến chưa sẵn sàng. Vui lòng liên hệ tác giả.',
    };
  }

  const current = await syncAndLoadPersistentLicenseInfo();
  const hwid = current.hwid || getOrCreateClientHwid();
  const remote = await callLicenseAppsScriptDirect(effectiveScriptUrl, {
    action: 'activate',
    licenseKey: cleanKey,
    hwid,
  });
  if (!remote?.ok) {
    return {
      ok: false,
      code: remote?.code || 'ACTIVATION_FAILED',
      message: remote?.message || 'Kích hoạt bản quyền thất bại.',
    };
  }

  const remoteNowMs = typeof remote.serverNowMs === 'number' ? remote.serverNowMs : Date.now();
  const durationDays = typeof remote.durationDays === 'number' ? remote.durationDays : Number(remote.durationDays) || 0;
  let expiresAt = String(remote.expiresAt || '').trim();
  if (durationDays === 0) expiresAt = 'Vĩnh viễn';
  else if (!expiresAt && durationDays > 0) {
    expiresAt = formatVnDateFromMs(remoteNowMs + durationDays * ONE_DAY_MS);
  }

  const updated = await syncAndLoadPersistentLicenseInfo(
    {
      active: true,
      status: 'active',
      licenseKey: String(remote.licenseKey || cleanKey).trim(),
      customerName: String(remote.customerName || '').trim(),
      contact: String(remote.contact || '').trim(),
      durationDays,
      activatedAt: String(remote.activatedAt || '').trim(),
      expiresAt,
      hwid,
      lastCheckedAt: String(remote.lastCheckedAt || '').trim(),
      note: String(remote.note || '').trim(),
      scriptUrl: effectiveScriptUrl,
      trialUsed: true,
      lastSeenMs: remoteNowMs,
      serverNowMs: remoteNowMs,
      clockTampered: false,
      message: String(remote.message || 'Kích hoạt bản quyền thành công!'),
    },
    { forceOverrideKey: true, clearClockTamper: true }
  );

  return {
    ok: Boolean(updated.accessAllowed),
    code: updated.accessAllowed ? 'ACTIVE' : 'EXPIRED',
    message: updated.accessAllowed
      ? updated.message || 'Kích hoạt bản quyền thành công!'
      : updated.message || 'Mã Key bản quyền đã hết hạn.',
    license: updated,
  };
}

export async function verifyLicenseShared(
  currentInfo: Partial<LicenseInfo>,
  customScriptUrl?: string
): Promise<LicenseActionResult> {
  const cleanKey = String(currentInfo.licenseKey || '').trim().toUpperCase();
  if (!cleanKey) {
    return { ok: false, code: 'EMPTY_KEY', message: 'Chưa có Mã Key bản quyền để kiểm tra.' };
  }
  const effectiveScriptUrl = normalizeAppsScriptUrl(
    customScriptUrl || currentInfo.scriptUrl || getSavedLicenseScriptUrl() || DEFAULT_LICENSE_SCRIPT_URL
  );

  const backend = await postBackendLicenseApi('/api/license/verify', {
    licenseKey: cleanKey,
    scriptUrl: effectiveScriptUrl,
  });

  if (backend.handled) {
    const backendValid = Boolean(backend.ok && backend.payload?.ok);
    const rawLic = backend.payload?.license as LicenseInfo | undefined;
    const synced = rawLic
      ? await syncAndLoadPersistentLicenseInfo(
          {
            ...rawLic,
            trialUsed: true,
            clockTampered: backendValid ? false : rawLic.clockTampered,
            lastSeenMs: Math.max(Date.now(), Number(rawLic?.serverNowMs) || 0, Number(rawLic?.lastSeenMs) || 0),
          },
          { forceOverrideKey: true, clearClockTamper: backendValid }
        )
      : await syncAndLoadPersistentLicenseInfo();
    if (!backendValid || !synced.accessAllowed) {
      return {
        ok: false,
        code: backend.payload?.code || 'VERIFY_FAILED',
        message: backend.payload?.error || synced.message || 'Bản quyền không còn hợp lệ.',
        license: synced,
      };
    }
    return {
      ok: true,
      code: 'ACTIVE',
      message: backend.payload.message || 'Bản quyền đang hoạt động hợp lệ!',
      license: synced,
    };
  }

  if (!effectiveScriptUrl) {
    return { ok: false, code: 'NO_SCRIPT_URL', message: 'Hệ thống bản quyền trực tuyến chưa sẵn sàng.' };
  }

  const syncedBefore = await syncAndLoadPersistentLicenseInfo(currentInfo);
  const hwid = syncedBefore.hwid || getOrCreateClientHwid();
  const remote = await callLicenseAppsScriptDirect(effectiveScriptUrl, {
    action: 'verify',
    licenseKey: cleanKey,
    hwid,
  });
  const remoteNowMs = typeof remote?.serverNowMs === 'number' ? remote.serverNowMs : Date.now();

  if (!remote?.ok) {
    const code = String(remote?.code || '');
    const statusMap: Record<string, LicenseStatus> = {
      LOCKED: 'locked',
      EXPIRED: 'expired',
      HWID_MISMATCH: 'mismatch',
      NOT_FOUND: 'expired',
    };
    const invalidInfo = await syncAndLoadPersistentLicenseInfo(
      {
        ...syncedBefore,
        active: false,
        status: statusMap[code] || 'expired',
        licenseKey: cleanKey,
        trialUsed: true,
        lastSeenMs: remoteNowMs,
        serverNowMs: remoteNowMs,
        lastCheckedAt: new Date(remoteNowMs).toLocaleString('vi-VN'),
        message: remote?.message || 'Bản quyền không còn hợp lệ hoặc đã hết hạn.',
      },
      { forceOverrideKey: true, clearClockTamper: true }
    );
    return {
      ok: false,
      code: code || 'INVALID',
      message: invalidInfo.message || 'Bản quyền không còn hợp lệ.',
      license: invalidInfo,
    };
  }

  const durationDays = typeof remote.durationDays === 'number' ? remote.durationDays : Number(remote.durationDays) || 0;
  let expiresAt = String(remote.expiresAt || '').trim();
  if (durationDays === 0) expiresAt = 'Vĩnh viễn';
  else if (!expiresAt && durationDays > 0) {
    expiresAt = formatVnDateFromMs(remoteNowMs + durationDays * ONE_DAY_MS);
  }

  const updated = await syncAndLoadPersistentLicenseInfo(
    {
      ...syncedBefore,
      active: true,
      status: 'active',
      licenseKey: cleanKey,
      customerName: String(remote.customerName || syncedBefore.customerName || ''),
      contact: String(remote.contact || syncedBefore.contact || ''),
      durationDays,
      expiresAt,
      lastCheckedAt: String(remote.lastCheckedAt || new Date(remoteNowMs).toLocaleString('vi-VN')),
      note: String(remote.note || syncedBefore.note || ''),
      scriptUrl: effectiveScriptUrl,
      trialUsed: true,
      lastSeenMs: remoteNowMs,
      serverNowMs: remoteNowMs,
      clockTampered: false,
      message: String(remote.message || 'Bản quyền đang hoạt động hợp lệ.'),
    },
    { forceOverrideKey: true, clearClockTamper: true }
  );

  return {
    ok: Boolean(updated.accessAllowed),
    code: updated.accessAllowed ? 'ACTIVE' : 'EXPIRED',
    message: updated.accessAllowed
      ? updated.message || 'Bản quyền đang hoạt động hợp lệ!'
      : updated.message || 'Mã Key bản quyền đã hết hạn.',
    license: updated,
  };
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
    .addItem('📅 Gia hạn thêm ngày cho Key dòng đang chọn', 'extendSelectedRowKey')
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

function extendSelectedRowKey() {
  const sheet = getOrCreateLicenseTab_();
  const row = sheet.getActiveRange().getRow();
  if (row < 2) {
    SpreadsheetApp.getUi().alert('Vui lòng chọn một dòng Key từ dòng 2 trở xuống để gia hạn.');
    return;
  }
  const ui = SpreadsheetApp.getUi();
  const resp = ui.prompt(
    'Gia Hạn Key Bản Quyền (Dòng ' + row + ')',
    'Nhập số ngày muốn gia hạn thêm kể từ hôm nay (hoặc nhập 0 để cấp Vĩnh viễn):',
    ui.ButtonSet.OK_CANCEL
  );
  if (resp.getSelectedButton() !== ui.Button.OK) return;
  const addDays = Math.max(0, parseInt(resp.getResponseText().trim(), 10) || 0);
  const now = new Date();
  if (addDays === 0) {
    sheet.getRange(row, 4).setValue('Đang hoạt động');
    sheet.getRange(row, 5).setValue(0);
    sheet.getRange(row, 6).setValue('Vĩnh viễn');
    ui.alert('Đã gia hạn dòng ' + row + ' thành Bản quyền Vĩnh viễn.');
    return;
  }
  const curExp = parseSheetDate_(sheet.getRange(row, 6).getValue());
  const baseTime = curExp && curExp.getTime() > now.getTime() ? curExp.getTime() : now.getTime();
  const newExp = new Date(baseTime + addDays * 24 * 60 * 60 * 1000);
  const newExpText = formatVnDate_(newExp, false);
  sheet.getRange(row, 4).setValue('Đang hoạt động');
  sheet.getRange(row, 5).setValue(addDays);
  sheet.getRange(row, 6).setValue(newExpText);
  ui.alert('Đã gia hạn thành công! Ngày hết hạn mới: ' + newExpText);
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

    // Kiểm tra hết hạn hoặc gia hạn từ tác giả
    if (durationDays === 0) {
      finalExpiresText = 'Vĩnh viễn';
      if (status === 'Hết hạn') {
        sheet.getRange(rowNum, 4).setValue('Đang hoạt động');
        sheet.getRange(rowNum, 6).setValue('Vĩnh viễn');
      }
    } else {
      const expDateObj = parseSheetDate_(savedExp);
      if (expDateObj && expDateObj.getTime() < now.getTime()) {
        sheet.getRange(rowNum, 4).setValue('Hết hạn');
        sheet.getRange(rowNum, 9).setValue(nowTimeText);
        return jsonOut_({
          ok: false,
          code: 'EXPIRED',
          serverNowMs: now.getTime(),
          message: 'Mã Key đã hết hạn vào ngày ' + finalExpiresText + '.',
        });
      }
      if (status === 'Hết hạn' && !expDateObj) {
        sheet.getRange(rowNum, 9).setValue(nowTimeText);
        return jsonOut_({
          ok: false,
          code: 'EXPIRED',
          serverNowMs: now.getTime(),
          message: 'Mã Key đang ở trạng thái Hết hạn.',
        });
      }
      // Nếu tác giả gia hạn (sửa Ngày hết hạn mới hoặc đổi trạng thái thành Đang hoạt động) -> tự khôi phục
      if (status === 'Hết hạn' && expDateObj && expDateObj.getTime() >= now.getTime()) {
        sheet.getRange(rowNum, 4).setValue('Đang hoạt động');
      }
      if (!finalExpiresText && finalActivatedAt) {
        const expDate = new Date(now.getTime() + durationDays * 24 * 60 * 60 * 1000);
        finalExpiresText = formatVnDate_(expDate, false);
        sheet.getRange(rowNum, 6).setValue(finalExpiresText);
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
      serverNowMs: now.getTime(),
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
