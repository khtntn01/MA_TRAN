import React, { useRef, useState } from 'react';
import {
  BookOpen,
  Upload,
  Trash2,
  Loader2,
  CheckCircle2,
  AlertCircle,
  ChevronDown,
  ChevronUp,
  FileText,
  Link2,
  ExternalLink,
  Plus,
} from 'lucide-react';
import { TextbookReferenceData, TextbookReferenceLink } from '../types';
import { extractTextbookFileClient, fetchTextbookLinkClient, MAX_TEXTBOOK_CHARS } from '../utils/textbookExtractor';

export const BOOK_SERIES_OPTIONS = [
  'Kết nối tri thức với cuộc sống',
  'Chân trời sáng tạo',
  'Cánh diều',
  'SGK / Tài liệu riêng của giáo viên',
];

interface TextbookReferenceUploadProps {
  value?: TextbookReferenceData;
  onChange: (next?: TextbookReferenceData) => void;
  subject?: string;
  grade?: string;
  compact?: boolean;
}

export const TextbookReferenceUpload: React.FC<TextbookReferenceUploadProps> = ({
  value,
  onChange,
  subject = '',
  grade = '',
  compact = false,
}) => {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [extracting, setExtracting] = useState(false);
  const [extractStatus, setExtractStatus] = useState<string>('');
  const [errMsg, setErrMsg] = useState<string | null>(null);
  const [showTextBox, setShowTextBox] = useState<boolean>(Boolean(value?.extractedText));
  const [linkUrlInput, setLinkUrlInput] = useState('');
  const [linkTitleInput, setLinkTitleInput] = useState('');
  const [fetchingLink, setFetchingLink] = useState(false);

  const currentSeries = value?.bookSeries || 'Kết nối tri thức với cuộc sống';
  const currentText = value?.extractedText || '';
  const currentLinks = Array.isArray(value?.referenceLinks) ? value.referenceLinks : [];

  const updateValue = (patch: Partial<TextbookReferenceData>) => {
    onChange({
      bookSeries: currentSeries,
      fileName: value?.fileName,
      fileType: value?.fileType,
      fileSizeBytes: value?.fileSizeBytes,
      extractedText: currentText,
      base64Data: value?.base64Data,
      mimeType: value?.mimeType,
      referenceLinks: currentLinks.length > 0 ? currentLinks : undefined,
      ...patch,
    });
  };

  const handleSeriesChange = (nextSeries: string) => {
    updateValue({ bookSeries: nextSeries });
  };

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files ? Array.from(e.target.files) : [];
    if (files.length === 0) return;

    setExtracting(true);
    setErrMsg(null);
    setExtractStatus('Đang chuẩn bị đọc file...');

    try {
      let mergedText = currentText.trim();
      const loadedNames: string[] = value?.fileName ? [value.fileName] : [];
      let totalSize = value?.fileSizeBytes || 0;
      let latestBase64 = value?.base64Data;
      let latestMime = value?.mimeType;
      let latestType = value?.fileType;

      for (let i = 0; i < files.length; i++) {
        const file = files[i];
        setExtractStatus(`Đang xử lý file ${i + 1}/${files.length}: ${file.name}...`);
        const parsed = await extractTextbookFileClient(
          file,
          currentSeries,
          subject,
          grade,
          (msg) => setExtractStatus(files.length > 1 ? `[${i + 1}/${files.length}] ${msg}` : msg)
        );

        if (!loadedNames.includes(parsed.fileName || file.name)) {
          loadedNames.push(parsed.fileName || file.name);
        }
        totalSize += file.size || 0;
        latestType = parsed.fileType || latestType;
        if (parsed.base64Data) {
          latestBase64 = parsed.base64Data;
          latestMime = parsed.mimeType;
        }
        if (parsed.extractedText && parsed.extractedText.trim()) {
          const header = loadedNames.length > 1 ? `=== TÀI LIỆU: ${parsed.fileName || file.name} ===\n` : '';
          mergedText = mergedText
            ? `${mergedText}\n\n${header}${parsed.extractedText.trim()}`
            : `${header}${parsed.extractedText.trim()}`;
        }
      }

      updateValue({
        fileName: loadedNames.join(', '),
        fileType: latestType,
        fileSizeBytes: totalSize,
        extractedText: mergedText.slice(0, MAX_TEXTBOOK_CHARS),
        base64Data: latestBase64,
        mimeType: latestMime,
      });
      setShowTextBox(true);
    } catch (err: any) {
      setErrMsg(
        err?.message ||
          'Không thể đọc file sách giáo khoa. Thầy/cô có thể thử file khác, gắn link tài liệu hoặc dán nội dung vào ô bên dưới.'
      );
    } finally {
      setExtracting(false);
      setExtractStatus('');
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  const handleAddLink = async () => {
    if (!linkUrlInput.trim()) {
      setErrMsg('Vui lòng dán đường link chứa sách giáo khoa / tài liệu trước khi bấm Gắn link.');
      return;
    }
    setFetchingLink(true);
    setErrMsg(null);
    try {
      const linkObj: TextbookReferenceLink = await fetchTextbookLinkClient(
        linkUrlInput,
        linkTitleInput,
        subject,
        grade
      );
      const nextLinks = [...currentLinks, linkObj];
      let nextText = currentText;
      if (linkObj.extractedText && linkObj.extractedText.trim()) {
        const marker = `=== LINK TÀI LIỆU (${linkObj.title || linkObj.url}) ===\n${linkObj.extractedText.trim()}`;
        nextText = nextText.trim() ? `${nextText.trim()}\n\n${marker}` : marker;
        setShowTextBox(true);
      }
      if (linkObj.errorMessage) {
        setErrMsg(linkObj.errorMessage);
      }
      updateValue({
        extractedText: nextText.slice(0, MAX_TEXTBOOK_CHARS),
        referenceLinks: nextLinks,
      });
      setLinkUrlInput('');
      setLinkTitleInput('');
    } catch (err: any) {
      setErrMsg(err?.message || 'Không thể xử lý đường link này.');
    } finally {
      setFetchingLink(false);
    }
  };

  const handleRemoveLink = (id: string) => {
    const nextLinks = currentLinks.filter((l) => l.id !== id);
    if (
      nextLinks.length === 0 &&
      !currentText.trim() &&
      !value?.fileName &&
      !value?.base64Data &&
      currentSeries === 'Kết nối tri thức với cuộc sống'
    ) {
      onChange(undefined);
      return;
    }
    updateValue({
      referenceLinks: nextLinks.length > 0 ? nextLinks : undefined,
    });
  };

  const handleTextChange = (text: string) => {
    if (
      !text.trim() &&
      !value?.fileName &&
      !value?.base64Data &&
      currentLinks.length === 0 &&
      currentSeries === 'Kết nối tri thức với cuộc sống'
    ) {
      onChange(undefined);
      return;
    }
    updateValue({ extractedText: text });
  };

  const handleClearFile = () => {
    if (!currentText.trim() && currentLinks.length === 0) {
      onChange(undefined);
    } else {
      onChange({
        bookSeries: currentSeries,
        extractedText: currentText,
        referenceLinks: currentLinks.length > 0 ? currentLinks : undefined,
      });
    }
    setErrMsg(null);
  };

  const hasLoadedContent = Boolean(
    currentText.trim() || value?.fileName || value?.base64Data || currentLinks.length > 0
  );

  return (
    <div
      className={`rounded-xl border ${
        hasLoadedContent ? 'border-indigo-300 bg-indigo-50/40' : 'border-slate-200 bg-slate-50/70'
      } ${compact ? 'p-3' : 'p-3.5 sm:p-4'} space-y-2.5 text-xs`}
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <div className="w-7 h-7 rounded-lg bg-indigo-100 text-indigo-700 flex items-center justify-center shrink-0">
            <BookOpen className="w-4 h-4" />
          </div>
          <div>
            <div className="font-bold text-slate-800 flex items-center gap-1.5 flex-wrap">
              <span>Dữ liệu Sách giáo khoa (SGK) để AI tham khảo</span>
              <span className="px-1.5 py-0.5 text-[10px] font-bold rounded bg-indigo-100 text-indigo-700">
                Hỗ trợ file lớn tới 300MB &amp; Gắn link
              </span>
            </div>
            <p className="text-[11px] text-slate-500">
              Chọn bộ sách, tải file SGK lớn (.pdf, .docx, .txt tới 300MB) hoặc gắn link tài liệu để Bản đặc tả &amp; Đề thi bám sát 100% lớp {grade || '...'}.
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          <select
            value={BOOK_SERIES_OPTIONS.includes(currentSeries) ? currentSeries : 'SGK / Tài liệu riêng của giáo viên'}
            onChange={(e) => handleSeriesChange(e.target.value)}
            className="px-2.5 py-1.5 border border-indigo-200 bg-white rounded-lg text-[11px] font-semibold text-indigo-900 focus:ring-2 focus:ring-indigo-500 cursor-pointer"
            title="Chọn bộ sách giáo khoa đang giảng dạy"
          >
            {BOOK_SERIES_OPTIONS.map((opt) => (
              <option key={opt} value={opt}>
                {opt}
              </option>
            ))}
          </select>

          <input
            ref={fileInputRef}
            type="file"
            multiple
            accept=".pdf,.docx,.txt,.md"
            onChange={handleFileChange}
            className="hidden"
          />

          <button
            type="button"
            disabled={extracting}
            onClick={() => fileInputRef.current?.click()}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-indigo-600 hover:bg-indigo-700 text-white font-bold rounded-lg text-[11px] shadow-2xs transition-colors cursor-pointer disabled:opacity-50"
          >
            {extracting ? (
              <>
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
                <span>{extractStatus || 'Đang đọc SGK...'}</span>
              </>
            ) : (
              <>
                <Upload className="w-3.5 h-3.5" />
                <span>Tải file SGK (tới 300MB)</span>
              </>
            )}
          </button>

          <button
            type="button"
            onClick={() => setShowTextBox((s) => !s)}
            className="inline-flex items-center gap-1 px-2.5 py-1.5 bg-white hover:bg-slate-100 text-slate-700 border border-slate-300 font-semibold rounded-lg text-[11px] transition-colors cursor-pointer"
          >
            {showTextBox ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
            <span>{showTextBox ? 'Thu gọn nội dung' : 'Dán / Xem nội dung'}</span>
          </button>
        </div>
      </div>

      {/* Khu vực gắn link chứa tài liệu / SGK / Google Drive / Google Docs / Web */}
      <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-1.5 bg-white/90 p-2 rounded-lg border border-indigo-200/80">
        <div className="flex items-center gap-1.5 flex-1 min-w-0">
          <Link2 className="w-3.5 h-3.5 text-indigo-600 shrink-0 ml-1" />
          <input
            type="url"
            value={linkUrlInput}
            onChange={(e) => setLinkUrlInput(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                e.preventDefault();
                handleAddLink();
              }
            }}
            placeholder="Dán link chứa tài liệu / SGK online / Google Drive / Google Docs (https://...)"
            className="flex-1 min-w-0 px-2 py-1 text-[11px] bg-transparent text-slate-800 focus:outline-hidden placeholder:text-slate-400"
          />
        </div>
        <input
          type="text"
          value={linkTitleInput}
          onChange={(e) => setLinkTitleInput(e.target.value)}
          placeholder="Tên gợi nhớ (tùy chọn)"
          className="sm:w-44 px-2 py-1 text-[11px] border border-slate-200 rounded bg-slate-50 text-slate-700 focus:outline-hidden focus:ring-1 focus:ring-indigo-400"
        />
        <button
          type="button"
          disabled={fetchingLink}
          onClick={handleAddLink}
          className="inline-flex items-center justify-center gap-1 px-3 py-1.5 bg-teal-600 hover:bg-teal-700 text-white font-bold rounded-md text-[11px] transition-colors cursor-pointer disabled:opacity-50 shrink-0"
        >
          {fetchingLink ? (
            <>
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
              <span>Đang đọc link...</span>
            </>
          ) : (
            <>
              <Plus className="w-3.5 h-3.5" />
              <span>Gắn link tài liệu</span>
            </>
          )}
        </button>
      </div>

      {errMsg && (
        <div className="p-2.5 rounded-lg bg-amber-50 border border-amber-200 text-amber-800 text-[11px] flex items-start gap-2">
          <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-amber-600" />
          <span>{errMsg}</span>
        </div>
      )}

      {(value?.fileName || value?.base64Data) && (
        <div className="flex items-center justify-between gap-2 px-3 py-1.5 bg-white border border-emerald-200 rounded-lg text-[11px]">
          <div className="flex items-center gap-2 text-emerald-800 font-semibold min-w-0">
            <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
            <FileText className="w-3.5 h-3.5 text-indigo-600 shrink-0" />
            <span className="truncate">
              Đã nạp file: <strong>{value.fileName || 'File SGK PDF'}</strong>
              {value.fileSizeBytes
                ? ` (${(value.fileSizeBytes / (1024 * 1024)).toFixed(2)} MB)`
                : ''}
              {currentText.trim().length > 0
                ? ` • ${currentText.trim().length.toLocaleString('vi-VN')} kí tự`
                : ' • Đính kèm PDF đọc trực tiếp bằng AI'}
            </span>
          </div>
          <button
            type="button"
            onClick={handleClearFile}
            className="inline-flex items-center gap-1 px-2 py-0.5 text-red-600 hover:bg-red-50 rounded font-semibold shrink-0 cursor-pointer"
            title="Xóa file SGK đính kèm"
          >
            <Trash2 className="w-3.5 h-3.5" />
            <span>Xóa file</span>
          </button>
        </div>
      )}

      {currentLinks.length > 0 && (
        <div className="space-y-1">
          {currentLinks.map((lk) => (
            <div
              key={lk.id}
              className="flex items-center justify-between gap-2 px-3 py-1.5 bg-white border border-teal-200 rounded-lg text-[11px]"
            >
              <div className="flex items-center gap-2 min-w-0">
                <Link2 className="w-3.5 h-3.5 text-teal-600 shrink-0" />
                <span className="font-bold text-slate-800 truncate">{lk.title || lk.url}</span>
                <span
                  className={`px-1.5 py-0.5 rounded text-[10px] font-semibold shrink-0 ${
                    lk.status === 'fetched'
                      ? 'bg-emerald-100 text-emerald-800'
                      : 'bg-slate-100 text-slate-600'
                  }`}
                >
                  {lk.status === 'fetched'
                    ? `Đã đọc ${(lk.charCount || 0).toLocaleString('vi-VN')} kí tự`
                    : 'Đã gắn link'}
                </span>
              </div>
              <div className="flex items-center gap-1 shrink-0">
                <a
                  href={lk.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="p-1 text-indigo-600 hover:bg-indigo-50 rounded"
                  title="Mở link tài liệu"
                >
                  <ExternalLink className="w-3.5 h-3.5" />
                </a>
                <button
                  type="button"
                  onClick={() => handleRemoveLink(lk.id)}
                  className="p-1 text-red-600 hover:bg-red-50 rounded cursor-pointer"
                  title="Gỡ link này"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      {showTextBox && (
        <div className="space-y-1 pt-0.5">
          <textarea
            rows={compact ? 3 : 4}
            value={currentText}
            onChange={(e) => handleTextChange(e.target.value)}
            placeholder={`Dán nội dung bài học / mục lục / tóm tắt kiến thức từ SGK ${currentSeries}${
              subject ? ` môn ${subject}` : ''
            }${grade ? ` lớp ${grade}` : ''} tại đây (hoặc tải file .pdf/.docx tới 300MB / gắn link phía trên)...`}
            className="w-full px-3 py-2 border border-indigo-200 bg-white rounded-lg text-[11px] text-slate-800 focus:ring-2 focus:ring-indigo-500 focus:outline-hidden leading-relaxed"
          />
          <div className="flex items-center justify-between text-[10px] text-slate-500">
            <span>
              AI sẽ ưu tiên đối chiếu 100% khái niệm, phân loại và nội dung từ dữ liệu SGK / Link này khi lập Bản đặc tả &amp; Đề thi.
            </span>
            <span>
              {currentText.length.toLocaleString('vi-VN')} / {MAX_TEXTBOOK_CHARS.toLocaleString('vi-VN')} kí tự
            </span>
          </div>
        </div>
      )}
    </div>
  );
};
