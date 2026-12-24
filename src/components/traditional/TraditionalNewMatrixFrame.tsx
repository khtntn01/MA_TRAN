import React, { useState, useEffect } from 'react';
import {
  FullTraditionalExamDossier,
  TraditionalTopicInput,
  TraditionalMatrixItem,
  TraditionalScoreConfig,
  TraditionalExamTitleInfo,
  SubSubjectConfig,
} from '../../types/traditionalExam';
import {
  autoSyncQuestionCodes,
  normalizeAndSyncTraditionalMatrix,
  rebalanceMatrixToScoreConfig,
  syncConfiguredTopicsFromMatrixItems,
} from '../../utils/traditionalCalculations';
import {
  inferKnowledgeUnitsForTopic,
  generateTraditionalGDPTObjectives,
  parseUserCustomObjectives,
} from '../../utils/gdpt2018';
import {
  COMMON_SUB_SUBJECTS,
  createDefaultSubSubjects,
  balanceSubSubjectsToOverall,
} from '../../utils/examPresets';
import { safeApiCall } from '../../utils/apiHelper';
import { TextbookReferenceData } from '../../types';
import { TextbookReferenceUpload } from '../TextbookReferenceUpload';
import { compactTextbookForStorage } from '../../utils/textbookExtractor';
import {
  Sparkles,
  BookOpen,
  Plus,
  Trash2,
  Loader2,
  AlertCircle,
  ArrowLeft,
  Settings,
  HelpCircle,
  X,
  Layers,
  CheckCircle2,
  AlertTriangle,
} from 'lucide-react';

interface TraditionalNewMatrixFrameProps {
  scoreConfig: TraditionalScoreConfig;
  titleInfo: TraditionalExamTitleInfo;
  onUpdateScoreConfig?: (newConfig: TraditionalScoreConfig) => void;
  onSuccess: (dossier: FullTraditionalExamDossier) => void;
  onCancel: () => void;
}

