import { LearningObjectives, TextbookReferenceData } from '../types';

/**
 * Thư viện Yêu cầu cần đạt chuẩn Chương trình Giáo dục phổ thông 2018 (Bộ GD&ĐT)
 * Xây dựng theo Thông tư 32/2018/TT-BGDĐT & Công văn 7991/BGDĐT-GDTrH
 * Phân cấp chính xác theo Môn học, Khối lớp, Chủ đề và Bài học/Đơn vị kiến thức.
 */

export interface GDPTObjectiveTemplate {
  subjects: string[]; // Các môn áp dụng (ví dụ: 'khtn', 'khoa học tự nhiên', 'vật lí')
  grades?: string[]; // Khối lớp áp dụng (ví dụ: ['6', 'lớp 6']) - nếu rỗng thì áp dụng chung
  unitKeywords: string[]; // Các từ khóa bài học bắt buộc/chính xác
  topicKeywords?: string[]; // Các từ khóa chủ đề bổ trợ
  excludeKeywords?: string[]; // Các từ khóa loại trừ để tránh nhận diện sai môn
  objectives: LearningObjectives & { advanced?: string };
}

/**
 * Kiểm tra xem văn bản có chứa từ/cụm từ khóa hay không
 * Với từ ngắn (<= 3 kí tự như 'ph', 'lí', 'gen'), bắt buộc kiểm tra ranh giới từ (word boundary)
 * để tránh việc "phép đo" bị nhận diện nhầm thành "ph" (thang pH acid/base)!
 */
function textMatchesKeyword(text: string, keyword: string): boolean {
  if (!text || !keyword) return false;
  const lowerText = text.toLowerCase();
  const lowerKw = keyword.toLowerCase().trim();

  if (lowerKw.length <= 3) {
    // Dùng regex boundary an toàn với tiếng Việt
    const escaped = lowerKw.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const regex = new RegExp(`(^|[^\\p{L}\\p{N}])${escaped}([^\\p{L}\\p{N}]|$)`, 'u');
    return regex.test(lowerText);
  }

  return lowerText.includes(lowerKw);
}

function extractGradeNumber(gradeStr: string): string {
  const m = (gradeStr || '').match(/\b(1[0-2]|[1-9])\b/);
  return m ? m[1] : '';
}

function subjectMatchesList(normSub: string, allowedSubjects?: string[]): boolean {
  if (!allowedSubjects || allowedSubjects.length === 0 || !normSub) return true;
  if (allowedSubjects.some((sk) => textMatchesKeyword(normSub, sk))) return true;
  // KHTN tích hợp bao gồm Lý - Hóa - Sinh cấp THCS (lớp 6-9)
  const isKhtnSub = normSub.includes('khtn') || normSub.includes('khoa học tự nhiên');
  if (isKhtnSub) {
    return allowedSubjects.some((sk) => ['vật lí', 'hóa học', 'sinh học', 'khtn', 'khoa học tự nhiên'].includes(sk.toLowerCase()));
  }
  return false;
}

/**
 * Tạo chỉ dẫn khóa chặt Môn học + Khối lớp + Đơn vị kiến thức theo Chương trình GDPT 2018
 * dùng chung cho mọi prompt tạo Ma trận, Bản đặc tả, YCCĐ và Đề thi.
 */
export function buildStrictCurriculumLockInstruction(subject: string = '', grade: string = ''): string {
  const cleanSub = (subject || '').trim() || 'đúng môn học đã chọn';
  const cleanGrade = extractGradeNumber(grade) || (grade || '').trim() || 'đúng khối lớp đã chọn';
  return `QUY TẮC KHÓA CHẶT CHƯƠNG TRÌNH GDPT 2018 (CHỐNG NHẦM LẪN LỚP / BÀI):
- CHỈ SỬ DỤNG 100% kiến thức, thuật ngữ, công thức và Yêu cầu cần đạt (YCCĐ) thuộc đúng MÔN "${cleanSub}" – LỚP ${cleanGrade} theo Thông tư 32/2018/TT-BGDĐT (CT GDPT 2018).
- TUYỆT ĐỐI KHÔNG lấy chủ đề, đơn vị kiến thức, YCCĐ hoặc câu hỏi của LỚP KHÁC (dù có tên mạch kiến thức tương đồng) hoặc của MÔN KHÁC:
  + Ví dụ cảnh báo: Tin học 6/7/8/9 đều có mạch "Máy tính và cộng đồng", "Tổ chức lưu trữ"; Toán 7/8/9/10/12 đều có "Hàm số", "Tam giác", "Thống kê"; KHTN 6/7/8/9 đều có "Ánh sáng", "Điện", "Chất", "Vật sống" — BẮT BUỘC đối chiếu đúng chuẩn LỚP ${cleanGrade} (VD: Hàm số lớp 8 là hàm số bậc nhất y = ax + b, KHÔNG lấy parabol lớp 9 hay cực trị lớp 12; Ánh sáng lớp 7 là phản xạ gương phẳng, KHÔNG lấy thấu kính lớp 9; Điện lớp 8 là mạch điện & I, U, KHÔNG lấy định luật Ohm lớp 9).
- ĐỒNG BỘ 1-1 TỪNG DÒNG: Ở mỗi dòng của Ma trận và Bản đặc tả, trường learningObjectives CHỈ ĐƯỢC VIẾT YCCĐ cho CHÍNH unitName của dòng đó (không chép YCCĐ của bài khác/lớp khác); và từng câu hỏi trong đề thi PHẢI bám sát đúng unitName + learningObjectives của hàng đó ở Lớp ${cleanGrade}.`;
}

/**
 * Tạo đoạn hướng dẫn ưu tiên tối đa nội dung Sách giáo khoa do người dùng cung cấp / tải lên
 */
export function buildTextbookReferenceInstruction(
  textbookData?: Partial<TextbookReferenceData> | null,
  subject: string = '',
  grade: string = ''
): string {
  if (!textbookData) return '';
  const series = (textbookData.bookSeries || '').trim();
  const fileName = (textbookData.fileName || '').trim();
  const rawText = (textbookData.extractedText || '').trim();
  const hasPdfBinary = Boolean(textbookData.base64Data);
  const links = Array.isArray(textbookData.referenceLinks) ? textbookData.referenceLinks : [];
  if (!series && !rawText && !hasPdfBinary && links.length === 0) return '';

  const cleanSub = (subject || '').trim();
  const cleanGrade = extractGradeNumber(grade) || (grade || '').trim();
  const clippedText = rawText.length > 45000 ? `${rawText.slice(0, 45000)}\n...(đã rút gọn)...` : rawText;

  const lines: string[] = [
    `DỮ LIỆU SÁCH GIÁO KHOA THAM KHẢO DO GIÁO VIÊN CUNG CẤP (ƯU TIÊN SỐ 1 — BẮT BUỘC ĐỐI CHIẾU):`,
  ];
  if (series) {
    lines.push(`- Bộ sách giáo khoa: ${series}${cleanSub ? ` (Môn ${cleanSub}` : ''}${cleanGrade ? `${cleanSub ? ' - ' : ' ('}Lớp ${cleanGrade})` : cleanSub ? ')' : ''}.`);
  }
  if (fileName) {
    lines.push(`- Tài liệu SGK đính kèm: "${fileName}".`);
  }
  if (links.length > 0) {
    lines.push(`- Đường dẫn (Link) tài liệu / SGK tham khảo giáo viên đã gắn:`);
    links.forEach((lk, i) => {
      lines.push(`  ${i + 1}. ${lk.title ? `${lk.title} — ` : ''}${lk.url}`);
      if (lk.extractedText && lk.extractedText.trim() && !clippedText.includes(lk.extractedText.trim().slice(0, 80))) {
        lines.push(`     Nội dung đọc từ link: ${lk.extractedText.trim().slice(0, 8000)}`);
      }
    });
  }
  if (clippedText) {
    lines.push(`- NỘI DUNG TRÍCH XUẤT TỪ SÁCH GIÁO KHOA (CHỈ ĐƯỢC dùng kiến thức, khái niệm, phân loại, ví dụ và thuật ngữ đúng với nội dung SGK dưới đây; TUYỆT ĐỐI KHÔNG tự ý thêm nội dung của lớp khác hay bộ sách khác trái với SGK này):`);
    lines.push(`"""\n${clippedText}\n"""`);
  } else if (hasPdfBinary) {
    lines.push(`- Đã đính kèm file PDF Sách giáo khoa. Hãy đọc trực tiếp nội dung từ file PDF đính kèm và bám sát 100% kiến thức, bài học và thuật ngữ trong SGK đó.`);
  }
  return lines.join('\n');
}

