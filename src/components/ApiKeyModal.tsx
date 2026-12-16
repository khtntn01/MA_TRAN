import React, { useState, useEffect } from 'react';
import { Key, Eye, EyeOff, CheckCircle2, AlertCircle, RefreshCw, Trash2, ExternalLink, ShieldCheck, X } from 'lucide-react';
import { getUserApiKey, setUserApiKey, clearUserApiKey, safeApiCall } from '../utils/apiHelper';

interface ApiKeyModalProps {
  isOpen: boolean;
  onClose: () => void;
  onKeyChanged?: () => void;
}

export const ApiKeyModal: React.FC<ApiKeyModalProps> = ({ isOpen, onClose, onKeyChanged }) => {
  const [apiKeyInput, setApiKeyInput] = useState<string>('');
  const [showKey, setShowKey] = useState<boolean>(false);
  const [isTesting, setIsTesting] = useState<boolean>(false);
  const [testResult, setTestResult] = useState<{
    type: 'success' | 'error' | null;
    message: string;
  }>({ type: null, message: '' });
  const [currentSavedKey, setCurrentSavedKey] = useState<string>('');

  useEffect(() => {
    if (isOpen) {
      const saved = getUserApiKey();
      setCurrentSavedKey(saved);
      setApiKeyInput(saved);
      setTestResult({ type: null, message: '' });
    }
  }, [isOpen]);

  if (!isOpen) return null;

  const handleTestConnection = async () => {
    const keyToTest = apiKeyInput.trim();
    if (!keyToTest) {
      setTestResult({
        type: 'error',
        message: 'Vui lòng nhập API Key trước khi kiểm tra.',
      });
      return;
    }

    setIsTesting(true);
    setTestResult({ type: null, message: '' });

    try {
      const res = await safeApiCall('/api/verify-api-key', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-gemini-api-key': keyToTest,
        },
        body: JSON.stringify({ apiKey: keyToTest }),
      });

      if (res.ok && res.data?.success) {
        setTestResult({
          type: 'success',
          message: res.data.message || 'Kết nối API Key thành công! Key hoàn toàn hợp lệ và hoạt động tốt.',
        });
      } else {
        setTestResult({
          type: 'error',
          message: res.error || 'API Key không hợp lệ hoặc không có quyền truy cập. Thầy/cô vui lòng kiểm tra lại.',
        });
      }
    } catch (err: any) {
      setTestResult({
        type: 'error',
        message: err.message || 'Lỗi khi kiểm tra kết nối API Key.',
      });
    } finally {
      setIsTesting(false);
    }
  };

  const handleSave = () => {
    const cleanKey = apiKeyInput.trim();
    if (!cleanKey) {
      clearUserApiKey();
      setCurrentSavedKey('');
      setTestResult({
        type: 'error',
        message: 'Đã xóa API Key. Bạn cần nhập Gemini API Key cá nhân của mình để sử dụng các tính năng AI.',
      });
    } else {
      setUserApiKey(cleanKey);
      setCurrentSavedKey(cleanKey);
      setTestResult({
        type: 'success',
        message: 'Đã lưu API Key cá nhân thành công vào trình duyệt / ứng dụng của bạn!',
      });
    }
    onKeyChanged?.();
  };

  const handleClear = () => {
    clearUserApiKey();
    setApiKeyInput('');
    setCurrentSavedKey('');
    setTestResult({
      type: 'error',
      message: 'Đã xóa API Key cá nhân. Vui lòng nhập API Key Gemini của riêng bạn để tiếp tục dùng AI.',
    });
    onKeyChanged?.();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs animate-in fade-in duration-150">
      <div className="bg-white rounded-2xl shadow-2xl border border-slate-200 w-full max-w-lg overflow-hidden text-slate-800">
        {/* Header */}
        <div className="p-4 sm:p-5 bg-gradient-to-r from-blue-900 via-indigo-900 to-slate-900 text-white flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div className="p-2 rounded-xl bg-blue-500/20 text-blue-300">
              <Key className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-base font-bold tracking-tight">Cấu hình Gemini API Key Cá Nhân</h3>
              <p className="text-xs text-blue-200">Mỗi người dùng sử dụng API Key Google Gemini miễn phí của riêng mình</p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-300 hover:text-white hover:bg-white/10 transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Body */}
        <div className="p-5 space-y-4 text-xs">
          {/* Status Indicator */}
          <div className={`flex items-center justify-between p-3 rounded-xl border ${
            currentSavedKey ? 'bg-emerald-50/60 border-emerald-200' : 'bg-amber-50 border-amber-300'
          }`}>
            <div className="flex items-center gap-2">
              <ShieldCheck className={`w-4 h-4 ${currentSavedKey ? 'text-emerald-600' : 'text-amber-600'}`} />
              <div>
                <span className="font-bold text-slate-800">Trạng thái hiện tại: </span>
                {currentSavedKey ? (
                  <span className="text-emerald-700 font-extrabold">Đã cấu hình API Key cá nhân</span>
                ) : (
                  <span className="text-amber-800 font-bold">Chưa có API Key — Vui lòng nhập key của bạn</span>
                )}
              </div>
            </div>
            {currentSavedKey && (
              <span className="text-2xs font-mono bg-emerald-100 text-emerald-800 px-2 py-0.5 rounded-md font-bold">
                {currentSavedKey.slice(0, 6)}...{currentSavedKey.slice(-4)}
              </span>
            )}
          </div>

          {/* Input Field */}
          <div>
            <div className="flex items-center justify-between mb-1.5">
              <label className="font-bold text-slate-800">Nhập mã Gemini API Key của bạn:</label>
              <button
                type="button"
                onClick={() => setShowKey(!showKey)}
                className="text-slate-500 hover:text-slate-800 flex items-center gap-1 font-medium cursor-pointer"
              >
                {showKey ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                <span>{showKey ? 'Ẩn mã' : 'Hiện mã'}</span>
              </button>
            </div>

            <div className="relative">
              <input
                type={showKey ? 'text' : 'password'}
                value={apiKeyInput}
                onChange={(e) => {
                  setApiKeyInput(e.target.value);
                  if (testResult.type) setTestResult({ type: null, message: '' });
                }}
                placeholder="Dán Gemini API Key của bạn tại đây (dạng AIzaSy...)"
                className="w-full px-3.5 py-2.5 bg-slate-50 hover:bg-white focus:bg-white border border-slate-300 rounded-xl focus:ring-2 focus:ring-blue-500 font-mono text-xs text-slate-900 transition-colors shadow-2xs"
              />
            </div>
            <p className="text-2xs text-slate-500 mt-1.5 leading-relaxed">
              Hỗ trợ khóa Google AI Studio (<code className="bg-slate-100 px-1 py-0.2 rounded font-mono">AIzaSy...</code>) và Vertex AI Express. Mã khóa chỉ lưu cục bộ trên máy/trình duyệt của bạn và tuyệt đối không dùng chung key của tác giả.
            </p>
          </div>

          {/* Test connection alert */}
          {testResult.type && (
            <div
              className={`p-3 rounded-xl border flex items-start gap-2.5 ${
                testResult.type === 'success'
                  ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
                  : 'bg-rose-50 border-rose-200 text-rose-900'
              }`}
            >
              {testResult.type === 'success' ? (
                <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
              ) : (
                <AlertCircle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
              )}
              <div className="leading-relaxed font-medium">{testResult.message}</div>
            </div>
          )}

          {/* Instructions on how to get API Key */}
          <div className="bg-blue-50/70 border border-blue-200 rounded-xl p-3 text-2xs text-blue-900 space-y-1">
            <div className="font-bold text-blue-950 flex items-center justify-between">
              <span>Chưa có API Key? Lấy miễn phí từ Google:</span>
              <a
                href="https://aistudio.google.com/app/apikey"
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1 text-blue-700 hover:text-blue-900 underline font-semibold"
              >
                <span>Mở Google AI Studio</span>
                <ExternalLink className="w-3 h-3" />
              </a>
            </div>
            <p className="text-blue-800 leading-relaxed">
              1. Truy cập <strong>aistudio.google.com/app/apikey</strong> bằng tài khoản Google.<br />
              2. Bấm <strong>Create API key</strong>, sao chép mã khóa và dán vào ô bên trên.<br />
              3. Mã khóa được lưu an toàn trực tiếp trên trình duyệt của bạn (không chia sẻ cho ai khác).
            </p>
          </div>
        </div>

        {/* Footer Actions */}
        <div className="p-4 bg-slate-50 border-t border-slate-200 flex flex-wrap items-center justify-between gap-2.5">
          <div>
            {currentSavedKey && (
              <button
                type="button"
                onClick={handleClear}
                className="inline-flex items-center gap-1 px-3 py-2 text-rose-700 hover:text-rose-800 hover:bg-rose-50 border border-rose-200 rounded-xl font-semibold text-xs transition-colors cursor-pointer"
                title="Xóa khóa cá nhân và quay về dùng mặc định hệ thống"
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>Xóa Key cá nhân</span>
              </button>
            )}
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={isTesting || !apiKeyInput.trim()}
              onClick={handleTestConnection}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-bold text-blue-800 bg-blue-100 hover:bg-blue-200 active:bg-blue-300 disabled:opacity-50 border border-blue-300 rounded-xl transition-colors cursor-pointer"
            >
              {isTesting ? (
                <>
                  <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                  <span>Đang kiểm tra...</span>
                </>
              ) : (
                <>
                  <ShieldCheck className="w-3.5 h-3.5" />
                  <span>Kiểm tra kết nối</span>
                </>
              )}
            </button>

            <button
              type="button"
              onClick={() => {
                handleSave();
                onClose();
              }}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-bold text-white bg-blue-600 hover:bg-blue-700 active:bg-blue-800 rounded-xl shadow-xs transition-colors cursor-pointer"
            >
              <CheckCircle2 className="w-3.5 h-3.5" />
              <span>Lưu &amp; Áp dụng</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
