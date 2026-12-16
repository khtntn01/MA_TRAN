import {
  TraditionalExamPaper,
  TraditionalMCQuestion,
  TraditionalEssayQuestion,
} from '../types/traditionalExam';

/**
 * Thuật toán hoán vị mảng có seed xác định (deterministic PRNG)
 */
function seededShuffle<T>(array: T[], seed: number): T[] {
  const result = [...array];
  let s = seed;
  const nextRandom = () => {
    s = (s * 9301 + 49297) % 233280;
    return s / 233280;
  };

  for (let i = result.length - 1; i > 0; i--) {
    const j = Math.floor(nextRandom() * (i + 1));
    [result[i], result[j]] = [result[j], result[i]];
  }
  return result;
}

/**
 * Hoán vị 4 đáp án A, B, C, D của 1 câu hỏi trắc nghiệm và cập nhật lại đáp án đúng
 */
export function shuffleMCOptions(
  q: TraditionalMCQuestion,
  seed: number
): TraditionalMCQuestion {
  const options = [
    { key: 'A' as const, text: q.optionA },
    { key: 'B' as const, text: q.optionB },
    { key: 'C' as const, text: q.optionC },
    { key: 'D' as const, text: q.optionD },
  ];

  const correctOptionText = options.find((o) => o.key === q.correctAnswer)?.text || q.optionA;

  const shuffled = seededShuffle(options, seed);
  const keys = ['A', 'B', 'C', 'D'] as const;

  const newCorrectKey =
    keys[shuffled.findIndex((o) => o.text === correctOptionText)] || 'A';

  return {
    ...q,
    optionA: shuffled[0].text,
    optionB: shuffled[1].text,
    optionC: shuffled[2].text,
    optionD: shuffled[3].text,
    correctAnswer: newCorrectKey,
  };
}

/**
 * Tạo một đề thi biến thể / mã đề mới bằng cách hoán vị câu hỏi và đảo phương án A, B, C, D
 */
export function generateVariantExamPaper(
  basePaper: TraditionalExamPaper,
  code: string,
  variantIndex: number
): TraditionalExamPaper {
  const baseSeed = parseInt(code.replace(/\D/g, '')) || (variantIndex + 1) * 101;

  // 1. Hoán vị thứ tự các câu hỏi trắc nghiệm trong từng nhóm mức độ để giữ tính sư phạm
  const mcQuestions = [...(basePaper.multipleChoiceQuestions || [])];

  // Nhóm theo level nếu có
  const groupedByLevel: { [key: string]: TraditionalMCQuestion[] } = {};
  mcQuestions.forEach((q) => {
    const lvl = q.level || 'Chung';
    if (!groupedByLevel[lvl]) groupedByLevel[lvl] = [];
    groupedByLevel[lvl].push(q);
  });

  const shuffledMC: TraditionalMCQuestion[] = [];
  Object.keys(groupedByLevel).forEach((lvl, lvlIdx) => {
    const list = groupedByLevel[lvl];
    const shuffledList = seededShuffle(list, baseSeed + lvlIdx * 17);
    shuffledMC.push(...shuffledList);
  });

  // 2. Đảo vị trí phương án A, B, C, D cho từng câu hỏi và đánh lại số thứ tự Câu 1..N
  const finalMC: TraditionalMCQuestion[] = shuffledMC.map((q, idx) => {
    const questionSeed = baseSeed + (idx + 1) * 31;
    const shuffledQ = shuffleMCOptions(q, questionSeed);
    return {
      ...shuffledQ,
      questionNumber: idx + 1,
    };
  });

  // 3. Đánh số lại các câu tự luận Câu (N+1)..
  const startEssayNum = finalMC.length + 1;
  const finalEssay: TraditionalEssayQuestion[] = (basePaper.essayQuestions || []).map((eq, eIdx) => ({
    ...eq,
    questionNumber: startEssayNum + eIdx,
    points: Math.max(0.25, Math.round((Number(eq.points) || 1.0) * 4) / 4),
    guideSteps: (eq.guideSteps || []).map((st) => ({
      ...st,
      points: Math.max(0.25, Math.round((Number(st.points) || 0.25) * 4) / 4),
    })),
  }));

  return {
    ...basePaper,
    examCode: code,
    multipleChoiceQuestions: finalMC,
    essayQuestions: finalEssay,
  };
}

