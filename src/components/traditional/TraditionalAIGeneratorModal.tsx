import React, { useState } from 'react';
import { FullTraditionalExamDossier, TraditionalTopicInput } from '../../types/traditionalExam';
import { TextbookReferenceData } from '../../types';
import { TextbookReferenceUpload } from '../TextbookReferenceUpload';
import { compactTextbookForStorage } from '../../utils/textbookExtractor';
import { safeApiCall } from '../../utils/apiHelper';
import {
  normalizeAndSyncTraditionalMatrix,
  syncConfiguredTopicsFromMatrixItems,
} from '../../utils/traditionalCalculations';
import { Sparkles, X, Loader2, BookOpen, Plus, Trash2, CheckCircle2, AlertCircle, RefreshCw } from 'lucide-react';

interface TraditionalAIGeneratorModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSuccess: (dossier: FullTraditionalExamDossier) => void;
  initialDepartmentName?: string;
  initialSchoolName?: string;
  initialSubject?: string;
  initialGrade?: string;
}

import { COMMON_SUBJECTS, COMMON_EXAM_TITLES, COMMON_ACADEMIC_YEARS, DEFAULT_ACADEMIC_YEAR } from '../../utils/examPresets';


const DEFAULT_SAMPLE_TOPICS: TraditionalTopicInput[] = [
  {
    id: 't_1',
    topicName: 'Phương pháp và kỹ năng học tập môn KHTN (5 tiết)',
    unitName: '', // Để trống để AI tự phân tích
    allocatedScore: 1.5,
  },
  {
    id: 't_2',
    topicName: 'Nguyên tử - Bảng tuần hoàn các nguyên tố hóa học (15 tiết)',
    unitName: '', // Để trống để AI tự phân tích
    allocatedScore: 4.5,
  },
  {
    id: 't_3',
    topicName: 'Phân tử - Liên kết hóa học (13 tiết)',
    unitName: '', // Để trống để AI tự phân tích
    allocatedScore: 4.0,
  },
];

