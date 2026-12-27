export const APP_VERSION = '1.2.13';
export const APP_RELEASE_DATE = '2026-12-27';
export const APP_BUILD_NAME = 'BHT MATRIX • Phiên bản GDPT 2018 • Web & Windows';

/**
 * Kho lưu trữ GitHub mặc định của tác giả (dạng "owner/repo" hoặc "https://github.com/owner/repo").
 * Khi được gắn vào đây, người dùng chỉ cần bấm nút "Cập nhật phần mềm" là hệ thống tự kiểm tra
 * GitHub Releases / nhánh main của tác giả và tự nâng cấp mà không cần gửi link thủ công.
 */
export const DEFAULT_GITHUB_REPO = 'khtntn01/MA_TRAN';

export const APP_CHANGELOG: string[] = [
  'Tăng tốc 2x–4x tạo đề tương tự ở Menu 2: sinh song song từng mã đề bằng Promise.allSettled (thay vì gộp cả 2–4 đề trong 1 lượt chờ), chỉ gửi PDF/ảnh thu gọn (<= 768px, tối đa 6 ảnh) khi đề gốc có dấu hiệu hình vẽ, rút gọn thời gian chờ tối đa PDF khi phân tích (15s trước khi chuyển sang text nhanh) và tăng tốc sửa hình sau khi sinh đề (Nano Banana 2.1, 1K, timeout).',
  'Nâng độ chính xác hình vẽ AI bám sát 100% số liệu & dữ kiện đề bài (quy tắc tính tọa độ SVG trực tiếp, không cắt cụt SVG tham chiếu, gửi đầy đủ ngữ cảnh câu hỏi tới 1.500–1.800 ký tự, đồng bộ prompt chuẩn cho cả server và web tĩnh) và tăng tốc tạo lại ảnh (bổ sung gemini-nano-banana-2.1 tốc độ Flash, xuất nhanh 1K, giới hạn thời gian & bỏ qua tạm model lỗi/quota).',
  'Tăng tốc đột phá bước AI phân tích đề gốc ở Menu 2 (Tạo Đề Tương Tự): bỏ yêu cầu AI chép lại toàn bộ đề khi đã đọc sẵn văn bản từ .docx/.pdf, bật chế độ Thinking tối thiểu (fastMode), thu gọn ảnh xem trước gửi phân tích, trích xuất sẵn text PDF trên trình duyệt và thêm giới hạn thời gian chuyển model dự phòng tự động.',
  'Tăng tốc khởi động phần mềm nhanh gấp nhiều lần (nạp mô-đun nặng theo nhu cầu, tách gói giao diện nhẹ, giữ bộ nhớ đệm trình duyệt và kết nối tức thì khi server sẵn sàng).',
  'Nâng cấp AI ưu tiên model mới nhất, mạnh nhất và nhanh nhất của Google (Gemini Helium, Gemini 4 Neon, Gemini 4 Carbon) với chế độ phản hồi tốc độ cao.',
  'Khắc phục lỗi đã kích hoạt Key bản quyền mới thành công nhưng giao diện và các tính năng vẫn giữ trạng thái hết hạn của Key cũ trong bộ nhớ đệm.',
  'Tinh gọn khung Kích hoạt bản quyền trong Menu Mời ly cafe (bỏ mục Cài đặt Google Sheet /exec, giữ kết nối bản quyền trực tuyến tự động).',
  'Khóa sử dụng phần mềm khi hết hạn dùng thử (7 ngày) hoặc khi Key bản quyền hết hạn/bị khóa — chỉ mở lại khi nhập Key mới hoặc tác giả gia hạn trên Google Sheet; lưu neo đa lớp chống gỡ bỏ cài đặt lại để lấy thêm lượt dùng thử.',
  'Giữ nguyên 100% nội dung Yêu cầu cần đạt (YCCĐ) người dùng đã nhập trong Bảng đặc tả (không tự ý thêm bớt); khi không nhập YCCĐ và có tải Sách giáo khoa / tài liệu chương trình, AI tự trích xuất YCCĐ đúng môn, đúng lớp bằng ngôn ngữ phổ thông (không dùng từ hàn lâm) và nâng cấp ưu tiên model Gemini 4 Carbon / Nano Banana 3.',
  'Khắc phục lỗi "Không tìm thấy đường dẫn API (POST /api/license/activate)" khi kích hoạt bản quyền bằng cơ chế tự động kết nối trực tiếp Google Sheet khi Web tĩnh hoặc server chưa khởi động lại.',
  'Tinh gọn giao diện Menu 6 (bỏ phần hướng dẫn Google Sheet kỹ thuật), giữ gọn khung Thông tin & Kích hoạt bản quyền kết nối sẵn hệ thống tác giả.',
  'Chuẩn hóa Bản đặc tả CT GDPT 2018 đúng từng môn học, khối lớp (Công nghệ 6–8, Tin học 6–9, Toán, KHTN...) và bỏ từ ngữ hàn lâm.',
  'Khắc phục triệt để lỗi xuất file Word (.docx) bị mất hình vẽ SVG hoặc ảnh web ngoài (chuẩn hóa XML SVG và bổ sung proxy tải ảnh).',
  'Nâng cao độ chính xác của hình vẽ đề bài và tự động bổ sung hình vẽ minh họa chi tiết cho phần Đáp án tự luận.',
];