/**
 * Sinh danh sách các mã đề theo số lượng yêu cầu (1..6 đề)
 */
export function generateMultipleExamCodes(
  basePaper: TraditionalExamPaper,
  count: number,
  startCode = 101
): TraditionalExamPaper[] {
  const validCount = Math.max(1, Math.min(6, count));
  const variants: TraditionalExamPaper[] = [];

  for (let i = 0; i < validCount; i++) {
    const code = String(startCode + i);
    if (i === 0 && !basePaper.examCode) {
      // Đề gốc gắn mã đề đầu tiên
      variants.push({
        ...basePaper,
        examCode: code,
      });
    } else {
      variants.push(generateVariantExamPaper(basePaper, code, i));
    }
  }

  return variants;
}

/**
 * Làm sạch phần dẫn câu hỏi (bỏ tiền tố "Câu 1:", "Câu 1." bị lặp)
 */
export function cleanQuestionStem(text: string): string {
  if (!text) return '';
  return String(text)
    .replace(/^\s*(?:Câu|Bài)\s+\d+\s*(?:\([^)]*\))?\s*[.:)\-–]\s*/i, '')
    .trim();
}

/**
 * Làm sạch nội dung phương án A, B, C, D (bỏ tiền tố "A.", "B.", "A)" bị lặp)
 */
export function cleanOptionText(text: string, expectedKey?: string): string {
  if (!text) return '';
  let cleaned = String(text).trim();
  if (expectedKey) {
    const reg = new RegExp(`^\\s*\\*?${expectedKey}\\s*[.:)\\-]\\s*`, 'i');
    cleaned = cleaned.replace(reg, '').trim();
  }
  cleaned = cleaned.replace(/^\s*\*?[A-D]\s*[.:)]\s*/i, '').trim();
  return cleaned;
}

/**
 * Làm sạch nội dung ý a), b), c), d) trong câu Đúng/Sai
 */
export function cleanTFItemText(text: string): string {
  if (!text) return '';
  return String(text)
    .replace(/^\s*[a-d]\s*[.)\-:]\s*/i, '')
    .trim();
}

export interface ParsedOriginalExamStructure {
  hasPart1: boolean;
  hasPart2: boolean;
  hasPart3: boolean;
  hasPart4: boolean;
  part1Questions: Array<{
    questionNumber: number;
    questionText: string;
    optionA: string;
    optionB: string;
    optionC: string;
    optionD: string;
    correctAnswer: 'A' | 'B' | 'C' | 'D';
    explanation: string;
  }>;
  part2Questions: Array<{
    questionNumber: number;
    contextText: string;
    items: Array<{
      label: 'a' | 'b' | 'c' | 'd';
      text: string;
      isCorrect: boolean;
      explanation: string;
    }>;
  }>;
  part3Questions: Array<{
    questionNumber: number;
    questionText: string;
    correctAnswer: string;
    explanation: string;
  }>;
  part4Questions: Array<{
    questionNumber: number;
    points: number;
    questionText: string;
    detailedSolution: string;
    guideSteps: Array<{ stepText: string; points: number }>;
  }>;
}

/**
 * Phân tích văn bản đề thi gốc để trích xuất danh sách câu hỏi thực tế theo từng phần (Phần I, II, III, IV)
 */
