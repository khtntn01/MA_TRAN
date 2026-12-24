export interface LevelDistribution {
  recognition: number; // Biết
  comprehension: number; // Hiểu
  application: number; // Vận dụng
  note?: string; // Ví dụ: (C1), (C1, NL1)
}

export interface LearningObjectives {
  recognition: string; // Nhận biết
  comprehension: string; // Thông hiểu
  application: string; // Vận dụng
  advanced?: string; // Vận dụng cao
}

export interface TextbookReferenceLink {
  id: string;
  url: string;
  title?: string;
  status?: 'fetched' | 'saved_only' | 'error';
  charCount?: number;
  extractedText?: string;
  errorMessage?: string;
}

export interface TextbookReferenceData {
  bookSeries?: string; // 'Kết nối tri thức với cuộc sống' | 'Chân trời sáng tạo' | 'Cánh diều' | 'SGK / Tài liệu khác'
  fileName?: string;
  fileType?: string; // 'pdf' | 'docx' | 'txt'
  fileSizeBytes?: number;
  extractedText: string;
  base64Data?: string;
  mimeType?: string;
  referenceLinks?: TextbookReferenceLink[];
}

export interface SubSubjectConfig {
  id: string;
  name: string; // Ví dụ: Vật lí, Hóa học, Sinh học, Lịch sử, Địa lí
  totalScore: number; // Tổng điểm của phân môn (bắt buộc = multipleChoiceScore + essayScore)
  multipleChoiceScore: number; // Điểm trắc nghiệm của phân môn
  multipleChoiceCount: number; // Số câu trắc nghiệm của phân môn
  essayScore: number; // Điểm tự luận của phân môn
  essayCount: number; // Số câu tự luận của phân môn
  trueFalseScore?: number; // Tùy chọn cho CV 7991
  shortAnswerScore?: number; // Tùy chọn cho CV 7991
}

export interface MatrixUnitItem {
  id: string;
  subSubject?: string; // Tên phân môn (ví dụ: Vật lí, Hóa học, Sinh học, Lịch sử, Địa lí)
  topicName: string; // Tên Chủ đề / Chương
  unitName: string; // Nội dung / Đơn vị kiến thức
  allocatedScore?: number; // Điểm số phân bổ cho nội dung này (tổng các nội dung = totalScore)
  customObjectivesRaw?: string; // Yêu cầu cần đạt gốc do người dùng tự nhập (nếu có)
  userProvidedObjectives?: boolean; // Đánh dấu YCCĐ do người dùng trực tiếp nhập/sửa (tuyệt đối không tự ý thêm bớt)
  learningObjectives: LearningObjectives;
  multipleChoice: LevelDistribution; // TNKQ Nhiều lựa chọn (4 chọn 1)
  trueFalse: LevelDistribution; // TNKQ Đúng - Sai (4 ý a,b,c,d)
  shortAnswer: LevelDistribution; // TNKQ Trả lời ngắn
  essay: LevelDistribution; // Tự luận
  essayScores?: {
    recognition?: number;
    comprehension?: number;
    application?: number;
  };
}

export interface ExamTitleInfo {
  departmentName: string;
  schoolName: string;
  examTitle: string;
  subject: string;
  grade: string;
  academicYear: string;
  durationMinutes: number;
}

export interface ScoreConfig {
  multipleChoiceScore: number; // Điểm phần Nhiều lựa chọn (ví dụ 3.0)
  trueFalseScore: number; // Điểm phần Đúng - Sai (ví dụ 2.0)
  shortAnswerScore: number; // Điểm phần Trả lời ngắn (ví dụ 2.0)
  essayScore: number; // Điểm phần Tự luận (ví dụ 3.0)
  totalScore: number; // Tổng điểm (thường là 10.0)
  ratioRecognition: number; // % Nhận biết (vd 40%)
  ratioComprehension: number; // % Thông hiểu (vd 30%)
  ratioApplication: number; // % Vận dụng (vd 30%)

  // Cấu hình thang điểm từng câu hỏi
  pointPerMC?: number; // Điểm cho mỗi câu Nhiều lựa chọn đúng (mặc định 0.25đ)
  pointPerTF?: number; // Điểm cho mỗi câu Đúng - Sai (mặc định 1.0đ - mỗi câu bắt buộc có 4 ý)
  pointPerSA?: number; // Điểm cho mỗi câu Trả lời ngắn đúng (mặc định 0.5đ hoặc 0.25đ)
  pointPerEssay?: number; // Điểm ước tính cho mỗi câu Tự luận

