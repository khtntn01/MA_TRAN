import React, { useState } from 'react';
import {
  FullTraditionalExamDossier,
  TraditionalMatrixItem,
  TraditionalScoreConfig,
  TraditionalTopicInput,
} from '../../types/traditionalExam';
import { SAMPLE_TRADITIONAL_KHTN7 } from '../../data/sampleTraditionalExam';
import {
  calculateTraditionalTotals,
  checkConfigDiscrepancy,
  autoSyncQuestionCodes,
  rebalanceMatrixToScoreConfig,
  normalizeAndSyncTraditionalMatrix,
  syncConfiguredTopicsFromMatrixItems,
  enforceExamPaperMatchesBlueprint,
  doesItemBelongToConfiguredTopic,
} from '../../utils/traditionalCalculations';
import {
  ensureTraditionalLearningObjectives,
  generateTraditionalGDPTObjectives,
  parseUserCustomObjectives,
} from '../../utils/gdpt2018';
import { TextbookReferenceUpload } from '../TextbookReferenceUpload';
import { compactTextbookForStorage } from '../../utils/textbookExtractor';
import { safeApiCall } from '../../utils/apiHelper';
import {
  COMMON_SUBJECTS,
  COMMON_GRADES,
  COMMON_DURATIONS,
  COMMON_ACADEMIC_YEARS,
  DEFAULT_ACADEMIC_YEAR,
  COMMON_EXAM_TITLES,
  COMMON_SUB_SUBJECTS,
  createDefaultSubSubjects,
  balanceSubSubjectsToOverall,
} from '../../utils/examPresets';

import { TraditionalMatrixTable } from './TraditionalMatrixTable';
import { TraditionalSpecTable } from './TraditionalSpecTable';
import { TraditionalExamPaperView } from './TraditionalExamPaperView';
import { TraditionalEditRowModal } from './TraditionalEditRowModal';
import { TraditionalAIGeneratorModal } from './TraditionalAIGeneratorModal';
import { TraditionalNewMatrixModal } from './TraditionalNewMatrixModal';
import { TraditionalNewMatrixFrame } from './TraditionalNewMatrixFrame';
import { exportTraditionalExamToWord } from '../../utils/exportTraditionalExamWord';
import { exportTraditionalExamToExcel } from '../../utils/exportTraditionalExamExcel';
import {
  Sparkles,
  Download,
  Printer,
  RotateCcw,
  BookOpen,
  FileSpreadsheet,
  FileText,
  FileCheck2,
  CheckCircle2,
  AlertTriangle,
  ChevronDown,
  ChevronUp,
  Settings,
  Plus,
  Trash2,
  RefreshCw,
  Loader2,
  Save,
  X,
  Layers,
} from 'lucide-react';

const TRADITIONAL_STORAGE_KEY = 'cv7991_traditional_custom_state_v6';

const DEFAULT_BLANK_DOSSIER: FullTraditionalExamDossier = {
  titleInfo: {
    departmentName: 'UBND PHƯỜNG BÁCH QUANG',
    schoolName: 'TRƯỜNG TH&THCS BÁCH QUANG',
    examTitle: 'ĐỀ KIỂM TRA ĐỊNH KÌ',
    subject: 'Khoa học tự nhiên',
    grade: '7',
    academicYear: '2026 - 2027',
    durationMinutes: 90,
    examTiming: 'Kiểm tra giữa kì',
    examFormat: 'Kết hợp giữa trắc nghiệm và tự luận (tỉ lệ 70% trắc nghiệm, 30% tự luận)',
  },
  scoreConfig: {
    totalScore: 10.0,
    multipleChoiceScore: 7.0,
    multipleChoiceCount: 28,
    pointPerMC: 0.25,
    essayScore: 3.0,
    essayCount: 3,
    ratioRecognition: 40,
    ratioComprehension: 30,
    ratioApplication: 20,
    ratioAdvancedApplication: 10,
    ratioMultipleChoice: 70,
    ratioEssay: 30,
    configuredTopics: [
      {
        id: 't_1',
        topicName: '',
        units: [{ id: 'u_1_1', unitName: '' }],
        allocatedScore: 4.0,
      },
      {
        id: 't_2',
        topicName: '',
        units: [{ id: 'u_2_1', unitName: '' }],
        allocatedScore: 3.0,
      },
      {
        id: 't_3',
        topicName: '',
        units: [{ id: 'u_3_1', unitName: '' }],
        allocatedScore: 3.0,
      },
    ],
  },
  items: [],
  examPaper: {
    title: 'ĐỀ KIỂM TRA ĐỊNH KÌ',
    departmentHeader: 'UBND PHƯỜNG BÁCH QUANG',
    schoolHeader: 'TRƯỜNG TH&THCS BÁCH QUANG',
    subjectTitle: 'KHOA HỌC TỰ NHIÊN – LỚP 7',
    academicYear: '2026 - 2027',
    durationMinutes: 90,
    multipleChoicePartTitle: 'I. PHẦN TRẮC NGHIỆM (7,0 điểm, gồm 28 câu, mỗi câu 0,25 điểm)',
    multipleChoiceQuestions: [],
    essayPartTitle: 'II. PHẦN TỰ LUẬN (3,0 điểm, gồm 3 câu)',
    essayQuestions: [],
  },
};

