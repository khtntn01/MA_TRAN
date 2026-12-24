import React, { useState } from 'react';
import { FullTraditionalExamDossier, TraditionalTopicInput, TraditionalMatrixItem } from '../../types/traditionalExam';
import { TextbookReferenceData } from '../../types';
import { TextbookReferenceUpload } from '../TextbookReferenceUpload';
import { compactTextbookForStorage } from '../../utils/textbookExtractor';
import {
  autoSyncQuestionCodes,
  normalizeAndSyncTraditionalMatrix,
  syncConfiguredTopicsFromMatrixItems,
} from '../../utils/traditionalCalculations';
import { inferKnowledgeUnitsForTopic, generateTraditionalGDPTObjectives, parseUserCustomObjectives } from '../../utils/gdpt2018';
import { safeApiCall } from '../../utils/apiHelper';
import { Sparkles, X, Loader2, BookOpen, Plus, Trash2, CheckCircle2, AlertCircle, RefreshCw, FileText } from 'lucide-react';

interface TraditionalNewMatrixModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSuccess: (dossier: FullTraditionalExamDossier) => void;
  initialDepartmentName?: string;
  initialSchoolName?: string;
  initialSubject?: string;
  initialGrade?: string;
}

import { COMMON_SUBJECTS, COMMON_GRADES, COMMON_DURATIONS, COMMON_ACADEMIC_YEARS, DEFAULT_ACADEMIC_YEAR, COMMON_EXAM_TITLES } from '../../utils/examPresets';


