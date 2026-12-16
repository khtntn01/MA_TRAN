import React from 'react';
import { CalculatedTotals, FullExamPlan } from '../types';
import { CheckCircle2, AlertCircle, Sparkles } from 'lucide-react';

interface ScoreSummaryBarProps {
  plan: FullExamPlan;
  totals: CalculatedTotals;
  onAutoRebalance?: () => void;
}

export const ScoreSummaryBar: React.FC<ScoreSummaryBarProps> = ({
  plan,
  totals,
}) => {
  const isTargetRatioValid =
    Math.abs(totals.ratioByLevel.recognition - plan.scoreSettings.ratioRecognition) <= 5 &&
    Math.abs(totals.ratioByLevel.comprehension - plan.scoreSettings.ratioComprehension) <= 5 &&
    Math.abs(totals.ratioByLevel.application - plan.scoreSettings.ratioApplication) <= 5;

  return (
    <div className="bg-white rounded-xl border border-slate-200 p-4 shadow-xs mb-6">
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        {/* Total Questions & Points */}
        <div className="flex items-center gap-6 border-b lg:border-b-0 lg:border-r border-slate-200 pb-3 lg:pb-0 lg:pr-6">
          <div>
            <div className="text-xs font-semibold text-slate-500 uppercase tracking-wider">Tổng số câu</div>
            <div className="text-2xl font-black text-slate-900 flex items-baseline gap-1">
              <span>{totals.grandTotalQuestions}</span>
              <span className="text-xs font-normal text-slate-500">câu</span>
            </div>
            <div className="text-xs text-slate-500">
              TNKQ: {totals.mcTotal + totals.tfQuestions + totals.saTotal} câu | TL: {totals.esTotal} câu
            </div>
          </div>

          <div className="h-8 w-px bg-slate-200"></div>

          <div>
            <div className="text-xs font-semibold text-slate-500 uppercase tracking-wider">Tổng thang điểm</div>
            <div className="text-2xl font-black text-blue-700 flex items-baseline gap-1">
              <span>{totals.pointsByFormat.total.toFixed(1).replace('.', ',')}</span>
              <span className="text-xs font-normal text-slate-500">/ 10,0 đ</span>
            </div>
            <div className="text-xs text-slate-500">
              100% toàn bài
            </div>
          </div>
        </div>

        {/* Breakdown by Format (CV 7991 Standard) */}
        <div className="flex-1 grid grid-cols-2 sm:grid-cols-4 gap-2.5">
          {/* Multiple Choice */}
          <div className="p-2.5 rounded-lg bg-blue-50/70 border border-blue-100">
            <div className="flex justify-between items-center text-xs text-blue-800">
              <span className="font-semibold">Nhiều lựa chọn</span>
              <span className="font-bold">{totals.ratioByFormat.multipleChoice}%</span>
            </div>
            <div className="mt-1 text-sm font-bold text-blue-950">
              {totals.pointsByFormat.multipleChoice.toFixed(1).replace('.', ',')} đ
            </div>
            <div className="text-[11px] text-blue-700">{totals.mcTotal} câu (4 chọn 1)</div>
          </div>

          {/* True / False */}
          <div className="p-2.5 rounded-lg bg-indigo-50/70 border border-indigo-100">
            <div className="flex justify-between items-center text-xs text-indigo-800">
              <span className="font-semibold">Đúng – Sai</span>
              <span className="font-bold">{totals.ratioByFormat.trueFalse}%</span>
            </div>
            <div className="mt-1 text-sm font-bold text-indigo-950">
              {totals.pointsByFormat.trueFalse.toFixed(1).replace('.', ',')} đ
            </div>
            <div className="text-[11px] text-indigo-700">{totals.tfQuestions} câu ({totals.tfSubQuestions} ý a,b,c,d)</div>
          </div>

          {/* Short Answer */}
          <div className="p-2.5 rounded-lg bg-purple-50/70 border border-purple-100">
            <div className="flex justify-between items-center text-xs text-purple-800">
              <span className="font-semibold">Trả lời ngắn</span>
              <span className="font-bold">{totals.ratioByFormat.shortAnswer}%</span>
            </div>
            <div className="mt-1 text-sm font-bold text-purple-950">
              {totals.pointsByFormat.shortAnswer.toFixed(1).replace('.', ',')} đ
            </div>
            <div className="text-[11px] text-purple-700">{totals.saTotal} câu trả lời ngắn</div>
          </div>

          {/* Essay */}
          <div className="p-2.5 rounded-lg bg-emerald-50/70 border border-emerald-100">
            <div className="flex justify-between items-center text-xs text-emerald-800">
              <span className="font-semibold">Tự luận</span>
              <span className="font-bold">{totals.ratioByFormat.essay}%</span>
            </div>
            <div className="mt-1 text-sm font-bold text-emerald-950">
              {totals.pointsByFormat.essay.toFixed(1).replace('.', ',')} đ
            </div>
            <div className="text-[11px] text-emerald-700">{totals.esTotal} câu tự luận</div>
          </div>
        </div>

        {/* Cognitive Levels Ratio (40:30:30) */}
        <div className="border-t lg:border-t-0 lg:border-l border-slate-200 pt-3 lg:pt-0 lg:pl-6 min-w-[210px]">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-600">Tỉ lệ mức độ đánh giá:</span>
            {isTargetRatioValid ? (
              <span className="inline-flex items-center gap-1 text-[11px] text-emerald-600 font-medium">
                <CheckCircle2 className="w-3.5 h-3.5" /> Chuẩn 4:3:3
              </span>
            ) : (
              <span className="inline-flex items-center gap-1 text-[11px] text-amber-600 font-medium">
                <AlertCircle className="w-3.5 h-3.5" /> Chênh lệch nhẹ
              </span>
            )}
          </div>

          <div className="mt-2 flex items-center gap-2 text-xs font-semibold">
            <span className="px-2 py-1 rounded bg-amber-50 text-amber-800 border border-amber-200">
              Biết: {totals.ratioByLevel.recognition}%
            </span>
            <span className="px-2 py-1 rounded bg-sky-50 text-sky-800 border border-sky-200">
              Hiểu: {totals.ratioByLevel.comprehension}%
            </span>
            <span className="px-2 py-1 rounded bg-rose-50 text-rose-800 border border-rose-200">
              Vận dụng: {totals.ratioByLevel.application}%
            </span>
          </div>

          <div className="mt-1.5 w-full bg-slate-100 rounded-full h-2 flex overflow-hidden">
            <div
              className="bg-amber-400 h-2"
              style={{ width: `${totals.ratioByLevel.recognition}%` }}
              title={`Nhận biết: ${totals.ratioByLevel.recognition}%`}
            ></div>
            <div
              className="bg-sky-500 h-2"
              style={{ width: `${totals.ratioByLevel.comprehension}%` }}
              title={`Thông hiểu: ${totals.ratioByLevel.comprehension}%`}
            ></div>
            <div
              className="bg-rose-500 h-2"
              style={{ width: `${totals.ratioByLevel.application}%` }}
              title={`Vận dụng: ${totals.ratioByLevel.application}%`}
            ></div>
          </div>
        </div>
      </div>
    </div>
  );
};