export const TraditionalNewMatrixFrame: React.FC<TraditionalNewMatrixFrameProps> = ({
  scoreConfig,
  titleInfo,
  onUpdateScoreConfig,
  onSuccess,
  onCancel,
}) => {
  const [enableSubSubjects, setEnableSubSubjects] = useState<boolean>(
    Boolean(scoreConfig.enableSubSubjects)
  );
  const [textbookData, setTextbookData] = useState<TextbookReferenceData | undefined>(
    scoreConfig.textbookData
  );
  const [subSubjects, setSubSubjects] = useState<SubSubjectConfig[]>(() => {
    if (scoreConfig.subSubjects && scoreConfig.subSubjects.length > 0) {
      return scoreConfig.subSubjects;
    }
    return createDefaultSubSubjects(
      titleInfo.subject,
      scoreConfig.totalScore,
      scoreConfig.multipleChoiceScore,
      scoreConfig.essayScore,
      scoreConfig.pointPerMC,
      scoreConfig.essayCount
    );
  });

  const organizeTopicsForSubSubjects = (
    topicList: TraditionalTopicInput[],
    subList: SubSubjectConfig[]
  ): TraditionalTopicInput[] => {
    if (!subList || subList.length === 0) return topicList;

    const subNamesLower = subList.map((s) => (s.name || '').trim().toLowerCase());
    const unassignedTopics = topicList.filter(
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
      } else if (unassignedCursor < unassignedTopics.length) {
        const taken = unassignedTopics[unassignedCursor++];
        organized.push({
          ...taken,
          subSubject: subName,
          allocatedScore: sub.totalScore,
        });
      } else {
        organized.push({
          id: `t_sub_${sIdx + 1}_${Date.now()}_${sIdx}`,
          subSubject: subName,
          topicName: '',
          allocatedScore: sub.totalScore,
          learningObjectives: '',
          units: [{ id: `u_sub_${sIdx + 1}_1`, unitName: '' }],
        });
      }
    });

    // Giữ lại các chủ đề chưa gán nếu người dùng đã nhập nội dung thực tế
    while (unassignedCursor < unassignedTopics.length) {
      const extra = unassignedTopics[unassignedCursor++];
      const hasCustomName =
        Boolean((extra.topicName || '').trim()) &&
        !/^Chủ đề\s+\d+$/i.test((extra.topicName || '').trim());
      const hasCustomUnits = (extra.units || []).some((u) => Boolean((u.unitName || '').trim()));
      if (hasCustomName || hasCustomUnits) {
        const fallbackSub = subList[subList.length - 1]?.name || subList[0].name;
        organized.push({ ...extra, subSubject: fallbackSub });
      }
    }

    // Chuẩn hóa lại tên mặc định "Chủ đề X" để chủ đề đầu tiên của phân môn 1 luôn bắt đầu từ Chủ đề 1
    return organized.map((t) => {
      const trimmed = (t.topicName || '').trim();
      if (/^Chủ đề\s+\d+$/i.test(trimmed)) {
        return { ...t, topicName: '' };
      }
      return t;
    });
  };

  // Topics with Allocated Scores and multiple Knowledge Units per topic
  const [topics, setTopics] = useState<TraditionalTopicInput[]>(() => {
    let initialTopics: TraditionalTopicInput[];
    if (scoreConfig.configuredTopics && scoreConfig.configuredTopics.length > 0) {
      initialTopics = scoreConfig.configuredTopics.map((ct, idx) => ({
        id: ct.id || `t_${idx + 1}`,
        subSubject: ct.subSubject,
        topicName: /^Chủ đề\s+\d+$/i.test((ct.topicName || '').trim()) ? '' : ct.topicName || '',
        allocatedScore: ct.allocatedScore ?? 3.0,
        learningObjectives: ct.learningObjectives || '',
        units:
          Array.isArray(ct.units) && ct.units.length > 0
            ? ct.units
            : ct.unitName && ct.unitName.trim().length > 0
            ? ct.unitName
                .split('\n')
                .filter((u) => u.trim().length > 0)
                .map((u, uIdx) => ({ id: `u_${idx + 1}_${uIdx + 1}`, unitName: u.trim() }))
            : [{ id: `u_${idx + 1}_1`, unitName: '' }],
      }));
    } else {
      initialTopics = [
        {
          id: 't_1',
          topicName: '',
          allocatedScore: 4.0,
          learningObjectives: '',
          units: [{ id: 'u_1_1', unitName: '' }],
        },
        {
          id: 't_2',
          topicName: '',
          allocatedScore: 3.0,
          learningObjectives: '',
          units: [{ id: 'u_2_1', unitName: '' }],
        },
        {
          id: 't_3',
          topicName: '',
          allocatedScore: 3.0,
          learningObjectives: '',
          units: [{ id: 'u_3_1', unitName: '' }],
        },
      ];
    }

    if (scoreConfig.enableSubSubjects) {
      return organizeTopicsForSubSubjects(initialTopics, subSubjects);
    }
    return initialTopics;
  });

  // Sync from parent scoreConfig when toggled in parent
  useEffect(() => {
    const nextEnable = Boolean(scoreConfig.enableSubSubjects);
    setEnableSubSubjects(nextEnable);
    const nextSubs =
      scoreConfig.subSubjects && scoreConfig.subSubjects.length > 0
        ? scoreConfig.subSubjects
        : subSubjects;
    if (scoreConfig.subSubjects && scoreConfig.subSubjects.length > 0) {
      setSubSubjects(scoreConfig.subSubjects);
    }
    if (nextEnable && nextSubs.length > 0) {
      setTopics((prev) => organizeTopicsForSubSubjects(prev, nextSubs));
    }
  }, [scoreConfig.enableSubSubjects, scoreConfig.subSubjects]);

  const [loading, setLoading] = useState(false);
  const [loadingStatus, setLoadingStatus] = useState<string>('');
  const [error, setError] = useState<string | null>(null);

  const safePtMC = scoreConfig.pointPerMC > 0 ? scoreConfig.pointPerMC : 0.25;
  const calculatedMCCount = Math.round(scoreConfig.multipleChoiceScore / safePtMC);

  const syncWithParent = (
    nextEnable: boolean,
    nextSubs: SubSubjectConfig[],
    nextTopics: TraditionalTopicInput[]
  ) => {
    if (onUpdateScoreConfig) {
      onUpdateScoreConfig({
        ...scoreConfig,
        enableSubSubjects: nextEnable,
        subSubjects: nextSubs,
        configuredTopics: nextTopics,
      });
    }
  };

  // Toggle Phân môn
  const handleToggleSubSubjects = (checked: boolean) => {
    let nextSubs = subSubjects;
    if (checked && (!nextSubs || nextSubs.length === 0)) {
      nextSubs = createDefaultSubSubjects(
        titleInfo.subject,
        scoreConfig.totalScore,
        scoreConfig.multipleChoiceScore,
        scoreConfig.essayScore,
        safePtMC,
        scoreConfig.essayCount
      );
      setSubSubjects(nextSubs);
    }

    let nextTopics = [...topics];
    if (checked && nextSubs.length > 0) {
      nextTopics = organizeTopicsForSubSubjects(nextTopics, nextSubs);
      setTopics(nextTopics);
    }

    setEnableSubSubjects(checked);
    syncWithParent(checked, nextSubs, nextTopics);
  };

  // Thêm Phân môn mới
  const handleAddSubSubject = () => {
    const usedNames = subSubjects.map((s) => s.name.trim().toLowerCase());
    const nextDefaultName =
      COMMON_SUB_SUBJECTS.find((n) => !usedNames.includes(n.toLowerCase())) ||
      `Phân môn ${subSubjects.length + 1}`;

    const newSub: SubSubjectConfig = {
      id: `sub_${Date.now()}_${subSubjects.length + 1}`,
      name: nextDefaultName,
      totalScore: 2.0,
      multipleChoiceCount: Math.round(1.5 / safePtMC),
      multipleChoiceScore: 1.5,
      essayCount: 1,
      essayScore: 0.5,
    };

    const nextSubs = [...subSubjects, newSub];
    const newTopicForSub: TraditionalTopicInput = {
      id: `t_${Date.now()}`,
      subSubject: newSub.name,
      topicName: '',
      allocatedScore: newSub.totalScore,
      learningObjectives: '',
      units: [{ id: `u_${Date.now()}_1`, unitName: '' }],
    };
    const nextTopics = organizeTopicsForSubSubjects([...topics, newTopicForSub], nextSubs);

    setSubSubjects(nextSubs);
    setTopics(nextTopics);
    syncWithParent(enableSubSubjects, nextSubs, nextTopics);
  };

  // Xóa Phân môn
  const handleRemoveSubSubject = (subId: string) => {
    if (subSubjects.length <= 1) {
      setError('Cần có ít nhất 1 phân môn khi bật chế độ Phân môn.');
      return;
    }
    const targetSub = subSubjects.find((s) => s.id === subId);
    const nextSubs = subSubjects.filter((s) => s.id !== subId);
    const filteredTopics = targetSub
      ? topics.filter(
          (t) => (t.subSubject || '').trim().toLowerCase() !== targetSub.name.trim().toLowerCase()
        )
      : topics;
    const nextTopics = organizeTopicsForSubSubjects(
      filteredTopics.length > 0 ? filteredTopics : topics,
      nextSubs
    );

    setSubSubjects(nextSubs);
    setTopics(nextTopics);
    syncWithParent(enableSubSubjects, nextSubs, nextTopics);
  };

  // Cập nhật thông số của 1 Phân môn (đảm bảo Điểm TN + Điểm TL = Tổng điểm phân môn)
  const handleUpdateSubSubject = (
    subId: string,
    field: 'name' | 'totalScore' | 'multipleChoiceScore' | 'multipleChoiceCount' | 'essayScore' | 'essayCount',
    rawVal: any
  ) => {
    let oldName = '';
    let updatedSub: SubSubjectConfig | null = null;

    const nextSubs = subSubjects.map((sub) => {
      if (sub.id !== subId) return sub;
      oldName = sub.name;

      if (field === 'name') {
        updatedSub = { ...sub, name: String(rawVal) };
        return updatedSub;
      }

      if (field === 'totalScore') {
        const newTotal = Math.max(0, Number(rawVal) || 0);
        const curMC = Math.min(newTotal, sub.multipleChoiceScore);
        const newES = Number(Math.max(0, newTotal - curMC).toFixed(2));
        updatedSub = {
          ...sub,
          totalScore: newTotal,
          multipleChoiceScore: curMC,
          multipleChoiceCount: Math.round(curMC / safePtMC),
          essayScore: newES,
          essayCount: newES > 0 ? Math.max(1, sub.essayCount || 1) : 0,
        };
        return updatedSub;
      }

      if (field === 'multipleChoiceCount') {
        const newMCCount = Math.max(0, parseInt(String(rawVal), 10) || 0);
        const newMCScore = Number((newMCCount * safePtMC).toFixed(2));
        const newTotal = Math.max(sub.totalScore, newMCScore);
        const newESScore = Number(Math.max(0, newTotal - newMCScore).toFixed(2));
        updatedSub = {
          ...sub,
          totalScore: newTotal,
          multipleChoiceCount: newMCCount,
          multipleChoiceScore: newMCScore,
          essayScore: newESScore,
          essayCount: newESScore > 0 ? Math.max(1, sub.essayCount || 1) : 0,
        };
        return updatedSub;
      }

      if (field === 'multipleChoiceScore') {
        const newMCScore = Math.max(0, Number(rawVal) || 0);
        const newMCCount = Math.round(newMCScore / safePtMC);
        const newTotal = Math.max(sub.totalScore, newMCScore);
        const newESScore = Number(Math.max(0, newTotal - newMCScore).toFixed(2));
        updatedSub = {
          ...sub,
          totalScore: newTotal,
          multipleChoiceScore: newMCScore,
          multipleChoiceCount: newMCCount,
          essayScore: newESScore,
          essayCount: newESScore > 0 ? Math.max(1, sub.essayCount || 1) : 0,
        };
        return updatedSub;
      }

      if (field === 'essayScore') {
        const newESScore = Math.max(0, Number(rawVal) || 0);
        const newTotal = Number((sub.multipleChoiceScore + newESScore).toFixed(2));
        updatedSub = {
          ...sub,
          totalScore: newTotal,
          essayScore: newESScore,
          essayCount: newESScore > 0 ? Math.max(1, sub.essayCount || 1) : 0,
        };
        return updatedSub;
      }

      if (field === 'essayCount') {
        const newESCount = Math.max(0, parseInt(String(rawVal), 10) || 0);
        updatedSub = {
          ...sub,
          essayCount: newESCount,
        };
        return updatedSub;
      }

      return sub;
    });

    let nextTopics = topics;
    if (field === 'name' && oldName && updatedSub) {
      const newSubName = (updatedSub as SubSubjectConfig).name;
      nextTopics = topics.map((t) =>
        (t.subSubject || '').trim().toLowerCase() === oldName.trim().toLowerCase()
          ? { ...t, subSubject: newSubName }
          : t
      );
      setTopics(nextTopics);
    }

    setSubSubjects(nextSubs);
    syncWithParent(enableSubSubjects, nextSubs, nextTopics);
  };

  // Tự động cân bằng điểm các phân môn khớp 100% với cấu hình tổng thể môn học
  const handleAutoBalanceSubSubjects = () => {
    const balanced = balanceSubSubjectsToOverall(
      subSubjects,
      scoreConfig.totalScore,
      scoreConfig.multipleChoiceScore,
      scoreConfig.essayScore,
      safePtMC,
      scoreConfig.essayCount
    );
    // Cập nhật điểm chủ đề trong mỗi phân môn nếu phân môn chỉ có 1 chủ đề
    const nextTopics = topics.map((t) => {
      const matchedSub = balanced.find(
        (s) => s.name.trim().toLowerCase() === (t.subSubject || '').trim().toLowerCase()
      );
      if (!matchedSub) return t;
      const sameSubTopics = topics.filter(
        (x) => (x.subSubject || '').trim().toLowerCase() === matchedSub.name.trim().toLowerCase()
      );
      if (sameSubTopics.length === 1) {
        return { ...t, allocatedScore: matchedSub.totalScore };
      }
      return t;
    });

    setSubSubjects(balanced);
    setTopics(nextTopics);
    syncWithParent(enableSubSubjects, balanced, nextTopics);
  };

  const topicsTotalScore = Number(
    topics.reduce((sum, t) => sum + (Number(t.allocatedScore) || 0), 0).toFixed(2)
  );
  const isScoreMatched = Math.abs(topicsTotalScore - scoreConfig.totalScore) < 0.05;

  // Kiểm tra tổng điểm các phân môn so với cấu hình môn học ban đầu
  const subTotalScoreSum = Number(
    subSubjects.reduce((s, sub) => s + (Number(sub.totalScore) || 0), 0).toFixed(2)
  );
  const subMCScoreSum = Number(
    subSubjects.reduce((s, sub) => s + (Number(sub.multipleChoiceScore) || 0), 0).toFixed(2)
  );
  const subEssayScoreSum = Number(
    subSubjects.reduce((s, sub) => s + (Number(sub.essayScore) || 0), 0).toFixed(2)
  );
  const subMCCountSum = subSubjects.reduce(
    (s, sub) => s + (Number(sub.multipleChoiceCount) || 0),
    0
  );
  const subEssayCountSum = subSubjects.reduce((s, sub) => s + (Number(sub.essayCount) || 0), 0);

  const isSubTotalMatched = Math.abs(subTotalScoreSum - scoreConfig.totalScore) < 0.05;
  const isSubMCMatched = Math.abs(subMCScoreSum - scoreConfig.multipleChoiceScore) < 0.05;
  const isSubEssayMatched = Math.abs(subEssayScoreSum - scoreConfig.essayScore) < 0.05;
  const isAllSubConfigValid = isSubTotalMatched && isSubMCMatched && isSubEssayMatched;

  // 1. Thao tác với Chủ đề
  const handleAddTopic = (forSubSubject?: string) => {
    const defaultSub =
      forSubSubject || (enableSubSubjects && subSubjects[0] ? subSubjects[0].name : undefined);
    const newTopic: TraditionalTopicInput = {
      id: 't_' + Date.now(),
      subSubject: defaultSub,
      topicName: '',
      allocatedScore: 1.5,
      learningObjectives: '',
      units: [{ id: 'u_' + Date.now() + '_1', unitName: '' }],
    };

    let nextTopics = [...topics, newTopic];
    if (enableSubSubjects && subSubjects.length > 0) {
      nextTopics = organizeTopicsForSubSubjects(nextTopics, subSubjects);
    }
    setTopics(nextTopics);
    syncWithParent(enableSubSubjects, subSubjects, nextTopics);
  };

  const handleRemoveTopic = (id: string) => {
    if (topics.length <= 1) {
      setError('Đề kiểm tra cần ít nhất 1 chủ đề nội dung kiến thức.');
      return;
    }
    let nextTopics = topics.filter((t) => t.id !== id);
    if (enableSubSubjects && subSubjects.length > 0) {
      nextTopics = organizeTopicsForSubSubjects(nextTopics, subSubjects);
    }
    setTopics(nextTopics);
    syncWithParent(enableSubSubjects, subSubjects, nextTopics);
  };

  const handleUpdateTopicField = (
    id: string,
    field: 'topicName' | 'allocatedScore' | 'learningObjectives' | 'subSubject',
    val: any
  ) => {
    const nextTopics = topics.map((t) => {
      if (t.id !== id) return t;
      return { ...t, [field]: val };
    });
    setTopics(nextTopics);
    syncWithParent(enableSubSubjects, subSubjects, nextTopics);
  };

  // 2. Thao tác với Đơn vị kiến thức trong cùng 1 Chủ đề
  const handleAddUnit = (topicId: string) => {
    const nextTopics = topics.map((t) => {
      if (t.id !== topicId) return t;
      const currentUnits = t.units || [];
      const nextUnitId = `u_${Date.now()}_${currentUnits.length + 1}`;
      return {
        ...t,
        units: [...currentUnits, { id: nextUnitId, unitName: '' }],
      };
    });
    setTopics(nextTopics);
    syncWithParent(enableSubSubjects, subSubjects, nextTopics);
  };

  const handleRemoveUnit = (topicId: string, unitId: string) => {
    const nextTopics = topics.map((t) => {
      if (t.id !== topicId) return t;
      const currentUnits = t.units || [];
      if (currentUnits.length <= 1) {
        return {
          ...t,
          units: [{ id: currentUnits[0].id, unitName: '' }],
        };
      }
      return {
        ...t,
        units: currentUnits.filter((u) => u.id !== unitId),
      };
    });
    setTopics(nextTopics);
    syncWithParent(enableSubSubjects, subSubjects, nextTopics);
  };

  const handleUpdateUnitName = (topicId: string, unitId: string, unitName: string) => {
    const nextTopics = topics.map((t) => {
      if (t.id !== topicId) return t;
      return {
        ...t,
        units: (t.units || []).map((u) => (u.id === unitId ? { ...u, unitName } : u)),
      };
    });
    setTopics(nextTopics);
    syncWithParent(enableSubSubjects, subSubjects, nextTopics);
  };

  // Chuẩn hóa danh sách chủ đề trước khi tạo ma trận
  const getPreparedTopics = (): TraditionalTopicInput[] => {
    if (!enableSubSubjects) {
      return topics.filter((t) => (t.topicName || '').trim().length > 0);
    }
    const prepared: TraditionalTopicInput[] = [];
    let runningTopicNumber = 1;
    subSubjects.forEach((sub, sIdx) => {
      const subName = (sub.name || `Phân môn ${sIdx + 1}`).trim();
      const subTopics = topics.filter(
        (t) => (t.subSubject || '').trim().toLowerCase() === subName.toLowerCase()
      );
      if (subTopics.length > 0) {
        subTopics.forEach((t) => {
          const cleanName = (t.topicName || '').trim();
          const finalName =
            cleanName.length > 0 && !/^Chủ đề\s+\d+$/i.test(cleanName)
              ? cleanName
              : `Chủ đề ${runningTopicNumber}: ${subName}`;
          runningTopicNumber += 1;
          prepared.push({ ...t, subSubject: subName, topicName: finalName });
        });
      } else {
        const finalName = `Chủ đề ${runningTopicNumber}: ${subName}`;
        runningTopicNumber += 1;
        prepared.push({
          id: `t_auto_${sIdx + 1}`,
          subSubject: subName,
          topicName: finalName,
          allocatedScore: sub.totalScore,
          learningObjectives: '',
          units: [],
        });
      }
    });
    return prepared;
  };

  // 3. Tạo khung ma trận theo cấu hình
  const handleCreateBlankMatrix = () => {
    if (enableSubSubjects && !isAllSubConfigValid) {
      setError(
        `Khi bật Phân môn, tổng điểm các phân môn (${subTotalScoreSum}đ), tổng điểm TN (${subMCScoreSum}đ) và tổng điểm TL (${subEssayScoreSum}đ) phải bằng đúng cấu hình ban đầu của môn học (${scoreConfig.totalScore}đ: ${scoreConfig.multipleChoiceScore}đ TN + ${scoreConfig.essayScore}đ TL). Hãy bấm "Tự động cân bằng khớp cấu hình môn học".`
      );
      return;
    }

    const validTopics = getPreparedTopics();
    if (validTopics.length === 0) {
      setError('Vui lòng nhập tên cho ít nhất 1 Chủ đề / Nội dung kiến thức.');
      return;
    }

    const effectiveConfig: TraditionalScoreConfig = {
      ...scoreConfig,
      enableSubSubjects,
      subSubjects: enableSubSubjects ? subSubjects : undefined,
      configuredTopics: validTopics,
    };

    const rebalancedItems = rebalanceMatrixToScoreConfig(
      [],
      effectiveConfig,
      titleInfo.subject,
      titleInfo.grade
    );
    const syncedTopics = syncConfiguredTopicsFromMatrixItems(
      validTopics,
      rebalancedItems,
      scoreConfig.pointPerMC
    );

    const newDossier: FullTraditionalExamDossier = {
      titleInfo: {
        ...titleInfo,
        examFormat: `Kết hợp trắc nghiệm (${scoreConfig.multipleChoiceScore}đ) và tự luận (${scoreConfig.essayScore}đ)`,
      },
      scoreConfig: {
        ...effectiveConfig,
        configuredTopics: syncedTopics,
        textbookData: compactTextbookForStorage(textbookData) || textbookData,
      },
      items: rebalancedItems,
      examPaper: {
        title: titleInfo.examTitle,
        departmentHeader: titleInfo.departmentName,
        schoolHeader: titleInfo.schoolName,
        subjectTitle: `${titleInfo.subject.toUpperCase()} – LỚP ${titleInfo.grade}`,
        academicYear: titleInfo.academicYear || '2026 - 2027',
        durationMinutes: titleInfo.durationMinutes,
        multipleChoicePartTitle: `I. PHẦN TRẮC NGHIỆM (${scoreConfig.multipleChoiceScore.toLocaleString('vi-VN')} điểm, gồm ${calculatedMCCount} câu, mỗi câu ${scoreConfig.pointPerMC.toLocaleString('vi-VN')} điểm)`,
        multipleChoiceQuestions: [],
        essayPartTitle: `II. PHẦN TỰ LUẬN (${scoreConfig.essayScore.toLocaleString('vi-VN')} điểm, gồm ${scoreConfig.essayCount} câu)`,
        essayQuestions: [],
      },
    };

    onSuccess(newDossier);
  };

  // 4. AI tự động phân tích và điền đơn vị kiến thức chuẩn GDPT 2018 nếu để trống, phân bổ câu hỏi & điểm
  const handleAIGenerate = async (onlyMatrixAndSpec: boolean = true) => {
    if (enableSubSubjects && !isAllSubConfigValid) {
      setError(
        `Khi bật Phân môn, tổng điểm các phân môn (${subTotalScoreSum}đ), tổng điểm TN (${subMCScoreSum}đ) và tổng điểm TL (${subEssayScoreSum}đ) phải bằng đúng cấu hình ban đầu của môn học (${scoreConfig.totalScore}đ: ${scoreConfig.multipleChoiceScore}đ TN + ${scoreConfig.essayScore}đ TL). Hãy bấm "Tự động cân bằng khớp cấu hình môn học".`
      );
      return;
    }

    const validTopics = getPreparedTopics();
    if (validTopics.length === 0) {
      setError('Vui lòng nhập tên cho ít nhất 1 Chủ đề / Nội dung kiến thức.');
      return;
    }

    const ratioTotal =
      scoreConfig.ratioRecognition +
      scoreConfig.ratioComprehension +
      scoreConfig.ratioApplication +
      scoreConfig.ratioAdvancedApplication;

    if (ratioTotal !== 100) {
      setError(
        `Tổng tỉ lệ 4 mức độ trong Cấu hình ban đầu phải bằng 100% (Hiện tại là ${ratioTotal}%). Vui lòng điều chỉnh lại trong Cấu hình ban đầu.`
      );
      return;
    }

    if (!enableSubSubjects && !isScoreMatched) {
      setError(
        `Tổng điểm các chủ đề (${topicsTotalScore}đ) chưa bằng Tổng điểm đề (${scoreConfig.totalScore}đ). Hệ thống tuyệt đối không tự ý sửa số điểm chủ đề thầy/cô đã nhập — vui lòng điều chỉnh cho bằng nhau trước khi tạo.`
      );
      return;
    }

    setLoading(true);
    setLoadingStatus(
      onlyMatrixAndSpec
        ? 'AI đang phân tích GDPT 2018 & xây dựng Ma trận & Bản đặc tả...'
        : 'AI đang phân tích GDPT 2018 & tạo trọn gói Ma trận, Bản đặc tả & Đề thi...'
    );
    setError(null);

    try {
      const apiRes = await safeApiCall(
        '/api/generate-traditional-exam',
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            subject: titleInfo.subject,
            grade: titleInfo.grade,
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
            enableSubSubjects,
            subSubjects: enableSubSubjects ? subSubjects : undefined,
            configuredTopics: validTopics,
            onlyMatrixAndSpec,
            textbookData,
          }),
        },
        {
          onStatusUpdate: (msg) => setLoadingStatus(msg),
        }
      );

      if (!apiRes.ok || !apiRes.data) {
        throw new Error(
          apiRes.error ||
            'Có lỗi xảy ra khi tạo ma trận và đề kiểm tra bằng AI. Vui lòng bấm Thử lại.'
        );
      }

      const result = apiRes.data;

      if (result.data) {
        const mergedScoreConfig: TraditionalScoreConfig = {
          ...scoreConfig,
          ...(result.data.scoreConfig || {}),
          enableSubSubjects,
          subSubjects: enableSubSubjects ? subSubjects : undefined,
          configuredTopics: validTopics,
          totalScore: scoreConfig.totalScore,
          multipleChoiceScore: scoreConfig.multipleChoiceScore,
          multipleChoiceCount: calculatedMCCount,
          pointPerMC: scoreConfig.pointPerMC,
          essayScore: scoreConfig.essayScore,
          essayCount: scoreConfig.essayCount,
          ratioRecognition: scoreConfig.ratioRecognition,
          ratioComprehension: scoreConfig.ratioComprehension,
          ratioApplication: scoreConfig.ratioApplication,
          ratioAdvancedApplication: scoreConfig.ratioAdvancedApplication,
          textbookData: compactTextbookForStorage(textbookData) || textbookData,
        };
        const normalizedItems = normalizeAndSyncTraditionalMatrix(
          result.data.items || [],
          mergedScoreConfig,
          titleInfo.subject,
          titleInfo.grade
        );
        const syncedTopics = syncConfiguredTopicsFromMatrixItems(
          validTopics,
          normalizedItems,
          scoreConfig.pointPerMC
        );

        const fullDossier: FullTraditionalExamDossier = {
          ...result.data,
          items: normalizedItems,
          titleInfo: {
            ...titleInfo,
            ...(result.data.titleInfo || {}),
            departmentName: titleInfo.departmentName,
            schoolName: titleInfo.schoolName,
            examTitle: titleInfo.examTitle,
            subject: titleInfo.subject,
            grade: titleInfo.grade,
            durationMinutes: titleInfo.durationMinutes,
          },
          scoreConfig: {
            ...mergedScoreConfig,
            configuredTopics: syncedTopics,
          },
          examPaper: {
            ...(result.data.examPaper || {}),
            title: titleInfo.examTitle,
            departmentHeader: titleInfo.departmentName,
            schoolHeader: titleInfo.schoolName,
            subjectTitle: `${titleInfo.subject.toUpperCase()} – LỚP ${titleInfo.grade}`,
            durationMinutes: titleInfo.durationMinutes,
            academicYear: titleInfo.academicYear || '2026 - 2027',
          },
        };
        onSuccess(fullDossier);
      } else {
        throw new Error('Dữ liệu trả về từ máy chủ không hợp lệ.');
      }
    } catch (err: any) {
      console.error('Error generating traditional exam pack:', err);
      setError(err.message || 'Lỗi kết nối tới hệ thống AI. Vui lòng thử lại.');
    } finally {
      setLoading(false);
      setLoadingStatus('');
    }
  };

  const renderTopicCard = (t: TraditionalTopicInput, idx: number, subSubjectName?: string) => (
    <div
      key={t.id}
      className="p-4 rounded-xl border border-slate-200 bg-white shadow-2xs hover:border-emerald-300 transition-colors space-y-3"
    >
      {/* Topic Header: Name, Score, Add Sub-subject button & Delete */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-slate-100">
        <div className="flex items-center gap-2 flex-1">
          <span className="px-2.5 py-1 rounded-lg bg-emerald-100 text-emerald-900 font-extrabold text-xs shrink-0">
            Chủ đề {idx + 1}
          </span>
          {subSubjectName && (
            <span className="px-2 py-0.5 rounded bg-indigo-100 text-indigo-800 font-bold text-2xs shrink-0 border border-indigo-200">
              {subSubjectName}
            </span>
          )}
          <input
            type="text"
            value={t.topicName}
            onChange={(e) => handleUpdateTopicField(t.id, 'topicName', e.target.value)}
            placeholder={`Nhập tên Chủ đề / Mạch nội dung kiến thức ${idx + 1}${
              subSubjectName ? ` (${subSubjectName})` : ''
            }...`}
            className="w-full px-3 py-1.5 border border-slate-300 rounded-lg font-bold text-slate-900 focus:ring-2 focus:ring-emerald-500 bg-white text-xs"
          />
        </div>

        <div className="flex items-center flex-wrap gap-2 shrink-0 justify-end">
          <div className="flex items-center gap-1.5 bg-slate-50 px-2.5 py-1 rounded-lg border border-slate-200">
            <span className="text-2xs font-bold text-slate-600">Điểm chủ đề:</span>
            <input
              type="number"
              min="0"
              max="10"
              step="0.25"
              value={t.allocatedScore}
              onChange={(e) =>
                handleUpdateTopicField(t.id, 'allocatedScore', parseFloat(e.target.value) || 0)
              }
              className="w-16 px-1.5 py-0.5 border border-slate-300 rounded text-center font-extrabold text-emerald-800 bg-white focus:ring-2 focus:ring-emerald-500 text-xs"
            />
            <span className="font-bold text-slate-600">đ</span>
          </div>

          {/* Nút thêm phân môn ngay cạnh điểm của mỗi chủ đề theo yêu cầu người dùng */}
          <button
            type="button"
            onClick={() => {
              if (!enableSubSubjects) {
                handleToggleSubSubjects(true);
              } else {
                handleAddSubSubject();
              }
            }}
            className="inline-flex items-center gap-1 px-2.5 py-1 bg-indigo-50 hover:bg-indigo-100 text-indigo-700 border border-indigo-200 rounded-lg font-bold text-2xs transition-colors cursor-pointer"
            title="Thêm phân môn mới (Vật lí, Hóa học, Sinh học, Lịch sử, Địa lí...)"
          >
            <Plus className="w-3 h-3 text-indigo-600" />
            <span>+ Thêm phân môn</span>
          </button>

          <button
            type="button"
            onClick={() => handleRemoveTopic(t.id)}
            className="p-1.5 text-slate-400 hover:text-red-600 hover:bg-red-50 rounded-lg transition-colors cursor-pointer"
            title="Xóa toàn bộ chủ đề này"
          >
            <Trash2 className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Topic Knowledge Units Section */}
      <div className="pl-2 sm:pl-4 space-y-2">
        <div className="flex items-center justify-between">
          <span className="text-2xs font-bold uppercase tracking-wider text-slate-500 flex items-center gap-1.5">
            <Layers className="w-3.5 h-3.5 text-emerald-600" />
            <span>Các Đơn vị kiến thức thuộc Chủ đề {idx + 1}</span>
          </span>
          <span className="text-3xs text-slate-400 italic">
            (Để trống nếu muốn AI tự động điền chuẩn CT GDPT 2018)
          </span>
        </div>

        <div className="space-y-1.5">
          {(t.units || []).map((unit, uIdx) => (
            <div key={unit.id} className="flex items-center gap-2">
              <span className="w-10 text-center text-2xs font-extrabold text-slate-500 bg-slate-100 py-1 rounded border border-slate-200 shrink-0">
                {idx + 1}.{uIdx + 1}
              </span>
              <input
                type="text"
                value={unit.unitName}
                onChange={(e) => handleUpdateUnitName(t.id, unit.id, e.target.value)}
                placeholder={`Đơn vị kiến thức ${idx + 1}.${uIdx + 1} (Để trống -> AI tự động phân tích và điền chuẩn CT GDPT 2018)...`}
                className="flex-1 px-3 py-1.5 border border-slate-300 rounded-lg text-xs text-slate-800 bg-white focus:ring-2 focus:ring-emerald-500 placeholder:italic placeholder:text-slate-400 font-medium"
              />
              {(t.units || []).length > 1 && (
                <button
                  type="button"
                  onClick={() => handleRemoveUnit(t.id, unit.id)}
                  className="p-1.5 text-slate-400 hover:text-red-600 hover:bg-red-50 rounded-lg transition-colors cursor-pointer shrink-0"
                  title="Xóa đơn vị kiến thức này"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
          ))}
        </div>

        {/* Add Unit Button under this topic */}
        <div className="pt-1">
          <button
            type="button"
            onClick={() => handleAddUnit(t.id)}
            className="inline-flex items-center gap-1.5 px-3 py-1 bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border border-emerald-200 font-bold rounded-lg transition-colors cursor-pointer text-2xs"
          >
            <Plus className="w-3.5 h-3.5 text-emerald-600" />
            <span>+ Thêm đơn vị kiến thức cho Chủ đề {idx + 1}</span>
          </button>
        </div>

        {/* Optional Learning Objectives (Yêu cầu cần đạt) input for this topic */}
        <div className="pt-2 border-t border-slate-100 space-y-1">
          <div className="flex items-center justify-between">
            <label className="text-2xs font-bold text-slate-700 flex items-center gap-1.5">
              <BookOpen className="w-3.5 h-3.5 text-indigo-600" />
              <span>Yêu cầu cần đạt của Chủ đề {idx + 1}:</span>
            </label>
            <span className="text-3xs font-semibold text-indigo-600 bg-indigo-50 px-2 py-0.5 rounded border border-indigo-200">
              Không bắt buộc phải nhập
            </span>
          </div>
          <textarea
            rows={2}
            value={t.learningObjectives || ''}
            onChange={(e) => handleUpdateTopicField(t.id, 'learningObjectives', e.target.value)}
            placeholder="Nhập yêu cầu cần đạt cho chủ đề này (không bắt buộc). Nếu thầy/cô nhập tại đây, hệ thống sẽ tạo Ma trận & Bản đặc tả bám sát đúng nội dung thầy/cô đã nhập..."
            className="w-full px-3 py-1.5 border border-slate-300 rounded-lg text-xs text-slate-800 bg-slate-50/50 focus:bg-white focus:ring-2 focus:ring-emerald-500 placeholder:italic placeholder:text-slate-400 leading-relaxed"
          />
        </div>
      </div>
    </div>
  );

  return (
    <div className="bg-white rounded-2xl shadow-sm border-2 border-emerald-500 overflow-hidden text-xs text-slate-800 animate-in fade-in duration-200">
      {/* Datalist for Sub-subjects */}
      <datalist id="common-sub-subjects-list">
        {COMMON_SUB_SUBJECTS.map((s) => (
          <option key={s} value={s} />
        ))}
      </datalist>

      {/* Frame Header */}
      <div className="p-4 sm:p-5 bg-gradient-to-r from-emerald-700 via-teal-700 to-emerald-800 text-white flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-white/20 flex items-center justify-center shrink-0 shadow-inner">
            <Plus className="w-6 h-6 text-amber-300" />
          </div>
          <div>
            <div className="flex items-center gap-2 flex-wrap">
              <h3 className="text-base font-bold text-white tracking-wide">
                KHUNG TẠO MA TRẬN MỚI
              </h3>
              <span className="px-2 py-0.5 rounded-full text-2xs font-extrabold bg-amber-400 text-slate-900 uppercase">
                NHẬP CHỦ ĐỀ &amp; ĐƠN VỊ KIẾN THỨC
              </span>
            </div>
            <p className="text-xs text-emerald-100 mt-0.5">
              Hệ thống xây dựng Ma trận, Bản đặc tả &amp; Đề thi bám sát chính xác Cấu hình ban đầu ở trên.
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={onCancel}
          disabled={loading}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-white/15 hover:bg-white/25 text-white font-bold rounded-xl transition-colors cursor-pointer self-start sm:self-auto"
        >
          <ArrowLeft className="w-4 h-4" />
          <span>Quay lại ma trận đang xem</span>
        </button>
      </div>

      {/* Frame Body */}
      <div className="p-5 space-y-5">
        {/* Error Alert */}
        {error && (
          <div className="p-3.5 bg-red-50 border border-red-200 text-red-700 rounded-xl flex items-start justify-between gap-3 animate-in fade-in">
            <div className="flex items-start gap-2.5">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-red-600" />
              <div>
                <p className="font-bold text-xs">Thông báo kiểm tra cấu hình:</p>
                <p className="text-2xs mt-0.5 text-slate-700">{error}</p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setError(null)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-red-600 hover:bg-red-700 text-white text-xs font-bold rounded-lg shrink-0 cursor-pointer transition-colors shadow-2xs"
            >
              <span>Đóng</span>
            </button>
          </div>
        )}

        {/* Applied Initial Configuration Summary Card + Sub-Subject Toggle */}
        <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <Settings className="w-4 h-4 text-emerald-600 shrink-0" />
            <div>
              <span className="font-bold text-slate-800 text-xs">
                Cấu hình ban đầu đang áp dụng cho ma trận mới:
              </span>
              <div className="text-2xs text-slate-600 mt-0.5 flex flex-wrap gap-x-3 gap-y-1">
                <span>
                  Môn:{' '}
                  <strong className="text-slate-900">
                    {titleInfo.subject} (Lớp {titleInfo.grade})
                  </strong>
                </span>
                <span>
                  Tổng điểm: <strong className="text-slate-900">{scoreConfig.totalScore}đ</strong>
                </span>
                <span>
                  Trắc nghiệm:{' '}
                  <strong className="text-blue-700">
                    {scoreConfig.multipleChoiceScore}đ ({calculatedMCCount} câu, {scoreConfig.pointPerMC}đ/câu)
                  </strong>
                </span>
                <span>
                  Tự luận:{' '}
                  <strong className="text-amber-700">
                    {scoreConfig.essayScore}đ ({scoreConfig.essayCount} câu)
                  </strong>
                </span>
                <span>
                  Mức độ:{' '}
                  <strong className="text-emerald-800">
                    {scoreConfig.ratioRecognition}% NB - {scoreConfig.ratioComprehension}% TH - {scoreConfig.ratioApplication}% VD - {scoreConfig.ratioAdvancedApplication}% VDC
                  </strong>
                </span>
              </div>
            </div>
          </div>

          {/* Nút Bật/Tắt Phân môn */}
          <div className="flex items-center gap-2.5 bg-indigo-50/90 px-3.5 py-2 rounded-xl border border-indigo-200">
            <Layers className="w-4 h-4 text-indigo-600" />
            <span className="font-bold text-indigo-950 text-xs">Chế độ Phân môn (Vật lí, Hóa, Sinh, Sử, Địa...):</span>
            <button
              type="button"
              onClick={() => handleToggleSubSubjects(!enableSubSubjects)}
              className={`relative inline-flex h-6 w-11 items-center rounded-full transition-colors cursor-pointer ${
                enableSubSubjects ? 'bg-indigo-600' : 'bg-slate-300'
              }`}
            >
              <span
                className={`inline-block h-4 w-4 transform rounded-full bg-white transition-transform ${
                  enableSubSubjects ? 'translate-x-6' : 'translate-x-1'
                }`}
              />
            </button>
            <span
              className={`text-2xs font-extrabold uppercase px-2 py-0.5 rounded ${
                enableSubSubjects
                  ? 'bg-indigo-600 text-white'
                  : 'bg-slate-200 text-slate-700'
              }`}
            >
              {enableSubSubjects ? 'ĐANG BẬT' : 'ĐANG TẮT'}
            </span>
          </div>
        </div>

        {/* Guidance Note */}
        <div className="p-3.5 bg-emerald-50/70 border border-emerald-200 rounded-xl flex items-start gap-2.5 text-emerald-950">
          <HelpCircle className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
          <div className="text-2xs leading-relaxed">
            <strong className="text-emerald-900">Quy tắc nhập nội dung &amp; phân môn chuẩn CT GDPT 2018:</strong>
            <p className="mt-0.5">
              - Khi bật <strong>Chế độ Phân môn</strong>, thầy/cô chọn tên phân môn (Vật lí, Hóa học, Sinh học, Lịch sử, Địa lí...), cài đặt tổng điểm phân môn, số câu/điểm TN và số câu/điểm TL riêng cho từng phân môn. Hệ thống cam kết <strong>giữ nguyên tuyệt đối tổng điểm, số câu TN, số câu TL của từng phân môn và cấu trúc mức độ nhận thức</strong> trên cả Bảng Ma Trận và Bản Đặc Tả.
            </p>
          </div>
        </div>

        {/* Tùy chọn tải dữ liệu Sách giáo khoa tham khảo */}
        <TextbookReferenceUpload
          value={textbookData}
          onChange={setTextbookData}
          subject={titleInfo.subject}
          grade={titleInfo.grade}
        />

        {/* KHI BẬT CHẾ ĐỘ PHÂN MÔN */}
        {enableSubSubjects ? (
          <div className="space-y-5">
            {/* Thanh trạng thái kiểm tra tổng điểm các Phân môn so với Tổng thể môn học */}
            <div
              className={`p-3.5 rounded-xl border flex flex-wrap items-center justify-between gap-3 ${
                isAllSubConfigValid
                  ? 'bg-emerald-50 border-emerald-300 text-emerald-950'
                  : 'bg-amber-50 border-amber-300 text-amber-950'
              }`}
            >
              <div className="flex items-start gap-2.5">
                {isAllSubConfigValid ? (
                  <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0 mt-0.5" />
                ) : (
                  <AlertTriangle className="w-5 h-5 text-amber-600 shrink-0 mt-0.5" />
                )}
                <div className="space-y-1">
                  <div className="font-bold text-xs">
                    Đối chiếu tổng các Phân môn ({subSubjects.length} phân môn) với Cấu hình môn học ban đầu:
                  </div>
                  <div className="flex flex-wrap gap-3 text-2xs font-semibold">
                    <span className={isSubTotalMatched ? 'text-emerald-800' : 'text-red-700 font-bold'}>
                      • Tổng điểm phân môn: {subTotalScoreSum}đ / {scoreConfig.totalScore}đ{' '}
                      {isSubTotalMatched ? '(✓ Khớp)' : '(Chưa khớp)'}
                    </span>
                    <span className={isSubMCMatched ? 'text-blue-800' : 'text-red-700 font-bold'}>
                      • Tổng TN các phân môn: {subMCScoreSum}đ ({subMCCountSum} câu) / {scoreConfig.multipleChoiceScore}đ ({calculatedMCCount} câu){' '}
                      {isSubMCMatched ? '(✓ Khớp)' : '(Chưa khớp)'}
                    </span>
                    <span className={isSubEssayMatched ? 'text-amber-800' : 'text-red-700 font-bold'}>
                      • Tổng TL các phân môn: {subEssayScoreSum}đ ({subEssayCountSum} câu) / {scoreConfig.essayScore}đ ({scoreConfig.essayCount} câu){' '}
                      {isSubEssayMatched ? '(✓ Khớp)' : '(Chưa khớp)'}
                    </span>
                  </div>
                </div>
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={handleAutoBalanceSubSubjects}
                  className="px-3 py-1.5 bg-indigo-600 hover:bg-indigo-700 text-white font-bold rounded-lg text-2xs shadow-2xs transition-colors cursor-pointer"
                >
                  ⚖️ Tự động cân bằng khớp cấu hình môn học
                </button>
                <button
                  type="button"
                  onClick={handleAddSubSubject}
                  className="inline-flex items-center gap-1 px-3 py-1.5 bg-white hover:bg-indigo-50 text-indigo-700 border border-indigo-300 font-bold rounded-lg text-2xs transition-colors cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>+ Thêm phân môn</span>
                </button>
              </div>
            </div>

            {/* Danh sách từng Phân môn và các Chủ đề bên trong */}
            {(() => {
              let runningTopicIdx = 0;
              return subSubjects.map((sub, sIdx) => {
                const subTopics = topics.filter(
                  (t) => (t.subSubject || '').trim().toLowerCase() === (sub.name || '').trim().toLowerCase()
                );
                const subTopicsScoreSum = Number(
                  subTopics.reduce((acc, t) => acc + (Number(t.allocatedScore) || 0), 0).toFixed(2)
                );
                const isSubTopicsMatched = Math.abs(subTopicsScoreSum - sub.totalScore) < 0.05;

                return (
                  <div
                    key={sub.id}
                    className="rounded-2xl border-2 border-indigo-200 bg-indigo-50/20 overflow-hidden shadow-xs"
                  >
                    {/* Sub-subject Config Header */}
                    <div className="p-4 bg-gradient-to-r from-indigo-50 via-blue-50 to-indigo-50 border-b border-indigo-200 space-y-3">
                      <div className="flex flex-wrap items-center justify-between gap-3">
                        <div className="flex items-center gap-2 flex-1 min-w-[260px]">
                          <span className="px-2.5 py-1 rounded-lg bg-indigo-700 text-white font-black text-xs shrink-0">
                            PHÂN MÔN {sIdx + 1}
                          </span>
                          <input
                            type="text"
                            list="common-sub-subjects-list"
                            value={sub.name}
                            onChange={(e) => handleUpdateSubSubject(sub.id, 'name', e.target.value)}
                            placeholder="Chọn hoặc nhập tên phân môn (Vật lí, Hóa học, Sinh học, Lịch sử, Địa lí...)"
                            className="flex-1 px-3 py-1.5 bg-white border border-indigo-300 rounded-lg font-extrabold text-indigo-950 focus:ring-2 focus:ring-indigo-500 text-xs"
                          />
                          <select
                            value={COMMON_SUB_SUBJECTS.includes(sub.name) ? sub.name : ''}
                            onChange={(e) => {
                              if (e.target.value) {
                                handleUpdateSubSubject(sub.id, 'name', e.target.value);
                              }
                            }}
                            className="px-2 py-1.5 bg-white border border-indigo-300 rounded-lg text-2xs font-bold text-indigo-700 cursor-pointer"
                          >
                            <option value="">Chọn nhanh phân môn</option>
                            {COMMON_SUB_SUBJECTS.map((name) => (
                              <option key={name} value={name}>
                                {name}
                              </option>
                            ))}
                          </select>
                        </div>

                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            onClick={handleAddSubSubject}
                            className="inline-flex items-center gap-1 px-2.5 py-1 bg-indigo-600 hover:bg-indigo-700 text-white font-bold rounded-lg text-2xs transition-colors cursor-pointer"
                          >
                            <Plus className="w-3 h-3" />
                            <span>+ Thêm phân môn</span>
                          </button>
                          {subSubjects.length > 1 && (
                            <button
                              type="button"
                              onClick={() => handleRemoveSubSubject(sub.id)}
                              className="p-1.5 text-slate-500 hover:text-red-600 hover:bg-red-50 rounded-lg transition-colors cursor-pointer"
                              title="Xóa phân môn này"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          )}
                        </div>
                      </div>

                      {/* Sub-subject Score & Question Counts Grid */}
                      <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5 pt-1">
                        <div className="bg-white p-2 rounded-lg border border-indigo-200">
                          <label className="text-[10px] font-bold text-indigo-900 block mb-0.5">
                            Tổng điểm {sub.name || `Phân môn ${sIdx + 1}`}:
                          </label>
                          <div className="flex items-center gap-1">
                            <input
                              type="number"
                              step="0.25"
                              min="0"
                              max="10"
                              value={sub.totalScore}
                              onChange={(e) =>
                                handleUpdateSubSubject(
                                  sub.id,
                                  'totalScore',
                                  parseFloat(e.target.value) || 0
                                )
                              }
                              className="w-full px-2 py-1 border border-indigo-300 rounded font-black text-center text-indigo-900 bg-indigo-50/40"
                            />
                            <span className="font-bold text-slate-600">đ</span>
                          </div>
                        </div>

                        <div className="bg-white p-2 rounded-lg border border-blue-200">
                          <label className="text-[10px] font-bold text-blue-800 block mb-0.5">
                            Số câu Trắc nghiệm:
                          </label>
                          <div className="flex items-center gap-1">
                            <input
                              type="number"
                              min="0"
                              step="1"
                              value={sub.multipleChoiceCount}
                              onChange={(e) =>
                                handleUpdateSubSubject(
                                  sub.id,
                                  'multipleChoiceCount',
                                  parseInt(e.target.value, 10) || 0
                                )
                              }
                              className="w-full px-2 py-1 border border-blue-300 rounded font-black text-center text-blue-700"
                            />
                            <span className="text-2xs font-bold text-slate-500">câu</span>
                          </div>
                        </div>

                        <div className="bg-white p-2 rounded-lg border border-blue-200">
                          <label className="text-[10px] font-bold text-blue-800 block mb-0.5">
                            Điểm Trắc nghiệm:
                          </label>
                          <div className="flex items-center gap-1">
                            <input
                              type="number"
                              step="0.25"
                              min="0"
                              value={sub.multipleChoiceScore}
                              onChange={(e) =>
                                handleUpdateSubSubject(
                                  sub.id,
                                  'multipleChoiceScore',
                                  parseFloat(e.target.value) || 0
                                )
                              }
                              className="w-full px-2 py-1 border border-blue-300 rounded font-black text-center text-blue-700"
                            />
                            <span className="font-bold text-slate-500">đ</span>
                          </div>
                        </div>

                        <div className="bg-white p-2 rounded-lg border border-amber-200">
                          <label className="text-[10px] font-bold text-amber-800 block mb-0.5">
                            Số câu Tự luận:
                          </label>
                          <div className="flex items-center gap-1">
                            <input
                              type="number"
                              min="0"
                              step="1"
                              value={sub.essayCount}
                              onChange={(e) =>
                                handleUpdateSubSubject(
                                  sub.id,
                                  'essayCount',
                                  parseInt(e.target.value, 10) || 0
                                )
                              }
                              className="w-full px-2 py-1 border border-amber-300 rounded font-black text-center text-amber-700"
                            />
                            <span className="text-2xs font-bold text-slate-500">câu</span>
                          </div>
                        </div>

                        <div className="bg-white p-2 rounded-lg border border-amber-200">
                          <label className="text-[10px] font-bold text-amber-800 block mb-0.5">
                            Điểm Tự luận (= Tổng - TN):
                          </label>
                          <div className="flex items-center gap-1">
                            <input
                              type="number"
                              step="0.25"
                              min="0"
                              value={sub.essayScore}
                              onChange={(e) =>
                                handleUpdateSubSubject(
                                  sub.id,
                                  'essayScore',
                                  parseFloat(e.target.value) || 0
                                )
                              }
                              className="w-full px-2 py-1 border border-amber-300 rounded font-black text-center text-amber-700"
                            />
                            <span className="font-bold text-slate-500">đ</span>
                          </div>
                        </div>
                      </div>
                    </div>

                    {/* Topics inside this Sub-subject */}
                    <div className="p-4 space-y-3">
                      {subTopics.map((t) => {
                        const displayIdx = runningTopicIdx++;
                        return renderTopicCard(t, displayIdx, sub.name);
                      })}

                    <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => handleAddTopic(sub.name)}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white font-bold rounded-xl text-xs transition-colors cursor-pointer"
                        >
                          <Plus className="w-3.5 h-3.5" />
                          <span>+ Thêm chủ đề cho phân môn {sub.name}</span>
                        </button>
                        <button
                          type="button"
                          onClick={handleAddSubSubject}
                          className="inline-flex items-center gap-1 px-3 py-1.5 bg-indigo-50 hover:bg-indigo-100 text-indigo-700 border border-indigo-200 font-bold rounded-xl text-xs transition-colors cursor-pointer"
                        >
                          <Plus className="w-3.5 h-3.5" />
                          <span>+ Thêm phân môn mới</span>
                        </button>
                      </div>

                      <div
                        className={`px-3 py-1 rounded-lg text-2xs font-extrabold border ${
                          isSubTopicsMatched
                            ? 'bg-emerald-100 text-emerald-900 border-emerald-300'
                            : 'bg-amber-100 text-amber-900 border-amber-300'
                        }`}
                      >
                        Tổng điểm chủ đề {sub.name}: {subTopicsScoreSum}đ / {sub.totalScore}đ
                      </div>
                    </div>
                  </div>
                </div>
              );
              });
            })()}
          </div>
        ) : (
          /* KHI TẮT CHẾ ĐỘ PHÂN MÔN (MẶC ĐỊNH) */
          <div className="space-y-4">
            {topics.map((t, idx) => renderTopicCard(t, idx))}

            {/* Add Topic Button and Score Summary Bar */}
            <div className="p-3.5 bg-slate-50 border border-slate-200 rounded-xl flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => handleAddTopic()}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-emerald-600 hover:bg-emerald-700 text-white font-bold rounded-xl transition-colors cursor-pointer text-xs shadow-2xs"
                >
                  <Plus className="w-4 h-4" />
                  <span>+ Thêm Chủ Đề Mới</span>
                </button>
                <button
                  type="button"
                  onClick={() => handleToggleSubSubjects(true)}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-indigo-50 hover:bg-indigo-100 text-indigo-700 border border-indigo-200 font-bold rounded-xl transition-colors cursor-pointer text-xs"
                >
                  <Layers className="w-4 h-4 text-indigo-600" />
                  <span>+ Bật &amp; Thêm Phân Môn (Vật lí, Hóa, Sinh, Sử, Địa...)</span>
                </button>
              </div>

              <div className="flex items-center gap-2">
                <span className="text-2xs font-bold text-slate-600">
                  Tổng điểm các chủ đề:
                </span>
                <span
                  className={`px-3 py-1 rounded-lg text-xs font-extrabold border ${
                    isScoreMatched
                      ? 'bg-emerald-100 text-emerald-900 border-emerald-300'
                      : 'bg-amber-100 text-amber-900 border-amber-300'
                  }`}
                >
                  {topicsTotalScore.toLocaleString('vi-VN')} / {scoreConfig.totalScore.toLocaleString('vi-VN')} điểm
                  {isScoreMatched
                    ? ' (✓ Khớp chuẩn 100%)'
                    : ` (Chênh lệch: ${(topicsTotalScore - scoreConfig.totalScore).toFixed(2)}đ)`}
                </span>
              </div>
            </div>
          </div>
        )}

        {/* Submit Actions */}
        <div className="pt-3 flex flex-col sm:flex-row items-center justify-between gap-3 border-t border-slate-200">
          <button
            type="button"
            onClick={onCancel}
            disabled={loading}
            className="w-full sm:w-auto px-4 py-2.5 text-slate-700 bg-slate-100 hover:bg-slate-200 font-bold rounded-xl transition-colors cursor-pointer text-center"
          >
            Hủy / Quay lại
          </button>

          <div className="flex flex-wrap items-center gap-2.5 w-full sm:w-auto justify-end">
            <button
              type="button"
              onClick={handleCreateBlankMatrix}
              disabled={loading}
              className="px-3.5 py-2.5 bg-white hover:bg-slate-50 text-slate-700 border border-slate-300 font-semibold rounded-xl transition-colors cursor-pointer shadow-2xs text-xs"
              title="Tạo khung ma trận chuẩn theo cấu hình trên"
            >
              Lập Ma Trận Nhanh (Chuẩn Cấu Hình)
            </button>

            <button
              type="button"
              onClick={() => handleAIGenerate(true)}
              disabled={loading}
              className="inline-flex items-center justify-center gap-2 px-6 py-2.5 bg-gradient-to-r from-emerald-600 via-teal-600 to-emerald-700 hover:from-emerald-700 hover:to-teal-800 text-white font-black rounded-xl shadow-md hover:shadow-lg transition-all cursor-pointer text-xs disabled:opacity-50 ring-2 ring-emerald-400/40"
              title="Bước 1: AI tự động phân tích GDPT 2018 và xây dựng Ma trận & Bản đặc tả"
            >
              {loading ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin text-amber-300" />
                  <span>{loadingStatus || 'Đang tạo Ma trận & Bản đặc tả...'}</span>
                </>
              ) : (
                <>
                  <Sparkles className="w-4 h-4 text-amber-300" />
                  <span>✨ Tạo Ma Trận &amp; Bản Đặc Tả</span>
                </>
              )}
            </button>

            <button
              type="button"
              onClick={() => handleAIGenerate(false)}
              disabled={loading}
              className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2.5 bg-slate-100 hover:bg-slate-200 text-slate-800 border border-slate-300 font-bold rounded-xl transition-colors cursor-pointer text-xs disabled:opacity-50"
              title="Tạo trọn gói cả Ma trận, Bản đặc tả, Đề thi và Hướng dẫn chấm trong 1 lần"
            >
              <span>Tạo Trọn Gói (Cả Đề &amp; HDC)</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