// KHO CƠ SỞ DỮ LIỆU CHUẨN CT GDPT 2018
export const SAMPLE_OBJECTIVES_DATABASE: GDPTObjectiveTemplate[] = [
  // =========================================================================
  // 1. KHOA HỌC TỰ NHIÊN LỚP 6 (KHTN 6)
  // =========================================================================
  {
    subjects: ['khtn', 'khoa học tự nhiên', 'vật lí'],
    grades: ['6', 'lớp 6'],
    unitKeywords: ['đo nhiệt độ', 'nhiệt độ', 'nhiệt kế', 'thang nhiệt độ', 'celsius', 'thang nhiệt độ celsius'],
    excludeKeywords: ['acid', 'base', 'oxide', 'muối', 'phản ứng hóa học'],
    objectives: {
      recognition: '- Lấy được ví dụ chứng tỏ giác quan của chúng ta có thể cảm nhận sai về nhiệt độ của các vật.\n- Nêu được cách đo, đơn vị đo nhiệt độ (độ C trong thang Celsius, độ K trong thang Kelvin) và dụng cụ thường dùng để đo nhiệt độ (nhiệt kế thuỷ ngân, nhiệt kế rượu, nhiệt kế y tế điện tử,...).\n- Xác định được giới hạn đo (GHĐ) và độ chia nhỏ nhất (ĐCNN) của các loại nhiệt kế thông dụng.',
      comprehension: '- Hiểu và mô tả được nguyên tắc hoạt động cơ bản của nhiệt kế (dựa trên sự giãn nở vì nhiệt của chất lỏng hoặc cảm biến điện tử).\n- Lựa chọn được loại nhiệt kế phù hợp để đo nhiệt độ của một đối tượng cụ thể (nhiệt độ cơ thể, nước sôi, không khí phòng,...).\n- Chỉ ra được cách đặt nhiệt kế, vị trí đặt mắt và cách đọc số chỉ nhiệt kế đúng cách để tránh sai số.',
      application: '- Vận dụng thực hiện đúng các bước thực hành đo nhiệt độ của cơ thể người hoặc cốc nước bằng nhiệt kế an toàn.\n- Vận dụng kiến thức về đo nhiệt độ để theo dõi sức khỏe thân nhiệt và biết cách xử lí an toàn khi nhiệt kế thuỷ ngân bị vỡ.',
    },
  },
  {
    subjects: ['khtn', 'khoa học tự nhiên', 'vật lí'],
    grades: ['6', 'lớp 6'],
    unitKeywords: ['đo chiều dài', 'chiều dài', 'thước', 'thước cuộn', 'thước kẹp', 'thước kẻ'],
    objectives: {
      recognition: '- Nêu được đơn vị đo chiều dài trong hệ SI (mét - m) và các ước số, bội số thường dùng (mm, cm, km).\n- Nhận biết được các dụng cụ đo chiều dài thông dụng (thước thẳng, thước cuộn, thước dây, thước kẹp).\n- Xác định được GHĐ và ĐCNN của dụng cụ đo chiều dài.',
      comprehension: '- Lựa chọn được thước đo có GHĐ và ĐCNN phù hợp với kích thước của vật cần đo.\n- Trình bày được quy trình đo chiều dài: ước lượng, đặt thước, đặt mắt đọc kết quả và ghi nhận sai số.',
      application: '- Vận dụng thực hiện đúng quy trình đo chiều dài của các vật mẫu (bàn học, quyển sách, sân trường,...).',
    },
  },
  {
    subjects: ['khtn', 'khoa học tự nhiên', 'vật lí'],
    grades: ['6', 'lớp 6'],
    unitKeywords: ['đo khối lượng', 'khối lượng', 'cân', 'cân đồng hồ', 'cân điện tử', 'cân roberval'],
    objectives: {
      recognition: '- Nêu được đơn vị đo khối lượng trong hệ SI (kilôgam - kg) và các đơn vị thường gặp (gam, tấn, tạ, yến).\n- Nhận biết được các loại cân thông dụng (cân đồng hồ, cân điện tử, cân y tế, cân Roberval).\n- Xác định được GHĐ và ĐCNN của cân.',
      comprehension: '- Hiểu được ý nghĩa của khối lượng là lượng chất chứa trong vật.\n- Lựa chọn được loại cân phù hợp và mô tả đúng quy trình hiệu chỉnh cân, đặt vật và đọc kết quả đo.',
      application: '- Vận dụng thực hành đo khối lượng của vật phẩm trong phòng thí nghiệm hoặc đời sống gia đình.',
    },
  },
  {
    subjects: ['khtn', 'khoa học tự nhiên', 'vật lí'],
    grades: ['6', 'lớp 6'],
    unitKeywords: ['đo thời gian', 'thời gian', 'đồng hồ', 'đồng hồ bấm giây'],
    objectives: {
      recognition: '- Nêu được đơn vị đo thời gian trong hệ SI (giây - s) và các đơn vị phút, giờ, ngày, năm.\n- Nhận biết các loại đồng hồ đo thời gian (đồng hồ đeo tay, đồng hồ treo tường, đồng hồ bấm giây điện tử).',
      comprehension: '- Lựa chọn và sử dụng được đồng hồ bấm giây để đo khoảng thời gian diễn ra một sự kiện, hoạt động thể thao hoặc chuyển động.',
      application: '- Thực hiện đúng các bước đo thời gian di chuyển của một vật thể hoặc bạn học trong tiết thực hành.',
    },
  },
  {
    subjects: ['khtn', 'khoa học tự nhiên', 'hóa học'],
    grades: ['6', 'lớp 6'],
    unitKeywords: ['các thể của chất', 'thể của chất', 'chuyển thể', 'sự nóng chảy', 'đông đặc', 'bay hơi', 'ngưng tụ', 'sự sôi'],
    objectives: {
      recognition: '- Nhận biết được 3 thể cơ bản của chất: rắn, lỏng, khí (gas) và nêu được ví dụ thực tế.\n- Nêu được các khái niệm về sự chuyển thể: nóng chảy, đông đặc, bay hơi, ngưng tụ, sôi.',
      comprehension: '- Phân biệt được các đặc điểm về hình dạng, thể tích và khả năng bị nén của chất ở 3 thể rắn, lỏng, khí.\n- Giải thích được các hiện tượng chuyển thể của nước và các chất trong tự nhiên (vòng tuần hoàn của nước, sương mù, đun sôi nước).',
      application: '- Vận dụng giải thích các ứng dụng thực tế: làm đá, phơi quần áo, thu hoạch muối ăn, hàn kim loại.',
    },
  },
  {
    subjects: ['khtn', 'khoa học tự nhiên', 'hóa học'],
    grades: ['6', 'lớp 6'],
    unitKeywords: ['oxygen', 'không khí', 'oxi', 'ô nhiễm không khí'],
    objectives: {
      recognition: '- Nêu được một số tính chất vật lí cơ bản của oxygen (trạng thái, màu sắc, mùi, tính tan trong nước).\n- Nhận biết được thành phần chính của không khí (khoảng 78% nitrogen, 21% oxygen, 1% carbon dioxide, hơi nước và khí khác).',
      comprehension: '- Trình bày được tầm quan trọng của oxygen đối với sự sống (hô hấp của sinh vật) và sự cháy (đốt nhiên liệu).\n- Phân tích được nguyên nhân gây ô nhiễm không khí và tác hại của nó đối với sức khỏe con người và môi trường.',
      application: '- Đề xuất và thực hiện được các hành động cụ thể để bảo vệ môi trường không khí trong lành tại trường học và nơi cư trú.',
    },
  },
  {
    subjects: ['khtn', 'khoa học tự nhiên', 'hóa học'],
    grades: ['6', 'lớp 6'],
    unitKeywords: ['tách chất', 'hỗn hợp', 'lọc', 'cô cạn', 'chiết'],
    objectives: {
      recognition: '- Phân biệt được chất tinh khiết và hỗn hợp; hỗn hợp đồng nhất và hỗn hợp không đồng nhất.\n- Nêu được nguyên tắc của một số phương pháp tách chất đơn giản: lọc, cô cạn, chiết.',
      comprehension: '- Giải thích được vì sao có thể sử dụng phương pháp lọc, cô cạn hoặc chiết để tách riêng các chất ra khỏi hỗn hợp cụ thể.',
      application: '- Vận dụng thực hiện được các thí nghiệm tách cát khỏi nước (lọc), tách muối ra khỏi dung dịch nước muối (cô cạn), làm sạch nước sinh hoạt đơn giản.',
    },
  },
  {
    subjects: ['khtn', 'khoa học tự nhiên', 'sinh học'],
    grades: ['6', 'lớp 6'],
    unitKeywords: ['tế bào', 'cấu tạo tế bào', 'tế bào nhân sơ', 'tế bào nhân thực', 'kính hiển vi'],
    objectives: {
      recognition: '- Nêu được khái niệm tế bào là đơn vị cơ sở của mọi sinh vật sống; kích thước và hình dạng đa dạng của tế bào.\n- Nhận biết và gọi tên được các thành phần chính của tế bào: màng sinh chất, tế bào chất, nhân hoặc vùng nhân.',
      comprehension: '- Phân biệt được tế bào nhân sơ và tế bào nhân thực; tế bào thực vật (có thành tế bào, lục lạp, không bào lớn) và tế bào động vật.\n- Trình bày được sự lớn lên và phân chia của tế bào và ý nghĩa đối với sự lớn lên của sinh vật.',
      application: '- Vận dụng quan sát và vẽ được hình ảnh tế bào biểu bì vảy hành hoặc tế bào niêm mạc miệng dưới kính hiển vi quang học.',
    },
  },
  {
    subjects: ['khtn', 'khoa học tự nhiên', 'sinh học'],
    grades: ['6', 'lớp 6'],
    unitKeywords: ['từ tế bào đến cơ thể', 'mô', 'cơ quan', 'hệ cơ quan', 'cơ thể đơn bào', 'cơ thể đa bào'],
    objectives: {
      recognition: '- Nhận biết và phân biệt được cơ thể đơn bào (trùng roi, vi khuẩn) và cơ thể đa bào (cây xanh, người).\n- Kể tên được các cấp tổ chức của cơ thể đa bào: tế bào → mô → cơ quan → hệ cơ quan → cơ thể.',
      comprehension: '- Phân tích được mối quan hệ mật thiết giữa các cấp tổ chức sống trong việc duy trì sự sống của cơ thể sinh vật.',
      application: '- Chỉ ra được vị trí và chức năng của các cơ quan chính trên sơ đồ cơ thể người và thực vật.',
    },
  },
  {
    subjects: ['khtn', 'khoa học tự nhiên', 'sinh học'],
    grades: ['6', 'lớp 6'],
    unitKeywords: ['đa dạng thế giới sống', 'virus', 'vi khuẩn', 'nấm', 'thực vật', 'động vật', 'đa dạng sinh học'],
    objectives: {
      recognition: '- Nhận biết được hình thái cơ bản của virus, vi khuẩn, các nhóm nấm, thực vật và động vật (có xương sống, không xương sống).\n- Nêu được vai trò và tác hại của vi sinh vật, nấm trong tự nhiên và đời sống.',
      comprehension: '- Phân tích được nguyên nhân làm suy giảm đa dạng sinh học và hậu quả của việc mất cân bằng sinh thái.',
      application: '- Đề xuất các biện pháp cụ thể bảo vệ đa dạng sinh học và giữ gìn vệ sinh phòng tránh các bệnh do virus, vi khuẩn gây ra.',
    },
  },
  {
    subjects: ['khtn', 'khoa học tự nhiên', 'vật lí'],
    grades: ['6', 'lớp 6'],
    unitKeywords: ['lực', 'lực tiếp xúc', 'lực không tiếp xúc', 'trọng lực', 'khối lượng và trọng lượng', 'lực ma sát', 'lực cản'],
    objectives: {
      recognition: '- Nhận biết được tác dụng của lực (làm biến đổi chuyển động hoặc làm biến dạng vật); đơn vị đo lực (Niutơn - N).\n- Phân biệt được lực tiếp xúc và lực không tiếp xúc; lực ma sát trượt, ma sát nghỉ; trọng lực.',
      comprehension: '- Biểu diễn được lực bằng một mũi tên có gốc, hướng và độ dài theo tỉ xích.\n- Phân biệt được khối lượng (lượng chất) và trọng lượng (độ lớn trọng lực, P = 10m).',
      application: '- Giải thích được các hiện tượng thực tế liên quan đến lực ma sát (tăng/giảm ma sát khi đi lại, lốp xe) và lực cản của nước/không khí.',
    },
  },
  {
    subjects: ['khtn', 'khoa học tự nhiên', 'vật lí'],
    grades: ['6', 'lớp 6'],
    unitKeywords: ['năng lượng', 'các dạng năng lượng', 'bảo toàn năng lượng', 'năng lượng tái tạo', 'năng lượng hao phí'],
    objectives: {
      recognition: '- Kể tên được các dạng năng lượng phổ biến: động năng, thế năng, nhiệt năng, quang năng, hóa năng, điện năng.\n- Phát biểu được định luật bảo toàn năng lượng: năng lượng không tự sinh ra cũng không tự mất đi, chỉ chuyển hóa từ dạng này sang dạng khác.',
      comprehension: '- Phân tích được sự chuyển hóa năng lượng trong các hiện tượng tự nhiên và thiết bị gia đình (quạt điện, bóng đèn, bếp điện).\n- Phân biệt được năng lượng có ích và năng lượng hao phí; năng lượng tái tạo và không tái tạo.',
      application: '- Đề xuất và thực hiện các biện pháp sử dụng điện và năng lượng tiết kiệm, hiệu quả trong gia đình và trường học.',
    },
  },

  // =========================================================================
  // 2. KHOA HỌC TỰ NHIÊN LỚP 7 (KHTN 7)
  // =========================================================================
  {
    subjects: ['khtn', 'khoa học tự nhiên'],
    grades: ['7', 'lớp 7'],
    unitKeywords: ['phương pháp và kĩ năng học tập', 'phương pháp và kỹ năng học tập', 'phương pháp tìm hiểu tự nhiên', 'kĩ năng tiến trình', 'cổng quang điện', 'đồng hồ đo thời gian hiện số'],
    objectives: {
      recognition: '- Trình bày được một số phương pháp và kĩ năng trong học tập môn Khoa học tự nhiên.\n- Nhận biết được chức năng của cổng quang điện và đồng hồ đo thời gian hiện số.',
      comprehension: '- Thực hiện được các kĩ năng tiến trình: quan sát, phân loại, liên kết, đo, dự báo.\n- Sử dụng được một số dụng cụ đo trong nội dung môn Khoa học tự nhiên 7.',
      application: '- Làm được báo cáo, thuyết trình một vấn đề khoa học đã tìm hiểu theo quy trình tìm hiểu tự nhiên.',
      advanced: '- Thiết kế và thực hiện được kế hoạch tìm hiểu một hiện tượng tự nhiên trong thực tiễn theo đúng các bước phương pháp tìm hiểu tự nhiên.',
    },
  },
  {
    subjects: ['khtn', 'khoa học tự nhiên', 'hóa học'],
    grades: ['7', 'lớp 7'],
    unitKeywords: ['nguyên tử', 'mô hình nguyên tử', 'rutherford', 'hạt nhân', 'vỏ nguyên tử', 'khối lượng nguyên tử'],
    excludeKeywords: ['bảng tuần hoàn', 'chu kì', 'liên kết', 'hóa trị'],
    objectives: {
      recognition: '- Trình bày được mô hình nguyên tử của Rutherford – Bohr (mô hình sắp xếp electron trong các lớp vỏ nguyên tử).\n- Nêu được khối lượng của một nguyên tử coi như bằng tổng khối lượng của các proton và neutron có trong hạt nhân nguyên tử đó (đơn vị amu).',
      comprehension: '- Giải thích được vì sao nguyên tử trung hòa về điện (số proton trong hạt nhân bằng số electron ở vỏ nguyên tử).\n- Xác định được số proton, số electron, số lớp electron và số electron lớp ngoài cùng từ sơ đồ cấu tạo nguyên tử.',
      application: '- Tính được khối lượng nguyên tử theo đơn vị amu dựa vào số lượng hạt proton và neutron trong hạt nhân.\n- Vẽ được mô hình cấu tạo nguyên tử Rutherford – Bohr của một số nguyên tố có Z ≤ 20.',
      advanced: '- Xác định được thành phần cấu tạo nguyên tử (số hạt proton, neutron, electron) từ tổng số hạt và mối liên hệ giữa các loại hạt trong nguyên tử.',
    },
  },
  {
    subjects: ['khtn', 'khoa học tự nhiên', 'hóa học'],
    grades: ['7', 'lớp 7'],
    unitKeywords: ['nguyên tố hóa học', 'kí hiệu hóa học', 'tên nguyên tố'],
    excludeKeywords: ['bảng tuần hoàn', 'chu kì', 'liên kết', 'hóa trị'],
    objectives: {
      recognition: '- Phát biểu được khái niệm về nguyên tố hoá học và kí hiệu nguyên tố hoá học.\n- Đọc được tên của 20 nguyên tố đầu tiên trong bảng tuần hoàn theo danh pháp quốc tế IUPAC.',
      comprehension: '- Viết được kí hiệu hoá học của 20 nguyên tố đầu tiên trong bảng tuần hoàn.\n- Giải thích được các nguyên tử thuộc cùng một nguyên tố hoá học đều có cùng số proton trong hạt nhân.',
      application: '- Phân biệt được kí hiệu nguyên tố hoá học với công thức phân tử và sử dụng kí hiệu hoá học để biểu diễn nguyên tử của nguyên tố.',
      advanced: '- Vận dụng kiến thức về nguyên tố hoá học để tìm hiểu thành phần các nguyên tố thiết yếu trong cơ thể người và vỏ Trái Đất.',
    },
  },
  {
    subjects: ['khtn', 'khoa học tự nhiên', 'hóa học'],
    grades: ['7', 'lớp 7'],
    unitKeywords: ['sơ lược về bảng tuần hoàn', 'sơ lược bảng tuần hoàn', 'bảng tuần hoàn', 'ô nguyên tố', 'chu kì', 'nhóm'],
    objectives: {
      recognition: '- Nêu được các nguyên tắc xây dựng bảng tuần hoàn các nguyên tố hoá học.\n- Mô tả được cấu tạo bảng tuần hoàn gồm: ô nguyên tố, chu kì, nhóm.',
      comprehension: '- Sử dụng được bảng tuần hoàn để chỉ ra các nhóm nguyên tố kim loại, các nhóm nguyên tố phi kim, nhóm nguyên tố khí hiếm.\n- Giải thích được mối liên hệ giữa vị trí (ô, chu kì, nhóm) với cấu tạo nguyên tử của nguyên tố.',
      application: '- Từ số thứ tự ô, chu kì, nhóm hoặc cấu tạo nguyên tử, xác định được vị trí và tính chất cơ bản (kim loại, phi kim, khí hiếm) của nguyên tố trong 20 nguyên tố đầu.',
      advanced: '- So sánh và dự đoán tính chất cơ bản của nguyên tố dựa vào vị trí trong bảng tuần hoàn và cấu tạo lớp vỏ electron.',
    },
  },
  {
    subjects: ['khtn', 'khoa học tự nhiên', 'hóa học'],
    grades: ['7', 'lớp 7'],
    unitKeywords: ['phân tử', 'đơn chất', 'hợp chất', 'khối lượng phân tử'],
    excludeKeywords: ['liên kết ion', 'liên kết cộng hóa trị', 'quy tắc hóa trị'],
    objectives: {
      recognition: '- Nêu được khái niệm phân tử, đơn chất, hợp chất.\n- Đưa ra được một số ví dụ về đơn chất và hợp chất thông dụng trong đời sống.',
      comprehension: '- Phân biệt được đơn chất và hợp chất dựa vào thành phần nguyên tố hoá học tạo nên chất.\n- Trình bày được cách tính khối lượng phân tử của một chất theo đơn vị amu.',
      application: '- Tính được khối lượng phân tử của các đơn chất và hợp chất cụ thể theo đơn vị amu.',
      advanced: '- Xác định được nguyên tố hoá học chưa biết trong phân tử hợp chất khi biết khối lượng phân tử và tỉ lệ các nguyên tử trong phân tử.',
    },
  },
  {
    subjects: ['khtn', 'khoa học tự nhiên', 'hóa học'],
    grades: ['7', 'lớp 7'],
    unitKeywords: ['liên kết hóa học', 'liên kết ion', 'liên kết cộng hóa trị', 'vỏ bền vững', 'khí hiếm'],
    objectives: {
      recognition: '- Nêu được mô hình sắp xếp electron trong vỏ nguyên tử của một số nguyên tố khí hiếm.\n- Nêu được khái niệm liên kết ion và liên kết cộng hoá trị.',
      comprehension: '- Trình bày được sự hình thành liên kết ion theo nguyên tắc cho và nhận electron để tạo ra ion mang điện tích trái dấu hút nhau.\n- Chỉ ra được sự hình thành liên kết cộng hoá trị theo nguyên tắc dùng chung electron để tạo ra lớp vỏ electron bền vững giống nguyên tố khí hiếm.',
      application: '- Vẽ sơ đồ và giải thích được sự hình thành liên kết ion (trong phân tử NaCl, MgO) và liên kết cộng hoá trị (trong phân tử H2, Cl2, NH3, H2O, CO2, N2).\n- Phân biệt được một số tính chất cơ bản của chất ion và chất cộng hoá trị.',
      advanced: '- Giải thích được sự khác biệt về nhiệt độ nóng chảy, nhiệt độ sôi và khả năng dẫn điện của hợp chất ion so với hợp chất cộng hoá trị trong thực tế.',
    },
  },
  {
    subjects: ['khtn', 'khoa học tự nhiên', 'hóa học'],
    grades: ['7', 'lớp 7'],
    unitKeywords: ['hóa trị', 'công thức hóa học', 'quy tắc hóa trị', 'phần trăm khối lượng'],
    objectives: {
      recognition: '- Trình bày được khái niệm về hoá trị (đối với chất cộng hoá trị); cách viết công thức hoá học.\n- Viết được công thức hoá học của một số chất và hợp chất đơn giản thông dụng.\n- Nêu được mối quan hệ giữa hoá trị của nguyên tố với công thức hoá học; phát biểu được quy tắc hoá trị.',
      comprehension: '- Giải thích được ý nghĩa của công thức hoá học của đơn chất và hợp chất.\n- Tính được hoá trị của nguyên tố trong hợp chất theo quy tắc hoá trị.',
      application: '- Lập được công thức hoá học của hợp chất khi biết hoá trị của các nguyên tố hoặc nhóm nguyên tử.\n- Tính được phần trăm (%) khối lượng của các nguyên tố trong hợp chất khi biết công thức hoá học của hợp chất.',
      advanced: '- Xác định được công thức hoá học của hợp chất khi biết phần trăm (%) khối lượng của các nguyên tố và khối lượng phân tử của hợp chất.',
    },
  },
  {
    subjects: ['khtn', 'khoa học tự nhiên', 'vật lí'],
    grades: ['7', 'lớp 7'],
    unitKeywords: ['tốc độ chuyển động', 'tính tốc độ', 'tốc độ'],
    excludeKeywords: ['đo tốc độ', 'dụng cụ đo tốc độ', 'đồ thị', 'quãng đường - thời gian', 'quãng đường thời gian', 'đồ thị s - t', 'đồ thị s-t'],
    objectives: {
      recognition: '- Nêu được ý nghĩa vật lí của tốc độ là đại lượng đặc trưng cho mức độ nhanh hay chậm của chuyển động.\n- Viết được công thức tính tốc độ v = s/t (tốc độ = quãng đường vật đi / thời gian đi quãng đường đó).\n- Liệt kê được một số đơn vị đo tốc độ thường dùng (m/s, km/h).',
      comprehension: '- Đổi được đơn vị tốc độ giữa m/s và km/h; giải thích được ý nghĩa các số chỉ tốc độ trên tốc kế và biển báo giao thông.\n- So sánh được tốc độ chuyển động của các vật khác nhau dựa vào quãng đường đi được trong cùng một khoảng thời gian hoặc thời gian đi hết cùng một quãng đường.',
      application: '- Từ tốc độ dự đoán được quãng đường vật đi được trong khoảng thời gian t hoặc thời gian để vật đi hết quãng đường s.\n- Vận dụng công thức v = s/t để giải các bài tập tính tốc độ, quãng đường và thời gian chuyển động.',
      advanced: '- Giải được bài toán tính tốc độ trung bình của vật chuyển động trên nhiều đoạn đường khác nhau và bài toán xác định khoảng cách an toàn khi tham gia giao thông.',
    },
  },
  {
    subjects: ['khtn', 'khoa học tự nhiên', 'vật lí'],
    grades: ['7', 'lớp 7'],
    unitKeywords: ['đo tốc độ', 'dụng cụ đo tốc độ', 'thiết bị bắn tốc độ'],
    excludeKeywords: ['đồ thị', 'quãng đường - thời gian', 'quãng đường thời gian'],
    objectives: {
      recognition: '- Nhận biết và kể tên được các dụng cụ đo tốc độ thông dụng trong phòng thực hành và trong thực tế (đồng hồ bấm giây kết hợp thước đo, cổng quang điện kết hợp đồng hồ đo thời gian hiện số, thiết bị bắn tốc độ).',
      comprehension: '- Mô tả được sơ lược cách đo tốc độ bằng đồng hồ bấm giây và bằng cổng quang điện trong dụng cụ thực hành ở nhà trường.\n- Giải thích được nguyên tắc hoạt động cơ bản của thiết bị “bắn tốc độ” dùng để kiểm tra tốc độ các phương tiện giao thông đường bộ.',
      application: '- Xử lí được bảng số liệu kết quả đo quãng đường s và thời gian t từ thí nghiệm thực hành để tính tốc độ chuyển động của vật.',
      advanced: '- Đề xuất được phương án thí nghiệm đo tốc độ chuyển động của một vật nhỏ trong phòng thực hành và phân tích các nguyên nhân gây sai số phép đo.',
    },
  },
  {
    subjects: ['khtn', 'khoa học tự nhiên', 'vật lí'],
    grades: ['7', 'lớp 7'],
    unitKeywords: ['đồ thị quãng đường - thời gian', 'đồ thị quãng đường thời gian', 'đồ thị quãng đường', 'quãng đường thời gian', 'quãng đường - thời gian', 'đồ thị s - t', 'đồ thị s-t'],
    excludeKeywords: ['sóng âm', 'ô nhiễm tiếng ồn'],
    objectives: {
      recognition: '- Nhận biết được đồ thị quãng đường – thời gian của chuyển động thẳng; chỉ ra được trục thời gian (trục hoành Ot) và trục quãng đường (trục tung Os).\n- Nhận dạng được đường biểu diễn đồ thị quãng đường – thời gian khi vật chuyển động thẳng đều và khi vật đứng yên.',
      comprehension: '- Từ đồ thị quãng đường – thời gian cho trước, tìm được quãng đường vật đi được (hoặc tốc độ, hay thời gian chuyển động của vật).\n- Dựa vào đồ thị quãng đường – thời gian, mô tả được chuyển động của vật qua từng giai đoạn và so sánh được tốc độ qua độ dốc của đồ thị.',
      application: '- Vẽ được đồ thị quãng đường – thời gian cho chuyển động thẳng từ bảng số liệu cho trước.\n- Vận dụng đồ thị quãng đường – thời gian để tính tốc độ của vật trên từng giai đoạn chuyển động.',
      advanced: '- Khai thác đồ thị quãng đường – thời gian của hai vật chuyển động để xác định vị trí, thời điểm hai vật gặp nhau và giải bài toán thực tiễn về an toàn giao thông.',
    },
  },
  {
    subjects: ['khtn', 'khoa học tự nhiên', 'vật lí'],
    grades: ['7', 'lớp 7'],
    unitKeywords: ['âm thanh', 'sóng âm', 'độ to', 'độ cao', 'phản xạ âm', 'tiếng vang', 'ô nhiễm tiếng ồn'],
    objectives: {
      recognition: '- Nêu được nguồn âm là các vật dao động; sóng âm truyền được trong chất rắn, lỏng, khí (không truyền được trong chân không).\n- Nhận biết mối quan hệ giữa dao động nhanh/chậm với tần số và độ cao của âm; biên độ dao động với độ to của âm.',
      comprehension: '- Giải thích được hiện tượng phản xạ âm, sự hình thành tiếng vang trong hang động hoặc phòng lớn.\n- Phân tích được các biểu hiện và tác hại của ô nhiễm tiếng ồn.',
      application: '- Đề xuất và thực hiện các giải pháp chống ô nhiễm tiếng ồn cho phòng học hoặc khu dân cư (trồng cây, làm tường cách âm).',
    },
  },
  {
    subjects: ['khtn', 'khoa học tự nhiên', 'vật lí'],
    grades: ['7', 'lớp 7'],
    unitKeywords: ['ánh sáng', 'sự phản xạ ánh sáng', 'định luật phản xạ', 'gương phẳng', 'ảnh của vật qua gương phẳng'],
    objectives: {
      recognition: '- Nhận biết được hiện tượng phản xạ ánh sáng; nêu được định nghĩa tia tới, tia phản xạ, pháp tuyến, góc tới, góc phản xạ.\n- Phát biểu được định luật phản xạ ánh sáng: tia phản xạ nằm trong mặt phẳng tới, góc phản xạ bằng góc tới (i\' = i).',
      comprehension: '- Mô tả được đặc điểm của ảnh tạo bởi gương phẳng (ảnh ảo, lớn bằng vật, khoảng cách từ ảnh đến gương bằng khoảng cách từ vật đến gương).\n- Vẽ được đường truyền của tia sáng phản xạ qua gương phẳng.',
      application: '- Vận dụng định luật phản xạ ánh sáng và tính chất ảnh qua gương phẳng để giải thích góc nhìn và bố trí gương trong đời sống.',
    },
  },
  {
    subjects: ['khtn', 'khoa học tự nhiên', 'vật lí'],
    grades: ['7', 'lớp 7'],
    unitKeywords: ['từ trường', 'nam châm', 'từ phổ', 'đường sức từ', 'la bàn'],
    objectives: {
      recognition: '- Nhận biết được tính chất của nam châm (hút sắt, có 2 cực Bắc N và Nam S; các cực cùng tên đẩy nhau, khác tên hút nhau).\n- Nêu được khái niệm từ trường, từ phổ và đường sức từ.',
      comprehension: '- Mô tả được hình ảnh đường sức từ của nam châm thẳng và nam châm chữ U (chiều đi ra từ cực Bắc, đi vào cực Nam).\n- Giải thích được nguyên lí định hướng của kim nam châm trong từ trường Trái Đất và cấu tạo la bàn.',
      application: '- Sử dụng la bàn để xác định phương hướng địa lí trong thực tế dã ngoại hoặc định vị.',
    },
  },
  {
    subjects: ['khtn', 'khoa học tự nhiên', 'sinh học'],
    grades: ['7', 'lớp 7'],
    unitKeywords: ['quang hợp', 'hô hấp tế bào', 'trao đổi chất', 'chuyển hóa năng lượng', 'trao đổi nước'],
    objectives: {
      recognition: '- Nêu được khái niệm quang hợp ở thực vật, viết sơ đồ nguyên liệu (nước, carbon dioxide), năng lượng ánh sáng và sản phẩm (glucose, oxygen).\n- Nêu được khái niệm hô hấp tế bào và phương trình tổng quát.',
      comprehension: '- Phân tích được mối quan hệ hai chiều giữa quang hợp và hô hấp tế bào ở sinh vật.\n- Giải thích được vai trò của khí khổng và rễ trong quá trình thoát hơi nước và hút nước, khoáng.',
      application: '- Vận dụng kiến thức quang hợp và hô hấp để đề xuất chế độ tưới tiêu, chiếu sáng và bảo quản nông sản sau thu hoạch.',
    },
  },

  // =========================================================================
  // 3. KHOA HỌC TỰ NHIÊN LỚP 8 (KHTN 8)
  // =========================================================================
  {
    subjects: ['khtn', 'khoa học tự nhiên', 'hóa học'],
    grades: ['8', 'lớp 8'],
    unitKeywords: ['phản ứng hóa học', 'bảo toàn khối lượng', 'mol', 'tỉ khối', 'dung dịch', 'nồng độ'],
    objectives: {
      recognition: '- Nêu được dấu hiệu nhận biết có phản ứng hóa học xảy ra; khái niệm mol, thể tích mol chất khí ở điều kiện chuẩn.\n- Phát biểu được định luật bảo toàn khối lượng.',
      comprehension: '- Lập được phương trình hóa học và giải thích ý nghĩa các hệ số trong phương trình.\n- Tính được khối lượng mol, tỉ khối của chất khí và nồng độ dung dịch (nồng độ phần trăm C%, nồng độ mol CM).',
      application: '- Vận dụng tính theo phương trình hóa học để xác định lượng chất tham gia và sản phẩm tạo thành trong bài toán hóa học.',
    },
  },
  {
    subjects: ['khtn', 'khoa học tự nhiên', 'hóa học'],
    grades: ['8', 'lớp 8'],
    unitKeywords: ['acid', 'base', 'oxide', 'muối', 'thang ph', 'chất chỉ thị', 'axit', 'bazơ'],
    excludeKeywords: ['nhiệt độ', 'đo nhiệt độ'],
    objectives: {
      recognition: '- Nêu được khái niệm, công thức hóa học và tên gọi của một số acid, base, oxide, muối thông dụng (HCl, H2SO4, NaOH, Ca(OH)2, CaO, NaCl,...).\n- Nhận biết được dung dịch acid, base bằng quỳ tím, dung dịch phenolphthalein hoặc giấy chỉ thị pH.',
      comprehension: '- Trình bày và viết được các phương trình hóa học biểu diễn tính chất hóa học chung của acid, base, oxide, muối.\n- Giải thích được ý nghĩa của giá trị pH đối với đời sống, đất trồng trọt và sức khỏe cơ thể người.',
      application: '- Vận dụng kiến thức về acid - base để giải thích hiện tượng ăn mòn, trung hòa độ chua của đất (bón vôi) và xử lí an toàn khi tiếp xúc với hóa chất.',
    },
  },
  {
    subjects: ['khtn', 'khoa học tự nhiên', 'vật lí'],
    grades: ['8', 'lớp 8'],
    unitKeywords: ['khối lượng riêng', 'áp suất', 'áp suất chất lỏng', 'áp suất khí quyển', 'lực đẩy acsimet', 'archimedes'],
    objectives: {
      recognition: '- Nêu được định nghĩa khối lượng riêng (D = m/V), áp suất (p = F/S) và các đơn vị đo tương ứng.\n- Nhận biết sự tồn tại của áp suất chất lỏng, áp suất khí quyển và lực đẩy Archimedes.',
      comprehension: '- Giải thích được công thức tính áp suất chất lỏng và lực đẩy Archimedes (FA = d.V).\n- Phân tích được điều kiện chìm, nổi của một vật trong lòng chất lỏng.',
      application: '- Vận dụng tính toán khối lượng riêng, áp suất tác dụng lên đáy bình và giải thích nguyên lí hoạt động của tàu ngầm, khinh khí cầu.',
    },
  },
  {
    subjects: ['khtn', 'khoa học tự nhiên', 'vật lí'],
    grades: ['8', 'lớp 8'],
    unitKeywords: ['tác dụng làm quay', 'mômen lực', 'đòn bẩy'],
    objectives: {
      recognition: '- Nhận biết được tác dụng làm quay của lực quanh một trục hoặc điểm tựa cố định; khái niệm đòn bẩy.',
      comprehension: '- Mô tả được các loại đòn bẩy trong đời sống (kéo, kìm, bập bênh, xe cút kít) và vị trí của điểm tựa, điểm đặt lực.',
      application: '- Vận dụng nguyên lí đòn bẩy để giải thích cách nâng vật nặng nhẹ nhàng hơn và sử dụng các dụng cụ kĩ thuật an toàn.',
    },
  },
  {
    subjects: ['khtn', 'khoa học tự nhiên', 'vật lí'],
    grades: ['8', 'lớp 8'],
    unitKeywords: ['nhiệt lượng', 'năng lượng nhiệt', 'dẫn nhiệt', 'đối lưu', 'bức xạ nhiệt'],
    objectives: {
      recognition: '- Nêu được khái niệm năng lượng nhiệt, nội năng; các hình thức truyền nhiệt: dẫn nhiệt, đối lưu, bức xạ nhiệt.',
      comprehension: '- Phân biệt được vật dẫn nhiệt tốt và vật cách nhiệt tốt; giải thích được cơ chế truyền nhiệt bằng đối lưu trong chất lỏng/khí và bức xạ nhiệt trong chân không.',
      application: '- Vận dụng kiến thức truyền nhiệt để giải thích việc thiết kế nhà ở thoáng mát, bình thủy tinh giữ nhiệt và trang phục mùa đông/hè.',
    },
  },
  {
    subjects: ['khtn', 'khoa học tự nhiên', 'sinh học'],
    grades: ['8', 'lớp 8'],
    unitKeywords: ['cơ thể người', 'hệ vận động', 'hệ tuần hoàn', 'hệ hô hấp', 'hệ tiêu hóa', 'hệ bài tiết', 'hệ thần kinh'],
    objectives: {
      recognition: '- Kể tên được các cơ quan cấu thành các hệ cơ quan chính ở người (hệ vận động, tuần hoàn, hô hấp, tiêu hóa, bài tiết, thần kinh).\n- Nêu được chức năng cơ bản của từng hệ cơ quan đối với hoạt động sống.',
      comprehension: '- Giải thích được cơ chế hoạt động của các hệ cơ quan (cơ chế co cơ, sự tuần hoàn máu, hô hấp ngoài và hô hấp trong, tiêu hóa hóa học/cơ học).\n- Phân tích được nguyên nhân và triệu chứng của một số bệnh phổ biến ở các hệ cơ quan.',
      application: '- Xây dựng được thói quen ăn uống khoa học, chế độ luyện tập thể thao và đề xuất biện pháp phòng chống bệnh học đường (cong vẹo cột sống, cận thị, tim mạch).',
    },
  },

  // =========================================================================
  // 4. KHOA HỌC TỰ NHIÊN LỚP 9 (KHTN 9)
  // =========================================================================
  {
    subjects: ['khtn', 'khoa học tự nhiên', 'hóa học'],
    grades: ['9', 'lớp 9'],
    unitKeywords: ['kim loại', 'phi kim', 'dãy hoạt động hóa học', 'ăn mòn kim loại'],
    objectives: {
      recognition: '- Nêu được tính chất vật lí và tính chất hóa học chung của kim loại, phi kim.\n- Nhận biết thứ tự các kim loại trong dãy hoạt động hóa học.',
      comprehension: '- Viết được các phương trình hóa học minh họa tính chất hóa học của kim loại (tác dụng với O2, phi kim, dung dịch acid, dung dịch muối).\n- Giải thích được hiện tượng ăn mòn kim loại trong môi trường tự nhiên.',
      application: '- Vận dụng dãy hoạt động hóa học để dự đoán phản ứng xảy ra và đề xuất các biện pháp bảo vệ kim loại không bị ăn mòn.',
    },
  },
  {
    subjects: ['khtn', 'khoa học tự nhiên', 'hóa học'],
    grades: ['9', 'lớp 9'],
    unitKeywords: ['hóa học hữu cơ', 'hydrocarbon', 'alkane', 'alkene', 'rượu ethylic', 'acetic acid', 'chất béo', 'cacbohidrat'],
    objectives: {
      recognition: '- Nêu được khái niệm hợp chất hữu cơ, hydrocarbon và dẫn xuất của hydrocarbon; công thức phân tử và cấu tạo của methane, ethylene, ethanol, acetic acid.\n- Nhận biết các phản ứng đặc trưng: phản ứng thế của alkane, phản ứng cộng của alkene, phản ứng lên men rượu, lên men giấm.',
      comprehension: '- So sánh được đặc điểm cấu tạo phân tử và tính chất hóa học của liên kết đơn và liên kết đôi.\n- Giải thích được ứng dụng thực tế của ethanol, acetic acid và chất béo trong sản xuất và đời sống.',
      application: '- Viết phương trình phản ứng điều chế, nhận biết và tính toán khối lượng/thể tích chất hữu cơ tham gia phản ứng cháy hoặc phản ứng este hóa.',
    },
  },
  {
    subjects: ['khtn', 'khoa học tự nhiên', 'vật lí'],
    grades: ['9', 'lớp 9'],
    unitKeywords: ['khúc xạ ánh sáng', 'thấu kính', 'thấu kính hội tụ', 'thấu kính phân kì', 'mắt', 'tật của mắt', 'kính lúp'],
    objectives: {
      recognition: '- Nhận biết được hiện tượng khúc xạ ánh sáng; tia tới, tia khúc xạ, góc tới, góc khúc xạ.\n- Nhận dạng được thấu kính hội tụ và thấu kính phân kì; quang tâm, tiêu điểm, tiêu cự của thấu kính.',
      comprehension: '- Dựng được ảnh của một vật sáng qua thấu kính hội tụ và thấu kính phân kì bằng các tia sáng đặc biệt.\n- Phân tích được đặc điểm ảnh (thật/ảo, cùng chiều/ngược chiều, lớn hơn/nhỏ hơn vật) tùy theo vị trí của vật trước thấu kính.',
      application: '- Vận dụng kiến thức thấu kính để giải thích cấu tạo của mắt, kính lúp và nguyên tắc đeo kính khắc phục tật cận thị, viễn thị.',
    },
  },
  {
    subjects: ['khtn', 'khoa học tự nhiên', 'vật lí'],
    grades: ['9', 'lớp 9'],
    unitKeywords: ['cảm ứng điện từ', 'dòng điện xoay chiều', 'máy biến áp', 'truyền tải điện năng'],
    objectives: {
      recognition: '- Nêu được điều kiện xuất hiện dòng điện cảm ứng điện từ; khái niệm dòng điện xoay chiều (AC).\n- Nhận biết cấu tạo và nguyên tắc hoạt động của máy phát điện xoay chiều và máy biến áp.',
      comprehension: '- Giải thích được công thức biến áp: U1/U2 = N1/N2 và nguyên nhân gây hao phí do tỏa nhiệt trên đường dây truyền tải.\n- Phân tích được giải pháp tăng điện áp trước khi truyền tải điện đi xa để giảm công suất hao phí.',
      application: '- Vận dụng công thức tính công suất hao phí Php = R.(P^2 / U^2) và tỉ số máy biến áp để giải quyết bài toán truyền tải điện thực tế.',
    },
  },
  {
    subjects: ['khtn', 'khoa học tự nhiên', 'sinh học'],
    grades: ['9', 'lớp 9'],
    unitKeywords: ['di truyền', 'quy luật menđen', 'adn', 'arn', 'nhiễm sắc thể', 'đột biến', 'di truyền học người'],
    objectives: {
      recognition: '- Phát biểu được các quy luật di truyền của Menđen (quy luật phân li, quy luật phân li độc lập).\n- Nêu được cấu trúc hóa học và chức năng của ADN, ARN, NST và các dạng đột biến gen, đột biến NST.',
      comprehension: '- Phân tích và viết được sơ đồ lai từ P đến F1, F2 cho phép lai một và hai cặp tính trạng.\n- Giải thích được cơ chế nhân đôi ADN, phiên mã, dịch mã và cơ chế phát sinh đột biến.',
      application: '- Vận dụng kiến thức di truyền học để giải thích sự di truyền nhóm máu, lập phả hệ gia đình và tư vấn phòng tránh bệnh di truyền.',
    },
  },

  // =========================================================================
  // 5. TOÁN HỌC (THCS & THPT)
  // =========================================================================
  {
    subjects: ['toán', 'toán học', 'đại số', 'giải tích'],
    unitKeywords: ['khảo sát hàm số', 'đơn điệu', 'cực trị', 'tiệm cận', 'giá trị lớn nhất', 'gtln'],
    objectives: {
      recognition: '- Nhận biết được tính đồng biến, nghịch biến của hàm số thông qua dấu của đạo hàm hoặc bảng biến thiên/đồ thị.\n- Nhận biết các điểm cực trị, giá trị cực trị và đường tiệm cận đứng, tiệm cận ngang của đồ thị hàm số.',
      comprehension: '- Tìm được các khoảng đơn điệu, cực trị và GTLN, GTNN của hàm số trên một đoạn hoặc khoảng xác định.\n- Phân tích được mối tương quan giữa đạo hàm cấp một, cấp hai với hình dạng đồ thị.',
      application: '- Vận dụng đạo hàm và khảo sát hàm số để giải các bài toán thực tiễn tối ưu hóa (chi phí thấp nhất, lợi nhuận lớn nhất, diện tích/thể tích tối ưu).',
    },
  },
  {
    subjects: ['toán', 'toán học', 'giải tích'],
    unitKeywords: ['nguyên hàm', 'tích phân', 'diện tích hình phẳng', 'thể tích vật thể'],
    objectives: {
      recognition: '- Nhận biết được định nghĩa nguyên hàm, tích phân và bảng nguyên hàm của các hàm số sơ cấp cơ bản.\n- Nhận biết các tính chất tuyến tính của nguyên hàm và tích phân.',
      comprehension: '- Tính được nguyên hàm, tích phân bằng phương pháp đổi biến số đơn giản và phương pháp từng phần.\n- Trình bày được công thức tính diện tích hình phẳng giới hạn bởi đồ thị hàm số và thể tích khối tròn xoay.',
      application: '- Vận dụng tích phân để giải quyết các bài toán chuyển động biến đổi (quãng đường s = int(v(t)dt)) và tính toán thể tích kiến trúc trong thực tế.',
    },
  },
  {
    subjects: ['toán', 'toán học', 'hình học'],
    unitKeywords: ['tọa độ trong không gian', 'oxyz', 'vectơ', 'mặt phẳng', 'đường thẳng', 'mặt cầu'],
    objectives: {
      recognition: '- Nhận biết hệ trục tọa độ Oxyz trong không gian, tọa độ của điểm và vectơ; các phép toán vectơ cơ bản.\n- Nhận biết vectơ chỉ phương của đường thẳng, vectơ pháp tuyến của mặt phẳng và phương trình mặt cầu.',
      comprehension: '- Viết được phương trình tổng quát của mặt phẳng, phương trình tham số/chính tắc của đường thẳng đi qua các yếu tố cho trước.\n- Tính được khoảng cách từ một điểm đến mặt phẳng và góc giữa hai đường thẳng, giữa đường thẳng và mặt phẳng.',
      application: '- Vận dụng phương pháp tọa độ không gian để mô hình hóa và giải quyết bài toán không gian thực tế (định vị vệ tinh, dẫn đường hàng không, kiến trúc).',
    },
  },
  {
    subjects: ['toán', 'toán học', 'xác suất', 'thống kê'],
    unitKeywords: ['thống kê', 'mẫu số liệu ghép nhóm', 'xác suất', 'biến cố', 'phương sai', 'độ lệch chuẩn'],
    objectives: {
      recognition: '- Nhận biết mẫu số liệu ghép nhóm và các giá trị đại diện của nhóm; công thức tính số trung bình, phương sai, độ lệch chuẩn.\n- Nhận biết các khái niệm biến cố hợp, biến cố giao, biến cố độc lập và công thức cộng, nhân xác suất.',
      comprehension: '- Tính toán được số trung bình, trung vị, tứ phân vị, mốt và độ lệch chuẩn của mẫu số liệu ghép nhóm.\n- Phân tích và đánh giá được độ phân tán, mức độ tin cậy của tập dữ liệu thực nghiệm.',
      application: '- Vận dụng kiến thức xác suất và thống kê để phân tích số liệu kinh tế - xã hội, dự báo xu hướng hoặc đánh giá hiệu quả khảo nghiệm.',
    },
  },
  {
    subjects: ['toán', 'toán học', 'đại số'],
    grades: ['6', 'lớp 6'],
    unitKeywords: ['số tự nhiên', 'tập hợp', 'ước và bội', 'số nguyên', 'phân số', 'số thập phân'],
    objectives: {
      recognition: '- Nhận biết được tập hợp số tự nhiên N, tập hợp số nguyên Z và thứ tự trên trục số.\n- Nêu được dấu hiệu chia hết cho 2, 3, 5, 9 và các khái niệm ước, bội, số nguyên tố, hợp số.',
      comprehension: '- Thực hiện thành thạo các phép tính cộng, trừ, nhân, chia, lũy thừa với số tự nhiên, số nguyên, phân số và số thập phân.\n- Giải quyết được bài toán tìm ƯCLN, BCNN và quy đồng mẫu các phân số.',
      application: '- Vận dụng kiến thức về số nguyên và phân số để giải quyết các bài toán tính toán thu chi, độ cao, nhiệt độ âm trong đời sống thực tế.',
    },
  },
  {
    subjects: ['toán', 'toán học', 'hình học'],
    grades: ['6', 'lớp 6'],
    unitKeywords: ['hình học trực quan', 'tam giác đều', 'hình vuông', 'hình lục giác đều', 'hình chữ nhật', 'hình thoi', 'hình bình hành', 'hình thang cân'],
    objectives: {
      recognition: '- Nhận dạng được các hình phẳng cơ bản: tam giác đều, hình vuông, hình lục giác đều, hình chữ nhật, hình thoi, hình bình hành, hình thang cân.\n- Chỉ ra được các cạnh, góc, đường chéo của từng hình.',
      comprehension: '- Trình bày được tính chất về cạnh và góc của các hình học trực quan.\n- Tính được chu vi và diện tích của hình vuông, hình chữ nhật, hình thang, hình bình hành, hình thoi.',
      application: '- Vận dụng công thức tính chu vi và diện tích để giải quyết các bài toán đo đạc thực tế: lát nền nhà, làm hàng rào, chia thửa ruộng.',
    },
  },

  // =========================================================================
  // 6. NGỮ VĂN (THCS & THPT)
  // =========================================================================
  {
    subjects: ['ngữ văn', 'văn', 'tiếng việt'],
    unitKeywords: ['đọc hiểu', 'văn bản văn học', 'thơ', 'truyện', 'kí', 'truyện ngắn'],
    objectives: {
      recognition: '- Nhận biết được thể loại, đề tài, người kể chuyện (ngôi kể), nhân vật hoặc nhân vật trữ tình trong văn bản.\n- Chỉ ra được các chi tiết, hình ảnh tiêu biểu, biện pháp tu từ và từ ngữ đặc sắc trong tác phẩm.',
      comprehension: '- Phân tích được tính cách nhân vật, ý nghĩa biểu tượng của các hình ảnh nghệ thuật và thông điệp tư tưởng của tác giả.\n- Lí giải được mối quan hệ giữa hình thức nghệ thuật và nội dung tư tưởng của văn bản.',
      application: '- Rút ra bài học nhân sinh sâu sắc, thể hiện sự đồng cảm và liên hệ với các trải nghiệm cá nhân trong đời sống hiện thực.',
    },
  },
  {
    subjects: ['ngữ văn', 'văn'],
    unitKeywords: ['văn bản nghị luận', 'nghị luận xã hội', 'nghị luận văn học', 'viết đoạn văn', 'viết bài văn nghị luận'],
    objectives: {
      recognition: '- Nhận biết được luận đề, hệ thống luận điểm, lí lẽ và bằng chứng trong văn bản nghị luận.\n- Nêu được yêu cầu về bố cục 3 phần (Mở bài, Thân bài, Kết bài) của bài văn nghị luận.',
      comprehension: '- Giải thích được ý kiến, tư tưởng đạo lí hoặc vấn đề xã hội/tác phẩm văn học cần bàn luận.\n- Phân tích tính xác đáng, thuyết phục của các lí lẽ và dẫn chứng thực tế được sử dụng.',
      application: '- Viết được đoạn văn/bài văn nghị luận hoàn chỉnh, lập luận chặt chẽ, dẫn chứng sinh động, bày tỏ chính kiến và quan điểm nhân văn rõ ràng.',
    },
  },
  {
    subjects: ['ngữ văn', 'văn'],
    unitKeywords: ['văn bản thông tin', 'thuyết minh', 'báo cáo'],
    objectives: {
      recognition: '- Nhận biết được thông tin chính, cấu trúc và cách trình bày dữ liệu của văn bản thông tin (nhan đề, sa-pô, tiểu mục, sơ đồ, bảng biểu).',
      comprehension: '- Phân tích được mục đích viết và thái độ, quan điểm của người viết thể hiện qua việc lựa chọn thông tin và phương tiện phi ngôn ngữ.',
      application: '- Tóm tắt được các thông tin cốt lõi và viết được văn bản thuyết minh/báo cáo về một sự việc, danh lam thắng cảnh hoặc quy trình khoa học.',
    },
  },

  // =========================================================================
  // 7. VẬT LÍ (LỚP 10, 11, 12)
  // =========================================================================
  {
    subjects: ['vật lí', 'vật lý'],
    grades: ['10', 'lớp 10'],
    unitKeywords: ['chuyển động thẳng biến đổi đều', 'vận tốc', 'gia tốc', 'rơi tự do'],
    objectives: {
      recognition: '- Nêu được định nghĩa gia tốc, công thức tính vận tốc v = v0 + at và công thức đường đi s = v0t + 1/2at^2.\n- Nhận biết đặc điểm của chuyển động rơi tự do (gia tốc rơi tự do g, phương thẳng đứng, chiều từ trên xuống).',
      comprehension: '- Vẽ và phân tích được đồ thị vận tốc – thời gian (v – t) của chuyển động thẳng biến đổi đều.\n- Phân biệt được chuyển động thẳng nhanh dần đều và chậm dần đều dựa vào dấu của tích a.v.',
      application: '- Vận dụng các công thức động học để giải quyết bài toán chuyển động của phương tiện giao thông và an toàn dừng xe.',
    },
  },
  {
    subjects: ['vật lí', 'vật lý'],
    grades: ['10', 'lớp 10'],
    unitKeywords: ['định luật newton', 'các lực cơ học', 'lực hấp dẫn', 'lực ma sát', 'lực căng'],
    objectives: {
      recognition: '- Phát biểu được nội dung ba định luật Newton về chuyển động; viết được biểu thức vectơ F = ma.\n- Nhận biết đặc điểm và công thức của các lực cơ học thường gặp (trọng lực, lực ma sát, lực đàn hồi, lực căng dây).',
      comprehension: '- Phân tích được các lực tác dụng lên một vật chuyển động trên mặt phẳng ngang hoặc mặt phẳng nghiêng.\n- Giải thích được quán tính và ý nghĩa của việc thắt dây an toàn trong ô tô.',
      application: '- Vận dụng phương pháp động lực học (định luật II Newton) để giải bài toán cơ học tổng hợp.',
    },
  },
  {
    subjects: ['vật lí', 'vật lý'],
    grades: ['11', 'lớp 11'],
    unitKeywords: ['dao động điều hòa', 'con lắc lò xo', 'con lắc đơn', 'năng lượng dao động'],
    objectives: {
      recognition: '- Nêu được định nghĩa dao động điều hòa; viết được phương trình li độ x = A.cos(omega.t + phi).\n- Nhận biết các đại lượng: biên độ A, tần số góc omega, chu kì T, tần số f, pha ban đầu phi.',
      comprehension: '- Mô tả được sự biến thiên theo thời gian của vận tốc, gia tốc, động năng và thế năng trong dao động điều hòa.\n- Phân tích được đồ thị li độ – thời gian và xác định độ lệch pha giữa hai dao động.',
      application: '- Vận dụng công thức chu kì con lắc đơn, con lắc lò xo và định luật bảo toàn cơ năng để tính toán các đại lượng dao động.',
    },
  },
  {
    subjects: ['vật lí', 'vật lý'],
    grades: ['12', 'lớp 12'],
    unitKeywords: ['vật lí nhiệt', 'nhiệt động lực học', 'nội năng', 'nhiệt dung riêng', 'nhiệt nóng chảy', 'nhiệt hóa hơi'],
    objectives: {
      recognition: '- Nêu được mô hình động học phân tử về cấu tạo chất; khái niệm nội năng và hai cách làm biến đổi nội năng (thực hiện công, truyền nhiệt).\n- Nêu được định nghĩa nhiệt dung riêng, nhiệt nóng chảy riêng, nhiệt hóa hơi riêng.',
      comprehension: '- Phát biểu và viết được hệ thức của định luật I nhiệt động lực học Delta U = A + Q; giải thích ý nghĩa dấu của các đại lượng.\n- Phân tích được đồ thị quá trình chuyển thể và giải thích nguyên lí hoạt động của máy lạnh, động cơ nhiệt.',
      application: '- Vận dụng công thức tính nhiệt lượng Q = mc Delta t, Q = Lm, Q = lambda m để giải các bài toán cân bằng nhiệt và hiệu suất nhiệt trong thực tế.',
    },
  },

  // =========================================================================
  // 8. HÓA HỌC (LỚP 10, 11, 12)
  // =========================================================================
  {
    subjects: ['hóa học', 'hóa'],
    grades: ['10', 'lớp 10'],
    unitKeywords: ['cấu tạo nguyên tử', 'liên kết hóa học', 'bảng tuần hoàn', 'phản ứng oxi hóa khử'],
    objectives: {
      recognition: '- Viết được cấu hình electron nguyên tử của các nguyên tố nhóm A (Z <= 20); nhận biết các liên kết cộng hóa trị, liên kết ion.\n- Nêu được khái niệm số oxi hóa, chất khử, chất oxi hóa trong phản ứng oxi hóa - khử.',
      comprehension: '- Giải thích được sự biến đổi tuần hoàn về bán kính nguyên tử, độ âm điện và tính kim loại/phi kim.\n- Cân bằng được phương trình hóa học của phản ứng oxi hóa - khử theo phương pháp thăng bằng electron.',
      application: '- Vận dụng ý nghĩa của phản ứng oxi hóa - khử trong giải thích hiện tượng pin điện hóa, chống ăn mòn kim loại trong đời sống.',
    },
  },
  {
    subjects: ['hóa học', 'hóa'],
    grades: ['11', 'lớp 11'],
    unitKeywords: ['cân bằng hóa học', 'nitrogen', 'sulfur', 'hydrocarbon', 'alcohol', 'carbonyl'],
    objectives: {
      recognition: '- Nêu được khái niệm phản ứng thuận nghịch, trạng thái cân bằng hóa học và biểu thức hằng số cân bằng Kc.\n- Nhận biết danh pháp và cấu tạo của các hợp chất hữu cơ: alkane, alkene, arene, alcohol, aldehyde, ketone.',
      comprehension: '- Vận dụng nguyên lí chuyển dịch cân bằng Le Chatelier để dự đoán chiều chuyển dịch khi thay đổi nồng độ, nhiệt độ, áp suất.\n- Giải thích được tính acid - base theo thuyết Brønsted - Lowry và tính toán pH của dung dịch.',
      application: '- Vận dụng các phản ứng hữu cơ để viết sơ đồ chuyển hóa và đề xuất giải pháp sản xuất an toàn phân bón, dược phẩm.',
    },
  },
  {
    subjects: ['hóa học', 'hóa'],
    grades: ['12', 'lớp 12'],
    unitKeywords: ['ester', 'lipid', 'cacbohidrat', 'amine', 'amino acid', 'peptide', 'protein', 'polime', 'kim loại'],
    objectives: {
      recognition: '- Nhận biết được công thức cấu tạo, tên gọi của ester, carbohydrate (glucose, saccharose, tinh bột, cellulose), amine, amino acid, protein và polymer.\n- Nêu được tính chất vật lí và tính chất hóa học đặc trưng của từng nhóm chất.',
      comprehension: '- Viết được các phương trình hóa học của phản ứng thủy phân ester trong môi trường acid và môi trường kiềm (xà phòng hóa); phản ứng trùng ngưng, trùng hợp.\n- Phân tích được cấu trúc và tính chất lưỡng tính của amino acid.',
      application: '- Vận dụng tính toán lượng xà phòng sản xuất, lượng bạc thu được trong phản ứng tráng gương của glucose và giải quyết bài toán vật liệu polymer xanh.',
    },
  },

  // =========================================================================
  // 9. CÔNG NGHỆ LỚP 8 CHUẨN CT GDPT 2018 (KẾT NỐI TRI THỨC / CHÂN TRỜI / CÁNH DIỀU)
  // Không dùng template gộp đa chủ đề để tránh trộn nội dung giữa các bài/khối lớp!
  // =========================================================================
  {
    subjects: ['công nghệ'],
    grades: ['8', 'lớp 8'],
    unitKeywords: [
      'khái quát về vật liệu cơ khí',
      'khái quát vật liệu cơ khí',
      'tính chất vật liệu cơ khí',
      'tính chất cơ bản của vật liệu cơ khí',
    ],
    excludeKeywords: ['thông dụng', 'phổ biến', 'kim loại đen', 'kim loại màu', 'phi kim loại'],
    objectives: {
      recognition: '- Nêu được khái niệm vật liệu cơ khí và vai trò của vật liệu cơ khí trong đời sống, sản xuất.\n- Kể tên được các nhóm tính chất cơ bản của vật liệu cơ khí theo SGK Công nghệ 8 (tính chất vật lí, tính chất hóa học, tính chất cơ học/cơ tính và tính chất công nghệ).',
      comprehension: '- Phân loại được vật liệu cơ khí thành hai nhóm chính: vật liệu kim loại (kim loại đen, kim loại màu) và vật liệu phi kim loại (chất dẻo, cao su).\n- Giải thích được ý nghĩa của các tính chất cơ học đặc trưng như độ cứng, độ dẻo, độ bền và tính công nghệ (tính đúc, tính hàn, tính rèn, tính cắt gọt).',
      application: '- Liên hệ thực tế, giải thích được vì sao các chi tiết hay đồ dùng quen thuộc (lưỡi dao, khung xe, xoong nồi, vỏ dây điện...) được chế tạo từ các nhóm vật liệu có tính chất phù hợp.',
      advanced: '- Đề xuất và lập luận được phương án lựa chọn vật liệu thay thế hợp lí cho một sản phẩm cơ khí đơn giản dựa trên các tiêu chí cơ tính, tính công nghệ, kinh tế và môi trường.',
    },
  },
  {
    subjects: ['công nghệ'],
    grades: ['8', 'lớp 8'],
    unitKeywords: [
      'các loại vật liệu cơ khí thông dụng',
      'vật liệu cơ khí thông dụng',
      'vật liệu cơ khí phổ biến',
      'kim loại đen',
      'kim loại màu',
      'vật liệu phi kim loại',
      'phi kim loại',
      'chất dẻo và cao su',
    ],
    objectives: {
      recognition: '- Kể tên và nhận biết được các loại vật liệu cơ khí thông dụng trong SGK Công nghệ 8: kim loại đen (gang, thép), kim loại màu (nhôm, đồng và hợp kim của chúng), phi kim loại (chất dẻo nhiệt, chất dẻo nhiệt rắn, cao su).\n- Nêu được đặc điểm và công dụng cơ bản của gang, thép, đồng, nhôm, chất dẻo và cao su trong cơ khí và đời sống.',
      comprehension: '- Phân biệt được kim loại đen và kim loại màu dựa vào thành phần, từ tính, khối lượng riêng và khả năng chống ăn mòn; phân biệt được chất dẻo nhiệt với chất dẻo nhiệt rắn và cao su.\n- Giải thích được phạm vi ứng dụng phổ biến của từng loại vật liệu (ví dụ: thép làm khung, dao cắt; gang làm thân máy; đồng/nhôm dẫn điện tốt; chất dẻo và cao su làm chi tiết cách điện, giảm chấn).',
      application: '- Nhận biết được một số vật liệu cơ khí phổ biến (gang, thép, đồng, nhôm, chất dẻo, cao su) bằng phương pháp quan sát và thử nghiệm đơn giản (dùng nam châm, kiểm tra độ cứng/dẻo, màu sắc).\n- Lựa chọn đúng vật liệu cơ khí thông dụng cho các chi tiết hoặc sản phẩm thực tế.',
      advanced: '- Thiết kế bảng tiêu chí kiểm chứng và phân tích ưu, nhược điểm của từng cặp vật liệu (ví dụ: hợp kim nhôm so với thép, chất dẻo so với kim loại màu) trong bài toán chế tạo sản phẩm cơ khí xanh, bền và tiết kiệm.',
    },
  },
  {
    subjects: ['công nghệ'],
    grades: ['8', 'lớp 8'],
    unitKeywords: ['vật liệu cơ khí'],
    excludeKeywords: ['khái quát', 'thông dụng', 'phổ biến', 'gia công'],
    objectives: {
      recognition: '- Nêu được khái niệm, phân loại vật liệu cơ khí phổ biến (kim loại đen: gang, thép; kim loại màu: đồng, nhôm và hợp kim; phi kim loại: chất dẻo, cao su).\n- Nhận biết được các tính chất cơ bản của vật liệu cơ khí (cơ học, vật lí, hóa học, công nghệ).',
      comprehension: '- Phân biệt được đặc điểm và công dụng của kim loại đen, kim loại màu, chất dẻo nhiệt, chất dẻo nhiệt rắn và cao su.\n- Giải thích được cơ sở lựa chọn vật liệu cơ khí dựa trên tính chất đặc trưng của từng loại.',
      application: '- Thực hành nhận biết được một số vật liệu cơ khí thông dụng và đề xuất được vật liệu phù hợp để chế tạo chi tiết, dụng cụ đơn giản.',
      advanced: '- Phân tích, đánh giá được phương án chọn và sử dụng tiết kiệm, an toàn, thân thiện môi trường đối với vật liệu cơ khí trong tình huống thực tế.',
    },
  },
  {
    subjects: ['công nghệ'],
    grades: ['8', 'lớp 8'],
    unitKeywords: ['tiêu chuẩn trình bày bản vẽ kĩ thuật', 'tiêu chuẩn bản vẽ', 'khổ giấy', 'tỉ lệ', 'nét vẽ', 'bản vẽ kĩ thuật'],
    excludeKeywords: ['hình chiếu', 'chi tiết', 'bản vẽ lắp', 'bản vẽ nhà'],
    objectives: {
      recognition: '- Nêu được vai trò của bản vẽ kĩ thuật trong sản xuất và đời sống.\n- Kể tên được các tiêu chuẩn cơ bản của bản vẽ kĩ thuật: khổ giấy (A0, A1, A2, A3, A4), tỉ lệ (nguyên hình, thu nhỏ, phóng to), các loại nét vẽ và quy tắc ghi kích thước.',
      comprehension: '- Giải thích được ý nghĩa của từng loại nét vẽ (nét liền đậm, nét liền mảnh, nét đứt mảnh, nét gạch chấm mảnh) và cách ghi kích thước chuẩn trên bản vẽ.\n- Phân biệt được cách dùng tỉ lệ phóng to, thu nhỏ và nguyên hình.',
      application: '- Vận dụng các tiêu chuẩn về nét vẽ, tỉ lệ và ghi kích thước để thể hiện đúng hình vẽ kĩ thuật đơn giản trên khổ giấy A4.',
      advanced: '- Kiểm tra, phát hiện và sửa được các lỗi trình bày tiêu chuẩn (sai nét vẽ, thiếu hoặc sai quy cách ghi kích thước) trên một bản vẽ kĩ thuật cho trước.',
    },
  },
  {
    subjects: ['công nghệ'],
    grades: ['8', 'lớp 8'],
    unitKeywords: ['hình chiếu vuông góc', 'ba hình chiếu', 'hình chiếu của vật thể', 'hình chiếu đứng', 'hình chiếu bằng', 'hình chiếu cạnh'],
    objectives: {
      recognition: '- Nêu được khái niệm phép chiếu vuông góc và các mặt phẳng chiếu (mặt phẳng chiếu đứng, mặt phẳng chiếu bằng, mặt phẳng chiếu cạnh).\n- Chỉ ra được tên gọi và vị trí sắp xếp của ba hình chiếu vuông góc (đứng, bằng, cạnh) trên bản vẽ.',
      comprehension: '- Mô tả được hướng chiếu và mối liên hệ kích thước (dài, rộng, cao) giữa hình chiếu đứng, hình chiếu bằng và hình chiếu cạnh của khối hình học và vật thể đơn giản.\n- Phân tích được hình dạng vật thể khi đọc ba hình chiếu.',
      application: '- Vẽ được hình chiếu vuông góc của một số khối đa diện, khối tròn xoay và vật thể đơn giản đúng vị trí, đúng tiêu chuẩn nét vẽ và kích thước.',
      advanced: '- Thiết kế và biểu diễn hoàn chỉnh ba hình chiếu vuông góc (kèm ghi kích thước đầy đủ) của một chi tiết cơ khí có rãnh, bậc hoặc lỗ.',
    },
  },
  {
    subjects: ['công nghệ'],
    grades: ['8', 'lớp 8'],
    unitKeywords: ['bản vẽ chi tiết', 'bản vẽ lắp', 'bản vẽ nhà', 'đọc bản vẽ'],
    objectives: {
      recognition: '- Nêu được nội dung cơ bản và công dụng của bản vẽ chi tiết, bản vẽ lắp và bản vẽ nhà.\n- Kể tên được trình tự các bước đọc bản vẽ chi tiết, bản vẽ lắp và bản vẽ nhà.',
      comprehension: '- Giải thích được ý nghĩa của khung tên, bảng kê chi tiết, các hình biểu diễn, kích thước và yêu cầu kĩ thuật trên bản vẽ chi tiết/bản vẽ lắp.\n- Nhận dạng được các kí hiệu quy ước thông dụng của một số bộ phận ngôi nhà (cửa đi, cửa sổ, cầu thang...) trên bản vẽ nhà.',
      application: '- Đọc được bản vẽ chi tiết đơn giản, bản vẽ lắp đơn giản và bản vẽ nhà một tầng theo đúng trình tự quy định.',
      advanced: '- Lập bảng phân tích đầy đủ các thông số kĩ thuật, trình tự tháo/lắp hoặc đề xuất cải tiến bố trí không gian từ một bản vẽ lắp/bản vẽ nhà thực tế.',
    },
  },
  {
    subjects: ['công nghệ'],
    grades: ['8', 'lớp 8'],
    unitKeywords: ['gia công cơ khí', 'dụng cụ gia công', 'đo và vạch dấu', 'cưa kim loại', 'đục kim loại', 'dũa kim loại', 'dụng cụ cầm tay'],
    objectives: {
      recognition: '- Kể tên và nhận biết được một số dụng cụ đo kiểm (thước lá, thước cặp, ke vuông), dụng cụ tháo lắp và dụng cụ gia công cơ khí cầm tay (búa, cưa tay, đục, dũa).\n- Nêu được khái niệm và quy trình gia công cơ khí bằng tay.',
      comprehension: '- Trình bày được kĩ thuật sử dụng và nguyên tắc an toàn lao động khi thực hiện thao tác đo, vạch dấu, cưa, đục, dũa kim loại.\n- Giải thích được nguyên nhân gây sai số hoặc mất an toàn trong gia công cơ khí bằng tay.',
      application: '- Thực hiện đúng quy trình đo, vạch dấu, cưa, dũa để chế tạo một chi tiết cơ khí đơn giản đảm bảo kích thước và an toàn lao động.',
      advanced: '- Lập quy trình công nghệ hợp lí kèm giải pháp xử lí sự cố kĩ thuật khi gia công một chi tiết kim loại yêu cầu độ chính xác cao.',
    },
  },
  {
    subjects: ['công nghệ'],
    grades: ['8', 'lớp 8'],
    unitKeywords: ['truyền chuyển động', 'biến đổi chuyển động', 'truyền và biến đổi chuyển động', 'tỉ số truyền', 'bộ truyền đai', 'bộ truyền xích', 'bánh răng'],
    objectives: {
      recognition: '- Nêu được vai trò của truyền và biến đổi chuyển động trong máy móc.\n- Kể tên và nhận biết được cấu tạo của các cơ cấu truyền chuyển động (truyền động ma sát/đai, truyền động ăn khớp/bánh răng, xích) và cơ cấu biến đổi chuyển động (tay quay – con trượt, tay quay – thanh lắc).\n- Viết được công thức tính tỉ số truyền i.',
      comprehension: '- Giải thích được nguyên lí làm việc của bộ truyền đai, bộ truyền xích, bộ truyền bánh răng và các cơ cấu biến đổi chuyển động.\n- So sánh được ưu, nhược điểm và ứng dụng của từng loại bộ truyền chuyển động.',
      application: '- Vận dụng công thức tỉ số truyền để tính tốc độ quay, số răng hoặc đường kính bánh dẫn và bánh bị dẫn trong các cơ cấu truyền động thực tế (xe đạp, máy may, động cơ...).',
      advanced: '- Thiết kế phương án chọn bộ truyền và thông số bánh răng/puli phù hợp để đạt tốc độ quay theo yêu cầu của một mô hình cơ khí.',
    },
  },
  {
    subjects: ['công nghệ'],
    grades: ['8', 'lớp 8'],
    unitKeywords: ['an toàn điện', 'tai nạn điện', 'sơ cứu người bị điện giật', 'mạch điện điều khiển', 'cảm biến', 'mô đun cảm biến', 'kĩ thuật điện'],
    objectives: {
      recognition: '- Nêu được các nguyên nhân chính gây ra tai nạn điện, một số biện pháp an toàn điện và dụng cụ bảo vệ an toàn điện.\n- Trình bày được cấu trúc chung của mạch điện và mạch điện điều khiển sử dụng mô đun cảm biến (cảm biến ánh sáng, nhiệt độ, độ ẩm...).',
      comprehension: '- Giải thích được nguyên lí hoạt động của mạch điện điều khiển đơn giản dùng mô đun cảm biến và tác dụng của các bộ phận đóng cắt, bảo vệ (cầu dao, aptomat).\n- Trình bày được quy trình sơ cứu ban đầu khi có người bị tai nạn điện giật.',
      application: '- Lựa chọn được mô đun cảm biến và lắp ráp được mạch điện điều khiển đơn giản ứng dụng trong đời sống (đèn tự động bật khi trời tối, tưới cây tự động...) đảm bảo an toàn điện.',
      advanced: '- Phân tích, tìm nguyên nhân hỏng hóc và đề xuất phương án khắc phục hoặc cải tiến mạch điện điều khiển thông minh tiết kiệm điện năng.',
    },
  },
  {
    subjects: ['công nghệ'],
    grades: ['8', 'lớp 8'],
    unitKeywords: ['thiết kế kĩ thuật', 'quy trình thiết kế', 'ngành nghề cơ khí', 'ngành nghề kĩ thuật điện'],
    objectives: {
      recognition: '- Nêu được khái niệm, vai trò của thiết kế kĩ thuật và các bước trong quy trình thiết kế kĩ thuật.\n- Kể tên được một số ngành nghề phổ biến trong lĩnh vực cơ khí và kĩ thuật điện cùng đặc điểm yêu cầu nghề nghiệp.',
      comprehension: '- Giải thích được nhiệm vụ cụ thể của từng bước trong quy trình thiết kế kĩ thuật (xác định vấn đề, đề xuất giải pháp, làm sản phẩm mẫu, thử nghiệm và điều chỉnh).\n- Phân tích được năng lực, phẩm chất cần thiết để theo đuổi ngành nghề cơ khí hoặc kĩ thuật điện.',
      application: '- Vận dụng quy trình thiết kế kĩ thuật để lập kế hoạch thiết kế một sản phẩm đơn giản phục vụ học tập hoặc đời sống gia đình.',
      advanced: '- Xây dựng phương án tối ưu hóa sản phẩm kĩ thuật dựa trên đánh giá thử nghiệm và định hướng lộ trình học tập phù hợp với bản thân.',
    },
  },
];