export const TraditionalNewMatrixModal: React.FC<TraditionalNewMatrixModalProps> = ({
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
  const [topics, setTopics] = useState<TraditionalTopicInput[]>([
    { id: 't_1', topicName: 'Chủ đề 1: Nhập tên chủ đề thứ nhất', unitName: '', allocatedScore: 4.0 },
    { id: 't_2', topicName: 'Chủ đề 2: Nhập tên chủ đề thứ hai', unitName: '', allocatedScore: 3.0 },
    { id: 't_3', topicName: 'Chủ đề 3: Nhập tên chủ đề thứ ba', unitName: '', allocatedScore: 3.0 },
  ]);
  const [additionalNotes, setAdditionalNotes] = useState('');
  const [textbookData, setTextbookData] = useState<TextbookReferenceData | undefined>(undefined);
  const [loading, setLoading] = useState(false);
  const [loadingStatus, setLoadingStatus] = useState<string>('');
  const [error, setError] = useState<string | null>(null);

  if (!isOpen) return null;

  const calculatedMCCount = pointPerMC > 0 ? Math.round(multipleChoiceScore / pointPerMC) : 28;
  const ratioTotal = ratioRecognition + ratioComprehension + ratioApplication + ratioAdvancedApplication;
  const topicsTotalScore = Number(topics.reduce((sum, t) => sum + (Number(t.allocatedScore) || 0), 0).toFixed(2));
  const isScoreMatched = Math.abs(topicsTotalScore - totalScore) < 0.05;

  const handleMCScoreChange = (score: number) => {
    setMultipleChoiceScore(score);
    const newEssay = Number((totalScore - score).toFixed(2));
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
    if (topics.length <= 1) {
      alert('Đề kiểm tra cần ít nhất 1 chủ đề nội dung kiến thức.');
      return;
    }
    setTopics(topics.filter((t) => t.id !== id));
  };

  const handleUpdateTopic = (id: string, field: keyof TraditionalTopicInput, val: any) => {
    setTopics(
      topics.map((t) => {
        if (t.id !== id) return t;
        return { ...t, [field]: val };
      })
    );
  };


  // 1. Tạo ma trận trống với các chủ đề mới nhập (nếu để trống đơn vị kiến thức thì tự động phân tích và thêm đơn vị kiến thức phù hợp)
  const handleCreateBlankMatrix = () => {
    if (topics.length === 0) {
      alert('Vui lòng nhập ít nhất một chủ đề kiến thức.');
      return;
    }

    const items: TraditionalMatrixItem[] = [];
    topics.forEach((top, idx) => {
      const topicIndex = idx + 1;
      const safeUnitStr = (top.unitName || '').trim();
      const unitList = safeUnitStr.length > 0
        ? safeUnitStr.split('\n').filter((u) => u.trim().length > 0)
        : inferKnowledgeUnitsForTopic(top.topicName, subject, grade);

      const userObjRaw = (top.learningObjectives || '').trim();
      unitList.forEach((uName, uIdx) => {
        const cleanUnitName = uName.trim();
        const defaultObj = generateTraditionalGDPTObjectives(cleanUnitName, top.topicName, subject, grade);
        items.push({
          id: `item_${topicIndex}_${uIdx + 1}_${Date.now()}`,
          topicIndex,
          topicName: top.topicName,
          unitCode: `${topicIndex}.${uIdx + 1}`,
          unitName: cleanUnitName,
          recognition: { tn: 0, tl: 0 },
          comprehension: { tn: 0, tl: 0 },
          application: { tn: 0, tl: 0 },
          advanced: { tn: 0, tl: 0 },
          rowScore: 0,
          customObjectivesRaw: userObjRaw || undefined,
          userProvidedObjectives: Boolean(userObjRaw) || undefined,
          learningObjectives:
            (userObjRaw
              ? parseUserCustomObjectives(userObjRaw, cleanUnitName, defaultObj, top.topicName, subject, grade)
              : defaultObj) || defaultObj,
        });
      });
    });

    const syncedItems = autoSyncQuestionCodes(items, subject, grade);
    const syncedTopics = syncConfiguredTopicsFromMatrixItems(topics, syncedItems, pointPerMC);

    const newDossier: FullTraditionalExamDossier = {
      titleInfo: {
        departmentName,
        schoolName,
        examTitle: examType,
        subject,
        grade,
        academicYear: academicYear || DEFAULT_ACADEMIC_YEAR,
        durationMinutes: duration,
        examTiming: examType,
        examFormat: `Kết hợp trắc nghiệm (${multipleChoiceScore}đ) và tự luận (${essayScore}đ)`,
      },
      scoreConfig: {
        totalScore,
        multipleChoiceScore,
        multipleChoiceCount: calculatedMCCount,
        pointPerMC,
        essayScore,
        essayCount,
        ratioRecognition,
        ratioComprehension,
        ratioApplication,
        ratioAdvancedApplication,
        ratioMultipleChoice: Math.round((multipleChoiceScore / totalScore) * 100),
        ratioEssay: Math.round((essayScore / totalScore) * 100),
        configuredTopics: syncedTopics,
        textbookData: compactTextbookForStorage(textbookData),
      },
      items: syncedItems,
      examPaper: {
        title: examType,
        departmentHeader: departmentName,
        schoolHeader: schoolName,
        subjectTitle: `${subject.toUpperCase()} – LỚP ${grade}`,
        academicYear: academicYear || DEFAULT_ACADEMIC_YEAR,
        durationMinutes: duration,
        multipleChoicePartTitle: `I. PHẦN TRẮC NGHIỆM (${multipleChoiceScore.toLocaleString('vi-VN')} điểm, gồm ${calculatedMCCount} câu, mỗi câu ${pointPerMC.toLocaleString('vi-VN')} điểm)`,
        multipleChoiceQuestions: [],
        essayPartTitle: `II. PHẦN TỰ LUẬN (${essayScore.toLocaleString('vi-VN')} điểm, gồm ${essayCount} câu)`,
        essayQuestions: [],
      },
    };

    onSuccess(newDossier);
    onClose();
  };

  // 2. AI tự động phân tích đơn vị kiến thức chuẩn GDPT 2018 và sinh ma trận / đề thi
  const handleAIGenerate = async (onlyMatrixAndSpec: boolean = true) => {
    if (ratioTotal !== 100) {
      setError(`Tổng tỉ lệ 4 mức độ phải bằng 100% (Hiện tại là ${ratioTotal}%). Vui lòng điều chỉnh lại.`);
      return;
    }

    if (!isScoreMatched) {
      setError(
        `Tổng điểm các chủ đề (${topicsTotalScore}đ) chưa bằng Tổng điểm bài kiểm tra (${totalScore}đ). Hệ thống tuyệt đối giữ nguyên số điểm chủ đề thầy/cô đã nhập — vui lòng điều chỉnh cho khớp trước khi tạo.`
      );
      return;
    }

    setLoading(true);
    setLoadingStatus(
      onlyMatrixAndSpec
        ? 'AI đang phân tích GDPT 2018 & xây dựng Ma trận & Bản đặc tả...'
        : 'AI đang phân tích GDPT 2018 & tạo trọn gói Ma trận, Bản đặc tả & Đề thi...'
    );
    setError(null);

    try {
      const apiRes = await safeApiCall('/api/generate-traditional-exam', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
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
        }),
      }, {
        onStatusUpdate: (msg) => setLoadingStatus(msg),
      });

      if (!apiRes.ok || !apiRes.data) {
        throw new Error(apiRes.error || 'Có lỗi xảy ra khi tạo ma trận và đề kiểm tra bằng AI. Vui lòng thử lại.');
      }

      const result = apiRes.data;

      if (result.data) {
        const mergedScoreConfig = {
          ...result.data.scoreConfig,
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
          result.data.items || [],
          mergedScoreConfig,
          subject,
          grade
        );
        const syncedTopics = syncConfiguredTopicsFromMatrixItems(topics, normalizedItems, pointPerMC);

        const finalDossier: FullTraditionalExamDossier = {
          ...result.data,
          items: normalizedItems,
          titleInfo: {
            ...result.data.titleInfo,
            academicYear: academicYear || result.data.titleInfo?.academicYear || DEFAULT_ACADEMIC_YEAR,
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
          examPaper: result.data.examPaper ? {
            ...result.data.examPaper,
            academicYear: academicYear || result.data.examPaper?.academicYear || DEFAULT_ACADEMIC_YEAR,
            title: examType,
            departmentHeader: departmentName,
            schoolHeader: schoolName,
            subjectTitle: `${subject.toUpperCase()} – LỚP ${grade}`,
            durationMinutes: duration,
          } : result.data.examPaper,
        };
        onSuccess(finalDossier);
        onClose();
      } else {
        throw new Error('Dữ liệu trả về từ máy chủ không hợp lệ. Vui lòng bấm Thử lại.');
      }
    } catch (err: any) {
      console.error('Error generating traditional exam pack:', err);
      setError(err.message || 'Lỗi kết nối tới hệ thống AI. Vui lòng thử lại.');
    } finally {
      setLoading(false);
      setLoadingStatus('');
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs overflow-y-auto">
      <div className="bg-white rounded-2xl shadow-2xl max-w-4xl w-full max-h-[92vh] flex flex-col overflow-hidden border border-slate-200 animate-in fade-in zoom-in-95 duration-150">
        {/* Header */}
        <div className="p-5 bg-gradient-to-r from-emerald-700 via-teal-700 to-emerald-800 text-white flex items-center justify-between shrink-0">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-white/15 flex items-center justify-center backdrop-blur-md">
              <Plus className="w-6 h-6 text-amber-300" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h3 className="text-base font-bold text-white tracking-wide">
                  TẠO MA TRẬN MỚI (NHẬP CHỦ ĐỀ MỚI HOÀN TOÀN)
                </h3>
                <span className="px-2 py-0.5 rounded-full text-2xs font-extrabold bg-amber-400 text-slate-900 uppercase">
                  MẪU TN - TL
                </span>
              </div>
              <p className="text-xs text-emerald-100 mt-0.5">
                Nhập các chủ đề mới hoàn toàn. Đơn vị kiến thức để trống thì AI sẽ tự phân tích chuẩn CT GDPT 2018.
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            disabled={loading}
            className="p-1.5 rounded-xl hover:bg-white/20 transition-colors text-white/80 hover:text-white cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Modal Body */}
        <div className="p-6 overflow-y-auto space-y-6 text-xs text-slate-700 flex-1">
          {error && (
            <div className="p-3.5 bg-red-50 border border-red-200 text-red-700 rounded-xl flex items-start justify-between gap-3 animate-in fade-in">
              <div className="flex items-start gap-2.5">
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-red-600" />
                <div>
                  <p className="font-bold text-xs">Lỗi kết nối / thiết lập:</p>
                  <p className="text-2xs mt-0.5 text-slate-700">{error}</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => handleAIGenerate(true)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-red-600 hover:bg-red-700 text-white text-xs font-bold rounded-lg shrink-0 cursor-pointer transition-colors shadow-2xs"
              >
                <span>Thử lại ngay</span>
              </button>
            </div>
          )}


          {/* Section 1: General Exam Details */}
          <div className="space-y-3">
            <h4 className="font-bold text-slate-800 text-xs uppercase tracking-wide flex items-center gap-1.5 border-b border-slate-200 pb-1.5">
              <BookOpen className="w-3.5 h-3.5 text-emerald-600" />
              <span>1. Thông tin chung về đề kiểm tra</span>
            </h4>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label className="block text-2xs font-semibold text-slate-600 mb-1">
                  Đơn vị cấp trên:
                </label>
                <input
                  type="text"
                  value={departmentName}
                  onChange={(e) => setDepartmentName(e.target.value)}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-emerald-500 font-medium"
                />
              </div>

              <div>
                <label className="block text-2xs font-semibold text-slate-600 mb-1">
                  Trường THCS / THPT:
                </label>
                <input
                  type="text"
                  value={schoolName}
                  onChange={(e) => setSchoolName(e.target.value)}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-emerald-500 font-medium"
                />
              </div>

              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="text-2xs font-semibold text-slate-600">
                    Tên bài kiểm tra:
                  </label>
                  <select
                    value={COMMON_EXAM_TITLES.includes(examType) ? examType : ''}
                    onChange={(e) => e.target.value && setExamType(e.target.value)}
                    className="text-[10px] text-emerald-700 bg-emerald-50 border border-emerald-200 rounded px-1 py-0.5 font-bold cursor-pointer"
                  >
                    <option value="">Chọn nhanh</option>
                    {COMMON_EXAM_TITLES.map((t) => (
                      <option key={t} value={t}>{t}</option>
                    ))}
                  </select>
                </div>
                <input
                  type="text"
                  list="trad-modal-exam-type-presets"
                  value={examType}
                  onChange={(e) => setExamType(e.target.value)}
                  className="w-full px-3 py-1.5 border border-slate-300 rounded-lg focus:ring-2 focus:ring-emerald-500 font-medium"
                />
                <datalist id="trad-modal-exam-type-presets">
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
                          ? 'bg-emerald-600 text-white border-emerald-600'
                          : 'bg-slate-50 text-slate-600 border-slate-200 hover:bg-emerald-50'
                      }`}
                    >
                      {t}
                    </button>
                  ))}
                </div>
              </div>

              {/* Môn học */}
              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="text-2xs font-semibold text-slate-600">
                    Môn học:
                  </label>
                  <select
                    value={COMMON_SUBJECTS.includes(subject) ? subject : ''}
                    onChange={(e) => e.target.value && setSubject(e.target.value)}
                    className="text-[10px] text-blue-700 bg-blue-50 border border-blue-200 rounded px-1 py-0.5 font-bold cursor-pointer"
                  >
                    <option value="">Chọn nhanh</option>
                    {COMMON_SUBJECTS.map((s) => (
                      <option key={s} value={s}>{s}</option>
                    ))}
                  </select>
                </div>
                <div className="space-y-1">
                  <input
                    type="text"
                    list="trad-modal-subject-list"
                    value={subject}
                    onChange={(e) => setSubject(e.target.value)}
                    placeholder="Môn học"
                    className="w-full px-3 py-1.5 border border-slate-300 rounded-lg focus:ring-2 focus:ring-emerald-500 font-bold"
                  />
                  <datalist id="trad-modal-subject-list">
                    {COMMON_SUBJECTS.map((s) => (
                      <option key={s} value={s} />
                    ))}
                  </datalist>
                </div>
              </div>


              {/* Khối lớp */}
              <div>
                <label className="block text-2xs font-semibold text-slate-600 mb-1">
                  Khối lớp:
                </label>
                <div className="flex gap-1">
                  <input
                    type="text"
                    value={grade}
                    onChange={(e) => setGrade(e.target.value)}
                    className="w-12 px-2 py-1.5 border border-slate-300 rounded-lg focus:ring-2 focus:ring-emerald-500 font-bold text-center"
                  />
                  <div className="flex flex-wrap gap-0.5 flex-1">
                    {COMMON_GRADES.map((g) => (
                      <button
                        key={g}
                        type="button"
                        onClick={() => setGrade(g)}
                        className={`px-1.5 py-0.5 rounded text-[10px] font-bold border transition-colors cursor-pointer ${
                          grade === g
                            ? 'bg-emerald-600 text-white border-emerald-600'
                            : 'bg-slate-50 text-slate-600 border-slate-200 hover:bg-slate-100'
                        }`}
                      >
                        {g}
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              {/* Năm học */}
              <div>
                <label className="block text-2xs font-semibold text-slate-600 mb-1">
                  Năm học:
                </label>
                <input
                  type="text"
                  value={academicYear}
                  onChange={(e) => setAcademicYear(e.target.value)}
                  placeholder="2026 - 2027"
                  className="w-full px-2.5 py-1.5 border border-slate-300 rounded-lg focus:ring-2 focus:ring-emerald-500 font-bold text-center"
                />
              </div>

              {/* Thời gian làm bài */}
              <div>
                <label className="block text-2xs font-semibold text-slate-600 mb-1">
                  Thời gian làm bài:
                </label>
                <div className="space-y-1">
                  <div className="flex items-center gap-1">
                    <input
                      type="number"
                      min="15"
                      max="180"
                      value={duration}
                      onChange={(e) => setDuration(parseInt(e.target.value) || 90)}
                      className="w-full px-2.5 py-1.5 border border-slate-300 rounded-lg focus:ring-2 focus:ring-emerald-500 font-bold text-center"
                    />
                    <span className="font-semibold text-slate-500 text-xs">phút</span>
                  </div>
                  <div className="flex flex-wrap gap-1">
                    {COMMON_DURATIONS.map((d) => (
                      <button
                        key={d}
                        type="button"
                        onClick={() => setDuration(d)}
                        className={`px-1 py-0.5 rounded text-[10px] font-bold border transition-colors cursor-pointer ${
                          duration === d
                            ? 'bg-emerald-600 text-white border-emerald-600'
                            : 'bg-slate-50 text-slate-600 border-slate-200 hover:bg-slate-100'
                        }`}
                      >
                        {d}p
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            </div>
          </div>

          {/* Section 2: Score Configuration */}
          <div className="space-y-3">
            <h4 className="font-bold text-slate-800 text-xs uppercase tracking-wide flex items-center gap-1.5 border-b border-slate-200 pb-1.5">
              <span className="w-3.5 h-3.5 rounded-full bg-emerald-600 text-white flex items-center justify-center text-2xs font-bold">2</span>
              <span>2. Cấu hình điểm số &amp; Tỉ lệ 4 mức độ nhận thức</span>
            </h4>

            {/* Score Distribution */}
            <div className="grid grid-cols-2 sm:grid-cols-5 gap-3 p-3 bg-blue-50/50 rounded-xl border border-blue-200">
              <div>
                <label className="block text-2xs font-bold text-slate-700 mb-1">Tổng điểm:</label>
                <input
                  type="number"
                  step="0.5"
                  value={totalScore}
                  onChange={(e) => {
                    const t = parseFloat(e.target.value) || 10.0;
                    setTotalScore(t);
                    setEssayScore(Math.max(0, Number((t - multipleChoiceScore).toFixed(2))));
                  }}
                  className="w-full px-2.5 py-1.5 bg-white border border-slate-300 rounded-lg font-bold text-center"
                />
              </div>

              <div>
                <label className="block text-2xs font-bold text-blue-800 mb-1">Điểm Trắc nghiệm:</label>
                <input
                  type="number"
                  step="0.25"
                  value={multipleChoiceScore}
                  onChange={(e) => handleMCScoreChange(parseFloat(e.target.value) || 0)}
                  className="w-full px-2.5 py-1.5 bg-white border border-blue-300 rounded-lg font-bold text-blue-700 text-center"
                />
              </div>

              <div>
                <label className="block text-2xs font-bold text-blue-800 mb-1">Điểm 1 câu TN:</label>
                <input
                  type="number"
                  step="0.05"
                  value={pointPerMC}
                  onChange={(e) => setPointPerMC(parseFloat(e.target.value) || 0.25)}
                  className="w-full px-2.5 py-1.5 bg-white border border-blue-300 rounded-lg font-bold text-blue-700 text-center"
                />
              </div>

              <div>
                <label className="block text-2xs font-bold text-amber-800 mb-1">Điểm Tự luận:</label>
                <input
                  type="number"
                  step="0.25"
                  value={essayScore}
                  onChange={(e) => {
                    const es = parseFloat(e.target.value) || 0;
                    setEssayScore(es);
                    setMultipleChoiceScore(Math.max(0, Number((totalScore - es).toFixed(2))));
                  }}
                  className="w-full px-2.5 py-1.5 bg-white border border-amber-300 rounded-lg font-bold text-amber-700 text-center"
                />
              </div>

              <div>
                <label className="block text-2xs font-bold text-amber-800 mb-1">Số câu TL dự kiến:</label>
                <input
                  type="number"
                  min="1"
                  max="10"
                  value={essayCount}
                  onChange={(e) => setEssayCount(parseInt(e.target.value) || 3)}
                  className="w-full px-2.5 py-1.5 bg-white border border-amber-300 rounded-lg font-bold text-amber-700 text-center"
                />
              </div>
            </div>

            {/* Cognitive Level Percentages */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 p-3 bg-slate-50 rounded-xl border border-slate-200">
              <div>
                <div className="flex justify-between items-center mb-1">
                  <label className="text-2xs font-bold text-blue-900">% Nhận biết:</label>
                  <span className="text-2xs font-extrabold text-blue-700">{ratioRecognition}%</span>
                </div>
                <input
                  type="number"
                  value={ratioRecognition}
                  onChange={(e) => setRatioRecognition(parseInt(e.target.value) || 0)}
                  className="w-full px-2 py-1 bg-white border border-slate-300 rounded font-bold text-center"
                />
              </div>

              <div>
                <div className="flex justify-between items-center mb-1">
                  <label className="text-2xs font-bold text-indigo-900">% Thông hiểu:</label>
                  <span className="text-2xs font-extrabold text-indigo-700">{ratioComprehension}%</span>
                </div>
                <input
                  type="number"
                  value={ratioComprehension}
                  onChange={(e) => setRatioComprehension(parseInt(e.target.value) || 0)}
                  className="w-full px-2 py-1 bg-white border border-slate-300 rounded font-bold text-center"
                />
              </div>

              <div>
                <div className="flex justify-between items-center mb-1">
                  <label className="text-2xs font-bold text-amber-900">% Vận dụng:</label>
                  <span className="text-2xs font-extrabold text-amber-700">{ratioApplication}%</span>
                </div>
                <input
                  type="number"
                  value={ratioApplication}
                  onChange={(e) => setRatioApplication(parseInt(e.target.value) || 0)}
                  className="w-full px-2 py-1 bg-white border border-slate-300 rounded font-bold text-center"
                />
              </div>

              <div>
                <div className="flex justify-between items-center mb-1">
                  <label className="text-2xs font-bold text-red-900">% Vận dụng cao:</label>
                  <span className="text-2xs font-extrabold text-red-700">{ratioAdvancedApplication}%</span>
                </div>
                <input
                  type="number"
                  value={ratioAdvancedApplication}
                  onChange={(e) => setRatioAdvancedApplication(parseInt(e.target.value) || 0)}
                  className="w-full px-2 py-1 bg-white border border-slate-300 rounded font-bold text-center"
                />
              </div>
            </div>

            {ratioTotal !== 100 && (
              <p className="text-2xs font-bold text-red-600">
                ⚠️ Tổng tỉ lệ 4 mức độ hiện tại là {ratioTotal}%. Vui lòng điều chỉnh để tròn 100%.
              </p>
            )}
          </div>

          {/* Section 3: DANH SÁCH CHỦ ĐỀ / NỘI DUNG KIẾN THỨC MỚI HOÀN TOÀN */}
          <div className="space-y-3">
            <div className="flex items-center justify-between border-b border-slate-200 pb-1.5 flex-wrap gap-2">
              <h4 className="font-bold text-slate-800 text-xs uppercase tracking-wide flex items-center gap-1.5">
                <span className="w-3.5 h-3.5 rounded-full bg-emerald-600 text-white flex items-center justify-center text-2xs font-bold">3</span>
                <span>3. Danh sách Chủ đề &amp; Đơn vị kiến thức mới hoàn toàn</span>
              </h4>

              <div className="flex items-center gap-2">
                <span className={`text-2xs font-bold px-2 py-0.5 rounded-full ${
                  isScoreMatched ? 'bg-emerald-100 text-emerald-800 border border-emerald-300' : 'bg-amber-100 text-amber-800 border border-amber-300'
                }`}>
                  Tổng điểm các chủ đề: {topicsTotalScore.toLocaleString('vi-VN')} / {totalScore.toLocaleString('vi-VN')}đ
                </span>
                <button
                  type="button"
                  onClick={handleAddTopic}
                  className="inline-flex items-center gap-1 px-2.5 py-1 text-2xs font-bold bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg shadow-2xs transition-colors cursor-pointer"
                >
                  <Plus className="w-3 h-3" />
                  <span>Thêm chủ đề</span>
                </button>
              </div>
            </div>

            <p className="text-2xs text-slate-500 italic">
              * Ghi chú quan trọng: Phần <strong>Đơn vị kiến thức</strong> quý thầy/cô có thể tự gõ chi tiết HOẶC để trống để AI tự động phân tích và đưa vào các đơn vị kiến thức chuẩn theo Chương trình GDPT 2018 của Bộ Giáo dục.
            </p>

            <div className="space-y-3">
              {topics.map((t, idx) => (
                <div key={t.id} className="p-3 bg-slate-50 rounded-xl border border-slate-200 space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-extrabold text-emerald-800 text-xs">
                      Chủ đề {idx + 1}
                    </span>
                    <button
                      type="button"
                      onClick={() => handleRemoveTopic(t.id)}
                      className="p-1 text-slate-400 hover:text-red-600 hover:bg-red-50 rounded transition-colors cursor-pointer"
                      title="Xóa chủ đề này"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-12 gap-2">
                    <div className="sm:col-span-8">
                      <label className="block text-2xs font-bold text-slate-600 mb-0.5">
                        Tên Chủ đề / Nội dung kiến thức:
                      </label>
                      <input
                        type="text"
                        value={t.topicName}
                        onChange={(e) => handleUpdateTopic(t.id, 'topicName', e.target.value)}
                        placeholder="VD: Chủ đề 1: Phản ứng hóa học..."
                        className="w-full px-2.5 py-1.5 bg-white border border-slate-300 rounded-lg font-bold text-slate-800 focus:ring-1 focus:ring-emerald-500"
                      />
                    </div>

                    <div className="sm:col-span-4">
                      <label className="block text-2xs font-bold text-slate-600 mb-0.5">
                        Điểm phân bổ cho chủ đề:
                      </label>
                      <div className="flex items-center gap-1.5">
                        <input
                          type="number"
                          step="0.25"
                          min="0.5"
                          max="10"
                          value={t.allocatedScore}
                          onChange={(e) => handleUpdateTopic(t.id, 'allocatedScore', parseFloat(e.target.value) || 0)}
                          className="w-full px-2 py-1.5 bg-white border border-slate-300 rounded-lg font-extrabold text-emerald-700 text-center focus:ring-1 focus:ring-emerald-500"
                        />
                        <span className="font-bold text-slate-500">điểm</span>
                      </div>
                    </div>

                    <div className="sm:col-span-12">
                      <label className="block text-2xs font-semibold text-slate-600 mb-0.5">
                        Đơn vị kiến thức (tùy chọn, để trống AI sẽ tự điền theo CT GDPT 2018):
                      </label>
                      <textarea
                        rows={2}
                        value={t.unitName}
                        onChange={(e) => handleUpdateTopic(t.id, 'unitName', e.target.value)}
                        placeholder="Để trống nếu muốn AI tự phân tích chuẩn CT GDPT 2018. Hoặc gõ các bài cách nhau bằng dấu xuống dòng..."
                        className="w-full px-2.5 py-1.5 bg-white border border-slate-300 rounded-lg text-xs font-medium focus:ring-1 focus:ring-emerald-500"
                      />
                    </div>

                    <div className="sm:col-span-12">
                      <div className="flex items-center justify-between mb-0.5">
                        <label className="text-2xs font-semibold text-slate-600">
                          Yêu cầu cần đạt của chủ đề (không bắt buộc phải nhập):
                        </label>
                        <span className="text-[10px] font-medium text-indigo-600 italic">
                          Không bắt buộc phải nhập
                        </span>
                      </div>
                      <textarea
                        rows={2}
                        value={t.learningObjectives || ''}
                        onChange={(e) => handleUpdateTopic(t.id, 'learningObjectives', e.target.value)}
                        placeholder="Nhập yêu cầu cần đạt riêng cho chủ đề này (không bắt buộc). Nếu nhập, hệ thống sẽ tạo Ma trận & Bản đặc tả dựa trên nội dung thầy/cô nhập..."
                        className="w-full px-2.5 py-1.5 bg-white border border-slate-300 rounded-lg text-xs font-medium focus:ring-1 focus:ring-emerald-500 placeholder:italic placeholder:text-slate-400"
                      />
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </div>

          <TextbookReferenceUpload
            value={textbookData}
            onChange={setTextbookData}
            subject={subject}
            grade={grade}
            compact
          />
        </div>

        {/* Modal Footer with 2 Action Choices */}
        <div className="p-4 bg-slate-100 border-t border-slate-200 flex flex-col sm:flex-row items-center justify-between gap-3 shrink-0">
          <button
            type="button"
            onClick={onClose}
            disabled={loading}
            className="w-full sm:w-auto px-4 py-2 border border-slate-300 text-slate-700 hover:bg-slate-200 rounded-xl font-semibold transition-colors cursor-pointer"
          >
            Hủy bỏ
          </button>

          <div className="w-full sm:w-auto flex flex-col sm:flex-row items-center gap-2">
            {/* Lựa chọn 1: Tạo khung ma trận trống để tự nhập */}
            <button
              type="button"
              onClick={handleCreateBlankMatrix}
              disabled={loading}
              className="w-full sm:w-auto inline-flex items-center justify-center gap-1.5 px-3.5 py-2.5 bg-white hover:bg-slate-50 text-slate-800 border border-slate-300 font-bold rounded-xl shadow-2xs transition-colors cursor-pointer text-xs"
              title="Tạo khung bảng ma trận với các chủ đề này (ô số câu để trống để tự điền)"
            >
              <FileText className="w-4 h-4 text-blue-600" />
              <span>Tạo Khung Trống</span>
            </button>

            {/* Lựa chọn 2: Tạo Ma Trận & Bản Đặc Tả (Bước 1) */}
            <button
              type="button"
              onClick={() => handleAIGenerate(true)}
              disabled={loading}
              className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-5 py-2.5 bg-gradient-to-r from-emerald-600 via-teal-600 to-emerald-700 hover:from-emerald-700 hover:to-teal-800 text-white font-extrabold rounded-xl shadow-md transition-all cursor-pointer text-xs disabled:opacity-50 ring-2 ring-emerald-400/40"
              title="Bước 1: AI tự động phân tích GDPT 2018 và xây dựng Ma trận & Bản đặc tả"
            >
              {loading ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin text-amber-300" />
                  <span>{loadingStatus || 'Đang tạo Ma trận & Bản đặc tả...'}</span>
                </>
              ) : (
                <>
                  <Sparkles className="w-4 h-4 text-amber-300" />
                  <span>✨ Tạo Ma Trận &amp; Bản Đặc Tả</span>
                </>
              )}
            </button>

            {/* Lựa chọn 3: Tạo trọn gói cả đề thi & HDC */}
            <button
              type="button"
              onClick={() => handleAIGenerate(false)}
              disabled={loading}
              className="w-full sm:w-auto inline-flex items-center justify-center gap-1.5 px-3.5 py-2.5 bg-slate-100 hover:bg-slate-200 text-slate-800 border border-slate-300 font-bold rounded-xl transition-colors cursor-pointer text-xs disabled:opacity-50"
              title="Tạo trọn gói cả Ma trận, Bản đặc tả, Đề thi và Hướng dẫn chấm"
            >
              <span>Tạo Trọn Gói</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