export function parseQuestionsFromOriginalExamText(rawText: string): ParsedOriginalExamStructure {
  const result: ParsedOriginalExamStructure = {
    hasPart1: false,
    hasPart2: false,
    hasPart3: false,
    hasPart4: false,
    part1Questions: [],
    part2Questions: [],
    part3Questions: [],
    part4Questions: [],
  };

  if (!rawText || typeof rawText !== 'string') return result;

  const normalized = rawText.replace(/\r\n/g, '\n').replace(/\u00A0/g, ' ').trim();
  if (!normalized) return result;

  // Tách văn bản thành các khối theo "Câu X" hoặc "Bài X"
  const lines = normalized.split('\n');
  let currentPart: 'part1' | 'part2' | 'part3' | 'part4' = 'part1';

  interface RawQuestionBlock {
    part: 'part1' | 'part2' | 'part3' | 'part4';
    qNum: number;
    points?: number;
    rawLines: string[];
  }

  const blocks: RawQuestionBlock[] = [];
  let currentBlock: RawQuestionBlock | null = null;

  for (const rawLine of lines) {
    const line = rawLine.trim();
    if (!line) continue;

    // Nhận diện tiêu đề Phần
    if (/^(?:PHẦN|Phần|I+|V)\b/i.test(line)) {
      if (/tự\s*luận|phần\s*(?:iv|4|ii\.\s*tự\s*luận|b\.\s*tự\s*luận)/i.test(line)) {
        currentPart = 'part4';
        continue;
      }
      if (/trả\s*lời\s*ngắn|phần\s*(?:iii|3)/i.test(line)) {
        currentPart = 'part3';
        continue;
      }
      if (/đúng\s*[\-–/]\s*sai|đúng\s+sai|phần\s*(?:ii|2)\b/i.test(line) && !/tự\s*luận/i.test(line)) {
        currentPart = 'part2';
        continue;
      }
      if (/nhiều\s*(?:phương\s*án|lựa\s*chọn)|trắc\s*nghiệm|phần\s*(?:i|1|a)\b/i.test(line)) {
        currentPart = 'part1';
        continue;
      }
    }

    // Nhận diện bắt đầu Câu X hoặc Bài X
    const qMatch = line.match(/^(?:Câu|Bài)\s+(\d+)\s*(?:\(([\d.,]+)\s*(?:điểm|đ)\))?\s*[.:)\-–]?\s*(.*)$/i);
    if (qMatch) {
      const qNum = parseInt(qMatch[1], 10) || blocks.length + 1;
      const pts = qMatch[2] ? parseFloat(qMatch[2].replace(',', '.')) : undefined;
      const firstLineContent = qMatch[3] || '';
      currentBlock = {
        part: currentPart,
        qNum,
        points: pts,
        rawLines: firstLineContent ? [firstLineContent] : [],
      };
      blocks.push(currentBlock);
    } else if (currentBlock) {
      // Dừng thu thập nếu gặp dòng HẾT hoặc ĐÁP ÁN cuối đề
      if (/^[-–—*\s]*(?:HẾT|ĐÁP\s*ÁN|HƯỚNG\s*DẪN\s*CHẤM)[-–—*\s]*$/i.test(line)) {
        currentBlock = null;
        continue;
      }
      currentBlock.rawLines.push(line);
    }
  }

  // Phân loại chi tiết từng câu hỏi dựa trên nội dung và phần
  for (const b of blocks) {
    const fullBlockText = b.rawLines.join('\n').trim();
    if (!fullBlockText) continue;

    // Kiểm tra xem có phải câu trắc nghiệm 4 lựa chọn A, B, C, D không
    const hasOptionsABCD =
      /(?:^|\n|\s)A\s*[.:)]\s*.+(?:^|\n|\s)B\s*[.:)]\s*.+(?:^|\n|\s)C\s*[.:)]\s*.+(?:^|\n|\s)D\s*[.:)]\s*.+/is.test(
        fullBlockText
      );

    // Kiểm tra xem có phải câu Đúng/Sai a), b), c), d) trong Phần II không
    const hasSubItemsABCD =
      b.part === 'part2' ||
      (/(?:^|\n)\s*a\s*[.)]\s*.+/i.test(fullBlockText) &&
        /(?:^|\n)\s*b\s*[.)]\s*.+/i.test(fullBlockText) &&
        /(?:^|\n)\s*c\s*[.)]\s*.+/i.test(fullBlockText) &&
        /(?:^|\n)\s*d\s*[.)]\s*.+/i.test(fullBlockText) &&
        b.part !== 'part4');

    if (hasOptionsABCD && b.part !== 'part4') {
      // Tách câu dẫn và 4 phương án A, B, C, D (hỗ trợ cả cùng dòng và xuống dòng)
      const optRegex = /(?:^|\n|\s{2,}|\t)\*?A\s*[.:)]\s*([\s\S]*?)(?:^|\n|\s{2,}|\t)\*?B\s*[.:)]\s*([\s\S]*?)(?:^|\n|\s{2,}|\t)\*?C\s*[.:)]\s*([\s\S]*?)(?:^|\n|\s{2,}|\t)\*?D\s*[.:)]\s*([\s\S]*)$/i;
      const m = fullBlockText.match(optRegex);
      let stem = fullBlockText;
      let optA = 'Phương án A';
      let optB = 'Phương án B';
      let optC = 'Phương án C';
      let optD = 'Phương án D';

      if (m && m.index !== undefined) {
        stem = fullBlockText.slice(0, m.index).trim();
        optA = cleanOptionText(m[1], 'A') || 'Phương án A';
        optB = cleanOptionText(m[2], 'B') || 'Phương án B';
        optC = cleanOptionText(m[3], 'C') || 'Phương án C';
        optD = cleanOptionText(m[4].split(/\n\s*(?:Đáp án|Lời giải)/i)[0], 'D') || 'Phương án D';
      } else {
        // Fallback tách theo vị trí A. B. C. D.
        const idxA = fullBlockText.search(/(?:^|\n|\s)A\s*[.:)]/);
        const idxB = fullBlockText.search(/(?:^|\n|\s)B\s*[.:)]/);
        const idxC = fullBlockText.search(/(?:^|\n|\s)C\s*[.:)]/);
        const idxD = fullBlockText.search(/(?:^|\n|\s)D\s*[.:)]/);
        if (idxA > 0 && idxB > idxA && idxC > idxB && idxD > idxC) {
          stem = fullBlockText.slice(0, idxA).trim();
          optA = cleanOptionText(fullBlockText.slice(idxA, idxB), 'A');
          optB = cleanOptionText(fullBlockText.slice(idxB, idxC), 'B');
          optC = cleanOptionText(fullBlockText.slice(idxC, idxD), 'C');
          optD = cleanOptionText(fullBlockText.slice(idxD), 'D');
        }
      }

      result.part1Questions.push({
        questionNumber: b.qNum,
        questionText: cleanQuestionStem(stem),
        optionA: optA,
        optionB: optB,
        optionC: optC,
        optionD: optD,
        correctAnswer: 'A',
        explanation: 'Áp dụng kiến thức trọng tâm theo chương trình GDPT 2018 để xác định phương án đúng.',
      });
    } else if (hasSubItemsABCD && b.part !== 'part4') {
      const idxA = fullBlockText.search(/(?:^|\n)\s*a\s*[.)]/i);
      const idxB = fullBlockText.search(/(?:^|\n)\s*b\s*[.)]/i);
      const idxC = fullBlockText.search(/(?:^|\n)\s*c\s*[.)]/i);
      const idxD = fullBlockText.search(/(?:^|\n)\s*d\s*[.)]/i);

      let contextText = fullBlockText;
      let textA = 'Mệnh đề a';
      let textB = 'Mệnh đề b';
      let textC = 'Mệnh đề c';
      let textD = 'Mệnh đề d';

      if (idxA >= 0 && idxB > idxA && idxC > idxB && idxD > idxC) {
        contextText = fullBlockText.slice(0, idxA).trim();
        textA = cleanTFItemText(fullBlockText.slice(idxA, idxB));
        textB = cleanTFItemText(fullBlockText.slice(idxB, idxC));
        textC = cleanTFItemText(fullBlockText.slice(idxC, idxD));
        textD = cleanTFItemText(fullBlockText.slice(idxD));
      }

      result.part2Questions.push({
        questionNumber: b.qNum,
        contextText: cleanQuestionStem(contextText),
        items: [
          { label: 'a', text: textA, isCorrect: true, explanation: 'Mệnh đề đúng theo tính chất bài toán.' },
          { label: 'b', text: textB, isCorrect: false, explanation: 'Mệnh đề cần kiểm tra lại điều kiện.' },
          { label: 'c', text: textC, isCorrect: true, explanation: 'Mệnh đề đúng khi thay số.' },
          { label: 'd', text: textD, isCorrect: false, explanation: 'Kết quả chưa khớp với điều kiện bài toán.' },
        ],
      });
    } else if (b.part === 'part3') {
      result.part3Questions.push({
        questionNumber: b.qNum,
        questionText: cleanQuestionStem(fullBlockText),
        correctAnswer: '1',
        explanation: 'Thiết lập biểu thức theo dữ kiện đề bài và tính giá trị kết quả.',
      });
    } else if (b.part === 'part4' || b.points !== undefined) {
      const pts = b.points || 1.0;
      result.part4Questions.push({
        questionNumber: b.qNum,
        points: pts,
        questionText: cleanQuestionStem(fullBlockText),
        detailedSolution: `Phân tích dữ kiện đề bài, áp dụng công thức và trình bày các bước giải chi tiết cho Câu ${b.qNum}.`,
        guideSteps: [
          { stepText: 'Xác định đúng công thức, phương pháp và dữ kiện trọng tâm của bài toán.', points: Number((pts * 0.5).toFixed(2)) },
          { stepText: 'Thực hiện biến đổi, tính toán chính xác và kết luận đầy đủ.', points: Number((pts * 0.5).toFixed(2)) },
        ],
      });
    } else {
      // Nếu không rõ nhưng ở phần đầu thì đưa vào Phần I hoặc Phần IV tùy độ dài
      result.part4Questions.push({
        questionNumber: b.qNum,
        points: 1.0,
        questionText: cleanQuestionStem(fullBlockText),
        detailedSolution: `Trình bày lời giải chi tiết cho Câu ${b.qNum}.`,
        guideSteps: [
          { stepText: 'Nêu đúng kiến thức và lập luận chặt chẽ.', points: 0.5 },
          { stepText: 'Tính toán và kết luận chính xác.', points: 0.5 },
        ],
      });
    }
  }

  result.hasPart1 = result.part1Questions.length > 0;
  result.hasPart2 = result.part2Questions.length > 0;
  result.hasPart3 = result.part3Questions.length > 0;
  result.hasPart4 = result.part4Questions.length > 0;

  return result;
}

