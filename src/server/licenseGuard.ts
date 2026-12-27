import crypto from 'node:crypto';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import type { NextFunction, Request, Response } from 'express';
import {
  DEFAULT_TRIAL_DAYS,
  LicenseInfo,
  LicenseStatus,
  evaluateLicenseAccess,
  mergeLicenseRecords,
} from '../utils/licenseManager';

const SERVER_GUARD_PEPPER = 'BHT-MATRIX::OS-GUARD::HMAC-SHA256::2026';
const DEFAULT_WIN_REGISTRY_KEY = 'HKCU\\Software\\BHT_SystemData\\MatrixCore';

export interface ServerGuardPayload {
  v: 1;
  hwid: string;
  trialStartedAtMs: number;
  trialExpiresAtMs: number;
  trialUsed: boolean;
  lastSeenMs: number;
  licenseKey: string;
  status: LicenseStatus;
  expiresAt: string;
  durationDays?: number;
  activatedAt?: string;
  customerName?: string;
  contact?: string;
  lastCheckedAt?: string;
  note?: string;
  scriptUrl?: string;
  message?: string;
  clockTampered?: boolean;
}

export interface LicenseStoreOptions {
  hwid?: string;
  primaryFilePath?: string;
  backupFilePaths?: string[];
  registryKeyPath?: string | null;
  trialDays?: number;
  nowProvider?: () => number;
}

export function computeMachineHwidServer(): string {
  let winGuid = '';
  if (process.platform === 'win32') {
    try {
      const regOut = execFileSync(
        'reg',
        ['query', 'HKLM\\SOFTWARE\\Microsoft\\Cryptography', '/v', 'MachineGuid'],
        { encoding: 'utf8', timeout: 2500, windowsHide: true }
      );
      const m = regOut.match(/MachineGuid\s+REG_\w+\s+([^\r\n]+)/i);
      if (m && m[1]) winGuid = m[1].trim();
    } catch {
      // Fallback sang thông số OS bên dưới
    }
  }
  const nets = os.networkInterfaces();
  const macs: string[] = [];
  for (const list of Object.values(nets)) {
    if (!Array.isArray(list)) continue;
    for (const item of list) {
      if (item && !item.internal && item.mac && item.mac !== '00:00:00:00:00:00') {
        macs.push(item.mac);
      }
    }
  }
  const rawSeed = [
    winGuid,
    os.hostname(),
    os.platform(),
    os.arch(),
    os.cpus()?.[0]?.model || '',
    macs.sort().slice(0, 2).join(','),
  ].join('|');
  const hash = crypto.createHash('sha256').update(rawSeed).digest('hex').toUpperCase();
  return `BHT-PC-${hash.slice(0, 4)}-${hash.slice(4, 8)}-${hash.slice(8, 12)}`;
}

function getDefaultPrimaryFilePath(): string {
  const baseDir =
    process.platform === 'win32'
      ? path.join(process.env.LOCALAPPDATA || path.join(os.homedir(), 'AppData', 'Local'), 'BHT_MATRIX', 'data')
      : path.join(os.homedir(), '.bht-matrix', 'data');
  return path.join(baseDir, 'license.json');
}

function getDefaultBackupFilePaths(): string[] {
  if (process.platform === 'win32') {
    const appData = process.env.APPDATA || path.join(os.homedir(), 'AppData', 'Roaming');
    const localAppData = process.env.LOCALAPPDATA || path.join(os.homedir(), 'AppData', 'Local');
    const paths = [
      path.join(appData, 'BHT_SysCache', '.bht_mt_guard.json'),
      path.join(localAppData, 'Microsoft', 'BHT_SysCache', '.bht_mt_guard.json'),
    ];
    if (process.env.ProgramData) {
      paths.push(path.join(process.env.ProgramData, 'BHT_SysCache', '.bht_mt_guard.json'));
    }
    return paths;
  }
  return [
    path.join(os.homedir(), '.config', '.bht_sys_cache', '.bht_mt_guard.json'),
    path.join(os.tmpdir(), '.bht_mt_sys_guard.json'),
  ];
}