  // Cấu hình Phân môn (Vật lí, Hóa học, Sinh học, Lịch sử, Địa lí...)
  enableSubSubjects?: boolean;
  subSubjects?: SubSubjectConfig[];
  textbookData?: TextbookReferenceData;
}

export interface FullExamPlan {
  titleInfo: ExamTitleInfo;
  scoreSettings: ScoreConfig;
  items: MatrixUnitItem[];
  notes: string[];
  uploadedCurriculumSource?: {
    fileName: string;
    uploadedAt: string;
    itemCount: number;
  };
}

export interface CalculatedTotals {
  // Multiple choice
  mcRec: number;
  mcComp: number;
  mcApp: number;
  mcTotal: number;

  // True false
  tfRec: number; // Số ý nhận biết
  tfComp: number; // Số ý thông hiểu
  tfApp: number; // Số ý vận dụng
  tfTotal: number; // Tổng số ý (lệnh hỏi)
  tfQuestions: number; // Tổng số câu Đúng - Sai (mỗi câu bắt buộc có 4 ý)
  tfSubQuestions: number; // Tổng số ý lệnh hỏi = tfTotal

  // Short answer
  saRec: number;
  saComp: number;
  saApp: number;
  saTotal: number;

  // Essay
  esRec: number;
  esComp: number;
  esApp: number;
  esTotal: number;

  // Level totals
  totalRec: number;
  totalComp: number;
  totalApp: number;
  grandTotalQuestions: number; // Tổng số câu toàn đề (MC + TF câu + SA + ES)
  grandTotalSubQuestions: number; // Tổng số lệnh hỏi/ý toàn đề (MC + TF ý + SA + ES)

  // Points breakdown
  pointsByFormat: {
    multipleChoice: number;
    trueFalse: number;
    shortAnswer: number;
    essay: number;
    total: number;
  };

  pointsByLevel: {
    recognition: number;
    comprehension: number;
    application: number;
    total: number;
  };

  pointsByFormatAndLevel: {
    multipleChoice: { recognition: number; comprehension: number; application: number };
    trueFalse: { recognition: number; comprehension: number; application: number };
    shortAnswer: { recognition: number; comprehension: number; application: number };
    essay: { recognition: number; comprehension: number; application: number };
  };

  ratioByFormat: {
    multipleChoice: number;
    trueFalse: number;
    shortAnswer: number;
    essay: number;
  };

  ratioByLevel: {
    recognition: number;
    comprehension: number;
    application: number;
  };
}

export interface GeneratedMCQuestion {
  questionNumber: number;
  questionText: string;
  hasImage?: boolean;
  imageDescription?: string;
  imageSvg?: string;
  imageUrl?: string;
  optionA: string;
  optionB: string;
  optionC: string;
  optionD: string;
  correctAnswer: 'A' | 'B' | 'C' | 'D';
  explanation?: string;
  topic?: string;
  level?: string;
}

export interface GeneratedTFSubItem {
  label: 'a' | 'b' | 'c' | 'd';
  text: string;
  isCorrect: boolean;
  explanation?: string;
}

export interface GeneratedTFQuestion {
  questionNumber: number;
  contextText: string;
  hasImage?: boolean;
  imageDescription?: string;
  imageSvg?: string;
  imageUrl?: string;
  items: GeneratedTFSubItem[];
  topic?: string;
  level?: string;
}

export interface GeneratedSAQuestion {
  questionNumber: number;
  questionText: string;
  hasImage?: boolean;
  imageDescription?: string;
  imageSvg?: string;
  imageUrl?: string;
  correctAnswer: string;
  explanation?: string;
  topic?: string;
  level?: string;
}

export interface GeneratedEssayStep {
  stepText: string;
  points: number;
  answerImageSvg?: string;
  answerImageDescription?: string;
}

export interface GeneratedEssayQuestion {
  questionNumber: number;
  points: number;
  questionText: string;
  hasImage?: boolean;
  imageDescription?: string;
  imageSvg?: string;
  imageUrl?: string;
  answerImageSvg?: string;
  answerImageUrl?: string;
  answerImageDescription?: string;
  detailedSolution?: string;
  guideSteps: GeneratedEssayStep[];
  topic?: string;
  level?: string;
}

export interface ExamScoreScaleSummary {
  part1Score?: number;
  part2Score?: number;
  part3Score?: number;
  part4Score?: number;
  totalScore?: number;
}

