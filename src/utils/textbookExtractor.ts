import { TextbookReferenceData, TextbookReferenceLink } from '../types';
import { safeApiCall, getUserApiKey } from './apiHelper';

export const MAX_TEXTBOOK_FILE_BYTES = 300 * 1024 * 1024; // 300MB
export const MAX_TEXTBOOK_CHARS = 60000;

function arrayBufferToBase64(buffer: ArrayBuffer): string {
  const bytes = new Uint8Array(buffer);
  let binary = '';
  const chunkSize = 0x8000;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    const slice = bytes.subarray(i, i + chunkSize);
    binary += String.fromCharCode.apply(null, Array.from(slice));
  }
  return btoa(binary);
}

/**
 * Thử gửi file nhị phân trực tiếp lên /api/extract-textbook-binary (không mã hóa base64, chịu được tới 300MB).
 */
export async function uploadTextbookBinaryToServer(
  file: File,
  bookSeries: string = '',
  subject: string = '',
  grade: string = ''
): Promise<{ extractedText: string; pageCount?: number } | null> {
  try {
    const headers: Record<string, string> = {
      'Content-Type': 'application/octet-stream',
      'x-file-name': encodeURIComponent(file.name || 'sgk.pdf'),
      'x-file-size': String(file.size || 0),
      'x-book-series': encodeURIComponent(bookSeries || ''),
      'x-subject': encodeURIComponent(subject || ''),
      'x-grade': encodeURIComponent(grade || ''),
    };
    const apiKey = getUserApiKey();
    if (apiKey) headers['x-gemini-api-key'] = apiKey;

    const resp = await fetch('/api/extract-textbook-binary', {
      method: 'POST',
      headers,
      body: file,
    });
    const ct = (resp.headers.get('content-type') || '').toLowerCase();
    if (!ct.includes('application/json')) {
      return null; // Static hosting (Netlify/HttpListener) -> caller handles in browser
    }
    const json = await resp.json();
    if (resp.ok && json?.success && json?.data?.extractedText) {
      return {
        extractedText: String(json.data.extractedText).slice(0, MAX_TEXTBOOK_CHARS),
        pageCount: json.data.pageCount,
      };
    }
  } catch (err) {
    console.warn('Binary upload fallback to browser extraction:', err);
  }
  return null;
}

/**
 * Đọc và trích xuất nội dung Sách giáo khoa / Tài liệu học tập từ file (.pdf, .docx, .txt, .md)
 * Hỗ trợ file dung lượng lớn tới 300MB:
 * - .txt/.md: đọc trực tiếp.
 * - .docx: mammoth extractRawText trực tiếp trên trình duyệt (kể cả file Word lớn).
 * - .pdf: ưu tiên đọc từng trang ngay trên trình duyệt bằng pdfjs-dist (0 tốn băng thông upload, không vướng giới hạn 45MB);
 *   nếu PDF là bản scan chưa có chữ thì gửi luồng nhị phân lên server (/api/extract-textbook-binary) hoặc Gemini OCR nếu <= 15MB.
 */