function deriveSecretKey(hwid: string): Buffer {
  return crypto.createHash('sha256').update(`${SERVER_GUARD_PEPPER}::${hwid}`).digest();
}

function signPayload(p: ServerGuardPayload, hwid: string): string {
  const canonical = [
    p.v,
    p.hwid,
    p.trialStartedAtMs,
    p.trialExpiresAtMs,
    p.trialUsed ? '1' : '0',
    p.lastSeenMs,
    p.licenseKey || '',
    p.status,
    p.expiresAt || '',
    p.durationDays ?? '',
    p.activatedAt || '',
    p.clockTampered ? '1' : '0',
  ].join('|');
  return crypto.createHmac('sha256', deriveSecretKey(hwid)).update(canonical).digest('hex').slice(0, 32);
}

function toGuardPayload(info: LicenseInfo, hwid: string, trialDays: number): ServerGuardPayload {
  const now = info.lastSeenMs || Date.now();
  const tStart = info.trialStartedAtMs || now;
  const tEnd = info.trialExpiresAtMs || tStart + trialDays * 24 * 60 * 60 * 1000;
  return {
    v: 1,
    hwid,
    trialStartedAtMs: tStart,
    trialExpiresAtMs: tEnd,
    trialUsed: Boolean(
      info.trialUsed ||
        info.status === 'trial_expired' ||
        info.status === 'expired' ||
        info.status === 'locked' ||
        info.status === 'mismatch'
    ),
    lastSeenMs: now,
    licenseKey: info.licenseKey || '',
    status: info.status,
    expiresAt: info.expiresAt || '',
    durationDays: info.durationDays,
    activatedAt: info.activatedAt,
    customerName: info.customerName,
    contact: info.contact,
    lastCheckedAt: info.lastCheckedAt,
    note: info.note,
    scriptUrl: info.scriptUrl,
    message: info.message,
    clockTampered: Boolean(info.clockTampered),
  };
}

function verifyPayloadSignature(raw: any, sig: unknown, expectedHwid: string): raw is ServerGuardPayload {
  if (!raw || typeof raw !== 'object' || typeof sig !== 'string' || !sig) return false;
  if (raw.v !== 1 || typeof raw.trialStartedAtMs !== 'number' || typeof raw.trialExpiresAtMs !== 'number') {
    return false;
  }
  const hwid = String(raw.hwid || expectedHwid);
  if (hwid !== expectedHwid) return false;
  const expected = signPayload(raw as ServerGuardPayload, expectedHwid);
  try {
    return crypto.timingSafeEqual(Buffer.from(sig), Buffer.from(expected));
  } catch {
    return false;
  }
}

function readRegistryAnchor(
  regKeyPath: string | null | undefined,
  expectedHwid: string
): { found: boolean; valid: boolean; info: Partial<LicenseInfo> | null; firstInstallMs?: number } {
  if (!regKeyPath || process.platform !== 'win32') {
    return { found: false, valid: true, info: null };
  }
  try {
    const out = execFileSync('reg', ['query', regKeyPath], {
      encoding: 'utf8',
      timeout: 2000,
      windowsHide: true,
      stdio: ['ignore', 'pipe', 'ignore'],
    });
    const firstInstallMatch = out.match(/FirstInstallMs\s+REG_\w+\s+([^\r\n]+)/i);
    const firstInstallMs = firstInstallMatch ? Number(firstInstallMatch[1].trim()) : undefined;

    const b64Match = out.match(/StateB64\s+REG_\w+\s+([^\r\n]+)/i);
    const sigMatch = out.match(/Sig\s+REG_\w+\s+([^\r\n]+)/i);
    if (!b64Match || !sigMatch) {
      return {
        found: false,
        valid: true,
        info: null,
        firstInstallMs: firstInstallMs && Number.isFinite(firstInstallMs) ? firstInstallMs : undefined,
      };
    }
    const decoded = JSON.parse(Buffer.from(b64Match[1].trim(), 'base64').toString('utf8'));
    const sig = sigMatch[1].trim();
    if (!verifyPayloadSignature(decoded, sig, expectedHwid)) {
      return { found: true, valid: false, info: null };
    }
    return {
      found: true,
      valid: true,
      info: {
        ...decoded,
        active: decoded.status === 'active',
      },
      firstInstallMs: firstInstallMs && Number.isFinite(firstInstallMs) ? firstInstallMs : undefined,
    };
  } catch {
    return { found: false, valid: true, info: null };
  }
}