export const TraditionalExamManager: React.FC = () => {
  const [dossier, setDossier] = useState<FullTraditionalExamDossier>(() => {
    try {
      const saved = localStorage.getItem(TRADITIONAL_STORAGE_KEY);
      if (saved) {
        const parsed = JSON.parse(saved);
        if (parsed && Array.isArray(parsed.items) && parsed.items.length > 0) {
          const subj = parsed.titleInfo?.subject || 'Khoa học tự nhiên';
          const grd = parsed.titleInfo?.grade || '7';
          const repairedItems = parsed.items.map((it: TraditionalMatrixItem) => ({
            ...it,
            learningObjectives: ensureTraditionalLearningObjectives(it, subj, grd),
          }));
          const syncedItems = autoSyncQuestionCodes(repairedItems, subj, grd);
          return {
            ...parsed,
            items: syncedItems,
            titleInfo: {
              ...DEFAULT_BLANK_DOSSIER.titleInfo,
              ...(parsed.titleInfo || {}),
              departmentName: parsed.titleInfo?.departmentName || 'UBND PHƯỜNG BÁCH QUANG',
            },
            scoreConfig: {
              ...DEFAULT_BLANK_DOSSIER.scoreConfig,
              ...(parsed.scoreConfig || {}),
            },
          };
        }
      }
    } catch (e) {
      console.warn('Could not load traditional exam dossier', e);
    }
    return DEFAULT_BLANK_DOSSIER;
  });

  const [activeSubTab, setActiveSubTab] = useState<'matrix' | 'spec' | 'paper' | 'all'>('all');
  const [isAIModalOpen, setIsAIModalOpen] = useState(false);
  const [isNewMatrixModalOpen, setIsNewMatrixModalOpen] = useState(false);
  const [isCreatingNewMatrix, setIsCreatingNewMatrix] = useState<boolean>(() => !dossier.items || dossier.items.length === 0);
  const [newMatrixKey, setNewMatrixKey] = useState<number>(0);
  const [savedDossierBeforeNew, setSavedDossierBeforeNew] = useState<FullTraditionalExamDossier | null>(null);
  const [editingItem, setEditingItem] = useState<TraditionalMatrixItem | null>(null);
  const [isEditModalOpen, setIsEditModalOpen] = useState(false);
  const [isExportDropdownOpen, setIsExportDropdownOpen] = useState(false);
  const [isConfigOpen, setIsConfigOpen] = useState(true);
  const [isTopicsSectionOpen, setIsTopicsSectionOpen] = useState(true);
  const [isAIGeneratingTopicsMatrix, setIsAIGeneratingTopicsMatrix] = useState(false);
  const [isRegeneratingPaper, setIsRegeneratingPaper] = useState(false);
  const [hasPendingConfigChanges, setHasPendingConfigChanges] = useState(false);
  const [showUpdateSuccess, setShowUpdateSuccess] = useState(false);
  const [hasUserEditedMatrix, setHasUserEditedMatrix] = useState(false);
  const [isAlertDismissed, setIsAlertDismissed] = useState(false);
  const [activeVariantIndex, setActiveVariantIndex] = useState<number>(() => dossier.activeExamIndex || 0);

  // Auto-save to localStorage
  React.useEffect(() => {
    try {
      const storageSafeDossier: FullTraditionalExamDossier = dossier.scoreConfig?.textbookData
        ? {
            ...dossier,
            scoreConfig: {
              ...dossier.scoreConfig,
              textbookData: compactTextbookForStorage(dossier.scoreConfig.textbookData),
            },
          }
        : dossier;
      localStorage.setItem(TRADITIONAL_STORAGE_KEY, JSON.stringify(storageSafeDossier));
    } catch (e) {
      console.warn('Could not save traditional dossier', e);
    }
  }, [dossier]);

  const { titleInfo, scoreConfig, items, examPaper } = dossier;
  const totals = calculateTraditionalTotals(items, scoreConfig.pointPerMC, 1.0, scoreConfig.totalScore);
  const discrepancy = checkConfigDiscrepancy(items, scoreConfig);
  const hasNoExamQuestions =
    !examPaper?.multipleChoiceQuestions || examPaper.multipleChoiceQuestions.length === 0;

  // Danh sách chủ đề luôn luôn khả dụng và đồng bộ, không bao giờ bị ẩn
  const effectiveTopics: TraditionalTopicInput[] = React.useMemo(() => {
    if (scoreConfig?.configuredTopics && scoreConfig.configuredTopics.length > 0) {
      return scoreConfig.configuredTopics;
    }
    if (items && items.length > 0) {
      const tMap = new Map<string, TraditionalTopicInput>();
      items.forEach((it, idx) => {
        const key = String(it.topicIndex || idx + 1);
        if (!tMap.has(key)) {
          tMap.set(key, {
            id: `ct_${key}`,
            topicName: it.topicName || `Chủ đề ${key}`,
            allocatedScore: 0,
            learningObjectives: it.customObjectivesRaw || '',
            units: [],
          });
        }
        const entry = tMap.get(key)!;
        if (!entry.learningObjectives && it.customObjectivesRaw) {
          entry.learningObjectives = it.customObjectivesRaw;
        }
        const rowTN = (it.recognition?.tn || 0) + (it.comprehension?.tn || 0) + (it.application?.tn || 0) + (it.advanced?.tn || 0);
        const rowTL = (it.recognition?.tl || 0) + (it.comprehension?.tl || 0) + (it.application?.tl || 0) + (it.advanced?.tl || 0);
        const rScore = it.rowScore !== undefined ? it.rowScore : (rowTN * (scoreConfig.pointPerMC || 0.25) + rowTL * 1.0);
        entry.allocatedScore = Number((entry.allocatedScore + rScore).toFixed(2));
        if (it.unitName && !entry.units?.some((u) => u.unitName === it.unitName)) {
          entry.units = entry.units || [];
          entry.units.push({ id: `u_${key}_${entry.units.length + 1}`, unitName: it.unitName });
        }
      });
      return Array.from(tMap.values()).map((t) => ({
        ...t,
        allocatedScore: Math.round(t.allocatedScore * 4) / 4,
      }));
    }
    return [
      { id: 'ct_1', topicName: 'Chủ đề 1', allocatedScore: 4.0, units: [{ id: 'u_1_1', unitName: '' }] },
      { id: 'ct_2', topicName: 'Chủ đề 2', allocatedScore: 3.0, units: [{ id: 'u_2_1', unitName: '' }] },
      { id: 'ct_3', topicName: 'Chủ đề 3', allocatedScore: 3.0, units: [{ id: 'u_3_1', unitName: '' }] },
    ];
  }, [scoreConfig?.configuredTopics, items, scoreConfig?.pointPerMC]);

  const topicsTotalScore = Number(effectiveTopics.reduce((s, t) => s + (Number(t.allocatedScore) || 0), 0).toFixed(2));
  const isTopicsScoreMatched = Math.abs(topicsTotalScore - scoreConfig.totalScore) < 0.05;

  const getTopicMatrixCurrentScore = (topic: TraditionalTopicInput, topicIdx: number) => {
    let sum = 0;
    items.forEach((it) => {
      if (doesItemBelongToConfiguredTopic(it, topic, topicIdx)) {
        const rowTN = (it.recognition?.tn || 0) + (it.comprehension?.tn || 0) + (it.application?.tn || 0) + (it.advanced?.tn || 0);
        const rowTL = (it.recognition?.tl || 0) + (it.comprehension?.tl || 0) + (it.application?.tl || 0) + (it.advanced?.tl || 0);
        const rScore = it.rowScore !== undefined ? it.rowScore : (rowTN * (scoreConfig.pointPerMC || 0.25) + rowTL * 1.0);
        sum += rScore;
      }
    });
    return Number(sum.toFixed(2));
  };

  const handleUpdateTopicList = (updatedTopics: TraditionalTopicInput[]) => {
    setDossier({
      ...dossier,
      scoreConfig: {
        ...dossier.scoreConfig,
        configuredTopics: updatedTopics,
      },
    });
    setHasPendingConfigChanges(true);
  };

  const handleTopicFieldChange = (
    id: string,
    field: 'topicName' | 'allocatedScore' | 'learningObjectives' | 'subSubject',
    val: any
  ) => {
    const next = effectiveTopics.map((t) => (t.id === id ? { ...t, [field]: val } : t));
    handleUpdateTopicList(next);
  };

  const handleTopicUnitsTextChange = (id: string, textVal: string) => {
    const unitLines = textVal.split('\n').filter((l) => l.trim().length > 0);
    const units = unitLines.map((line, idx) => ({
      id: `u_${id}_${idx + 1}`,
      unitName: line.trim(),
    }));
    const next = effectiveTopics.map((t) =>
      t.id === id ? { ...t, unitName: textVal, units: units.length > 0 ? units : [{ id: `u_${id}_1`, unitName: '' }] } : t
    );
    handleUpdateTopicList(next);
  };

  const organizeManagerTopicsBySubSubjects = (
    topicList: TraditionalTopicInput[],
    subList: typeof scoreConfig.subSubjects
  ): TraditionalTopicInput[] => {
    if (!subList || subList.length === 0) return topicList;
    const subNamesLower = subList.map((s) => (s.name || '').trim().toLowerCase());
    const unassigned = topicList.filter(
      (t) => !t.subSubject || !subNamesLower.includes(t.subSubject.trim().toLowerCase())
    );
    let unassignedCursor = 0;
    const organized: TraditionalTopicInput[] = [];

    subList.forEach((sub, sIdx) => {
      const subName = sub.name;
      const subNameLower = (subName || '').trim().toLowerCase();
      const matched = topicList.filter(
        (t) => subNameLower.length > 0 && (t.subSubject || '').trim().toLowerCase() === subNameLower
      );
      if (matched.length > 0) {
        matched.forEach((t) => organized.push({ ...t, subSubject: subName }));
      } else if (unassignedCursor < unassigned.length) {
        const taken = unassigned[unassignedCursor++];
        organized.push({
          ...taken,
          subSubject: subName,
          allocatedScore: sub.totalScore,
        });
      } else {
        organized.push({
          id: `ct_sub_${sIdx + 1}_${Date.now()}_${sIdx}`,
          subSubject: subName,
          topicName: '',
          allocatedScore: sub.totalScore,
          units: [{ id: `u_sub_${sIdx + 1}_1`, unitName: '' }],
        });
      }
    });

    while (unassignedCursor < unassigned.length) {
      const extra = unassigned[unassignedCursor++];
      const fallbackSub = subList[subList.length - 1]?.name || subList[0].name;
      organized.push({ ...extra, subSubject: fallbackSub });
    }

    return organized.map((t, idx) => {
      const trimmed = (t.topicName || '').trim();
      if (!trimmed || /^Chủ đề\s+\d+$/i.test(trimmed)) {
        return { ...t, topicName: `Chủ đề ${idx + 1}` };
      }
      return t;
    });
  };

  const handleAddTopicToManager = (forSubSubject?: string) => {
    const nextIdx = effectiveTopics.length + 1;
    const defaultSub =
      forSubSubject ||
      (scoreConfig.enableSubSubjects && scoreConfig.subSubjects?.[0]
        ? scoreConfig.subSubjects[0].name
        : undefined);
    const newTopic: TraditionalTopicInput = {
      id: 'ct_' + Date.now(),
      subSubject: defaultSub,
      topicName: `Chủ đề ${nextIdx}`,
      allocatedScore: 2.0,
      units: [{ id: 'u_' + Date.now() + '_1', unitName: '' }],
    };
    const combined = [...effectiveTopics, newTopic];
    const finalTopics =
      scoreConfig.enableSubSubjects && scoreConfig.subSubjects?.length
        ? organizeManagerTopicsBySubSubjects(combined, scoreConfig.subSubjects)
        : combined;
    handleUpdateTopicList(finalTopics);
  };

  // Bật / Tắt Phân môn trong Cấu Hình Ban Đầu
  const handleToggleSubSubjectsInManager = (checked: boolean) => {
    const safePtMC = scoreConfig.pointPerMC > 0 ? scoreConfig.pointPerMC : 0.25;
    let nextSubs = scoreConfig.subSubjects || [];
    if (checked && nextSubs.length === 0) {
      nextSubs = createDefaultSubSubjects(
        titleInfo.subject,
        scoreConfig.totalScore,
        scoreConfig.multipleChoiceScore,
        scoreConfig.essayScore,
        safePtMC,
        scoreConfig.essayCount
      );
    }

    let nextTopics = [...effectiveTopics];
    if (checked && nextSubs.length > 0) {
      nextTopics = organizeManagerTopicsBySubSubjects(nextTopics, nextSubs);
    }

    setDossier({
      ...dossier,
      scoreConfig: {
        ...scoreConfig,
        enableSubSubjects: checked,
        subSubjects: nextSubs,
        configuredTopics: nextTopics,
      },
    });
    setHasPendingConfigChanges(true);
  };

  const handleAddSubSubjectInManager = () => {
    const safePtMC = scoreConfig.pointPerMC > 0 ? scoreConfig.pointPerMC : 0.25;
    const curSubs = scoreConfig.subSubjects || [];
    const usedNames = curSubs.map((s) => s.name.trim().toLowerCase());
    const nextDefaultName =
      COMMON_SUB_SUBJECTS.find((n) => !usedNames.includes(n.toLowerCase())) ||
      `Phân môn ${curSubs.length + 1}`;

    const newSub = {
      id: `sub_${Date.now()}_${curSubs.length + 1}`,
      name: nextDefaultName,
      totalScore: 2.0,
      multipleChoiceCount: Math.round(1.5 / safePtMC),
      multipleChoiceScore: 1.5,
      essayCount: 1,
      essayScore: 0.5,
    };

    const nextSubs = [...curSubs, newSub];
    const nextTopics = organizeManagerTopicsBySubSubjects(
      [
        ...effectiveTopics,
        {
          id: 'ct_' + Date.now(),
          subSubject: newSub.name,
          topicName: '',
          allocatedScore: newSub.totalScore,
          units: [{ id: 'u_' + Date.now() + '_1', unitName: '' }],
        },
      ],
      nextSubs
    );

    setDossier({
      ...dossier,
      scoreConfig: {
        ...scoreConfig,
        enableSubSubjects: true,
        subSubjects: nextSubs,
        configuredTopics: nextTopics,
      },
    });
    setHasPendingConfigChanges(true);
  };

  const handleUpdateSubSubjectInManager = (
    subId: string,
    field: 'name' | 'totalScore' | 'multipleChoiceScore' | 'multipleChoiceCount' | 'essayScore' | 'essayCount',
    rawVal: any
  ) => {
    const safePtMC = scoreConfig.pointPerMC > 0 ? scoreConfig.pointPerMC : 0.25;
    let oldName = '';
    let newNameVal = '';

    const nextSubs = (scoreConfig.subSubjects || []).map((sub) => {
      if (sub.id !== subId) return sub;
      oldName = sub.name;

      if (field === 'name') {
        newNameVal = String(rawVal);
        return { ...sub, name: newNameVal };
      }
      if (field === 'totalScore') {
        const newTotal = Math.max(0, Number(rawVal) || 0);
        const curMC = Math.min(newTotal, sub.multipleChoiceScore);
        const newES = Number(Math.max(0, newTotal - curMC).toFixed(2));
        return {
          ...sub,
          totalScore: newTotal,
          multipleChoiceScore: curMC,
          multipleChoiceCount: Math.round(curMC / safePtMC),
          essayScore: newES,
          essayCount: newES > 0 ? Math.max(1, sub.essayCount || 1) : 0,
        };
      }
      if (field === 'multipleChoiceCount') {
        const newMCCount = Math.max(0, parseInt(String(rawVal), 10) || 0);
        const newMCScore = Number((newMCCount * safePtMC).toFixed(2));
        const newTotal = Math.max(sub.totalScore, newMCScore);
        const newES = Number(Math.max(0, newTotal - newMCScore).toFixed(2));
        return {
          ...sub,
          totalScore: newTotal,
          multipleChoiceCount: newMCCount,
          multipleChoiceScore: newMCScore,
          essayScore: newES,
          essayCount: newES > 0 ? Math.max(1, sub.essayCount || 1) : 0,
        };
      }
      if (field === 'multipleChoiceScore') {
        const newMCScore = Math.max(0, Number(rawVal) || 0);
        const newMCCount = Math.round(newMCScore / safePtMC);
        const newTotal = Math.max(sub.totalScore, newMCScore);
        const newES = Number(Math.max(0, newTotal - newMCScore).toFixed(2));
        return {
          ...sub,
          totalScore: newTotal,
          multipleChoiceScore: newMCScore,
          multipleChoiceCount: newMCCount,
          essayScore: newES,
          essayCount: newES > 0 ? Math.max(1, sub.essayCount || 1) : 0,
        };
      }
      if (field === 'essayScore') {
        const newES = Math.max(0, Number(rawVal) || 0);
        const newTotal = Number((sub.multipleChoiceScore + newES).toFixed(2));
        return {
          ...sub,
          totalScore: newTotal,
          essayScore: newES,
          essayCount: newES > 0 ? Math.max(1, sub.essayCount || 1) : 0,
        };
      }
      if (field === 'essayCount') {
        return {
          ...sub,
          essayCount: Math.max(0, parseInt(String(rawVal), 10) || 0),
        };
      }
      return sub;
    });

    const nextTopics =
      field === 'name' && oldName
        ? effectiveTopics.map((t) =>
            (t.subSubject || '').trim().toLowerCase() === oldName.trim().toLowerCase()
              ? { ...t, subSubject: newNameVal }
              : t
          )
        : effectiveTopics;

    setDossier({
      ...dossier,
      scoreConfig: {
        ...scoreConfig,
        subSubjects: nextSubs,
        configuredTopics: nextTopics,
      },
    });
    setHasPendingConfigChanges(true);
  };

  const handleRemoveSubSubjectInManager = (subId: string) => {
    const curSubs = scoreConfig.subSubjects || [];
    if (curSubs.length <= 1) return;
    const nextSubs = curSubs.filter((s) => s.id !== subId);
    setDossier({
      ...dossier,
      scoreConfig: {
        ...scoreConfig,
        subSubjects: nextSubs,
      },
    });
    setHasPendingConfigChanges(true);
  };

  const handleBalanceSubSubjectsInManager = () => {
    const safePtMC = scoreConfig.pointPerMC > 0 ? scoreConfig.pointPerMC : 0.25;
    const balanced = balanceSubSubjectsToOverall(
      scoreConfig.subSubjects || [],
      scoreConfig.totalScore,
      scoreConfig.multipleChoiceScore,
      scoreConfig.essayScore,
      safePtMC,
      scoreConfig.essayCount
    );
    setDossier({
      ...dossier,
      scoreConfig: {
        ...scoreConfig,
        subSubjects: balanced,
      },
    });
    setHasPendingConfigChanges(true);
  };

  const handleRemoveTopicFromManager = (id: string) => {
    if (effectiveTopics.length <= 1) {
      alert('Đề kiểm tra cần có ít nhất 1 chủ đề nội dung kiến thức.');
      return;
    }
    handleUpdateTopicList(effectiveTopics.filter((t) => t.id !== id));
  };

  // Lưu và phân bổ lại ma trận để điểm mỗi chủ đề bằng đúng điểm cài đặt (nếu chủ đề chưa nhập đơn vị kiến thức thì tự động phân tích và thêm đơn vị kiến thức phù hợp)
  const handleSaveAndRebalanceByTopics = () => {
    const topicsSum = Number(
      effectiveTopics.reduce((s, t) => s + (Number(t.allocatedScore) || 0), 0).toFixed(2)
    );
    if (!scoreConfig.enableSubSubjects && Math.abs(topicsSum - scoreConfig.totalScore) >= 0.05) {
      alert(
        `Tổng điểm các chủ đề đang là ${topicsSum}đ, chưa bằng Tổng điểm đề (${scoreConfig.totalScore}đ).\nHệ thống tuyệt đối giữ nguyên số điểm từng chủ đề bạn đã nhập — vui lòng cân đối lại Tổng điểm đề hoặc Điểm chủ đề cho bằng nhau.`
      );
      return;
    }
    const updatedConfig = {
      ...dossier.scoreConfig,
      configuredTopics: effectiveTopics,
    };
    const updatedItems = rebalanceMatrixToScoreConfig(
      dossier.items,
      updatedConfig,
      titleInfo.subject,
      titleInfo.grade
    );
    const syncedTopics = syncConfiguredTopicsFromMatrixItems(
      effectiveTopics,
      updatedItems,
      updatedConfig.pointPerMC
    );
    setDossier({
      ...dossier,
      scoreConfig: {
        ...updatedConfig,
        configuredTopics: syncedTopics,
      },
      items: updatedItems,
    });
    setHasPendingConfigChanges(false);
    setHasUserEditedMatrix(false);
    setIsAlertDismissed(false);
    setShowUpdateSuccess(true);
    setTimeout(() => setShowUpdateSuccess(false), 4500);
  };

  // Xử lý khi người dùng thay đổi điểm của từng chủ đề trực tiếp trong Bảng Ma Trận
  const handleUpdateScoreConfigFromMatrixTable = (newConfig: TraditionalScoreConfig) => {
    const topicsList = newConfig.configuredTopics || [];
    const sumTopics = topicsList.reduce((s, t) => s + (Number(t.allocatedScore) || 0), 0);

    let canAutoRebalance = Math.abs(sumTopics - (Number(newConfig.totalScore) || 10.0)) < 0.05;
    if (canAutoRebalance && newConfig.enableSubSubjects && newConfig.subSubjects && newConfig.subSubjects.length > 0) {
      canAutoRebalance = newConfig.subSubjects.every((sub) => {
        const subNameLower = (sub.name || '').trim().toLowerCase();
        const subTopicsSum = topicsList
          .filter((ct) => (ct.subSubject || '').trim().toLowerCase() === subNameLower)
          .reduce((s, t) => s + (Number(t.allocatedScore) || 0), 0);
        return Math.abs(subTopicsSum - (Number(sub.totalScore) || 0)) < 0.05;
      });
    }

    // Nếu tổng điểm các chủ đề chưa khớp tổng phân môn/đề (người dùng đang sửa dở từng chủ đề),
    // CHỈ cập nhật configuredTopics của đúng chủ đề đang sửa, KHÔNG tự ý điều chỉnh sang các chủ đề khác!
    if (!canAutoRebalance) {
      setDossier({
        ...dossier,
        scoreConfig: newConfig,
      });
      setHasPendingConfigChanges(true);
      setIsAlertDismissed(false);
      return;
    }

    const updatedItems = rebalanceMatrixToScoreConfig(
      dossier.items,
      newConfig,
      titleInfo.subject,
      titleInfo.grade
    );
    const syncedTopics = syncConfiguredTopicsFromMatrixItems(
      newConfig.configuredTopics,
      updatedItems,
      newConfig.pointPerMC
    );
    setDossier({
      ...dossier,
      scoreConfig: {
        ...newConfig,
        configuredTopics: syncedTopics,
      },
      items: updatedItems,
    });
    setHasPendingConfigChanges(false);
    setHasUserEditedMatrix(false);
    setIsAlertDismissed(false);
    setShowUpdateSuccess(true);
    setTimeout(() => setShowUpdateSuccess(false), 4000);
  };

  // Lưu ma trận sau khi người dùng tự chỉnh sửa (đồng thời tự động đồng bộ luôn Bản đặc tả)
  const handleSaveMatrixManually = () => {
    try {
      const syncedItems = autoSyncQuestionCodes(dossier.items, titleInfo.subject, titleInfo.grade);
      const syncedTopics = syncConfiguredTopicsFromMatrixItems(
        scoreConfig.configuredTopics,
        syncedItems,
        scoreConfig.pointPerMC
      );
      const updatedDossier: FullTraditionalExamDossier = {
        ...dossier,
        scoreConfig: {
          ...scoreConfig,
          configuredTopics: syncedTopics,
        },
        items: syncedItems,
      };
      setDossier(updatedDossier);
      localStorage.setItem(TRADITIONAL_STORAGE_KEY, JSON.stringify(updatedDossier));
      setHasUserEditedMatrix(false);
      setIsAlertDismissed(false);
      setShowUpdateSuccess(true);
      setTimeout(() => setShowUpdateSuccess(false), 4000);
    } catch (e) {
      console.warn('Error saving matrix', e);
    }
  };

  // Đồng bộ lại Bảng Đặc Tả theo Ma Trận đã sửa thủ công (giữ nguyên YCCĐ cốt lõi người dùng nhập và phát triển đầy đủ YCCĐ theo 4 mức độ phù hợp với đơn vị kiến thức & chủ đề, đánh lại mã câu C1..Cn và đồng bộ chủ đề)
  const handleSyncSpecTableFromMatrix = () => {
    const updatedItems = dossier.items.map((it) => ({
      ...it,
      learningObjectives: ensureTraditionalLearningObjectives(
        it,
        titleInfo.subject,
        titleInfo.grade
      ),
    }));
    const syncedItems = autoSyncQuestionCodes(updatedItems, titleInfo.subject, titleInfo.grade);
    const syncedTopics = syncConfiguredTopicsFromMatrixItems(
      scoreConfig.configuredTopics,
      syncedItems,
      scoreConfig.pointPerMC
    );

    const updatedDossier: FullTraditionalExamDossier = {
      ...dossier,
      scoreConfig: {
        ...scoreConfig,
        configuredTopics: syncedTopics,
      },
      items: syncedItems,
    };

    setDossier(updatedDossier);
    try {
      localStorage.setItem(TRADITIONAL_STORAGE_KEY, JSON.stringify(updatedDossier));
    } catch (e) {
      console.warn('Error saving synced dossier', e);
    }
    setHasUserEditedMatrix(false);
    setIsAlertDismissed(false);
    // Giữ hiển thị cả Khung Ma Trận và Bản Đặc Tả để giáo viên đối chiếu trực tiếp sự đồng nhất
    if (activeSubTab === 'matrix') {
      setActiveSubTab('all');
    }
    setShowUpdateSuccess(true);
    setTimeout(() => {
      document.getElementById('section-traditional-spec')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }, 120);
    setTimeout(() => setShowUpdateSuccess(false), 4500);
  };

  // AI phân tích và tạo lại Ma trận & Bản đặc tả theo các chủ đề đã chỉnh sửa
  const handleAIGenerateFromEditedTopics = async () => {
    const topicsSum = Number(
      effectiveTopics.reduce((s, t) => s + (Number(t.allocatedScore) || 0), 0).toFixed(2)
    );
    if (!scoreConfig.enableSubSubjects && Math.abs(topicsSum - scoreConfig.totalScore) >= 0.05) {
      alert(
        `Tổng điểm các chủ đề đang là ${topicsSum}đ, chưa bằng Tổng điểm đề (${scoreConfig.totalScore}đ).\nHệ thống tuyệt đối giữ nguyên số điểm từng chủ đề bạn đã nhập — vui lòng điều chỉnh lại Tổng điểm đề hoặc Điểm chủ đề cho bằng nhau.`
      );
      return;
    }
    setIsAIGeneratingTopicsMatrix(true);
    try {
      const apiRes = await safeApiCall('/api/generate-traditional-exam', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          subject: titleInfo.subject,
          grade: titleInfo.grade,
          academicYear: titleInfo.academicYear || '2026 - 2027',
          examType: titleInfo.examTitle,
          duration: titleInfo.durationMinutes,
          schoolName: titleInfo.schoolName,
          departmentName: titleInfo.departmentName,
          totalScore: scoreConfig.totalScore,
          multipleChoiceScore: scoreConfig.multipleChoiceScore,
          pointPerMC: scoreConfig.pointPerMC,
          essayScore: scoreConfig.essayScore,
          essayCount: scoreConfig.essayCount,
          ratioRecognition: scoreConfig.ratioRecognition,
          ratioComprehension: scoreConfig.ratioComprehension,
          ratioApplication: scoreConfig.ratioApplication,
          ratioAdvancedApplication: scoreConfig.ratioAdvancedApplication,
          configuredTopics: effectiveTopics,
          onlyMatrixAndSpec: true,
          textbookData: scoreConfig.textbookData,
        }),
      });

      if (!apiRes.ok || !apiRes.data) {
        throw new Error(apiRes.error || 'Lỗi khi tạo lại ma trận bằng AI');
      }

      const data = apiRes.data.data;
      if (data && data.items) {
        const mergedConfig = {
          ...(data.scoreConfig || {}),
          ...scoreConfig,
          configuredTopics: effectiveTopics,
        };
        const normalizedItems = normalizeAndSyncTraditionalMatrix(
          data.items,
          mergedConfig,
          titleInfo.subject,
          titleInfo.grade
        );
        const syncedTopics = syncConfiguredTopicsFromMatrixItems(
          effectiveTopics,
          normalizedItems,
          scoreConfig.pointPerMC
        );
        setDossier({
          ...dossier,
          items: normalizedItems,
          scoreConfig: {
            ...mergedConfig,
            configuredTopics: syncedTopics,
          },
        });
        setHasPendingConfigChanges(false);
        setHasUserEditedMatrix(false);
        setIsAlertDismissed(false);
        setShowUpdateSuccess(true);
        setTimeout(() => setShowUpdateSuccess(false), 4500);
      }
    } catch (err: any) {
      alert(err.message || 'Lỗi khi tạo ma trận');
    } finally {
      setIsAIGeneratingTopicsMatrix(false);
    }
  };

  const handleUpdateItems = (newItems: TraditionalMatrixItem[]) => {
    setHasUserEditedMatrix(true);
    setIsAlertDismissed(false);
    const syncedItems = autoSyncQuestionCodes(newItems, titleInfo.subject, titleInfo.grade);
    const syncedTopics = syncConfiguredTopicsFromMatrixItems(
      scoreConfig.configuredTopics,
      syncedItems,
      scoreConfig.pointPerMC
    );
    setDossier({
      ...dossier,
      scoreConfig: {
        ...scoreConfig,
        configuredTopics: syncedTopics,
      },
      items: syncedItems,
    });
  };

  const handleEditItem = (item: TraditionalMatrixItem) => {
    setEditingItem(item);
    setIsEditModalOpen(true);
  };

  const handleAddItem = (afterIndex?: number) => {
    const nextTopicIdx = items.length > 0 ? items[items.length - 1].topicIndex : 1;
    const defaultTopicName = items.length > 0 ? items[items.length - 1].topicName : 'Chủ đề mới';
    const defaultUnitName = 'Đơn vị kiến thức mới';
    const newItem: TraditionalMatrixItem = {
      id: 'trad_' + Date.now(),
      topicIndex: nextTopicIdx,
      topicName: defaultTopicName,
      unitCode: `${nextTopicIdx}.${(items.length % 5) + 1}`,
      unitName: defaultUnitName,
      recognition: { tn: 1, tl: 0 },
      comprehension: { tn: 0, tl: 0 },
      application: { tn: 0, tl: 0 },
      advanced: { tn: 0, tl: 0 },
      rowScore: scoreConfig.pointPerMC || 0.25,
      learningObjectives: generateTraditionalGDPTObjectives(
        defaultUnitName,
        defaultTopicName,
        titleInfo.subject,
        titleInfo.grade
      ),
    };

    if (afterIndex !== undefined && afterIndex >= 0) {
      const next = [...items];
      next.splice(afterIndex + 1, 0, newItem);
      handleUpdateItems(autoSyncQuestionCodes(next, titleInfo.subject, titleInfo.grade));
    } else {
      handleUpdateItems(autoSyncQuestionCodes([...items, newItem], titleInfo.subject, titleInfo.grade));
    }

    setEditingItem(newItem);
    setIsEditModalOpen(true);
  };

  const handleSaveItem = (updated: TraditionalMatrixItem) => {
    setHasUserEditedMatrix(true);
    setIsAlertDismissed(false);
    const exists = items.some((it) => it.id === updated.id);
    const newItems = exists
      ? items.map((it) => (it.id === updated.id ? updated : it))
      : [...items, updated];
    handleUpdateItems(newItems);
  };

  const handleLoadSample = () => {
    if (confirm('Tải lại toàn bộ dữ liệu mẫu chuẩn từ file PDF đính kèm (KHTN 7 - Giữa kì I)? Dữ liệu hiện tại sẽ được thay thế.')) {
      setDossier(JSON.parse(JSON.stringify(SAMPLE_TRADITIONAL_KHTN7)));
      setIsCreatingNewMatrix(false);
      setHasUserEditedMatrix(false);
      setIsAlertDismissed(false);
    }
  };

  const handleResetBlank = () => {
    if (confirm('Làm mới toàn bộ về bảng trắng để tự nhập từ đầu?')) {
      const blankDossier: FullTraditionalExamDossier = {
        titleInfo: {
          departmentName: 'UBND PHƯỜNG BÁCH QUANG',
          schoolName: 'TRƯỜNG TH&THCS BÁCH QUANG',
          examTitle: 'ĐỀ KIỂM TRA ĐỊNH KÌ',
          subject: 'KHOA HỌC TỰ NHIÊN',
          grade: '7',
          academicYear: '2026 - 2027',
          durationMinutes: 90,
          examTiming: 'Kiểm tra giữa kì',
          examFormat: 'Kết hợp giữa trắc nghiệm và tự luận (tỉ lệ 70% trắc nghiệm, 30% tự luận)',
        },
        scoreConfig: {
          totalScore: 10.0,
          multipleChoiceScore: 7.0,
          multipleChoiceCount: 28,
          pointPerMC: 0.25,
          essayScore: 3.0,
          essayCount: 3,
          ratioRecognition: 40,
          ratioComprehension: 30,
          ratioApplication: 20,
          ratioAdvancedApplication: 10,
          ratioMultipleChoice: 70,
          ratioEssay: 30,
          configuredTopics: [
            { id: 'ct_1', topicName: 'Chủ đề 1', unitName: '', allocatedScore: 3.0 },
            { id: 'ct_2', topicName: 'Chủ đề 2', unitName: '', allocatedScore: 4.0 },
            { id: 'ct_3', topicName: 'Chủ đề 3', unitName: '', allocatedScore: 3.0 },
          ],
        },
        items: [],
        examPaper: {
          title: 'ĐỀ KIỂM TRA ĐỊNH KÌ',
          departmentHeader: 'UBND PHƯỜNG BÁCH QUANG',
          schoolHeader: 'TRƯỜNG TH&THCS BÁCH QUANG',
          subjectTitle: 'KHOA HỌC TỰ NHIÊN – LỚP 7',
          academicYear: '2026 - 2027',
          durationMinutes: 90,
          multipleChoicePartTitle: 'I. PHẦN TRẮC NGHIỆM (7,0 điểm, gồm 28 câu, mỗi câu 0,25 điểm)',
          multipleChoiceQuestions: [],
          essayPartTitle: 'II. PHẦN TỰ LUẬN (3,0 điểm, gồm 3 câu)',
          essayQuestions: [],
        },
      };
      setDossier(blankDossier);
      setIsCreatingNewMatrix(false);
      setHasUserEditedMatrix(false);
      setIsAlertDismissed(false);
    }
  };

  // Khi bấm nút "➕ Tạo Ma Trận Mới": đưa Cấu Hình Ban Đầu Đề Kiểm Tra trở về trạng thái mặc định để người dùng cấu hình lại từ đầu
  const handleStartCreateNewMatrix = () => {
    if (dossier.items && dossier.items.length > 0) {
      setSavedDossierBeforeNew(JSON.parse(JSON.stringify(dossier)));
    }
    const defaultDossier: FullTraditionalExamDossier = JSON.parse(
      JSON.stringify(DEFAULT_BLANK_DOSSIER)
    );
    setDossier(defaultDossier);
    setIsConfigOpen(true);
    setIsCreatingNewMatrix(true);
    setNewMatrixKey((prev) => prev + 1);
    setHasPendingConfigChanges(false);
    setHasUserEditedMatrix(false);
    setIsAlertDismissed(false);
    setShowUpdateSuccess(false);
  };

  // Save & update matrix, spec, and exam paper strictly to match new config
  const handleSaveAndUpdateMatrixAndSpec = () => {
    const configWithTopics = {
      ...scoreConfig,
      configuredTopics: effectiveTopics,
    };
    // 1. Rebalance matrix items to match current scoreConfig and auto-populate blank units
    const updatedItems = rebalanceMatrixToScoreConfig(
      items,
      configWithTopics,
      titleInfo.subject,
      titleInfo.grade
    );
    const syncedTopics = syncConfiguredTopicsFromMatrixItems(
      effectiveTopics,
      updatedItems,
      scoreConfig.pointPerMC
    );

    // 2. Update exam paper headers and part titles
    const targetTN = Math.max(0, Math.round(scoreConfig.multipleChoiceScore / (scoreConfig.pointPerMC || 0.25)));
    const targetTL = scoreConfig.essayCount || 3;
    const updatedPaper = {
      ...dossier.examPaper,
      title: titleInfo.examTitle,
      departmentHeader: titleInfo.departmentName,
      schoolHeader: titleInfo.schoolName,
      subjectTitle: `${titleInfo.subject.toUpperCase()} – LỚP ${titleInfo.grade}`,
      durationMinutes: titleInfo.durationMinutes,
      multipleChoicePartTitle: `I. PHẦN TRẮC NGHIỆM (${scoreConfig.multipleChoiceScore.toLocaleString('vi-VN')} điểm, gồm ${targetTN} câu, mỗi câu ${scoreConfig.pointPerMC.toLocaleString('vi-VN')} điểm)`,
      essayPartTitle: `II. PHẦN TỰ LUẬN (${scoreConfig.essayScore.toLocaleString('vi-VN')} điểm, gồm ${targetTL} câu)`,
    };

    setDossier({
      ...dossier,
      scoreConfig: {
        ...configWithTopics,
        configuredTopics: syncedTopics,
      },
      items: updatedItems,
      examPaper: updatedPaper,
    });

    setHasPendingConfigChanges(false);
    setHasUserEditedMatrix(false);
    setIsAlertDismissed(false);
    setShowUpdateSuccess(true);
    setTimeout(() => setShowUpdateSuccess(false), 4500);
  };

  // Sync initial config to match current modified matrix
  const handleSyncConfigToCurrentMatrix = () => {
    setDossier({
      ...dossier,
      scoreConfig: {
        ...scoreConfig,
        totalScore: totals.totalScore,
        multipleChoiceScore: totals.mcScore,
        essayScore: totals.essayScore,
        ratioRecognition: totals.recPercent,
        ratioComprehension: totals.compPercent,
        ratioApplication: totals.appPercent,
        ratioAdvancedApplication: totals.advPercent,
      },
    });
    setHasPendingConfigChanges(false);
    setHasUserEditedMatrix(false);
    setIsAlertDismissed(false);
  };

  // Auto-sync question numbering C1..Cn
  const handleAutoNumberQuestions = () => {
    const updated = autoSyncQuestionCodes(items, titleInfo.subject, titleInfo.grade);
    handleUpdateItems(updated);
  };

  // Regenerate exam paper and HDC strictly from current matrix
  const handleRegenerateExamPaper = async () => {
    if (items.length === 0) {
      alert('Vui lòng thêm đơn vị kiến thức vào ma trận trước khi tạo đề.');
      return;
    }
    setIsRegeneratingPaper(true);
    try {
      const apiRes = await safeApiCall('/api/regenerate-traditional-exam-paper', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          items,
          scoreConfig,
          titleInfo,
          textbookData: scoreConfig.textbookData,
        }),
      });

      if (!apiRes.ok || !apiRes.data) {
        throw new Error(apiRes.error || 'Lỗi khi tạo lại đề thi. Vui lòng bấm Thử lại.');
      }

      const data = apiRes.data;
      if (data.data) {
        const syncedItems = autoSyncQuestionCodes(items, dossier.titleInfo.subject, dossier.titleInfo.grade);
        const enforcedPaper = enforceExamPaperMatchesBlueprint(
          data.data,
          syncedItems,
          dossier.scoreConfig,
          dossier.titleInfo
        );
        const newPaper = {
          ...enforcedPaper,
          examCode: '101',
          academicYear: dossier.titleInfo.academicYear || enforcedPaper.academicYear,
          title: dossier.titleInfo.examTitle || enforcedPaper.title,
          departmentHeader: dossier.titleInfo.departmentName || enforcedPaper.departmentHeader,
          schoolHeader: dossier.titleInfo.schoolName || enforcedPaper.schoolHeader,
          subjectTitle: `${dossier.titleInfo.subject.toUpperCase()} – LỚP ${dossier.titleInfo.grade}`,
          durationMinutes: dossier.titleInfo.durationMinutes || enforcedPaper.durationMinutes,
        };
        setDossier({
          ...dossier,
          items: syncedItems,
          examPaper: newPaper,
          examVariants: [newPaper],
          activeExamIndex: 0,
        });
        setActiveVariantIndex(0);
        // Không ẩn Ma trận và Bản đặc tả: Giữ nguyên chế độ hiển thị toàn bộ hồ sơ để người dùng đối chiếu và chỉnh sửa
        setActiveSubTab('all');
        setTimeout(() => {
          document.getElementById('section-traditional-paper')?.scrollIntoView({ behavior: 'smooth' });
        }, 150);
      }
    } catch (err: any) {
      console.error('Error regenerating exam paper:', err);
      alert('Lỗi: ' + (err.message || 'Không thể tạo lại đề thi'));
    } finally {
      setIsRegeneratingPaper(false);
    }
  };

  const isFull10 = totals.totalScore === scoreConfig.totalScore;

  return (
    <div className="space-y-6">
      {/* Top Banner & Primary Actions */}
      <div className="bg-white p-5 rounded-2xl shadow-xs border border-slate-200">
        <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4">
          <div>
            <div className="flex items-center gap-2 flex-wrap">
              <span className="px-2.5 py-0.5 rounded-full text-xs font-bold bg-emerald-100 text-emerald-800 border border-emerald-300">
                CẤU TRÚC MẪU
              </span>
              <h2 className="text-lg font-bold text-slate-900 tracking-tight">
                Thiết Kế Ma Trận, Bản Đặc Tả &amp; Đề Thi Theo Cấu Trúc Mẫu
              </h2>
            </div>
            <p className="text-xs text-slate-500 mt-1">
              Cấu hình ban đầu đề kiểm tra (tổng điểm, điểm TN, điểm TL, điểm 1 câu TN, % mức độ nhận thức, danh sách nội dung). Khi tạo ma trận mới, AI tự động phân tích và điền đơn vị kiến thức chuẩn CT GDPT 2018 nếu để trống.
            </p>
          </div>

          <div className="flex items-center flex-wrap gap-2">
            <button
              onClick={handleStartCreateNewMatrix}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-bold bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl shadow-xs transition-all cursor-pointer"
              title="Đặt lại Cấu hình ban đầu về mặc định và mở khung tạo ma trận mới từ đầu"
            >
              <Plus className="w-4 h-4 text-emerald-100" />
              <span>➕ Tạo Ma Trận Mới</span>
            </button>


            <button
              onClick={() => setIsAIModalOpen(true)}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-bold bg-gradient-to-r from-emerald-600 to-teal-700 hover:from-emerald-700 hover:to-teal-800 text-white rounded-xl shadow-xs transition-all cursor-pointer"
            >
              <Sparkles className="w-4 h-4 text-amber-300" />
              <span>✨ AI Phân Chia Điểm &amp; Tạo Mới</span>
            </button>

            <button
              onClick={handleResetBlank}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-600 hover:text-red-700 bg-slate-50 hover:bg-red-50 border border-slate-200 rounded-xl transition-colors cursor-pointer"
              title="Làm mới để bắt đầu nhập thủ công"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>Làm mới</span>
            </button>

            {/* Export Dropdown */}
            <div className="relative">
              <button
                onClick={() => setIsExportDropdownOpen(!isExportDropdownOpen)}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-bold text-slate-800 bg-slate-100 hover:bg-slate-200 border border-slate-300 rounded-xl shadow-2xs transition-colors cursor-pointer"
              >
                <Download className="w-4 h-4 text-blue-600" />
                <span>Xuất file</span>
                <ChevronDown className="w-3.5 h-3.5 text-slate-500" />
              </button>

              {isExportDropdownOpen && (
                <div
                  className="absolute right-0 mt-1.5 w-60 bg-white border border-slate-200 rounded-xl shadow-lg py-1.5 z-40 text-xs"
                  onMouseLeave={() => setIsExportDropdownOpen(false)}
                >
                  <button
                    onClick={() => {
                      exportTraditionalExamToWord(dossier, 'full');
                      setIsExportDropdownOpen(false);
                    }}
                    className="w-full text-left px-3.5 py-2 hover:bg-blue-50 text-slate-800 flex items-center gap-2 cursor-pointer"
                  >
                    <FileText className="w-4 h-4 text-blue-600" />
                    <span>Xuất Word (.docx) trọn bộ hồ sơ</span>
                  </button>

                  <button
                    onClick={() => {
                      exportTraditionalExamToWord(dossier, 'exam_only');
                      setIsExportDropdownOpen(false);
                    }}
                    className="w-full text-left px-3.5 py-2 hover:bg-blue-50 text-slate-800 flex items-center gap-2 cursor-pointer"
                  >
                    <BookOpen className="w-4 h-4 text-indigo-600" />
                    <span>Xuất Word (.docx) riêng Đề &amp; HDC</span>
                  </button>

                  <button
                    onClick={() => {
                      exportTraditionalExamToWord(dossier, 'matrix_spec_only');
                      setIsExportDropdownOpen(false);
                    }}
                    className="w-full text-left px-3.5 py-2 hover:bg-blue-50 text-slate-800 flex items-center gap-2 cursor-pointer"
                  >
                    <FileSpreadsheet className="w-4 h-4 text-amber-600" />
                    <span>Xuất Word (.docx) Ma trận &amp; Đặc tả</span>
                  </button>

                  <div className="my-1 border-t border-slate-100" />

                  <button
                    onClick={() => {
                      exportTraditionalExamToExcel(dossier);
                      setIsExportDropdownOpen(false);
                    }}
                    className="w-full text-left px-3.5 py-2 hover:bg-emerald-50 text-slate-800 flex items-center gap-2 cursor-pointer"
                  >
                    <FileSpreadsheet className="w-4 h-4 text-emerald-600" />
                    <span>Xuất Excel (.xlsx) Ma trận &amp; Đặc tả</span>
                  </button>

                  <button
                    onClick={() => {
                      window.print();
                      setIsExportDropdownOpen(false);
                    }}
                    className="w-full text-left px-3.5 py-2 hover:bg-slate-100 text-slate-800 flex items-center gap-2 cursor-pointer"
                  >
                    <Printer className="w-4 h-4 text-slate-600" />
                    <span>In ấn (Print A4)</span>
                  </button>
                </div>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* Success Notification Banner */}
      {showUpdateSuccess && (
        <div className="bg-emerald-50 border border-emerald-300 text-emerald-900 p-3.5 rounded-2xl flex items-center justify-between text-xs font-bold shadow-xs animate-in fade-in duration-150">
          <div className="flex items-center gap-2.5">
            <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0" />
            <span>Đã lưu và cập nhật đồng bộ lại Ma trận, Bản đặc tả và Đề thi thành công theo cấu hình mới!</span>
          </div>
          <button
            onClick={() => setShowUpdateSuccess(false)}
            className="text-emerald-700 hover:text-emerald-900 text-xs px-2 py-1 rounded hover:bg-emerald-100 cursor-pointer"
          >
            Đóng
          </button>
        </div>
      )}

      {/* Pending Config Changes Alert Banner */}
      {hasPendingConfigChanges && (
        <div className="bg-gradient-to-r from-blue-700 via-indigo-700 to-blue-800 text-white p-3.5 rounded-2xl shadow-md flex flex-wrap items-center justify-between gap-3 animate-in fade-in duration-150">
          <div className="flex items-center gap-2.5">
            <Sparkles className="w-5 h-5 text-amber-300 shrink-0" />
            <div>
              <p className="font-bold text-xs">Cấu hình ban đầu đã được thay đổi!</p>
              <p className="text-2xs text-blue-100 mt-0.5">
                Bấm nút Lưu &amp; Cập nhật để hệ thống tự động phân bổ lại số câu, điểm số và cập nhật đồng bộ Ma trận, Bản đặc tả và Đề thi.
              </p>
            </div>
          </div>
          <button
            onClick={handleSaveAndUpdateMatrixAndSpec}
            className="inline-flex items-center gap-1.5 px-4 py-2 bg-amber-400 hover:bg-amber-300 text-slate-900 font-extrabold text-xs rounded-xl shadow-xs transition-all cursor-pointer"
          >
            <Save className="w-4 h-4 text-slate-900" />
            <span>💾 Lưu &amp; Cập Nhật Lại Ma Trận / Bản Đặc Tả</span>
          </button>
        </div>
      )}

      {/* CẢNH BÁO LỆCH CẤU HÌNH BAN ĐẦU - HIỂN THỊ KHI TỔNG ĐIỂM HOẶC TỈ LỆ MA TRẬN LỆCH SO VỚI CẤU HÌNH BAN ĐẦU */}
      {!isAlertDismissed && discrepancy.hasDiscrepancy && (
        <div className="bg-amber-50 border-2 border-amber-300 rounded-2xl p-4 shadow-sm animate-in fade-in duration-200">
          <div className="flex items-start gap-3">
            <div className="w-9 h-9 rounded-xl bg-amber-500 text-white flex items-center justify-center shrink-0 shadow-xs">
              <AlertTriangle className="w-5 h-5 text-white" />
            </div>

            <div className="flex-1 text-xs">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h4 className="font-bold text-amber-950 text-sm">
                  Cảnh báo: Ma trận vừa chỉnh sửa đang bị lệch so với Cấu hình ban đầu!
                </h4>
                <div className="flex items-center gap-2">
                  <button
                    onClick={handleSaveAndUpdateMatrixAndSpec}
                    className="px-2.5 py-1 text-2xs font-bold bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg transition-colors cursor-pointer flex items-center gap-1 shadow-2xs"
                  >
                    <Save className="w-3 h-3" />
                    <span>Lưu &amp; Cập nhật ma trận theo cấu hình</span>
                  </button>
                  <button
                    onClick={handleSyncConfigToCurrentMatrix}
                    className="px-2.5 py-1 text-2xs font-bold bg-white text-amber-900 border border-amber-300 rounded-lg hover:bg-amber-100 transition-colors cursor-pointer"
                  >
                    Đồng bộ cấu hình theo ma trận mới
                  </button>
                  <button
                    onClick={handleAutoNumberQuestions}
                    className="px-2.5 py-1 text-2xs font-bold bg-indigo-600 text-white rounded-lg hover:bg-indigo-700 transition-colors cursor-pointer"
                  >
                    Đánh lại mã câu C1..Cn
                  </button>
                  <button
                    onClick={() => setIsAlertDismissed(true)}
                    className="p-1 text-amber-700 hover:text-amber-950 hover:bg-amber-100 rounded-lg transition-colors cursor-pointer"
                    title="Đóng cảnh báo"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>
              </div>

              <ul className="mt-2 space-y-1 list-disc list-inside text-amber-900 font-medium">
                {discrepancy.messages.map((msg, i) => (
                  <li key={i}>{msg}</li>
                ))}
              </ul>
            </div>
          </div>
        </div>
      )}

      {/* CẤU HÌNH BAN ĐẦU CỦA ĐỀ THI (COLLAPSIBLE CONFIG PANEL) */}
      <div className="bg-white rounded-xl shadow-xs border border-slate-200 overflow-hidden print:hidden text-xs">
        <div
          onClick={() => setIsConfigOpen(!isConfigOpen)}
          className="w-full p-4 bg-slate-50 flex flex-wrap items-center justify-between gap-3 hover:bg-slate-100 transition-colors cursor-pointer"
        >
          <div className="flex items-center gap-2 font-bold text-slate-800 uppercase tracking-wide">
            <Settings className="w-4 h-4 text-emerald-600" />
            <span>Cấu Hình Ban Đầu Đề Kiểm Tra</span>
          </div>

          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                setDossier((prev) => ({
                  ...prev,
                  titleInfo: JSON.parse(JSON.stringify(DEFAULT_BLANK_DOSSIER.titleInfo)),
                  scoreConfig: JSON.parse(JSON.stringify(DEFAULT_BLANK_DOSSIER.scoreConfig)),
                }));
                setNewMatrixKey((prev) => prev + 1);
                setHasPendingConfigChanges(items.length > 0);
              }}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 bg-white hover:bg-slate-100 text-slate-600 hover:text-slate-900 border border-slate-300 rounded-lg font-semibold text-xs transition-colors cursor-pointer"
              title="Đặt lại Cấu hình ban đầu đề kiểm tra về trạng thái mặc định"
            >
              <RotateCcw className="w-3.5 h-3.5 text-slate-500" />
              <span>Mặc định</span>
            </button>

            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                handleSaveAndUpdateMatrixAndSpec();
              }}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg font-bold text-xs shadow-xs transition-all cursor-pointer"
              title="Lưu và cập nhật lại Ma trận, Bản đặc tả và Đề thi theo cấu hình này"
            >
              <Save className="w-3.5 h-3.5 text-emerald-100" />
              <span>💾 Lưu &amp; Cập Nhật Ma Trận / Đặc Tả</span>
            </button>

            <div className="flex items-center gap-1 text-slate-500 font-medium">
              <span>{isConfigOpen ? 'Thu gọn' : 'Mở rộng'}</span>
              {isConfigOpen ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
            </div>
          </div>
        </div>

        {isConfigOpen && (
          <div className="p-4 space-y-4 border-t border-slate-200">
            {/* Row 1: Đơn vị cấp trên, Trường, Tên đề thi, Môn, Lớp, Năm học, Thời gian */}
            <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-3">
              {/* Đơn vị cấp trên */}
              <div className="lg:col-span-2">
                <label className="text-2xs text-slate-600 font-bold block mb-1">
                  Đơn vị cấp trên:
                </label>
                <input
                  type="text"
                  value={titleInfo.departmentName}
                  onChange={(e) => {
                    setDossier({ ...dossier, titleInfo: { ...titleInfo, departmentName: e.target.value } });
                    setHasPendingConfigChanges(true);
                  }}
                  className="w-full px-2.5 py-1.5 border border-slate-300 rounded-lg focus:ring-1 focus:ring-emerald-500 font-medium"
                />
              </div>

              {/* Trường */}
              <div className="lg:col-span-2">
                <label className="text-2xs text-slate-600 font-bold block mb-1">
                  Trường THCS / THPT:
                </label>
                <input
                  type="text"
                  value={titleInfo.schoolName}
                  onChange={(e) => {
                    setDossier({ ...dossier, titleInfo: { ...titleInfo, schoolName: e.target.value } });
                    setHasPendingConfigChanges(true);
                  }}
                  className="w-full px-2.5 py-1.5 border border-slate-300 rounded-lg focus:ring-1 focus:ring-emerald-500 font-medium"
                />
              </div>

              {/* Tên đề thi */}
              <div className="lg:col-span-2">
                <div className="flex items-center justify-between mb-1">
                  <label className="text-2xs text-slate-600 font-bold">
                    Tên đề thi:
                  </label>
                  <select
                    value={COMMON_EXAM_TITLES.includes(titleInfo.examTitle) ? titleInfo.examTitle : ''}
                    onChange={(e) => {
                      if (e.target.value) {
                        setDossier({ ...dossier, titleInfo: { ...titleInfo, examTitle: e.target.value } });
                        setHasPendingConfigChanges(true);
                      }
                    }}
                    className="text-[10px] text-emerald-700 bg-emerald-50 border border-emerald-200 rounded px-1.5 py-0.5 font-bold cursor-pointer hover:bg-emerald-100"
                    title="Chọn nhanh kì kiểm tra chuẩn"
                  >
                    <option value="">Chọn nhanh kì thi</option>
                    {COMMON_EXAM_TITLES.map((t) => (
                      <option key={t} value={t}>{t}</option>
                    ))}
                  </select>
                </div>
                <input
                  type="text"
                  list="trad-exam-title-presets"
                  value={titleInfo.examTitle}
                  onChange={(e) => {
                    setDossier({ ...dossier, titleInfo: { ...titleInfo, examTitle: e.target.value } });
                    setHasPendingConfigChanges(true);
                  }}
                  className="w-full px-2.5 py-1.5 border border-slate-300 rounded-lg focus:ring-1 focus:ring-emerald-500 font-medium"
                  placeholder="KIỂM TRA GIỮA HỌC KÌ I"
                />
                <datalist id="trad-exam-title-presets">
                  {COMMON_EXAM_TITLES.map((t) => (
                    <option key={t} value={t} />
                  ))}
                  <option value="ĐỀ KIỂM TRA ĐỊNH KÌ" />
                </datalist>
                <div className="flex flex-wrap gap-1 mt-1.5">
                  {COMMON_EXAM_TITLES.map((title) => (
                    <button
                      key={title}
                      type="button"
                      onClick={() => {
                        setDossier({ ...dossier, titleInfo: { ...titleInfo, examTitle: title } });
                        setHasPendingConfigChanges(true);
                      }}
                      className={`px-1.5 py-0.5 rounded text-[10px] font-bold border transition-colors cursor-pointer ${
                        titleInfo.examTitle === title
                          ? 'bg-emerald-600 text-white border-emerald-600 shadow-2xs'
                          : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-emerald-50 hover:text-emerald-800'
                      }`}
                    >
                      {title}
                    </button>
                  ))}
                </div>
              </div>

              {/* Môn học */}
              <div className="lg:col-span-2">
                <div className="flex items-center justify-between mb-1">
                  <label className="text-2xs text-slate-600 font-bold">Môn học:</label>
                  <select
                    value={COMMON_SUBJECTS.includes(titleInfo.subject) ? titleInfo.subject : ''}
                    onChange={(e) => {
                      if (e.target.value) {
                        setDossier({ ...dossier, titleInfo: { ...titleInfo, subject: e.target.value } });
                        setHasPendingConfigChanges(true);
                      }
                    }}
                    className="text-[10px] text-blue-700 bg-blue-50 border border-blue-200 rounded px-1.5 py-0.5 font-bold cursor-pointer hover:bg-blue-100"
                    title="Chọn từ danh sách môn học chuẩn GDPT 2018"
                  >
                    <option value="">Chọn danh sách môn</option>
                    {COMMON_SUBJECTS.map((s) => (
                      <option key={s} value={s}>{s}</option>
                    ))}
                  </select>
                </div>
                <input
                  type="text"
                  list="trad-subject-list"
                  value={titleInfo.subject}
                  onChange={(e) => {
                    setDossier({ ...dossier, titleInfo: { ...titleInfo, subject: e.target.value } });
                    setHasPendingConfigChanges(true);
                  }}
                  placeholder="Chọn hoặc nhập môn học..."
                  className="w-full px-2.5 py-1.5 border border-slate-300 rounded-lg focus:ring-1 focus:ring-emerald-500 font-bold text-slate-900"
                />
                <datalist id="trad-subject-list">
                  {COMMON_SUBJECTS.map((s) => (
                    <option key={s} value={s} />
                  ))}
                </datalist>
              </div>


              {/* Lớp */}
              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="text-2xs text-slate-600 font-bold">Lớp:</label>
                  <span className="text-[10px] text-slate-400">Chọn 6-12</span>
                </div>
                <input
                  type="text"
                  list="trad-grade-list"
                  value={titleInfo.grade}
                  onChange={(e) => {
                    setDossier({ ...dossier, titleInfo: { ...titleInfo, grade: e.target.value } });
                    setHasPendingConfigChanges(true);
                  }}
                  placeholder="7"
                  className="w-full px-2.5 py-1.5 border border-slate-300 rounded-lg focus:ring-1 focus:ring-emerald-500 text-center font-bold text-slate-900"
                />
                <datalist id="trad-grade-list">
                  {COMMON_GRADES.map((g) => (
                    <option key={g} value={g} />
                  ))}
                </datalist>
                <div className="flex flex-wrap items-center gap-1 mt-1">
                  {COMMON_GRADES.map((g) => (
                    <button
                      key={g}
                      type="button"
                      onClick={() => {
                        setDossier({ ...dossier, titleInfo: { ...titleInfo, grade: g } });
                        setHasPendingConfigChanges(true);
                      }}
                      className={`px-1.5 py-0.5 rounded text-[10px] font-semibold border transition-colors cursor-pointer ${
                        titleInfo.grade === g
                          ? 'bg-emerald-600 text-white border-emerald-600'
                          : 'bg-slate-100 hover:bg-slate-200 text-slate-700 border-slate-200'
                      }`}
                    >
                      {g}
                    </button>
                  ))}
                </div>
              </div>

              {/* Năm học - THÊM THEO YÊU CẦU */}
              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="text-2xs text-slate-600 font-bold">Năm học:</label>
                  <span className="text-[10px] text-emerald-700 font-semibold">2026-2027</span>
                </div>
                <input
                  type="text"
                  list="trad-year-list"
                  value={titleInfo.academicYear || DEFAULT_ACADEMIC_YEAR}
                  onChange={(e) => {
                    setDossier({ ...dossier, titleInfo: { ...titleInfo, academicYear: e.target.value } });
                    setHasPendingConfigChanges(true);
                  }}
                  placeholder="2026 - 2027"
                  className="w-full px-2.5 py-1.5 border border-slate-300 rounded-lg focus:ring-1 focus:ring-emerald-500 text-center font-bold text-slate-900"
                />
                <datalist id="trad-year-list">
                  {COMMON_ACADEMIC_YEARS.map((y) => (
                    <option key={y} value={y} />
                  ))}
                </datalist>
                <div className="flex flex-wrap items-center gap-1 mt-1">
                  {['2026-2027', '2025-2026'].map((y) => (
                    <button
                      key={y}
                      type="button"
                      onClick={() => {
                        setDossier({ ...dossier, titleInfo: { ...titleInfo, academicYear: y } });
                        setHasPendingConfigChanges(true);
                      }}
                      className={`px-1.5 py-0.5 rounded text-[10px] font-medium border transition-colors cursor-pointer ${
                        (titleInfo.academicYear || '').replace(/\s+/g, '') === y.replace(/\s+/g, '')
                          ? 'bg-emerald-600 text-white border-emerald-600'
                          : 'bg-slate-100 hover:bg-slate-200 text-slate-700 border-slate-200'
                      }`}
                    >
                      {y}
                    </button>
                  ))}
                </div>
              </div>

              {/* Thời gian làm bài (phút) */}
              <div className="lg:col-span-2">
                <div className="flex items-center justify-between mb-1">
                  <label className="text-2xs text-slate-600 font-bold">Thời gian làm bài:</label>
                  <span className="text-[10px] text-slate-500">phút</span>
                </div>
                <input
                  type="number"
                  list="trad-duration-list"
                  value={titleInfo.durationMinutes}
                  onChange={(e) => {
                    setDossier({
                      ...dossier,
                      titleInfo: { ...titleInfo, durationMinutes: parseInt(e.target.value) || 45 },
                    });
                    setHasPendingConfigChanges(true);
                  }}
                  className="w-full px-2.5 py-1.5 border border-slate-300 rounded-lg focus:ring-1 focus:ring-emerald-500 font-bold text-slate-900 text-center"
                />
                <datalist id="trad-duration-list">
                  {COMMON_DURATIONS.map((d) => (
                    <option key={d} value={d} />
                  ))}
                </datalist>
                {/* Chọn nhanh thời gian 15, 45, 60, 90, 120, 180 */}
                <div className="flex flex-wrap items-center gap-1 mt-1">
                  {COMMON_DURATIONS.map((d) => (
                    <button
                      key={d}
                      type="button"
                      onClick={() => {
                        setDossier({
                          ...dossier,
                          titleInfo: { ...titleInfo, durationMinutes: d },
                        });
                        setHasPendingConfigChanges(true);
                      }}
                      className={`px-2 py-0.5 rounded text-[10px] font-bold border transition-colors cursor-pointer ${
                        titleInfo.durationMinutes === d
                          ? 'bg-emerald-600 text-white border-emerald-600'
                          : 'bg-slate-100 hover:bg-slate-200 text-slate-700 border-slate-200'
                      }`}
                    >
                      {d}p
                    </button>
                  ))}
                </div>
              </div>
            </div>

            {/* Row 2: Cấu hình điểm số và Điểm 1 câu TN */}
            <div className="grid grid-cols-2 sm:grid-cols-6 gap-3 p-3 bg-blue-50/40 rounded-xl border border-blue-200">
              <div>
                <label className="text-2xs text-slate-700 font-bold block mb-0.5">Tổng điểm toàn đề:</label>
                <input
                  type="number"
                  step="0.5"
                  value={scoreConfig.totalScore}
                  onChange={(e) => {
                    setDossier({
                      ...dossier,
                      scoreConfig: { ...scoreConfig, totalScore: parseFloat(e.target.value) || 10.0 },
                    });
                    setHasPendingConfigChanges(true);
                  }}
                  className="w-full px-2 py-1 bg-white border border-slate-300 rounded font-bold text-center"
                />
              </div>

              <div>
                <label className="text-2xs text-blue-800 font-bold block mb-0.5">Tổng điểm TN:</label>
                <input
                  type="number"
                  step="0.25"
                  value={scoreConfig.multipleChoiceScore}
                  onChange={(e) => {
                    const newMC = parseFloat(e.target.value) || 0;
                    setDossier({
                      ...dossier,
                      scoreConfig: {
                        ...scoreConfig,
                        multipleChoiceScore: newMC,
                        essayScore: Math.max(0, Number((scoreConfig.totalScore - newMC).toFixed(2))),
                      },
                    });
                    setHasPendingConfigChanges(true);
                  }}
                  className="w-full px-2 py-1 bg-white border border-blue-300 rounded font-bold text-blue-700 text-center"
                />
              </div>

              <div>
                <label className="text-2xs text-blue-800 font-bold block mb-0.5">Điểm 1 câu TN:</label>
                <input
                  type="number"
                  step="0.05"
                  value={scoreConfig.pointPerMC}
                  onChange={(e) => {
                    setDossier({
                      ...dossier,
                      scoreConfig: { ...scoreConfig, pointPerMC: parseFloat(e.target.value) || 0.25 },
                    });
                    setHasPendingConfigChanges(true);
                  }}
                  className="w-full px-2 py-1 bg-white border border-blue-300 rounded font-bold text-blue-700 text-center"
                />
              </div>

              <div>
                <label className="text-2xs text-slate-500 font-bold block mb-0.5">Số câu TN tính toán:</label>
                <div className="px-2 py-1 bg-blue-100/60 rounded border border-blue-200 text-center font-extrabold text-blue-800">
                  {Math.round(scoreConfig.multipleChoiceScore / (scoreConfig.pointPerMC || 0.25))} câu
                </div>
              </div>

              <div>
                <label className="text-2xs text-amber-800 font-bold block mb-0.5">Tổng điểm Tự luận:</label>
                <input
                  type="number"
                  step="0.25"
                  value={scoreConfig.essayScore}
                  onChange={(e) => {
                    const newEssay = parseFloat(e.target.value) || 0;
                    setDossier({
                      ...dossier,
                      scoreConfig: {
                        ...scoreConfig,
                        essayScore: newEssay,
                        multipleChoiceScore: Math.max(0, Number((scoreConfig.totalScore - newEssay).toFixed(2))),
                      },
                    });
                    setHasPendingConfigChanges(true);
                  }}
                  className="w-full px-2 py-1 bg-white border border-amber-300 rounded font-bold text-amber-700 text-center"
                />
              </div>

              <div>
                <label className="text-2xs text-amber-800 font-bold block mb-0.5">Số câu TL dự kiến:</label>
                <input
                  type="number"
                  min="1"
                  value={scoreConfig.essayCount}
                  onChange={(e) => {
                    setDossier({
                      ...dossier,
                      scoreConfig: { ...scoreConfig, essayCount: parseInt(e.target.value) || 3 },
                    });
                    setHasPendingConfigChanges(true);
                  }}
                  className="w-full px-2 py-1 bg-white border border-amber-300 rounded font-bold text-amber-700 text-center"
                />
              </div>
            </div>

            {/* Row 3: Tỉ lệ 4 mức độ */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 p-3 bg-slate-50 rounded-xl border border-slate-200">
              <div>
                <label className="text-2xs text-blue-900 font-bold block mb-0.5">% Nhận biết:</label>
                <input
                  type="number"
                  value={scoreConfig.ratioRecognition}
                  onChange={(e) => {
                    setDossier({
                      ...dossier,
                      scoreConfig: { ...scoreConfig, ratioRecognition: parseInt(e.target.value) || 0 },
                    });
                    setHasPendingConfigChanges(true);
                  }}
                  className="w-full px-2 py-1 bg-white border border-slate-300 rounded font-bold text-center"
                />
              </div>

              <div>
                <label className="text-2xs text-indigo-900 font-bold block mb-0.5">% Thông hiểu:</label>
                <input
                  type="number"
                  value={scoreConfig.ratioComprehension}
                  onChange={(e) => {
                    setDossier({
                      ...dossier,
                      scoreConfig: { ...scoreConfig, ratioComprehension: parseInt(e.target.value) || 0 },
                    });
                    setHasPendingConfigChanges(true);
                  }}
                  className="w-full px-2 py-1 bg-white border border-slate-300 rounded font-bold text-center"
                />
              </div>

              <div>
                <label className="text-2xs text-amber-900 font-bold block mb-0.5">% Vận dụng:</label>
                <input
                  type="number"
                  value={scoreConfig.ratioApplication}
                  onChange={(e) => {
                    setDossier({
                      ...dossier,
                      scoreConfig: { ...scoreConfig, ratioApplication: parseInt(e.target.value) || 0 },
                    });
                    setHasPendingConfigChanges(true);
                  }}
                  className="w-full px-2 py-1 bg-white border border-slate-300 rounded font-bold text-center"
                />
              </div>

              <div>
                <label className="text-2xs text-red-900 font-bold block mb-0.5">% Vận dụng cao:</label>
                <input
                  type="number"
                  value={scoreConfig.ratioAdvancedApplication}
                  onChange={(e) => {
                    setDossier({
                      ...dossier,
                      scoreConfig: { ...scoreConfig, ratioAdvancedApplication: parseInt(e.target.value) || 0 },
                    });
                    setHasPendingConfigChanges(true);
                  }}
                  className="w-full px-2 py-1 bg-white border border-slate-300 rounded font-bold text-center"
                />
              </div>
            </div>

            {/* Row 4: Nút Bật/Tắt Phân Môn & Cấu hình Điểm từng Phân Môn */}
            <div className="p-3.5 bg-indigo-50/50 rounded-xl border border-indigo-200 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-2">
                  <Layers className="w-4 h-4 text-indigo-600" />
                  <div>
                    <span className="font-bold text-indigo-950 text-xs">
                      Cấu hình Phân môn (Vật lí, Hóa học, Sinh học, Lịch sử, Địa lí...)
                    </span>
                    <p className="text-[11px] text-slate-600">
                      Khi bật, mỗi phân môn được cấu hình tổng điểm, số câu TN, số câu TL riêng (Tổng các phân môn = Tổng điểm đề thi; Điểm TN + TL = Điểm phân môn).
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => handleToggleSubSubjectsInManager(!scoreConfig.enableSubSubjects)}
                    className={`relative inline-flex h-6 w-11 items-center rounded-full transition-colors cursor-pointer ${
                      scoreConfig.enableSubSubjects ? 'bg-indigo-600' : 'bg-slate-300'
                    }`}
                  >
                    <span
                      className={`inline-block h-4 w-4 transform rounded-full bg-white transition-transform ${
                        scoreConfig.enableSubSubjects ? 'translate-x-6' : 'translate-x-1'
                      }`}
                    />
                  </button>
                  <span
                    className={`text-2xs font-extrabold uppercase px-2 py-0.5 rounded ${
                      scoreConfig.enableSubSubjects
                        ? 'bg-indigo-600 text-white'
                        : 'bg-slate-200 text-slate-700'
                    }`}
                  >
                    {scoreConfig.enableSubSubjects ? 'ĐANG BẬT PHÂN MÔN' : 'TẮT PHÂN MÔN'}
                  </span>
                </div>
              </div>

              {scoreConfig.enableSubSubjects && (
                <div className="space-y-2.5 pt-2 border-t border-indigo-200">
                  <datalist id="manager-sub-subjects-list">
                    {COMMON_SUB_SUBJECTS.map((s) => (
                      <option key={s} value={s} />
                    ))}
                  </datalist>

                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="text-2xs font-bold text-indigo-950">
                      Tổng điểm các phân môn:{' '}
                      <span className="text-indigo-700">
                        {(scoreConfig.subSubjects || [])
                          .reduce((s, x) => s + (Number(x.totalScore) || 0), 0)
                          .toFixed(2)}
                        đ / {scoreConfig.totalScore}đ
                      </span>{' '}
                      | Tổng TN:{' '}
                      <span className="text-blue-700">
                        {(scoreConfig.subSubjects || [])
                          .reduce((s, x) => s + (Number(x.multipleChoiceScore) || 0), 0)
                          .toFixed(2)}
                        đ / {scoreConfig.multipleChoiceScore}đ
                      </span>{' '}
                      | Tổng TL:{' '}
                      <span className="text-amber-700">
                        {(scoreConfig.subSubjects || [])
                          .reduce((s, x) => s + (Number(x.essayScore) || 0), 0)
                          .toFixed(2)}
                        đ / {scoreConfig.essayScore}đ
                      </span>
                    </div>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={handleBalanceSubSubjectsInManager}
                        className="px-2.5 py-1 bg-indigo-600 hover:bg-indigo-700 text-white font-bold rounded-lg text-2xs cursor-pointer"
                      >
                        ⚖️ Tự động cân bằng khớp cấu hình môn học
                      </button>
                      <button
                        type="button"
                        onClick={handleAddSubSubjectInManager}
                        className="inline-flex items-center gap-1 px-2.5 py-1 bg-white hover:bg-indigo-100 text-indigo-700 border border-indigo-300 font-bold rounded-lg text-2xs cursor-pointer"
                      >
                        <Plus className="w-3 h-3" />
                        <span>+ Thêm phân môn</span>
                      </button>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 gap-2">
                    {(scoreConfig.subSubjects || []).map((sub, sIdx) => (
                      <div
                        key={sub.id || sIdx}
                        className="p-2.5 bg-white rounded-xl border border-indigo-200 grid grid-cols-2 sm:grid-cols-7 gap-2 items-center"
                      >
                        <div className="col-span-2">
                          <label className="text-[10px] font-bold text-slate-500 block">
                            Tên Phân môn {sIdx + 1}:
                          </label>
                          <input
                            type="text"
                            list="manager-sub-subjects-list"
                            value={sub.name}
                            onChange={(e) =>
                              handleUpdateSubSubjectInManager(sub.id, 'name', e.target.value)
                            }
                            placeholder="Vật lí, Hóa học, Sinh học..."
                            className="w-full px-2 py-1 border border-indigo-300 rounded font-bold text-indigo-950 text-xs"
                          />
                        </div>
                        <div>
                          <label className="text-[10px] font-bold text-indigo-800 block">
                            Điểm phân môn:
                          </label>
                          <input
                            type="number"
                            step="0.25"
                            value={sub.totalScore}
                            onChange={(e) =>
                              handleUpdateSubSubjectInManager(
                                sub.id,
                                'totalScore',
                                parseFloat(e.target.value) || 0
                              )
                            }
                            className="w-full px-2 py-1 border border-indigo-300 rounded font-black text-center text-indigo-900 bg-indigo-50/40"
                          />
                        </div>
                        <div>
                          <label className="text-[10px] font-bold text-blue-800 block">
                            Số câu TN:
                          </label>
                          <input
                            type="number"
                            min="0"
                            value={sub.multipleChoiceCount}
                            onChange={(e) =>
                              handleUpdateSubSubjectInManager(
                                sub.id,
                                'multipleChoiceCount',
                                parseInt(e.target.value, 10) || 0
                              )
                            }
                            className="w-full px-2 py-1 border border-blue-300 rounded font-bold text-center text-blue-700"
                          />
                        </div>
                        <div>
                          <label className="text-[10px] font-bold text-blue-800 block">
                            Điểm TN:
                          </label>
                          <input
                            type="number"
                            step="0.25"
                            value={sub.multipleChoiceScore}
                            onChange={(e) =>
                              handleUpdateSubSubjectInManager(
                                sub.id,
                                'multipleChoiceScore',
                                parseFloat(e.target.value) || 0
                              )
                            }
                            className="w-full px-2 py-1 border border-blue-300 rounded font-bold text-center text-blue-700"
                          />
                        </div>
                        <div>
                          <label className="text-[10px] font-bold text-amber-800 block">
                            Số câu TL:
                          </label>
                          <input
                            type="number"
                            min="0"
                            value={sub.essayCount}
                            onChange={(e) =>
                              handleUpdateSubSubjectInManager(
                                sub.id,
                                'essayCount',
                                parseInt(e.target.value, 10) || 0
                              )
                            }
                            className="w-full px-2 py-1 border border-amber-300 rounded font-bold text-center text-amber-700"
                          />
                        </div>
                        <div className="flex items-end gap-1">
                          <div className="flex-1">
                            <label className="text-[10px] font-bold text-amber-800 block">
                              Điểm TL:
                            </label>
                            <input
                              type="number"
                              step="0.25"
                              value={sub.essayScore}
                              onChange={(e) =>
                                handleUpdateSubSubjectInManager(
                                  sub.id,
                                  'essayScore',
                                  parseFloat(e.target.value) || 0
                                )
                              }
                              className="w-full px-2 py-1 border border-amber-300 rounded font-bold text-center text-amber-700"
                            />
                          </div>
                          {(scoreConfig.subSubjects || []).length > 1 && (
                            <button
                              type="button"
                              onClick={() => handleRemoveSubSubjectInManager(sub.id)}
                              className="p-1.5 text-slate-400 hover:text-red-600 rounded"
                              title="Xóa phân môn"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>

            {/* Action Bar inside Config Panel */}
            <div className="pt-2 flex flex-col sm:flex-row items-center justify-between gap-3 border-t border-slate-200">
              <div className="text-2xs text-slate-500">
                💡 Khi thay đổi bất kì thông số nào trong cấu hình, bấm <strong>&quot;Lưu &amp; Cập Nhật Lại Ma Trận / Bản Đặc Tả&quot;</strong> để hệ thống tự động phân bổ lại số câu và điểm số khớp 100%.
              </div>
              <button
                type="button"
                onClick={handleSaveAndUpdateMatrixAndSpec}
                className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-5 py-2.5 bg-gradient-to-r from-emerald-600 to-teal-700 hover:from-emerald-700 hover:to-teal-800 text-white font-extrabold rounded-xl shadow-xs transition-all cursor-pointer"
              >
                <Save className="w-4 h-4 text-amber-300" />
                <span>💾 Lưu &amp; Cập Nhật Lại Ma Trận / Bản Đặc Tả</span>
              </button>
            </div>
          </div>
        )}
      </div>

      {/* BẢNG KHUNG Ô NHẬP NỘI DUNG CHỦ ĐỀ & ĐIỂM MỖI CHỦ ĐỀ (COLLAPSIBLE ACCORDION PANEL - KHÔNG ẨN ĐI) */}
      {!isCreatingNewMatrix && items.length > 0 && (
        <div className="bg-white rounded-xl shadow-xs border border-slate-200 overflow-hidden print:hidden text-xs">
          {/* Header Bar with Toggle Collapse/Expand Button */}
          <div
            onClick={() => setIsTopicsSectionOpen(!isTopicsSectionOpen)}
            className="w-full p-3.5 sm:p-4 bg-gradient-to-r from-slate-50 via-blue-50/40 to-indigo-50/30 flex flex-wrap items-center justify-between gap-3 hover:bg-slate-100/80 transition-colors cursor-pointer border-b border-slate-200"
          >
            <div className="flex items-center gap-2.5">
              <div className="w-7 h-7 rounded-lg bg-blue-600 text-white flex items-center justify-center shadow-2xs shrink-0">
                <Layers className="w-4 h-4" />
              </div>
              <div>
                <div className="flex items-center gap-2 flex-wrap">
                  <span className="font-bold text-slate-900 uppercase tracking-wide text-xs">
                    Khung Ô Nhập Nội Dung Chủ Đề &amp; Phân Bổ Điểm
                  </span>
                  <span className="px-2 py-0.5 rounded-full text-2xs font-extrabold bg-blue-100 text-blue-800">
                    {effectiveTopics.length} chủ đề
                  </span>
                  {isTopicsScoreMatched ? (
                    <span className="px-2 py-0.5 rounded-full text-2xs font-extrabold bg-emerald-100 text-emerald-800 flex items-center gap-1">
                      <CheckCircle2 className="w-3 h-3 text-emerald-600" />
                      <span>Tổng: {topicsTotalScore.toLocaleString('vi-VN')} / {scoreConfig.totalScore.toLocaleString('vi-VN')}đ (Khớp 100%)</span>
                    </span>
                  ) : (
                    <span className="px-2 py-0.5 rounded-full text-2xs font-extrabold bg-amber-100 text-amber-900 flex items-center gap-1">
                      <AlertTriangle className="w-3 h-3 text-amber-600" />
                      <span>Tổng: {topicsTotalScore.toLocaleString('vi-VN')}đ / Cần: {scoreConfig.totalScore.toLocaleString('vi-VN')}đ</span>
                    </span>
                  )}
                </div>
                <p className="text-2xs text-slate-500 mt-0.5">
                  Bảng ma trận tạo ra bắt buộc điểm mỗi chủ đề phải đúng như phần cài đặt của từng chủ đề dưới đây. Bấm nút thu gọn / mở rộng để xem lại và chỉnh sửa.
                </p>
              </div>
            </div>

            {/* Quick Action & Collapse Toggle */}
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  handleSaveAndRebalanceByTopics();
                }}
                className="inline-flex items-center gap-1 px-3 py-1.5 bg-blue-600 hover:bg-blue-700 text-white rounded-lg font-bold text-xs shadow-xs transition-colors cursor-pointer"
                title="Lưu lại và điều chỉnh điểm số trong Ma trận khớp chính xác với điểm từng chủ đề đã cài đặt"
              >
                <Save className="w-3.5 h-3.5 text-blue-100" />
                <span>💾 Cập Nhật Ma Trận Theo Chủ Đề</span>
              </button>

              <div className="inline-flex items-center gap-1 px-2.5 py-1.5 bg-white border border-slate-300 rounded-lg text-slate-700 font-bold hover:bg-slate-50 transition-colors">
                <span>{isTopicsSectionOpen ? 'Thu gọn' : 'Mở rộng'}</span>
                {isTopicsSectionOpen ? <ChevronUp className="w-4 h-4 text-slate-500" /> : <ChevronDown className="w-4 h-4 text-slate-500" />}
              </div>
            </div>
          </div>

          {/* Collapsible Content */}
          {isTopicsSectionOpen && (
            <div className="p-4 space-y-4">
              {/* Alert if topics sum is not equal to totalScore */}
              {!isTopicsScoreMatched && (
                <div className="p-3 bg-amber-50 border border-amber-300 rounded-xl flex items-center justify-between gap-2 text-xs text-amber-900 font-medium">
                  <div className="flex items-center gap-2">
                    <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0" />
                    <span>
                      Tổng điểm các chủ đề hiện tại đang là <strong>{topicsTotalScore.toLocaleString('vi-VN')} điểm</strong>,{' '}
                      {topicsTotalScore > scoreConfig.totalScore
                        ? `đang thừa +${(topicsTotalScore - scoreConfig.totalScore).toFixed(2)} điểm`
                        : `đang thiếu ${(scoreConfig.totalScore - topicsTotalScore).toFixed(2)} điểm`}{' '}
                      so với tổng điểm đề thi (<strong>{scoreConfig.totalScore.toLocaleString('vi-VN')} điểm</strong>). Thầy/cô vui lòng điều chỉnh điểm ở các ô bên dưới.
                    </span>
                  </div>
                </div>
              )}

              {/* Topics Table */}
              <div className="overflow-x-auto border border-slate-200 rounded-xl">
                <table className="w-full text-xs text-left border-collapse">
                  <thead>
                    <tr className="bg-slate-100 text-slate-700 font-bold border-b border-slate-200 text-center">
                      <th className="px-2 py-2.5 w-10 border-r border-slate-200">STT</th>
                      <th className="px-3 py-2.5 w-52 border-r border-slate-200 text-left">Tên Chủ Đề / Nội Dung Kiến Thức</th>
                      <th className="px-3 py-2.5 border-r border-slate-200 text-left">Đơn Vị Kiến Thức / Bài Học (Xuống dòng mỗi bài)</th>
                      <th className="px-3 py-2.5 border-r border-slate-200 text-left">
                        <div>Yêu Cầu Cần Đạt</div>
                        <div className="text-[10px] font-normal text-indigo-600 italic">(Không bắt buộc phải nhập)</div>
                      </th>
                      <th className="px-2 py-2.5 w-28 border-r border-slate-200">Điểm Cài Đặt (allocatedScore)</th>
                      <th className="px-2 py-2.5 w-28 border-r border-slate-200">Điểm Thực Tế Ma Trận</th>
                      <th className="px-2 py-2.5 w-12">Xóa</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200">
                    {effectiveTopics.map((topic, tIdx) => {
                      const topicMatrixScore = getTopicMatrixCurrentScore(topic, tIdx);
                      const isScoreMatch = Math.abs(topicMatrixScore - topic.allocatedScore) < 0.05;

                      // Format units as newline separated text
                      const unitsText = Array.isArray(topic.units) && topic.units.length > 0
                        ? topic.units.map((u) => u.unitName).filter(Boolean).join('\n')
                        : topic.unitName || '';

                      return (
                        <tr key={topic.id || tIdx} className="hover:bg-slate-50 transition-colors">
                          <td className="px-2 py-2.5 text-center font-bold text-slate-600 border-r border-slate-200 bg-slate-50/50">
                            {tIdx + 1}
                          </td>

                          {/* Topic Name & SubSubject */}
                          <td className="px-3 py-2 border-r border-slate-200 align-top space-y-1.5">
                            {scoreConfig.enableSubSubjects && (
                              <select
                                value={topic.subSubject || ''}
                                onChange={(e) =>
                                  handleTopicFieldChange(topic.id, 'subSubject', e.target.value)
                                }
                                className="w-full px-2 py-1 bg-indigo-50 border border-indigo-200 rounded text-2xs font-bold text-indigo-900"
                              >
                                <option value="">-- Chọn phân môn --</option>
                                {(scoreConfig.subSubjects || []).map((s) => (
                                  <option key={s.id} value={s.name}>
                                    Phân môn: {s.name} ({s.totalScore}đ)
                                  </option>
                                ))}
                                {COMMON_SUB_SUBJECTS.map((s) => (
                                  <option key={`preset_${s}`} value={s}>
                                    {s}
                                  </option>
                                ))}
                              </select>
                            )}
                            <input
                              type="text"
                              value={topic.topicName}
                              onChange={(e) => handleTopicFieldChange(topic.id, 'topicName', e.target.value)}
                              placeholder={`Chủ đề ${tIdx + 1}...`}
                              className="w-full px-2.5 py-1.5 border border-slate-300 rounded-lg font-bold text-slate-900 focus:ring-1 focus:ring-blue-500"
                            />
                          </td>

                          {/* Units Multi-line Text */}
                          <td className="px-3 py-2 border-r border-slate-200 align-top">
                            <textarea
                              rows={2}
                              value={unitsText}
                              onChange={(e) => handleTopicUnitsTextChange(topic.id, e.target.value)}
                              placeholder="Mỗi dòng là 1 bài học / đơn vị kiến thức (hoặc để trống để AI tự sinh)..."
                              className="w-full px-2.5 py-1.5 border border-slate-300 rounded-lg text-slate-800 text-xs focus:ring-1 focus:ring-blue-500 font-sans leading-relaxed resize-y"
                            />
                            {topic.units && topic.units.length > 0 && (
                              <div className="flex flex-wrap gap-1 mt-1">
                                {topic.units.filter((u) => (u.unitName || '').trim().length > 0).map((u, uIdx) => (
                                  <span key={u.id || uIdx} className="px-1.5 py-0.5 rounded text-[10px] bg-slate-100 text-slate-600 border border-slate-200 font-medium">
                                    {tIdx + 1}.{uIdx + 1} {u.unitName}
                                  </span>
                                ))}
                              </div>
                            )}
                          </td>

                          {/* Optional Learning Objectives (Yêu cầu cần đạt) */}
                          <td className="px-3 py-2 border-r border-slate-200 align-top">
                            <textarea
                              rows={2}
                              value={topic.learningObjectives || ''}
                              onChange={(e) => handleTopicFieldChange(topic.id, 'learningObjectives', e.target.value)}
                              placeholder="Tùy chọn: Nhập yêu cầu cần đạt riêng cho chủ đề này (không bắt buộc). Nếu nhập, Ma trận & Đặc tả sẽ tạo dựa trên nội dung này..."
                              className="w-full px-2.5 py-1.5 border border-slate-300 rounded-lg text-slate-800 text-xs focus:ring-1 focus:ring-blue-500 font-sans leading-relaxed resize-y placeholder:italic placeholder:text-slate-400"
                            />
                          </td>

                          {/* Allocated Score + Add Sub-subject button */}
                          <td className="px-2 py-2 border-r border-slate-200 text-center align-top">
                            <div className="flex items-center justify-center gap-1">
                              <input
                                type="number"
                                step="0.25"
                                min="0.25"
                                max="10"
                                value={topic.allocatedScore}
                                onChange={(e) => handleTopicFieldChange(topic.id, 'allocatedScore', parseFloat(e.target.value) || 0)}
                                className="w-20 px-2 py-1.5 border border-slate-300 rounded-lg font-black text-center text-blue-700 bg-blue-50/30 focus:ring-1 focus:ring-blue-500"
                              />
                              <span className="text-2xs font-bold text-slate-500">đ</span>
                            </div>
                            <div className="text-[10px] font-semibold text-slate-400 mt-1">
                              {((topic.allocatedScore / (scoreConfig.totalScore || 10)) * 100).toFixed(0)}% toàn bài
                            </div>
                            <button
                              type="button"
                              onClick={handleAddSubSubjectInManager}
                              className="mt-1.5 inline-flex items-center gap-0.5 px-2 py-0.5 bg-indigo-50 hover:bg-indigo-100 text-indigo-700 border border-indigo-200 rounded text-[10px] font-bold cursor-pointer"
                              title="Thêm phân môn mới"
                            >
                              <Plus className="w-2.5 h-2.5" />
                              <span>+ Thêm phân môn</span>
                            </button>
                          </td>

                          {/* Current Matrix Score */}
                          <td className="px-2 py-2 border-r border-slate-200 text-center align-top">
                            <div className={`px-2 py-1 rounded-lg text-xs font-black inline-block ${
                              isScoreMatch
                                ? 'bg-emerald-100 text-emerald-800 border border-emerald-300'
                                : 'bg-amber-100 text-amber-900 border border-amber-300'
                            }`}>
                              {topicMatrixScore.toLocaleString('vi-VN')}đ
                            </div>
                            <div className="text-[10px] font-bold mt-1">
                              {isScoreMatch ? (
                                <span className="text-emerald-700">✓ Khớp đúng cài đặt</span>
                              ) : (
                                <span className="text-amber-800">
                                  {topicMatrixScore > topic.allocatedScore
                                    ? `Thừa +${(topicMatrixScore - topic.allocatedScore).toFixed(2)}đ`
                                    : `Thiếu ${(topic.allocatedScore - topicMatrixScore).toFixed(2)}đ`}
                                </span>
                              )}
                            </div>
                          </td>

                          {/* Delete Topic */}
                          <td className="px-2 py-2 text-center align-top">
                            <button
                              type="button"
                              onClick={() => handleRemoveTopicFromManager(topic.id)}
                              disabled={effectiveTopics.length <= 1}
                              className="p-1.5 text-slate-400 hover:text-red-600 hover:bg-red-50 rounded-lg transition-colors cursor-pointer disabled:opacity-30 disabled:cursor-not-allowed"
                              title="Xóa chủ đề này"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>

              {/* Action Buttons Bar for Topics */}
              <div className="pt-2 flex flex-wrap items-center justify-between gap-3 border-t border-slate-200">
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => handleAddTopicToManager()}
                    className="inline-flex items-center gap-1.5 px-3 py-2 bg-slate-100 hover:bg-slate-200 text-slate-800 font-bold rounded-xl text-xs transition-colors cursor-pointer border border-slate-300"
                  >
                    <Plus className="w-3.5 h-3.5 text-blue-600" />
                    <span>+ Thêm Chủ Đề Mới</span>
                  </button>
                  <button
                    type="button"
                    onClick={handleAddSubSubjectInManager}
                    className="inline-flex items-center gap-1.5 px-3 py-2 bg-indigo-50 hover:bg-indigo-100 text-indigo-700 font-bold rounded-xl text-xs transition-colors cursor-pointer border border-indigo-200"
                  >
                    <Plus className="w-3.5 h-3.5 text-indigo-600" />
                    <span>+ Thêm Phân Môn</span>
                  </button>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={handleSaveAndRebalanceByTopics}
                    className="inline-flex items-center gap-1.5 px-4 py-2 bg-gradient-to-r from-blue-600 to-indigo-700 hover:from-blue-700 hover:to-indigo-800 text-white font-extrabold rounded-xl text-xs shadow-xs transition-all cursor-pointer"
                    title="Phân bổ lại số câu và điểm số trong Ma trận sao cho điểm mỗi chủ đề bằng đúng điểm cài đặt"
                  >
                    <Save className="w-4 h-4 text-blue-100" />
                    <span>💾 Lưu &amp; Cân Bằng Điểm Ma Trận Khớp Chủ Đề</span>
                  </button>

                  <button
                    type="button"
                    onClick={handleAIGenerateFromEditedTopics}
                    disabled={isAIGeneratingTopicsMatrix}
                    className="inline-flex items-center gap-1.5 px-4 py-2 bg-emerald-600 hover:bg-emerald-700 text-white font-extrabold rounded-xl text-xs shadow-xs transition-all cursor-pointer disabled:opacity-50"
                    title="AI phân tích chuẩn CT GDPT 2018 và tạo lại Ma trận & Bản đặc tả theo danh sách chủ đề này"
                  >
                    {isAIGeneratingTopicsMatrix ? (
                      <>
                        <Loader2 className="w-4 h-4 animate-spin text-white" />
                        <span>AI Đang Phân Tích &amp; Tạo Ma Trận...</span>
                      </>
                    ) : (
                      <>
                        <Sparkles className="w-4 h-4 text-amber-300" />
                        <span>✨ AI Tạo Lại Ma Trận &amp; Đặc Tả Theo Chủ Đề Này</span>
                      </>
                    )}
                  </button>
                </div>
              </div>

              <div className="pt-2 border-t border-slate-200">
                <TextbookReferenceUpload
                  value={scoreConfig.textbookData}
                  onChange={(nextTextbook) =>
                    setDossier((prev) => ({
                      ...prev,
                      scoreConfig: {
                        ...prev.scoreConfig,
                        textbookData: compactTextbookForStorage(nextTextbook) || nextTextbook,
                      },
                    }))
                  }
                  subject={titleInfo.subject}
                  grade={titleInfo.grade}
                  compact
                />
              </div>
            </div>
          )}
        </div>
      )}

      {isCreatingNewMatrix || items.length === 0 ? (
        <TraditionalNewMatrixFrame
          key={newMatrixKey}
          scoreConfig={scoreConfig}
          titleInfo={titleInfo}
          onUpdateScoreConfig={(newCfg) =>
            setDossier((prev) => ({
              ...prev,
              scoreConfig: newCfg,
            }))
          }
          onSuccess={(newDossier) => {
            setDossier(newDossier);
            setSavedDossierBeforeNew(null);
            setIsCreatingNewMatrix(false);
            setHasUserEditedMatrix(false);
            setIsAlertDismissed(false);
            setActiveSubTab('all');
            setHasPendingConfigChanges(false);
            setShowUpdateSuccess(true);
            setTimeout(() => setShowUpdateSuccess(false), 4500);
          }}
          onCancel={() => {
            if (savedDossierBeforeNew && savedDossierBeforeNew.items.length > 0) {
              setDossier(savedDossierBeforeNew);
              setSavedDossierBeforeNew(null);
              setIsCreatingNewMatrix(false);
            } else if (items.length > 0) {
              setIsCreatingNewMatrix(false);
            }
          }}
        />
      ) : (
        <>
          {/* Subtabs for Viewing Components */}
          <div className="flex items-center justify-between border-b border-slate-200 pb-2 print:hidden flex-wrap gap-2">
            <div className="inline-flex rounded-xl p-1 bg-slate-100 text-xs font-semibold text-slate-600">
              <button
                onClick={() => setActiveSubTab('all')}
                className={`px-3 py-1.5 rounded-lg transition-colors cursor-pointer ${
                  activeSubTab === 'all' ? 'bg-white text-blue-700 font-bold shadow-xs' : 'hover:text-slate-900'
                }`}
              >
                Toàn Bộ Hồ Sơ (Ma Trận + Đặc Tả + Đề + HDC)
              </button>
              <button
                onClick={() => setActiveSubTab('matrix')}
                className={`px-3 py-1.5 rounded-lg transition-colors cursor-pointer ${
                  activeSubTab === 'matrix' ? 'bg-white text-blue-700 font-bold shadow-xs' : 'hover:text-slate-900'
                }`}
              >
                1. Khung Ma Trận (Nhập sửa trực tiếp)
              </button>
              <button
                onClick={() => setActiveSubTab('spec')}
                className={`px-3 py-1.5 rounded-lg transition-colors cursor-pointer ${
                  activeSubTab === 'spec' ? 'bg-white text-blue-700 font-bold shadow-xs' : 'hover:text-slate-900'
                }`}
              >
                2. Bản Đặc Tả (Mã câu C1..Cn)
              </button>
              <button
                onClick={() => setActiveSubTab('paper')}
                className={`px-3 py-1.5 rounded-lg transition-colors cursor-pointer ${
                  activeSubTab === 'paper' ? 'bg-white text-blue-700 font-bold shadow-xs' : 'hover:text-slate-900'
                }`}
              >
                3. Đề Kiểm Tra &amp; HDC
              </button>
            </div>

            <div className="flex items-center gap-2">
              <button
                onClick={handleRegenerateExamPaper}
                disabled={isRegeneratingPaper}
                className={`inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-black rounded-xl transition-all cursor-pointer shadow-sm disabled:opacity-50 ${
                  hasNoExamQuestions
                    ? 'bg-gradient-to-r from-amber-400 via-amber-300 to-amber-500 text-slate-950 hover:brightness-105 ring-2 ring-amber-400/50 shadow-md'
                    : 'text-emerald-800 bg-emerald-50 hover:bg-emerald-100 border border-emerald-300'
                }`}
                title={hasNoExamQuestions ? 'Bước 2: Tạo Đề thi và Đáp án chi tiết khớp ma trận' : 'Tạo lại Đề thi & HDC khớp chính xác số câu và vị trí với ma trận đã sửa'}
              >
                {isRegeneratingPaper ? (
                  <>
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    <span>Đang tạo đề &amp; đáp án...</span>
                  </>
                ) : (
                  <>
                    <Sparkles className="w-3.5 h-3.5 text-amber-500" />
                    <span>✨ {hasNoExamQuestions ? 'Bước 2: Tạo Đề & Đáp Án' : 'Tạo lại Đề & Đáp Án'}</span>
                  </>
                )}
              </button>

              <button
                onClick={handleAutoNumberQuestions}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-indigo-700 bg-indigo-50 hover:bg-indigo-100 border border-indigo-200 rounded-lg transition-colors cursor-pointer"
                title="Tự động đồng bộ số thứ tự câu hỏi C1..Cn trên Bản đặc tả"
              >
                <RefreshCw className="w-3.5 h-3.5" />
                <span>Đánh lại số câu (C1..Cn)</span>
              </button>
            </div>
          </div>

          {/* Banner Bước 2: Tạo Đề thi & Đáp án khi đã có Ma trận & Đặc tả */}
          {hasNoExamQuestions && (
            <div className="bg-gradient-to-r from-emerald-700 via-teal-700 to-emerald-800 text-white p-4 sm:p-5 rounded-2xl shadow-lg border border-emerald-400/50 flex flex-col md:flex-row items-center justify-between gap-4 animate-in fade-in duration-200">
              <div className="flex items-center gap-3.5">
                <div className="w-11 h-11 rounded-xl bg-white/20 flex items-center justify-center shrink-0 shadow-inner">
                  <CheckCircle2 className="w-6 h-6 text-amber-300" />
                </div>
                <div>
                  <div className="flex items-center gap-2 flex-wrap">
                    <h4 className="font-black text-sm text-white tracking-wide">
                      BƯỚC 1 HOÀN TẤT: ĐÃ TẠO XONG MA TRẬN &amp; BẢN ĐẶC TẢ!
                    </h4>
                    <span className="px-2.5 py-0.5 rounded-full text-2xs font-black bg-amber-400 text-slate-900 uppercase shadow-xs">
                      TIẾP THEO: BƯỚC 2
                    </span>
                  </div>
                  <p className="text-xs text-emerald-100 mt-1">
                    Ma trận và Bản đặc tả đã hoàn thành. Thầy/cô hãy kiểm tra bảng bên dưới, sau đó bấm nút <strong>&quot;Tạo Đề Thi &amp; Đáp Án&quot;</strong> để AI tự động xây dựng câu hỏi và barem điểm từng bước khớp 100% với ma trận!
                  </p>
                </div>
              </div>

              <button
                type="button"
                onClick={handleRegenerateExamPaper}
                disabled={isRegeneratingPaper}
                className="w-full md:w-auto inline-flex items-center justify-center gap-2.5 px-6 py-3 bg-gradient-to-r from-amber-400 via-amber-300 to-amber-500 hover:brightness-105 text-slate-950 font-black text-xs rounded-xl shadow-lg hover:shadow-xl transition-all cursor-pointer shrink-0 disabled:opacity-50 ring-2 ring-white/30"
              >
                {isRegeneratingPaper ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin text-slate-950" />
                    <span>AI Đang Tạo Đề Thi &amp; Đáp Án...</span>
                  </>
                ) : (
                  <>
                    <Sparkles className="w-4 h-4 text-emerald-950" />
                    <span>✨ BƯỚC 2: TẠO ĐỀ THI &amp; ĐÁP ÁN (HDC)</span>
                  </>
                )}
              </button>
            </div>
          )}

          {/* View Sections */}
          {(activeSubTab === 'all' || activeSubTab === 'matrix') && (
            <section id="section-traditional-matrix">
              <TraditionalMatrixTable
                items={items}
                scoreConfig={scoreConfig}
                subject={titleInfo.subject}
                grade={titleInfo.grade}
                onUpdateItems={handleUpdateItems}
                onEditItem={handleEditItem}
                onAddItem={handleAddItem}
                onUpdateScoreConfig={handleUpdateScoreConfigFromMatrixTable}
                onSaveMatrix={handleSaveMatrixManually}
                onSyncSpecFromMatrix={handleSyncSpecTableFromMatrix}
                onAIGenerateFromTopics={handleAIGenerateFromEditedTopics}
                isAIGeneratingTopics={isAIGeneratingTopicsMatrix}
              />
            </section>
          )}

          {(activeSubTab === 'all' || activeSubTab === 'spec') && (
            <section id="section-traditional-spec">
              <TraditionalSpecTable
                items={items}
                scoreConfig={scoreConfig}
                subject={titleInfo.subject}
                grade={titleInfo.grade}
                onUpdateItems={handleUpdateItems}
                onEditItem={handleEditItem}
                onSyncSpecFromMatrix={handleSyncSpecTableFromMatrix}
              />
            </section>
          )}

          {(activeSubTab === 'all' || activeSubTab === 'paper') && (
            <section id="section-traditional-paper">
              {hasNoExamQuestions ? (
                <div className="bg-white rounded-2xl border-2 border-dashed border-emerald-400 p-8 sm:p-10 text-center space-y-4 shadow-sm animate-in fade-in duration-200">
                  <div className="w-16 h-16 rounded-2xl bg-emerald-50 text-emerald-600 flex items-center justify-center mx-auto shadow-inner">
                    <FileText className="w-8 h-8 text-emerald-600" />
                  </div>
                  <div className="max-w-xl mx-auto">
                    <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-emerald-100 text-emerald-800 font-extrabold text-2xs uppercase mb-2">
                      <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
                      <span>Ma Trận &amp; Bản Đặc Tả Đã Lập Xong</span>
                    </div>
                    <h4 className="font-black text-lg text-slate-800 tracking-tight">
                      BƯỚC 2: TẠO ĐỀ THI &amp; ĐÁP ÁN (HƯỚNG DẪN CHẤM)
                    </h4>
                    <p className="text-xs text-slate-600 mt-2 leading-relaxed">
                      Ma trận và Bản đặc tả đã được chuẩn hóa theo đúng cấu trúc CT GDPT 2018 ({items.length} đơn vị kiến thức). Thầy/cô bấm nút bên dưới để AI tự động xây dựng toàn bộ câu hỏi đề thi kèm đáp án trắc nghiệm và barem chấm điểm tự luận từng bước!
                    </p>
                  </div>
                  <div className="pt-2">
                    <button
                      type="button"
                      onClick={handleRegenerateExamPaper}
                      disabled={isRegeneratingPaper}
                      className="inline-flex items-center justify-center gap-2.5 px-7 py-3.5 bg-gradient-to-r from-emerald-600 via-teal-600 to-emerald-700 hover:from-emerald-700 hover:to-teal-800 text-white font-black text-sm rounded-xl shadow-lg hover:shadow-xl transition-all cursor-pointer disabled:opacity-50"
                    >
                      {isRegeneratingPaper ? (
                        <>
                          <Loader2 className="w-5 h-5 animate-spin text-amber-300" />
                          <span>AI Đang Xây Dựng Đề Thi &amp; Hướng Dẫn Chấm...</span>
                        </>
                      ) : (
                        <>
                          <Sparkles className="w-5 h-5 text-amber-300" />
                          <span>✨ BẮT ĐẦU TẠO ĐỀ THI &amp; ĐÁP ÁN (HDC) NGAY</span>
                        </>
                      )}
                    </button>
                  </div>
                </div>
              ) : (
                <TraditionalExamPaperView
                  examPaper={examPaper}
                  scoreConfig={scoreConfig}
                  titleInfo={titleInfo}
                  onUpdateExamPaper={(paper) => {
                    const nextVariants = [...(dossier.examVariants || [paper])];
                    if (nextVariants[activeVariantIndex]) {
                      nextVariants[activeVariantIndex] = paper;
                    }
                    setDossier({ ...dossier, examPaper: paper, examVariants: nextVariants });
                  }}
                  onRegeneratePaper={handleRegenerateExamPaper}
                  isRegeneratingPaper={isRegeneratingPaper}
                  examVariants={dossier.examVariants || (examPaper ? [{ ...examPaper, examCode: examPaper.examCode || '101' }] : [])}
                  activeVariantIndex={activeVariantIndex}
                  onSelectVariantIndex={(idx) => {
                    setActiveVariantIndex(idx);
                    if (dossier.examVariants && dossier.examVariants[idx]) {
                      setDossier({
                        ...dossier,
                        examPaper: dossier.examVariants[idx],
                        activeExamIndex: idx,
                      });
                    }
                  }}
                  onUpdateVariants={(variants, activeIdx) => {
                    setActiveVariantIndex(activeIdx);
                    setDossier({
                      ...dossier,
                      examVariants: variants,
                      examPaper: variants[activeIdx] || variants[0],
                      activeExamIndex: activeIdx,
                    });
                  }}
                />
              )}
            </section>
          )}
        </>
      )}

      {/* Edit Modal */}
      <TraditionalEditRowModal
        isOpen={isEditModalOpen}
        item={editingItem}
        subject={titleInfo.subject}
        grade={titleInfo.grade}
        textbookData={scoreConfig.textbookData}
        onClose={() => {
          setIsEditModalOpen(false);
          setEditingItem(null);
        }}
        onSave={handleSaveItem}
      />

      {/* AI Generator Modal */}
      <TraditionalAIGeneratorModal
        isOpen={isAIModalOpen}
        onClose={() => setIsAIModalOpen(false)}
        initialDepartmentName={titleInfo.departmentName}
        initialSchoolName={titleInfo.schoolName}
        initialSubject={titleInfo.subject}
        initialGrade={titleInfo.grade}
        onSuccess={(newDossier) => {
          setDossier(newDossier);
          setActiveSubTab('all');
          setHasPendingConfigChanges(false);
          setHasUserEditedMatrix(false);
          setIsAlertDismissed(false);
        }}
      />

      {/* Tạo Ma Trận Mới (Nhập Chủ Đề Mới Hoàn Toàn) */}
      <TraditionalNewMatrixModal
        isOpen={isNewMatrixModalOpen}
        onClose={() => setIsNewMatrixModalOpen(false)}
        initialDepartmentName={titleInfo.departmentName}
        initialSchoolName={titleInfo.schoolName}
        initialSubject={titleInfo.subject}
        initialGrade={titleInfo.grade}
        onSuccess={(newDossier) => {
          setDossier(newDossier);
          setActiveSubTab('all');
          setHasPendingConfigChanges(false);
          setHasUserEditedMatrix(false);
          setIsAlertDismissed(false);
          setShowUpdateSuccess(true);
          setTimeout(() => setShowUpdateSuccess(false), 4500);
        }}
      />
    </div>
  );
};
