import React, { useState, useEffect } from 'react';
import { FilePlus2, Sparkles, RotateCcw, Key, FileUp, Maximize2, Minimize2, ZoomIn, HelpCircle, Coffee, Lock, ShieldCheck } from 'lucide-react';
import { FullExamPlan, AppMode } from '../types';
import { getUserApiKey } from '../utils/apiHelper';
import { LicenseInfo } from '../utils/licenseManager';
import { ApiKeyModal } from './ApiKeyModal';

interface HeaderProps {
  plan: FullExamPlan;
  currentMode: AppMode;
  setCurrentMode: (mode: AppMode) => void;
  onOpenAIModal?: () => void;
  onOpenSampleModal?: () => void;
  onAddUnit?: () => void;
  onResetToBlank?: () => void;
  activeTab: 'matrix' | 'spec' | 'both';
  setActiveTab: (tab: 'matrix' | 'spec' | 'both') => void;
  licenseInfo?: LicenseInfo;
  accessAllowed?: boolean;
}

export const Header: React.FC<HeaderProps> = ({
  plan,
  currentMode,
  setCurrentMode,
  onOpenAIModal,
  onOpenSampleModal,
  onAddUnit,
  onResetToBlank,
  activeTab,
  setActiveTab,
  licenseInfo,
  accessAllowed = true,
}) => {
  const [isApiKeyModalOpen, setIsApiKeyModalOpen] = useState(false);
  const [hasCustomKey, setHasCustomKey] = useState<boolean>(() => !!getUserApiKey());
  const [zoomScale, setZoomScale] = useState<number>(100);
  const [isFullscreen, setIsFullscreen] = useState<boolean>(false);

  useEffect(() => {
    const onFsChange = () => setIsFullscreen(!!document.fullscreenElement);
    const onOpenKeyModal = () => setIsApiKeyModalOpen(true);
    document.addEventListener('fullscreenchange', onFsChange);
    window.addEventListener('open-api-key-modal', onOpenKeyModal);
    return () => {
      document.removeEventListener('fullscreenchange', onFsChange);
      window.removeEventListener('open-api-key-modal', onOpenKeyModal);
    };
  }, []);

  const cycleZoom = () => {
    const next = zoomScale === 100 ? 115 : zoomScale === 115 ? 130 : 100;
    setZoomScale(next);
    (document.documentElement.style as any).zoom = `${next}%`;
  };

  const toggleFullscreen = async () => {
    try {
      if (!document.fullscreenElement) {
        await document.documentElement.requestFullscreen();
      } else {
        await document.exitFullscreen();
      }
    } catch (_) {}
  };

  const handlePrint = () => {
    window.print();
  };

  return (
    <header className="bg-white border-b border-slate-200 sticky top-0 z-30 shadow-xs print:hidden">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-3">
        {/* Primary Feature Mode Navigation Bar */}
        <div className="flex items-center gap-2 mb-3 pb-2.5 border-b border-slate-100 flex-wrap justify-between">
          <div className="flex items-center gap-2 flex-wrap">
            <button
              id="nav-mode-matrix"
              type="button"
              onClick={() => {
                setCurrentMode('matrix_plan');
                window.location.hash = '#ma-tran';
              }}
              className={`inline-flex items-center gap-2 px-3.5 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                currentMode === 'matrix_plan'
                  ? 'bg-blue-600 text-white shadow-xs'
                  : 'bg-slate-100 hover:bg-slate-200 text-slate-700'
              }`}
            >
              {!accessAllowed && <Lock className="w-3 h-3 shrink-0 text-amber-300" />}
              <span>1. Thiết kế Ma Trận &amp; Bản Đặc Tả (CV 7991)</span>
            </button>

            <button
              id="nav-mode-similar"
              type="button"
              onClick={() => {
                setCurrentMode('similar_exam');
                window.location.hash = '#de-tuong-tu';
              }}
              className={`inline-flex items-center gap-2 px-3.5 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                currentMode === 'similar_exam'
                  ? 'bg-gradient-to-r from-blue-700 to-indigo-700 text-white shadow-xs'
                  : 'bg-indigo-50 hover:bg-indigo-100 text-indigo-700 border border-indigo-200'
              }`}
            >
              {!accessAllowed ? (
                <Lock className="w-3 h-3 shrink-0 text-rose-500" />
              ) : (
                <Sparkles className={`w-3.5 h-3.5 ${currentMode === 'similar_exam' ? 'text-amber-300' : 'text-indigo-600'}`} />
              )}
              <span>2. Tạo Đề Tương Tự từ File Đề Gốc (.docx, .pdf)</span>
              <span className="px-1.5 py-0.2 rounded text-2xs font-extrabold uppercase bg-amber-400 text-slate-950">
                Độc lập
              </span>
            </button>

            <button
              id="nav-mode-traditional"
              type="button"
              onClick={() => {
                setCurrentMode('traditional_exam');
                window.location.hash = '#de-mau-khtn';
              }}
              className={`inline-flex items-center gap-2 px-3.5 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                currentMode === 'traditional_exam'
                  ? 'bg-gradient-to-r from-emerald-600 to-teal-700 text-white shadow-xs'
                  : 'bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border border-emerald-300'
              }`}
            >
              {!accessAllowed ? (
                <Lock className="w-3 h-3 shrink-0 text-rose-500" />
              ) : (
                <Sparkles className={`w-3.5 h-3.5 ${currentMode === 'traditional_exam' ? 'text-amber-300' : 'text-emerald-600'}`} />
              )}
              <span>3. Ma Trận, Đặc Tả &amp; Đề (Cấu trúc Mẫu)</span>
            </button>

            <button
              id="nav-mode-matrix-upload"
              type="button"
              onClick={() => {
                setCurrentMode('matrix_upload_exam');
                window.location.hash = '#tao-de-tu-ma-tran';
              }}
              className={`inline-flex items-center gap-2 px-3.5 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                currentMode === 'matrix_upload_exam'
                  ? 'bg-gradient-to-r from-violet-600 to-purple-700 text-white shadow-xs'
                  : 'bg-violet-50 hover:bg-violet-100 text-violet-800 border border-violet-300'
              }`}
            >
              {!accessAllowed ? (
                <Lock className="w-3 h-3 shrink-0 text-rose-500" />
              ) : (
                <FileUp className={`w-3.5 h-3.5 ${currentMode === 'matrix_upload_exam' ? 'text-amber-300' : 'text-violet-600'}`} />
              )}
              <span>4. Tạo Đề từ Ma trận</span>
              <span className="px-1.5 py-0.2 rounded text-2xs font-extrabold uppercase bg-amber-400 text-slate-950">
                Mới
              </span>
            </button>

            <button
              id="nav-mode-help"
              type="button"
              onClick={() => {
                setCurrentMode('help_guide');
                window.location.hash = '#tro-giup';
              }}
              className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                currentMode === 'help_guide'
                  ? 'bg-gradient-to-r from-sky-600 to-cyan-700 text-white shadow-xs'
                  : 'bg-sky-50 hover:bg-sky-100 text-sky-800 border border-sky-300'
              }`}
            >
              <HelpCircle className={`w-3.5 h-3.5 ${currentMode === 'help_guide' ? 'text-amber-300' : 'text-sky-600'}`} />
              <span>5. Trợ giúp</span>
            </button>

            <button
              id="nav-mode-buy-coffee"
              type="button"
              onClick={() => {
                setCurrentMode('buy_coffee');
                window.location.hash = '#moi-ly-cafe';
              }}
              className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                currentMode === 'buy_coffee'
                  ? 'bg-gradient-to-r from-amber-600 to-orange-600 text-white shadow-xs'
                  : 'bg-amber-50 hover:bg-amber-100 text-amber-800 border border-amber-300'
              }`}
            >
              <Coffee className={`w-3.5 h-3.5 ${currentMode === 'buy_coffee' ? 'text-yellow-200' : 'text-amber-600'}`} />
              <span>6. Mời ly cafe</span>
            </button>
          </div>

          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={cycleZoom}
              className="hidden sm:inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-semibold bg-white hover:bg-slate-50 text-slate-700 border border-slate-300 shadow-2xs cursor-pointer"
              title="Phóng to / thu nhỏ giao diện trình chiếu (100% / 115% / 130%)"
            >
              <ZoomIn className="w-3.5 h-3.5 text-slate-500" />
              <span>{zoomScale}%</span>
            </button>

            <button
              type="button"
              onClick={toggleFullscreen}
              className="hidden sm:inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-semibold bg-white hover:bg-slate-50 text-slate-700 border border-slate-300 shadow-2xs cursor-pointer"
              title="Toàn màn hình trình chiếu (F11)"
            >
              {isFullscreen ? <Minimize2 className="w-3.5 h-3.5 text-slate-600" /> : <Maximize2 className="w-3.5 h-3.5 text-slate-600" />}
            </button>

            <button
              id="btn-header-license"
              type="button"
              onClick={() => {
                setCurrentMode('buy_coffee');
                window.location.hash = '#moi-ly-cafe';
              }}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer border ${
                licenseInfo?.active && licenseInfo?.status === 'active'
                  ? 'bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border-emerald-300 shadow-2xs'
                  : accessAllowed
                  ? 'bg-sky-50 hover:bg-sky-100 text-sky-800 border-sky-300 shadow-2xs'
                  : 'bg-rose-50 hover:bg-rose-100 text-rose-800 border-rose-400 shadow-2xs'
              }`}
              title={licenseInfo?.message || 'Xem trạng thái dùng thử / kích hoạt bản quyền BHT MATRIX'}
            >
              {licenseInfo?.active && licenseInfo?.status === 'active' ? (
                <>
                  <ShieldCheck className="w-3.5 h-3.5 text-emerald-600" />
                  <span>
                    {licenseInfo.durationDays === 0 || licenseInfo.expiresAt === 'Vĩnh viễn'
                      ? 'Bản quyền: Vĩnh viễn'
                      : `Bản quyền: còn ${licenseInfo.daysRemaining ?? 0} ngày`}
                  </span>
                </>
              ) : accessAllowed ? (
                <>
                  <ShieldCheck className="w-3.5 h-3.5 text-sky-600" />
                  <span>Dùng thử: còn {licenseInfo?.trialDaysRemaining ?? 0} ngày</span>
                </>
              ) : (
                <>
                  <Lock className="w-3.5 h-3.5 text-rose-600 animate-pulse" />
                  <span>{licenseInfo?.status === 'trial_expired' ? 'Hết dùng thử' : 'Hết hạn bản quyền'}</span>
                </>
              )}
            </button>

            <button
              id="btn-header-api-key"
              type="button"
              onClick={() => setIsApiKeyModalOpen(true)}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer border ${
                hasCustomKey
                  ? 'bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border-emerald-300 shadow-2xs'
                  : 'bg-amber-50 hover:bg-amber-100 text-amber-900 border-amber-400 shadow-2xs'
              }`}
              title="Nhập Gemini API Key cá nhân của bạn để sử dụng AI"
            >
              <Key className={`w-3.5 h-3.5 ${hasCustomKey ? 'text-emerald-600' : 'text-amber-600'}`} />
              <span>{hasCustomKey ? 'API Key: Cá nhân' : 'Cần nhập API Key'}</span>
              <span className={`w-2 h-2 rounded-full ${hasCustomKey ? 'bg-emerald-500' : 'bg-amber-500 animate-pulse'}`}></span>
            </button>
          </div>
        </div>

        <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
          {/* Logo & Title */}
          <div className="flex items-center gap-3">
            <div className={`w-10 h-10 rounded-xl text-white flex items-center justify-center font-bold shadow-sm shrink-0 ${
              currentMode === 'traditional_exam'
                ? 'bg-emerald-600 shadow-emerald-200'
                : currentMode === 'matrix_upload_exam'
                ? 'bg-violet-600 shadow-violet-200'
                : currentMode === 'help_guide'
                ? 'bg-sky-600 shadow-sky-200'
                : currentMode === 'buy_coffee'
                ? 'bg-amber-600 shadow-amber-200'
                : 'bg-blue-600 shadow-blue-200'
            }`}>
              {currentMode === 'traditional_exam'
                ? 'KHTN'
                : currentMode === 'matrix_upload_exam'
                ? 'MT+'
                : currentMode === 'help_guide'
                ? 'HDSD'
                : currentMode === 'buy_coffee'
                ? 'CAFE'
                : '7991'}
            </div>
            <div>
              <div className="flex items-center gap-2 flex-wrap">
                <span className="inline-flex items-center px-2 py-0.5 rounded-md text-[11px] font-black tracking-wide bg-slate-900 text-white shadow-xs">
                  BHT MATRIX
                </span>
                <h1 className="text-base sm:text-lg font-bold text-slate-900 tracking-tight">
                  {currentMode === 'matrix_plan'
                    ? 'Tạo Ma Trận & Bản Đặc Tả Đề Kiểm Tra'
                    : currentMode === 'similar_exam'
                    ? 'Tạo Đề Kiểm Tra Tương Tự Bằng AI (Độc Lập)'
                    : currentMode === 'matrix_upload_exam'
                    ? 'Tạo Đề Kiểm Tra Từ File Ma Trận, Đặc Tả & Tài Liệu Tham Khảo'
                    : currentMode === 'help_guide'
                    ? 'Hướng Dẫn Sử Dụng Phần Mềm Toàn Diện'
                    : currentMode === 'buy_coffee'
                    ? 'Giới Thiệu Phần Mềm'
                    : 'Thiết Kế Ma Trận, Bản Đặc Tả & Đề Theo Cấu Trúc Mẫu'}
                </h1>
                {currentMode !== 'buy_coffee' && (
                  <span className={`inline-flex items-center px-2 py-0.5 rounded-full text-xs font-semibold border ${
                    currentMode === 'traditional_exam'
                      ? 'bg-emerald-50 text-emerald-800 border-emerald-300'
                      : currentMode === 'matrix_upload_exam'
                      ? 'bg-violet-50 text-violet-800 border-violet-300'
                      : currentMode === 'help_guide'
                      ? 'bg-sky-50 text-sky-800 border-sky-300'
                      : 'bg-blue-50 text-blue-700 border-blue-200'
                  }`}>
                    {currentMode === 'traditional_exam'
                      ? 'Cấu trúc Mẫu TN - TL'
                      : currentMode === 'matrix_upload_exam'
                      ? 'Bám sát Ma trận 100%'
                      : currentMode === 'help_guide'
                      ? 'Tất cả 4 phân hệ & Công cụ AI'
                      : 'CV 7991/BGDĐT-GDTrH'}
                  </span>
                )}
              </div>
              <p className="text-xs text-slate-500">
                {currentMode === 'matrix_plan'
                  ? 'Chuẩn hóa đánh giá định kì cấp THCS, THPT theo Chương trình GDPT 2018 (Từ học kì 2 năm học 2024-2025)'
                  : currentMode === 'similar_exam'
                  ? 'Người dùng chỉ cần tải đề gốc lên (.docx hoặc .pdf) - AI phân tích và tạo ra số đề tương tự kèm đáp án & thang điểm'
                  : currentMode === 'matrix_upload_exam'
                  ? 'Tải lên file Ma trận, Bản đặc tả, Đề tham khảo / PDF - AI phân tích, cấu hình thông tin và tạo đề tuyệt đối bám theo ma trận'
                  : currentMode === 'help_guide'
                  ? 'Hướng dẫn chi tiết quy trình từng menu, cách dùng API Key, tải SGK dung lượng lớn, tạo hình ảnh AI & xuất Word chuẩn đẹp'
                  : currentMode === 'buy_coffee'
                  ? 'Thông tin tác giả Bùi Hoàng Thuấn, các tính năng nổi bật của phần mềm và mã QR ủng hộ phát triển dự án'
                  : 'Cấu trúc kết hợp Trắc nghiệm (4 lựa chọn) & Tự luận (4 mức độ) chuẩn hóa cho KHTN và các môn học THCS/THPT'}
              </p>
            </div>
          </div>

          {/* Right Action */}
          {!accessAllowed && currentMode !== 'help_guide' && currentMode !== 'buy_coffee' ? (
            <div className="flex items-center flex-wrap gap-2">
              <button
                type="button"
                onClick={() => {
                  setCurrentMode('buy_coffee');
                  window.location.hash = '#moi-ly-cafe';
                }}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-bold text-rose-800 bg-rose-50 hover:bg-rose-100 border border-rose-300 rounded-lg cursor-pointer"
              >
                <Lock className="w-3.5 h-3.5 text-rose-600" />
                <span>Đã khóa • Nhập Key hoặc Gia hạn ngay</span>
              </button>
            </div>
          ) : currentMode === 'matrix_plan' ? (
            <div className="flex items-center flex-wrap gap-2">
              <a
                id="btn-header-generate-matrix"
                href="#section-matrix"
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-bold text-white bg-blue-600 hover:bg-blue-700 active:bg-blue-800 rounded-lg shadow-xs transition-colors cursor-pointer"
                title="Đi tới phần tạo và cập nhật Ma trận, Bản đặc tả"
              >
                <Sparkles className="w-3.5 h-3.5 text-amber-300" />
                <span>{plan.items.length > 0 ? 'Ma trận & Đặc tả' : '✨ Tạo Ma trận & Đặc tả'}</span>
              </a>

              {onResetToBlank && (
                <button
                  id="btn-header-reset-exam"
                  onClick={onResetToBlank}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:text-red-700 bg-slate-50 hover:bg-red-50 border border-slate-300 hover:border-red-300 rounded-lg shadow-2xs transition-colors cursor-pointer"
                  title="Làm mới để bắt đầu tạo đề kiểm tra mới từ đầu"
                >
                  <RotateCcw className="w-3.5 h-3.5 text-slate-500" />
                  <span>Làm mới đề thi</span>
                </button>
              )}

              {plan.items.length > 0 && (
                <a
                  href="#section-export-results"
                  className="hidden sm:inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-blue-700 bg-blue-50 hover:bg-blue-100 border border-blue-200 rounded-lg transition-colors cursor-pointer"
                  title="Cuộn xuống các nút Xuất Excel, Xuất Word ở cuối kết quả"
                >
                  <span>Xuất file (ở cuối) ↓</span>
                </a>
              )}
            </div>
          ) : currentMode === 'similar_exam' ? (
            <div className="flex items-center flex-wrap gap-2">
              <span className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-bold text-emerald-800 bg-emerald-50 border border-emerald-200 rounded-lg">
                <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse"></span>
                <span>Chế độ tạo đề tương tự độc lập</span>
              </span>
            </div>
          ) : currentMode === 'matrix_upload_exam' ? (
            <div className="flex items-center flex-wrap gap-2">
              <span className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-bold text-violet-800 bg-violet-50 border border-violet-200 rounded-lg">
                <span className="w-2 h-2 rounded-full bg-violet-600 animate-pulse"></span>
                <span>Tạo đề từ Ma trận &amp; Tài liệu tải lên</span>
              </span>
            </div>
          ) : currentMode === 'help_guide' ? (
            <div className="flex items-center flex-wrap gap-2">
              <span className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-bold text-sky-800 bg-sky-50 border border-sky-200 rounded-lg">
                <span className="w-2 h-2 rounded-full bg-sky-500 animate-pulse"></span>
                <span>Trung tâm Hướng dẫn sử dụng</span>
              </span>
            </div>
          ) : currentMode === 'buy_coffee' ? (
            <div className="flex items-center flex-wrap gap-2">
              <span className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-bold text-amber-800 bg-amber-50 border border-amber-300 rounded-lg">
                <Coffee className="w-3.5 h-3.5 text-amber-600" />
                <span>Ủng hộ tác giả &amp; Phát triển dự án</span>
              </span>
            </div>
          ) : (
            <div className="flex items-center flex-wrap gap-2">
              <span className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-bold text-teal-800 bg-teal-50 border border-teal-300 rounded-lg">
                <span className="w-2 h-2 rounded-full bg-teal-500 animate-pulse"></span>
                <span>Cấu trúc TN - TL độc lập</span>
              </span>
            </div>
          )}
        </div>

        {/* View Switcher Tabs (Only for matrix plan mode) */}
        {currentMode === 'matrix_plan' && accessAllowed && (
          <div className="mt-3 pt-2.5 border-t border-slate-100 flex items-center justify-between flex-wrap gap-2">
            <div className="inline-flex rounded-lg p-1 bg-slate-100 text-xs font-medium text-slate-600">
              <button
                id="tab-btn-both"
                onClick={() => setActiveTab('both')}
                className={`px-3 py-1.5 rounded-md transition-colors ${
                  activeTab === 'both' ? 'bg-white text-blue-700 font-semibold shadow-xs' : 'hover:text-slate-900'
                }`}
              >
                Xem cả hai (Ma trận & Bản đặc tả)
              </button>
              <button
                id="tab-btn-matrix"
                onClick={() => setActiveTab('matrix')}
                className={`px-3 py-1.5 rounded-md transition-colors ${
                  activeTab === 'matrix' ? 'bg-white text-blue-700 font-semibold shadow-xs' : 'hover:text-slate-900'
                }`}
              >
                1. Ma trận đề kiểm tra
              </button>
              <button
                id="tab-btn-spec"
                onClick={() => setActiveTab('spec')}
                className={`px-3 py-1.5 rounded-md transition-colors ${
                  activeTab === 'spec' ? 'bg-white text-blue-700 font-semibold shadow-xs' : 'hover:text-slate-900'
                }`}
              >
                2. Bản đặc tả đề kiểm tra
              </button>
            </div>

            <div className="text-xs text-slate-500 flex items-center gap-2">
              <span className="inline-block w-2 h-2 rounded-full bg-emerald-500"></span>
              <span>Tự động đồng bộ số câu và điểm giữa Ma trận & Bản đặc tả</span>
            </div>
          </div>
        )}
      </div>

      {/* Modal Cấu hình API Key Cá Nhân */}
      <ApiKeyModal
        isOpen={isApiKeyModalOpen}
        onClose={() => setIsApiKeyModalOpen(false)}
        onKeyChanged={() => setHasCustomKey(!!getUserApiKey())}
      />
    </header>
  );
};
