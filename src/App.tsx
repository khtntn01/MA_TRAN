import React, { useState, useEffect, Suspense } from 'react';
import { FullExamPlan, MatrixUnitItem, GeneratedExamPaper, AppMode } from './types';
import { SAMPLE_EXAMS } from './data/sampleExams';
import { calculateTotals } from './utils/calculations';
import { Header } from './components/Header';
import { ScoreSummaryBar } from './components/ScoreSummaryBar';
import { ExamMetaForm } from './components/ExamMetaForm';
import { MatrixTable } from './components/MatrixTable';
import { SpecificationTable } from './components/SpecificationTable';
import { EditUnitModal } from './components/EditUnitModal';
import { FileText, FileSpreadsheet, Sparkles, BookOpen, Plus, Info, Download, Printer, CheckCircle2, FilePlus2 } from 'lucide-react';
import { ExamGeneratorSection } from './components/ExamGeneratorSection';
import {
  LicenseInfo,
  evaluateLicenseAccess,
  isSoftwareAccessAllowed,
  loadSavedLicenseInfo,
  saveLicenseInfo,
  syncAndLoadPersistentLicenseInfo,
  verifyLicenseShared,
} from './utils/licenseManager';

const AIGeneratorModal = React.lazy(() =>
  import('./components/AIGeneratorModal').then((m) => ({ default: m.AIGeneratorModal }))
);
const SampleSelectorModal = React.lazy(() =>
  import('./components/SampleSelectorModal').then((m) => ({ default: m.SampleSelectorModal }))
);
const SimilarExamGenerator = React.lazy(() =>
  import('./components/SimilarExamGenerator').then((m) => ({ default: m.SimilarExamGenerator }))
);
const TraditionalExamManager = React.lazy(() =>
  import('./components/traditional/TraditionalExamManager').then((m) => ({ default: m.TraditionalExamManager }))
);
const MatrixUploadExamGenerator = React.lazy(() =>
  import('./components/MatrixUploadExamGenerator').then((m) => ({ default: m.MatrixUploadExamGenerator }))
);
const HelpGuideView = React.lazy(() =>
  import('./components/HelpGuideView').then((m) => ({ default: m.HelpGuideView }))
);
const BuyMeCoffeeView = React.lazy(() =>
  import('./components/BuyMeCoffeeView').then((m) => ({ default: m.BuyMeCoffeeView }))
);
const LicenseLockGate = React.lazy(() =>
  import('./components/LicenseLockGate').then((m) => ({ default: m.LicenseLockGate }))
);

const STORAGE_KEY = 'cv7991_exam_plan_state';

export const DEFAULT_BLANK_PLAN: FullExamPlan = {
  titleInfo: {
    departmentName: 'ỦY BAN NHÂN DÂN PHƯỜNG BÁCH QUANG',
    schoolName: 'TRƯỜNG TH&THCS BÁCH QUANG',
    examTitle: 'KIỂM TRA CUỐI HỌC KÌ I',
    subject: 'KHTN',
    grade: '9',
    academicYear: '2026- 2027',
    durationMinutes: 90,
  },
  scoreSettings: {
    multipleChoiceScore: 3.0,
    trueFalseScore: 2.0,
    shortAnswerScore: 2.0,
    essayScore: 3.0,
    totalScore: 10.0,
    ratioRecognition: 40,
    ratioComprehension: 30,
    ratioApplication: 30,
  },
  notes: [
    'Mỗi câu hỏi TNKQ "Nhiều lựa chọn" có 4 phương án, thí sinh chọn 1 phương án đúng (0,25 điểm/câu).',
    'Mỗi câu hỏi "Đúng – Sai" có 4 ý (a, b, c, d), thí sinh chọn Đúng hoặc Sai cho mỗi ý.',
    'Mỗi câu hỏi "Trả lời ngắn" thí sinh điền đáp án số hoặc phân số rút gọn.',
  ],
  items: [],
};

const isPreloadedDemoExam = (p: any): boolean => {
  if (!p || !Array.isArray(p.items) || p.items.length === 0) return false;
  return p.items.some((it: any) => it.id === 'u1' && typeof it.unitName === 'string' && it.unitName.includes('Tính đơn điệu'));
};