export const TraditionalAIGeneratorModal: React.FC<TraditionalAIGeneratorModalProps> = ({
  isOpen,
  onClose,
  onSuccess,
  initialDepartmentName = 'UBND PHƯỜNG BÁCH QUANG',
  initialSchoolName = 'TRƯỜNG TH&THCS BÁCH QUANG',
  initialSubject = 'Khoa học tự nhiên',
  initialGrade = '7',
}) => {
  // General Information
  const [departmentName, setDepartmentName] = useState(initialDepartmentName);
  const [schoolName, setSchoolName] = useState(initialSchoolName);
  const [subject, setSubject] = useState(initialSubject);
  const [grade, setGrade] = useState(initialGrade);
  const [academicYear, setAcademicYear] = useState(DEFAULT_ACADEMIC_YEAR);
  const [examType, setExamType] = useState('ĐỀ KIỂM TRA GIỮA HỌC KỲ I');
  const [duration, setDuration] = useState(90);

  // Score Configuration
  const [totalScore, setTotalScore] = useState<number>(10.0);
  const [multipleChoiceScore, setMultipleChoiceScore] = useState<number>(7.0);
  const [pointPerMC, setPointPerMC] = useState<number>(0.25);
  const [essayScore, setEssayScore] = useState<number>(3.0);
  const [essayCount, setEssayCount] = useState<number>(3);

  // Cognitive Level Percentages
  const [ratioRecognition, setRatioRecognition] = useState<number>(40);
  const [ratioComprehension, setRatioComprehension] = useState<number>(30);
  const [ratioApplication, setRatioApplication] = useState<number>(20);
  const [ratioAdvancedApplication, setRatioAdvancedApplication] = useState<number>(10);

  // Topics with Allocated Scores
  const [topics, setTopics] = useState<TraditionalTopicInput[]>(DEFAULT_SAMPLE_TOPICS);
  const [additionalNotes, setAdditionalNotes] = useState('');
  const [textbookData, setTextbookData] = useState<TextbookReferenceData | undefined>(undefined);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!isOpen) return null;

  // Calculated multiple choice question count
  const calculatedMCCount = pointPerMC > 0 ? Math.round(multipleChoiceScore / pointPerMC) : 28;
  const ratioTotal = ratioRecognition + ratioComprehension + ratioApplication + ratioAdvancedApplication;
  const topicsTotalScore = Number(topics.reduce((sum, t) => sum + (Number(t.allocatedScore) || 0), 0).toFixed(2));
  const isScoreMatched = Math.abs(topicsTotalScore - totalScore) < 0.05;

  const handleMCScoreChange = (score: number) => {
    setMultipleChoiceScore(score);
    const newEssay = Number((totalScore - score).toFixed(2));
    setEssayScore(Math.max(0, newEssay));
  };

  const handleTotalScoreChange = (total: number) => {
    setTotalScore(total);
    const newEssay = Number((total - multipleChoiceScore).toFixed(2));
    setEssayScore(Math.max(0, newEssay));
  };

  const handleAddTopic = () => {
    const nextIdx = topics.length + 1;
    setTopics([
      ...topics,
      {
        id: 't_' + Date.now(),
        topicName: `Chủ đề ${nextIdx}`,
        unitName: '',
        allocatedScore: 2.0,
      },
    ]);
  };

  const handleRemoveTopic = (id: string) => {
    setTopics(topics.filter((t) => t.id !== id));
  };

  const handleUpdateTopic = (id: string, field: keyof TraditionalTopicInput, val: any) => {
    setTopics(
      topics.map((t) => (t.id === id ? { ...t, [field]: val } : t))
    );
  };

  const handleLoadSampleTopics = () => {
    setTopics(JSON.parse(JSON.stringify(DEFAULT_SAMPLE_TOPICS)));
    setTotalScore(10.0);
    setMultipleChoiceScore(7.0);
    setPointPerMC(0.25);
    setEssayScore(3.0);
    setEssayCount(3);
    setRatioRecognition(40);
    setRatioComprehension(30);
    setRatioApplication(20);
    setRatioAdvancedApplication(10);
  };

  const handleGenerate = async (onlyMatrixAndSpec: boolean = true) => {
    setLoading(true);
    setError(null);

    if (topics.length === 0) {
      setError('Vui lòng thêm ít nhất 1 chủ đề kiến thức.');
      setLoading(false);
      return;
    }

    if (!isScoreMatched) {
      setError(
        `Tổng điểm các chủ đề (${topicsTotalScore}đ) chưa bằng Tổng điểm bài kiểm tra (${totalScore}đ). Hệ thống tuyệt đối giữ nguyên điểm chủ đề thầy/cô đã nhập — vui lòng chỉnh cho khớp.`
      );
      setLoading(false);
      return;
    }

    try {
      const payload = {
        subject,
        grade,
        academicYear,
        examType,
        duration,
        schoolName,
        departmentName,
        totalScore,
        multipleChoiceScore,
        pointPerMC,
        mcCount: calculatedMCCount,
        essayScore,
        essayCount,
        ratioRecognition,
        ratioComprehension,
        ratioApplication,
        ratioAdvancedApplication,
        configuredTopics: topics,
        additionalNotes,
        onlyMatrixAndSpec,
        textbookData,
      };

      const apiRes = await safeApiCall('/api/generate-traditional-exam', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });

      if (!apiRes.ok || !apiRes.data) {
        throw new Error(apiRes.error || 'Có lỗi khi AI xử lý đề thi. Vui lòng bấm Thử lại.');
      }

      const data = apiRes.data;

      if (data.data) {
        const mergedScoreConfig = {
          ...data.data.scoreConfig,
          configuredTopics: topics,
          pointPerMC,
          multipleChoiceScore,
          multipleChoiceCount: calculatedMCCount,
          essayScore,
          essayCount,
          totalScore,
          ratioRecognition,
          ratioComprehension,
          ratioApplication,
          ratioAdvancedApplication,
          ratioMultipleChoice: Math.round((multipleChoiceScore / totalScore) * 100),
          ratioEssay: Math.round((essayScore / totalScore) * 100),
          textbookData: compactTextbookForStorage(textbookData) || textbookData,
        };
        const normalizedItems = normalizeAndSyncTraditionalMatrix(
          data.data.items || [],
          mergedScoreConfig,
          subject,
          grade
        );
        const syncedTopics = syncConfiguredTopicsFromMatrixItems(topics, normalizedItems, pointPerMC);

        const resultDossier: FullTraditionalExamDossier = {
          ...data.data,
          items: normalizedItems,
          titleInfo: {
            ...data.data.titleInfo,
            academicYear: academicYear || data.data.titleInfo?.academicYear || DEFAULT_ACADEMIC_YEAR,
            departmentName,
            schoolName,
            examTitle: examType,
            subject,
            grade,
            durationMinutes: duration,
          },
          scoreConfig: {
            ...mergedScoreConfig,
            configuredTopics: syncedTopics,
          },
          examPaper: data.data.examPaper ? {
            ...data.data.examPaper,
            academicYear: academicYear || data.data.examPaper?.academicYear || DEFAULT_ACADEMIC_YEAR,
            title: examType,
            departmentHeader: departmentName,
            schoolHeader: schoolName,
            subjectTitle: `${subject.toUpperCase()} – LỚP ${grade}`,
            durationMinutes: duration,
          } : data.data.examPaper,
        };
        onSuccess(resultDossier);
        onClose();
      } else {
        throw new Error('Dữ liệu trả về từ AI không đúng cấu trúc');
      }
    } catch (err: any) {
      console.error('Error generating traditional exam:', err);
      setError(err.message || 'Không thể kết nối đến máy chủ AI');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-4">
      <div className="bg-white rounded-2xl shadow-xl border border-slate-200 w-full max-w-3xl max-h-[94vh] flex flex-col overflow-hidden animate-in fade-in zoom-in-95 duration-150">
        {/* Header */}
        <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between bg-gradient-to-r from-emerald-700 via-teal-700 to-blue-800 text-white">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-lg bg-white/20 flex items-center justify-center">
              <Sparkles className="w-4 h-4 text-amber-300" />
            </div>
            <div>
              <h3 className="text-base font-bold">
                AI Thiết Kế Ma Trận, Bản Đặc Tả & Đề Thi (Mẫu TN - TL)
              </h3>
              <p className="text-xs text-emerald-100">
                Tự động phân chia điểm số theo chủ đề, tự phân tích đơn vị kiến thức CT GDPT 2018 và sinh đề khớp 100%
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            disabled={loading}
            className="p-1 text-white/80 hover:text-white rounded-lg hover:bg-white/10 transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Body */}
        <div className="p-6 overflow-y-auto space-y-5 text-xs">
          {error && (
            <div className="p-3 bg-red-50 border border-red-200 rounded-xl text-red-700 flex items-start gap-2">
              <AlertCircle className="w-4 h-4 text-red-600 shrink-0 mt-0.5" />
              <span>{error}</span>
            </div>
          )}

          {/* Section 1: Thông tin cơ bản */}
          <div className="bg-slate-50 p-3.5 rounded-xl border border-slate-200 space-y-3">
            <h4 className="font-bold text-slate-800 uppercase tracking-wide flex items-center justify-between">
              <span>1. Thông tin văn bản &amp; Kỳ kiểm tra</span>
              <button
                type="button"
                onClick={handleLoadSampleTopics}
                className="text-2xs font-semibold text-emerald-700 hover:text-emerald-800 hover:underline cursor-pointer"
              >
                ↻ Nạp mẫu KHTN 7 mặc định
              </button>
            </h4>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="font-semibold text-slate-700 block mb-1">
                  Đơn vị cấp trên:
                </label>
                <input
                  type="text"
                  value={departmentName}
                  onChange={(e) => setDepartmentName(e.target.value)}
                  placeholder="UBND PHƯỜNG BÁCH QUANG"
                  className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white focus:ring-1 focus:ring-blue-500 font-medium"
                />
              </div>

              <div>
                <label className="font-semibold text-slate-700 block mb-1">
                  Trường THCS / THPT:
                </label>
                <input
                  type="text"
                  value={schoolName}
                  onChange={(e) => setSchoolName(e.target.value)}
                  placeholder="TRƯỜNG TH&THCS BÁCH QUANG"
                  className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white focus:ring-1 focus:ring-blue-500 font-medium"
                />
              </div>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
              <div>
                <label className="font-semibold text-slate-700 block mb-1">Môn học:</label>
                <select
                  value={subject}
                  onChange={(e) => setSubject(e.target.value)}
                  className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white focus:ring-1 focus:ring-blue-500 font-medium"
                >
                  {COMMON_SUBJECTS.map((s) => (
                    <option key={s} value={s}>{s}</option>
                  ))}
                </select>
              </div>

              <div>
                <label className="font-semibold text-slate-700 block mb-1">Khối lớp:</label>
                <select
                  value={grade}
                  onChange={(e) => setGrade(e.target.value)}
                  className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white focus:ring-1 focus:ring-blue-500 font-medium"
                >
                  {['6', '7', '8', '9', '10', '11', '12'].map((g) => (
                    <option key={g} value={g}>Lớp {g}</option>
                  ))}
                </select>
              </div>

              <div>
                <label className="font-semibold text-slate-700 block mb-1">Năm học:</label>
                <select
                  value={academicYear}
                  onChange={(e) => setAcademicYear(e.target.value)}
                  className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white focus:ring-1 focus:ring-blue-500 font-medium"
                >
                  {COMMON_ACADEMIC_YEARS.map((y) => (
                    <option key={y} value={y}>{y}</option>
                  ))}
                </select>
              </div>

              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="font-semibold text-slate-700">Kỳ kiểm tra:</label>
                  <select
                    value={COMMON_EXAM_TITLES.includes(examType) ? examType : ''}
                    onChange={(e) => e.target.value && setExamType(e.target.value)}
                    className="text-[10px] text-blue-700 bg-blue-50 border border-blue-200 rounded px-1 py-0.5 font-bold cursor-pointer"
                  >
                    <option value="">Chọn nhanh</option>
                    {COMMON_EXAM_TITLES.map((t) => (
                      <option key={t} value={t}>{t}</option>
                    ))}
                  </select>
                </div>
                <input
                  type="text"
                  list="trad-ai-exam-type-presets"
                  value={examType}
                  onChange={(e) => setExamType(e.target.value)}
                  placeholder="KIỂM TRA GIỮA HỌC KÌ I"
                  className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white focus:ring-1 focus:ring-blue-500 font-medium"
                />
                <datalist id="trad-ai-exam-type-presets">
                  {COMMON_EXAM_TITLES.map((t) => (
                    <option key={t} value={t} />
                  ))}
                </datalist>
                <div className="flex flex-wrap gap-1 mt-1">
                  {COMMON_EXAM_TITLES.map((t) => (
                    <button
                      key={t}
                      type="button"
                      onClick={() => setExamType(t)}
                      className={`px-1.5 py-0.5 rounded text-[10px] font-bold border transition-colors cursor-pointer ${
                        examType === t
                          ? 'bg-blue-600 text-white border-blue-600'
                          : 'bg-slate-50 text-slate-600 border-slate-200 hover:bg-blue-50 hover:text-blue-700'
                      }`}
                    >
                      {t}
                    </button>
                  ))}
                </div>
              </div>


              <div>
                <label className="font-semibold text-slate-700 block mb-1">Thời gian (phút):</label>
                <select
                  value={duration}
                  onChange={(e) => setDuration(parseInt(e.target.value))}
                  className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white focus:ring-1 focus:ring-blue-500 font-medium"
                >
                  <option value={45}>45 phút</option>
                  <option value={60}>60 phút</option>
                  <option value={90}>90 phút (Mẫu KHTN 7)</option>
                </select>
              </div>
            </div>
          </div>

          {/* Section 2: Cấu hình Thang điểm & Tùy chọn điểm câu TN */}
          <div className="bg-slate-50 p-3.5 rounded-xl border border-slate-200 space-y-3">
            <h4 className="font-bold text-slate-800 uppercase tracking-wide">
              2. Cấu hình Thang điểm &amp; Số điểm 1 câu trắc nghiệm
            </h4>

            <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
              <div>
                <label className="font-semibold text-slate-700 block mb-1">
                  Tổng điểm toàn đề:
                </label>
                <input
                  type="number"
                  step="0.5"
                  min="1"
                  value={totalScore}
                  onChange={(e) => handleTotalScoreChange(parseFloat(e.target.value) || 10.0)}
                  className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white font-bold text-slate-800 text-center"
                />
              </div>

              <div>
                <label className="font-semibold text-blue-900 block mb-1">
                  Tổng điểm Trắc nghiệm:
                </label>
                <input
                  type="number"
                  step="0.25"
                  min="0"
                  max={totalScore}
                  value={multipleChoiceScore}
                  onChange={(e) => handleMCScoreChange(parseFloat(e.target.value) || 0)}
                  className="w-full px-2.5 py-1.5 rounded-lg border border-blue-300 bg-white font-bold text-blue-700 text-center"
                />
              </div>

              <div>
                <label className="font-semibold text-blue-900 block mb-1">
                  Điểm 1 câu đúng TN:
                </label>
                <input
                  type="number"
                  step="0.05"
                  min="0.1"
                  max="2"
                  value={pointPerMC}
                  onChange={(e) => setPointPerMC(parseFloat(e.target.value) || 0.25)}
                  className="w-full px-2.5 py-1.5 rounded-lg border border-blue-300 bg-white font-bold text-blue-700 text-center"
                />
              </div>

              <div>
                <label className="font-semibold text-slate-500 block mb-1">
                  Số câu TN (Tự tính):
                </label>
                <div className="px-2.5 py-1.5 rounded-lg bg-blue-100/50 border border-blue-200 text-blue-800 font-extrabold text-center">
                  {calculatedMCCount} câu
                </div>
              </div>

              <div>
                <label className="font-semibold text-amber-900 block mb-1">
                  Tổng điểm Tự luận:
                </label>
                <div className="px-2.5 py-1.5 rounded-lg bg-amber-100/50 border border-amber-200 text-amber-800 font-extrabold text-center">
                  {essayScore.toLocaleString('vi-VN')}đ ({essayCount} câu)
                </div>
              </div>
            </div>
          </div>

          {/* Section 3: Phần trăm các mức độ nhận thức */}
          <div className="bg-slate-50 p-3.5 rounded-xl border border-slate-200 space-y-3">
            <div className="flex items-center justify-between">
              <h4 className="font-bold text-slate-800 uppercase tracking-wide">
                3. Phần trăm các mức độ nhận thức (%)
              </h4>
              <span
                className={`px-2 py-0.5 rounded-full text-2xs font-extrabold ${
                  ratioTotal === 100
                    ? 'bg-emerald-100 text-emerald-800 border border-emerald-300'
                    : 'bg-red-100 text-red-700 border border-red-300'
                }`}
              >
                Tổng: {ratioTotal}% {ratioTotal === 100 ? '✓ Khớp chuẩn 100%' : '⚠️ Chưa tròn 100%'}
              </span>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-center">
              <div className="p-2.5 rounded-lg border border-blue-200 bg-blue-50/50">
                <span className="font-bold text-blue-900 block mb-1">Nhận biết</span>
                <div className="flex items-center justify-center gap-1">
                  <input
                    type="number"
                    min="0"
                    max="100"
                    value={ratioRecognition}
                    onChange={(e) => setRatioRecognition(parseInt(e.target.value) || 0)}
                    className="w-14 px-1 py-1 text-center font-bold bg-white border border-slate-300 rounded text-xs"
                  />
                  <span className="font-bold text-slate-600">%</span>
                </div>
              </div>

              <div className="p-2.5 rounded-lg border border-indigo-200 bg-indigo-50/50">
                <span className="font-bold text-indigo-900 block mb-1">Thông hiểu</span>
                <div className="flex items-center justify-center gap-1">
                  <input
                    type="number"
                    min="0"
                    max="100"
                    value={ratioComprehension}
                    onChange={(e) => setRatioComprehension(parseInt(e.target.value) || 0)}
                    className="w-14 px-1 py-1 text-center font-bold bg-white border border-slate-300 rounded text-xs"
                  />
                  <span className="font-bold text-slate-600">%</span>
                </div>
              </div>

              <div className="p-2.5 rounded-lg border border-amber-200 bg-amber-50/50">
                <span className="font-bold text-amber-900 block mb-1">Vận dụng</span>
                <div className="flex items-center justify-center gap-1">
                  <input
                    type="number"
                    min="0"
                    max="100"
                    value={ratioApplication}
                    onChange={(e) => setRatioApplication(parseInt(e.target.value) || 0)}
                    className="w-14 px-1 py-1 text-center font-bold bg-white border border-slate-300 rounded text-xs"
                  />
                  <span className="font-bold text-slate-600">%</span>
                </div>
              </div>

              <div className="p-2.5 rounded-lg border border-red-200 bg-red-50/50">
                <span className="font-bold text-red-900 block mb-1">Vận dụng cao</span>
                <div className="flex items-center justify-center gap-1">
                  <input
                    type="number"
                    min="0"
                    max="100"
                    value={ratioAdvancedApplication}
                    onChange={(e) => setRatioAdvancedApplication(parseInt(e.target.value) || 0)}
                    className="w-14 px-1 py-1 text-center font-bold bg-white border border-slate-300 rounded text-xs"
                  />
                  <span className="font-bold text-slate-600">%</span>
                </div>
              </div>
            </div>
          </div>

          {/* Section 4: Danh sách Chủ đề, Đơn vị kiến thức & Điểm tổng từng chủ đề */}
          <div className="bg-slate-50 p-3.5 rounded-xl border border-slate-200 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h4 className="font-bold text-slate-800 uppercase tracking-wide">
                  4. Nhập Tên Chủ Đề &amp; Điểm Tổng Từng Chủ Đề
                </h4>
                <p className="text-2xs text-slate-500 mt-0.5">
                  Phần đơn vị kiến thức để trống thì AI sẽ tự phân tích và đưa vào chuẩn CT GDPT 2018. AI sẽ tự động phân chia điểm số theo cấu hình bạn đã nhập.
                </p>
              </div>

              <div className="flex items-center gap-2">
                <span
                  className={`px-2 py-0.5 rounded text-2xs font-bold ${
                    isScoreMatched
                      ? 'bg-emerald-100 text-emerald-800'
                      : 'bg-amber-100 text-amber-800'
                  }`}
                >
                  Tổng điểm chủ đề: {topicsTotalScore.toLocaleString('vi-VN')} / {totalScore.toLocaleString('vi-VN')}đ
                </span>
                <button
                  type="button"
                  onClick={handleAddTopic}
                  className="inline-flex items-center gap-1 px-2.5 py-1 bg-blue-600 hover:bg-blue-700 text-white rounded-lg text-2xs font-bold transition-colors cursor-pointer"
                >
                  <Plus className="w-3 h-3" />
                  <span>Thêm chủ đề</span>
                </button>
              </div>
            </div>

            <div className="space-y-2.5">
              {topics.map((t, idx) => (
                <div
                  key={t.id}
                  className="bg-white p-3 rounded-lg border border-slate-200 shadow-2xs space-y-2"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-bold text-slate-800 text-xs">
                      Chủ đề {idx + 1}:
                    </span>
                    <div className="flex items-center gap-2">
                      <div className="flex items-center gap-1">
                        <label className="text-2xs font-semibold text-slate-600">Điểm tổng:</label>
                        <input
                          type="number"
                          step="0.25"
                          min="0.25"
                          value={t.allocatedScore}
                          onChange={(e) =>
                            handleUpdateTopic(t.id, 'allocatedScore', parseFloat(e.target.value) || 0)
                          }
                          className="w-16 px-1.5 py-0.5 border border-slate-300 rounded font-bold text-blue-700 text-center text-xs"
                        />
                        <span className="text-2xs text-slate-500 font-semibold">đ</span>
                      </div>
                      {topics.length > 1 && (
                        <button
                          type="button"
                          onClick={() => handleRemoveTopic(t.id)}
                          className="p-1 text-slate-400 hover:text-red-600 rounded transition-colors cursor-pointer"
                          title="Xóa chủ đề này"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    <div>
                      <input
                        type="text"
                        value={t.topicName}
                        onChange={(e) => handleUpdateTopic(t.id, 'topicName', e.target.value)}
                        placeholder="Tên chủ đề / Nội dung kiến thức (vd: Phương pháp và kĩ năng học tập...)"
                        className="w-full px-2.5 py-1.5 rounded border border-slate-300 text-xs font-semibold text-slate-800"
                      />
                    </div>
                    <div>
                      <input
                        type="text"
                        value={t.unitName || ''}
                        onChange={(e) => handleUpdateTopic(t.id, 'unitName', e.target.value)}
                        placeholder="Đơn vị kiến thức (Để trống để AI tự sinh chuẩn CT GDPT 2018)"
                        className="w-full px-2.5 py-1.5 rounded border border-slate-300 text-xs text-slate-600 italic focus:not-italic"
                      />
                    </div>
                  </div>
                  <div>
                    <textarea
                      rows={2}
                      value={t.learningObjectives || ''}
                      onChange={(e) => handleUpdateTopic(t.id, 'learningObjectives', e.target.value)}
                      placeholder="Yêu cầu cần đạt của chủ đề (không bắt buộc phải nhập). Nếu thầy/cô nhập tại đây, hệ thống sẽ tạo Ma trận & Bản đặc tả dựa trên nội dung đã nhập..."
                      className="w-full px-2.5 py-1.5 rounded border border-slate-300 text-xs text-slate-700 placeholder:italic placeholder:text-slate-400"
                    />
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Dữ liệu Sách giáo khoa tham khảo */}
          <TextbookReferenceUpload
            value={textbookData}
            onChange={setTextbookData}
            subject={subject}
            grade={grade}
            compact
          />

          {/* Section 5: Yêu cầu bổ sung */}
          <div>
            <label className="font-semibold text-slate-700 block mb-1">
              Yêu cầu bổ sung khác của giáo viên (tùy chọn):
            </label>
            <input
              type="text"
              value={additionalNotes}
              onChange={(e) => setAdditionalNotes(e.target.value)}
              placeholder="vd: Tăng cường các câu hỏi liên quan đến bảng tuần hoàn, thí nghiệm thực tế..."
              className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 focus:ring-1 focus:ring-blue-500"
            />
          </div>
        </div>

        {/* Footer */}
        <div className="px-6 py-3 border-t border-slate-200 bg-slate-50 flex items-center justify-between gap-3">
          <div className="text-2xs text-slate-500 flex items-center gap-1.5">
            <span className="w-2 h-2 rounded-full bg-emerald-500 inline-block animate-pulse"></span>
            <span>AI sẽ tự phân chia điểm &amp; sinh đề khớp chính xác với ma trận</span>
          </div>

          <div className="flex items-center gap-2">
            <button
              onClick={onClose}
              disabled={loading}
              className="px-4 py-2 rounded-lg text-slate-700 hover:bg-slate-200 text-xs font-semibold transition-colors cursor-pointer"
            >
              Hủy
            </button>
            <button
              onClick={() => handleGenerate(true)}
              disabled={loading}
              className="inline-flex items-center gap-2 px-5 py-2 bg-gradient-to-r from-emerald-600 via-teal-600 to-emerald-700 hover:from-emerald-700 hover:to-teal-800 text-white rounded-lg text-xs font-bold shadow-xs transition-all cursor-pointer disabled:opacity-50 ring-2 ring-emerald-400/40"
              title="Bước 1: Tạo Ma trận & Bản đặc tả"
            >
              {loading ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin text-amber-300" />
                  <span>Đang tạo Ma trận &amp; Đặc tả...</span>
                </>
              ) : (
                <>
                  <Sparkles className="w-4 h-4 text-amber-300" />
                  <span>✨ Tạo Ma Trận &amp; Bản Đặc Tả</span>
                </>
              )}
            </button>
            <button
              onClick={() => handleGenerate(false)}
              disabled={loading}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-slate-100 hover:bg-slate-200 text-slate-800 border border-slate-300 rounded-lg text-xs font-semibold transition-colors cursor-pointer disabled:opacity-50"
              title="Tạo trọn gói cả đề thi và hướng dẫn chấm"
            >
              <span>Tạo Trọn Gói</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
