import * as pdfjsLib from 'pdfjs-dist';
import pdfWorkerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url';

let workerConfigured = false;

function ensurePdfWorker() {
  if (!workerConfigured) {
    (pdfjsLib as any).GlobalWorkerOptions.workerSrc = pdfWorkerUrl;
    workerConfigured = true;
  }
}

/**
 * Đọc toàn bộ văn bản của file PDF dung lượng lớn (lên đến hàng trăm MB) ngay trên trình duyệt
 * bằng pdfjs-dist từng trang một mà không cần mã hóa Base64 hay gửi file qua JSON 45MB.
 */
export async function extractPdfTextInBrowser(
  file: File,
  onProgress?: (page: number, totalPages: number) => void,
  maxChars: number = 60000
): Promise<{ text: string; pageCount: number }> {
  ensurePdfWorker();
  const arrayBuffer = await file.arrayBuffer();
  const loadingTask = (pdfjsLib as any).getDocument({ data: new Uint8Array(arrayBuffer) });
  const pdf = await loadingTask.promise;
  const totalPages: number = pdf.numPages || 0;

  const chunks: string[] = [];
  let totalLen = 0;

  for (let p = 1; p <= totalPages; p++) {
    const page = await pdf.getPage(p);
    const content = await page.getTextContent();
    const pageStr = (content.items || [])
      .map((item: any) => (typeof item?.str === 'string' ? item.str : ''))
      .join(' ')
      .replace(/\s+/g, ' ')
      .trim();

    if (pageStr) {
      const formatted = `[Trang ${p}] ${pageStr}`;
      chunks.push(formatted);
      totalLen += formatted.length + 1;
    }

    if (onProgress && (p % 5 === 0 || p === totalPages || p === 1)) {
      onProgress(p, totalPages);
    }

    // Dừng đọc sớm nếu đã thu đủ 180.000 kí tự để giữ tốc độ cực nhanh với sách 400+ trang
    if (totalLen >= maxChars * 3) {
      break;
    }
  }

  try {
    await pdf.destroy();
  } catch (_) {}

  const fullText = chunks.join('\n').trim();
  return {
    text: fullText.slice(0, maxChars),
    pageCount: totalPages,
  };
}
