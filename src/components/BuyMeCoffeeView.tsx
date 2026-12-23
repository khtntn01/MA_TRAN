import React, { useEffect, useRef, useState } from 'react';
import {
  Coffee,
  Heart,
  Copy,
  Check,
  Sparkles,
  BookOpen,
  ShieldCheck,
  Award,
  User,
  Building2,
  CreditCard,
  ArrowLeft,
  RefreshCw,
  Download,
  CheckCircle2,
  AlertCircle,
  Upload,
  ExternalLink,
  Settings2,
  KeyRound,
  Cpu,
  Eye,
  EyeOff,
  FileSpreadsheet,
  ChevronDown,
  ChevronUp,
  Link2,
  Trash2,
} from 'lucide-react';
import coffeeQrImg from '../assets/coffee-qr.jpg';
import { AppMode } from '../types';
import {
  APP_VERSION,
  APP_RELEASE_DATE,
  APP_CHANGELOG,
  DEFAULT_GITHUB_REPO,
  UPDATE_MANIFEST_STORAGE_KEY,
  compareVersions,
  normalizeRemoteManifest,
  parseGitHubRepoSlug,
} from '../version';
import {
  DEFAULT_LICENSE_SCRIPT_URL,
  GOOGLE_SHEET_APPS_SCRIPT_CODE,
  LICENSE_MENU_TITLE,
  LICENSE_SHEET_COLUMNS,
  LICENSE_SHEET_NAME,
  LICENSE_TAB_NAME,
  LicenseInfo,
  callLicenseAppsScriptDirect,
  clearSavedLicenseInfo,
  getOrCreateClientHwid,
  getSavedLicenseScriptUrl,
  loadSavedLicenseInfo,
  maskLicenseKey,
  normalizeAppsScriptUrl,
  saveLicenseInfo,
  saveLicenseScriptUrl,
} from '../utils/licenseManager';

interface BuyMeCoffeeViewProps {
  onNavigateMode?: (mode: AppMode, hash: string) => void;
}

interface UpdateCheckState {
  status: 'idle' | 'checking' | 'up_to_date' | 'available' | 'updating' | 'updated' | 'error';
  currentVersion: string;
  latestVersion: string;
  releaseDate: string;
  notes: string[];
  downloadUrl?: string;
  packageZipUrl?: string;
  webUrl?: string;
  canAutoApply?: boolean;
  canWebReload?: boolean;
  message?: string;
}

const BANK_ACCOUNT = '8856390841';
const ACCOUNT_HOLDER = 'BUI HOANG THUAN';
const BANK_NAME = 'BIDV - PGD Sông Công';
const TRANSFER_NOTE = 'Moi Bui Hoang Thuan tac gia phan mem tao ma tran va bang dac ta de kiem tra ly cafe';