export const UPDATE_MANIFEST_STORAGE_KEY = 'matrix_app_update_manifest_url';

export interface UpdateManifest {
  version: string;
  releaseDate?: string;
  notes?: string[];
  downloadUrl?: string;
  packageZipUrl?: string;
  webUrl?: string;
}

/**
 * Tách "owner/repo" từ URL GitHub hoặc chuỗi "owner/repo".
 */
export function parseGitHubRepoSlug(input: string): string | null {
  const trimmed = String(input || '').trim();
  if (!trimmed) return null;

  const urlMatch = trimmed.match(/^https?:\/\/(?:www\.)?github\.com\/([A-Za-z0-9_.-]+)\/([A-Za-z0-9_.-]+?)(?:\.git)?(?:\/.*)?$/i);
  if (urlMatch) {
    return `${urlMatch[1]}/${urlMatch[2]}`;
  }

  const slugMatch = trimmed.match(/^([A-Za-z0-9_.-]+)\/([A-Za-z0-9_.-]+)$/);
  if (slugMatch) {
    return `${slugMatch[1]}/${slugMatch[2]}`;
  }

  return null;
}

/**
 * So sánh 2 chuỗi phiên bản SemVer (vd: "1.2.0" vs "1.3.0").
 * Trả về 1 nếu a > b, -1 nếu a < b, 0 nếu bằng nhau.
 */
export function compareVersions(a: string, b: string): number {
  const normalize = (v: string) =>
    String(v || '0.0.0')
      .trim()
      .replace(/^v/i, '')
      .split('-')[0]
      .split('.')
      .map((part) => {
        const n = parseInt(part, 10);
        return Number.isFinite(n) && n >= 0 ? n : 0;
      });

  const pa = normalize(a);
  const pb = normalize(b);
  const len = Math.max(pa.length, pb.length, 3);
  for (let i = 0; i < len; i++) {
    const va = pa[i] ?? 0;
    const vb = pb[i] ?? 0;
    if (va > vb) return 1;
    if (va < vb) return -1;
  }
  return 0;
}

/**
 * Chuẩn hóa JSON trả về từ version.json tùy chỉnh hoặc GitHub Releases API (/releases/latest).
 */
export function normalizeRemoteManifest(raw: any): UpdateManifest | null {
  if (!raw || typeof raw !== 'object') return null;

  // Hỗ trợ định dạng GitHub Releases API (kèm fallback zipball_url khi tác giả không đính kèm file .zip riêng)
  if (typeof raw.tag_name === 'string' && !raw.version) {
    const zipAsset = Array.isArray(raw.assets)
      ? raw.assets.find((a: any) => typeof a?.name === 'string' && a.name.toLowerCase().endsWith('.zip'))
      : null;
    const exeAsset = Array.isArray(raw.assets)
      ? raw.assets.find((a: any) => typeof a?.name === 'string' && a.name.toLowerCase().endsWith('.exe'))
      : null;
    const bodyLines = typeof raw.body === 'string'
      ? raw.body
          .split(/\r?\n/)
          .map((l: string) => l.replace(/^[-*]\s*/, '').trim())
          .filter(Boolean)
          .slice(0, 8)
      : [];

    return {
      version: String(raw.tag_name).replace(/^v/i, '').trim(),
      releaseDate: typeof raw.published_at === 'string' ? raw.published_at.slice(0, 10) : '',
      notes: bodyLines,
      downloadUrl: exeAsset?.browser_download_url || raw.html_url || '',
      packageZipUrl: zipAsset?.browser_download_url || raw.zipball_url || '',
      webUrl: raw.html_url || '',
    };
  }

  if (typeof raw.version !== 'string' || !raw.version.trim()) return null;

  return {
    version: raw.version.replace(/^v/i, '').trim(),
    releaseDate: typeof raw.releaseDate === 'string' ? raw.releaseDate : '',
    notes: Array.isArray(raw.notes)
      ? raw.notes.map((n: any) => String(n).trim()).filter(Boolean)
      : typeof raw.notes === 'string'
      ? raw.notes.split(/\r?\n/).map((s: string) => s.trim()).filter(Boolean)
      : [],
    downloadUrl: typeof raw.downloadUrl === 'string' ? raw.downloadUrl.trim() : '',
    packageZipUrl: typeof raw.packageZipUrl === 'string' ? raw.packageZipUrl.trim() : '',
    webUrl: typeof raw.webUrl === 'string' ? raw.webUrl.trim() : '',
  };
}