function writeRegistryAnchor(regKeyPath: string | null | undefined, payload: ServerGuardPayload, sig: string): void {
  if (!regKeyPath || process.platform !== 'win32') return;
  try {
    const b64 = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64');
    execFileSync('reg', ['add', regKeyPath, '/v', 'StateB64', '/t', 'REG_SZ', '/d', b64, '/f'], {
      encoding: 'utf8',
      timeout: 2000,
      windowsHide: true,
    });
    execFileSync('reg', ['add', regKeyPath, '/v', 'Sig', '/t', 'REG_SZ', '/d', sig, '/f'], {
      encoding: 'utf8',
      timeout: 2000,
      windowsHide: true,
    });
  } catch {
    // Ignore non-Windows / registry permission failures
  }
}

export function createLicenseStore(options: LicenseStoreOptions = {}) {
  let resolvedHwid = options.hwid || '';
  function getHwid(): string {
    if (!resolvedHwid) {
      resolvedHwid = computeMachineHwidServer();
    }
    return resolvedHwid;
  }
  const primaryFilePath = options.primaryFilePath || getDefaultPrimaryFilePath();
  const backupFilePaths = options.backupFilePaths ?? getDefaultBackupFilePaths();
  const registryKeyPath =
    options.registryKeyPath === undefined
      ? process.platform === 'win32'
        ? DEFAULT_WIN_REGISTRY_KEY
        : null
      : options.registryKeyPath;
  const trialDays = options.trialDays ?? DEFAULT_TRIAL_DAYS;
  const nowFn = options.nowProvider || (() => Date.now());

  let lastRegReadAt = 0;
  let lastRegResult: ReturnType<typeof readRegistryAnchor> = { found: false, valid: true, info: null };
  let lastRegWriteSignature = '';
  let lastLastSeenPersistAt = 0;

  function readAllAnchors(forceRegistry = false): {
    effective: LicenseInfo;
    needsPersist: boolean;
    pendingVerifyKey?: string;
  } {
    const hwid = getHwid();
    const nowMs = nowFn();
    const candidates: Array<Partial<LicenseInfo>> = [];
    let tampered = false;
    let hasTrustedBackup = false;

    // 1. Đọc tất cả backup OS anchors (AppData / Roaming / ProgramData)
    for (const bp of backupFilePaths) {
      try {
        if (!fs.existsSync(bp)) continue;
        const parsed = JSON.parse(fs.readFileSync(bp, 'utf8'));
        if (verifyPayloadSignature(parsed?.payload, parsed?.sig, hwid)) {
          candidates.push({
            ...parsed.payload,
            active: parsed.payload.status === 'active',
          });
          hasTrustedBackup = true;
        } else {
          tampered = true;
        }
      } catch {
        tampered = true;
      }
    }

    // 2. Đọc neo Windows Registry (cache 60s để không tạo process liên tục)
    if (registryKeyPath && (forceRegistry || nowMs - lastRegReadAt > 60_000)) {
      lastRegResult = readRegistryAnchor(registryKeyPath, hwid);
      lastRegReadAt = nowMs;
    }
    if (lastRegResult.found) {
      if (!lastRegResult.valid) tampered = true;
      else if (lastRegResult.info) {
        candidates.push(lastRegResult.info);
        hasTrustedBackup = true;
      }
    } else if (lastRegResult.firstInstallMs && lastRegResult.firstInstallMs > 0) {
      candidates.push({
        hwid,
        trialStartedAtMs: lastRegResult.firstInstallMs,
        trialExpiresAtMs: lastRegResult.firstInstallMs + trialDays * 24 * 60 * 60 * 1000,
      });
    }

    // 3. Đọc file dữ liệu chính (license.json)
    let primaryMissingOrLegacy = false;
    let pendingVerifyKey = '';
    try {
      if (fs.existsSync(primaryFilePath)) {
        const rawPrimary = JSON.parse(fs.readFileSync(primaryFilePath, 'utf8'));
        if (rawPrimary && typeof rawPrimary === 'object') {
          if (rawPrimary._guardPayload && rawPrimary._guardSig) {
            if (verifyPayloadSignature(rawPrimary._guardPayload, rawPrimary._guardSig, hwid)) {
              candidates.push({
                ...rawPrimary._guardPayload,
                active: rawPrimary._guardPayload.status === 'active',
              });
            } else {
              tampered = true;
            }
          } else {
            // File định dạng cũ v1.2.5 chưa có chữ ký HMAC
            if (!hasTrustedBackup) {
              // Nâng cấp lần đầu từ v1.2.5 -> migrate giữ nguyên Key hợp lệ hoặc scriptUrl
              candidates.push({
                ...rawPrimary,
                hwid,
              });
              primaryMissingOrLegacy = true;
            } else {
              // Đã có neo ký HMAC hợp lệ ở backup/Registry -> bỏ qua các trường chưa ký, nhưng ghi nhận Key mới cần xác thực online nếu server cũ vừa lưu
              if (rawPrimary.scriptUrl) {
                candidates.push({ scriptUrl: String(rawPrimary.scriptUrl) });
              }
              if (rawPrimary.active && typeof rawPrimary.licenseKey === 'string' && rawPrimary.licenseKey.trim()) {
                pendingVerifyKey = rawPrimary.licenseKey.trim().toUpperCase();
              }
              primaryMissingOrLegacy = true;
            }
          }
        }
      } else {
        primaryMissingOrLegacy = true;
      }
    } catch {
      tampered = true;
    }

    const effective = evaluateLicenseAccess(mergeLicenseRecords(candidates, hwid, nowMs, tampered), nowMs, trialDays);
    if (pendingVerifyKey && pendingVerifyKey === effective.licenseKey && effective.accessAllowed) {
      pendingVerifyKey = '';
    }
    const missingAnyBackup = backupFilePaths.some((bp) => {
      try {
        return !fs.existsSync(bp);
      } catch {
        return false;
      }
    });
    const needsPersist =
      primaryMissingOrLegacy ||
      missingAnyBackup ||
      tampered ||
      (registryKeyPath !== null && !lastRegResult.found) ||
      nowMs - lastLastSeenPersistAt > 5 * 60_000;

    return { effective, needsPersist, pendingVerifyKey };
  }

  function persistLicense(nextRaw: Partial<LicenseInfo>, options?: { forceRegistry?: boolean; explicitTimestampMs?: number }): LicenseInfo {
    const hwid = getHwid();
    const nowMs = options?.explicitTimestampMs ?? nowFn();
    const { effective: current } = readAllAnchors(false);

    // Không bao giờ cho phép lùi hoặc kéo dài trialStartedAtMs / xóa trialUsed một cách trái phép
    const minTrialStart =
      current.trialStartedAtMs && nextRaw.trialStartedAtMs
        ? Math.min(current.trialStartedAtMs, nextRaw.trialStartedAtMs)
        : current.trialStartedAtMs || nextRaw.trialStartedAtMs;
    const minTrialEnd =
      current.trialExpiresAtMs && nextRaw.trialExpiresAtMs
        ? Math.min(current.trialExpiresAtMs, nextRaw.trialExpiresAtMs)
        : current.trialExpiresAtMs || nextRaw.trialExpiresAtMs;

    const evaluated = evaluateLicenseAccess(
      {
        ...nextRaw,
        hwid,
        scriptUrl: nextRaw.scriptUrl ?? current.scriptUrl,
        trialStartedAtMs: minTrialStart,
        trialExpiresAtMs: minTrialEnd,
        trialUsed: Boolean(current.trialUsed || nextRaw.trialUsed),
        lastSeenMs: Math.max(nowMs, current.lastSeenMs || 0, nextRaw.lastSeenMs || 0),
        clockTampered: Boolean(
          nextRaw.clockTampered === false
            ? false
            : current.clockTampered || nextRaw.clockTampered
        ),
      },
      nowMs,
      trialDays
    );

    const payload = toGuardPayload(evaluated, hwid, trialDays);
    const sig = signPayload(payload, hwid);

    try {
      fs.mkdirSync(path.dirname(primaryFilePath), { recursive: true });
      fs.writeFileSync(
        primaryFilePath,
        JSON.stringify(
          {
            ...evaluated,
            _guardPayload: payload,
            _guardSig: sig,
          },
          null,
          2
        ),
        'utf8'
      );
    } catch {
      // Ignore write error if read-only
    }

    const wrappedBackup = JSON.stringify({ v: 1, payload, sig });
    for (const bp of backupFilePaths) {
      try {
        fs.mkdirSync(path.dirname(bp), { recursive: true });
        fs.writeFileSync(bp, wrappedBackup, 'utf8');
      } catch {
        // ProgramData may not be writable without admin
      }
    }

    if (registryKeyPath && (options?.forceRegistry || sig !== lastRegWriteSignature)) {
      writeRegistryAnchor(registryKeyPath, payload, sig);
      lastRegWriteSignature = sig;
      lastRegResult = {
        found: true,
        valid: true,
        info: { ...payload, active: payload.status === 'active' },
      };
      lastRegReadAt = nowMs;
    }

    lastLastSeenPersistAt = nowMs;
    return evaluated;
  }

  function getStatus(): LicenseInfo {
    const { effective, needsPersist } = readAllAnchors(false);
    if (needsPersist) {
      return persistLicense(effective);
    }
    return effective;
  }

  function saveUpdate(partial: Partial<LicenseInfo>, serverNowMs?: number): LicenseInfo {
    return persistLicense(
      {
        ...partial,
        serverNowMs: serverNowMs ?? partial.serverNowMs,
      },
      { forceRegistry: true, explicitTimestampMs: serverNowMs }
    );
  }

  function deactivateKey(): LicenseInfo {
    const current = getStatus();
    return persistLicense(
      {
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
        message: 'Đã gỡ Mã Key bản quyền khỏi máy. Vui lòng nhập Mã Key mới để tiếp tục sử dụng.',
      },
      { forceRegistry: true }
    );
  }

  function createExpressGuardMiddleware() {
    return (_req: Request, res: Response, next: NextFunction) => {
      const status = getStatus();
      if (!status.accessAllowed) {
        return res.status(403).json({
          ok: false,
          code: 'LICENSE_LOCKED',
          error:
            status.message ||
            'Bản quyền hoặc thời gian dùng thử đã hết hạn. Vui lòng nhập Mã Key mới hoặc liên hệ tác giả để gia hạn.',
          license: status,
        });
      }
      return next();
    };
  }

  function getPendingVerifyKey(): string {
    return readAllAnchors(false).pendingVerifyKey || '';
  }

  return {
    get hwid() {
      return getHwid();
    },
    getStatus,
    getPendingVerifyKey,
    saveUpdate,
    deactivateKey,
    createExpressGuardMiddleware,
  };
}