export default function App() {
  const [plan, setPlan] = useState<FullExamPlan>(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEY);
      if (saved) {
        const parsed = JSON.parse(saved);
        if (!isPreloadedDemoExam(parsed) && parsed && Array.isArray(parsed.items)) {
          return {
            ...parsed,
            titleInfo: {
              ...DEFAULT_BLANK_PLAN.titleInfo,
              ...(parsed.titleInfo || {}),
            },
          };
        }
      }
    } catch (e) {
      console.warn('Could not load saved plan, using default', e);
    }
    return DEFAULT_BLANK_PLAN;
  });

  const [currentMode, setCurrentMode] = useState<AppMode>(() => {
    if (typeof window !== 'undefined') {
      if (window.location.hash === '#de-tuong-tu') return 'similar_exam';
      if (window.location.hash === '#de-mau-khtn' || window.location.hash === '#cau-truc-mau') return 'traditional_exam';
      if (window.location.hash === '#tao-de-tu-ma-tran') return 'matrix_upload_exam';
      if (window.location.hash === '#tro-giup') return 'help_guide';
      if (window.location.hash === '#moi-ly-cafe') return 'buy_coffee';
      if (window.location.hash === '#ma-tran') return 'matrix_plan';
    }
    return 'matrix_plan';
  });

  useEffect(() => {
    const handleHashChange = () => {
      if (window.location.hash === '#de-tuong-tu') {
        setCurrentMode('similar_exam');
      } else if (window.location.hash === '#de-mau-khtn' || window.location.hash === '#cau-truc-mau') {
        setCurrentMode('traditional_exam');
      } else if (window.location.hash === '#tao-de-tu-ma-tran') {
        setCurrentMode('matrix_upload_exam');
      } else if (window.location.hash === '#tro-giup') {
        setCurrentMode('help_guide');
      } else if (window.location.hash === '#moi-ly-cafe') {
        setCurrentMode('buy_coffee');
      } else if (window.location.hash === '#ma-tran') {
        setCurrentMode('matrix_plan');
      }
    };
    window.addEventListener('hashchange', handleHashChange);
    return () => window.removeEventListener('hashchange', handleHashChange);
  }, []);

  const [activeTab, setActiveTab] = useState<'matrix' | 'spec' | 'both'>('both');
  const [isAIModalOpen, setIsAIModalOpen] = useState(false);
  const [isSampleModalOpen, setIsSampleModalOpen] = useState(false);
  const [editingItem, setEditingItem] = useState<MatrixUnitItem | null>(null);
  const [isEditModalOpen, setIsEditModalOpen] = useState(false);
  const [editModalInitialTab, setEditModalInitialTab] = useState<'matrix' | 'spec'>('matrix');
  const [hasManualEdits, setHasManualEdits] = useState(false);
  const [isNewMatrixModalOpen, setIsNewMatrixModalOpen] = useState(false);
  const [resetKey, setResetKey] = useState<number>(0);

  // License & Trial anti-reset guard state
  const [licenseInfo, setLicenseInfo] = useState<LicenseInfo>(() => loadSavedLicenseInfo());
  const accessAllowed = isSoftwareAccessAllowed(licenseInfo);

  useEffect(() => {
    let activeMount = true;

    const initAndVerifyLicense = async () => {
      let serverLic: LicenseInfo | null = null;
      let pendingVerifyKey = '';
      try {
        const res = await fetch('/api/license/status');
        const ctype = res.headers.get('content-type') || '';
        if (res.ok && ctype.includes('application/json')) {
          const data = await res.json();
          if (data?.success && data.license) {
            serverLic = data.license as LicenseInfo;
          }
          if (typeof data?.pendingVerifyKey === 'string' && data.pendingVerifyKey.trim()) {
            pendingVerifyKey = data.pendingVerifyKey.trim().toUpperCase();
          }
        }
      } catch {
        // Static web fallback
      }

      const reconciled = await syncAndLoadPersistentLicenseInfo(serverLic);
      if (!activeMount) return;
      setLicenseInfo(reconciled);

      // Nếu đang lưu Key bản quyền (hoặc server vừa nâng cấp có Key mới chờ xác thực) -> tự động xác thực lại trực tuyến
      const keyToVerify =
        pendingVerifyKey ||
        reconciled.licenseKey ||
        (serverLic?.active && serverLic?.licenseKey ? serverLic.licenseKey : '');
      if (keyToVerify) {
        try {
          const verifyRes = await verifyLicenseShared({ ...reconciled, licenseKey: keyToVerify });
          if (activeMount && verifyRes.license) {
            setLicenseInfo(verifyRes.license);
          }
        } catch {
          // Ngoại tuyến -> giữ kết quả kiểm tra cục bộ theo ngày hết hạn & chống tua đồng hồ
        }
      }
    };

    void initAndVerifyLicense();

    const handleGlobalLicenseEvent = (evt: Event) => {
      const detail = (evt as CustomEvent<LicenseInfo>).detail;
      if (detail && typeof detail === 'object') {
        setLicenseInfo(detail);
      }
    };
    window.addEventListener('bht-license-updated', handleGlobalLicenseEvent);

    // Kiểm tra định kỳ mỗi 60 giây để khóa ngay lập tức nếu hết hạn giữa phiên làm việc hoặc chỉnh giờ hệ thống
    const timer = window.setInterval(() => {
      setLicenseInfo((prev) => {
        const reEvaluated = evaluateLicenseAccess(prev);
        saveLicenseInfo(reEvaluated, false);
        return reEvaluated;
      });
    }, 60_000);

    return () => {
      activeMount = false;
      window.removeEventListener('bht-license-updated', handleGlobalLicenseEvent);
      window.clearInterval(timer);
    };
  }, []);

  useEffect(() => {
    if (!accessAllowed) {
      setIsAIModalOpen(false);
      setIsSampleModalOpen(false);
      setIsEditModalOpen(false);
      setIsNewMatrixModalOpen(false);
    }
  }, [accessAllowed]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(plan));
    } catch (e) {
      console.warn('Could not save plan state', e);
    }
  }, [plan]);

  const totals = calculateTotals(plan);

  const handleUpdatePlan = (updated: FullExamPlan) => {
    setPlan(updated);
  };

  const handleAddUnit = () => {
    const newItem: MatrixUnitItem = {
      id: 'u_' + Date.now(),
      topicName: 'Chủ đề mới',
      unitName: 'Đơn vị kiến thức mới',
      learningObjectives: {
        recognition: '- Nhận biết được...',
        comprehension: '- Giải thích được...',
        application: '- Vận dụng được...',
      },
      multipleChoice: { recognition: 1, comprehension: 0, application: 0 },
      trueFalse: { recognition: 0, comprehension: 0, application: 0 },
      shortAnswer: { recognition: 0, comprehension: 0, application: 0 },
      essay: { recognition: 0, comprehension: 0, application: 0 },
    };

    setEditingItem(newItem);
    setEditModalInitialTab('matrix');
    setIsEditModalOpen(true);
  };

  const handleSaveUnit = (updatedItem: MatrixUnitItem, autoSyncScoreSettings = false) => {
    setHasManualEdits(true);
    const exists = plan.items.some((it) => it.id === updatedItem.id);
    const newItems = exists
      ? plan.items.map((it) => (it.id === updatedItem.id ? updatedItem : it))
      : [...plan.items, updatedItem];

    if (autoSyncScoreSettings) {
      const simulatedPlan: FullExamPlan = { ...plan, items: newItems };
      const simulatedTotals = calculateTotals(simulatedPlan);
      const ptMC = plan.scoreSettings.pointPerMC || 0.25;
      const ptTFSub = plan.scoreSettings.pointPerTF ? plan.scoreSettings.pointPerTF / 4 : 0.25;
      const ptSA = plan.scoreSettings.pointPerSA || 0.5;

      const mcPts = Number((simulatedTotals.mcTotal * ptMC).toFixed(2));
      const tfPts = Number((simulatedTotals.tfSubQuestions * ptTFSub).toFixed(2));
      const saPts = Number((simulatedTotals.saTotal * ptSA).toFixed(2));
      let esPts = 0;
      newItems.forEach((it) => {
        const rec = it.essay?.recognition || 0;
        const comp = it.essay?.comprehension || 0;
        const app = it.essay?.application || 0;
        if (it.essayScores) {
          if (rec > 0) esPts += it.essayScores.recognition ?? 1.0;
          if (comp > 0) esPts += it.essayScores.comprehension ?? 1.0;
          if (app > 0) esPts += it.essayScores.application ?? 1.0;
        } else {
          esPts += (rec + comp + app) * 1.0;
        }
      });
      esPts = Number(esPts.toFixed(2));
      const totalPts = Number((mcPts + tfPts + saPts + esPts).toFixed(2));

      setPlan({
        ...plan,
        scoreSettings: {
          ...plan.scoreSettings,
          multipleChoiceScore: mcPts,
          trueFalseScore: tfPts,
          shortAnswerScore: saPts,
          essayScore: esPts,
          totalScore: totalPts > 0 ? totalPts : 10.0,
        },
        items: newItems,
      });
    } else {
      setPlan({
        ...plan,
        items: newItems,
      });
    }
  };

  const handleOpenEditUnit = (item: MatrixUnitItem, initialTab: 'matrix' | 'spec' = 'matrix') => {
    setEditingItem(item);
    setEditModalInitialTab(initialTab);
    setIsEditModalOpen(true);
  };

  const [latestGeneratedExam, setLatestGeneratedExam] = useState<GeneratedExamPaper | null>(null);
  const [isExportingWord, setIsExportingWord] = useState(false);
  const [isExportingExamOnly, setIsExportingExamOnly] = useState(false);
  const [isExportingExcel, setIsExportingExcel] = useState(false);

  const handleExportWord = async () => {
    if (!accessAllowed) {
      alert('Bản quyền hoặc thời gian dùng thử đã hết hạn. Vui lòng nhập Mã Key mới hoặc gia hạn.');
      return;
    }
    if (plan.items.length === 0) {
      alert('Chưa có dữ liệu chủ đề nào trong ma trận để xuất file. Vui lòng thêm chủ đề trước.');
      return;
    }
    try {
      setIsExportingWord(true);
      if (latestGeneratedExam) {
        const { exportFullExamDossierToWord } = await import('./utils/exportExamPaperWord');
        // Tải trọn bộ hồ sơ gồm Ma trận + Bản đặc tả + Đề thi mới tạo & Đáp án chi tiết
        await exportFullExamDossierToWord(plan, latestGeneratedExam);
      } else {
        const { exportExamToWord } = await import('./utils/exportWord');
        await exportExamToWord(plan);
      }
    } catch (err) {
      console.error(err);
      alert('Đã xảy ra lỗi khi xuất file Word: ' + err);
    } finally {
      setIsExportingWord(false);
    }
  };

  const handleExportExamOnlyWord = async () => {
    if (!accessAllowed || !latestGeneratedExam) return;
    try {
      setIsExportingExamOnly(true);
      const { exportExamPaperToWord } = await import('./utils/exportExamPaperWord');
      await exportExamPaperToWord(latestGeneratedExam, plan);
    } catch (err) {
      console.error(err);
      alert('Đã xảy ra lỗi khi xuất file Word đề thi: ' + err);
    } finally {
      setIsExportingExamOnly(false);
    }
  };

  const handleExportExcel = async () => {
    if (!accessAllowed) {
      alert('Bản quyền hoặc thời gian dùng thử đã hết hạn. Vui lòng nhập Mã Key mới hoặc gia hạn.');
      return;
    }
    if (plan.items.length === 0) {
      alert('Chưa có dữ liệu chủ đề nào trong ma trận để xuất file. Vui lòng thêm chủ đề trước.');
      return;
    }
    try {
      setIsExportingExcel(true);
      const { exportExamToExcel } = await import('./utils/exportExcel');
      exportExamToExcel(plan);
    } catch (err) {
      console.error(err);
      alert('Đã xảy ra lỗi khi xuất file Excel: ' + err);
    } finally {
      setIsExportingExcel(false);
    }
  };

  const executeResetToBlank = () => {
    const blank: FullExamPlan = {
      ...DEFAULT_BLANK_PLAN,
      titleInfo: {
        ...DEFAULT_BLANK_PLAN.titleInfo,
      },
      scoreSettings: {
        ...DEFAULT_BLANK_PLAN.scoreSettings,
      },
      items: [],
    };
    setPlan(blank);
    setResetKey((prev) => prev + 1);
    setHasManualEdits(false);
    setLatestGeneratedExam(null);
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(blank));
    } catch (e) {
      console.warn('Could not save reset state', e);
    }
  };

  const handleResetToBlank = () => {
    if (!plan.items || plan.items.length === 0) {
      executeResetToBlank();
      return;
    }
    setIsNewMatrixModalOpen(true);
  };

  return (
    <div className="min-h-screen bg-slate-100/70 font-sans text-slate-800 flex flex-col">
      {/* Top Header & Actions */}
      <Header
        plan={plan}
        currentMode={currentMode}
        setCurrentMode={setCurrentMode}
        onOpenAIModal={() => setIsAIModalOpen(true)}
        onOpenSampleModal={() => setIsSampleModalOpen(true)}
        onAddUnit={handleAddUnit}
        onResetToBlank={handleResetToBlank}
        activeTab={activeTab}
        setActiveTab={setActiveTab}
        licenseInfo={licenseInfo}
        accessAllowed={accessAllowed}
      />

      {/* Main Container */}
      <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-6">
        {currentMode === 'help_guide' ? (
          <Suspense fallback={<div className="py-12 text-center text-sm text-slate-500">Đang tải hướng dẫn sử dụng...</div>}>
            <HelpGuideView
              onNavigateMode={(mode, hash) => {
                setCurrentMode(mode);
                window.location.hash = hash;
              }}
            />
          </Suspense>
        ) : currentMode === 'buy_coffee' ? (
          <Suspense fallback={<div className="py-12 text-center text-sm text-slate-500">Đang tải thông tin bản quyền...</div>}>
            <BuyMeCoffeeView
              onNavigateMode={(mode, hash) => {
                setCurrentMode(mode);
                window.location.hash = hash;
              }}
              externalLicenseInfo={licenseInfo}
              onLicenseChanged={setLicenseInfo}
            />
          </Suspense>
        ) : !accessAllowed ? (
          <Suspense fallback={<div className="py-12 text-center text-sm text-slate-500">Đang kiểm tra trạng thái bản quyền...</div>}>
            <LicenseLockGate
              licenseInfo={licenseInfo}
              onLicenseUpdated={setLicenseInfo}
              onOpenCoffeeView={() => {
                setCurrentMode('buy_coffee');
                window.location.hash = '#moi-ly-cafe';
              }}
            />
          </Suspense>
        ) : currentMode === 'similar_exam' ? (
          <Suspense fallback={<div className="py-12 text-center text-sm text-slate-500">Đang tải trình tạo đề tương tự...</div>}>
            <SimilarExamGenerator onBackToMatrix={() => setCurrentMode('matrix_plan')} />
          </Suspense>
        ) : currentMode === 'traditional_exam' ? (
          <Suspense fallback={<div className="py-12 text-center text-sm text-slate-500">Đang tải trình tạo đề cấu trúc mẫu...</div>}>
            <TraditionalExamManager />
          </Suspense>
        ) : currentMode === 'matrix_upload_exam' ? (
          <Suspense fallback={<div className="py-12 text-center text-sm text-slate-500">Đang tải trình tạo đề từ ma trận...</div>}>
            <MatrixUploadExamGenerator />
          </Suspense>
        ) : (
          <>

            {/* Info Banner on CV 7991 */}
            <div className="mb-6 p-4 rounded-xl bg-blue-50/80 border border-blue-200/80 text-blue-950 flex items-start gap-3 print:hidden">
              <Info className="w-5 h-5 text-blue-600 shrink-0 mt-0.5" />
              <div className="text-xs space-y-1">
                <p className="font-semibold text-blue-900">
                  Căn cứ Công văn số 7991/BGDĐT-GDTrH ngày 17/12/2024 của Bộ Giáo dục và Đào tạo:
                </p>
                <p className="text-blue-800 leading-relaxed">
                  Áp dụng thực hiện từ học kì 2 năm học 2024 - 2025 đối với các môn học đánh giá bằng nhận xét kết hợp điểm số ở cấp THCS, THPT. Ma trận gồm 4 dạng: TNKQ Nhiều lựa chọn (~30%), TNKQ Đúng - Sai (~20%), TNKQ Trả lời ngắn (~20%) và Tự luận (~30%), bảo đảm tỉ lệ đánh giá: Nhận biết 40% - Thông hiểu 30% - Vận dụng 30%.
                </p>
              </div>
            </div>

        {/* Exam Metadata Card */}
        <ExamMetaForm plan={plan} onUpdatePlan={handleUpdatePlan} />

        {/* Score & Ratio Metric Bar - Only show when items exist */}
        {plan.items.length > 0 && (
          <ScoreSummaryBar plan={plan} totals={totals} />
        )}

        {/* Document Printable Header (Shown when printing) */}
        <div className="hidden print:block mb-8 text-center">
          <div className="flex justify-between items-start mb-6">
            <div className="text-center font-bold text-xs uppercase">
              <p>{plan.titleInfo.departmentName}</p>
              <p className="underline underline-offset-4">{plan.titleInfo.schoolName}</p>
            </div>
            <div className="text-center font-bold text-xs">
              <p className="uppercase">CỘNG HÒA XÃ HỘI CHỦ NGHĨA VIỆT NAM</p>
              <p className="underline underline-offset-4">Độc lập - Tự do - Hạnh phúc</p>
            </div>
          </div>
        </div>

        {/* 1. Ma Trận Đề Kiểm Tra */}
        {(activeTab === 'both' || activeTab === 'matrix') && (
          <div id="section-matrix">
            <MatrixTable
              plan={plan}
              onUpdatePlan={handleUpdatePlan}
              onEditUnit={(item, initialTab) => handleOpenEditUnit(item, initialTab || 'matrix')}
              onAddUnit={handleAddUnit}
              onResetToBlank={handleResetToBlank}
              resetKey={resetKey}
              hasManualEdits={hasManualEdits}
              onClearManualEdits={() => setHasManualEdits(false)}
            />
          </div>
        )}

        {/* 2. Bản Đặc Tả Đề Kiểm Tra */}
        {(activeTab === 'both' || activeTab === 'spec') && (
          <div id="section-spec" className={activeTab === 'both' ? 'print:break-before-page' : ''}>
            <SpecificationTable
              plan={plan}
              onUpdatePlan={handleUpdatePlan}
              onEditUnit={(item, initialTab) => handleOpenEditUnit(item, initialTab || 'spec')}
              hasManualEdits={hasManualEdits}
              onClearManualEdits={() => setHasManualEdits(false)}
            />
          </div>
        )}

        {/* NÚT XUẤT EXCEL, XUẤT WORD Ở CUỐI KẾT QUẢ THEO YÊU CẦU */}
        {plan.items.length > 0 && (
          <div
            id="section-export-results"
            className="bg-gradient-to-r from-blue-50/90 via-indigo-50/70 to-emerald-50/80 rounded-2xl border-2 border-blue-300/80 p-6 sm:p-7 shadow-sm mt-8 print:hidden"
          >
            <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-6">
              <div>
                <div className="flex items-center gap-2.5 text-blue-950 font-extrabold text-base tracking-tight uppercase">
                  <div className="p-2 bg-blue-600 text-white rounded-xl shadow-xs">
                    <Download className="w-5 h-5" />
                  </div>
                  <span>KẾT XUẤT KẾT QUẢ RA TỆP TIN (WORD & EXCEL)</span>
                </div>
                <p className="text-xs text-slate-600 mt-2 max-w-2xl leading-relaxed">
                  Đã hoàn thành bảng Ma trận & Bản đặc tả. Tải về trọn bộ hồ sơ đề kiểm tra định kì gồm <strong>Phụ lục 1 (Ma trận)</strong> và <strong>Phụ lục 2 (Bản đặc tả)</strong> đúng chuẩn thể thức ban hành kèm theo <strong>Công văn số 7991/BGDĐT-GDTrH</strong>.
                </p>
                <div className="mt-3 flex flex-wrap items-center gap-2.5 text-xs">
                  <span className="inline-flex items-center gap-1 font-semibold text-slate-700 bg-white/90 border border-slate-200 px-2.5 py-1 rounded-lg shadow-2xs">
                    Tổng: <strong className="text-blue-900">{totals.grandTotalQuestions} câu</strong> ({totals.pointsByFormat.total.toFixed(1).replace('.', ',')} điểm)
                  </span>
                  <span className="inline-flex items-center gap-1 font-semibold text-slate-700 bg-white/90 border border-slate-200 px-2.5 py-1 rounded-lg shadow-2xs">
                    Tỉ lệ: <strong className="text-slate-900">{totals.ratioByLevel.recognition}% Biết - {totals.ratioByLevel.comprehension}% Hiểu - {totals.ratioByLevel.application}% VD</strong>
                  </span>
                  <span className="inline-flex items-center gap-1 text-emerald-700 font-bold bg-emerald-100/80 px-2.5 py-1 rounded-lg">
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    Sẵn sàng xuất file
                  </span>
                </div>
              </div>

              {/* Nhóm nút xuất file ở cuối kết quả */}
              <div className="flex flex-wrap items-center gap-3 shrink-0">
                {/* Nút Xuất Word */}
                <button
                  id="btn-bottom-export-word"
                  type="button"
                  onClick={handleExportWord}
                  disabled={isExportingWord}
                  className="inline-flex items-center gap-2.5 px-5 py-3 text-sm font-bold text-white bg-blue-700 hover:bg-blue-800 active:bg-blue-900 disabled:opacity-50 rounded-xl shadow-md hover:shadow-lg transition-all cursor-pointer"
                  title={
                    latestGeneratedExam
                      ? `Tải trọn bộ hồ sơ gồm Ma trận, Bản đặc tả, Đề thi mới tạo (Mã ${latestGeneratedExam.examCode}) và Đáp án chi tiết`
                      : 'Tải về file Word (.docx) chuẩn theo Công văn 7991'
                  }
                >
                  <FileText className="w-5 h-5" />
                  <span>
                    {isExportingWord
                      ? 'Đang tạo file Word...'
                      : latestGeneratedExam
                      ? 'Xuất Trọn bộ Hồ sơ gồm Đề mới tạo (.docx)'
                      : 'Xuất file Word (.docx)'}
                  </span>
                </button>

                {/* Nếu đã tạo đề mới, bổ sung nút tải riêng file Word đề thi & đáp án mới tạo */}
                {latestGeneratedExam && (
                  <button
                    id="btn-bottom-export-exam-only"
                    type="button"
                    onClick={handleExportExamOnlyWord}
                    disabled={isExportingExamOnly}
                    className="inline-flex items-center gap-2 px-4 py-3 text-sm font-bold text-blue-900 bg-blue-100 hover:bg-blue-200 active:bg-blue-300 disabled:opacity-50 border border-blue-300 rounded-xl shadow-xs transition-all cursor-pointer"
                    title={`Tải file Word đề thi Mã ${latestGeneratedExam.examCode} và đáp án chi tiết vừa tạo`}
                  >
                    <Download className="w-4 h-4 text-blue-700" />
                    <span>
                      {isExportingExamOnly
                        ? 'Đang tải đề...'
                        : `Tải Đề thi & Đáp án mới (Mã ${latestGeneratedExam.examCode})`}
                    </span>
                  </button>
                )}

                {/* Nút Xuất Excel */}
                <button
                  id="btn-bottom-export-excel"
                  type="button"
                  onClick={handleExportExcel}
                  disabled={isExportingExcel}
                  className="inline-flex items-center gap-2.5 px-5 py-3 text-sm font-bold text-white bg-emerald-700 hover:bg-emerald-800 active:bg-emerald-900 disabled:opacity-50 rounded-xl shadow-md hover:shadow-lg transition-all cursor-pointer"
                  title="Tải về file Excel (.xlsx) gồm 2 sheet Ma trận và Bản đặc tả"
                >
                  <FileSpreadsheet className="w-5 h-5" />
                  <span>{isExportingExcel ? 'Đang tạo file Excel...' : 'Xuất file Excel (.xlsx)'}</span>
                </button>

                {/* Nút In ấn / Xuất PDF */}
                <button
                  id="btn-bottom-print"
                  type="button"
                  onClick={() => window.print()}
                  className="inline-flex items-center gap-1.5 px-4 py-3 text-sm font-medium text-slate-700 bg-white hover:bg-slate-100 active:bg-slate-200 border border-slate-300 rounded-xl shadow-2xs transition-colors cursor-pointer"
                  title="In trực tiếp hoặc Lưu thành file PDF"
                >
                  <Printer className="w-4 h-4 text-slate-600" />
                  <span>In đề / PDF</span>
                </button>
              </div>
            </div>
          </div>
        )}

        {/* 3. TẠO ĐỀ KIỂM TRA & ĐÁP ÁN CHI TIẾT BẰNG AI */}
        {plan.items.length > 0 && (
          <div className="mt-8">
            <ExamGeneratorSection plan={plan} onExamGenerated={setLatestGeneratedExam} />
          </div>
        )}

        {/* Official Signatures Block (For Print / Official Review) - Only show when items exist */}
        {plan.items.length > 0 && (
          <div className="bg-white rounded-xl border border-slate-200 p-6 shadow-xs mt-6">
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-6 text-center text-xs">
              <div>
                <div className="font-bold uppercase text-slate-800">TỔ TRƯỞNG CHUYÊN MÔN</div>
                <div className="text-slate-500 italic mt-0.5">(Ký và ghi rõ họ tên)</div>
                <div className="h-20"></div>
              </div>

              <div>
                <div className="font-bold uppercase text-slate-800">NGƯỜI RA ĐỀ</div>
                <div className="text-slate-500 italic mt-0.5">(Ký và ghi rõ họ tên)</div>
                <div className="h-20"></div>
              </div>

              <div>
                <div className="font-bold uppercase text-slate-800">DUYỆT CỦA BAN GIÁM HIỆU</div>
                <div className="text-slate-500 italic mt-0.5">(Ký và đóng dấu)</div>
                <div className="h-20"></div>
              </div>
            </div>
          </div>
        )}

            {/* Quick Export floating footer on mobile - Only show when items exist */}
            {plan.items.length > 0 && (
              <div className="fixed bottom-4 right-4 z-20 flex sm:hidden items-center gap-2">
                <button
                  onClick={handleExportWord}
                  className="p-3 bg-blue-700 text-white rounded-full shadow-lg hover:bg-blue-800"
                  title="Xuất Word"
                >
                  <FileText className="w-5 h-5" />
                </button>
                <button
                  onClick={handleExportExcel}
                  className="p-3 bg-emerald-700 text-white rounded-full shadow-lg hover:bg-emerald-800"
                  title="Xuất Excel"
                >
                  <FileSpreadsheet className="w-5 h-5" />
                </button>
              </div>
            )}
          </>
        )}
      </main>

      {/* Footer */}
      <footer className="bg-white border-t border-slate-200 py-4 text-center text-xs text-slate-500 print:hidden">
        <div className="max-w-7xl mx-auto px-4 flex flex-col sm:flex-row items-center justify-between gap-2">
          <div>
            Công cụ hỗ trợ xây dựng Ma trận & Bản đặc tả theo <strong>Công văn 7991/BGDĐT-GDTrH</strong> (Bộ GD&ĐT)
          </div>
          <div className="flex items-center gap-4 text-slate-600">
            <span>Hỗ trợ xuất Word (.docx) & Excel (.xlsx) chuẩn mẫu</span>
          </div>
        </div>
      </footer>

      {/* Modals */}
      {isAIModalOpen && (
        <Suspense fallback={null}>
          <AIGeneratorModal
            isOpen={isAIModalOpen}
            onClose={() => setIsAIModalOpen(false)}
            onGenerated={handleUpdatePlan}
          />
        </Suspense>
      )}

      {isSampleModalOpen && (
        <Suspense fallback={null}>
          <SampleSelectorModal
            isOpen={isSampleModalOpen}
            onClose={() => setIsSampleModalOpen(false)}
            onSelectSample={handleUpdatePlan}
          />
        </Suspense>
      )}

      <EditUnitModal
        item={editingItem}
        isOpen={isEditModalOpen}
        onClose={() => {
          setIsEditModalOpen(false);
          setEditingItem(null);
        }}
        onSave={handleSaveUnit}
        subject={plan.titleInfo.subject}
        grade={plan.titleInfo.grade}
        plan={plan}
        initialTab={editModalInitialTab}
      />

      {/* Modal Xác nhận Tạo ma trận mới */}
      {isNewMatrixModalOpen && (
        <div
          id="modal-create-new-matrix"
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs"
        >
          <div className="bg-white rounded-2xl shadow-xl border border-slate-200 w-full max-w-md p-5 text-slate-800">
            <div className="flex items-center gap-3 mb-3">
              <div className="w-10 h-10 rounded-xl bg-blue-100 text-blue-700 flex items-center justify-center shrink-0">
                <FilePlus2 className="w-5 h-5" />
              </div>
              <div>
                <h3 className="text-sm font-bold text-slate-900">Tạo ma trận đề kiểm tra mới</h3>
                <p className="text-xs text-slate-500">Làm mới dữ liệu ma trận và bảng đặc tả</p>
              </div>
            </div>

            <p className="text-xs text-slate-600 mb-4 leading-relaxed bg-slate-50 p-3 rounded-lg border border-slate-200">
              Bạn có chắc chắn muốn <strong>xóa dữ liệu chủ đề hiện tại</strong> ({plan.items.length} nội dung bài học) để tạo ma trận đề mới không?
              <br />
              <span className="text-slate-500 mt-1 inline-block">
                (Cấu hình ban đầu đề kiểm tra và thang điểm sẽ trở về trạng thái mặc định để bạn cấu hình lại từ đầu).
              </span>
            </p>

            <div className="flex items-center justify-end gap-2.5">
              <button
                type="button"
                id="btn-cancel-new-matrix"
                onClick={() => setIsNewMatrixModalOpen(false)}
                className="px-4 py-2 text-xs font-semibold text-slate-600 hover:text-slate-800 bg-slate-100 hover:bg-slate-200 rounded-lg transition-colors cursor-pointer"
              >
                Hủy bỏ
              </button>
              <button
                type="button"
                id="btn-confirm-new-matrix"
                onClick={() => {
                  executeResetToBlank();
                  setIsNewMatrixModalOpen(false);
                }}
                className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-bold text-white bg-blue-600 hover:bg-blue-700 active:bg-blue-800 rounded-lg shadow-xs transition-colors cursor-pointer"
              >
                <FilePlus2 className="w-4 h-4" />
                <span>Xác nhận tạo mới</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