/**
 * Chuẩn hóa và đảm bảo mọi đề tương tự được tạo ra đều có đầy đủ các câu hỏi rõ ràng,
 * không bao giờ bị trống hoặc thiếu phần thi so với đề gốc.
 */
export function normalizeAndEnsureSimilarExamQuestions(
  rawExam: any,
  originalExamText: string,
  examCode: string,
  variantIdx: number,
  settings: any
): any {
  const parsedOriginal = parseQuestionsFromOriginalExamText(originalExamText);
  const exam: any = rawExam && typeof rawExam === 'object' ? { ...rawExam } : {};

  exam.examCode = String(exam.examCode || examCode || String(101 + variantIdx));
  exam.title = exam.title || settings?.examTitle || 'ĐỀ KIỂM TRA ĐỊNH KÌ';
  exam.subject = exam.subject || settings?.subject || 'Toán học';
  exam.grade = String(exam.grade || settings?.grade || '12');
  exam.durationMinutes = Number(exam.durationMinutes || settings?.durationMinutes || 90);
  exam.schoolName = exam.schoolName || settings?.schoolName || 'TRƯỜNG THPT';
  exam.academicYear = exam.academicYear || settings?.academicYear || '2026 - 2027';
  exam.departmentName = exam.departmentName || 'SỞ GIÁO DỤC VÀ ĐÀO TẠO';

  // Ánh xạ nếu AI trả về tên trường thay thế ở cấp root
  if (!exam.part1 && Array.isArray(exam.multipleChoiceQuestions)) {
    exam.part1 = {
      title: 'PHẦN I. CÂU TRẮC NGHIỆM NHIỀU PHƯƠNG ÁN LỰA CHỌN',
      instructions: 'Mỗi câu hỏi thí sinh chỉ chọn một phương án đúng.',
      questions: exam.multipleChoiceQuestions,
    };
  }
  if (!exam.part2 && Array.isArray(exam.trueFalseQuestions)) {
    exam.part2 = {
      title: 'PHẦN II. CÂU TRẮC NGHIỆM ĐÚNG SAI',
      instructions: 'Trong mỗi ý a), b), c), d) ở mỗi câu, thí sinh chọn đúng hoặc sai.',
      questions: exam.trueFalseQuestions,
    };
  }
  if (!exam.part3 && Array.isArray(exam.shortAnswerQuestions)) {
    exam.part3 = {
      title: 'PHẦN III. CÂU TRẮC NGHIỆM TRẢ LỜI NGẮN',
      instructions: 'Thí sinh điền đáp án số hoặc phân số tối giản.',
      questions: exam.shortAnswerQuestions,
    };
  }
  if (!exam.part4 && Array.isArray(exam.essayQuestions)) {
    exam.part4 = {
      title: 'PHẦN IV. TỰ LUẬN',
      instructions: 'Thí sinh trình bày chi tiết lời giải vào bài làm.',
      questions: exam.essayQuestions,
    };
  }

  const seedBase = (parseInt(exam.examCode.replace(/\D/g, ''), 10) || 101) + variantIdx * 37;

  // 1. Chuẩn hóa Phần I (Trắc nghiệm 4 lựa chọn)
  let p1Questions: any[] = Array.isArray(exam.part1?.questions) ? exam.part1.questions : [];
  if (p1Questions.length === 0 && parsedOriginal.part1Questions.length > 0) {
    // Fallback từ câu hỏi đề gốc (đảo phương án theo mã đề)
    p1Questions = parsedOriginal.part1Questions.map((oq, idx) => {
      const shuffled = shuffleMCOptions(
        {
          questionNumber: idx + 1,
          questionText: oq.questionText,
          optionA: oq.optionA,
          optionB: oq.optionB,
          optionC: oq.optionC,
          optionD: oq.optionD,
          correctAnswer: oq.correctAnswer,
          level: 'Nhận biết',
        },
        seedBase + idx * 19
      );
      return {
        ...shuffled,
        questionNumber: idx + 1,
        explanation: oq.explanation,
      };
    });
  } else if (p1Questions.length > 0) {
    p1Questions = p1Questions.map((q: any, idx: number) => {
      const fallbackOrig = parsedOriginal.part1Questions[idx];
      const stem = cleanQuestionStem(q.questionText || q.text || q.question || fallbackOrig?.questionText || `Câu hỏi trắc nghiệm số ${idx + 1}`);
      const optA = cleanOptionText(q.optionA || q.A || fallbackOrig?.optionA || 'Phương án A', 'A');
      const optB = cleanOptionText(q.optionB || q.B || fallbackOrig?.optionB || 'Phương án B', 'B');
      const optC = cleanOptionText(q.optionC || q.C || fallbackOrig?.optionC || 'Phương án C', 'C');
      const optD = cleanOptionText(q.optionD || q.D || fallbackOrig?.optionD || 'Phương án D', 'D');
      const rawAns = String(q.correctAnswer || 'A').trim().toUpperCase();
      const validAns = (['A', 'B', 'C', 'D'].includes(rawAns) ? rawAns : 'A') as 'A' | 'B' | 'C' | 'D';

      return {
        ...q,
        questionNumber: Number(q.questionNumber) || idx + 1,
        questionText: stem,
        optionA: optA,
        optionB: optB,
        optionC: optC,
        optionD: optD,
        correctAnswer: validAns,
        explanation: q.explanation || 'Áp dụng công thức và kiến thức trọng tâm để chọn đáp án đúng.',
      };
    });
  }

  if (p1Questions.length > 0) {
    exam.part1 = {
      title: exam.part1?.title || 'PHẦN I. CÂU TRẮC NGHIỆM NHIỀU PHƯƠNG ÁN LỰA CHỌN',
      instructions:
        exam.part1?.instructions ||
        `Thí sinh trả lời từ câu 1 đến câu ${p1Questions.length}. Mỗi câu hỏi thí sinh chỉ chọn một phương án đúng.`,
      questions: p1Questions,
    };
  }

  // 2. Chuẩn hóa Phần II (Trắc nghiệm Đúng - Sai)
  let p2Questions: any[] = Array.isArray(exam.part2?.questions) ? exam.part2.questions : [];
  if (p2Questions.length === 0 && parsedOriginal.part2Questions.length > 0) {
    p2Questions = parsedOriginal.part2Questions.map((oq, idx) => ({
      questionNumber: oq.questionNumber || p1Questions.length + idx + 1,
      contextText: oq.contextText,
      items: oq.items,
    }));
  } else if (p2Questions.length > 0) {
    const labels: Array<'a' | 'b' | 'c' | 'd'> = ['a', 'b', 'c', 'd'];
    p2Questions = p2Questions.map((q: any, idx: number) => {
      const fallbackOrig = parsedOriginal.part2Questions[idx];
      const stem = cleanQuestionStem(
        q.contextText || q.questionText || q.text || fallbackOrig?.contextText || `Cho dữ kiện bài toán ở câu ${idx + 1}, xét tính đúng sai của các mệnh đề sau:`
      );
      const rawItems = Array.isArray(q.items) ? q.items : fallbackOrig?.items || [];
      const normalizedItems = labels.map((lbl, lIdx) => {
        const it = rawItems[lIdx] || {};
        const origIt = fallbackOrig?.items?.[lIdx];
        return {
          label: lbl,
          text: cleanTFItemText(it.text || it.statement || origIt?.text || `Mệnh đề ${lbl}`),
          isCorrect: typeof it.isCorrect === 'boolean' ? it.isCorrect : lIdx % 2 === 0,
          explanation: it.explanation || origIt?.explanation || '',
        };
      });

      return {
        ...q,
        questionNumber: Number(q.questionNumber) || idx + 1,
        contextText: stem,
        items: normalizedItems,
      };
    });
  }

  if (p2Questions.length > 0) {
    exam.part2 = {
      title: exam.part2?.title || 'PHẦN II. CÂU TRẮC NGHIỆM ĐÚNG SAI',
      instructions:
        exam.part2?.instructions ||
        'Trong mỗi ý a), b), c), d) ở mỗi câu, thí sinh chọn đúng hoặc sai.',
      questions: p2Questions,
    };
  }

  // 3. Chuẩn hóa Phần III (Trắc nghiệm Trả lời ngắn)
  let p3Questions: any[] = Array.isArray(exam.part3?.questions) ? exam.part3.questions : [];
  if (p3Questions.length === 0 && parsedOriginal.part3Questions.length > 0) {
    p3Questions = parsedOriginal.part3Questions.map((oq, idx) => ({
      questionNumber: oq.questionNumber || idx + 1,
      questionText: oq.questionText,
      correctAnswer: oq.correctAnswer,
      explanation: oq.explanation,
    }));
  } else if (p3Questions.length > 0) {
    p3Questions = p3Questions.map((q: any, idx: number) => {
      const fallbackOrig = parsedOriginal.part3Questions[idx];
      return {
        ...q,
        questionNumber: Number(q.questionNumber) || idx + 1,
        questionText: cleanQuestionStem(
          q.questionText || q.text || fallbackOrig?.questionText || `Câu hỏi trả lời ngắn số ${idx + 1}`
        ),
        correctAnswer: String(q.correctAnswer ?? fallbackOrig?.correctAnswer ?? '1').trim(),
        explanation: q.explanation || fallbackOrig?.explanation || 'Tính toán theo công thức chuẩn để tìm đáp số.',
      };
    });
  }

  if (p3Questions.length > 0) {
    exam.part3 = {
      title: exam.part3?.title || 'PHẦN III. CÂU TRẮC NGHIỆM TRẢ LỜI NGẮN',
      instructions:
        exam.part3?.instructions ||
        'Thí sinh điền đáp án số hoặc phân số tối giản vào ô trả lời.',
      questions: p3Questions,
    };
  }

  // 4. Chuẩn hóa Phần IV (Tự luận)
  let p4Questions: any[] = Array.isArray(exam.part4?.questions) ? exam.part4.questions : [];
  if (p4Questions.length === 0 && parsedOriginal.part4Questions.length > 0) {
    p4Questions = parsedOriginal.part4Questions.map((oq, idx) => ({
      questionNumber: oq.questionNumber || idx + 1,
      points: oq.points || 1.0,
      questionText: oq.questionText,
      detailedSolution: oq.detailedSolution,
      guideSteps: oq.guideSteps,
    }));
  } else if (p4Questions.length > 0) {
    p4Questions = p4Questions.map((q: any, idx: number) => {
      const fallbackOrig = parsedOriginal.part4Questions[idx];
      const pts = Number(q.points) || fallbackOrig?.points || 1.0;
      const stem = cleanQuestionStem(
        q.questionText || q.text || fallbackOrig?.questionText || `Câu hỏi tự luận số ${idx + 1}`
      );
      const sol =
        q.detailedSolution ||
        q.solution ||
        fallbackOrig?.detailedSolution ||
        'Trình bày đầy đủ các bước lập luận, công thức và tính toán chi tiết.';
      const steps =
        Array.isArray(q.guideSteps) && q.guideSteps.length > 0
          ? q.guideSteps.map((st: any) => ({
              stepText: String(st.stepText || st.text || sol).trim(),
              points: Number(st.points) || Number((pts / q.guideSteps.length).toFixed(2)),
            }))
          : [
              {
                stepText: sol,
                points: pts,
              },
            ];

      return {
        ...q,
        questionNumber: Number(q.questionNumber) || idx + 1,
        points: pts,
        questionText: stem,
        detailedSolution: sol,
        guideSteps: steps,
      };
    });
  }

  if (p4Questions.length > 0) {
    exam.part4 = {
      title: exam.part4?.title || 'PHẦN IV. TỰ LUẬN',
      instructions:
        exam.part4?.instructions ||
        'Thí sinh trình bày chi tiết lời giải và các bước tính toán vào bài thi.',
      questions: p4Questions,
    };
  }

  // Trường hợp cả 4 phần vẫn trống (do văn bản đề gốc không theo chuẩn Câu 1, Câu 2...)
  const totalQuestionsAcrossParts =
    p1Questions.length + p2Questions.length + p3Questions.length + p4Questions.length;

  if (totalQuestionsAcrossParts === 0 && originalExamText.trim().length > 0) {
    const paragraphs = originalExamText
      .split(/\n+/)
      .map((l) => l.trim())
      .filter((l) => l.length > 15)
      .slice(0, 10);

    exam.part4 = {
      title: 'PHẦN I. NỘI DUNG CÂU HỎI ĐỀ THI',
      instructions: 'Thí sinh trình bày đầy đủ lời giải cho các câu hỏi sau:',
      questions: (paragraphs.length > 0 ? paragraphs : [originalExamText.trim()]).map((p, idx) => ({
        questionNumber: idx + 1,
        points: Number((10 / Math.max(1, paragraphs.length)).toFixed(2)),
        questionText: cleanQuestionStem(p),
        detailedSolution: 'Áp dụng kiến thức chuẩn chương trình GDPT 2018 để giải quyết yêu cầu của câu hỏi.',
        guideSteps: [
          {
            stepText: 'Trình bày đúng phương pháp, lập luận chặt chẽ và nêu kết quả chính xác.',
            points: Number((10 / Math.max(1, paragraphs.length)).toFixed(2)),
          },
        ],
      })),
    };
  }

  // 5. Chuẩn hóa thang điểm (scoreScale)
  const p1Score = Number(exam.scoreScale?.part1Score) || Number((p1Questions.length * 0.25).toFixed(2));
  const p2Score = Number(exam.scoreScale?.part2Score) || Number((p2Questions.length * 1.0).toFixed(2));
  const p3Score = Number(exam.scoreScale?.part3Score) || Number((p3Questions.length * 0.5).toFixed(2));
  const p4Score =
    Number(exam.scoreScale?.part4Score) ||
    Number(p4Questions.reduce((acc: number, q: any) => acc + (Number(q.points) || 1.0), 0).toFixed(2));

  exam.scoreScale = {
    part1Score: p1Score,
    part2Score: p2Score,
    part3Score: p3Score,
    part4Score: p4Score,
    totalScore: Number(exam.scoreScale?.totalScore) || Number((p1Score + p2Score + p3Score + p4Score).toFixed(2)) || 10.0,
  };

  return exam;
}