export async function extractTextbookFileClient(
  file: File,
  bookSeries: string = 'Kết nối tri thức với cuộc sống',
  subject: string = '',
  grade: string = '',
  onStatus?: (msg: string) => void
): Promise<TextbookReferenceData> {
  const fileName = file.name || 'sgk';
  const lower = fileName.toLowerCase();

  if (file.size > MAX_TEXTBOOK_FILE_BYTES) {
    throw new Error('File vượt quá 300MB. Vui lòng chia nhỏ theo chương hoặc gắn link Google Drive / SGK online.');
  }

  if (lower.endsWith('.txt') || lower.endsWith('.md')) {
    onStatus?.('Đang đọc file văn bản...');
    const raw = (await file.text()).trim();
    if (!raw) {
      throw new Error('File văn bản rỗng, vui lòng chọn file có nội dung.');
    }
    return {
      bookSeries,
      fileName,
      fileType: lower.endsWith('.md') ? 'md' : 'txt',
      fileSizeBytes: file.size,
      extractedText: raw.slice(0, MAX_TEXTBOOK_CHARS),
    };
  }

  if (lower.endsWith('.docx')) {
    onStatus?.(`Đang đọc file Word (${(file.size / (1024 * 1024)).toFixed(1)} MB)...`);
    const mammothMod = await import('mammoth');
    const mammoth = (mammothMod as any).default || mammothMod;
    const buffer = await file.arrayBuffer();
    const { value } = await mammoth.extractRawText({ arrayBuffer: buffer });
    const cleanText = (value || '').trim();
    if (!cleanText) {
      throw new Error('Không đọc được nội dung chữ trong file Word (.docx).');
    }
    return {
      bookSeries,
      fileName,
      fileType: 'docx',
      fileSizeBytes: file.size,
      extractedText: cleanText.slice(0, MAX_TEXTBOOK_CHARS),
    };
  }

  if (lower.endsWith('.pdf')) {
    // 1. Thử đọc trực tiếp từng trang ngay trên trình duyệt (nhanh, chịu được PDF 100-300MB kể cả bản web tĩnh)
    let browserText = '';
    try {
      onStatus?.(`Đang trích xuất văn bản PDF (${(file.size / (1024 * 1024)).toFixed(1)} MB)...`);
      const { extractPdfTextInBrowser } = await import('./pdfClientExtractor');
      const parsedBrowser = await extractPdfTextInBrowser(
        file,
        (page, total) => onStatus?.(`Đang đọc trang ${page}/${total} của sách giáo khoa...`),
        MAX_TEXTBOOK_CHARS
      );
      browserText = (parsedBrowser.text || '').trim();
    } catch (pdfJsErr) {
      console.warn('Browser pdfjs-dist extraction warning:', pdfJsErr);
    }

    if (browserText.length >= 120) {
      return {
        bookSeries,
        fileName,
        fileType: 'pdf',
        fileSizeBytes: file.size,
        extractedText: browserText.slice(0, MAX_TEXTBOOK_CHARS),
      };
    }

    // 2. Nếu PDF scan hoặc chưa lấy được đủ chữ trên trình duyệt -> gửi luồng nhị phân thẳng lên server (hỗ trợ tới 300MB)
    onStatus?.('Đang gửi luồng dữ liệu lên máy chủ để trích xuất / OCR...');
    const serverRes = await uploadTextbookBinaryToServer(file, bookSeries, subject, grade);
    if (serverRes && serverRes.extractedText.trim().length >= 50) {
      return {
        bookSeries,
        fileName,
        fileType: 'pdf',
        fileSizeBytes: file.size,
        extractedText: serverRes.extractedText.slice(0, MAX_TEXTBOOK_CHARS),
      };
    }

    // 3. Nếu là PDF scan <= 15MB ở bản Web tĩnh -> gửi base64 qua safeApiCall (clientGeminiFallback OCR)
    if (file.size <= 15 * 1024 * 1024) {
      onStatus?.('Đang nhờ AI nhận diện chữ từ PDF...');
      const buffer = await file.arrayBuffer();
      const base64Data = arrayBufferToBase64(buffer);
      const apiRes = await safeApiCall('/api/extract-textbook-content', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          fileName,
          fileType: 'pdf',
          base64Data,
          subject,
          grade,
          bookSeries,
        }),
      });
      if (apiRes.ok && apiRes.data?.success && apiRes.data?.data?.extractedText) {
        return {
          bookSeries,
          fileName,
          fileType: 'pdf',
          fileSizeBytes: file.size,
          extractedText: String(apiRes.data.data.extractedText).slice(0, MAX_TEXTBOOK_CHARS),
          base64Data: file.size <= 8 * 1024 * 1024 ? base64Data : undefined,
          mimeType: 'application/pdf',
        };
      }
      if (file.size <= 8 * 1024 * 1024) {
        return {
          bookSeries,
          fileName,
          fileType: 'pdf',
          fileSizeBytes: file.size,
          extractedText: browserText,
          base64Data,
          mimeType: 'application/pdf',
        };
      }
    }

    if (browserText.length > 0) {
      return {
        bookSeries,
        fileName,
        fileType: 'pdf',
        fileSizeBytes: file.size,
        extractedText: browserText,
      };
    }

    throw new Error(
      'File PDF lớn này dạng ảnh scan chưa có lớp văn bản và máy chủ OCR không đọc được. Thầy/cô vui lòng gắn link tài liệu (Google Drive / web SGK) hoặc trích bớt chương cần kiểm tra (<= 15MB).'
    );
  }

  throw new Error('Chỉ hỗ trợ định dạng sách giáo khoa .pdf, .docx, .txt hoặc .md.');
}

