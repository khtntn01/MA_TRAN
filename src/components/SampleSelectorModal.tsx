import React from 'react';
import { SAMPLE_EXAMS } from '../data/sampleExams';
import { FullExamPlan } from '../types';
import { BookOpen, Check, X } from 'lucide-react';

interface SampleSelectorModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSelectSample: (plan: FullExamPlan) => void;
}

export const SampleSelectorModal: React.FC<SampleSelectorModalProps> = ({
  isOpen,
  onClose,
  onSelectSample,
}) => {
  if (!isOpen) return null;

  const samples = [
    {
      key: 'toan12_hk1',
      title: 'Toán 12 — Kiểm tra Cuối Học kì 1 (90 phút)',
      desc: 'Ứng dụng đạo hàm, Tọa độ vectơ không gian, Thống kê số liệu ghép nhóm (Cấu trúc 3.0đ MC, 2.0đ TF, 2.0đ SA, 3.0đ TL chuẩn CV 7991)',
      tag: 'Chuẩn 100% CV 7991',
      tagColor: 'bg-blue-100 text-blue-800',
    },
    {
      key: 'vatli11_hk1',
      title: 'Vật lí 11 — Kiểm tra Cuối Học kì 1 (45 phút)',
      desc: 'Dao động cơ học, Sóng cơ, Giao thoa và sóng dừng (Đầy đủ TNKQ Nhiều lựa chọn, Đúng-Sai, Trả lời ngắn và Tự luận)',
      tag: 'Tự nhiên THPT',
      tagColor: 'bg-emerald-100 text-emerald-800',
    },
    {
      key: 'hoahoc10_gk1',
      title: 'Hóa học 10 — Kiểm tra Giữa Học kì 1 (45 phút)',
      desc: 'Cấu tạo nguyên tử, Hạt nhân và Cấu hình electron, Bảng tuần hoàn các nguyên tố hóa học',
      tag: 'Lớp 10 Mới',
      tagColor: 'bg-purple-100 text-purple-800',
    },
    {
      key: 'nguvan10_hk1',
      title: 'Ngữ văn 10 — Kiểm tra Định kì Cuối Học kì 1 (90 phút)',
      desc: 'Đặc thù môn Ngữ văn: Phần Đọc hiểu trắc nghiệm khách quan kết hợp Tự luận đọc hiểu và Viết bài văn nghị luận (4.0đ TN - 6.0đ TL)',
      tag: 'Môn Xã hội Đặc thù',
      tagColor: 'bg-amber-100 text-amber-800',
    },
  ];

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs overflow-y-auto">
      <div className="bg-white rounded-2xl shadow-xl border border-slate-200 w-full max-w-xl overflow-hidden">
        <div className="px-6 py-4 bg-slate-900 text-white flex items-center justify-between">
          <div className="flex items-center gap-2">
            <BookOpen className="w-5 h-5 text-blue-400" />
            <h3 className="text-base font-bold">Thư viện Ma Trận & Bản Đặc Tả Mẫu</h3>
          </div>
          <button
            onClick={onClose}
            className="p-1 text-slate-400 hover:text-white rounded-lg transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-6 space-y-3 text-xs">
          <p className="text-slate-600 mb-2">
            Chọn một đề mẫu chuẩn đã được thiết kế đầy đủ ma trận, câu hỏi và bản đặc tả chuẩn Công văn 7991/BGDĐT-GDTrH:
          </p>

          <div className="space-y-2.5">
            {samples.map((s) => (
              <div
                key={s.key}
                onClick={() => {
                  const p = SAMPLE_EXAMS[s.key];
                  if (p) {
                    onSelectSample(JSON.parse(JSON.stringify(p)));
                    onClose();
                  }
                }}
                className="p-3.5 rounded-xl border border-slate-200 hover:border-blue-500 hover:bg-blue-50/40 cursor-pointer transition-all group flex flex-col justify-between"
              >
                <div className="flex items-start justify-between gap-2 mb-1">
                  <span className="font-bold text-slate-900 group-hover:text-blue-700 text-sm">
                    {s.title}
                  </span>
                  <span className={`px-2 py-0.5 rounded text-[10px] font-bold shrink-0 ${s.tagColor}`}>
                    {s.tag}
                  </span>
                </div>
                <p className="text-slate-500 leading-relaxed text-xs">
                  {s.desc}
                </p>
              </div>
            ))}
          </div>

          <div className="pt-4 border-t border-slate-100 flex justify-end">
            <button
              onClick={onClose}
              className="px-4 py-2 text-slate-600 hover:bg-slate-100 font-medium rounded-lg transition-colors"
            >
              Đóng
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
