/**
 * Danh mục chuẩn Môn học, Khối lớp, Thời gian làm bài và Năm học
 * theo Chương trình Giáo dục Phổ thông 2018 (Bộ GD&ĐT)
 */

export const COMMON_SUBJECTS = [
  'Khoa học tự nhiên',
  'KHTN',
  'Toán',
  'Ngữ văn',
  'Tiếng Anh',
  'Vật lí',
  'Hóa học',
  'Sinh học',
  'Lịch sử và Địa lí',
  'Lịch sử',
  'Địa lí',
  'Giáo dục công dân',
  'Giáo dục kinh tế và pháp luật',
  'Tin học',
  'Công nghệ',
  'Tiếng Việt',
  'Khoa học',
  'Tự nhiên và Xã hội',
  'Đạo đức',
  'Giáo dục quốc phòng và an ninh',
  'Giáo dục thể chất',
  'Âm nhạc',
  'Mĩ thuật',
  'Nghệ thuật',
  'Hoạt động trải nghiệm, hướng nghiệp',
  'Giáo dục địa phương',
];

export const COMMON_GRADES = ['6', '7', '8', '9', '10', '11', '12'];

export const COMMON_DURATIONS = [15, 45, 60, 90, 120, 180];

export const COMMON_ACADEMIC_YEARS = [
  '2026 - 2027',
  '2026-2027',
  '2025 - 2026',
  '2024 - 2025',
];

export const DEFAULT_ACADEMIC_YEAR = '2026 - 2027';

export const COMMON_EXAM_TITLES = [
  'KIỂM TRA GIỮA HỌC KÌ I',
  'KIỂM TRA CUỐI HỌC KÌ I',
  'KIỂM TRA GIỮA HỌC KÌ II',
  'KIỂM TRA CUỐI HỌC KÌ II',
  'KIỂM TRA THƯỜNG XUYÊN (15 PHÚT)',
  'KIỂM TRA ĐỊNH KÌ (45 PHÚT)',
  'KIỂM TRA ĐỊNH KÌ',
  'KIỂM TRA HỌC KÌ I',
  'KIỂM TRA HỌC KÌ II',
  'KHẢO SÁT CHẤT LƯỢNG ĐẦU NĂM',
  'KHẢO SÁT CHẤT LƯỢNG HỌC KÌ I',
  'KHẢO SÁT CHẤT LƯỢNG HỌC KÌ II',
  'ĐỀ THI THỬ TUYỂN SINH VÀO LỚP 10',
  'ĐỀ THI THỬ TỐT NGHIỆP THPT',
  'ĐỀ THI HỌC SINH GIỎI CẤP TRƯỜNG',
  'ĐỀ THI HỌC SINH GIỎI CẤP TỈNH',
];

export const COMMON_SUB_SUBJECTS = [
  'Vật lí',
  'Hóa học',
  'Sinh học',
  'Lịch sử',
  'Địa lí',
  'Trái Đất và bầu trời',
  'Công nghệ',
  'Tin học',
];

import { SubSubjectConfig } from '../types';

export function balanceSubSubjectsToOverall(
  existingSubs: SubSubjectConfig[],
  totalScore: number = 10.0,
  mcScore: number = 7.0,
  essayScore: number = 3.0,
  pointPerMC: number = 0.25,
  essayCount: number = 3
): SubSubjectConfig[] {
  const count = existingSubs.length;
  if (count === 0) return [];

  const safePtMC = pointPerMC > 0 ? pointPerMC : 0.25;
  const totalMCCount = Math.max(0, Math.round(mcScore / safePtMC));
  const totalTLCount = essayScore > 0 ? Math.max(1, essayCount || count) : 0;

  // Chia số câu TN đều cho các phân môn
  const baseMC = Math.floor(totalMCCount / count);
  let remMC = totalMCCount - baseMC * count;
  const mcCounts = existingSubs.map((_, idx) => {
    const add = idx < remMC ? 1 : 0;
    return baseMC + add;
  });

  // Chia điểm Tự luận (bội số 0.25) đều cho các phân môn
  const totalEssayQuarters = Math.max(0, Math.round(essayScore * 4));
  const baseEQ = Math.floor(totalEssayQuarters / count);
  let remEQ = totalEssayQuarters - baseEQ * count;
  const essayQuarters = existingSubs.map((_, idx) => {
    const add = idx < remEQ ? 1 : 0;
    return baseEQ + add;
  });

  // Chia số câu TL cho các phân môn có điểm TL > 0
  const baseTL = Math.floor(totalTLCount / count);
  let remTL = totalTLCount - baseTL * count;
  const tlCounts = existingSubs.map((_, idx) => {
    if (essayQuarters[idx] <= 0) return 0;
    const add = idx < remTL ? 1 : 0;
    return Math.max(1, baseTL + add);
  });

  return existingSubs.map((sub, idx) => {
    const subMCCount = mcCounts[idx];
    const subMCScore = Number((subMCCount * safePtMC).toFixed(2));
    const subESScore = Number((essayQuarters[idx] * 0.25).toFixed(2));
    const subTotal = Number((subMCScore + subESScore).toFixed(2));
    return {
      ...sub,
      id: sub.id || `sub_${idx + 1}_${Date.now()}`,
      name: sub.name || COMMON_SUB_SUBJECTS[idx % COMMON_SUB_SUBJECTS.length],
      totalScore: subTotal,
      multipleChoiceCount: subMCCount,
      multipleChoiceScore: subMCScore,
      essayCount: tlCounts[idx],
      essayScore: subESScore,
    };
  });
}

export function createDefaultSubSubjects(
  subject: string = 'Khoa học tự nhiên',
  totalScore: number = 10.0,
  mcScore: number = 7.0,
  essayScore: number = 3.0,
  pointPerMC: number = 0.25,
  essayCount: number = 3
): SubSubjectConfig[] {
  const sLower = (subject || '').toLowerCase();
  const defaultNames =
    sLower.includes('lịch sử') || sLower.includes('địa lí') || sLower.includes('địa lý')
      ? ['Lịch sử', 'Địa lí']
      : ['Vật lí', 'Hóa học', 'Sinh học'];

  const initial: SubSubjectConfig[] = defaultNames.map((name, idx) => ({
    id: `sub_${idx + 1}`,
    name,
    totalScore: 0,
    multipleChoiceCount: 0,
    multipleChoiceScore: 0,
    essayCount: 0,
    essayScore: 0,
  }));

  return balanceSubSubjectsToOverall(
    initial,
    totalScore,
    mcScore,
    essayScore,
    pointPerMC,
    essayCount
  );
}