/**
 * Tạo YCCĐ chuẩn GDPT 2018 phù hợp với nội dung bài học và môn học
 * Sử dụng giải thuật chấm điểm mức độ tương đồng chính xác (Scoring Match)
 * Đảm bảo 100% không bao giờ lẫn lộn giữa môn học, lớp học và nội dung bài học!
 */
function findBestGDPTTemplate(
  unitName: string,
  topicName: string = '',
  subject: string = '',
  grade: string = '',
  extraContext: string = ''
): GDPTObjectiveTemplate | null {
  const normUnit = (unitName || '').toLowerCase().trim();
  const normTopic = (topicName || '').toLowerCase().trim();
  const normSub = (subject || '').toLowerCase().trim();
  const normGrade = (grade || '').toLowerCase().trim();
  const targetGradeNum = extractGradeNumber(grade) || extractGradeNumber(topicName) || extractGradeNumber(subject);
  const normExtra = (extraContext || '').toLowerCase().trim();

  let bestTemplate: GDPTObjectiveTemplate | null = null;
  let bestScore = 0;

  for (const template of SAMPLE_OBJECTIVES_DATABASE) {
    let score = 0;

    if (template.excludeKeywords && template.excludeKeywords.length > 0) {
      const hasExcluded = template.excludeKeywords.some(
        (ek) => textMatchesKeyword(normUnit, ek) || (!normUnit && textMatchesKeyword(normTopic, ek))
      );
      if (hasExcluded) continue;
    }

    let subjectMatched = false;
    if (template.subjects.length === 0) {
      subjectMatched = true;
      score += 10;
    } else if (subjectMatchesList(normSub, template.subjects)) {
      subjectMatched = true;
      score += 50;
    }

    if (!subjectMatched && normSub.length > 0 && template.subjects.length > 0) {
      continue;
    }

    // KHÓA CỨNG KHỐI LỚP: Nếu người dùng đã chỉ định khối lớp (targetGradeNum)
    // và template giới hạn khối lớp (template.grades) mà KHÔNG khớp -> LOẠI BỎ NGAY!
    if (template.grades && template.grades.length > 0) {
      const allowedNums = template.grades.map((gk) => extractGradeNumber(gk)).filter(Boolean);
      const gradeMatched = targetGradeNum
        ? allowedNums.includes(targetGradeNum)
        : template.grades.some((gk) => textMatchesKeyword(normGrade, gk) || textMatchesKeyword(normTopic, gk));

      if (targetGradeNum && allowedNums.length > 0 && !gradeMatched) {
        continue;
      }
      if (gradeMatched) {
        score += 45;
      }
    }

    let unitMatched = false;
    for (const uk of template.unitKeywords) {
      if (textMatchesKeyword(normUnit, uk)) {
        unitMatched = true;
        score += 100 + uk.length * 2;
      } else if (!normUnit && textMatchesKeyword(normTopic, uk)) {
        score += 35 + uk.length;
      } else if (!normUnit && normExtra && textMatchesKeyword(normExtra, uk)) {
        score += 25 + uk.length;
      }
    }

    // Nếu dòng đã có tên bài học/ĐVKT (normUnit) cụ thể mà KHÔNG khớp từ khóa bài học của template,
    // tuyệt đối không để từ khóa chung ở tên chủ đề chiếm quyền và áp nhầm YCCĐ của bài khác!
    if (normUnit && !unitMatched) {
      continue;
    }
    if (!unitMatched) {
      const matchedTopicOrExtra = template.unitKeywords.some(
        (uk) => textMatchesKeyword(normTopic, uk) || (normExtra && textMatchesKeyword(normExtra, uk))
      );
      if (!matchedTopicOrExtra) {
        continue;
      }
    }

    if (score > bestScore) {
      bestScore = score;
      bestTemplate = template;
    }
  }

  return bestScore >= (normUnit ? 120 : 80) ? bestTemplate : null;
}

