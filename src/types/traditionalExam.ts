import { SubSubjectConfig, TextbookReferenceData } from '../types';
export type { SubSubjectConfig, TextbookReferenceData };

export interface TraditionalKnowledgeUnitInput {
  id: string;
  unitName: string;
  learningObjectives?: string; // Yêu cầu cần đạt do người dùng nhập (không bắt buộc)
}

export interface TraditionalTopicInput {
  id: string;
  subSubject?: string; // Tên phân môn (vd: Vật lí, Hóa học, Sinh học, Lịch sử, Địa lí)
  topicName: string; // Tên Chủ đề / Nội dung kiến thức
  unitName?: string; // Tương thích ngược (chuỗi đơn vị kiến thức)
  units?: TraditionalKnowledgeUnitInput[]; // Danh sách các đơn vị kiến thức trong cùng 1 chủ đề
  allocatedScore: number; // Điểm tổng của chủ đề này do người dùng nhập
  learningObjectives?: string; // Yêu cầu cần đạt do người dùng nhập cho chủ đề (không bắt buộc)
}

export interface TraditionalScoreConfig {
  totalScore: number; // Tổng điểm toàn đề (mặc định 10.0)
  multipleChoiceScore: number; // Tổng điểm trắc nghiệm (mặc định 7.0)
  multipleChoiceCount: number; // Số câu trắc nghiệm (tự tính = multipleChoiceScore / pointPerMC, vd: 28)
  pointPerMC: number; // Số điểm cho 1 câu đúng trắc nghiệm (mặc định 0.25)
  essayScore: number; // Tổng điểm tự luận (mặc định 3.0)
  essayCount: number; // Số câu tự luận (mặc định 3)
  ratioRecognition: number; // % Nhận biết (mặc định 40%)
  ratioComprehension: number; // % Thông hiểu (mặc định 30%)
  ratioApplication: number; // % Vận dụng (mặc định 20%)
  ratioAdvancedApplication: number; // % Vận dụng cao (mặc định 10%)
  ratioMultipleChoice: number; // % Trắc nghiệm (mặc định 70%)
  ratioEssay: number; // % Tự luận (mặc định 30%)
  configuredTopics?: TraditionalTopicInput[]; // Danh sách chủ đề do người dùng nhập
  enableSubSubjects?: boolean; // Bật/tắt chế độ chia theo Phân môn
  subSubjects?: SubSubjectConfig[]; // Danh sách cấu hình từng phân môn
  textbookData?: TextbookReferenceData; // Dữ liệu Sách giáo khoa người dùng tải lên để AI tham khảo
}

export interface TraditionalExamTitleInfo {
  departmentName: string; // Đơn vị cấp trên (mặc định: UBND PHƯỜNG BÁCH QUANG)
  schoolName: string; // Trường THCS / THPT (mặc định: TRƯỜNG TH&THCS BÁCH QUANG)
  examTitle: string; // ĐỀ KIỂM TRA GIỮA KỲ I
  subject: string; // KHOA HỌC TỰ NHIÊN
  subField?: string; // LĨNH VỰC HÓA HỌC
  grade: string; // 7
  academicYear: string; // 2024 - 2025
  durationMinutes: number; // 90
  examTiming?: string; // Kiểm tra giữa học kì 1...
  examFormat?: string; // Kết hợp trắc nghiệm và tự luận
}

export interface TraditionalLevelCount {
  tn: number; // Số câu trắc nghiệm
  tl: number; // Số câu tự luận (hoặc số ý)
}

