import React, { useState } from 'react';
import {
  AlertCircle,
  Check,
  CheckCircle2,
  Coffee,
  Copy,
  Cpu,
  KeyRound,
  Lock,
  RefreshCw,
  ShieldAlert,
  ShieldCheck,
} from 'lucide-react';
import {
  DEFAULT_TRIAL_DAYS,
  LicenseInfo,
  activateLicenseShared,
  maskLicenseKey,
  verifyLicenseShared,
} from '../utils/licenseManager';

interface LicenseLockGateProps {
  licenseInfo: LicenseInfo;
  onLicenseUpdated: (next: LicenseInfo) => void;
  onOpenCoffeeView?: () => void;
}

export const LicenseLockGate: React.FC<LicenseLockGateProps> = ({
  licenseInfo,
  onLicenseUpdated,
  onOpenCoffeeView,
}) => {
  const [keyInput, setKeyInput] = useState('');
  const [isActivating, setIsActivating] = useState(false);
  const [isCheckingRenew, setIsCheckingRenew] = useState(false);
  const [copiedHwid, setCopiedHwid] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error' | 'info'; text: string } | null>(null);

  const isExpiredKey = licenseInfo.status === 'expired';
  const isLockedKey = licenseInfo.status === 'locked';
  const isMismatchKey = licenseInfo.status === 'mismatch';
  const hasSavedKey = Boolean(licenseInfo.licenseKey && licenseInfo.licenseKey.trim());

  const handleCopyHwid = async () => {
    const val = licenseInfo.hwid || '';
    if (!val) return;
    try {
      await navigator.clipboard.writeText(val);
    } catch {
      const ta = document.createElement('textarea');
      ta.value = val;
      document.body.appendChild(ta);
      ta.select();
      document.execCommand('copy');
      document.body.removeChild(ta);
    }
    setCopiedHwid(true);
    setTimeout(() => setCopiedHwid(false), 2500);
  };

  const handleActivate = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    const clean = keyInput.trim().toUpperCase();
    if (!clean) {
      setFeedback({ type: 'error', text: 'Vui lòng nhập Mã Key bản quyền mới do tác giả cung cấp.' });
      return;
    }
    setIsActivating(true);
    setFeedback(null);
    try {
      const res = await activateLicenseShared(clean);
      if (res.license) {
        onLicenseUpdated(res.license);
      }
      if (!res.ok) {
        setFeedback({ type: 'error', text: res.message || 'Kích hoạt bản quyền thất bại.' });
        return;
      }
      setKeyInput('');
      setFeedback({ type: 'success', text: res.message || 'Kích hoạt bản quyền thành công!' });
    } catch (err: any) {
      setFeedback({ type: 'error', text: err?.message || 'Không thể kích hoạt Key bản quyền.' });
    } finally {
      setIsActivating(false);
    }
  };

  const handleCheckExtension = async () => {
    const targetKey = keyInput.trim().toUpperCase() || licenseInfo.licenseKey || '';
    if (!targetKey) {
      setFeedback({
        type: 'info',
        text: 'Thiết bị chưa có Mã Key bản quyền. Vui lòng nhập Mã Key mới ở khung bên dưới để kích hoạt.',
      });
      return;
    }
    setIsCheckingRenew(true);
    setFeedback(null);
    try {
      const res = await verifyLicenseShared({ ...licenseInfo, licenseKey: targetKey });
      if (res.license) {
        onLicenseUpdated(res.license);
      }
      if (!res.ok) {
        setFeedback({
          type: 'error',
          text: res.message || 'Key vẫn chưa được gia hạn hoặc chưa mở khóa trên hệ thống.',
        });
        return;
      }
      setFeedback({
        type: 'success',
        text: res.message || 'Đã xác nhận gia hạn bản quyền thành công! Đang mở khóa phần mềm...',
      });
    } catch (err: any) {
      setFeedback({
        type: 'error',
        text: err?.message || 'Không thể kết nối kiểm tra gia hạn trực tuyến.',
      });
    } finally {
      setIsCheckingRenew(false);
    }
  };

  const titleText = isLockedKey
    ? 'Mã Key Bản Quyền Đã Bị Khóa'
    : isMismatchKey
    ? 'Mã Key Đang Gắn Với Thiết Bị Khác'
    : isExpiredKey
    ? 'Key Bản Quyền Đã Hết Hạn Sử Dụng'
    : `Đã Hết Thời Gian Dùng Thử (${DEFAULT_TRIAL_DAYS} Ngày)`;

  return (
    <div id="license-lock-gate" className="max-w-2xl mx-auto my-6 bg-white rounded-2xl border-2 border-rose-300 shadow-lg overflow-hidden">
      <div className="bg-gradient-to-r from-rose-700 via-red-700 to-orange-600 px-6 py-5 text-white">
        <div className="flex items-start gap-3.5">
          <div className="w-12 h-12 rounded-xl bg-white/20 flex items-center justify-center shrink-0">
            <Lock className="w-7 h-7 text-amber-200" />
          </div>
          <div>
            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-extrabold uppercase tracking-wider bg-white/20 text-amber-100 mb-1">
              <ShieldAlert className="w-3 h-3" />
              <span>Tạm khóa quyền sử dụng phần mềm</span>
            </span>
            <h2 className="text-lg sm:text-xl font-black tracking-tight">{titleText}</h2>
            <p className="text-xs sm:text-sm text-rose-100 mt-1 leading-relaxed">
              {licenseInfo.message ||
                'Không thể tiếp tục sử dụng các chức năng của phần mềm cho đến khi bạn nhập Mã Key bản quyền mới hoặc được tác giả gia hạn.'}
            </p>
          </div>
        </div>
      </div>

      <div className="p-6 space-y-5 text-xs text-slate-700">
        {!hasSavedKey && (
          <div className="p-3.5 rounded-xl bg-amber-50 border border-amber-200 text-amber-950 leading-relaxed">
            <strong>Lưu ý về dùng thử:</strong> Thiết bị này đã sử dụng hết lượt dùng thử miễn phí. Việc gỡ bỏ hoặc cài đặt lại phần mềm sẽ không cấp lại thời gian dùng thử mới.
          </div>
        )}

        {/* Current HWID & Saved Key Info */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div className="p-3 rounded-xl bg-slate-50 border border-slate-200 flex items-center justify-between gap-2">
            <div className="min-w-0">
              <div className="text-[10px] font-bold uppercase text-slate-500 flex items-center gap-1">
                <Cpu className="w-3 h-3 text-indigo-600" />
                <span>Mã máy của bạn (HWID)</span>
              </div>
              <div className="font-mono font-bold text-slate-900 mt-0.5 truncate">{licenseInfo.hwid}</div>
            </div>
            <button
              type="button"
              onClick={handleCopyHwid}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-white hover:bg-indigo-50 text-indigo-700 border border-indigo-200 text-[11px] font-bold shrink-0 cursor-pointer"
            >
              {copiedHwid ? (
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

          <div className="p-3 rounded-xl bg-slate-50 border border-slate-200">
            <div className="text-[10px] font-bold uppercase text-slate-500 flex items-center gap-1">
              <KeyRound className="w-3 h-3 text-rose-600" />
              <span>Trạng thái hiện tại</span>
            </div>
            <div className="mt-0.5 font-bold text-rose-700">
              {hasSavedKey
                ? `${maskLicenseKey(licenseInfo.licenseKey)}${licenseInfo.expiresAt ? ` (Hạn: ${licenseInfo.expiresAt})` : ''}`
                : 'Hết thời gian dùng thử miễn phí'}
            </div>
          </div>
        </div>

        {/* Activate New Key Form */}
        <form onSubmit={handleActivate} className="space-y-2.5">
          <label className="block font-bold text-slate-800">
            Nhập Mã Key bản quyền mới để mở khóa ngay:
          </label>
          <div className="flex flex-col sm:flex-row gap-2">
            <input
              id="gate-input-license-key"
              type="text"
              value={keyInput}
              onChange={(e) => setKeyInput(e.target.value.toUpperCase())}
              placeholder="VD: BHT-7F9A-2C4D-8E1B"
              className="flex-1 min-w-0 px-3.5 py-2.5 rounded-xl border border-slate-300 bg-white font-mono text-sm font-bold uppercase text-slate-900 focus:outline-none focus:ring-2 focus:ring-indigo-500/30 focus:border-indigo-500"
            />
            <button
              id="gate-btn-activate-license"
              type="submit"
              disabled={isActivating || isCheckingRenew}
              className="inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-xl text-xs font-bold bg-indigo-600 hover:bg-indigo-700 disabled:opacity-60 text-white shadow-sm shrink-0 cursor-pointer"
            >
              <ShieldCheck className="w-4 h-4" />
              <span>{isActivating ? 'Đang kích hoạt...' : 'Kích hoạt Key mới'}</span>
            </button>
          </div>
        </form>

        {/* Check Author Extension button */}
        {hasSavedKey && (
          <div className="p-3.5 rounded-xl bg-emerald-50/70 border border-emerald-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="text-[11px] text-emerald-950 leading-relaxed">
              <strong>Đã liên hệ tác giả gia hạn / mở khóa Key cũ?</strong>
              <p className="text-emerald-800">
                Bấm nút bên cạnh để phần mềm đồng bộ trực tiếp với hệ thống và mở khóa lại ngay không cần nhập Key mới.
              </p>
            </div>
            <button
              id="gate-btn-check-renew"
              type="button"
              disabled={isCheckingRenew || isActivating}
              onClick={handleCheckExtension}
              className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold bg-emerald-600 hover:bg-emerald-700 disabled:opacity-60 text-white shadow-xs shrink-0 cursor-pointer"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${isCheckingRenew ? 'animate-spin' : ''}`} />
              <span>{isCheckingRenew ? 'Đang kiểm tra...' : 'Kiểm tra gia hạn từ Tác giả'}</span>
            </button>
          </div>
        )}

        {feedback && (
          <div
            className={`p-3 rounded-xl border flex items-start gap-2 text-xs ${
              feedback.type === 'success'
                ? 'bg-emerald-50 border-emerald-300 text-emerald-900'
                : feedback.type === 'error'
                ? 'bg-rose-50 border-rose-300 text-rose-800'
                : 'bg-sky-50 border-sky-200 text-sky-900'
            }`}
          >
            {feedback.type === 'success' ? (
              <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
            ) : (
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
            )}
            <span>{feedback.text}</span>
          </div>
        )}

        <div className="pt-3 border-t border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="text-[11px] text-slate-600">
            Tác giả: <strong>Bùi Hoàng Thuấn</strong> • Trường TH&amp;THCS Bách Quang • BIDV: <strong className="font-mono">8856390841</strong>
          </div>
          {onOpenCoffeeView && (
            <button
              type="button"
              onClick={onOpenCoffeeView}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold bg-amber-100 hover:bg-amber-200 text-amber-900 border border-amber-300 shrink-0 cursor-pointer"
            >
              <Coffee className="w-3.5 h-3.5 text-amber-700" />
              <span>Mở mục Bản quyền &amp; Mời ly cafe</span>
            </button>
          )}
        </div>
      </div>
    </div>
  );
};