export const BuyMeCoffeeView: React.FC<BuyMeCoffeeViewProps> = ({ onNavigateMode }) => {
  const [copiedField, setCopiedField] = useState<'stk' | 'note' | 'hwid' | 'sheetName' | 'appsScript' | null>(null);
  const [manifestUrl, setManifestUrl] = useState<string>(() => {
    if (typeof window !== 'undefined') {
      return localStorage.getItem(UPDATE_MANIFEST_STORAGE_KEY) || DEFAULT_GITHUB_REPO || '';
    }
    return DEFAULT_GITHUB_REPO || '';
  });
  const [showUpdateSettings, setShowUpdateSettings] = useState(false);
  const [updateState, setUpdateState] = useState<UpdateCheckState>({
    status: 'idle',
    currentVersion: APP_VERSION,
    latestVersion: APP_VERSION,
    releaseDate: APP_RELEASE_DATE,
    notes: APP_CHANGELOG,
  });
  const zipInputRef = useRef<HTMLInputElement | null>(null);

  // License & Google Sheet management state
  const [licenseInfo, setLicenseInfo] = useState<LicenseInfo>(() => loadSavedLicenseInfo());
  const [licenseKeyInput, setLicenseKeyInput] = useState<string>('');
  const [licenseScriptUrl, setLicenseScriptUrl] = useState<string>(() => getSavedLicenseScriptUrl());
  const [showLicenseSettings, setShowLicenseSettings] = useState<boolean>(false);
  const [showFullLicenseKey, setShowFullLicenseKey] = useState<boolean>(false);
  const [isActivatingLicense, setIsActivatingLicense] = useState<boolean>(false);
  const [isVerifyingLicense, setIsVerifyingLicense] = useState<boolean>(false);
  const [isTestingScript, setIsTestingScript] = useState<boolean>(false);
  const [licenseFeedback, setLicenseFeedback] = useState<{ type: 'success' | 'error' | 'info'; text: string } | null>(null);
  const [showAppsScriptCode, setShowAppsScriptCode] = useState<boolean>(true);

  useEffect(() => {
    // Tải cấu hình phiên bản thực tế từ backend (nếu đang chạy server Node)
    fetch('/api/app-version')
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (!data) return;
        setUpdateState((prev) => ({
          ...prev,
          currentVersion: data.version || prev.currentVersion,
          releaseDate: data.releaseDate || prev.releaseDate,
          notes: Array.isArray(data.changelog) && data.changelog.length > 0 ? data.changelog : prev.notes,
        }));
        if (!localStorage.getItem(UPDATE_MANIFEST_STORAGE_KEY) && data.configuredManifestUrl) {
          setManifestUrl(data.configuredManifestUrl);
        }
      })
      .catch(() => {
        // Chạy ở chế độ Web tĩnh hoặc Windows standalone HttpListener
      });

    // Tải HWID chuẩn từ backend Windows / Node nếu có, fallback HWID trình duyệt nếu chạy web tĩnh
    fetch('/api/license/status')
      .then((res) => {
        const ctype = res.headers.get('content-type') || '';
        return res.ok && ctype.includes('application/json') ? res.json() : null;
      })
      .then((data) => {
        if (!data?.success) return;
        const localSaved = loadSavedLicenseInfo();
        const serverLic = data.license as LicenseInfo | undefined;
        const effectiveHwid = data.hwid || localSaved.hwid || getOrCreateClientHwid();
        if (serverLic?.licenseKey) {
          const merged: LicenseInfo = { ...serverLic, hwid: effectiveHwid };
          setLicenseInfo(merged);
          saveLicenseInfo(merged);
        } else {
          setLicenseInfo((prev) => {
            const next = { ...prev, hwid: effectiveHwid };
            saveLicenseInfo(next);
            return next;
          });
        }
        if (data.scriptUrl && !getSavedLicenseScriptUrl()) {
          setLicenseScriptUrl(data.scriptUrl);
          saveLicenseScriptUrl(data.scriptUrl);
        }
      })
      .catch(() => {
        // Static web hosting fallback
      });
  }, []);

  const reloadAppToLatest = () => {
    const base = window.location.href.split('#')[0].split('?')[0];
    window.location.replace(`${base}?v=${Date.now()}#moi-ly-cafe`);
  };

  const applyRemoteZipUpdate = async (zipUrl: string, effectiveManifestUrl: string, targetVer: string) => {
    setUpdateState((prev) => ({
      ...prev,
      status: 'updating',
      latestVersion: targetVer || prev.latestVersion,
      message: `Tìm thấy phiên bản mới v${targetVer} trên GitHub — đang tự động tải và cài đặt...`,
    }));

    const resp = await fetch('/api/apply-update', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        packageZipUrl: zipUrl,
        manifestUrl: effectiveManifestUrl,
      }),
    });
    const payload = await resp.json();
    if (!resp.ok) {
      throw new Error(payload?.error || 'Không thể tự động áp dụng bản cập nhật.');
    }
    setUpdateState((prev) => ({
      ...prev,
      status: 'updated',
      latestVersion: payload.newVersion || targetVer || prev.latestVersion,
      message: payload.message || 'Cập nhật thành công! Đang tải lại phần mềm...',
    }));
    setTimeout(() => {
      reloadAppToLatest();
    }, 1200);
  };

  const checkGitHubStaticFallback = async (source: string) => {
    const slug = parseGitHubRepoSlug(source);
    if (!slug) {
      const resp = await fetch(`${source}${source.includes('?') ? '&' : '?'}_t=${Date.now()}`);
      if (!resp.ok) throw new Error(`Không kết nối được tới nguồn cập nhật (HTTP ${resp.status}).`);
      const m = normalizeRemoteManifest(await resp.json());
      if (!m) throw new Error('Dữ liệu nguồn cập nhật không đúng định dạng version.json.');
      return m;
    }

    let best: ReturnType<typeof normalizeRemoteManifest> = null;
    try {
      const rel = await fetch(`https://api.github.com/repos/${slug}/releases/latest?_t=${Date.now()}`);
      if (rel.ok) best = normalizeRemoteManifest(await rel.json());
    } catch {}

    for (const branch of ['main', 'master']) {
      for (const fp of ['public/version.json', 'phien-ban-may-tinh/app/version.json', 'version.json']) {
        try {
          const r = await fetch(`https://raw.githubusercontent.com/${slug}/${branch}/${fp}?_t=${Date.now()}`);
          if (r.ok) {
            const bm = normalizeRemoteManifest(await r.json());
            if (bm && (!best || compareVersions(bm.version, best.version) > 0)) {
              best = {
                ...bm,
                downloadUrl: bm.downloadUrl || `https://github.com/${slug}/archive/refs/heads/${branch}.zip`,
                webUrl: bm.webUrl || `https://github.com/${slug}`,
              };
            }
            if (bm) return best!;
          }
        } catch {}
      }
    }
    if (!best) {
      throw new Error(`Chưa tìm thấy bản phát hành mới tại GitHub "${slug}".`);
    }
    return best;
  };

  const handleCheckUpdate = async (overrideUrl?: string) => {
    const customInput = (overrideUrl !== undefined ? overrideUrl : manifestUrl).trim();
    if (overrideUrl !== undefined) {
      if (customInput) localStorage.setItem(UPDATE_MANIFEST_STORAGE_KEY, customInput);
      else localStorage.removeItem(UPDATE_MANIFEST_STORAGE_KEY);
    }
    const urlToUse = customInput || DEFAULT_GITHUB_REPO;

    setUpdateState((prev) => ({
      ...prev,
      status: 'checking',
      message: 'Đang kiểm tra phiên bản mới từ máy chủ & GitHub của tác giả...',
    }));

    try {
      // 1. Kiểm tra xem máy chủ Web hiện tại đã có build mới hơn tab trình duyệt đang mở chưa (/version.json)
      try {
        const localWebRes = await fetch(`/version.json?_t=${Date.now()}`, { cache: 'no-store' });
        if (localWebRes.ok) {
          const webManifest = normalizeRemoteManifest(await localWebRes.json());
          if (webManifest && compareVersions(webManifest.version, APP_VERSION) > 0) {
            setUpdateState((prev) => ({
              ...prev,
              status: 'updated',
              latestVersion: webManifest.version,
              message: `Máy chủ đã có phiên bản mới v${webManifest.version}! Đang tự động tải lại giao diện mới...`,
            }));
            setTimeout(() => reloadAppToLatest(), 900);
            return;
          }
        }
      } catch {
        // Tiếp tục kiểm tra qua API hoặc GitHub
      }

      // 2. Gọi API backend (/api/check-update) — backend tự dùng DEFAULT_GITHUB_REPO / git remote nếu client không gửi link
      const resp = await fetch('/api/check-update', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ manifestUrl: customInput }),
      });

      const contentType = resp.headers.get('content-type') || '';
      if (contentType.includes('application/json')) {
        const payload = await resp.json();
        if (!resp.ok) {
          throw new Error(payload?.error || 'Không thể kiểm tra cập nhật.');
        }

        // Nếu phát hiện phiên bản mới trên GitHub và có thể tự cài đặt => tự động cập nhật luôn không cần thao tác thêm
        if (payload.hasUpdate && payload.canAutoApply && payload.packageZipUrl) {
          try {
            await applyRemoteZipUpdate(payload.packageZipUrl, urlToUse, payload.latestVersion);
            return;
          } catch (autoErr: any) {
            setUpdateState({
              status: 'available',
              currentVersion: payload.currentVersion || APP_VERSION,
              latestVersion: payload.latestVersion || APP_VERSION,
              releaseDate: payload.releaseDate || APP_RELEASE_DATE,
              notes: Array.isArray(payload.notes) ? payload.notes : [],
              downloadUrl: payload.downloadUrl || '',
              packageZipUrl: payload.packageZipUrl || '',
              webUrl: payload.webUrl || '',
              canAutoApply: Boolean(payload.canAutoApply),
              canWebReload: false,
              message: `Đã có phiên bản mới v${payload.latestVersion} nhưng cập nhật tự động bị gián đoạn (${autoErr?.message || 'lỗi mạng'}). Thầy/cô có thể bấm thử lại hoặc tải trực tiếp bên dưới.`,
            });
            return;
          }
        }

        setUpdateState({
          status: payload.hasUpdate ? 'available' : 'up_to_date',
          currentVersion: payload.currentVersion || APP_VERSION,
          latestVersion: payload.latestVersion || APP_VERSION,
          releaseDate: payload.releaseDate || APP_RELEASE_DATE,
          notes: Array.isArray(payload.notes) ? payload.notes : [],
          downloadUrl: payload.downloadUrl || '',
          packageZipUrl: payload.packageZipUrl || '',
          webUrl: payload.webUrl || '',
          canAutoApply: Boolean(payload.canAutoApply),
          canWebReload: false,
          message: payload.message,
        });
        return;
      }

      // 3. Fallback cho môi trường Web tĩnh (Vercel/Netlify/Static host không có Express backend)
      if (!urlToUse) {
        setUpdateState({
          status: 'up_to_date',
          currentVersion: APP_VERSION,
          latestVersion: APP_VERSION,
          releaseDate: APP_RELEASE_DATE,
          notes: APP_CHANGELOG,
          message: `Bạn đang dùng phiên bản v${APP_VERSION}. Chưa gắn địa chỉ kho GitHub mặc định của tác giả (DEFAULT_GITHUB_REPO).`,
        });
        return;
      }

      const remoteManifest = await checkGitHubStaticFallback(urlToUse);
      const hasUpdate = compareVersions(remoteManifest.version, APP_VERSION) > 0;
      setUpdateState({
        status: hasUpdate ? 'available' : 'up_to_date',
        currentVersion: APP_VERSION,
        latestVersion: remoteManifest.version,
        releaseDate: remoteManifest.releaseDate || APP_RELEASE_DATE,
        notes: remoteManifest.notes || [],
        downloadUrl: remoteManifest.downloadUrl || '',
        packageZipUrl: remoteManifest.packageZipUrl || '',
        webUrl: remoteManifest.webUrl || '',
        canAutoApply: false,
        canWebReload: false,
        message: hasUpdate
          ? `Đã có phiên bản mới v${remoteManifest.version} trên GitHub của tác giả!`
          : `Bạn đang sử dụng phiên bản mới nhất (v${APP_VERSION}).`,
      });
    } catch (error: any) {
      setUpdateState((prev) => ({
        ...prev,
        status: 'error',
        message: error?.message || 'Có lỗi xảy ra khi kiểm tra phiên bản mới.',
      }));
    }
  };

  const handleApplyUpdate = async () => {
    if (updateState.canWebReload) {
      reloadAppToLatest();
      return;
    }

    try {
      await applyRemoteZipUpdate(
        updateState.packageZipUrl || '',
        manifestUrl.trim() || DEFAULT_GITHUB_REPO,
        updateState.latestVersion
      );
    } catch (error: any) {
      setUpdateState((prev) => ({
        ...prev,
        status: 'error',
        message: error?.message || 'Cập nhật thất bại. Vui lòng thử tải trực tiếp bản mới.',
      }));
    }
  };

  const handleZipPackageSelected = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    setUpdateState((prev) => ({
      ...prev,
      status: 'updating',
      message: `Đang giải nén và cập nhật từ gói "${file.name}"...`,
    }));

    try {
      const resp = await fetch('/api/apply-update-zip', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/zip',
          'X-File-Name': encodeURIComponent(file.name),
        },
        body: file,
      });
      const contentType = resp.headers.get('content-type') || '';
      if (!contentType.includes('application/json')) {
        throw new Error(
          'Môi trường Web tĩnh hiện tại không hỗ trợ giải nén gói .zip trực tiếp. Thầy/cô vui lòng tải gói mới về máy hoặc chạy qua trình khởi chạy server.'
        );
      }
      const payload = await resp.json();
      if (!resp.ok) {
        throw new Error(payload?.error || 'Không thể cài đặt từ tệp .zip này.');
      }

      setUpdateState((prev) => ({
        ...prev,
        status: 'updated',
        latestVersion: payload.newVersion || prev.latestVersion,
        message: payload.message || 'Đã cập nhật gói mới thành công! Đang tải lại phần mềm...',
      }));
      setTimeout(() => {
        reloadAppToLatest();
      }, 1200);
    } catch (error: any) {
      setUpdateState((prev) => ({
        ...prev,
        status: 'error',
        message: error?.message || 'Lỗi khi áp dụng gói cập nhật .zip.',
      }));
    }
  };

  const handleCopy = async (text: string, field: 'stk' | 'note' | 'hwid' | 'sheetName' | 'appsScript') => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedField(field);
      setTimeout(() => setCopiedField(null), 2500);
    } catch {
      const ta = document.createElement('textarea');
      ta.value = text;
      document.body.appendChild(ta);
      ta.select();
      document.execCommand('copy');
      document.body.removeChild(ta);
      setCopiedField(field);
      setTimeout(() => setCopiedField(null), 2500);
    }
  };

  const handleTestLicenseScript = async () => {
    const cleanUrl = normalizeAppsScriptUrl(licenseScriptUrl || DEFAULT_LICENSE_SCRIPT_URL);
    if (!cleanUrl) {
      setLicenseFeedback({
        type: 'error',
        text: 'Vui lòng dán URL Web App (/exec) từ Google Apps Script của bảng QUẢN LÝ BẢN QUYỀN BHT MATRIX.',
      });
      return;
    }
    saveLicenseScriptUrl(cleanUrl);
    setLicenseScriptUrl(cleanUrl);
    setIsTestingScript(true);
    setLicenseFeedback(null);
    try {
      // Thử qua backend Node trước, fallback trực tiếp trình duyệt nếu chạy Web tĩnh
      try {
        const resp = await fetch('/api/license/ping', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ scriptUrl: cleanUrl }),
        });
        const ctype = resp.headers.get('content-type') || '';
        if (ctype.includes('application/json')) {
          const payload = await resp.json();
          if (!resp.ok) throw new Error(payload?.error || 'Không kết nối được tới Google Sheet.');
          setLicenseFeedback({
            type: 'success',
            text: `${payload.data?.message || 'Kết nối thành công!'} (Đang có ${payload.data?.totalKeys ?? 0} Key trong ${LICENSE_TAB_NAME}).`,
          });
          return;
        }
      } catch (backendErr: any) {
        if (backendErr?.message && !String(backendErr.message).includes('JSON')) {
          throw backendErr;
        }
      }

      const directRes = await callLicenseAppsScriptDirect(cleanUrl, { action: 'ping' });
      if (!directRes?.ok) {
        throw new Error(directRes?.message || 'Google Sheet chưa phản hồi hợp lệ.');
      }
      setLicenseFeedback({
        type: 'success',
        text: `${directRes.message || 'Kết nối thành công!'} (Đang có ${directRes.totalKeys ?? 0} Key trong ${LICENSE_TAB_NAME}).`,
      });
    } catch (err: any) {
      setLicenseFeedback({
        type: 'error',
        text: err?.message || 'Không thể kết nối Google Apps Script.',
      });
    } finally {
      setIsTestingScript(false);
    }
  };

  const handleActivateLicense = async () => {
    const cleanKey = licenseKeyInput.trim().toUpperCase();
    if (!cleanKey) {
      setLicenseFeedback({ type: 'error', text: 'Vui lòng nhập Mã Key bản quyền.' });
      return;
    }
    const effectiveScriptUrl = normalizeAppsScriptUrl(licenseScriptUrl || DEFAULT_LICENSE_SCRIPT_URL);
    if (effectiveScriptUrl) saveLicenseScriptUrl(effectiveScriptUrl);

    setIsActivatingLicense(true);
    setLicenseFeedback(null);
    try {
      // 1. Thử kích hoạt qua backend Node/Windows trước
      try {
        const resp = await fetch('/api/license/activate', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ licenseKey: cleanKey, scriptUrl: effectiveScriptUrl }),
        });
        const ctype = resp.headers.get('content-type') || '';
        if (ctype.includes('application/json')) {
          const payload = await resp.json();
          if (!resp.ok || !payload?.ok) {
            throw new Error(payload?.error || 'Kích hoạt bản quyền thất bại.');
          }
          const updated = payload.license as LicenseInfo;
          setLicenseInfo(updated);
          saveLicenseInfo(updated);
          setLicenseKeyInput('');
          setLicenseFeedback({ type: 'success', text: payload.message || 'Kích hoạt bản quyền thành công!' });
          return;
        }
      } catch (backendErr: any) {
        // Nếu là lỗi nghiệp vụ từ backend (key sai, khóa, trùng HWID, thiếu scriptUrl) -> ném ra luôn
        if (backendErr?.message && !String(backendErr.message).includes('Failed to fetch')) {
          throw backendErr;
        }
      }

      // 2. Fallback chạy trực tiếp trên trình duyệt (Web tĩnh)
      if (!effectiveScriptUrl) {
        throw new Error(
          'Chưa cấu hình Link Google Apps Script (/exec). Vui lòng mở "Cài đặt Google Sheet" để dán URL kết nối bảng QUẢN LÝ BẢN QUYỀN BHT MATRIX.'
        );
      }
      const hwid = licenseInfo.hwid || getOrCreateClientHwid();
      const remote = await callLicenseAppsScriptDirect(effectiveScriptUrl, {
        action: 'activate',
        licenseKey: cleanKey,
        hwid,
      });
      if (!remote?.ok) {
        throw new Error(remote?.message || 'Kích hoạt bản quyền thất bại.');
      }
      const updated: LicenseInfo = {
        active: true,
        status: 'active',
        licenseKey: String(remote.licenseKey || cleanKey).trim(),
        customerName: String(remote.customerName || '').trim(),
        contact: String(remote.contact || '').trim(),
        durationDays: typeof remote.durationDays === 'number' ? remote.durationDays : Number(remote.durationDays) || 0,
        activatedAt: String(remote.activatedAt || '').trim(),
        expiresAt: String(remote.expiresAt || '').trim(),
        hwid,
        lastCheckedAt: String(remote.lastCheckedAt || '').trim(),
        note: String(remote.note || '').trim(),
        scriptUrl: effectiveScriptUrl,
        message: String(remote.message || 'Kích hoạt bản quyền thành công!'),
      };
      setLicenseInfo(updated);
      saveLicenseInfo(updated);
      setLicenseKeyInput('');
      setLicenseFeedback({ type: 'success', text: updated.message || 'Kích hoạt bản quyền thành công!' });
    } catch (err: any) {
      setLicenseFeedback({ type: 'error', text: err?.message || 'Kích hoạt bản quyền không thành công.' });
    } finally {
      setIsActivatingLicense(false);
    }
  };

  const handleVerifyLicense = async () => {
    if (!licenseInfo.licenseKey) return;
    const effectiveScriptUrl = normalizeAppsScriptUrl(licenseScriptUrl || licenseInfo.scriptUrl || DEFAULT_LICENSE_SCRIPT_URL);
    setIsVerifyingLicense(true);
    setLicenseFeedback(null);
    try {
      try {
        const resp = await fetch('/api/license/verify', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ licenseKey: licenseInfo.licenseKey, scriptUrl: effectiveScriptUrl }),
        });
        const ctype = resp.headers.get('content-type') || '';
        if (ctype.includes('application/json')) {
          const payload = await resp.json();
          if (payload?.license) {
            setLicenseInfo(payload.license);
            saveLicenseInfo(payload.license);
          }
          if (!resp.ok || !payload?.ok) {
            throw new Error(payload?.error || 'Bản quyền không còn hợp lệ.');
          }
          setLicenseFeedback({ type: 'success', text: payload.message || 'Bản quyền đang hoạt động hợp lệ!' });
          return;
        }
      } catch (backendErr: any) {
        if (backendErr?.message && !String(backendErr.message).includes('Failed to fetch')) {
          throw backendErr;
        }
      }

      if (!effectiveScriptUrl) {
        throw new Error('Chưa có Link Google Apps Script (/exec) để kiểm tra trực tuyến.');
      }
      const hwid = licenseInfo.hwid || getOrCreateClientHwid();
      const remote = await callLicenseAppsScriptDirect(effectiveScriptUrl, {
        action: 'verify',
        licenseKey: licenseInfo.licenseKey,
        hwid,
      });
      if (!remote?.ok) {
        const code = String(remote?.code || '');
        const invalidInfo: LicenseInfo = {
          ...licenseInfo,
          active: false,
          status: code === 'LOCKED' ? 'locked' : code === 'EXPIRED' ? 'expired' : code === 'HWID_MISMATCH' ? 'mismatch' : 'unactivated',
          lastCheckedAt: new Date().toLocaleString('vi-VN'),
          message: remote?.message || 'Bản quyền không còn hợp lệ.',
        };
        setLicenseInfo(invalidInfo);
        saveLicenseInfo(invalidInfo);
        throw new Error(invalidInfo.message);
      }
      const updated: LicenseInfo = {
        ...licenseInfo,
        active: true,
        status: 'active',
        customerName: String(remote.customerName || licenseInfo.customerName || ''),
        contact: String(remote.contact || licenseInfo.contact || ''),
        durationDays: typeof remote.durationDays === 'number' ? remote.durationDays : licenseInfo.durationDays,
        expiresAt: String(remote.expiresAt || licenseInfo.expiresAt || ''),
        lastCheckedAt: String(remote.lastCheckedAt || new Date().toLocaleString('vi-VN')),
        note: String(remote.note || licenseInfo.note || ''),
        message: String(remote.message || 'Bản quyền hợp lệ.'),
      };
      setLicenseInfo(updated);
      saveLicenseInfo(updated);
      setLicenseFeedback({ type: 'success', text: updated.message || 'Bản quyền đang hoạt động hợp lệ!' });
    } catch (err: any) {
      setLicenseFeedback({ type: 'error', text: err?.message || 'Không thể kiểm tra bản quyền.' });
    } finally {
      setIsVerifyingLicense(false);
    }
  };

  const handleDeactivateLicense = async () => {
    try {
      await fetch('/api/license/deactivate', { method: 'POST' });
    } catch {}
    clearSavedLicenseInfo();
    const hwid = licenseInfo.hwid || getOrCreateClientHwid();
    const resetInfo: LicenseInfo = {
      active: false,
      status: 'unactivated',
      licenseKey: '',
      hwid,
      scriptUrl: licenseScriptUrl,
    };
    setLicenseInfo(resetInfo);
    setLicenseFeedback({ type: 'info', text: 'Đã gỡ Key bản quyền khỏi máy này.' });
  };

  return (
    <div className="space-y-6 animate-in fade-in duration-200">
      {/* Top Hero Banner */}
      <div className="bg-gradient-to-r from-amber-600 via-orange-600 to-rose-600 rounded-2xl p-6 text-white shadow-md">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="flex items-start gap-3.5">
            <div className="w-12 h-12 rounded-xl bg-white/20 backdrop-blur-xs flex items-center justify-center shrink-0">
              <Coffee className="w-7 h-7 text-amber-100" />
            </div>
            <div>
              <div className="flex items-center gap-2 flex-wrap">
                <h2 className="text-xl font-black tracking-tight">
                  Giới Thiệu Phần Mềm BHT MATRIX
                </h2>
              </div>
              <p className="text-xs sm:text-sm text-amber-50 mt-1.5 leading-relaxed max-w-3xl">
                Cảm ơn thầy/cô đã tin tưởng sử dụng phần mềm trong công tác soạn Ma trận, Bản đặc tả và Đề kiểm tra. Mọi sự động viên, góp ý và những ly cafe tinh thần của thầy/cô là động lực để tác giả tiếp tục nâng cấp công cụ ngày càng hoàn thiện và miễn phí cho cộng đồng nhà giáo.
              </p>
            </div>
          </div>

          {onNavigateMode && (
            <button
              type="button"
              onClick={() => onNavigateMode('matrix_plan', '#ma-tran')}
              className="inline-flex items-center gap-1.5 px-4 py-2 bg-white/20 hover:bg-white/30 text-white text-xs font-bold rounded-xl border border-white/30 transition-colors cursor-pointer shrink-0 self-start md:self-auto"
            >
              <ArrowLeft className="w-4 h-4" />
              <span>Quay lại soạn ma trận</span>
            </button>
          )}
        </div>
      </div>

      {/* Main 2-Column Content */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left: Software Introduction */}
        <div className="lg:col-span-7 space-y-5">
          <div className="bg-white rounded-2xl border border-slate-200 shadow-xs p-5 sm:p-6 space-y-4">
            <div className="flex items-center gap-2.5 pb-3 border-b border-slate-100">
              <div className="w-9 h-9 rounded-xl bg-blue-100 text-blue-700 flex items-center justify-center shrink-0">
                <BookOpen className="w-5 h-5" />
              </div>
              <div>
                <h3 className="text-base font-bold text-slate-900">
                  Giới thiệu về BHT MATRIX — Phần mềm Tạo Ma Trận, Bản Đặc Tả &amp; Đề Kiểm Tra
                </h3>
                <p className="text-xs text-slate-500">
                  Công cụ chuyên dụng hỗ trợ giáo viên THCS &amp; THPT theo Chương trình GDPT 2018
                </p>
              </div>
            </div>

            <div className="text-xs text-slate-700 leading-relaxed space-y-3">
              <p>
                <strong>BHT MATRIX</strong> được phát triển với mục tiêu giảm tải áp lực giấy tờ, giúp thầy/cô thiết kế trọn vẹn hồ sơ đề kiểm tra định kì nhanh chóng, chính xác và chuẩn mực hành chính nhà trường Việt Nam.
              </p>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
                <div className="p-3.5 rounded-xl bg-blue-50/70 border border-blue-200/80 space-y-1">
                  <div className="font-bold text-blue-900 flex items-center gap-1.5">
                    <Sparkles className="w-4 h-4 text-blue-600" />
                    <span>Đa chế độ thiết kế linh hoạt</span>
                  </div>
                  <p className="text-[11px] text-blue-900/80 leading-relaxed">
                    Hỗ trợ đầy đủ 4 luồng nghiệp vụ: Ma trận CV 7991/BGDĐT (4 dạng thức), Cấu trúc Mẫu TN–TL (4 mức độ, Phân môn), Tạo đề tương tự từ đề gốc, và Tạo đề giữ nguyên 100% ma trận tải lên.
                  </p>
                </div>

                <div className="p-3.5 rounded-xl bg-emerald-50/70 border border-emerald-200/80 space-y-1">
                  <div className="font-bold text-emerald-900 flex items-center gap-1.5">
                    <ShieldCheck className="w-4 h-4 text-emerald-600" />
                    <span>Chuẩn SGK &amp; Khóa điểm chủ đề</span>
                  </div>
                  <p className="text-[11px] text-emerald-900/80 leading-relaxed">
                    Khóa chặt nội dung theo đúng môn học, khối lớp CT GDPT 2018; cho phép tải file Sách giáo khoa lớn tới 300MB hoặc gắn link tài liệu; bảo toàn tuyệt đối điểm số từng chủ đề thầy/cô đã nhập.
                  </p>
                </div>

                <div className="p-3.5 rounded-xl bg-violet-50/70 border border-violet-200/80 space-y-1">
                  <div className="font-bold text-violet-900 flex items-center gap-1.5">
                    <Award className="w-4 h-4 text-violet-600" />
                    <span>Hình vẽ &amp; Đáp án chi tiết</span>
                  </div>
                  <p className="text-[11px] text-violet-900/80 leading-relaxed">
                    Tự động phân tích dữ kiện để vẽ hình SVG chính xác, hỗ trợ tạo ảnh giáo dục bằng Google AI hoặc tìm ảnh trực tiếp từ Wikimedia Commons, kèm lời giải chi tiết &amp; barem chấm từng bước.
                  </p>
                </div>

                <div className="p-3.5 rounded-xl bg-amber-50/70 border border-amber-200/80 space-y-1">
                  <div className="font-bold text-amber-900 flex items-center gap-1.5">
                    <Heart className="w-4 h-4 text-rose-500" />
                    <span>Chạy mượt trên cả Web &amp; Windows</span>
                  </div>
                  <p className="text-[11px] text-amber-950/80 leading-relaxed">
                    Xuất file Word (.docx), Excel (.xlsx), In/PDF chỉ với 1 chạm; hỗ trợ chế độ trình chiếu màn hình lớn (Zoom 130%, F11) và đóng gói gọn nhẹ chạy trên trình duyệt Web lẫn ứng dụng Windows (.exe).
                  </p>
                </div>
              </div>
            </div>

            {/* Author Card */}
            <div className="mt-2 p-4 rounded-xl bg-slate-50 border border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="flex items-center gap-3">
                <div className="w-11 h-11 rounded-full bg-gradient-to-br from-amber-500 to-orange-600 text-white font-black flex items-center justify-center text-sm shadow-xs shrink-0">
                  BT
                </div>
                <div>
                  <div className="text-xs font-extrabold text-slate-900 flex items-center gap-1.5">
                    <span>Tác giả phát triển: Bùi Hoàng Thuấn</span>
                  </div>
                  <div className="text-[11px] text-slate-500 mt-0.5">
                    Trường TH&amp;THCS Bách Quang – Phường Bách Quang
                  </div>
                </div>
              </div>
              <div className="text-[11px] font-semibold text-amber-800 bg-amber-100/80 px-3 py-1.5 rounded-lg border border-amber-200 self-start sm:self-auto">
                Phiên bản GDPT 2018 • Web &amp; Windows
              </div>
            </div>
          </div>

          {/* Software Update Card */}
          <div className="bg-white rounded-2xl border border-slate-200 shadow-xs p-5 space-y-3.5">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="flex items-start gap-2.5">
                <div className="w-9 h-9 rounded-xl bg-sky-100 text-sky-700 flex items-center justify-center shrink-0">
                  <RefreshCw className={`w-4.5 h-4.5 ${updateState.status === 'checking' || updateState.status === 'updating' ? 'animate-spin' : ''}`} />
                </div>
                <div>
                  <div className="flex items-center gap-2 flex-wrap">
                    <h4 className="text-sm font-bold text-slate-900">
                      Kiểm tra &amp; Cập nhật phần mềm
                    </h4>
                    <span className="px-2 py-0.5 rounded-full text-[11px] font-bold bg-sky-50 text-sky-800 border border-sky-200">
                      Phiên bản v{updateState.currentVersion}
                    </span>
                  </div>
                  <p className="text-[11px] text-slate-500 mt-0.5">
                    Ngày phát hành: {updateState.releaseDate} • Tự động kiểm tra bản mới từ tác giả và nâng cấp giữ nguyên dữ liệu
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-2 flex-wrap shrink-0">
                <button
                  id="btn-check-software-update"
                  type="button"
                  disabled={updateState.status === 'checking' || updateState.status === 'updating'}
                  onClick={() => handleCheckUpdate()}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold bg-gradient-to-r from-sky-600 to-blue-700 hover:from-sky-700 hover:to-blue-800 disabled:opacity-60 text-white shadow-xs transition-all cursor-pointer"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${updateState.status === 'checking' ? 'animate-spin' : ''}`} />
                  <span>
                    {updateState.status === 'checking'
                      ? 'Đang kiểm tra...'
                      : updateState.status === 'updating'
                      ? 'Đang cập nhật...'
                      : 'Cập nhật phần mềm'}
                  </span>
                </button>

                <button
                  type="button"
                  onClick={() => setShowUpdateSettings((prev) => !prev)}
                  className="inline-flex items-center gap-1 px-2.5 py-2 rounded-xl text-xs font-semibold bg-slate-100 hover:bg-slate-200 text-slate-700 border border-slate-200 transition-colors cursor-pointer"
                  title="Cấu hình link tác giả hoặc nạp gói .zip cập nhật"
                >
                  <Settings2 className="w-3.5 h-3.5" />
                  <span>Nguồn / Gói .zip</span>
                </button>
              </div>
            </div>

            {/* Update Status Result */}
            {updateState.status === 'available' && (
              <div className="p-3.5 rounded-xl bg-emerald-50 border border-emerald-300 space-y-2.5 text-xs">
                <div className="flex items-start gap-2 text-emerald-900">
                  <Sparkles className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                  <div>
                    <div className="font-extrabold">
                      Có phiên bản mới: v{updateState.latestVersion}{' '}
                      {updateState.releaseDate ? `(${updateState.releaseDate})` : ''}
                    </div>
                    {updateState.message && (
                      <p className="text-[11px] text-emerald-800 mt-0.5">{updateState.message}</p>
                    )}
                  </div>
                </div>

                {updateState.notes && updateState.notes.length > 0 && (
                  <ul className="list-disc pl-6 space-y-1 text-[11px] text-emerald-900/90">
                    {updateState.notes.map((n, i) => (
                      <li key={i}>{n}</li>
                    ))}
                  </ul>
                )}

                <div className="flex items-center gap-2 flex-wrap pt-1">
                  {(updateState.canAutoApply || updateState.canWebReload) && (
                    <button
                      type="button"
                      onClick={handleApplyUpdate}
                      className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg text-xs font-bold bg-emerald-600 hover:bg-emerald-700 text-white shadow-xs cursor-pointer"
                    >
                      <Download className="w-3.5 h-3.5" />
                      <span>
                        {updateState.canWebReload
                          ? `Cập nhật & Tải lại lên v${updateState.latestVersion}`
                          : `Cài đặt tự động v${updateState.latestVersion}`}
                      </span>
                    </button>
                  )}

                  {(updateState.downloadUrl || updateState.webUrl) && (
                    <a
                      href={updateState.downloadUrl || updateState.webUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold bg-white hover:bg-emerald-100 text-emerald-800 border border-emerald-300 cursor-pointer"
                    >
                      <ExternalLink className="w-3.5 h-3.5" />
                      <span>Tải bản mới từ tác giả</span>
                    </a>
                  )}
                </div>
              </div>
            )}

            {(updateState.status === 'up_to_date' || updateState.status === 'updated') && (
              <div className="p-3 rounded-xl bg-emerald-50/70 border border-emerald-200 flex items-start gap-2 text-xs text-emerald-900">
                <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                <div>
                  <div className="font-bold">{updateState.message}</div>
                  {updateState.notes && updateState.notes.length > 0 && (
                    <ul className="list-disc pl-4 mt-1.5 space-y-0.5 text-[11px] text-emerald-800/90">
                      {updateState.notes.slice(0, 4).map((item, idx) => (
                        <li key={idx}>{item}</li>
                      ))}
                    </ul>
                  )}
                </div>
              </div>
            )}

            {updateState.status === 'error' && (
              <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 flex items-start gap-2 text-xs text-rose-800">
                <AlertCircle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
                <span>{updateState.message}</span>
              </div>
            )}

            {/* Advanced Author Manifest URL / Offline ZIP Updater */}
            {showUpdateSettings && (
              <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 space-y-3 text-xs">
                <div>
                  <label className="block text-[11px] font-bold text-slate-700 mb-1">
                    Link kiểm tra phiên bản từ tác giả (file <code className="text-sky-700">version.json</code> hoặc link GitHub Release):
                  </label>
                  <div className="flex flex-col sm:flex-row gap-2">
                    <input
                      type="url"
                      value={manifestUrl}
                      onChange={(e) => setManifestUrl(e.target.value)}
                      placeholder="Ví dụ: https://github.com/... hoặc https://ten-mien/version.json"
                      className="flex-1 px-3 py-1.5 rounded-lg border border-slate-300 bg-white text-xs text-slate-800 focus:outline-none focus:ring-2 focus:ring-sky-500/30 focus:border-sky-500"
                    />
                    <button
                      type="button"
                      onClick={() => handleCheckUpdate(manifestUrl)}
                      disabled={updateState.status === 'checking' || updateState.status === 'updating'}
                      className="inline-flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold bg-sky-600 hover:bg-sky-700 disabled:opacity-60 text-white shrink-0 cursor-pointer"
                    >
                      <RefreshCw className="w-3.5 h-3.5" />
                      <span>Lưu &amp; Kiểm tra</span>
                    </button>
                  </div>
                </div>

                <div className="pt-2.5 border-t border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                  <div className="text-[11px] text-slate-600">
                    Hoặc nếu đã tải sẵn gói cập nhật <code className="font-semibold text-slate-800">.zip</code> do tác giả gửi về máy:
                  </div>
                  <div>
                    <input
                      ref={zipInputRef}
                      type="file"
                      accept=".zip,application/zip"
                      onChange={handleZipPackageSelected}
                      className="hidden"
                    />
                    <button
                      type="button"
                      disabled={updateState.status === 'updating'}
                      onClick={() => zipInputRef.current?.click()}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold bg-amber-600 hover:bg-amber-700 disabled:opacity-60 text-white cursor-pointer"
                    >
                      <Upload className="w-3.5 h-3.5" />
                      <span>Nạp gói cập nhật (.zip)</span>
                    </button>
                  </div>
                </div>
              </div>
            )}
          </div>

          {/* Google Sheet License Management Guide Card */}
          <div className="bg-white rounded-2xl border border-emerald-200 shadow-xs p-5 sm:p-6 space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-slate-100">
              <div className="flex items-start gap-2.5">
                <div className="w-9 h-9 rounded-xl bg-emerald-100 text-emerald-700 flex items-center justify-center shrink-0">
                  <FileSpreadsheet className="w-5 h-5" />
                </div>
                <div>
                  <h4 className="text-sm font-bold text-slate-900">
                    Hướng dẫn tạo Google Sheet tạo &amp; quản lý Key bản quyền
                  </h4>
                  <p className="text-[11px] text-slate-500 mt-0.5">
                    Tên Google Sheet chuẩn:{' '}
                    <strong className="text-emerald-800">{LICENSE_SHEET_NAME}</strong> • Tab:{' '}
                    <code className="font-semibold text-slate-700">{LICENSE_TAB_NAME}</code> • Menu:{' '}
                    <strong className="text-amber-700">{LICENSE_MENU_TITLE}</strong>
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-1.5 flex-wrap shrink-0">
                <button
                  type="button"
                  onClick={() => handleCopy(LICENSE_SHEET_NAME, 'sheetName')}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-[11px] font-bold bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border border-emerald-200 cursor-pointer"
                  title="Sao chép tên Google Sheet chuẩn"
                >
                  {copiedField === 'sheetName' ? (
                    <>
                      <Check className="w-3.5 h-3.5 text-emerald-600" />
                      <span>Đã chép tên Sheet</span>
                    </>
                  ) : (
                    <>
                      <Copy className="w-3.5 h-3.5" />
                      <span>Copy tên Sheet</span>
                    </>
                  )}
                </button>
                <button
                  type="button"
                  onClick={() => handleCopy(GOOGLE_SHEET_APPS_SCRIPT_CODE, 'appsScript')}
                  className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg text-[11px] font-bold bg-emerald-600 hover:bg-emerald-700 text-white shadow-xs cursor-pointer"
                  title="Sao chép toàn bộ mã Google Apps Script để dán vào Google Sheet"
                >
                  {copiedField === 'appsScript' ? (
                    <>
                      <Check className="w-3.5 h-3.5" />
                      <span>Đã chép Apps Script!</span>
                    </>
                  ) : (
                    <>
                      <Copy className="w-3.5 h-3.5" />
                      <span>Copy mã Apps Script</span>
                    </>
                  )}
                </button>
              </div>
            </div>

            {/* 5-step Setup Guide */}
            <ol className="text-xs text-slate-700 space-y-2 list-decimal pl-5 leading-relaxed">
              <li>
                Truy cập{' '}
                <a
                  href="https://sheets.google.com"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-blue-700 font-semibold underline hover:text-blue-800"
                >
                  Google Sheets
                </a>{' '}
                tạo một bảng tính trống mới và đặt tên chính xác là{' '}
                <strong className="text-emerald-800 bg-emerald-50 px-1.5 py-0.5 rounded border border-emerald-200">
                  {LICENSE_SHEET_NAME}
                </strong>
                .
              </li>
              <li>
                Trên thanh menu Google Sheet chọn <strong>Tiện ích mở rộng (Extensions) → Apps Script</strong>, xóa toàn bộ mã mẫu mặc định và dán đoạn mã <strong>Google Apps Script</strong> bên dưới vào tệp <code className="text-slate-800 font-semibold">Code.gs</code>, sau đó nhấn Lưu (<strong>Ctrl+S</strong>).
              </li>
              <li>
                Quay lại bảng tính Google Sheet và nhấn <strong>F5</strong> để tải lại trang. Menu{' '}
                <strong className="text-amber-800">{LICENSE_MENU_TITLE}</strong> sẽ xuất hiện trên thanh công cụ → bấm{' '}
                <strong>1. Khởi tạo bảng {LICENSE_SHEET_NAME}</strong> (lần đầu Google hỏi quyền thì chọn <em>Xem lại quyền → Nâng cao → Đi tới dự án → Cho phép</em>). Hệ thống sẽ tạo tab <code className="font-semibold text-emerald-800">{LICENSE_TAB_NAME}</code> với 10 cột chuẩn.
              </li>
              <li>
                Dùng các mục trong <strong>{LICENSE_MENU_TITLE}</strong> để tạo nhanh Key 30 ngày, Key vĩnh viễn (<strong>Số ngày = 0</strong>), tạo Key gắn tên khách hàng/SĐT, <strong>Reset Mã máy (HWID)</strong> khi khách đổi máy, hoặc <strong>Khóa / Mở khóa Key</strong> trực tiếp.
              </li>
              <li>
                Để phần mềm kiểm tra &amp; kích hoạt Key tự động: trong Apps Script bấm{' '}
                <strong>Triển khai (Deploy) → Triển khai mới (New deployment) → Ứng dụng web (Web app)</strong>; chọn <em>Thực thi dưới danh nghĩa:</em> <strong>Tôi (Me)</strong> và <em>Ai có quyền truy cập:</em> <strong>Bất kỳ ai (Anyone)</strong> → bấm <strong>Triển khai</strong> rồi copy URL kết thúc bằng <code className="font-semibold text-blue-700">/exec</code> dán vào mục <strong>Cài đặt Google Sheet (/exec)</strong> ở khung Kích hoạt bản quyền bên cạnh.
              </li>
            </ol>

            {/* 10-column Preview Table */}
            <div className="space-y-1.5">
              <div className="text-[11px] font-bold text-slate-800">
                Cấu trúc 10 cột chuẩn của trang tính <code className="text-emerald-700">{LICENSE_TAB_NAME}</code> (tự động tạo bởi Apps Script):
              </div>
              <div className="overflow-x-auto border border-slate-200 rounded-xl">
                <table className="w-full text-[11px] border-collapse">
                  <thead>
                    <tr className="bg-blue-900 text-white font-bold text-left">
                      <th className="py-1.5 px-2.5 border-r border-blue-800 w-10 text-center">Cột</th>
                      <th className="py-1.5 px-2.5 border-r border-blue-800">Tên tiêu đề cột</th>
                      <th className="py-1.5 px-2.5">Ý nghĩa &amp; cách dùng</th>
                    </tr>
                  </thead>
                  <tbody>
                    {LICENSE_SHEET_COLUMNS.map((c, idx) => (
                      <tr key={c.col} className={idx % 2 === 0 ? 'bg-white' : 'bg-slate-50/70'}>
                        <td className="py-1 px-2.5 border-t border-r border-slate-200 text-center font-mono font-bold text-blue-800">
                          {c.col}
                        </td>
                        <td className="py-1 px-2.5 border-t border-r border-slate-200 font-semibold text-slate-900 whitespace-nowrap">
                          {c.name}
                        </td>
                        <td className="py-1 px-2.5 border-t border-slate-200 text-slate-600">
                          {c.desc}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>

            {/* Expandable Code Preview */}
            <div className="border border-slate-200 rounded-xl overflow-hidden">
              <button
                type="button"
                onClick={() => setShowAppsScriptCode((prev) => !prev)}
                className="w-full px-3.5 py-2.5 bg-slate-50 hover:bg-slate-100 flex items-center justify-between text-xs font-bold text-slate-800 cursor-pointer"
              >
                <span>Mã nguồn Google Apps Script (Code.gs) đầy đủ — dán trực tiếp vào Google Sheet</span>
                {showAppsScriptCode ? (
                  <ChevronUp className="w-4 h-4 text-slate-500" />
                ) : (
                  <ChevronDown className="w-4 h-4 text-slate-500" />
                )}
              </button>
              {showAppsScriptCode && (
                <div className="bg-slate-900 text-slate-100 p-3 text-[11px] font-mono overflow-x-auto max-h-72 overflow-y-auto leading-relaxed">
                  <pre className="whitespace-pre">{GOOGLE_SHEET_APPS_SCRIPT_CODE}</pre>
                </div>
              )}
            </div>
          </div>
        </div>

        {/* Right: License Card + Buy Me A Coffee / VietQR Card */}
        <div className="lg:col-span-5 space-y-5">
          {/* License Information & Activation Card */}
          <div className="bg-white rounded-2xl border border-indigo-200 shadow-sm overflow-hidden">
            <div className="px-5 py-3.5 bg-gradient-to-r from-indigo-50 via-blue-50 to-sky-50 border-b border-indigo-200 flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <KeyRound className="w-4.5 h-4.5 text-indigo-700" />
                <h3 className="text-sm font-black text-indigo-950 uppercase tracking-wide">
                  Thông Tin &amp; Kích Hoạt Bản Quyền
                </h3>
              </div>
              <span
                className={`px-2.5 py-0.5 rounded-full text-[11px] font-bold border ${
                  licenseInfo.active
                    ? 'bg-emerald-100 text-emerald-800 border-emerald-300'
                    : licenseInfo.status === 'locked'
                    ? 'bg-rose-100 text-rose-800 border-rose-300'
                    : licenseInfo.status === 'expired'
                    ? 'bg-orange-100 text-orange-800 border-orange-300'
                    : 'bg-amber-100 text-amber-800 border-amber-300'
                }`}
              >
                {licenseInfo.active
                  ? 'Đã kích hoạt'
                  : licenseInfo.status === 'locked'
                  ? 'Key đã khóa'
                  : licenseInfo.status === 'expired'
                  ? 'Đã hết hạn'
                  : licenseInfo.status === 'mismatch'
                  ? 'Khác thiết bị'
                  : 'Chưa kích hoạt'}
              </span>
            </div>

            <div className="p-4 sm:p-5 space-y-3.5 text-xs">
              {/* Machine HWID box */}
              <div className="p-2.5 rounded-xl bg-slate-50 border border-slate-200 flex items-center justify-between gap-2">
                <div className="min-w-0">
                  <div className="text-[10px] font-bold uppercase text-slate-500 flex items-center gap-1">
                    <Cpu className="w-3 h-3 text-indigo-600" />
                    <span>Mã máy của bạn (HWID):</span>
                  </div>
                  <div className="font-mono font-bold text-slate-900 text-xs mt-0.5 truncate">
                    {licenseInfo.hwid || 'Đang nhận diện...'}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => handleCopy(licenseInfo.hwid || '', 'hwid')}
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-white hover:bg-indigo-50 text-indigo-700 border border-indigo-200 text-[11px] font-bold shrink-0 cursor-pointer"
                  title="Sao chép Mã máy để gửi cho tác giả hoặc kiểm tra trên Google Sheet"
                >
                  {copiedField === 'hwid' ? (
                    <>
                      <Check className="w-3 h-3 text-emerald-600" />
                      <span>Đã chép</span>
                    </>
                  ) : (
                    <>
                      <Copy className="w-3 h-3" />
                      <span>Chép HWID</span>
                    </>
                  )}
                </button>
              </div>

              {/* Active or saved license details */}
              {licenseInfo.licenseKey && (
                <div className="p-3 rounded-xl bg-emerald-50/60 border border-emerald-200 space-y-1.5 text-[11px]">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-slate-600">Mã Key:</span>
                    <div className="flex items-center gap-1.5">
                      <span className="font-mono font-bold text-slate-900">
                        {showFullLicenseKey ? licenseInfo.licenseKey : maskLicenseKey(licenseInfo.licenseKey)}
                      </span>
                      <button
                        type="button"
                        onClick={() => setShowFullLicenseKey((v) => !v)}
                        className="p-0.5 text-slate-500 hover:text-slate-800 cursor-pointer"
                        title={showFullLicenseKey ? 'Ẩn bớt Mã Key' : 'Hiện đầy đủ Mã Key'}
                      >
                        {showFullLicenseKey ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                      </button>
                    </div>
                  </div>
                  {licenseInfo.customerName && (
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-slate-600">Khách hàng / Đơn vị:</span>
                      <strong className="text-slate-900 text-right">{licenseInfo.customerName}</strong>
                    </div>
                  )}
                  {licenseInfo.contact && (
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-slate-600">SĐT / Email:</span>
                      <span className="font-semibold text-slate-800">{licenseInfo.contact}</span>
                    </div>
                  )}
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-slate-600">Thời hạn:</span>
                    <span className="font-bold text-emerald-800">
                      {licenseInfo.durationDays === 0 || licenseInfo.expiresAt === 'Vĩnh viễn'
                        ? 'Vĩnh viễn'
                        : licenseInfo.expiresAt
                        ? `Hết hạn: ${licenseInfo.expiresAt}`
                        : licenseInfo.durationDays
                        ? `${licenseInfo.durationDays} ngày`
                        : 'Đang hoạt động'}
                    </span>
                  </div>
                  {licenseInfo.activatedAt && (
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-slate-600">Ngày kích hoạt:</span>
                      <span className="text-slate-700">{licenseInfo.activatedAt}</span>
                    </div>
                  )}
                  {licenseInfo.lastCheckedAt && (
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-slate-600">Kiểm tra gần nhất:</span>
                      <span className="text-slate-700">{licenseInfo.lastCheckedAt}</span>
                    </div>
                  )}

                  <div className="pt-2 flex items-center gap-2 flex-wrap border-t border-emerald-200/70">
                    <button
                      type="button"
                      disabled={isVerifyingLicense}
                      onClick={handleVerifyLicense}
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-700 disabled:opacity-60 text-white font-bold cursor-pointer"
                    >
                      <RefreshCw className={`w-3 h-3 ${isVerifyingLicense ? 'animate-spin' : ''}`} />
                      <span>{isVerifyingLicense ? 'Đang kiểm tra...' : 'Kiểm tra lại online'}</span>
                    </button>
                    <button
                      type="button"
                      onClick={handleDeactivateLicense}
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-white hover:bg-rose-50 text-rose-700 border border-rose-200 font-semibold cursor-pointer"
                    >
                      <Trash2 className="w-3 h-3" />
                      <span>Gỡ Key khỏi máy</span>
                    </button>
                  </div>
                </div>
              )}

              {/* Activation input form */}
              <div className="space-y-2">
                <label className="block text-[11px] font-bold text-slate-700">
                  Nhập Mã Key kích hoạt bản quyền:
                </label>
                <div className="flex gap-2">
                  <input
                    id="input-license-key"
                    type="text"
                    value={licenseKeyInput}
                    onChange={(e) => setLicenseKeyInput(e.target.value.toUpperCase())}
                    placeholder="VD: BHT-7F9A-2C4D-8E1B"
                    className="flex-1 min-w-0 px-3 py-2 rounded-xl border border-slate-300 bg-white font-mono text-xs font-bold uppercase text-slate-900 focus:outline-none focus:ring-2 focus:ring-indigo-500/30 focus:border-indigo-500"
                  />
                  <button
                    id="btn-activate-license"
                    type="button"
                    disabled={isActivatingLicense}
                    onClick={handleActivateLicense}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold bg-indigo-600 hover:bg-indigo-700 disabled:opacity-60 text-white shadow-xs shrink-0 cursor-pointer"
                  >
                    <ShieldCheck className="w-4 h-4" />
                    <span>{isActivatingLicense ? 'Đang kích hoạt...' : 'Kích hoạt'}</span>
                  </button>
                </div>

                <div className="flex items-center justify-between gap-2 pt-0.5">
                  <span className="text-[11px] text-slate-500 flex items-center gap-1">
                    {normalizeAppsScriptUrl(licenseScriptUrl || DEFAULT_LICENSE_SCRIPT_URL) ? (
                      <>
                        <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                        <span className="text-emerald-800 font-semibold">
                          Đã kết nối sẵn Sheet {LICENSE_SHEET_NAME}
                        </span>
                      </>
                    ) : (
                      'Chưa gắn link Google Sheet Apps Script (/exec).'
                    )}
                  </span>
                  <button
                    type="button"
                    onClick={() => setShowLicenseSettings((v) => !v)}
                    className="inline-flex items-center gap-1 text-[11px] font-bold text-indigo-700 hover:text-indigo-900 cursor-pointer shrink-0"
                  >
                    <Link2 className="w-3.5 h-3.5" />
                    <span>{showLicenseSettings ? 'Ẩn cài đặt Sheet' : 'Cài đặt Google Sheet (/exec)'}</span>
                  </button>
                </div>
              </div>

              {/* Google Apps Script Web App URL Settings */}
              {showLicenseSettings && (
                <div className="p-3 rounded-xl bg-slate-50 border border-slate-200 space-y-2 text-[11px]">
                  <div className="flex items-center justify-between gap-2">
                    <label className="block font-bold text-slate-700">
                      Link Web App Google Apps Script của bảng <span className="text-emerald-700">{LICENSE_SHEET_NAME}</span>:
                    </label>
                    {DEFAULT_LICENSE_SCRIPT_URL && licenseScriptUrl.trim() !== DEFAULT_LICENSE_SCRIPT_URL && (
                      <button
                        type="button"
                        onClick={() => {
                          setLicenseScriptUrl(DEFAULT_LICENSE_SCRIPT_URL);
                          saveLicenseScriptUrl(DEFAULT_LICENSE_SCRIPT_URL);
                        }}
                        className="text-[10px] font-bold text-indigo-700 hover:underline shrink-0 cursor-pointer"
                      >
                        Dùng link mặc định
                      </button>
                    )}
                  </div>
                  <input
                    type="url"
                    value={licenseScriptUrl}
                    onChange={(e) => {
                      setLicenseScriptUrl(e.target.value);
                      saveLicenseScriptUrl(e.target.value);
                    }}
                    placeholder="https://script.google.com/macros/s/.../exec"
                    className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white text-slate-800 focus:outline-none focus:border-indigo-500"
                  />
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[10px] text-slate-500">
                      {DEFAULT_LICENSE_SCRIPT_URL
                        ? 'Đã tích hợp sẵn link mặc định của tác giả (có thể bấm để kiểm tra).'
                        : 'Tạo link này ở Bước 5 trong phần hướng dẫn bên trái.'}
                    </span>
                    <button
                      type="button"
                      disabled={isTestingScript}
                      onClick={handleTestLicenseScript}
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-slate-800 hover:bg-slate-900 disabled:opacity-60 text-white font-bold shrink-0 cursor-pointer"
                    >
                      <RefreshCw className={`w-3 h-3 ${isTestingScript ? 'animate-spin' : ''}`} />
                      <span>{isTestingScript ? 'Đang thử...' : 'Lưu & Thử kết nối'}</span>
                    </button>
                  </div>
                </div>
              )}

              {/* Feedback banner */}
              {licenseFeedback && (
                <div
                  className={`p-2.5 rounded-xl border flex items-start gap-2 text-[11px] ${
                    licenseFeedback.type === 'success'
                      ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
                      : licenseFeedback.type === 'error'
                      ? 'bg-rose-50 border-rose-200 text-rose-800'
                      : 'bg-sky-50 border-sky-200 text-sky-900'
                  }`}
                >
                  {licenseFeedback.type === 'success' ? (
                    <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                  ) : (
                    <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                  )}
                  <span>{licenseFeedback.text}</span>
                </div>
              )}
            </div>
          </div>

          <div className="bg-white rounded-2xl border-2 border-amber-300 shadow-md overflow-hidden">
            <div className="px-5 py-4 bg-gradient-to-r from-amber-50 to-orange-50 border-b border-amber-200 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Coffee className="w-5 h-5 text-amber-700" />
                <h3 className="text-sm font-black text-amber-950 uppercase tracking-wide">
                  Mời Tác Giả Ly Cafe
                </h3>
              </div>
              <span className="text-[11px] font-bold text-rose-600 flex items-center gap-1">
                <Heart className="w-3.5 h-3.5 fill-rose-500 text-rose-500" />
                <span>Ủng hộ tự nguyện</span>
              </span>
            </div>

            <div className="p-5 space-y-4">
              {/* QR Code Image */}
              <div className="flex flex-col items-center justify-center bg-slate-50 rounded-2xl border border-slate-200 p-4">
                <img
                  src={coffeeQrImg}
                  alt="Mã QR VietQR BIDV - BUI HOANG THUAN - 8856390841"
                  className="w-64 max-w-full rounded-xl shadow-sm border border-slate-200 bg-white"
                />
                <p className="text-[11px] text-slate-500 mt-2.5 text-center">
                  Mở ứng dụng ngân hàng / MoMo / VNPay và quét mã <strong>VietQR</strong> bên trên
                </p>
              </div>

              {/* Account Details */}
              <div className="bg-amber-50/60 rounded-xl border border-amber-200 p-3.5 space-y-2.5 text-xs">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-slate-600 flex items-center gap-1.5">
                    <User className="w-3.5 h-3.5 text-amber-700" />
                    <span>Chủ tài khoản:</span>
                  </span>
                  <span className="font-black text-slate-900">{ACCOUNT_HOLDER}</span>
                </div>

                <div className="flex items-center justify-between gap-2">
                  <span className="text-slate-600 flex items-center gap-1.5">
                    <CreditCard className="w-3.5 h-3.5 text-amber-700" />
                    <span>Số tài khoản:</span>
                  </span>
                  <div className="flex items-center gap-1.5">
                    <span className="font-mono font-black text-sm text-emerald-800 bg-white px-2 py-0.5 rounded border border-emerald-200">
                      {BANK_ACCOUNT}
                    </span>
                    <button
                      type="button"
                      onClick={() => handleCopy(BANK_ACCOUNT, 'stk')}
                      className="inline-flex items-center gap-1 px-2.5 py-1 bg-amber-600 hover:bg-amber-700 text-white text-[11px] font-bold rounded-lg transition-colors cursor-pointer"
                      title="Sao chép số tài khoản"
                    >
                      {copiedField === 'stk' ? (
                        <>
                          <Check className="w-3 h-3" />
                          <span>Đã chép</span>
                        </>
                      ) : (
                        <>
                          <Copy className="w-3 h-3" />
                          <span>Sao chép</span>
                        </>
                      )}
                    </button>
                  </div>
                </div>

                <div className="flex items-center justify-between gap-2">
                  <span className="text-slate-600 flex items-center gap-1.5">
                    <Building2 className="w-3.5 h-3.5 text-amber-700" />
                    <span>Ngân hàng:</span>
                  </span>
                  <span className="font-bold text-slate-800">{BANK_NAME}</span>
                </div>

                <div className="pt-2 border-t border-amber-200/70 flex items-start justify-between gap-2">
                  <div className="text-[11px] text-slate-600 leading-relaxed break-words">
                    <span>Nội dung CK: </span>
                    <strong className="text-slate-800">{TRANSFER_NOTE}</strong>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleCopy(TRANSFER_NOTE, 'note')}
                    className="inline-flex items-center gap-1 px-2 py-1 bg-white hover:bg-amber-100 text-amber-900 border border-amber-300 text-[10px] font-bold rounded-md shrink-0 cursor-pointer"
                  >
                    {copiedField === 'note' ? (
                      <>
                        <Check className="w-3 h-3 text-emerald-600" />
                        <span>Đã chép</span>
                      </>
                    ) : (
                      <>
                        <Copy className="w-3 h-3" />
                        <span>Chép nội dung</span>
                      </>
                    )}
                  </button>
                </div>
              </div>

              <p className="text-[11px] text-center text-slate-500 italic">
                Xin chân thành cảm ơn tấm lòng và sự đồng hành của quý thầy cô! ❤️
              </p>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