export function generateGDPTObjectives(
  unitName: string,
  topicName: string = '',
  subject: string = '',
  grade: string = '',
  extraContext: string = ''
): LearningObjectives {
  const normSub = (subject || '').toLowerCase().trim();
  const bestTemplate = findBestGDPTTemplate(unitName, topicName, subject, grade, extraContext);

  if (bestTemplate) {
    return {
      recognition: bestTemplate.objectives.recognition,
      comprehension: bestTemplate.objectives.comprehension,
      application: bestTemplate.objectives.application,
    };
  }

  // 2. Tự động sinh YCCĐ trực tiếp theo nội dung bài học và chủ đề (không dùng câu dẫn chung hay dấu ngoặc kép thừa)
  const cleanName =
    (unitName || '')
      .replace(/^(\d+(\.\d+)*\s*)?(bài|chương|chủ đề|tiết)\s*\d+[\s.:-]*\s*/i, '')
      .replace(/^\d+(\.\d+)+\s*/, '')
      .trim() ||
    (topicName || '').replace(/^(chủ đề|chương|phần)\s*\d+[\s.:-]*\s*/i, '').trim() ||
    'nội dung bài học';
  const lowerName = cleanName.charAt(0).toLowerCase() + cleanName.slice(1);

  const isMath = normSub.includes('toán') || normSub.includes('đại số') || normSub.includes('hình học') || normSub.includes('giải tích');
  const isLiterature = normSub.includes('văn') || normSub.includes('ngữ');
  const isScience = normSub.includes('khtn') || normSub.includes('tự nhiên') || normSub.includes('lí') || normSub.includes('hóa') || normSub.includes('sinh');
  const isEnglish = normSub.includes('anh') || normSub.includes('tiếng anh') || normSub.includes('english');
  const isHistoryOrGeo = normSub.includes('sử') || normSub.includes('địa');
  const isTechOrInfo = normSub.includes('công nghệ') || normSub.includes('tin');

  if (isMath) {
    return {
      recognition: `- Nhận biết được khái niệm, định nghĩa, tính chất và công thức toán học của ${lowerName}.\n- Chỉ ra được các yếu tố, kí hiệu và điều kiện xác định của ${lowerName}.`,
      comprehension: `- Giải thích được quy tắc biến đổi, mối liên hệ giữa các đại lượng hoặc tính chất hình học trong ${lowerName}.\n- Thực hiện được các bước giải bài toán cơ bản về ${lowerName}.`,
      application: `- Vận dụng được kiến thức, định lí và công thức của ${lowerName} để giải các bài toán tổng hợp và bài toán gắn với thực tiễn.`,
    };
  }

  if (isLiterature) {
    return {
      recognition: `- Nhận biết được thể loại, đề tài, ngôi kể, phương thức biểu đạt và bố cục của ${lowerName}.\n- Chỉ ra được các chi tiết, hình ảnh tiêu biểu, từ ngữ đặc sắc hoặc biện pháp tu từ trong ${lowerName}.`,
      comprehension: `- Phân tích được ý nghĩa của các chi tiết, hình ảnh, mạch cảm xúc và thông điệp tư tưởng trong ${lowerName}.\n- Nêu được tác dụng của các biện pháp nghệ thuật và khái quát được chủ đề của ${lowerName}.`,
      application: `- Viết được đoạn văn/bài văn hoàn chỉnh và rút ra bài học nhận thức, liên hệ nội dung ${lowerName} với thực tiễn đời sống.`,
    };
  }

  if (isScience) {
    return {
      recognition: `- Nêu được khái niệm, định nghĩa, quy luật, công thức hoặc đặc điểm cơ bản về ${lowerName}.\n- Nhận biết được các đại lượng, đơn vị đo, kí hiệu hoặc dụng cụ thí nghiệm liên quan đến ${lowerName}.`,
      comprehension: `- Giải thích được nguyên lí, bản chất khoa học, cơ chế hoặc mối quan hệ giữa các yếu tố trong ${lowerName}.\n- Phân biệt, so sánh được các khái niệm, quá trình hoặc phân tích số liệu, sơ đồ về ${lowerName}.`,
      application: `- Vận dụng được công thức, quy luật về ${lowerName} để tính toán, giải bài tập và giải thích các hiện tượng thực tế.`,
    };
  }

  if (isHistoryOrGeo) {
    return {
      recognition: `- Nêu được các mốc thời gian, địa điểm, nhân vật lịch sử, sự kiện tiêu biểu hoặc vị trí địa lí, phạm vi lãnh thổ của ${lowerName}.\n- Trình bày được diễn biến chính hoặc các đặc điểm tự nhiên, dân cư, kinh tế cơ bản của ${lowerName}.`,
      comprehension: `- Giải thích được nguyên nhân, điều kiện hình thành và mối quan hệ nhân quả trong ${lowerName}.\n- Phân tích được ý nghĩa lịch sử, tác động kinh tế - xã hội hoặc đặc điểm phân bố của ${lowerName}.`,
      application: `- Đánh giá được vai trò, rút ra bài học lịch sử hoặc xử lí bảng số liệu, biểu đồ, giải thích vấn đề thực tiễn về ${lowerName}.`,
    };
  }

  if (isTechOrInfo) {
    return {
      recognition: `- Nêu được khái niệm, vai trò, cấu tạo, thông số kĩ thuật hoặc quy tắc cơ bản của ${lowerName}.\n- Nhận biết được các kí hiệu quy ước, thành phần giao diện, thiết bị hoặc dụng cụ sử dụng trong ${lowerName}.`,
      comprehension: `- Giải thích được nguyên lí làm việc, chức năng của từng bộ phận hoặc ý nghĩa của các bước quy trình trong ${lowerName}.\n- Đọc hiểu được bản vẽ kĩ thuật, sơ đồ khối hoặc thuật toán liên quan đến ${lowerName}.`,
      application: `- Thiết kế, biểu diễn bản vẽ, lập trình hoặc thực hành xử lí tình huống thực tế đảm bảo đúng quy chuẩn kĩ thuật về ${lowerName}.`,
    };
  }

  if (isEnglish) {
    return {
      recognition: `- Identify key vocabulary, lexical items, phonetic features, and core grammatical structures in ${cleanName}.\n- Recognize specific factual details and main ideas in short listening or reading texts about ${cleanName}.`,
      comprehension: `- Understand and explain the usage of target grammar rules and vocabulary in context related to ${cleanName}.\n- Interpret meaning, infer attitude, and select appropriate communicative responses regarding ${cleanName}.`,
      application: `- Apply learned grammatical structures and vocabulary of ${cleanName} to rewrite sentences, combine ideas, and write coherent paragraphs.`,
    };
  }

  return {
    recognition: `- Nêu được khái niệm, định nghĩa và các đặc điểm, yếu tố cơ bản của ${lowerName}.\n- Nhận biết và chỉ ra đúng các biểu hiện, quy tắc hoặc thành phần của ${lowerName}.`,
    comprehension: `- Giải thích được nguyên lí, tính chất, ý nghĩa và mối liên hệ giữa các yếu tố trong ${lowerName}.\n- Phân biệt, so sánh được các đặc điểm đặc trưng của ${lowerName}.`,
    application: `- Vận dụng được kiến thức, kĩ năng về ${lowerName} để giải quyết bài tập và xử lí các tình huống thực tế.`,
  };
}