export interface GeneratedExamPaper {
  examCode: string;
  title: string;
  subject: string;
  grade: string;
  durationMinutes: number;
  academicYear?: string;
  schoolName?: string;
  departmentName?: string;
  scoreScale?: ExamScoreScaleSummary;
  part1?: {
    title: string;
    instructions?: string;
    questions: GeneratedMCQuestion[];
  };
  part2?: {
    title: string;
    instructions?: string;
    questions: GeneratedTFQuestion[];
  };
  part3?: {
    title: string;
    instructions?: string;
    questions: GeneratedSAQuestion[];
  };
  part4?: {
    title: string;
    instructions?: string;
    questions: GeneratedEssayQuestion[];
  };
}

export interface OriginalExamExtractedImage {
  id: string;
  dataUrl: string;
  mimeType: string;
  caption?: string;
  questionNumber?: number;
}

export interface OriginalQuestionImageHint {
  questionNumber: number;
  part?: string;
  hasImage: boolean;
  description: string;
  imageIndex?: number;
}

export interface OriginalExamAnalysis {
  fileName?: string;
  fileType?: 'docx' | 'pdf' | 'txt';
  detectedSubject?: string;
  detectedGrade?: string;
  detectedDuration?: number;
  detectedTitle?: string;
  detectedSchool?: string;
  summary: string;
  totalEstimatedQuestions: number;
  partCounts: {
    part1MC: number;
    part2TF: number;
    part3SA: number;
    part4Essay: number;
  };
  totalEstimatedScore: number;
  topicsList?: string[];
  cleanExamText?: string;
  cleanExamHtml?: string;
  originalImages?: OriginalExamExtractedImage[];
  questionImageMap?: OriginalQuestionImageHint[];
}

export interface SimilarExamSettings {
  count: number; // 1, 2, 3, 4
  similarityType: 'parallel' | 'equivalent' | 'shuffle_variant';
  examCodes: string[];
  subject: string;
  grade: string;
  durationMinutes: number;
  examTitle: string;
  schoolName: string;
  academicYear: string;
  generateDiagrams: boolean;
  includeRubric: boolean;
}

export type AppMode = 'matrix_plan' | 'similar_exam' | 'traditional_exam' | 'matrix_upload_exam' | 'help_guide' | 'buy_coffee';

export interface UploadedDocItem {
  id: string;
  fileName: string;
  fileType: 'docx' | 'xlsx' | 'pdf' | 'txt';
  fileSize: number;
  extractedText?: string;
  previewTables?: string[][][];
  base64Data?: string;
  status: 'ready' | 'error';
  errorMessage?: string;
}

export interface UploadedMatrixLevelCounts {
  rec: number;
  comp: number;
  app: number;
  adv: number;
}

export interface UploadedMatrixRow {
  id: string;
  topicName: string;
  unitName: string;
  learningObjectives: {
    recognition: string;
    comprehension: string;
    application: string;
    advanced?: string;
  };
  mc: UploadedMatrixLevelCounts;
  tf: UploadedMatrixLevelCounts & { questionCount?: number };
  sa: UploadedMatrixLevelCounts;
  es: UploadedMatrixLevelCounts & { points?: number };
  allocatedScore?: number;
  note?: string;
}

export interface UploadedMatrixAnalysis {
  summary: string;
  matrixFormat: 'cv7991' | 'traditional_mc_essay' | 'mixed' | 'custom';
  detectedPartTitles?: {
    part1Title?: string;
    part2Title?: string;
    part3Title?: string;
    part4Title?: string;
  };
  detectedLevelScheme?: string;
  detectedMetadata: {
    departmentName?: string;
    schoolName?: string;
    examTitle?: string;
    subject?: string;
    grade?: string;
    academicYear?: string;
    durationMinutes?: number;
    totalScore?: number;
  };
  scoreStructure: {
    mcTotalQuestions: number;
    mcTotalScore: number;
    pointPerMC: number;
    tfTotalQuestions: number;
    tfTotalSubItems: number;
    tfTotalScore: number;
    pointPerTF: number;
    saTotalQuestions: number;
    saTotalScore: number;
    pointPerSA: number;
    esTotalQuestions: number;
    esTotalScore: number;
    totalScore: number;
    tfCountsAsSubItems?: boolean;
  };
  rows: UploadedMatrixRow[];
  referenceSummary?: string;
  warnings?: string[];
}

export interface MatrixExamGenerationConfig {
  departmentName: string;
  schoolName: string;
  examTitle: string;
  subject: string;
  grade: string;
  academicYear: string;
  durationMinutes: number;
  totalScore: number;
  numberOfExams: number;
  examCodes: string;
  referenceUsageMode: 'strict_style_new_questions' | 'adapt_reference' | 'extract_and_supplement';
  generateDiagrams: boolean;
  includeAnswerKey: boolean;
  customInstructions: string;
}
