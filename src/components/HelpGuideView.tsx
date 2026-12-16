import React, { useState } from 'react';
import {
  HelpCircle,
  BookOpen,
  Sparkles,
  FileUp,
  Image as ImageIcon,
  FileSpreadsheet,
  Key,
  Monitor,
  Link2,
  Search,
  CheckCircle2,
  ArrowRight,
  Layers,
  ShieldCheck,
} from 'lucide-react';
import { AppMode } from '../types';

interface HelpGuideViewProps {
  onNavigateMode?: (mode: AppMode, hash: string) => void;
}

interface HelpSection {
  id: string;
  title: string;
  badge: string;
  icon: React.ReactNode;
  colorClass: string;
  targetMode?: { mode: AppMode; hash: string; label: string };
  summary: string;
  steps: string[];
  tips: string[];
}

export const HelpGuideView: React.FC<HelpGuideViewProps> = ({ onNavigateMode }) => {
  const [searchQuery, setSearchQuery] = useState('');
  const [activeCategory, setActiveCategory] = useState<string>('all');

  const sections: HelpSection[] = [
    {
      id: 'menu1',
      title: '1. Thiết kế Ma Trận & Bản Đặc Tả (CV 7991/BGDĐT)',
      badge: 'Công văn 7991',
      icon: <FileSpreadsheet className="w-5 h-5 text-blue-600" />,
      colorClass: 'border-blue-200 bg-blue-50/40',
      targetMode: { mode: 'matrix_plan', hash: '#ma-tran', label: 'Mở Menu 1 ngay' },
      summary:
        'Xây dựng Ma trận và Bản đặc tả đề kiểm tra định kì theo Công văn 7991/BGDĐT-GDTrH với 4 dạng thức câu hỏi: TNKQ Nhiều lựa chọn, Đúng – Sai (4 ý), Trả lời ngắn và Tự luận.',
      steps: [
        'Điền thông tin tiêu đề kỳ thi: Sở/Phòng (UBND), Tên trường, Môn học, Khối lớp, Thời gian làm bài, Năm học.',
        'Chọn "✨ Tạo Ma Trận & Đặc Tả Bằng AI" (hoặc thêm từng chủ đề thủ công / nạp từ file Excel, Word).',
        'Trong cửa sổ tạo AI: chọn Môn, Lớp, nhập danh sách Chủ đề, có thể chọn bộ SGK hoặc tải file/link Sách giáo khoa tham khảo.',
        'Kiểm tra và chỉnh sửa trực tiếp số câu hỏi, mức độ Nhận biết – Thông hiểu – Vận dụng hoặc nội dung Yêu cầu cần đạt trên bảng.',
        'Chuyển xuống phần "Biên soạn Đề kiểm tra từ Ma trận" để AI tạo nhiều mã đề (101, 102...) kèm đáp án và lời giải chi tiết.',
        'Bấm "Xuất Excel" hoặc "Xuất Word (.docx)" ở cuối trang để tải về Ma trận, Bản đặc tả và Đề kiểm tra.',
      ],
      tips: [
        'Tổng điểm các chủ đề phải khớp với Tổng điểm toàn bài; hệ thống tuyệt đối giữ nguyên số điểm chủ đề bạn đã nhập.',
        'Với môn không dùng dạng Trả lời ngắn (ví dụ Ngữ văn), hãy chọn tùy chọn phân phối "Đặc thù Ngữ văn" hoặc "Không dùng TL ngắn".',
      ],
    },
    {
      id: 'menu2',
      title: '2. Tạo Đề Tương Tự từ File Đề Gốc (.docx, .pdf)',
      badge: 'Độc lập',
      icon: <Sparkles className="w-5 h-5 text-indigo-600" />,
      colorClass: 'border-indigo-200 bg-indigo-50/40',
      targetMode: { mode: 'similar_exam', hash: '#de-tuong-tu', label: 'Mở Menu 2 ngay' },
      summary:
        'Tải lên file đề kiểm tra gốc (.docx hoặc .pdf), phần mềm tự nhận diện và hiển thị đúng nguyên bản đề gốc (kể cả hình ảnh, đồ thị bên trong) rồi tạo ra các đề tương tự cùng ma trận câu hỏi, đáp án và hướng dẫn chấm.',
      steps: [
        'Chọn file Đề gốc (.docx hoặc .pdf) hoặc dán trực tiếp nội dung đề thi.',
        'Kiểm tra mục "Kết quả nhận diện đề gốc": phần mềm giữ nguyên định dạng câu hỏi và hình ảnh gốc có trong file tải lên.',
        'Cấu hình số lượng mã đề tương tự cần tạo (1–4 mã đề) và mức độ bám sát kiến thức / thay đổi số liệu.',
        'Bấm "Tạo Đề Tương Tự Bằng AI": nếu câu đề gốc có hình vẽ, đề tương tự sẽ tự sinh lại hình SVG hoặc ảnh tương ứng chính xác dữ kiện mới.',
        'Xem trước từng mã đề, chỉnh sửa hình nếu cần và xuất trọn bộ Đề + Đáp án ra Word (.docx) hoặc In/PDF.',
      ],
      tips: [
        'File Word (.docx) giữ được nguyên vẹn hình ảnh nhúng bên trong ở đúng vị trí từng câu hỏi.',
        'Với file PDF có hình, phần mềm giữ bản xem PDF gốc song song để giáo viên đối chiếu trực tiếp.',
      ],
    },
    {
      id: 'menu3',
      title: '3. Ma Trận, Đặc Tả & Đề (Cấu trúc Mẫu TN – TL)',
      badge: 'TN 4 lựa chọn + Tự luận',
      icon: <Layers className="w-5 h-5 text-emerald-600" />,
      colorClass: 'border-emerald-200 bg-emerald-50/40',
      targetMode: { mode: 'traditional_exam', hash: '#de-mau-khtn', label: 'Mở Menu 3 ngay' },
      summary:
        'Chế độ lập Ma trận và Bản đặc tả theo cấu trúc Trắc nghiệm kết hợp Tự luận với 4 mức độ nhận thức (Nhận biết, Thông hiểu, Vận dụng, Vận dụng cao), hỗ trợ chia theo Phân môn (Vật lí, Hóa học, Sinh học / Lịch sử, Địa lí).',
      steps: [
        'Cài đặt thông số ban đầu: Tổng điểm, Điểm & Số câu Trắc nghiệm, Điểm & Số câu Tự luận, tỉ lệ % 4 mức độ (tổng = 100%).',
        'Nhập danh sách Chủ đề, Điểm tổng từng chủ đề và Đơn vị kiến thức (có thể để trống để AI tự tách chuẩn CT GDPT 2018).',
        'Có thể bật "Chế độ Phân môn" để khóa chặt tổng điểm, số câu TN và TL riêng cho từng phân môn (ví dụ KHTN Lý–Hóa–Sinh).',
        'Nên chọn bộ SGK và tải file/link Sách giáo khoa tham khảo để Bản đặc tả bám sát 100% đúng bài và lớp học.',
        'Bấm Bước 1 "✨ Tạo Ma Trận & Bản Đặc Tả". Trên bảng kết quả, thầy/cô có thể sửa trực tiếp điểm từng chủ đề (chỉ cập nhật đúng chủ đề đang sửa, không nhảy sang chủ đề khác) hoặc bấm biểu tượng bút chì để nhờ AI viết lại YCCĐ từng dòng.',
        'Sau khi rà soát Ma trận & Bản đặc tả xong, bấm Bước 2 "✨ Tạo Đề & Đáp Án (HDC)" để sinh đề khớp 1–1 từ câu C1 đến hết, rồi xuất Excel/Word.',
      ],
      tips: [
        'Điểm số thầy/cô nhập cho từng chủ đề luôn được bảo toàn tuyệt đối; khi sửa 1 chủ đề, các chủ đề khác giữ nguyên hoàn toàn.',
        'Tỉ lệ tổng hợp ở cuối bảng được làm tròn cân bằng sao cho luôn cộng đúng 100% và hiển thị đủ cả 4 mức độ Tự luận.',
      ],
    },
    {
      id: 'menu4',
      title: '4. Tạo Đề từ Ma trận do giáo viên tải lên',
      badge: 'Giữ nguyên ma trận gốc',
      icon: <FileUp className="w-5 h-5 text-violet-600" />,
      colorClass: 'border-violet-200 bg-violet-50/40',
      targetMode: { mode: 'matrix_upload_exam', hash: '#tao-de-tu-ma-tran', label: 'Mở Menu 4 ngay' },
      summary:
        'Dành cho giáo viên đã có sẵn file Ma trận, file Bản đặc tả và Đề tham khảo/SGK. AI phân tích đúng cấu trúc ma trận thầy/cô đưa vào (không tự ý ép về CV 7991 nếu ma trận gốc khác mẫu) và biên soạn đề thi chuẩn xác từng ô.',
      steps: [
        'Mục 1: Tải lên File Ma trận (.xlsx, .xls, .docx, .pdf hoặc dán text). Hệ thống hiển thị nguyên bản bảng ma trận đã nạp.',
        'Mục 2 (tùy chọn): Tải thêm File Bản đặc tả nếu tách riêng file.',
        'Mục 3 (tùy chọn): Tải 1 hoặc nhiều File Đề tham khảo / PDF SGK (tới 300MB) hoặc dán link tài liệu tham khảo.',
        'Cấu hình thông tin bài kiểm tra (mặc định UBND Phường Bách Quang & Trường TH&THCS Bách Quang — có thể sửa hoặc chọn nhanh tên kì kiểm tra, môn học).',
        'Bấm "1. Phân tích Ma trận & Tài liệu bằng AI" để kiểm tra bảng cấu trúc câu hỏi đã khóa, rồi bấm "2. Tạo Đề Kiểm Tra Theo Ma Trận".',
      ],
      tips: [
        'Tất cả số lượng câu, điểm mỗi câu và tiêu đề từng phần (Trắc nghiệm, Đúng–Sai, Trả lời ngắn, Tự luận) được giữ y nguyên theo file ma trận bạn tải lên.',
      ],
    },
    {
      id: 'textbook',
      title: '5. Tải Sách Giáo Khoa Dung Lượng Lớn (300MB) & Gắn Link Tài Liệu',
      badge: 'Mới • Chuẩn SGK GDPT 2018',
      icon: <Link2 className="w-5 h-5 text-teal-600" />,
      colorClass: 'border-teal-200 bg-teal-50/40',
      summary:
        'Giúp AI lập Bản đặc tả và ra câu hỏi bám sát 100% đúng bộ sách (Kết nối tri thức, Chân trời sáng tạo, Cánh diều), đúng khối lớp, tránh trộn lẫn kiến thức lớp khác hoặc bài khác.',
      steps: [
        'Tại khung "Dữ liệu Sách giáo khoa (SGK) để AI tham khảo" ở Menu 1, 3 hoặc 4, chọn đúng bộ SGK đang giảng dạy.',
        'Bấm "Tải file SGK (tới 300MB)" để chọn file .pdf, .docx hoặc .txt (có thể chọn nhiều file chương/bài cùng lúc). Phần mềm tự đọc văn bản trực tiếp từng trang mà không bị giới hạn 45MB.',
        'Hoặc dán trực tiếp đường link chứa tài liệu (Google Drive công khai, Google Docs, trang web SGK online, link PDF) vào ô Link rồi bấm "+ Gắn link tài liệu".',
        'Kiểm tra hoặc dán bổ sung đoạn nội dung trọng tâm của bài học vào ô xem trước trước khi bấm tạo Ma trận / Bản đặc tả / Đề.',
      ],
      tips: [
        'Nếu file PDF quá nặng là dạng ảnh scan (không bôi đen được chữ), thầy/cô có thể tách riêng chương cần kiểm tra (<= 15MB) để AI OCR đọc ảnh, hoặc copy nội dung dán thẳng vào ô văn bản.',
      ],
    },
    {
      id: 'images',
      title: '6. Xử Lý Hình Vẽ, Tạo Ảnh Google AI & Tìm Ảnh Chuẩn Trên Mạng',
      badge: 'SVG + Gemini Image + Web',
      icon: <ImageIcon className="w-5 h-5 text-amber-600" />,
      colorClass: 'border-amber-200 bg-amber-50/40',
      summary:
        'Hệ thống tự phân tích dữ kiện câu hỏi để vẽ hình SVG chính xác (hình học, đồ thị tọa độ, mô hình nguyên tử, mạch điện, quang học, hình chiếu) hoặc tìm/tạo ảnh giáo dục khi câu hỏi cần minh họa.',
      steps: [
        'Khi câu hỏi trong đề thi hiển thị hình minh họa, bấm nút "Chỉnh sửa hình ảnh" ở góc trên khung hình.',
        'Tab 1 (AI Vẽ Lại SVG): Nhập mô tả chỉnh sửa (ví dụ: "đổi tên đỉnh thành MNP, góc M vuông") để AI vẽ lại vector sắc nét.',
        'Tab 2 (Tạo ảnh AI Google): Nhập mô tả ảnh minh họa khoa học để Google Gemini Image / Imagen tạo ảnh mới.',
        'Tab 3 (Tìm ảnh trên mạng): Nhập từ khóa để tìm và chọn ảnh giáo dục chuẩn xác từ kho Wikimedia Commons chèn thẳng vào câu hỏi và file Word xuất ra.',
      ],
      tips: [
        'Câu hỏi lý thuyết thuần túy không nhắc tới hình vẽ sẽ không bị chèn nhầm đồ thị hay mô hình giả.',
      ],
    },
    {
      id: 'setup',
      title: '7. Cấu Hình API Key, Trình Chiếu Màn Hình Lớn & Bản Web / Windows (.exe)',
      badge: 'Hệ thống',
      icon: <Monitor className="w-5 h-5 text-slate-700" />,
      colorClass: 'border-slate-200 bg-slate-50',
      summary:
        'Hướng dẫn sử dụng API Key cá nhân, các nút phóng to/trình chiếu trên tivi lớp học và cách khởi chạy phiên bản Web hoặc phần mềm Windows độc lập.',
      steps: [
        'Nút "Cấu hình API Key" trên thanh tiêu đề cho phép nhập và kiểm tra mã Google Gemini API Key cá nhân khi chạy độc lập.',
        'Nút "100% / 115% / 130%" giúp phóng to chữ và bảng biểu; nút Toàn màn hình (hoặc phím F11) giúp trình chiếu rõ nét trên máy chiếu/tivi.',
        'Phiên bản Máy tính Windows: mở trực tiếp file phien-ban-may-tinh\\PhanMemTaoMaTran.exe (tự chạy trên cổng trống 3895+, tự làm mới cache giao diện và giữ nguyên dữ liệu đã lưu).',
        'Phiên bản Web cục bộ: mở phien-ban-web\\CHAY_WEB_SERVER.bat (chạy trên cổng 3890+ để không trùng các phần mềm cổng 3000) hoặc tải thư mục phien-ban-web\\static lên Netlify/Vercel.',
      ],
      tips: [
        'Dữ liệu Ma trận, Bản đặc tả và API Key được lưu cục bộ trên máy; sau mỗi lần cập nhật phần mềm hãy đóng cửa sổ cũ và mở lại để nạp phiên bản mới.',
      ],
    },
  ];

  const q = searchQuery.trim().toLowerCase();
  const filteredSections = sections.filter((sec) => {
    const matchCategory = activeCategory === 'all' || sec.id === activeCategory;
    if (!matchCategory) return false;
    if (!q) return true;
    const haystack = [sec.title, sec.badge, sec.summary, ...sec.steps, ...sec.tips].join(' ').toLowerCase();
    return haystack.includes(q);
  });

  return (
    <div className="space-y-6 animate-in fade-in duration-200">
      {/* Header Banner */}
      <div className="bg-gradient-to-r from-sky-700 via-blue-700 to-indigo-700 rounded-2xl p-6 text-white shadow-md">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="flex items-start gap-3.5">
            <div className="w-12 h-12 rounded-xl bg-white/15 backdrop-blur-xs flex items-center justify-center shrink-0">
              <HelpCircle className="w-7 h-7 text-amber-300" />
            </div>
            <div>
              <h2 className="text-xl font-black tracking-tight">
                Trung Tâm Trợ Giúp &amp; Hướng Dẫn Sử Dụng Chi Tiết
              </h2>
              <p className="text-xs sm:text-sm text-sky-100 mt-1 leading-relaxed max-w-3xl">
                Hướng dẫn đầy đủ toàn bộ chức năng từ lập Ma trận CV 7991, Cấu trúc TN–TL, Tạo đề tương tự, Tạo đề từ Ma trận gốc, đến Tải Sách giáo khoa 300MB, Gắn link tài liệu, Xử lý hình ảnh và Xuất Word/Excel.
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 text-xs bg-white/15 px-3 py-2 rounded-xl border border-white/20 shrink-0 self-start md:self-auto">
            <ShieldCheck className="w-4 h-4 text-emerald-300 shrink-0" />
            <span>Chuẩn CT GDPT 2018 &amp; CV 7991</span>
          </div>
        </div>

        {/* Search & Quick Filter */}
        <div className="mt-5 flex flex-col sm:flex-row gap-3">
          <div className="relative flex-1">
            <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Tìm nhanh hướng dẫn (ví dụ: sách giáo khoa, gắn link, hình ảnh, CV 7991, phân môn, xuất Word, API Key...)"
              className="w-full pl-10 pr-4 py-2.5 rounded-xl bg-white text-slate-800 text-xs font-medium shadow-xs focus:outline-hidden focus:ring-2 focus:ring-amber-300"
            />
          </div>
          <div className="flex items-center gap-1.5 flex-wrap">
            {[
              { id: 'all', label: 'Tất cả (7 mục)' },
              { id: 'menu1', label: 'Menu 1' },
              { id: 'menu2', label: 'Menu 2' },
              { id: 'menu3', label: 'Menu 3' },
              { id: 'menu4', label: 'Menu 4' },
              { id: 'textbook', label: 'SGK & Link' },
              { id: 'images', label: 'Hình ảnh' },
              { id: 'setup', label: 'Web / EXE' },
            ].map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveCategory(tab.id)}
                className={`px-3 py-2 rounded-lg text-xs font-bold transition-colors cursor-pointer ${
                  activeCategory === tab.id
                    ? 'bg-amber-400 text-slate-950 shadow-xs'
                    : 'bg-white/15 hover:bg-white/25 text-white'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Sections Grid */}
      {filteredSections.length === 0 ? (
        <div className="bg-white rounded-2xl border border-slate-200 p-8 text-center text-sm text-slate-500">
          Không tìm thấy mục hướng dẫn nào khớp với từ khóa &quot;{searchQuery}&quot;.
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-5">
          {filteredSections.map((sec) => (
            <div
              key={sec.id}
              className={`bg-white rounded-2xl border ${sec.colorClass} shadow-xs overflow-hidden`}
            >
              <div className="p-5 sm:p-6 space-y-4">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="flex items-start gap-3">
                    <div className="w-10 h-10 rounded-xl bg-white border border-slate-200 shadow-2xs flex items-center justify-center shrink-0">
                      {sec.icon}
                    </div>
                    <div>
                      <div className="flex items-center gap-2 flex-wrap">
                        <h3 className="text-base font-bold text-slate-900">{sec.title}</h3>
                        <span className="px-2 py-0.5 rounded-full text-[11px] font-bold bg-white border border-slate-200 text-slate-700">
                          {sec.badge}
                        </span>
                      </div>
                      <p className="text-xs text-slate-600 mt-1 leading-relaxed">{sec.summary}</p>
                    </div>
                  </div>

                  {sec.targetMode && onNavigateMode && (
                    <button
                      type="button"
                      onClick={() => onNavigateMode(sec.targetMode!.mode, sec.targetMode!.hash)}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold rounded-xl shadow-2xs transition-colors cursor-pointer shrink-0"
                    >
                      <span>{sec.targetMode.label}</span>
                      <ArrowRight className="w-3.5 h-3.5 text-amber-300" />
                    </button>
                  )}
                </div>

                <div className="grid grid-cols-1 lg:grid-cols-3 gap-4 pt-1">
                  <div className="lg:col-span-2 bg-white rounded-xl border border-slate-200/90 p-4">
                    <h4 className="text-xs font-extrabold uppercase tracking-wider text-slate-700 mb-2.5 flex items-center gap-1.5">
                      <BookOpen className="w-3.5 h-3.5 text-blue-600" />
                      <span>Các bước thực hiện</span>
                    </h4>
                    <ol className="space-y-2 text-xs text-slate-700 leading-relaxed">
                      {sec.steps.map((step, idx) => (
                        <li key={idx} className="flex items-start gap-2.5">
                          <span className="w-5 h-5 rounded-full bg-blue-100 text-blue-800 font-extrabold text-[11px] flex items-center justify-center shrink-0 mt-0.5">
                            {idx + 1}
                          </span>
                          <span>{step}</span>
                        </li>
                      ))}
                    </ol>
                  </div>

                  <div className="bg-amber-50/60 rounded-xl border border-amber-200/80 p-4">
                    <h4 className="text-xs font-extrabold uppercase tracking-wider text-amber-900 mb-2.5 flex items-center gap-1.5">
                      <Key className="w-3.5 h-3.5 text-amber-600" />
                      <span>Lưu ý quan trọng</span>
                    </h4>
                    <ul className="space-y-2 text-xs text-amber-950 leading-relaxed">
                      {sec.tips.map((tip, idx) => (
                        <li key={idx} className="flex items-start gap-2">
                          <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                          <span>{tip}</span>
                        </li>
                      ))}
                    </ul>
                  </div>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};