/**
 * Sinh đầy đủ 4 mức độ nhận thức (Nhận biết, Thông hiểu, Vận dụng, Vận dụng cao)
 * cho Bản đặc tả Truyền thống (CV 7991 / 5512)
 */
export function generateTraditionalGDPTObjectives(
  unitName: string,
  topicName: string = '',
  subject: string = '',
  grade: string = '',
  extraContext: string = ''
): {
  recognition: string;
  comprehension: string;
  application: string;
  advanced: string;
} {
  const bestTemplate = findBestGDPTTemplate(unitName, topicName, subject, grade, extraContext);
  const base = generateGDPTObjectives(unitName, topicName, subject, grade, extraContext);

  if (bestTemplate?.objectives.advanced) {
    return {
      recognition: base.recognition,
      comprehension: base.comprehension,
      application: base.application,
      advanced: bestTemplate.objectives.advanced,
    };
  }

  const cleanName =
    (unitName || '')
      .replace(/^(\d+(\.\d+)*\s*)?(bài|chương|chủ đề|tiết)\s*\d+[\s.:-]*\s*/i, '')
      .replace(/^\d+(\.\d+)+\s*/, '')
      .trim() ||
    (topicName || '').replace(/^(chủ đề|chương|phần)\s*\d+[\s.:-]*\s*/i, '').trim() ||
    'nội dung bài học';
  const lowerName = cleanName.charAt(0).toLowerCase() + cleanName.slice(1);
  const normSub = (subject || '').toLowerCase().trim();

  let advanced = `- Giải quyết được các bài toán tổng hợp nâng cao hoặc thiết kế phương án xử lí tình huống thực tiễn gắn với ${lowerName}.`;

  if (normSub.includes('toán')) {
    advanced = `- Giải được bài toán cực trị, chứng minh đẳng thức/bất đẳng thức hoặc mô hình hóa bài toán thực tiễn phức tạp về ${lowerName}.`;
  } else if (normSub.includes('văn') || normSub.includes('ngữ')) {
    advanced = `- Đánh giá, so sánh mở rộng giá trị tư tưởng và nghệ thuật của ${lowerName}; viết bài văn nghị luận sáng tạo, lập luận chặt chẽ và có góc nhìn sâu sắc.`;
  } else if (normSub.includes('khtn') || normSub.includes('tự nhiên') || normSub.includes('lí') || normSub.includes('hóa') || normSub.includes('sinh')) {
    advanced = `- Giải được bài tập định lượng tổng hợp nhiều bước, thiết kế phương án thí nghiệm kiểm chứng hoặc đề xuất giải pháp thực tiễn gắn với ${lowerName}.`;
  } else if (normSub.includes('công nghệ') || normSub.includes('tin')) {
    advanced = `- Thiết kế, hoàn thiện bản vẽ kĩ thuật/chương trình hoặc đánh giá, tối ưu hóa quy trình kĩ thuật thực tiễn về ${lowerName}.`;
  } else if (normSub.includes('anh') || normSub.includes('english')) {
    advanced = `- Synthesize and creatively apply advanced vocabulary and grammatical structures related to ${cleanName} to produce extended writing or solve complex communicative tasks.`;
  }

  return {
    recognition: base.recognition,
    comprehension: base.comprehension,
    application: base.application,
    advanced,
  };
}