export interface TraditionalMatrixItem {
  id: string;
  subSubject?: string; // Tên phân môn (vd: Vật lí, Hóa học, Sinh học, Lịch sử, Địa lí)
  topicIndex: number | string; // STT chủ đề (1, 2, 3...)
  topicName: string; // Tên chủ đề / Nội dung kiến thức
  topicAllocatedScore?: number; // Điểm tổng của chủ đề này
  unitCode: string; // Mã đơn vị kiến thức (vd: "1.1", "1.2", "2.1"...)
  unitName: string; // Tên đơn vị kiến thức (vd: "Phương pháp tìm hiểu tự nhiên")
  subTopicHeader?: string; // Tiêu đề nhóm con hiển thị màu đỏ (vd: "Nguyên tử", "Nguyên tố hóa học")
  recognition: TraditionalLevelCount; // Nhận biết
  comprehension: TraditionalLevelCount; // Thông hiểu
  application: TraditionalLevelCount; // Vận dụng
  advanced: TraditionalLevelCount; // Vận dụng cao
  essayScores?: {
    recognition?: number;
    comprehension?: number;
    application?: number;
    advanced?: number;
  };
  rowScore?: number; // Điểm số của đơn vị kiến thức này
  customObjectivesRaw?: string; // Yêu cầu cần đạt gốc do người dùng tự nhập (nếu có)
  userProvidedObjectives?: boolean; // Đánh dấu YCCĐ do người dùng trực tiếp nhập/sửa (tuyệt đối không tự ý thêm bớt)
  learningObjectives?: {
    recognition?: string;
    comprehension?: string;
    application?: string;
    advanced?: string;
  };
  questionCodes?: {
    recognition?: string; // vd: "C1,2"
    comprehension?: string; // vd: "C11,12,13,14"
    application?: string; // vd: "C29"
    advanced?: string; // vd: "C31"
  };
}

export interface TraditionalMCQuestion {
  questionNumber: number; // 1..28
  questionText: string;
  optionA: string;
  optionB: string;
  optionC: string;
  optionD: string;
  correctAnswer: 'A' | 'B' | 'C' | 'D';
  explanation?: string;
  level?: 'Nhận biết' | 'Thông hiểu' | 'Vận dụng' | 'Vận dụng cao';
  unitCode?: string;
  topic?: string;
  hasImage?: boolean;
  imageSvg?: string;
  imageUrl?: string;
  imageDescription?: string;
}

export interface TraditionalEssayStep {
  stepText: string;
  points: number; // vd: 0.25, 0.5
  answerImageSvg?: string;
  answerImageDescription?: string;
}

export interface TraditionalEssayQuestion {
  questionNumber: number; // 29, 30, 31...
  points: number; // 1.0
  questionText: string;
  level: 'Nhận biết' | 'Thông hiểu' | 'Vận dụng' | 'Vận dụng cao';
  unitCode?: string;
  topic?: string;
  guideSteps: TraditionalEssayStep[];
  detailedSolution?: string;
  hasImage?: boolean;
  imageSvg?: string;
  imageUrl?: string;
  imageDescription?: string;
  answerImageSvg?: string;
  answerImageUrl?: string;
  answerImageDescription?: string;
}


export interface TraditionalExamPaper {
  title: string;
  schoolHeader: string;
  departmentHeader: string;
  subjectTitle: string;
  durationMinutes: number;
  academicYear: string;
  examCode?: string; // Mã đề (ví dụ: "101", "102", "Đề 1"...)
  multipleChoicePartTitle: string;
  multipleChoiceQuestions: TraditionalMCQuestion[];
  essayPartTitle: string;
  essayQuestions: TraditionalEssayQuestion[];
}

export interface FullTraditionalExamDossier {
  titleInfo: TraditionalExamTitleInfo;
  scoreConfig: TraditionalScoreConfig;
  items: TraditionalMatrixItem[];
  examPaper: TraditionalExamPaper;
  examVariants?: TraditionalExamPaper[]; // Các mã đề / đề thi biến thể (ví dụ 101, 102, 103, 104)
  activeExamIndex?: number; // Chỉ mục mã đề đang xem (0, 1, 2...)
}

export interface ConfigDiscrepancy {
  hasDiscrepancy: boolean;
  messages: string[];
  totalScoreDiff: number; // Current - Target
  mcScoreDiff: number;
  essayScoreDiff: number;
  recPercentDiff: number;
  compPercentDiff: number;
  appPercentDiff: number;
  advPercentDiff: number;
  topicDiffs: { topicName: string; targetScore: number; currentScore: number; diff: number }[];
}
