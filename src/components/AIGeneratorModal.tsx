import React, { useState } from 'react';
import { Sparkles, X, Loader2, Check, AlertCircle, BookCheck } from 'lucide-react';
import { FullExamPlan, TextbookReferenceData } from '../types';
import { safeApiCall } from '../utils/apiHelper';
import { TextbookReferenceUpload } from './TextbookReferenceUpload';
import { compactTextbookForStorage } from '../utils/textbookExtractor';

interface AIGeneratorModalProps {
  isOpen: boolean;
  onClose: () => void;
  onGenerated: (newPlan: FullExamPlan) => void;
}

import { COMMON_SUBJECTS, COMMON_GRADES, COMMON_DURATIONS, COMMON_ACADEMIC_YEARS, DEFAULT_ACADEMIC_YEAR, COMMON_EXAM_TITLES } from '../utils/examPresets';

export const AIGeneratorModal: React.FC<AIGeneratorModalProps> = ({
  isOpen,
  onClose,
  onGenerated,
}) => {
  const [subject, setSubject] = useState('Toán');
  const [grade, setGrade] = useState('12');
  const [examType, setExamType] = useState('KIỂM TRA GIỮA HỌC KÌ I');
  const [duration, setDuration] = useState('90');
  const [academicYear, setAcademicYear] = useState(DEFAULT_ACADEMIC_YEAR);
  const [schoolName, setSchoolName] = useState('TRƯỜNG THPT CHUẨN');
  const [departmentName, setDepartmentName] = useState('SỞ GIÁO DỤC VÀ ĐÀO TẠO');

  const [topicsInput, setTopicsInput] = useState('');
  const [distributionPreference, setDistributionPreference] = useState('standard_7991');
  const [additionalRequirements, setAdditionalRequirements] = useState('');
  const [textbookData, setTextbookData] = useState<TextbookReferenceData | undefined>(undefined);

  const [isLoading, setIsLoading] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  if (!isOpen) return null;

  const handleGenerate = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsLoading(true);
    setErrorMessage(null);

    let prefDesc = 'Chuẩn CV 7991 (Nhiều lựa chọn 3.0đ, Đúng-Sai 2.0đ, Trả lời ngắn 2.0đ, Tự luận 3.0đ; Tỉ lệ Biết 40%, Hiểu 30%, Vận dụng 30%)';
    if (distributionPreference === 'literature') {
      prefDesc = 'Đặc thù môn Ngữ văn: Phần Đọc hiểu kết hợp Nhiều lựa chọn 4.0đ, Tự luận 6.0đ; Tỉ lệ Biết 40%, Hiểu 30%, Vận dụng 30%';
    } else if (distributionPreference === 'no_short_answer') {
      prefDesc = 'Môn không dùng câu trả lời ngắn: Chuyển điểm sang Đúng-Sai: Nhiều lựa chọn 3.0đ, Đúng-Sai 4.0đ, Tự luận 3.0đ';
    }

    try {
      const apiRes = await safeApiCall('/api/generate-matrix', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          subject,
          grade,
          examType,
          duration: parseInt(duration) || 90,
          schoolName,
          departmentName,
          topics: topicsInput ? topicsInput.split('\n').map((s) => s.trim()).filter(Boolean) : null,
          distributionPreference: prefDesc,
          additionalRequirements,
          textbookData,
        }),
      });

      if (!apiRes.ok || !apiRes.data) {
        throw new Error(apiRes.error || 'Không thể tạo ma trận. Vui lòng bấm Thử lại.');
      }

      const json = apiRes.data;
      if (!json.success || !json.data) {
        throw new Error(json.error || 'Không thể tạo ma trận. Vui lòng kiểm tra lại.');
      }

      const generatedData = json.data;
      // Ensure notes and default score settings exist
      const newPlan: FullExamPlan = {
        titleInfo: {
          departmentName: departmentName || 'SỞ GIÁO DỤC VÀ ĐÀO TẠO',
          schoolName: schoolName || 'TRƯỜNG THPT',
          examTitle: examType.toUpperCase(),
          subject: subject.toUpperCase(),
          grade,
          academicYear: academicYear || '2026 - 2027',
          durationMinutes: parseInt(duration) || 90,
        },
        scoreSettings: {
          multipleChoiceScore: generatedData.scoreSettings?.multipleChoiceScore ?? 3.0,
          trueFalseScore: generatedData.scoreSettings?.trueFalseScore ?? 2.0,
          shortAnswerScore: generatedData.scoreSettings?.shortAnswerScore ?? 2.0,
          essayScore: generatedData.scoreSettings?.essayScore ?? 3.0,
          totalScore: 10.0,
          ratioRecognition: 40,
          ratioComprehension: 30,
          ratioApplication: 30,
          textbookData: compactTextbookForStorage(textbookData) || textbookData,
        },
        items: generatedData.items.map((item: any, idx: number) => ({
          id: item.id || `gen_${idx}_${Date.now()}`,
          topicName: item.topicName || `Chủ đề ${idx + 1}`,
          unitName: item.unitName || `Bài học ${idx + 1}`,
          learningObjectives: {
            recognition: item.learningObjectives?.recognition || '',
            comprehension: item.learningObjectives?.comprehension || '',
            application: item.learningObjectives?.application || '',
          },
          multipleChoice: {
            recognition: item.multipleChoice?.recognition || 0,
            comprehension: item.multipleChoice?.comprehension || 0,
            application: item.multipleChoice?.application || 0,
            note: item.multipleChoice?.note || '',
          },
          trueFalse: {
            recognition: item.trueFalse?.recognition || 0,
            comprehension: item.trueFalse?.comprehension || 0,
            application: item.trueFalse?.application || 0,
            note: item.trueFalse?.note || '',
          },
          shortAnswer: {
            recognition: item.shortAnswer?.recognition || 0,
            comprehension: item.shortAnswer?.comprehension || 0,
            application: item.shortAnswer?.application || 0,
            note: item.shortAnswer?.note || '',
          },
          essay: {
            recognition: item.essay?.recognition || 0,
            comprehension: item.essay?.comprehension || 0,
            application: item.essay?.application || 0,
            note: item.essay?.note || '',
          },
        })),
        notes: generatedData.notes || [
          '² Mỗi câu hỏi bao gồm 4 ý nhỏ, mỗi ý học sinh phải chọn đúng hoặc sai.',
          '³ Đối với môn học không sử dụng dạng này thì chuyển toàn bộ số điểm cho dạng “Đúng – Sai” hoặc Tự luận.',
          '⁴ Có ở trong một số ô của ma trận, thể hiện số câu hỏi hoặc câu hỏi số bao nhiêu.',
          '⁵ Lựa chọn sao cho được khoảng 3,0 điểm, tương ứng với tỉ lệ khoảng 30%; tương tự như thế đối với các dạng khác.',
          '⁶ Có ở trong một số ô của bản đặc tả, ghi tắt tên của năng lực (đã được quy định trong chương trình môn học).',
        ],
      };

      onGenerated(newPlan);
      onClose();
    } catch (err: any) {
      console.error(err);
      setErrorMessage(err.message || 'Lỗi khi kết nối với AI. Vui lòng thử lại.');
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs overflow-y-auto">
      <div className="bg-white rounded-2xl shadow-xl border border-slate-200 w-full max-w-2xl my-8 overflow-hidden">
        {/* Modal Header */}
        <div className="px-6 py-4 bg-gradient-to-r from-indigo-700 via-blue-700 to-blue-800 text-white flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div className="p-2 rounded-xl bg-white/10 backdrop-blur-sm">
              <Sparkles className="w-5 h-5 text-amber-300" />
            </div>
            <div>
              <h3 className="text-base font-bold">AI Tạo Ma Trận & Bản Đặc Tả (CV 7991)</h3>
              <p className="text-xs text-blue-100">
                Tự động xây dựng đầy đủ cấu trúc đề kiểm tra và chuẩn Yêu cầu cần đạt GDPT 2018
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            disabled={isLoading}
            className="p-1 text-white/80 hover:text-white hover:bg-white/10 rounded-lg transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Modal Body */}
        <form onSubmit={handleGenerate} className="p-6 space-y-4 text-xs">
          {errorMessage && (
            <div className="p-3 bg-red-50 border border-red-200 rounded-xl text-red-700 flex items-start gap-2 text-xs">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <div>{errorMessage}</div>
            </div>
          )}

          {/* Quick Subject & Grade Selectors */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <div className="flex items-center justify-between mb-1">
                <label className="font-semibold text-slate-700">Môn học</label>
                <select
                  value={COMMON_SUBJECTS.includes(subject) ? subject : ''}
                  onChange={(e) => {
                    if (e.target.value) {
                      setSubject(e.target.value);
                      if (e.target.value === 'Ngữ văn') {
                        setDistributionPreference('literature');
                      } else {
                        setDistributionPreference('standard_7991');
                      }
                    }
                  }}
                  className="text-[10px] text-indigo-700 bg-indigo-50 border border-indigo-200 rounded px-1.5 py-0.5 font-bold cursor-pointer"
                >
                  <option value="">Chọn nhanh</option>
                  {COMMON_SUBJECTS.map((s) => (
                    <option key={s} value={s}>{s}</option>
                  ))}
                </select>
              </div>
              <input
                type="text"
                list="ai-modal-subject-list"
                value={subject}
                onChange={(e) => {
                  setSubject(e.target.value);
                  if (e.target.value === 'Ngữ văn') {
                    setDistributionPreference('literature');
                  } else {
                    setDistributionPreference('standard_7991');
                  }
                }}
                className="w-full px-3 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-indigo-500 focus:outline-hidden font-medium"
                placeholder="Nhập hoặc chọn môn học"
              />
              <datalist id="ai-modal-subject-list">
                {COMMON_SUBJECTS.map((s) => (
                  <option key={s} value={s} />
                ))}
              </datalist>
            </div>

            <div>
              <div className="flex items-center justify-between mb-1">
                <label className="font-semibold text-slate-700">Khối lớp</label>
                <span className="text-[10px] text-slate-400">Chọn hoặc nhập</span>
              </div>
              <input
                type="text"
                list="ai-modal-grade-list"
                value={grade}
                onChange={(e) => setGrade(e.target.value)}
                className="w-full px-3 py-1.5 border border-slate-300 rounded-lg focus:ring-2 focus:ring-indigo-500 focus:outline-hidden font-bold text-center mb-1.5"
                placeholder="12"
              />
              <datalist id="ai-modal-grade-list">
                {COMMON_GRADES.map((g) => (
                  <option key={g} value={g} />
                ))}
              </datalist>
              <div className="grid grid-cols-7 gap-1">
                {COMMON_GRADES.map((g) => (
                  <button
                    key={g}
                    type="button"
                    onClick={() => setGrade(g)}
                    className={`py-1 rounded-lg font-bold text-center border transition-all text-2xs cursor-pointer ${
                      grade === g
                        ? 'bg-indigo-600 text-white border-indigo-600 shadow-xs'
                        : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
                    }`}
                  >
                    L{g}
                  </button>
                ))}
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div>
              <label className="block font-semibold text-slate-700 mb-1">Kì kiểm tra</label>
              <select
                value={examType}
                onChange={(e) => setExamType(e.target.value)}
                className="w-full px-3 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-indigo-500 focus:outline-hidden font-medium"
              >
                {COMMON_EXAM_TITLES.map((title) => (
                  <option key={title} value={title}>
                    {title}
                  </option>
                ))}
              </select>
            </div>


            <div>
              <div className="flex items-center justify-between mb-1">
                <label className="font-semibold text-slate-700">Năm học</label>
                <span className="text-[10px] text-emerald-700 font-bold bg-emerald-50 px-1 rounded">2026-2027</span>
              </div>
              <input
                type="text"
                list="ai-modal-year-list"
                value={academicYear}
                onChange={(e) => setAcademicYear(e.target.value)}
                className="w-full px-3 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-indigo-500 focus:outline-hidden text-center font-medium"
                placeholder="2026 - 2027"
              />
              <datalist id="ai-modal-year-list">
                {COMMON_ACADEMIC_YEARS.map((y) => (
                  <option key={y} value={y} />
                ))}
              </datalist>
            </div>

            <div>
              <div className="flex items-center justify-between mb-1">
                <label className="font-semibold text-slate-700">Thời gian (phút)</label>
                <span className="text-[10px] text-slate-400">15-180p</span>
              </div>
              <input
                type="number"
                min="15"
                max="180"
                value={duration}
                onChange={(e) => setDuration(e.target.value)}
                className="w-full px-3 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-indigo-500 focus:outline-hidden text-center font-bold"
                placeholder="90"
              />
              <div className="flex flex-wrap gap-1 mt-1 justify-center">
                {COMMON_DURATIONS.map((d) => (
                  <button
                    key={d}
                    type="button"
                    onClick={() => setDuration(String(d))}
                    className={`px-1.5 py-0.5 rounded text-[10px] font-bold border transition-colors cursor-pointer ${
                      Number(duration) === d
                        ? 'bg-indigo-600 text-white border-indigo-600'
                        : 'bg-slate-50 text-slate-600 border-slate-200 hover:bg-slate-100'
                    }`}
                  >
                    {d}p
                  </button>
                ))}
              </div>
            </div>
          </div>

          {/* School & Dept */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block font-semibold text-slate-700 mb-1">Tên Trường (hiển thị trên đề)</label>
              <input
                type="text"
                value={schoolName}
                onChange={(e) => setSchoolName(e.target.value)}
                placeholder="VD: TRƯỜNG THPT CHUYÊN..."
                className="w-full px-3 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-indigo-500 focus:outline-hidden"
              />
            </div>
            <div>
              <label className="block font-semibold text-slate-700 mb-1">Sở Giáo Dục & Đào Tạo</label>
              <input
                type="text"
                value={departmentName}
                onChange={(e) => setDepartmentName(e.target.value)}
                placeholder="VD: SỞ GIÁO DỤC VÀ ĐÀO TẠO..."
                className="w-full px-3 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-indigo-500 focus:outline-hidden"
              />
            </div>
          </div>

          {/* Point Distribution Preference */}
          <div>
            <label className="block font-semibold text-slate-700 mb-1">Cấu hình thang điểm phân phối</label>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
              <label
                className={`p-2.5 rounded-xl border cursor-pointer flex flex-col justify-between transition-all ${
                  distributionPreference === 'standard_7991'
                    ? 'border-indigo-600 bg-indigo-50/50 text-indigo-950 ring-1 ring-indigo-600'
                    : 'border-slate-200 bg-slate-50/50 hover:bg-slate-100 text-slate-700'
                }`}
              >
                <div className="flex items-center justify-between mb-1">
                  <span className="font-bold">Chuẩn CV 7991</span>
                  <input
                    type="radio"
                    name="dist"
                    checked={distributionPreference === 'standard_7991'}
                    onChange={() => setDistributionPreference('standard_7991')}
                    className="text-indigo-600"
                  />
                </div>
                <div className="text-[11px] text-slate-500">
                  MC 3đ (30%) - TF 2đ (20%) - SA 2đ (20%) - TL 3đ (30%)
                </div>
              </label>

              <label
                className={`p-2.5 rounded-xl border cursor-pointer flex flex-col justify-between transition-all ${
                  distributionPreference === 'literature'
                    ? 'border-indigo-600 bg-indigo-50/50 text-indigo-950 ring-1 ring-indigo-600'
                    : 'border-slate-200 bg-slate-50/50 hover:bg-slate-100 text-slate-700'
                }`}
              >
                <div className="flex items-center justify-between mb-1">
                  <span className="font-bold">Đặc thù Ngữ văn</span>
                  <input
                    type="radio"
                    name="dist"
                    checked={distributionPreference === 'literature'}
                    onChange={() => setDistributionPreference('literature')}
                    className="text-indigo-600"
                  />
                </div>
                <div className="text-[11px] text-slate-500">
                  Đọc hiểu TNKQ 4.0đ (40%) - Tự luận 6.0đ (60%)
                </div>
              </label>

              <label
                className={`p-2.5 rounded-xl border cursor-pointer flex flex-col justify-between transition-all ${
                  distributionPreference === 'no_short_answer'
                    ? 'border-indigo-600 bg-indigo-50/50 text-indigo-950 ring-1 ring-indigo-600'
                    : 'border-slate-200 bg-slate-50/50 hover:bg-slate-100 text-slate-700'
                }`}
              >
                <div className="flex items-center justify-between mb-1">
                  <span className="font-bold">Không dùng TL ngắn</span>
                  <input
                    type="radio"
                    name="dist"
                    checked={distributionPreference === 'no_short_answer'}
                    onChange={() => setDistributionPreference('no_short_answer')}
                    className="text-indigo-600"
                  />
                </div>
                <div className="text-[11px] text-slate-500">
                  Nhiều lựa chọn 3đ - Đúng/Sai 4đ - Tự luận 3đ
                </div>
              </label>
            </div>
          </div>

          {/* Topics / Outline Input */}
          <div>
            <div className="flex items-center justify-between mb-1">
              <label className="font-semibold text-slate-700">
                Các bài học / Chủ đề trọng tâm (Mỗi dòng một bài/chương)
              </label>
              <span className="text-[11px] text-slate-500 italic">Để trống nếu muốn AI tự chọn chuẩn SGK GDPT 2018</span>
            </div>
            <textarea
              rows={3}
              value={topicsInput}
              onChange={(e) => setTopicsInput(e.target.value)}
              placeholder="VD:&#10;Chương 1: Ứng dụng đạo hàm khảo sát đồ thị hàm số&#10;Chương 2: Tọa độ vectơ trong không gian&#10;Chương 3: Các số đặc trưng đo độ phân tán..."
              className="w-full px-3 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-indigo-500 focus:outline-hidden font-mono text-[11px]"
            />
          </div>

          {/* Additional Requirements */}
          <div>
            <label className="block font-semibold text-slate-700 mb-1">Ghi chú hoặc yêu cầu chuyên môn bổ sung (nếu có)</label>
            <input
              type="text"
              value={additionalRequirements}
              onChange={(e) => setAdditionalRequirements(e.target.value)}
              placeholder="VD: Chú trọng câu hỏi liên hệ thực tế, bám sát bộ sách Kết nối tri thức..."
              className="w-full px-3 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-indigo-500 focus:outline-hidden"
            />
          </div>

          {/* Dữ liệu Sách giáo khoa tham khảo */}
          <TextbookReferenceUpload
            value={textbookData}
            onChange={setTextbookData}
            subject={subject}
            grade={grade}
            compact
          />

          {/* Submit Button */}
          <div className="pt-3 border-t border-slate-100 flex items-center justify-end gap-3">
            <button
              type="button"
              onClick={onClose}
              disabled={isLoading}
              className="px-4 py-2 text-slate-600 hover:bg-slate-100 font-medium rounded-lg transition-colors"
            >
              Hủy
            </button>
            <button
              type="submit"
              disabled={isLoading}
              className="inline-flex items-center gap-2 px-5 py-2.5 text-white font-semibold bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 rounded-xl shadow-sm transition-all"
            >
              {isLoading ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin text-white" />
                  <span>AI đang phân tích & xây dựng ma trận...</span>
                </>
              ) : (
                <>
                  <Sparkles className="w-4 h-4 text-amber-300" />
                  <span>Sinh Ma Trận & Bản Đặc Tả Bằng AI</span>
                </>
              )}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