/**
 * Loại bỏ triệt để các câu dẫn thừa kiểu:
 * "Nhận biết, nêu được các kiến thức trọng tâm theo yêu cầu cần đạt:"
 * "Vận dụng giải bài tập và xử lí tình huống thực tế theo yêu cầu cần đạt:"
 * "Vận dụng cao giải quyết tình huống thực tiễn về:"
 */
export function stripLeadInWrapperPhrases(text: string): string {
  if (!text) return '';
  return text
    .replace(
      /(?:^|\n)\s*[-•+*]?\s*(?:Nhận biết,\s*nêu được các kiến thức trọng tâm theo yêu cầu cần đạt|Nhận biết,\s*nêu được kiến thức cốt lõi|Hiểu,\s*giải thích và phân tích được các nội dung theo yêu cầu cần đạt|Vận dụng giải bài tập và xử lí tình huống thực tế theo yêu cầu cần đạt|Vận dụng cao giải quyết tình huống thực tiễn về)\s*:\s*/gi,
      '\n- '
    )
    .replace(
      /(?:^|\n)\s*[-•+*]?\s*(?:Nhận biết|Thông hiểu|Hiểu|Vận dụng cao|Vận dụng)[^:\n]{0,90}theo yêu cầu cần đạt\s*:\s*/gi,
      '\n- '
    )
    .trim();
}

/**
 * Kiểm tra xem văn bản YCCĐ có nhắc trực tiếp tới khối lớp KHÁC với targetGrade hay không (lỗi nhầm lớp).
 */
export function hasWrongGradeMention(text: string, targetGrade: string = ''): boolean {
  const gNum = extractGradeNumber(targetGrade);
  if (!gNum || !text) return false;
  const regex = /\b(?:lớp|khối|khtn|khoa học tự nhiên|toán(?:\s+học)?|ngữ\s+văn|vật\s+l[íý]|hóa\s+học|sinh\s+học|tin\s+học|công\s+nghệ|lịch\s+sử|địa\s+l[íý])\s+(1[0-2]|[1-9])\b/gi;
  let m: RegExpExecArray | null;
  while ((m = regex.exec(text)) !== null) {
    if (m[1] && m[1] !== gNum) {
      return true;
    }
  }
  return false;
}

/**
 * Kiểm tra xem chuỗi YCCĐ hiện tại có phải là câu mẫu sơ sài / câu dẫn thừa hoặc bị lỗi đối số / nhầm lớp hay không
 */
function isPlaceholderOrTooShortObjective(
  text: string,
  unitName: string = '',
  subject: string = '',
  grade: string = ''
): boolean {
  const t = (text || '').trim();
  if (t.length < 25) return true;
  if (hasWrongGradeMention(t, grade)) return true;
  const lower = t.toLowerCase();
  if (
    lower.includes('theo yêu cầu cần đạt:') ||
    lower.includes('nêu được kiến thức cốt lõi:') ||
    lower.includes('vận dụng cao giải quyết tình huống thực tiễn về') ||
    lower.includes('trong nội dung "') ||
    lower.includes('thuộc đơn vị kiến thức "') ||
    lower.startsWith('- nhận biết được...') ||
    lower.startsWith('- hiểu và phân biệt được...') ||
    lower.startsWith('- vận dụng vào bài tập...') ||
    lower.startsWith('- vận dụng giải quyết vấn đề...') ||
    lower.startsWith('- nhận biết được kiến thức cơ bản về') ||
    lower.startsWith('- hiểu và giải thích được các hiện tượng/quy luật liên quan đến') ||
    (lower.startsWith('- vận dụng kiến thức') && lower.endsWith('để giải bài tập thực tế')) ||
    lower === '- vận dụng cao giải quyết vấn đề mới hoặc tổng hợp' ||
    lower === '- thực hiện theo chuẩn kiến thức kĩ năng ct gdpt 2018.' ||
    lower.includes('trồng trọt, chăn nuôi, chế tạo cơ khí, mạch điện') ||
    lower.includes('chăm sóc cây trồng/vật nuôi, lắp ráp mô hình') ||
    lower.includes('các dụng cụ, thiết bị và kí hiệu kĩ thuật quy chuẩn')
  ) {
    return true;
  }

  const targetGradeNum = extractGradeNumber(grade);
  const lowerSubCheck = (subject || '').trim().toLowerCase();
  const lowerUnitCheck = (unitName || '').trim().toLowerCase();
  // Chặn nội dung sai khối/sai bài trong môn Công nghệ 8 (ví dụ trộn Trồng trọt/Chăn nuôi lớp 7 hoặc Vật liệu mới lớp 11 vào Vật liệu cơ khí lớp 8)
  if (lowerSubCheck.includes('công nghệ') && targetGradeNum === '8') {
    if (
      lower.includes('trồng trọt') ||
      lower.includes('chăn nuôi') ||
      lower.includes('cây trồng') ||
      lower.includes('vật nuôi')
    ) {
      return true;
    }
    if (
      (lowerUnitCheck.includes('vật liệu cơ khí') || lowerUnitCheck.includes('kim loại đen')) &&
      (lower.includes('vật liệu mới') || lower.includes('mạch điện') || lower.includes('bản vẽ nhà'))
    ) {
      return true;
    }
  }

  if (/\(\s*(?:thuộc\s+)?chủ\s+đề\s+\d{1,2}\s*\)/i.test(t)) {
    return true;
  }

  const cleanSub = (subject || '').trim().toLowerCase();
  const cleanUnit = (unitName || '')
    .replace(/^(\d+(\.\d+)*\s*)?(bài|chương|chủ đề|tiết)\s*\d+[\s.:-]*\s*/i, '')
    .replace(/^\d+(\.\d+)+\s*/, '')
    .trim()
    .toLowerCase();

  if (cleanSub && cleanSub !== cleanUnit && lower.includes(`"${cleanSub}"`)) {
    return true;
  }

  if (cleanUnit && cleanUnit.length > 3) {
    const quotedMatch = t.match(/"([^"]+)"/);
    if (quotedMatch && quotedMatch[1]) {
      const quotedText = quotedMatch[1].trim().toLowerCase();
      if (
        quotedText !== cleanUnit &&
        !cleanUnit.includes(quotedText) &&
        !quotedText.includes(cleanUnit)
      ) {
        return true;
      }
    }
  }

  return false;
}

/**
 * Helper: Gộp các gạch đầu dòng không trùng lặp giữa yêu cầu cốt lõi của người dùng và yêu cầu mở rộng theo mức độ
 */