/**
 * Đọc nội dung từ một đường link (URL) chứa tài liệu / Sách giáo khoa / Google Drive / Google Docs / trang web bài học
 */
export async function fetchTextbookLinkClient(
  rawUrl: string,
  customTitle: string = '',
  subject: string = '',
  grade: string = ''
): Promise<TextbookReferenceLink> {
  let normalizedUrl = (rawUrl || '').trim();
  if (!normalizedUrl) {
    throw new Error('Vui lòng nhập đường link (URL) tài liệu.');
  }
  if (!/^https?:\/\//i.test(normalizedUrl)) {
    normalizedUrl = `https://${normalizedUrl}`;
  }

  let parsedUrl: URL;
  try {
    parsedUrl = new URL(normalizedUrl);
  } catch {
    throw new Error('Đường link không hợp lệ. Ví dụ: https://hanhtrangso.nxbgd.vn/...');
  }
  if (!['http:', 'https:'].includes(parsedUrl.protocol)) {
    throw new Error('Chỉ hỗ trợ đường dẫn http:// hoặc https://.');
  }

  const id = `link_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;

  const apiRes = await safeApiCall('/api/fetch-textbook-link', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      url: parsedUrl.toString(),
      title: customTitle.trim(),
      subject,
      grade,
    }),
  });

  if (apiRes.ok && apiRes.data?.success && apiRes.data?.data) {
    const d = apiRes.data.data;
    const text = String(d.extractedText || '').trim().slice(0, 30000);
    return {
      id,
      url: parsedUrl.toString(),
      title: customTitle.trim() || d.title || parsedUrl.hostname,
      status: text.length > 30 ? 'fetched' : d.status || 'saved_only',
      charCount: text.length,
      extractedText: text,
      errorMessage: d.warning || undefined,
    };
  }

  // Nếu API lỗi mạng, vẫn gắn link tham khảo cho giáo viên & AI ghi nhận
  return {
    id,
    url: parsedUrl.toString(),
    title: customTitle.trim() || parsedUrl.hostname,
    status: 'saved_only',
    charCount: 0,
    errorMessage: apiRes.error || 'Không tải tự động được nội dung từ trang này (có thể trang yêu cầu đăng nhập/chặn bot). Đã gắn link tham khảo.',
  };
}

/**
 * Chuẩn hóa đối tượng textbookData trước khi lưu localStorage (loại bỏ base64 lớn để không tràn bộ nhớ trình duyệt)
 */
export function compactTextbookForStorage(data?: TextbookReferenceData | null): TextbookReferenceData | undefined {
  if (!data) return undefined;
  const hasLinks = Array.isArray(data.referenceLinks) && data.referenceLinks.length > 0;
  const hasContent = Boolean((data.extractedText || '').trim()) || Boolean((data.bookSeries || '').trim()) || hasLinks;
  if (!hasContent) return undefined;
  return {
    bookSeries: data.bookSeries,
    fileName: data.fileName,
    fileType: data.fileType,
    fileSizeBytes: data.fileSizeBytes,
    extractedText: (data.extractedText || '').slice(0, MAX_TEXTBOOK_CHARS),
    referenceLinks: hasLinks
      ? data.referenceLinks!.map((lk) => ({
          id: lk.id,
          url: lk.url,
          title: lk.title,
          status: lk.status,
          charCount: lk.charCount,
          extractedText: (lk.extractedText || '').slice(0, 12000),
          errorMessage: lk.errorMessage,
        }))
      : undefined,
  };
}