function mergeUniqueBulletLines(primaryText: string, secondaryText: string, maxBullets: number = 4): string {
  const extractLines = (txt: string) =>
    stripLeadInWrapperPhrases(txt || '')
      .split(/\r?\n/)
      .map((l) => l.trim().replace(/^[-•+*]\s*/, '').trim())
      .filter((l) => l.length > 2);

  const primaryLines = extractLines(primaryText);
  const secondaryLines = extractLines(secondaryText);

  const result: string[] = [];
  const normSet: string[] = [];

  const addLine = (line: string) => {
    const clean = line.charAt(0).toUpperCase() + line.slice(1);
    const norm = clean
      .toLowerCase()
      .replace(/[.,;:!?"'()[\]]/g, '')
      .replace(/\s+/g, ' ')
      .trim();
    if (!norm) return;
    const isDuplicate = normSet.some(
      (existing) =>
        existing === norm ||
        (existing.length > 25 && norm.includes(existing)) ||
        (norm.length > 25 && existing.includes(norm))
    );
    if (!isDuplicate && result.length < maxBullets) {
      normSet.push(norm);
      result.push(`- ${clean}`);
    }
  };

  primaryLines.forEach(addLine);
  secondaryLines.forEach(addLine);

  return result.join('\n');
}

/**
 * Trích xuất hạt nhân kiến thức cốt lõi (bỏ các động từ mức độ ở đầu câu) để suy luận cho các mức độ nhận thức khác
 */
function extractCoreKnowledgeKernel(rawItems: string[], unitName: string = '', topicName: string = ''): string {
  const cleanedKernels = rawItems
    .map((item) =>
      stripLeadInWrapperPhrases(item)
        .replace(/^[-•+*]\s*/, '')
        .replace(
          /^(?:nhận biết|thông hiểu|vận dụng cao|vận dụng|mức biết|mức hiểu|nb|th|vd|vdc)\s*[:\-]\s*/i,
          ''
        )
        .replace(
          /^(?:nêu|nhận biết|trình bày|kể tên|liệt kê|chỉ ra|phát biểu|xác định|nhận dạng|biết|hiểu|giải thích|phân biệt|so sánh|mô tả|phân tích|vận dụng|giải quyết|tính toán|tính|thực hành|thiết kế|đề xuất)\s+(?:được\s+)?/i,
          ''
        )
        .replace(/[.]+$/, '')
        .trim()
    )
    .filter((k) => k.length > 2);

  if (cleanedKernels.length === 0) {
    const fallbackName =
      (unitName || topicName || 'nội dung bài học')
        .replace(/^(\d+(\.\d+)*\s*)?(bài|chương|chủ đề|tiết)\s*\d+[\s.:-]*\s*/i, '')
        .replace(/^\d+(\.\d+)+\s*/, '')
        .trim();
    return fallbackName.charAt(0).toLowerCase() + fallbackName.slice(1);
  }
  const joined = cleanedKernels.slice(0, 2).join(', ');
  return joined.charAt(0).toLowerCase() + joined.slice(1);
}

/**
 * Phân tích nội dung "Yêu cầu cần đạt" cốt lõi do người dùng nhập
 * và suy luận, phát triển trực tiếp thành 4 mức độ nhận thức (Nhận biết, Thông hiểu, Vận dụng, Vận dụng cao)
 * phù hợp với nội dung từng mức độ, đơn vị kiến thức (unitName) và chủ đề (topicName)
 * (TUYỆT ĐỐI KHÔNG dùng các câu dẫn kiểu "Nhận biết, nêu được các kiến thức trọng tâm theo yêu cầu cần đạt:...").
 */
export function parseUserCustomObjectives(
  rawText: string,
  unitName: string = '',
  fallback?: {
    recognition: string;
    comprehension: string;
    application: string;
    advanced?: string;
  },
  topicName: string = '',
  subject: string = '',
  grade: string = ''
): {
  recognition: string;
  comprehension: string;
  application: string;
  advanced: string;
} | null {
  const trimmed = stripLeadInWrapperPhrases(rawText || '');
  if (!trimmed) return null;

  const formatBullet = (s: string) => {
    const clean = stripLeadInWrapperPhrases(s)
      .replace(/^[-•+*]\s*/, '')
      .trim();
    if (!clean) return '';
    return `- ${clean.charAt(0).toUpperCase() + clean.slice(1)}`;
  };

  const cleanUnit =
    (unitName || '')
      .replace(/^(\d+(\.\d+)*\s*)?(bài|chương|chủ đề|tiết)\s*\d+[\s.:-]*\s*/i, '')
      .replace(/^\d+(\.\d+)+\s*/, '')
      .trim() ||
    (topicName || '').replace(/^(chủ đề|chương|phần)\s*\d+[\s.:-]*\s*/i, '').trim() ||
    'nội dung bài học';

  const cleanTopic =
    (topicName || '')
      .replace(/^(chủ đề|chương|phần)\s*\d+[\s.:-]*\s*/i, '')
      .replace(/\s*\(\d+\s*tiết\)/gi, '')
      .trim() || cleanUnit;

  // Tìm mẫu YCCĐ chuẩn GDPT 2018 khớp với cả unitName, topicName và nội dung người dùng nhập
  const matchedGDPTObj = generateTraditionalGDPTObjectives(
    unitName,
    topicName,
    subject,
    grade,
    trimmed
  );
  const baseFallback = {
    recognition: matchedGDPTObj.recognition || fallback?.recognition || '',
    comprehension: matchedGDPTObj.comprehension || fallback?.comprehension || '',
    application: matchedGDPTObj.application || fallback?.application || '',
    advanced: matchedGDPTObj.advanced || fallback?.advanced || '',
  };

  const hasExplicitHeaders = /(?:^|\n)\s*[-•+*]?\s*(?:nhận biết|thông hiểu|vận dụng cao|vận dụng|mức biết|mức hiểu|nb|th|vd|vdc)\s*[:\-]/i.test(
    trimmed
  );

  const recBucket: string[] = [];
  const compBucket: string[] = [];
  const appBucket: string[] = [];
  const advBucket: string[] = [];
  const allCoreItems: string[] = [];

  const rawLines = trimmed
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);

  if (hasExplicitHeaders) {
    let currentLevel: 'rec' | 'comp' | 'app' | 'adv' = 'rec';
    for (const line of rawLines) {
      const advMatch = line.match(/^[-•+*]?\s*(?:vận dụng cao|mức vận dụng cao|vdc)\s*[:\-]\s*(.*)$/i);
      const appMatch = !advMatch && line.match(/^[-•+*]?\s*(?:vận dụng|mức vận dụng|vd)\s*[:\-]\s*(.*)$/i);
      const compMatch = line.match(/^[-•+*]?\s*(?:thông hiểu|mức hiểu|hiểu|th)\s*[:\-]\s*(.*)$/i);
      const recMatch = line.match(/^[-•+*]?\s*(?:nhận biết|mức biết|biết|nb)\s*[:\-]\s*(.*)$/i);

      if (advMatch) {
        currentLevel = 'adv';
        if (advMatch[1]?.trim()) {
          advBucket.push(formatBullet(advMatch[1]));
          allCoreItems.push(advMatch[1].trim());
        }
      } else if (appMatch) {
        currentLevel = 'app';
        if (appMatch[1]?.trim()) {
          appBucket.push(formatBullet(appMatch[1]));
          allCoreItems.push(appMatch[1].trim());
        }
      } else if (compMatch) {
        currentLevel = 'comp';
        if (compMatch[1]?.trim()) {
          compBucket.push(formatBullet(compMatch[1]));
          allCoreItems.push(compMatch[1].trim());
        }
      } else if (recMatch) {
        currentLevel = 'rec';
        if (recMatch[1]?.trim()) {
          recBucket.push(formatBullet(recMatch[1]));
          allCoreItems.push(recMatch[1].trim());
        }
      } else {
        const formatted = formatBullet(line);
        if (formatted) {
          allCoreItems.push(line);
          if (currentLevel === 'rec') recBucket.push(formatted);
          else if (currentLevel === 'comp') compBucket.push(formatted);
          else if (currentLevel === 'app') appBucket.push(formatted);
          else advBucket.push(formatted);
        }
      }
    }
  } else {
    const candidateItems: string[] = [];
    for (const line of rawLines) {
      const splitSub = line
        .split(/(?<=[.;])\s+(?=[-•+*]|[A-ZÀ-Ỹ])/u)
        .map((s) => s.trim().replace(/^[-•+*]\s*/, '').trim())
        .filter(Boolean);
      candidateItems.push(...splitSub);
    }

    const unitKeywords = cleanUnit
      .toLowerCase()
      .split(/[\s,.;:–—\-()/]+/)
      .filter((w) => w.length >= 3 && !['các', 'của', 'trong', 'với', 'một', 'những', 'phần', 'bài'].includes(w));

    const unitMatchedItems =
      candidateItems.length > 1 && unitKeywords.length > 0
        ? candidateItems.filter((ci) => {
            const lowerCi = ci.toLowerCase();
            return unitKeywords.some((kw) => lowerCi.includes(kw));
          })
        : [];

    const items = unitMatchedItems.length > 0 ? unitMatchedItems : candidateItems;
    allCoreItems.push(...items);

    for (const item of items) {
      const lower = item.toLowerCase();
      const hasActionVerb = /^(?:nêu|nhận biết|trình bày|kể tên|liệt kê|chỉ ra|phát biểu|xác định|nhận dạng|biết|hiểu|giải thích|phân biệt|so sánh|mô tả|phân tích|lựa chọn|đọc|biểu diễn|vận dụng|giải quyết|giải|tính toán|tính|thực hành|thực hiện|vẽ|lập|thiết kế|đề xuất|đánh giá|sử dụng|viết|làm)\b/i.test(
        item.trim()
      );

      if (/vận dụng cao|sáng tạo|thiết kế|đề xuất giải pháp|bài toán nâng cao|tổng hợp nâng cao|đánh giá|phản biện/i.test(lower)) {
        advBucket.push(formatBullet(item));
      } else if (/vận dụng|tính toán|tính được|giải bài tập|giải quyết|vẽ được|thực hành|lập được|xác định vị trí|ứng dụng/i.test(lower)) {
        appBucket.push(formatBullet(item));
      } else if (/thông hiểu|hiểu|giải thích|phân biệt|so sánh|mô tả|trình bày được cơ chế|phân tích|lựa chọn|đọc và|biểu diễn/i.test(lower)) {
        compBucket.push(formatBullet(item));
      } else if (hasActionVerb) {
        recBucket.push(formatBullet(item));
      } else {
        // Nếu người dùng chỉ nhập cụm danh từ nội dung (ví dụ: "Khái niệm tốc độ, công thức tính tốc độ"),
        // chuyển trực tiếp thành câu YCCĐ tự nhiên không có câu dẫn thừa
        const lowerFirst = item.trim().charAt(0).toLowerCase() + item.trim().slice(1);
        recBucket.push(formatBullet(`Nêu được ${lowerFirst}`));
      }
    }
  }

  // Phát triển trực tiếp các yêu cầu cần đạt theo 4 mức độ gắn với nội dung hạt nhân và đơn vị kiến thức (không dùng câu dẫn)
  const coreKernel = extractCoreKnowledgeKernel(allCoreItems, cleanUnit, cleanTopic);
  const directRec = `- Nêu được khái niệm, đặc điểm và các yếu tố cơ bản về ${coreKernel}.`;
  const directComp = `- Giải thích được bản chất, ý nghĩa và phân biệt được các đặc điểm của ${coreKernel}.`;
  const directApp = `- Vận dụng được kiến thức, công thức về ${coreKernel} để tính toán, giải bài tập và giải thích hiện tượng thực tế.`;
  const directAdv = `- Giải quyết được bài toán tổng hợp nhiều bước hoặc tình huống thực tiễn gắn với ${coreKernel}.`;

  return {
    recognition: mergeUniqueBulletLines(
      recBucket.join('\n'),
      baseFallback.recognition || directRec,
      3
    ),
    comprehension: mergeUniqueBulletLines(
      compBucket.join('\n'),
      baseFallback.comprehension || directComp,
      3
    ),
    application: mergeUniqueBulletLines(
      appBucket.join('\n'),
      baseFallback.application || directApp,
      3
    ),
    advanced: mergeUniqueBulletLines(
      advBucket.join('\n'),
      baseFallback.advanced || directAdv,
      2
    ),
  };
}

/**
 * Đảm bảo một dòng trong Bản đặc tả Truyền thống LUÔN CÓ ĐẦY ĐỦ "Yêu cầu cần đạt"
 * chi tiết cho tất cả các mức độ nhận thức (Nhận biết, Thông hiểu, Vận dụng, Vận dụng cao),
 * kết hợp trực tiếp Yêu cầu cần đạt cốt lõi do người dùng nhập với các mức độ nhận thức phù hợp nội dung và chủ đề.
 */
export function ensureTraditionalLearningObjectives<
  T extends {
    unitName?: string;
    topicName?: string;
    customObjectivesRaw?: string;
    learningObjectives?: {
      recognition?: string;
      comprehension?: string;
      application?: string;
      advanced?: string;
    };
  }
>(item: T, subject: string = '', grade: string = ''): {
  recognition: string;
  comprehension: string;
  application: string;
  advanced: string;
} {
  const uName = item.unitName || '';
  const tName = item.topicName || '';
  const generated = generateTraditionalGDPTObjectives(
    uName,
    tName,
    subject,
    grade,
    item.customObjectivesRaw || ''
  );

  const existing = item.learningObjectives || {};
  const rec = stripLeadInWrapperPhrases(existing.recognition || '');
  const comp = stripLeadInWrapperPhrases(existing.comprehension || '');
  const app = stripLeadInWrapperPhrases(existing.application || '');
  const adv = stripLeadInWrapperPhrases(existing.advanced || '');

  if (item.customObjectivesRaw && item.customObjectivesRaw.trim().length > 0) {
    const parsedCustom = parseUserCustomObjectives(
      item.customObjectivesRaw,
      uName,
      generated,
      tName,
      subject,
      grade
    );
    if (parsedCustom) {
      return {
        recognition: !isPlaceholderOrTooShortObjective(rec, uName, subject, grade)
          ? mergeUniqueBulletLines(parsedCustom.recognition, rec, 4)
          : parsedCustom.recognition,
        comprehension: !isPlaceholderOrTooShortObjective(comp, uName, subject, grade)
          ? mergeUniqueBulletLines(parsedCustom.comprehension, comp, 4)
          : parsedCustom.comprehension,
        application: !isPlaceholderOrTooShortObjective(app, uName, subject, grade)
          ? mergeUniqueBulletLines(parsedCustom.application, app, 4)
          : parsedCustom.application,
        advanced: !isPlaceholderOrTooShortObjective(adv, uName, subject, grade)
          ? mergeUniqueBulletLines(parsedCustom.advanced, adv, 3)
          : parsedCustom.advanced,
      };
    }
  }

  // Trường hợp người dùng nhập trực tiếp yêu cầu cốt lõi vào 1 hoặc một vài ô mức độ (mà các ô mức độ khác còn trống hoặc sơ sài),
  // sử dụng chính nội dung người dùng đã nhập làm hạt nhân để suy luận cho các mức độ còn lại theo đơn vị kiến thức và chủ đề!
  const isValidRec = rec.length > 5 && !isPlaceholderOrTooShortObjective(rec, uName, subject, grade);
  const isValidComp = comp.length > 5 && !isPlaceholderOrTooShortObjective(comp, uName, subject, grade);
  const isValidApp = app.length > 5 && !isPlaceholderOrTooShortObjective(app, uName, subject, grade);
  const isValidAdv = adv.length > 5 && !isPlaceholderOrTooShortObjective(adv, uName, subject, grade);
  const userEnteredLevels = [
    isValidRec ? rec : '',
    isValidComp ? comp : '',
    isValidApp ? app : '',
    isValidAdv ? adv : '',
  ].filter(Boolean);
  const hasSomeEmptyOrShort = !isValidRec || !isValidComp || !isValidApp || !isValidAdv;

  if (userEnteredLevels.length > 0 && hasSomeEmptyOrShort) {
    const combinedRaw = [
      isValidRec ? `Nhận biết: ${rec}` : '',
      isValidComp ? `Thông hiểu: ${comp}` : '',
      isValidApp ? `Vận dụng: ${app}` : '',
      isValidAdv ? `Vận dụng cao: ${adv}` : '',
    ]
      .filter(Boolean)
      .join('\n');
    const expandedFromPartial = parseUserCustomObjectives(
      combinedRaw,
      uName,
      generated,
      tName,
      subject,
      grade
    );
    if (expandedFromPartial) {
      return {
        recognition: !isPlaceholderOrTooShortObjective(rec, uName, subject, grade) ? rec : expandedFromPartial.recognition,
        comprehension: !isPlaceholderOrTooShortObjective(comp, uName, subject, grade) ? comp : expandedFromPartial.comprehension,
        application: !isPlaceholderOrTooShortObjective(app, uName, subject, grade) ? app : expandedFromPartial.application,
        advanced: !isPlaceholderOrTooShortObjective(adv, uName, subject, grade) ? adv : expandedFromPartial.advanced,
      };
    }
  }

  return {
    recognition: !isPlaceholderOrTooShortObjective(rec, uName, subject, grade) ? rec : generated.recognition,
    comprehension: !isPlaceholderOrTooShortObjective(comp, uName, subject, grade) ? comp : generated.comprehension,
    application: !isPlaceholderOrTooShortObjective(app, uName, subject, grade) ? app : generated.application,
    advanced: !isPlaceholderOrTooShortObjective(adv, uName, subject, grade) ? adv : generated.advanced,
  };
}

/**
 * Tự động phân tích tên Chủ đề (topicName), Môn học (subject) và Khối lớp (grade)
 * để đề xuất danh sách các Đơn vị kiến thức (units) chuẩn CT GDPT 2018
 * khi người dùng không nhập đơn vị kiến thức của chủ đề.
 */
export function inferKnowledgeUnitsForTopic(
  topicName: string,
  subject: string = '',
  grade: string = ''
): string[] {
  const rawTopic = (topicName || '').trim();
  const cleanTopic = rawTopic
    .replace(/^(chủ đề|chương|phần|mạch)\s*\d+[\s.:-]*\s*/i, '')
    .replace(/\s*\(\d+\s*tiết\)/gi, '')
    .trim();

  if (!cleanTopic) {
    return [
      'Khái niệm và kiến thức cơ bản của chủ đề',
      'Tính chất, quy luật và các dạng bài tập trọng tâm',
      'Vận dụng kiến thức chủ đề vào thực tiễn',
    ];
  }

  const lowerTopic = cleanTopic.toLowerCase();
  const lowerSub = (subject || '').toLowerCase();
  const normGrade = (grade || '').replace(/\D+/g, '').trim();

  // 1. Nếu tên chủ đề có dấu phân cách rõ (dấu ; hoặc dấu - hoặc dấu , liệt kê nhiều ý)
  const splitByDashOrSemi = cleanTopic
    .split(/[;–—]|\s+-\s+/)
    .map((s) => s.trim())
    .filter((s) => s.length > 3);
  if (splitByDashOrSemi.length >= 2 && splitByDashOrSemi.length <= 5) {
    // Mở rộng thêm chi tiết nếu chỉ có 2 ý ngắn
    if (splitByDashOrSemi.length === 2) {
      return [
        splitByDashOrSemi[0],
        splitByDashOrSemi[1],
        `Vận dụng và bài tập tổng hợp: ${splitByDashOrSemi[0]} và ${splitByDashOrSemi[1]}`,
      ];
    }
    return splitByDashOrSemi;
  }

  // 2. Từ điển chuẩn CT GDPT 2018 theo từ khóa chủ đề phổ biến
  const TOPIC_UNIT_DICTIONARY: Array<{
    keywords: string[];
    grades?: string[];
    subjects?: string[];
    units: string[];
  }> = [
    // KHTN 6
    {
      keywords: ['mở đầu', 'phương pháp và kĩ năng', 'phương pháp và kỹ năng', 'nhập môn'],
      grades: ['6'],
      subjects: ['khoa học tự nhiên', 'khtn'],
      units: [
        'Giới thiệu về Khoa học tự nhiên và các lĩnh vực chủ yếu',
        'An toàn trong phòng thực hành và kí hiệu cảnh báo',
        'Sử dụng kính lúp và kính hiển vi quang học',
      ],
    },
    {
      keywords: ['phương pháp và kĩ năng', 'phương pháp và kỹ năng', 'mở đầu'],
      grades: ['7'],
      subjects: ['khoa học tự nhiên', 'khtn'],
      units: [
        'Phương pháp và kĩ năng học tập môn Khoa học tự nhiên',
        'Báo cáo thực hành và thuyết trình vấn đề khoa học',
      ],
    },
    {
      keywords: ['các phép đo', 'phép đo'],
      grades: ['6'],
      subjects: ['khoa học tự nhiên', 'khtn', 'vật lí', 'vật lý'],
      units: [
        'Đo chiều dài',
        'Đo khối lượng',
        'Đo thời gian',
        'Thang nhiệt độ Celsius – Đo nhiệt độ',
      ],
    },
    {
      keywords: ['các thể của chất', 'chất và sự biến đổi'],
      grades: ['6'],
      subjects: ['khoa học tự nhiên', 'khtn', 'hóa học'],
      units: [
        'Sự đa dạng của chất và các thể cơ bản của chất',
        'Sự chuyển thể của chất (nóng chảy, đông đặc, bay hơi, ngưng tụ, sôi)',
      ],
    },
    {
      keywords: ['oxygen', 'không khí'],
      grades: ['6'],
      subjects: ['khoa học tự nhiên', 'khtn', 'hóa học'],
      units: [
        'Tính chất và tầm quan trọng của Oxygen',
        'Thành phần của không khí và bảo vệ môi trường không khí',
      ],
    },
    {
      keywords: ['hỗn hợp', 'tách chất'],
      grades: ['6'],
      subjects: ['khoa học tự nhiên', 'khtn', 'hóa học'],
      units: [
        'Chất tinh khiết, hỗn hợp, dung dịch và huyền phù, nhũ tương',
        'Một số phương pháp tách chất ra khỏi hỗn hợp (lọc, cô cạn, chiết)',
      ],
    },
    {
      keywords: ['tế bào'],
      grades: ['6'],
      subjects: ['khoa học tự nhiên', 'khtn', 'sinh học'],
      units: [
        'Tế bào – Đơn vị cơ sở của sự sống',
        'Cấu tạo và chức năng các thành phần của tế bào (nhân sơ, nhân thực)',
        'Sự lớn lên và phân chia của tế bào',
        'Từ tế bào đến cơ thể (cơ thể đơn bào và đa bào)',
      ],
    },
    {
      keywords: ['đa dạng thế giới sống', 'phân loại thế giới sống'],
      grades: ['6'],
      subjects: ['khoa học tự nhiên', 'khtn', 'sinh học'],
      units: [
        'Phân loại thế giới sống và khóa lưỡng phân',
        'Virus và Vi khuẩn',
        'Đa dạng nguyên sinh vật và Nấm',
        'Đa dạng Thực vật và Động vật',
      ],
    },
    {
      keywords: ['lực'],
      grades: ['6'],
      subjects: ['khoa học tự nhiên', 'khtn', 'vật lí', 'vật lý'],
      units: [
        'Lực và tác dụng của lực – Biểu diễn lực',
        'Biến dạng của lò xo – Phép đo lực',
        'Trọng lực và khối lượng',
        'Lực ma sát và lực cản của nước/không khí',
      ],
    },
    {
      keywords: ['năng lượng'],
      grades: ['6'],
      subjects: ['khoa học tự nhiên', 'khtn', 'vật lí', 'vật lý'],
      units: [
        'Năng lượng và các dạng năng lượng trong tự nhiên',
        'Sự chuyển hóa và định luật bảo toàn năng lượng',
        'Năng lượng hao phí và tiết kiệm năng lượng',
      ],
    },
    // KHTN 7
    {
      keywords: ['nguyên tử', 'bảng tuần hoàn'],
      grades: ['7'],
      subjects: ['khoa học tự nhiên', 'khtn', 'hóa học'],
      units: [
        'Nguyên tử và mô hình cấu tạo nguyên tử Rutherford – Bohr',
        'Nguyên tố hóa học và kí hiệu hóa học',
        'Sơ lược về bảng tuần hoàn các nguyên tố hóa học',
      ],
    },
    {
      keywords: ['phân tử', 'liên kết hóa học'],
      grades: ['7'],
      subjects: ['khoa học tự nhiên', 'khtn', 'hóa học'],
      units: [
        'Phân tử – Đơn chất – Hợp chất',
        'Giới thiệu về liên kết hóa học (liên kết ion và liên kết cộng hóa trị)',
        'Hóa trị và công thức hóa học',
      ],
    },
    {
      keywords: ['tốc độ'],
      grades: ['7'],
      subjects: ['khoa học tự nhiên', 'khtn', 'vật lí', 'vật lý'],
      units: [
        'Tốc độ chuyển động và công thức tính tốc độ',
        'Đo tốc độ bằng dụng cụ thực hành',
        'Đồ thị quãng đường – thời gian',
      ],
    },
    {
      keywords: ['âm thanh', 'sóng âm'],
      grades: ['7'],
      subjects: ['khoa học tự nhiên', 'khtn', 'vật lí', 'vật lý'],
      units: [
        'Mô tả sóng âm và sự truyền sóng âm',
        'Độ to và độ cao của âm',
        'Phản xạ âm, tiếng vang và chống ô nhiễm tiếng ồn',
      ],
    },
    {
      keywords: ['ánh sáng'],
      grades: ['7'],
      subjects: ['khoa học tự nhiên', 'khtn', 'vật lí', 'vật lý'],
      units: [
        'Ánh sáng, tia sáng và vùng tối',
        'Sự phản xạ ánh sáng và định luật phản xạ ánh sáng',
        'Ảnh của vật tạo bởi gương phẳng',
      ],
    },
    {
      keywords: ['từ', 'nam châm', 'từ trường'],
      grades: ['7'],
      subjects: ['khoa học tự nhiên', 'khtn', 'vật lí', 'vật lý'],
      units: [
        'Nam châm và tính chất từ của nam châm',
        'Từ trường, từ phổ và đường sức từ',
        'Từ trường Trái Đất – Sử dụng la bàn và nam châm điện',
      ],
    },
    {
      keywords: ['trao đổi chất', 'chuyển hóa năng lượng'],
      grades: ['7'],
      subjects: ['khoa học tự nhiên', 'khtn', 'sinh học'],
      units: [
        'Khái quát về trao đổi chất và chuyển hóa năng lượng ở sinh vật',
        'Quang hợp ở thực vật và các yếu tố ảnh hưởng',
        'Hô hấp tế bào ở thực vật và động vật',
        'Trao đổi khí, nước và các chất dinh dưỡng ở sinh vật',
      ],
    },
    {
      keywords: ['cảm ứng', 'sinh trưởng', 'sinh sản'],
      grades: ['7'],
      subjects: ['khoa học tự nhiên', 'khtn', 'sinh học'],
      units: [
        'Cảm ứng ở sinh vật và tập tính ở động vật',
        'Sinh trưởng và phát triển ở thực vật và động vật',
        'Sinh sản vô tính và sinh sản hữu tính ở sinh vật',
      ],
    },
    // KHTN 8
    {
      keywords: ['phản ứng hóa học'],
      grades: ['8'],
      subjects: ['khoa học tự nhiên', 'khtn', 'hóa học'],
      units: [
        'Biến đổi vật lí và biến đổi hóa học – Phản ứng hóa học',
        'Định luật bảo toàn khối lượng và phương trình hóa học',
        'Mol và tỉ khối của chất khí – Nồng độ dung dịch',
        'Tính theo phương trình hóa học và tốc độ phản ứng',
      ],
    },
    {
      keywords: ['acid', 'base', 'oxide', 'muối', 'hợp chất thông dụng'],
      grades: ['8'],
      subjects: ['khoa học tự nhiên', 'khtn', 'hóa học'],
      units: [
        'Acid và tính chất hóa học của Acid',
        'Base – Thang pH và chất chỉ thị màu',
        'Oxide và phân loại Oxide',
        'Muối và phân bón hóa học',
      ],
    },
    {
      keywords: ['khối lượng riêng', 'áp suất'],
      grades: ['8'],
      subjects: ['khoa học tự nhiên', 'khtn', 'vật lí', 'vật lý'],
      units: [
        'Khối lượng riêng và xác định khối lượng riêng',
        'Áp suất trên một bề mặt',
        'Áp suất chất lỏng và áp suất khí quyển',
        'Lực đẩy Archimedes và điều kiện vật nổi, vật chìm',
      ],
    },
    {
      keywords: ['tác dụng làm quay', 'đòn bẩy'],
      grades: ['8'],
      subjects: ['khoa học tự nhiên', 'khtn', 'vật lí', 'vật lý'],
      units: [
        'Tác dụng làm quay của lực – Moment lực',
        'Đòn bẩy và ứng dụng của đòn bẩy trong thực tiễn',
      ],
    },
    {
      keywords: ['điện'],
      grades: ['8'],
      subjects: ['khoa học tự nhiên', 'khtn', 'vật lí', 'vật lý'],
      units: [
        'Sự nhiễm điện do cọ xát và dòng điện, nguồn điện',
        'Mạch điện đơn giản và các tác dụng của dòng điện',
        'Cường độ dòng điện và hiệu điện thế',
      ],
    },
    {
      keywords: ['nhiệt', 'năng lượng nhiệt'],
      grades: ['8'],
      subjects: ['khoa học tự nhiên', 'khtn', 'vật lí', 'vật lý'],
      units: [
        'Năng lượng nhiệt và nội năng',
        'Các hình thức truyền nhiệt (dẫn nhiệt, đối lưu, bức xạ nhiệt)',
        'Sự nở vì nhiệt của các chất',
      ],
    },
    {
      keywords: ['sinh học cơ thể người', 'cơ thể người'],
      grades: ['8'],
      subjects: ['khoa học tự nhiên', 'khtn', 'sinh học'],
      units: [
        'Hệ vận động và hệ dinh dưỡng – tiêu hóa ở người',
        'Máu, hệ tuần hoàn và hệ hô hấp ở người',
        'Hệ bài tiết, hệ thần kinh và các giác quan ở người',
        'Hệ nội tiết, da và điều hòa thân nhiệt, sinh sản ở người',
      ],
    },
    // KHTN 9
    {
      keywords: ['năng lượng cơ học', 'công và công suất'],
      grades: ['9'],
      subjects: ['khoa học tự nhiên', 'khtn', 'vật lí', 'vật lý'],
      units: [
        'Động năng, thế năng và cơ năng',
        'Công và công suất',
      ],
    },
    {
      keywords: ['ánh sáng', 'khúc xạ', 'thấu kính'],
      grades: ['9'],
      subjects: ['khoa học tự nhiên', 'khtn', 'vật lí', 'vật lý'],
      units: [
        'Khúc xạ ánh sáng và phản xạ toàn phần',
        'Lăng kính và sự tán sắc ánh sáng, màu sắc các vật',
        'Thấu kính hội tụ, thấu kính phân kì và kính lúp',
      ],
    },
    {
      keywords: ['điện từ', 'dòng điện'],
      grades: ['9'],
      subjects: ['khoa học tự nhiên', 'khtn', 'vật lí', 'vật lý'],
      units: [
        'Điện trở, định luật Ohm và đoạn mạch nối tiếp, song song',
        'Năng lượng điện và công suất điện',
        'Cảm ứng điện từ và dòng điện xoay chiều',
      ],
    },
    {
      keywords: ['kim loại', 'phi kim'],
      grades: ['9'],
      subjects: ['khoa học tự nhiên', 'khtn', 'hóa học'],
      units: [
        'Tính chất vật lí và tính chất hóa học của kim loại',
        'Dãy hoạt động hóa học của kim loại và tách kim loại',
        'Hợp kim và sự ăn mòn kim loại',
        'Sự khác nhau cơ bản giữa phi kim và kim loại',
      ],
    },
    {
      keywords: ['hợp chất hữu cơ', 'hydrocarbon', 'nhiên liệu'],
      grades: ['9'],
      subjects: ['khoa học tự nhiên', 'khtn', 'hóa học'],
      units: [
        'Giới thiệu về hợp chất hữu cơ',
        'Alkane (Methane) và Alkene (Ethylene)',
        'Nguồn nhiên liệu và sử dụng nhiên liệu an toàn, hiệu quả',
      ],
    },
    {
      keywords: ['ethylic alcohol', 'acetic acid', 'dẫn xuất'],
      grades: ['9'],
      subjects: ['khoa học tự nhiên', 'khtn', 'hóa học'],
      units: [
        'Ethylic alcohol (cấu tạo, tính chất và điều chế)',
        'Acetic acid (cấu tạo, tính chất hóa học và ứng dụng)',
        'Lipid, Carbohydrate (Glucose, Saccharose, Tinh bột, Cellulose) và Protein, Polymer',
      ],
    },
    {
      keywords: ['di truyền', 'menđen', 'nhiễm sắc thể', 'gene'],
      grades: ['9'],
      subjects: ['khoa học tự nhiên', 'khtn', 'sinh học'],
      units: [
        'Khái quát về di truyền học và các quy luật di truyền của Mendel',
        'Nucleic acid (DNA, RNA) và ứng dụng, cơ chế tái bản – phiên mã – dịch mã',
        'Đột biến gene, nhiễm sắc thể và di truyền học người',
      ],
    },
    // TOÁN
    {
      keywords: ['số tự nhiên'],
      grades: ['6'],
      subjects: ['toán'],
      units: [
        'Tập hợp các số tự nhiên và các phép tính cộng, trừ, nhân, chia',
        'Lũy thừa với số mũ tự nhiên và thứ tự thực hiện các phép tính',
        'Tính chất chia hết, số nguyên tố, ước chung lớn nhất và bội chung nhỏ nhất',
      ],
    },
    {
      keywords: ['số nguyên'],
      grades: ['6'],
      subjects: ['toán'],
      units: [
        'Tập hợp các số nguyên và thứ tự trong tập hợp số nguyên',
        'Phép cộng, phép trừ và quy tắc dấu ngoặc trong tập số nguyên',
        'Phép nhân, phép chia hết, ước và bội của một số nguyên',
      ],
    },
    {
      keywords: ['số hữu tỉ', 'số thực'],
      grades: ['7'],
      subjects: ['toán'],
      units: [
        'Tập hợp số hữu tỉ và các phép tính với số hữu tỉ',
        'Lũy thừa của một số hữu tỉ và thứ tự thực hiện phép tính',
        'Số thập phân vô hạn tuần hoàn, số vô tỉ, căn bậc hai số học và tập hợp số thực',
      ],
    },
    {
      keywords: ['đa thức một biến', 'đa thức'],
      grades: ['7'],
      subjects: ['toán'],
      units: [
        'Biểu thức đại số và đa thức một biến',
        'Phép cộng, phép trừ đa thức một biến',
        'Phép nhân và phép chia đa thức một biến',
      ],
    },
    {
      keywords: ['đa thức', 'hằng đẳng thức'],
      grades: ['8'],
      subjects: ['toán'],
      units: [
        'Đơn thức và đa thức nhiều biến – Các phép tính với đa thức',
        'Những hằng đẳng thức đáng nhớ',
        'Phân tích đa thức thành nhân tử',
      ],
    },
    {
      keywords: ['hàm số'],
      grades: ['8'],
      subjects: ['toán'],
      units: [
        'Khái niệm hàm số và đồ thị của hàm số',
        'Hàm số bậc nhất y = ax + b (a ≠ 0) và đồ thị',
        'Hệ số góc của đường thẳng',
      ],
    },
    {
      keywords: ['hàm số'],
      grades: ['9'],
      subjects: ['toán'],
      units: [
        'Hàm số y = ax² (a ≠ 0) và đồ thị',
        'Phương trình bậc hai một ẩn và định lí Viète',
      ],
    },
    {
      keywords: ['hàm số'],
      grades: ['10'],
      subjects: ['toán'],
      units: [
        'Hàm số và đồ thị của hàm số',
        'Hàm số bậc hai, đồ thị hàm số bậc hai và ứng dụng',
        'Dấu của tam thức bậc hai và bất phương trình bậc hai một ẩn',
      ],
    },
    {
      keywords: ['hàm số'],
      grades: ['12'],
      subjects: ['toán'],
      units: [
        'Tính đơn điệu và cực trị của hàm số',
        'Giá trị lớn nhất, giá trị nhỏ nhất của hàm số và đường tiệm cận',
        'Khảo sát sự biến thiên và vẽ đồ thị của hàm số',
      ],
    },
    {
      keywords: ['tam giác', 'hình học phẳng'],
      grades: ['7'],
      subjects: ['toán'],
      units: [
        'Tổng các góc trong một tam giác',
        'Các trường hợp bằng nhau của hai tam giác',
        'Tam giác cân, đường trung trực và các đường đồng quy trong tam giác',
      ],
    },
    {
      keywords: ['tam giác', 'đồng dạng', 'pythagore', 'thalès'],
      grades: ['8'],
      subjects: ['toán'],
      units: [
        'Định lí Pythagore',
        'Định lí Thalès trong tam giác và đường trung bình của tam giác',
        'Hai tam giác đồng dạng và các trường hợp đồng dạng của hai tam giác',
      ],
    },
    {
      keywords: ['tam giác', 'lượng giác'],
      grades: ['9'],
      subjects: ['toán'],
      units: [
        'Tỉ số lượng giác của góc nhọn',
        'Một số hệ thức về cạnh và góc trong tam giác vuông',
      ],
    },
    {
      keywords: ['tứ giác'],
      grades: ['8'],
      subjects: ['toán'],
      units: [
        'Tứ giác và hình thang, hình thang cân',
        'Hình bình hành và hình chữ nhật',
        'Hình thoi và hình vuông',
      ],
    },
    // CÔNG NGHỆ 8
    {
      keywords: ['bản vẽ kĩ thuật', 'hình chiếu', 'vẽ kĩ thuật'],
      grades: ['8', '10', '11'],
      subjects: ['công nghệ'],
      units: [
        'Tiêu chuẩn trình bày bản vẽ kĩ thuật',
        'Hình chiếu vuông góc và quy trình vẽ ba hình chiếu của vật thể',
        'Bản vẽ chi tiết, bản vẽ lắp và bản vẽ nhà',
      ],
    },
    {
      keywords: ['vật liệu cơ khí', 'gia công cơ khí', 'cơ khí'],
      grades: ['8'],
      subjects: ['công nghệ'],
      units: [
        'Khái quát về vật liệu cơ khí',
        'Các loại vật liệu cơ khí thông dụng (kim loại đen, kim loại màu, phi kim loại)',
        'Dụng cụ gia công và kĩ thuật đo, cưa, đục, dũa kim loại',
        'Truyền và biến đổi chuyển động',
      ],
    },
    {
      keywords: ['truyền chuyển động', 'biến đổi chuyển động'],
      grades: ['8'],
      subjects: ['công nghệ'],
      units: [
        'Truyền chuyển động (bộ truyền đai, xích, bánh răng) và tỉ số truyền',
        'Cơ cấu biến đổi chuyển động (tay quay – con trượt, tay quay – thanh lắc)',
      ],
    },
    {
      keywords: ['an toàn điện', 'mạch điện điều khiển', 'kĩ thuật điện'],
      grades: ['8'],
      subjects: ['công nghệ'],
      units: [
        'An toàn điện và biện pháp phòng tránh tai nạn điện',
        'Mạch điện và mạch điện điều khiển sử dụng mô đun cảm biến',
        'Ngành nghề phổ biến trong lĩnh vực cơ khí và kĩ thuật điện',
      ],
    },
    {
      keywords: ['thiết kế kĩ thuật', 'thiết kế'],
      grades: ['8'],
      subjects: ['công nghệ'],
      units: [
        'Khái quát về thiết kế kĩ thuật',
        'Quy trình thiết kế kĩ thuật',
      ],
    },
  ];

  const targetGradeNum = extractGradeNumber(grade) || normGrade;
  for (const entry of TOPIC_UNIT_DICTIONARY) {
    if (entry.grades && entry.grades.length > 0 && targetGradeNum && !entry.grades.includes(targetGradeNum)) {
      continue;
    }
    if (entry.subjects && entry.subjects.length > 0 && lowerSub) {
      if (!subjectMatchesList(lowerSub, entry.subjects)) continue;
    }
    if (entry.keywords.some((kw) => textMatchesKeyword(lowerTopic, kw))) {
      return entry.units;
    }
  }

  // 3. Nếu không nằm trong từ điển cố định, tự động phân tách thành 3 đơn vị kiến thức chuẩn cấu trúc chương trình GDPT 2018
  return [
    `Khái niệm, đặc điểm và kiến thức nền tảng về ${cleanTopic}`,
    `Tính chất, quy luật và phương pháp phân tích trong ${cleanTopic}`,
    `Vận dụng giải bài tập và xử lí tình huống thực tiễn về ${cleanTopic}`,
  ];
}

/**
 * Đảm bảo một dòng trong Bản đặc tả CV 7991 LUÔN CÓ ĐẦY ĐỦ 3 mức độ (Nhận biết, Thông hiểu, Vận dụng)
 */
export function ensureCV7991LearningObjectives<
  T extends {
    unitName?: string;
    topicName?: string;
    customObjectivesRaw?: string;
    learningObjectives?: {
      recognition?: string;
      comprehension?: string;
      application?: string;
    };
  }
>(item: T, subject: string = '', grade: string = ''): LearningObjectives {
  const generated = generateGDPTObjectives(
    item.unitName || '',
    item.topicName || '',
    subject,
    grade
  );

  const existing = item.learningObjectives || ({} as Partial<LearningObjectives>);
  const rec = (existing.recognition || '').trim();
  const comp = (existing.comprehension || '').trim();
  const app = (existing.application || '').trim();

  if (item.customObjectivesRaw && item.customObjectivesRaw.trim().length > 0) {
    const parsedCustom = parseUserCustomObjectives(
      item.customObjectivesRaw,
      item.unitName || '',
      generated,
      item.topicName || '',
      subject,
      grade
    );
    if (parsedCustom) {
      return {
        recognition: !isPlaceholderOrTooShortObjective(rec, item.unitName || '', subject, grade)
          ? mergeUniqueBulletLines(parsedCustom.recognition, rec)
          : parsedCustom.recognition,
        comprehension: !isPlaceholderOrTooShortObjective(comp, item.unitName || '', subject, grade)
          ? mergeUniqueBulletLines(parsedCustom.comprehension, comp)
          : parsedCustom.comprehension,
        application: !isPlaceholderOrTooShortObjective(app, item.unitName || '', subject, grade)
          ? mergeUniqueBulletLines(parsedCustom.application, app)
          : parsedCustom.application,
      };
    }
  }

  return {
    recognition: !isPlaceholderOrTooShortObjective(rec, item.unitName || '', subject, grade) ? rec : generated.recognition,
    comprehension: !isPlaceholderOrTooShortObjective(comp, item.unitName || '', subject, grade) ? comp : generated.comprehension,
    application: !isPlaceholderOrTooShortObjective(app, item.unitName || '', subject, grade) ? app : generated.application,
  };
}

/**
 * Gợi ý các động từ hành vi chuẩn đánh giá năng lực theo GDPT 2018 (Bloom)
 */
export const BLOOM_GDPT_VERBS = {
  recognition: [
    'Nêu được...',
    'Nhận biết được...',
    'Phát biểu được...',
    'Liệt kê được...',
    'Chỉ ra được...',
    'Xác định được...',
    'Kể tên được...',
    'Trình bày được khái niệm...',
  ],
  comprehension: [
    'Giải thích được...',
    'Phân biệt được...',
    'So sánh được...',
    'Phân tích được...',
    'Lấy được ví dụ minh họa...',
    'Lựa chọn được...',
    'Mô tả được cơ chế/quy luật...',
    'Biểu diễn được...',
  ],
  application: [
    'Vận dụng được...',
    'Giải quyết được bài toán/tình huống thực tiễn...',
    'Tính toán được trong các điều kiện thực tế...',
    'Thực hành đo/lắp ráp an toàn...',
    'Thiết kế/Đề xuất giải pháp...',
    'Đánh giá và đưa ra nhận xét...',
    'Liên hệ thực tế bản thân...',
  ],
};


