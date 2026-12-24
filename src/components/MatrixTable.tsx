import React, { useState, useEffect, useRef } from 'react';
import { FullExamPlan, MatrixUnitItem } from '../types';
import {
  calculateTotals,
  distributeQuestionsForUnits,
  generateAlternativeMatrix,
  checkMatrixDiscrepancy,
  MatrixDiscrepancyResult,
} from '../utils/calculations';
import { generateGDPTObjectives, parseUserCustomObjectives } from '../utils/gdpt2018';
import {
  Edit2,
  Trash2,
  PlusCircle,
  Copy,
  Check,
  X,
  Plus,
  ListPlus,
  AlertTriangle,
  Sparkles,
  CheckCircle2,
  Save,
  TableProperties,
  FilePlus2,
  RotateCcw,
  Layers,
} from 'lucide-react';
import { COMMON_SUB_SUBJECTS } from '../utils/examPresets';

interface MatrixTableProps {
  plan: FullExamPlan;
  onUpdatePlan: (updated: FullExamPlan) => void;
  onEditUnit: (item: MatrixUnitItem, initialTab?: 'matrix' | 'spec') => void;
  onAddUnit: () => void;
  onResetToBlank?: () => void;
  resetKey?: number;
  hasManualEdits?: boolean;
  onClearManualEdits?: () => void;
}

interface UnitRowInput {
  name: string;
  score: string | number;
}

export const MatrixTable: React.FC<MatrixTableProps> = ({
  plan,
  onUpdatePlan,
  onEditUnit,
  onAddUnit,
  onResetToBlank,
  resetKey,
  hasManualEdits,
  onClearManualEdits,
}) => {
  const totals = calculateTotals(plan);
  const topicInputRef = useRef<HTMLInputElement>(null);

  // Staged units list - preserves already saved topics & units
  const [stagedItems, setStagedItems] = useState<MatrixUnitItem[]>(() => {
    return Array.isArray(plan.items) ? [...plan.items] : [];
  });

  // Handle external reset to blank
  useEffect(() => {
    if (resetKey !== undefined && resetKey > 0) {
      setStagedItems([]);
      setNewTopicName('');
      setUnitRows([{ name: '', score: '' }]);
      setBulkText('');
      setShowAddTopicForm(true);
      showNotification('Đã làm mới đề thi! Sẵn sàng tạo ma trận đề kiểm tra mới.', 'info');
    }
  }, [resetKey]);

  // Keep stagedItems synchronized when plan.items changes from external actions
  useEffect(() => {
    if (plan.items) {
      setStagedItems([...plan.items]);
      if (plan.items.length === 0) {
        setShowAddTopicForm(true);
        setNewTopicName('');
        setUnitRows([{ name: '', score: '' }]);
        setBulkText('');
      }
    }
  }, [plan.items]);

  // Form visibility: open by default if no items exist yet
  const [showAddTopicForm, setShowAddTopicForm] = useState(plan.items.length === 0);

  // Current topic inputs (Left Column: Topic, Right Column: Units)
  const [newSubSubject, setNewSubSubject] = useState<string>(
    plan.scoreSettings.subSubjects?.[0]?.name || ''
  );
  const [newTopicName, setNewTopicName] = useState('');
  const [newTopicObjectives, setNewTopicObjectives] = useState('');
  const [unitRows, setUnitRows] = useState<UnitRowInput[]>([
    { name: '', score: '' },
  ]);

  useEffect(() => {
    if (
      plan.scoreSettings.enableSubSubjects &&
      plan.scoreSettings.subSubjects?.length &&
      !newSubSubject
    ) {
      setNewSubSubject(plan.scoreSettings.subSubjects[0].name);
    }
  }, [plan.scoreSettings.enableSubSubjects, plan.scoreSettings.subSubjects]);

  const handleQuickAddSubSubject = () => {
    const subs = plan.scoreSettings.subSubjects || [];
    const presetCandidate =
      COMMON_SUB_SUBJECTS.find(
        (p) => !subs.some((s) => s.name.trim().toLowerCase() === p.toLowerCase())
      ) || `Phân môn ${subs.length + 1}`;
    const ptMC = plan.scoreSettings.pointPerMC || 0.25;
    const nextSubs = [
      ...subs,
      {
        id: `sub_${Date.now()}_${Math.random().toString(36).slice(2, 5)}`,
        name: presetCandidate,
        totalScore: 2.0,
        multipleChoiceCount: Math.round(1.5 / ptMC),
        multipleChoiceScore: 1.5,
        essayCount: 1,
        essayScore: 0.5,
      },
    ];
    onUpdatePlan({
      ...plan,
      scoreSettings: {
        ...plan.scoreSettings,
        enableSubSubjects: true,
        subSubjects: nextSubs,
      },
    });
    setNewSubSubject(presetCandidate);
    showNotification(`Đã thêm phân môn "${presetCandidate}".`, 'info');
  };
  const [inputMode, setInputMode] = useState<'list' | 'bulk'>('list');
  const [bulkText, setBulkText] = useState('');
  const [statusMsg, setStatusMsg] = useState<{ text: string; type: 'success' | 'warning' | 'info' } | null>(null);
  const [showConfirmScoreModal, setShowConfirmScoreModal] = useState(false);
  const [showNewMatrixConfirm, setShowNewMatrixConfirm] = useState(false);

  // Inline edit state for topics and units in staged table
  const [editingTopicName, setEditingTopicName] = useState<{
    originalName: string;
    draftName: string;
  } | null>(null);
  const [editingUnitId, setEditingUnitId] = useState<{
    id: string;
    draftName: string;
  } | null>(null);
  const [quickAddTopic, setQuickAddTopic] = useState<string | null>(null);
  const [quickAddName, setQuickAddName] = useState('');
  const [quickAddScore, setQuickAddScore] = useState<number | string>(1.0);

  // Active question formats based on scoreSettings and actual items in the matrix
  const hasMCQuestions = plan.items.some(
    (it) => (it.multipleChoice?.recognition || 0) + (it.multipleChoice?.comprehension || 0) + (it.multipleChoice?.application || 0) > 0
  );
  const hasTFQuestions = plan.items.some(
    (it) => (it.trueFalse?.recognition || 0) + (it.trueFalse?.comprehension || 0) + (it.trueFalse?.application || 0) > 0
  );
  const hasSAQuestions = plan.items.some(
    (it) => (it.shortAnswer?.recognition || 0) + (it.shortAnswer?.comprehension || 0) + (it.shortAnswer?.application || 0) > 0
  );
  const hasESQuestions = plan.items.some(
    (it) => (it.essay?.recognition || 0) + (it.essay?.comprehension || 0) + (it.essay?.application || 0) > 0
  );

  const showMC = plan.scoreSettings.multipleChoiceScore > 0 || hasMCQuestions;
  const showTF = plan.scoreSettings.trueFalseScore > 0 || hasTFQuestions;
  const showSA = plan.scoreSettings.shortAnswerScore > 0 || hasSAQuestions;
  const showES = plan.scoreSettings.essayScore > 0 || hasESQuestions;

  // Active cognitive levels based on ratios
  const showRec = (plan.scoreSettings.ratioRecognition ?? 40) > 0;
  const showComp = (plan.scoreSettings.ratioComprehension ?? 30) > 0;
  const showApp = (plan.scoreSettings.ratioApplication ?? 30) > 0;

  const activeLevels: Array<'recognition' | 'comprehension' | 'application'> = [];
  if (showRec) activeLevels.push('recognition');
  if (showComp) activeLevels.push('comprehension');
  if (showApp) activeLevels.push('application');
  if (activeLevels.length === 0) {
    activeLevels.push('recognition', 'comprehension', 'application');
  }

  interface ActiveFormat {
    key: 'multipleChoice' | 'trueFalse' | 'shortAnswer' | 'essay';
    label: string;
    isTNKQ: boolean;
    score: number;
    bgHeader: string;
    bgSubHeader: string;
    bgCell: string;
    textColor: string;
  }

  const activeFormats: ActiveFormat[] = [];
  if (showMC) {
    activeFormats.push({
      key: 'multipleChoice',
      label: 'Nhiều lựa chọn',
      isTNKQ: true,
      score: totals.pointsByFormat.multipleChoice,
      bgHeader: 'bg-blue-50/60',
      bgSubHeader: 'bg-blue-50/40',
      bgCell: 'bg-blue-50/20',
      textColor: 'text-blue-900',
    });
  }
  if (showTF) {
    activeFormats.push({
      key: 'trueFalse',
      label: '“Đúng – Sai”²',
      isTNKQ: true,
      score: totals.pointsByFormat.trueFalse,
      bgHeader: 'bg-indigo-50/60',
      bgSubHeader: 'bg-indigo-50/40',
      bgCell: 'bg-indigo-50/20',
      textColor: 'text-indigo-900',
    });
  }
  if (showSA) {
    activeFormats.push({
      key: 'shortAnswer',
      label: 'Trả lời ngắn³',
      isTNKQ: true,
      score: totals.pointsByFormat.shortAnswer,
      bgHeader: 'bg-purple-50/60',
      bgSubHeader: 'bg-purple-50/40',
      bgCell: 'bg-purple-50/20',
      textColor: 'text-purple-900',
    });
  }
  if (showES) {
    activeFormats.push({
      key: 'essay',
      label: 'Tự luận',
      isTNKQ: false,
      score: totals.pointsByFormat.essay,
      bgHeader: 'bg-emerald-50/60',
      bgSubHeader: 'bg-emerald-50/40',
      bgCell: 'bg-emerald-50/20',
      textColor: 'text-emerald-900',
    });
  }

  const activeTNKQ = activeFormats.filter((f) => f.isTNKQ);
  const activeEssay = activeFormats.filter((f) => !f.isTNKQ);

  const tnkqColSpan = activeTNKQ.length * activeLevels.length;
  const essayColSpan = activeEssay.length * activeLevels.length;
  const totalEvalColSpan = Math.max(1, tnkqColSpan + essayColSpan);

  // Target total score
  const targetTotalScore = plan.scoreSettings.totalScore || 10.0;

  // Staged score (sum of all items already saved in the table)
  const stagedScore = Number(stagedItems.reduce((acc, it) => acc + (it.allocatedScore || 0), 0).toFixed(2));

  // Current form inputs score
  const currentFormScore = unitRows.reduce((acc, row) => {
    const val = typeof row.score === 'number' ? row.score : parseFloat(row.score) || 0;
    return acc + val;
  }, 0);

  const hasDraftInputs = Boolean(
    newTopicName.trim() && unitRows.some((r) => r.name.trim() || r.score !== '')
  );

  const totalCalculatedScore = hasDraftInputs
    ? Number((stagedScore + currentFormScore).toFixed(2))
    : stagedScore;

  const scoreDiff = Number((targetTotalScore - stagedScore).toFixed(2));
  const isScoreExact = Math.abs(scoreDiff) < 0.01 && stagedScore > 0;
  const isScoreUnder = scoreDiff > 0.01 && stagedScore > 0;
  const isScoreOver = scoreDiff < -0.01;

  const showNotification = (text: string, type: 'success' | 'warning' | 'info' = 'success') => {
    setStatusMsg({ text, type });
    setTimeout(() => setStatusMsg(null), 4000);
  };

  // Handlers for dynamic unit rows in form
  const handleUnitChange = (index: number, field: 'name' | 'score', value: any) => {
    setUnitRows((prev) => {
      const next = [...prev];
      next[index] = { ...next[index], [field]: value };
      return next;
    });
  };

  const handleAddUnitRow = (index?: number) => {
    setUnitRows((prev) => {
      if (typeof index === 'number') {
        const next = [...prev];
        next.splice(index + 1, 0, { name: '', score: '' });
        return next;
      }
      return [...prev, { name: '', score: '' }];
    });
  };

  const handleRemoveUnitRow = (index: number) => {
    if (unitRows.length <= 1) return;
    setUnitRows((prev) => prev.filter((_, i) => i !== index));
  };

  // LƯU CHỦ ĐỀ VÀO BẢNG
  const handleSaveTopicToTable = (): MatrixUnitItem[] | null => {
    const topic = newTopicName.trim();

    if (!topic) {
      showNotification('Vui lòng nhập Tên chủ đề ở cột bên trái trước khi bấm Lưu.', 'warning');
      topicInputRef.current?.focus();
      return null;
    }

    let validRows: UnitRowInput[] = [];
    if (inputMode === 'bulk') {
      const lines = bulkText
        .split('\n')
        .map((s) => s.trim())
        .filter(Boolean);
      const equalScore = lines.length > 0 ? Number((targetTotalScore / lines.length).toFixed(2)) : 0;
      validRows = lines.map((line) => ({ name: line, score: equalScore }));
    } else {
      validRows = unitRows.filter((r) => r.name.trim() !== '');
    }

    if (validRows.length === 0) {
      validRows = [{ name: 'Nội dung kiến thức mới', score: 1.0 }];
    }

    const now = Date.now();
    const userTopicObjRaw = newTopicObjectives.trim();
    const newItems: MatrixUnitItem[] = validRows.map((row, idx) => {
      const unitScore = typeof row.score === 'number' ? row.score : parseFloat(row.score) || 0;
      const gdptObjectives = generateGDPTObjectives(
        row.name,
        topic,
        plan.titleInfo.subject,
        plan.titleInfo.grade
      );

      let finalObjectives = gdptObjectives;
      if (userTopicObjRaw) {
        const parsedCustom = parseUserCustomObjectives(userTopicObjRaw);
        finalObjectives = {
          recognition: parsedCustom?.recognition || '',
          comprehension: parsedCustom?.comprehension || '',
          application: parsedCustom?.application || '',
        };
      }

      return {
        id: `u_${now}_${idx}`,
        subSubject: plan.scoreSettings.enableSubSubjects
          ? newSubSubject.trim() || plan.scoreSettings.subSubjects?.[0]?.name || undefined
          : undefined,
        topicName: topic,
        unitName: row.name,
        allocatedScore: unitScore,
        customObjectivesRaw: userTopicObjRaw || undefined,
        userProvidedObjectives: Boolean(userTopicObjRaw) || undefined,
        learningObjectives: finalObjectives,
        multipleChoice: { recognition: 0, comprehension: 0, application: 0 },
        trueFalse: { recognition: 0, comprehension: 0, application: 0 },
        shortAnswer: { recognition: 0, comprehension: 0, application: 0 },
        essay: { recognition: 0, comprehension: 0, application: 0 },
      };
    });

    // DỮ LIỆU ĐÃ LƯU TRƯỚC ĐÓ ĐƯỢC BẢO TOÀN VÀ CỘNG THÊM
    const updated = [...stagedItems, ...newItems];
    setStagedItems(updated);

    if (plan.items && plan.items.length > 0) {
      const distributed = distributeQuestionsForUnits(updated, plan.scoreSettings);
      onUpdatePlan({ ...plan, items: distributed });
    }

    // Reset input fields ready for next topic
    setNewTopicName('');
    setNewTopicObjectives('');
    setUnitRows([{ name: '', score: '' }]);
    setBulkText('');

    showNotification(
      `✓ Đã lưu thành công chủ đề "${topic}" (${newItems.length} nội dung) vào bảng. Bạn có thể bấm "Thêm chủ đề" để nhập tiếp!`,
      'success'
    );

    return updated;
  };

  // NÚT THÊM CHỦ ĐỀ
  const handleAddNewTopicClick = () => {
    setShowAddTopicForm(true);
    // If user currently has inputs in progress, save them first!
    if (newTopicName.trim() && unitRows.some((r) => r.name.trim())) {
      handleSaveTopicToTable();
    } else {
      setNewTopicName('');
      setUnitRows([{ name: '', score: '' }]);
      setBulkText('');
      showNotification('Sẵn sàng nhập chủ đề mới. Hãy nhập Chủ đề (trái), Nội dung & Điểm (phải) rồi bấm Lưu vào bảng.', 'info');
    }
    setTimeout(() => {
      topicInputRef.current?.focus();
    }, 100);
  };

  // SỬA TÊN CHỦ ĐỀ TRONG BẢNG
  const handleStartEditTopic = (topicName: string) => {
    setEditingTopicName({ originalName: topicName, draftName: topicName });
  };

  const handleSaveTopicName = () => {
    if (!editingTopicName) return;
    const trimmed = editingTopicName.draftName.trim();
    if (!trimmed || trimmed === editingTopicName.originalName) {
      setEditingTopicName(null);
      return;
    }
    const original = editingTopicName.originalName;
    const updatedStaged = stagedItems.map((it) =>
      it.topicName === original
        ? {
            ...it,
            topicName: trimmed,
            learningObjectives: generateGDPTObjectives(
              it.unitName,
              trimmed,
              plan.titleInfo.subject,
              plan.titleInfo.grade
            ),
          }
        : it
    );
    setStagedItems(updatedStaged);

    if (plan.items && plan.items.length > 0) {
      const updatedPlanItems = plan.items.map((it) =>
        it.topicName === original
          ? {
              ...it,
              topicName: trimmed,
              learningObjectives: generateGDPTObjectives(
                it.unitName,
                trimmed,
                plan.titleInfo.subject,
                plan.titleInfo.grade
              ),
            }
          : it
      );
      onUpdatePlan({ ...plan, items: updatedPlanItems });
    }
    setEditingTopicName(null);
    showNotification(`Đã đổi tên chủ đề thành "${trimmed}" và đồng bộ sang Bản đặc tả`, 'success');
  };

  // SỬA TÊN NỘI DUNG / BÀI HỌC TRONG BẢNG
  const handleStartEditUnit = (item: MatrixUnitItem) => {
    setEditingUnitId({ id: item.id, draftName: item.unitName });
  };

  const handleSaveUnitName = () => {
    if (!editingUnitId) return;
    const trimmed = editingUnitId.draftName.trim();
    if (!trimmed) {
      setEditingUnitId(null);
      return;
    }
    const targetId = editingUnitId.id;
    const updatedStaged = stagedItems.map((it) =>
      it.id === targetId
        ? {
            ...it,
            unitName: trimmed,
            learningObjectives: generateGDPTObjectives(
              trimmed,
              it.topicName,
              plan.titleInfo.subject,
              plan.titleInfo.grade
            ),
          }
        : it
    );
    setStagedItems(updatedStaged);

    if (plan.items && plan.items.length > 0) {
      const updatedPlanItems = plan.items.map((it) =>
        it.id === targetId
          ? {
              ...it,
              unitName: trimmed,
              learningObjectives: generateGDPTObjectives(
                trimmed,
                it.topicName,
                plan.titleInfo.subject,
                plan.titleInfo.grade
              ),
            }
          : it
      );
      onUpdatePlan({ ...plan, items: updatedPlanItems });
    }
    setEditingUnitId(null);
    showNotification('Đã cập nhật tên nội dung kiến thức và đồng bộ Yêu cầu cần đạt ở Bản đặc tả', 'success');
  };

  // XÓA CẢ MỘT CHỦ ĐỀ
  const handleDeleteTopic = (topicName: string) => {
    const count = stagedItems.filter((it) => it.topicName === topicName).length;
    const updatedStaged = stagedItems.filter((it) => it.topicName !== topicName);
    setStagedItems(updatedStaged);

    if (plan.items && plan.items.length > 0) {
      const updatedPlanItems = plan.items.filter((it) => it.topicName !== topicName);
      onUpdatePlan({ ...plan, items: updatedPlanItems });
    }
    showNotification(`Đã xóa chủ đề "${topicName}" (${count} bài học)`, 'info');
  };

  // THÊM BÀI HỌC NHANH VÀO MỘT CHỦ ĐỀ ĐÃ CÓ
  const handleConfirmQuickAddUnit = (topicName: string) => {
    const name = quickAddName.trim() || `Nội dung mới (${topicName})`;
    const score = typeof quickAddScore === 'number' ? quickAddScore : parseFloat(String(quickAddScore)) || 1.0;
    const now = Date.now();
    const gdptObjectives = generateGDPTObjectives(
      name,
      topicName,
      plan.titleInfo.subject,
      plan.titleInfo.grade
    );

    const newItem: MatrixUnitItem = {
      id: `u_${now}`,
      topicName,
      unitName: name,
      allocatedScore: score,
      learningObjectives: gdptObjectives,
      multipleChoice: { recognition: 0, comprehension: 0, application: 0 },
      trueFalse: { recognition: 0, comprehension: 0, application: 0 },
      shortAnswer: { recognition: 0, comprehension: 0, application: 0 },
      essay: { recognition: 0, comprehension: 0, application: 0 },
    };

    const lastIndex = stagedItems.map((it) => it.topicName).lastIndexOf(topicName);
    const nextStaged = [...stagedItems];
    if (lastIndex !== -1) {
      nextStaged.splice(lastIndex + 1, 0, newItem);
    } else {
      nextStaged.push(newItem);
    }

    setStagedItems(nextStaged);
    if (plan.items && plan.items.length > 0) {
      const distributed = distributeQuestionsForUnits(nextStaged, plan.scoreSettings);
      onUpdatePlan({ ...plan, items: distributed });
    }
    setQuickAddTopic(null);
    setQuickAddName('');
    setQuickAddScore(1.0);
    showNotification(`Đã thêm bài "${name}" vào chủ đề "${topicName}" và đồng bộ vào Ma trận & Bản đặc tả!`, 'success');
  };

  // Remove an item from the staged table
  const handleRemoveStagedItem = (id: string) => {
    const target = stagedItems.find((it) => it.id === id);
    const updatedStaged = stagedItems.filter((it) => it.id !== id);
    setStagedItems(updatedStaged);

    if (plan.items && plan.items.length > 0) {
      if (updatedStaged.length > 0) {
        const distributed = distributeQuestionsForUnits(updatedStaged, plan.scoreSettings);
        onUpdatePlan({ ...plan, items: distributed });
      } else {
        onUpdatePlan({ ...plan, items: [] });
      }
    }
    showNotification(`Đã xóa bài "${target?.unitName || ''}" và cập nhật lại Ma trận & Bản đặc tả!`, 'info');
  };

  // Edit allocated score directly in the table
  const handleUpdateStagedItemScore = (id: string, newScore: number) => {
    const clamped = Math.max(0, newScore);
    const updated = stagedItems.map((it) => (it.id === id ? { ...it, allocatedScore: clamped } : it));
    setStagedItems(updated);

    if (plan.items && plan.items.length > 0) {
      const distributed = distributeQuestionsForUnits(updated, plan.scoreSettings);
      onUpdatePlan({
        ...plan,
        items: distributed,
      });
    }
  };

  // Point Adjustment Helpers
  const handleAutoFillRemainingScore = () => {
    if (stagedItems.length === 0) return;
    const lastId = stagedItems[stagedItems.length - 1].id;
    const currentVal = stagedItems[stagedItems.length - 1].allocatedScore || 0;
    handleUpdateStagedItemScore(lastId, Math.max(0, Number((currentVal + scoreDiff).toFixed(2))));
  };

  const handleDistributeScoreEqually = () => {
    if (stagedItems.length === 0) return;
    const count = stagedItems.length;
    const baseScore = Math.floor((targetTotalScore / count) * 100) / 100;
    const remainder = Number((targetTotalScore - baseScore * count).toFixed(2));

    const nextStaged = stagedItems.map((it, idx) => ({
      ...it,
      allocatedScore: idx === stagedItems.length - 1 ? Number((baseScore + remainder).toFixed(2)) : baseScore,
    }));
    setStagedItems(nextStaged);
    if (plan.items && plan.items.length > 0) {
      const distributed = distributeQuestionsForUnits(nextStaged, plan.scoreSettings);
      onUpdatePlan({ ...plan, items: distributed });
    }
  };

  const handleNormalizeProportional = () => {
    if (stagedItems.length === 0 || stagedScore <= 0) return;
    const factor = targetTotalScore / stagedScore;
    const nextStaged = stagedItems.map((it) => ({
      ...it,
      allocatedScore: Number(((it.allocatedScore || 0) * factor).toFixed(2)),
    }));
    setStagedItems(nextStaged);
    if (plan.items && plan.items.length > 0) {
      const distributed = distributeQuestionsForUnits(nextStaged, plan.scoreSettings);
      onUpdatePlan({ ...plan, items: distributed });
    }
  };

  // Flag tracking local manual changes in Matrix table (question counts, essay points, delete/clone)
  const [hasLocalManualEdits, setHasLocalManualEdits] = useState<boolean>(false);
  const [showConfirmOverwriteModal, setShowConfirmOverwriteModal] = useState<boolean>(false);
  const [matrixVariantIndex, setMatrixVariantIndex] = useState<number>(0);
  const [showRedHighlights, setShowRedHighlights] = useState<boolean>(false);
  const [discrepancyModalData, setDiscrepancyModalData] = useState<MatrixDiscrepancyResult | null>(null);

  // Tạo phương án ma trận mới (luân chuyển câu hỏi và mức độ nhận thức giữa các bài học)
  const handleGenerateNewMatrixVariant = () => {
    if (!plan.items || plan.items.length === 0) {
      handleConfirmAndGenerateMatrix(true);
      return;
    }

    const { newItems, nextVariant } = generateAlternativeMatrix(plan.items, plan.scoreSettings, matrixVariantIndex);
    if (!newItems) {
      showNotification(
        'ℹ️ Ma trận hiện tại đã được tối ưu hóa tốt nhất theo số tiết và tỉ lệ điểm yêu cầu, không thể tạo phương án mới khác biệt.',
        'info'
      );
      return;
    }

    setMatrixVariantIndex(nextVariant);
    onUpdatePlan({ ...plan, items: newItems });
    setStagedItems(newItems);
    setHasLocalManualEdits(false);
    setShowRedHighlights(false);
    setShowConfirmOverwriteModal(false);
    if (onClearManualEdits) onClearManualEdits();

    showNotification(
      `✓ Đã thiết kế phương án ma trận mới (Phương án ${nextVariant + 1})! Phân bổ câu hỏi đã được luân chuyển hợp lý giữa các bài học theo đúng tỉ lệ chuẩn.`,
      'success'
    );

    setTimeout(() => {
      const el = document.getElementById('matrix-table-results');
      if (el) {
        el.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }
    }, 150);
  };

  // Trigger generator: tạo ma trận ban đầu nếu rỗng, hoặc tạo phương án mới nếu đã có ma trận
  const handleTriggerGenerateOrUpdate = () => {
    if (!plan.items || plan.items.length === 0) {
      handleConfirmAndGenerateMatrix(true);
      return;
    }
    const userHasEdited = Boolean(hasManualEdits || hasLocalManualEdits);
    if (userHasEdited) {
      setShowConfirmOverwriteModal(true);
      return;
    }
    handleGenerateNewMatrixVariant();
  };

  // Nút Lưu thay đổi ma trận do người dùng chỉnh sửa thủ công
  const handleSaveMatrixChanges = () => {
    const discrepancy = checkMatrixDiscrepancy(plan);

    if (!discrepancy.hasDiscrepancy) {
      setHasLocalManualEdits(false);
      setShowRedHighlights(false);
      if (onClearManualEdits) onClearManualEdits();
      showNotification('✓ Đã lưu thành công các thay đổi ma trận! Tổng điểm và tỉ lệ khớp 100% với cài đặt ban đầu.', 'success');
      return;
    }

    // Có sai lệch tổng điểm, phần trăm hoặc tỉ lệ -> Yêu cầu người dùng xác nhận
    setDiscrepancyModalData(discrepancy);
  };

  // Người dùng xác nhận "Tiếp tục lưu" dù có sai lệch
  const handleConfirmSaveDespiteDiscrepancy = () => {
    setHasLocalManualEdits(false);
    setShowRedHighlights(false);
    setDiscrepancyModalData(null);
    if (onClearManualEdits) onClearManualEdits();
    showNotification('✓ Đã lưu thay đổi ma trận theo cấu hình tùy chỉnh của thầy/cô.', 'success');
  };

  // Người dùng chọn "Quay lại chỉnh sửa" -> Tô đỏ các phần cần xem và chỉnh sửa lại
  const handleReturnToEdit = () => {
    setDiscrepancyModalData(null);
    setShowRedHighlights(true);
    showNotification('🔍 Đang tô đỏ gợi ý các phần chưa khớp cài đặt ban đầu để thầy/cô xem và chỉnh sửa lại.', 'warning');
    setTimeout(() => {
      const el = document.getElementById('matrix-table-results');
      if (el) {
        el.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }
    }, 100);
  };

  // CONFIRM & CREATE MATRIX & SPECIFICATION TABLE
  const handleConfirmAndGenerateMatrix = (force = true) => {
    let finalUnits = [...stagedItems];

    // If there is an unsaved topic currently typed, save it first
    if (newTopicName.trim() && unitRows.some((r) => r.name.trim())) {
      const saved = handleSaveTopicToTable();
      if (saved) {
        finalUnits = saved;
      }
    }

    if (finalUnits.length === 0) {
      showNotification('⚠️ Vui lòng thêm ít nhất 1 chủ đề và bài học vào bảng trước khi tạo ma trận.', 'warning');
      setShowAddTopicForm(true);
      setTimeout(() => {
        topicInputRef.current?.focus();
      }, 100);
      return;
    }

    const currentSum = finalUnits.reduce((acc, u) => acc + (u.allocatedScore || 0), 0);
    const diff = targetTotalScore - currentSum;

    // Tuyệt đối không tự ý chia/tính lại điểm từng chủ đề người dùng đã nhập
    if (Math.abs(diff) >= 0.05 && currentSum > 0) {
      showNotification(
        `⚠️ Tổng điểm các chủ đề đang là ${currentSum.toLocaleString('vi-VN')}đ (chưa khớp Tổng điểm ${targetTotalScore.toLocaleString('vi-VN')}đ). Vui lòng điều chỉnh điểm chủ đề hoặc tổng điểm đề cho bằng nhau (hệ thống tuyệt đối không tự ý sửa điểm chủ đề).`,
        'warning'
      );
      setShowConfirmScoreModal(false);
      return;
    }

    const distributedItems = distributeQuestionsForUnits(finalUnits, plan.scoreSettings);

    onUpdatePlan({
      ...plan,
      items: distributedItems,
    });

    setStagedItems(distributedItems);
    setShowConfirmScoreModal(false);
    setShowConfirmOverwriteModal(false);
    setHasLocalManualEdits(false);
    setShowRedHighlights(false);
    if (onClearManualEdits) onClearManualEdits();

    showNotification(
      `✓ Đã tạo thành công Ma trận & Bản đặc tả (${distributedItems.length} bài học, ${totals.grandTotalQuestions} câu)!`,
      'success'
    );

    setTimeout(() => {
      const el = document.getElementById('matrix-table-results');
      if (el) {
        el.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }
    }, 150);
  };

  // Delete an item from the main matrix table
  const handleDeleteItem = (id: string) => {
    setHasLocalManualEdits(true);
    const updated = plan.items.filter((it) => it.id !== id);
    onUpdatePlan({ ...plan, items: updated });
    setStagedItems((prev) => prev.filter((it) => it.id !== id));
  };

  // Clone item in matrix
  const handleCloneItem = (item: MatrixUnitItem) => {
    setHasLocalManualEdits(true);
    const copy: MatrixUnitItem = {
      ...JSON.parse(JSON.stringify(item)),
      id: `u_${Date.now()}`,
      unitName: `${item.unitName} (bản sao)`,
    };
    const updated = [...plan.items, copy];
    onUpdatePlan({ ...plan, items: updated });
    setStagedItems(updated);
  };

  // Cell count edit in matrix
  const handleCellCountChange = (
    id: string,
    format: 'multipleChoice' | 'trueFalse' | 'shortAnswer' | 'essay',
    level: 'recognition' | 'comprehension' | 'application',
    val: number
  ) => {
    setHasLocalManualEdits(true);
    const updated = plan.items.map((it) => {
      if (it.id === id) {
        return {
          ...it,
          [format]: {
            ...it[format],
            [level]: Math.max(0, val),
          },
        };
      }
      return it;
    });
    onUpdatePlan({ ...plan, items: updated });
  };

  // Chi tiết phân bổ điểm theo từng loại câu hỏi cho một nội dung
  const getItemScoreBreakdown = (item: MatrixUnitItem) => {
    const ptMC = plan.scoreSettings.pointPerMC || 0.25;
    const mcCount =
      (item.multipleChoice?.recognition || 0) +
      (item.multipleChoice?.comprehension || 0) +
      (item.multipleChoice?.application || 0);
    const mcPts = mcCount * ptMC;

    const tfSubCount =
      (item.trueFalse?.recognition || 0) +
      (item.trueFalse?.comprehension || 0) +
      (item.trueFalse?.application || 0);
    const ptTFSub = plan.scoreSettings.pointPerTF
      ? plan.scoreSettings.pointPerTF / 4
      : 0.25;
    const tfPts = tfSubCount * ptTFSub;

    const ptSA = plan.scoreSettings.pointPerSA || 0.5;
    const saCount =
      (item.shortAnswer?.recognition || 0) +
      (item.shortAnswer?.comprehension || 0) +
      (item.shortAnswer?.application || 0);
    const saPts = saCount * ptSA;

    const esCount =
      (item.essay?.recognition || 0) +
      (item.essay?.comprehension || 0) +
      (item.essay?.application || 0);
    let esPts = 0;
    if (item.essayScores) {
      esPts =
        (item.essayScores.recognition || 0) +
        (item.essayScores.comprehension || 0) +
        (item.essayScores.application || 0);
    }
    if (esPts === 0 && esCount > 0) {
      esPts = esCount * (plan.scoreSettings.pointPerEssay || 1.0);
    }

    const totalCalculated = Number((mcPts + tfPts + saPts + esPts).toFixed(2));

    return {
      mcCount,
      mcPts: Number(mcPts.toFixed(2)),
      tfSubCount,
      tfPts: Number(tfPts.toFixed(2)),
      saCount,
      saPts: Number(saPts.toFixed(2)),
      esCount,
      esPts: Number(esPts.toFixed(2)),
      totalCalculated,
    };
  };

  // Lấy tổng điểm cho một nội dung trong bảng ma trận
  const getItemRowTotalScore = (item: MatrixUnitItem): number => {
    const breakdown = getItemScoreBreakdown(item);
    if (breakdown.totalCalculated > 0) {
      return breakdown.totalCalculated;
    }
    if (typeof item.allocatedScore === 'number' && item.allocatedScore > 0) {
      return item.allocatedScore;
    }
    return 0;
  };

  // Cập nhật điểm cho câu hỏi tự luận theo mức độ nhận thức
  const handleEssayScoreChange = (
    itemId: string,
    lvl: 'recognition' | 'comprehension' | 'application',
    score: number
  ) => {
    setHasLocalManualEdits(true);
    const clampedScore = Math.max(0, score);
    const updated = plan.items.map((it) => {
      if (it.id !== itemId) return it;
      const currentScores = it.essayScores || {};
      return {
        ...it,
        essayScores: {
          ...currentScores,
          [lvl]: clampedScore,
        },
      };
    });
    onUpdatePlan({ ...plan, items: updated });
  };

  // Row spans for main table
  const topicSpans: number[] = new Array(plan.items.length).fill(0);
  const topicOrderMap: number[] = new Array(plan.items.length).fill(0);
  let currentTopicOrder = 0;

  for (let i = 0; i < plan.items.length; ) {
    let count = 1;
    while (
      i + count < plan.items.length &&
      plan.items[i + count].topicName.trim().toLowerCase() ===
        plan.items[i].topicName.trim().toLowerCase() &&
      (plan.items[i + count].subSubject || '').trim().toLowerCase() ===
        (plan.items[i].subSubject || '').trim().toLowerCase()
    ) {
      count++;
    }
    currentTopicOrder++;
    topicSpans[i] = count;
    for (let k = 0; k < count; k++) {
      topicOrderMap[i + k] = currentTopicOrder;
    }
    i += count;
  }

  // Row spans for the staged items table
  const stagedTopicSpans: number[] = new Array(stagedItems.length).fill(0);
  for (let i = 0; i < stagedItems.length; ) {
    let count = 1;
    while (
      i + count < stagedItems.length &&
      stagedItems[i + count].topicName.trim().toLowerCase() ===
        stagedItems[i].topicName.trim().toLowerCase() &&
      (stagedItems[i + count].subSubject || '').trim().toLowerCase() ===
        (stagedItems[i].subSubject || '').trim().toLowerCase()
    ) {
      count++;
    }
    stagedTopicSpans[i] = count;
    i += count;
  }

  return (
    <div className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden mb-8">
      {/* Table Header Banner */}
      <div className="p-4 bg-slate-50 border-b border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 className="text-base font-bold text-slate-900 uppercase tracking-tight flex items-center gap-2">
            <span>1. MA TRẬN ĐỀ KIỂM TRA ĐỊNH KÌ</span>
            <span className="text-xs normal-case font-normal text-slate-500">
              (Phụ lục 1 - CV 7991/BGDĐT-GDTrH)
            </span>
          </h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Môn: <strong className="text-slate-800">{plan.titleInfo.subject}</strong> - Lớp:{' '}
            <strong className="text-slate-800">{plan.titleInfo.grade}</strong> | Thời gian:{' '}
            {plan.titleInfo.durationMinutes} phút | Tổng điểm cài đặt:{' '}
            <strong className="text-blue-700">{targetTotalScore.toFixed(1)} đ</strong>
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 self-start sm:self-center">
          {/* Nút Tạo ma trận mới */}
          <button
            id="btn-matrix-top-generate"
            type="button"
            onClick={handleTriggerGenerateOrUpdate}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-bold text-white bg-blue-600 hover:bg-blue-700 active:bg-blue-800 rounded-lg shadow-xs transition-colors cursor-pointer"
            title={plan.items.length > 0 ? "Thiết kế phương án ma trận mới luân chuyển các bài học" : "Tạo Ma trận và Bản đặc tả dựa trên danh sách chủ đề đã lưu"}
          >
            <Sparkles className="w-4 h-4 text-amber-300" />
            <span>
              {plan.items.length > 0
                ? '✨ Tạo ma trận mới'
                : '✨ Tạo Ma trận & Bản đặc tả'}
            </span>
          </button>

          {/* Nút Lưu thay đổi ma trận */}
          {plan.items.length > 0 && (
            <button
              id="btn-matrix-top-save"
              type="button"
              onClick={handleSaveMatrixChanges}
              className={`inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-bold rounded-lg shadow-xs transition-colors cursor-pointer ${
                hasLocalManualEdits || hasManualEdits
                  ? 'bg-emerald-600 hover:bg-emerald-700 text-white ring-2 ring-emerald-300 animate-pulse-subtle'
                  : 'bg-white hover:bg-emerald-50 text-emerald-800 border border-emerald-300'
              }`}
              title="Lưu các nội dung chỉnh sửa thủ công trên ma trận"
            >
              <Save className="w-4 h-4" />
              <span>Lưu thay đổi ma trận</span>
              {(hasLocalManualEdits || hasManualEdits) && (
                <span className="w-2 h-2 rounded-full bg-amber-300 animate-ping"></span>
              )}
            </button>
          )}

          <button
            type="button"
            onClick={() => setShowAddTopicForm(!showAddTopicForm)}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-bold text-slate-700 hover:text-blue-700 bg-white hover:bg-blue-50 border border-slate-300 hover:border-blue-300 rounded-lg shadow-2xs transition-colors cursor-pointer"
          >
            <PlusCircle className="w-4 h-4 text-blue-600" />
            <span>{showAddTopicForm ? 'Thu gọn ô nhập' : '+ Thêm chủ đề mới'}</span>
          </button>

          {onResetToBlank && (
            <button
              id="btn-matrix-top-reset"
              type="button"
              onClick={onResetToBlank}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-slate-600 hover:text-red-700 bg-white hover:bg-red-50 border border-slate-300 hover:border-red-300 rounded-lg shadow-2xs transition-colors cursor-pointer"
              title="Làm mới để bắt đầu tạo ma trận đề kiểm tra mới"
            >
              <RotateCcw className="w-3.5 h-3.5 text-slate-500 hover:text-red-600" />
              <span>Làm mới đề thi</span>
            </button>
          )}
        </div>
      </div>

      {/* CẤU HÌNH & BẢNG DANH SÁCH CHỦ ĐỀ, NỘI DUNG & ĐIỂM SỐ (LUÔN HIỂN THỊ ĐỂ GIÁO VIÊN XEM VÀ CHỈNH SỬA) */}
      <div className="p-4 sm:p-5 bg-gradient-to-r from-blue-50/90 via-indigo-50/70 to-blue-50/90 border-b border-blue-200 transition-all">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 mb-3">
          <div className="flex items-center gap-2 text-xs font-bold text-blue-950 uppercase tracking-tight">
            <TableProperties className="w-4 h-4 text-blue-600" />
            <span>Cấu hình & Danh sách Chủ đề, Nội dung & Điểm số ({stagedItems.length} bài học)</span>
          </div>
          <button
            type="button"
            onClick={() => setShowAddTopicForm(!showAddTopicForm)}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-bold text-blue-700 hover:text-blue-800 bg-white hover:bg-blue-50 border border-blue-200 rounded-lg shadow-2xs transition-colors cursor-pointer self-start sm:self-auto"
          >
            <PlusCircle className="w-3.5 h-3.5 text-blue-600" />
            <span>{showAddTopicForm ? 'Thu gọn ô nhập' : '+ Mở ô nhập thêm chủ đề'}</span>
          </button>
        </div>

        {statusMsg && (
          <div
            className={`mb-3 p-2.5 rounded-lg border text-xs font-medium flex items-center gap-2 transition-all ${
              statusMsg.type === 'success'
                ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                : statusMsg.type === 'warning'
                ? 'bg-amber-50 border-amber-200 text-amber-800'
                : 'bg-blue-50 border-blue-200 text-blue-800'
            }`}
          >
            {statusMsg.type === 'success' ? (
              <Check className="w-4 h-4 text-emerald-600 shrink-0" />
            ) : statusMsg.type === 'warning' ? (
              <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0" />
            ) : (
              <CheckCircle2 className="w-4 h-4 text-blue-600 shrink-0" />
            )}
            <span>{statusMsg.text}</span>
          </div>
        )}

        {/* 2 CỘT NHẬP LIỆU: Chỉ mở khi giáo viên bấm thêm chủ đề mới */}
        {showAddTopicForm && (
          <div className="mb-4">
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-stretch">
            {/* CỘT BÊN TRÁI: Ô NHẬP CHỦ ĐỀ / CHƯƠNG */}
            <div className="lg:col-span-5 bg-white rounded-xl border border-blue-200 p-4 shadow-2xs flex flex-col justify-start">
              <div className="flex items-center gap-1.5 text-xs font-bold text-blue-950 uppercase tracking-tight mb-2">
                <span>Cột bên trái: Nhập Tên Chủ đề / Chương</span>
                <span className="text-red-500">*</span>
              </div>

              <p className="text-[11px] text-slate-500 mb-2.5 leading-relaxed">
                Nhập tên chủ đề hoặc chương. Khi bạn bấm <strong>"Lưu"</strong> hoặc <strong>"Thêm chủ đề"</strong>, nội dung sẽ được lưu vào bảng bên dưới mà <strong>không bị xóa dữ liệu cũ</strong>.
              </p>

              <div className="space-y-3">
                {plan.scoreSettings.enableSubSubjects && (
                  <div className="p-2.5 rounded-lg bg-indigo-50/80 border border-indigo-200 space-y-1.5">
                    <div className="flex items-center justify-between gap-2">
                      <label className="text-[11px] font-bold text-indigo-950 flex items-center gap-1">
                        <Layers className="w-3.5 h-3.5 text-indigo-600" />
                        <span>Chọn hoặc nhập Phân môn:</span>
                      </label>
                      <button
                        type="button"
                        onClick={handleQuickAddSubSubject}
                        className="inline-flex items-center gap-0.5 px-2 py-0.5 rounded bg-indigo-600 hover:bg-indigo-700 text-white text-[10px] font-bold cursor-pointer"
                        title="Thêm phân môn mới vào danh sách"
                      >
                        <Plus className="w-3 h-3" />
                        <span>Thêm phân môn</span>
                      </button>
                    </div>
                    <div className="flex flex-wrap items-center gap-1.5">
                      {(plan.scoreSettings.subSubjects || []).map((s) => (
                        <button
                          key={s.id}
                          type="button"
                          onClick={() => setNewSubSubject(s.name)}
                          className={`px-2 py-1 rounded text-[11px] font-bold border transition-colors cursor-pointer ${
                            newSubSubject.trim().toLowerCase() === s.name.trim().toLowerCase()
                              ? 'bg-indigo-600 text-white border-indigo-600'
                              : 'bg-white text-indigo-900 border-indigo-200 hover:bg-indigo-100'
                          }`}
                        >
                          {s.name} ({s.totalScore}đ)
                        </button>
                      ))}
                    </div>
                    <input
                      type="text"
                      list="matrix-sub-subject-list"
                      value={newSubSubject}
                      onChange={(e) => setNewSubSubject(e.target.value)}
                      placeholder="Nhập hoặc chọn phân môn (VD: Vật lí, Hóa học, Sinh học, Lịch sử, Địa lí)..."
                      className="w-full px-2.5 py-1.5 bg-white border border-indigo-300 rounded-md text-xs font-bold text-indigo-950 focus:outline-hidden focus:ring-2 focus:ring-indigo-500"
                    />
                    <datalist id="matrix-sub-subject-list">
                      {COMMON_SUB_SUBJECTS.map((name) => (
                        <option key={name} value={name} />
                      ))}
                    </datalist>
                  </div>
                )}

                <input
                  ref={topicInputRef}
                  type="text"
                  value={newTopicName}
                  onChange={(e) => setNewTopicName(e.target.value)}
                  placeholder="VD: Chủ đề 1. Cơ học (hoặc Chương 1...)"
                  className="w-full px-3 py-2.5 bg-slate-50 focus:bg-white border border-blue-300 rounded-lg text-xs focus:ring-2 focus:ring-blue-500 focus:outline-hidden font-bold text-slate-900 shadow-2xs transition-colors"
                />

                <div>
                  <div className="flex items-center justify-between mb-1">
                    <label className="text-[11px] font-bold text-slate-700">
                      Yêu cầu cần đạt của chủ đề:
                    </label>
                    <span className="text-[10px] font-semibold text-indigo-600 bg-indigo-50 px-1.5 py-0.5 rounded border border-indigo-200">
                      Không bắt buộc phải nhập
                    </span>
                  </div>
                  <textarea
                    rows={3}
                    value={newTopicObjectives}
                    onChange={(e) => setNewTopicObjectives(e.target.value)}
                    placeholder="Tùy chọn: Nhập yêu cầu cần đạt cho chủ đề này (không bắt buộc). Nếu nhập, Ma trận & Bản đặc tả sẽ tạo dựa trên nội dung đã nhập. Nếu để trống sẽ tự điền chuẩn CT GDPT 2018..."
                    className="w-full px-2.5 py-1.5 bg-slate-50 focus:bg-white border border-slate-300 rounded-lg text-xs focus:ring-2 focus:ring-blue-500 focus:outline-hidden text-slate-800 placeholder:italic placeholder:text-slate-400 leading-relaxed"
                  />
                </div>
              </div>
            </div>

            {/* CỘT BÊN PHẢI: THÊM NỘI DUNG & NHẬP ĐIỂM TỪNG BÀI */}
            <div className="lg:col-span-7 bg-white rounded-xl border border-blue-200 p-4 shadow-2xs flex flex-col justify-between">
              <div>
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 mb-2">
                  <div className="flex items-center gap-1.5 text-xs font-bold text-slate-800 uppercase tracking-tight">
                    <ListPlus className="w-4 h-4 text-blue-600 shrink-0" />
                    <span>Cột bên phải: Tên nội dung & Điểm từng bài</span>
                  </div>

                  {/* Chế độ nhập */}
                  <div className="flex items-center gap-1 bg-slate-100 p-0.5 rounded-lg text-[11px] self-start sm:self-auto">
                    <button
                      type="button"
                      onClick={() => setInputMode('list')}
                      className={`px-2 py-1 rounded-md font-medium transition-colors cursor-pointer ${
                        inputMode === 'list'
                          ? 'bg-white text-blue-700 shadow-2xs font-bold'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      Từng nội dung + Điểm
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setInputMode('bulk');
                        if (!bulkText && unitRows.some((r) => r.name.trim())) {
                          setBulkText(unitRows.map((r) => r.name).filter(Boolean).join('\n'));
                        }
                      }}
                      className={`px-2 py-1 rounded-md font-medium transition-colors cursor-pointer ${
                        inputMode === 'bulk'
                          ? 'bg-white text-blue-700 shadow-2xs font-bold'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      Dán nhiều dòng
                    </button>
                  </div>
                </div>

                <p className="text-[11px] text-slate-500 mb-2.5 leading-relaxed">
                  Nhập tên bài học và <strong>số điểm tương ứng</strong>. Yêu cầu cần đạt sẽ tự động điền chuẩn theo CT GDPT 2018.
                </p>

                {/* Mode 1: List with Score Input for Each Unit */}
                {inputMode === 'list' && (
                  <div className="space-y-2 max-h-56 overflow-y-auto pr-1">
                    {unitRows.map((row, idx) => (
                      <div key={idx} className="flex items-center gap-2 p-1.5 bg-slate-50/70 border border-slate-200 rounded-lg">
                        <span className="text-[11px] font-bold text-slate-400 w-5 text-center shrink-0">
                          {idx + 1}.
                        </span>
                        <input
                          type="text"
                          value={row.name}
                          onChange={(e) => handleUnitChange(idx, 'name', e.target.value)}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter') {
                              e.preventDefault();
                              handleAddUnitRow(idx);
                            }
                          }}
                          placeholder={`Tên bài ${idx + 1} (VD: Chuyển động thẳng biến đổi đều)...`}
                          className="flex-1 px-2.5 py-1.5 bg-white border border-slate-300 rounded-md text-xs focus:ring-2 focus:ring-blue-500 focus:outline-hidden text-slate-900"
                        />
                        <div className="flex items-center gap-1 shrink-0 bg-white border border-blue-200 rounded-md px-1.5 py-0.5">
                          <span className="text-[10px] font-semibold text-blue-800">Điểm:</span>
                          <input
                            type="number"
                            step="0.25"
                            min="0"
                            max="10"
                            value={row.score}
                            onChange={(e) => handleUnitChange(idx, 'score', e.target.value)}
                            placeholder="2.0"
                            className="w-12 py-1 text-center font-bold text-blue-900 text-xs focus:outline-hidden bg-transparent"
                            title="Nhập số điểm cho nội dung này"
                          />
                          <span className="text-[10px] text-slate-400">đ</span>
                        </div>

                        {plan.scoreSettings.enableSubSubjects && (
                          <button
                            type="button"
                            onClick={handleQuickAddSubSubject}
                            className="px-2 py-1 rounded-md bg-indigo-50 hover:bg-indigo-100 text-indigo-700 border border-indigo-200 text-[10px] font-bold shrink-0 cursor-pointer"
                            title="Thêm phân môn mới"
                          >
                            + Phân môn
                          </button>
                        )}

                        {unitRows.length > 1 && (
                          <button
                            type="button"
                            onClick={() => handleRemoveUnitRow(idx)}
                            className="p-1 text-slate-400 hover:text-red-600 hover:bg-red-50 rounded-md transition-colors cursor-pointer shrink-0"
                            title="Xóa dòng này"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    ))}

                    <div className="pt-1 flex items-center justify-between">
                      <button
                        type="button"
                        onClick={() => handleAddUnitRow()}
                        className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-semibold text-blue-700 hover:text-blue-900 hover:bg-blue-100/70 rounded-md transition-colors cursor-pointer border border-blue-200 bg-blue-50/50"
                      >
                        <Plus className="w-3.5 h-3.5" />
                        <span>+ Thêm dòng bài học (Enter)</span>
                      </button>
                      <span className="text-[11px] font-semibold text-slate-500">
                        {unitRows.filter((r) => r.name.trim()).length || 1} nội dung
                      </span>
                    </div>
                  </div>
                )}

                {/* Mode 2: Bulk Multi-line Textarea */}
                {inputMode === 'bulk' && (
                  <div className="space-y-1.5">
                    <textarea
                      rows={5}
                      value={bulkText}
                      onChange={(e) => setBulkText(e.target.value)}
                      placeholder={'Dán danh sách các bài học tại đây (mỗi dòng là một bài học):\nBài 1. Chuyển động thẳng đều\nBài 2. Chuyển động thẳng biến đổi đều\nBài 3. Sự rơi tự do'}
                      className="w-full p-2.5 bg-white border border-slate-300 rounded-lg text-xs focus:ring-2 focus:ring-blue-500 focus:outline-hidden text-slate-900 leading-relaxed font-mono"
                    />
                    <div className="flex items-center justify-between text-[11px] text-slate-500">
                      <span>Mỗi dòng được tự động tách thành 1 nội dung kiến thức riêng.</span>
                      <span className="font-semibold text-blue-700">
                        Phát hiện: {bulkText.split('\n').filter((s) => s.trim()).length} nội dung
                      </span>
                    </div>
                  </div>
                )}
              </div>

              <div className="pt-2 text-[11px] text-slate-500 flex items-center justify-between">
                <span>Nhập xong hãy bấm nút <strong>"Lưu"</strong> hoặc <strong>"Thêm chủ đề"</strong> nằm bên dưới bảng để lưu lại.</span>
              </div>
            </div>
          </div>
        </div>
      )}

          {/* BẢNG GỒM CỘT CHỦ ĐỀ, CỘT NỘI DUNG, CỘT ĐIỂM TƯƠNG ỨNG */}
          <div className="mt-4 bg-white rounded-xl border border-slate-200 overflow-hidden shadow-2xs">
            <div className="p-3 bg-slate-50 border-b border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div className="text-xs font-bold text-slate-900 flex items-center gap-2">
                <TableProperties className="w-4 h-4 text-blue-600" />
                <span>Bảng danh sách Chủ đề, Nội dung & Điểm số đã lưu ({stagedItems.length} bài học)</span>
              </div>
              <span className="text-[11px] text-slate-500">
                Khi bấm thêm và lưu chủ đề mới, nội dung sẽ được cộng tiếp vào bảng này
              </span>
            </div>

            {stagedItems.length === 0 ? (
              <div className="p-8 text-center bg-white text-slate-400 text-xs">
                <div className="w-10 h-10 mx-auto mb-2 rounded-xl bg-slate-100 flex items-center justify-center text-slate-400">
                  <TableProperties className="w-5 h-5" />
                </div>
                Chưa có chủ đề nào được lưu vào bảng. Hãy nhập Tên chủ đề (cột bên trái), Nội dung & Điểm (cột bên phải) rồi bấm nút <strong>"Lưu"</strong> nằm ngay bên dưới bảng này.
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-xs border-collapse">
                  <thead>
                    <tr className="bg-slate-100 text-slate-800 font-bold border-b border-slate-300 text-center">
                      <th className="p-2.5 border border-slate-300 w-12 text-center">TT</th>
                      <th className="p-2.5 border border-slate-300 min-w-[180px] text-left">Chủ đề / Chương</th>
                      <th className="p-2.5 border border-slate-300 min-w-[220px] text-left">Nội dung / Đơn vị kiến thức</th>
                      <th className="p-2.5 border border-slate-300 w-32 text-center">Điểm tương ứng</th>
                      <th className="p-2.5 border border-slate-300 min-w-[250px] text-center">Chia điểm từng loại câu hỏi theo nội dung</th>
                      <th className="p-2.5 border border-slate-300 w-24 text-center">Thao tác</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200 text-slate-800">
                    {stagedItems.map((item, idx) => (
                      <tr key={item.id || idx} className="hover:bg-slate-50/80 transition-colors">
                        {/* TT */}
                        <td className="p-2 border border-slate-200 text-center font-bold text-slate-500">
                          {idx + 1}
                        </td>

                        {/* Cột Chủ đề (Spans grouped topics) */}
                        {stagedTopicSpans[idx] > 0 && (
                          <td
                            rowSpan={stagedTopicSpans[idx]}
                            className="p-2.5 border border-slate-200 text-left font-bold text-slate-900 align-top bg-slate-50/40"
                          >
                            {editingTopicName?.originalName === item.topicName ? (
                              <div className="space-y-1.5">
                                <input
                                  type="text"
                                  value={editingTopicName.draftName}
                                  onChange={(e) =>
                                    setEditingTopicName({ ...editingTopicName, draftName: e.target.value })
                                  }
                                  onKeyDown={(e) => {
                                    if (e.key === 'Enter') handleSaveTopicName();
                                    if (e.key === 'Escape') setEditingTopicName(null);
                                  }}
                                  className="w-full px-2 py-1 bg-white border border-blue-400 rounded text-xs font-bold text-slate-900 focus:outline-hidden"
                                  autoFocus
                                />
                                <div className="flex items-center gap-1">
                                  <button
                                    type="button"
                                    onClick={handleSaveTopicName}
                                    className="px-2 py-0.5 bg-blue-600 text-white rounded text-[10px] font-bold hover:bg-blue-700 cursor-pointer"
                                  >
                                    Lưu
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => setEditingTopicName(null)}
                                    className="px-2 py-0.5 bg-slate-200 text-slate-700 rounded text-[10px] font-medium hover:bg-slate-300 cursor-pointer"
                                  >
                                    Hủy
                                  </button>
                                </div>
                              </div>
                            ) : (
                              <div>
                                {plan.scoreSettings.enableSubSubjects && (
                                  <div className="mb-1.5 flex items-center gap-1">
                                    <select
                                      value={item.subSubject || ''}
                                      onChange={(e) => {
                                        const val = e.target.value;
                                        const updatedStaged = stagedItems.map((it) =>
                                          it.topicName === item.topicName && (it.subSubject || '') === (item.subSubject || '')
                                            ? { ...it, subSubject: val || undefined }
                                            : it
                                        );
                                        setStagedItems(updatedStaged);
                                        if (plan.items.length > 0) {
                                          const distributed = distributeQuestionsForUnits(updatedStaged, plan.scoreSettings);
                                          onUpdatePlan({ ...plan, items: distributed });
                                        }
                                      }}
                                      className="px-1.5 py-0.5 rounded bg-indigo-100 text-indigo-900 border border-indigo-300 text-[10px] font-bold"
                                    >
                                      <option value="">-- Chọn phân môn --</option>
                                      {(plan.scoreSettings.subSubjects || []).map((s) => (
                                        <option key={s.id} value={s.name}>
                                          Phân môn: {s.name} ({s.totalScore}đ)
                                        </option>
                                      ))}
                                      {COMMON_SUB_SUBJECTS.map((preset) => (
                                        <option key={preset} value={preset}>
                                          {preset}
                                        </option>
                                      ))}
                                    </select>
                                  </div>
                                )}
                                <div className="flex items-start justify-between gap-1 group">
                                  <span className="leading-snug text-slate-900 font-bold">{item.topicName}</span>
                                  <div className="flex items-center gap-0.5 shrink-0 opacity-80 group-hover:opacity-100">
                                    <button
                                      type="button"
                                      onClick={() => handleStartEditTopic(item.topicName)}
                                      className="p-1 text-slate-400 hover:text-blue-600 hover:bg-blue-50 rounded transition-colors cursor-pointer"
                                      title="Đổi tên chủ đề này"
                                    >
                                      <Edit2 className="w-3.5 h-3.5" />
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => handleDeleteTopic(item.topicName)}
                                      className="p-1 text-slate-400 hover:text-red-600 hover:bg-red-50 rounded transition-colors cursor-pointer"
                                      title="Xóa cả chủ đề này và các bài học của nó"
                                    >
                                      <Trash2 className="w-3.5 h-3.5" />
                                    </button>
                                  </div>
                                </div>

                                <div className="mt-2 flex flex-wrap items-center gap-1.5">
                                  <span className="text-[10px] px-1.5 py-0.5 rounded bg-blue-100/80 text-blue-800 font-medium">
                                    {stagedTopicSpans[idx]} bài học
                                  </span>
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setQuickAddTopic(quickAddTopic === item.topicName ? null : item.topicName);
                                      setQuickAddName('');
                                      setQuickAddScore(1.0);
                                    }}
                                    className="inline-flex items-center gap-0.5 text-[10px] px-2 py-0.5 rounded bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border border-emerald-300 font-bold transition-colors cursor-pointer"
                                    title="Thêm nhanh một bài học mới vào chủ đề này"
                                  >
                                    <Plus className="w-3 h-3" />
                                    <span>Thêm bài</span>
                                  </button>
                                </div>

                                {/* Form Thêm bài nhanh vào chủ đề */}
                                {quickAddTopic === item.topicName && (
                                  <div className="mt-2 p-2 bg-blue-50 border border-blue-200 rounded-lg text-xs space-y-1.5 shadow-2xs">
                                    <div className="text-[10px] font-bold text-blue-900 uppercase">
                                      + Thêm bài mới vào chủ đề này:
                                    </div>
                                    <input
                                      type="text"
                                      placeholder="Tên bài học / nội dung..."
                                      value={quickAddName}
                                      onChange={(e) => setQuickAddName(e.target.value)}
                                      className="w-full px-2 py-1 bg-white border border-blue-300 rounded text-xs text-slate-800"
                                      autoFocus
                                      onKeyDown={(e) => {
                                        if (e.key === 'Enter') handleConfirmQuickAddUnit(item.topicName);
                                        if (e.key === 'Escape') setQuickAddTopic(null);
                                      }}
                                    />
                                    <div className="flex items-center justify-between gap-1">
                                      <div className="flex items-center gap-1 bg-white border border-blue-200 rounded px-1.5 py-0.5">
                                        <input
                                          type="number"
                                          step="0.25"
                                          min="0"
                                          max="10"
                                          value={quickAddScore}
                                          onChange={(e) => setQuickAddScore(e.target.value)}
                                          className="w-10 text-center font-bold text-blue-900 text-xs"
                                        />
                                        <span className="text-[10px] text-slate-500 font-bold">đ</span>
                                      </div>
                                      <div className="flex items-center gap-1">
                                        <button
                                          type="button"
                                          onClick={() => handleConfirmQuickAddUnit(item.topicName)}
                                          className="px-2 py-1 bg-emerald-600 hover:bg-emerald-700 text-white rounded text-[10px] font-bold cursor-pointer"
                                        >
                                          Thêm
                                        </button>
                                        <button
                                          type="button"
                                          onClick={() => setQuickAddTopic(null)}
                                          className="px-2 py-1 bg-slate-200 hover:bg-slate-300 text-slate-700 rounded text-[10px] cursor-pointer"
                                        >
                                          Đóng
                                        </button>
                                      </div>
                                    </div>
                                  </div>
                                )}
                              </div>
                            )}
                          </td>
                        )}

                        {/* Cột Nội dung */}
                        <td className="p-2.5 border border-slate-200 text-left text-slate-800">
                          {editingUnitId?.id === item.id ? (
                            <div className="space-y-1.5">
                              <input
                                type="text"
                                value={editingUnitId.draftName}
                                onChange={(e) =>
                                  setEditingUnitId({ ...editingUnitId, draftName: e.target.value })
                                }
                                onKeyDown={(e) => {
                                  if (e.key === 'Enter') handleSaveUnitName();
                                  if (e.key === 'Escape') setEditingUnitId(null);
                                }}
                                className="w-full px-2 py-1 bg-white border border-blue-400 rounded text-xs font-semibold text-slate-900 focus:outline-hidden"
                                autoFocus
                              />
                              <div className="flex items-center gap-1">
                                <button
                                  type="button"
                                  onClick={handleSaveUnitName}
                                  className="px-2 py-0.5 bg-blue-600 text-white rounded text-[10px] font-bold hover:bg-blue-700 cursor-pointer"
                                >
                                  Lưu
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setEditingUnitId(null)}
                                  className="px-2 py-0.5 bg-slate-200 text-slate-700 rounded text-[10px] font-medium hover:bg-slate-300 cursor-pointer"
                                >
                                  Hủy
                                </button>
                              </div>
                            </div>
                          ) : (
                            <div className="flex items-center justify-between gap-2 group">
                              <div className="flex items-center gap-1.5 flex-1 min-w-0">
                                <span className="font-semibold text-slate-800 break-words">{item.unitName}</span>
                                <button
                                  type="button"
                                  onClick={() => handleStartEditUnit(item)}
                                  className="opacity-0 group-hover:opacity-100 p-0.5 text-slate-400 hover:text-blue-600 rounded transition-opacity cursor-pointer shrink-0"
                                  title="Đổi tên nội dung này"
                                >
                                  <Edit2 className="w-3.5 h-3.5" />
                                </button>
                              </div>
                              <span className="text-[10px] text-emerald-700 bg-emerald-50 px-1.5 py-0.5 rounded font-medium shrink-0 border border-emerald-200">
                                ✓ GDPT 2018
                              </span>
                            </div>
                          )}
                        </td>

                        {/* Cột Điểm tương ứng */}
                        <td className="p-2 border border-slate-200 text-center bg-blue-50/20">
                          <div className="flex flex-col items-center gap-1">
                            <div className="inline-flex items-center gap-1 bg-white border border-blue-200 rounded px-2 py-1 shadow-2xs">
                              <input
                                type="number"
                                step="0.25"
                                min="0"
                                max="10"
                                value={item.allocatedScore ?? 0}
                                onChange={(e) =>
                                  handleUpdateStagedItemScore(item.id, parseFloat(e.target.value) || 0)
                                }
                                className="w-14 text-center font-black text-blue-900 bg-transparent text-xs focus:outline-hidden"
                              />
                              <span className="text-[11px] font-bold text-slate-500">đ</span>
                            </div>
                            {plan.scoreSettings.enableSubSubjects && (
                              <button
                                type="button"
                                onClick={handleQuickAddSubSubject}
                                className="text-[10px] px-1.5 py-0.5 rounded bg-indigo-50 hover:bg-indigo-100 text-indigo-700 border border-indigo-200 font-bold cursor-pointer"
                                title="Thêm phân môn mới"
                              >
                                + Thêm phân môn
                              </button>
                            )}
                          </div>
                        </td>

                        {/* Cột Chia điểm từng loại câu hỏi theo từng nội dung */}
                        <td className="p-2 border border-slate-200 text-left bg-slate-50/30">
                          {(() => {
                            const b = getItemScoreBreakdown(item);
                            const hasAny = b.mcCount > 0 || b.tfSubCount > 0 || b.saCount > 0 || b.esCount > 0;
                            if (!hasAny) {
                              return (
                                <span className="text-[10px] text-slate-400 italic">
                                  Chưa phân bổ câu hỏi (dự kiến {item.allocatedScore ?? 0}đ)
                                </span>
                              );
                            }
                            return (
                              <div className="flex flex-wrap items-center gap-1">
                                {showMC && b.mcCount > 0 && (
                                  <span className="text-[10px] px-1.5 py-0.5 rounded bg-blue-100 text-blue-900 font-semibold border border-blue-200">
                                    TN 4LC: <strong>{b.mcPts.toFixed(2).replace('.', ',')}đ</strong> ({b.mcCount}c)
                                  </span>
                                )}
                                {showTF && b.tfSubCount > 0 && (
                                  <span className="text-[10px] px-1.5 py-0.5 rounded bg-indigo-100 text-indigo-900 font-semibold border border-indigo-200">
                                    Đúng-Sai: <strong>{b.tfPts.toFixed(2).replace('.', ',')}đ</strong> ({b.tfSubCount} ý)
                                  </span>
                                )}
                                {showSA && b.saCount > 0 && (
                                  <span className="text-[10px] px-1.5 py-0.5 rounded bg-purple-100 text-purple-900 font-semibold border border-purple-200">
                                    Trả lời ngắn: <strong>{b.saPts.toFixed(2).replace('.', ',')}đ</strong> ({b.saCount}c)
                                  </span>
                                )}
                                {showES && b.esCount > 0 && (
                                  <span className="text-[10px] px-1.5 py-0.5 rounded bg-emerald-100 text-emerald-900 font-semibold border border-emerald-200">
                                    Tự luận: <strong>{b.esPts.toFixed(2).replace('.', ',')}đ</strong> ({b.esCount}c)
                                  </span>
                                )}
                              </div>
                            );
                          })()}
                        </td>

                        {/* Thao tác */}
                        <td className="p-2 border border-slate-200 text-center">
                          <div className="flex items-center justify-center gap-1">
                            <button
                              type="button"
                              onClick={() => onEditUnit(item, 'matrix')}
                              className="p-1 text-slate-400 hover:text-blue-600 hover:bg-blue-50 rounded-md transition-colors cursor-pointer"
                              title="Chỉnh sửa chi tiết số câu & YCCĐ theo GDPT 2018"
                            >
                              <Edit2 className="w-4 h-4" />
                            </button>
                            <button
                              type="button"
                              onClick={() => handleRemoveStagedItem(item.id)}
                              className="p-1 text-slate-400 hover:text-red-600 hover:bg-red-50 rounded-md transition-colors cursor-pointer"
                              title="Xóa nội dung này khỏi bảng"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>

                  {/* Chân bảng: Tổng kết điểm */}
                  <tfoot>
                    <tr className="bg-slate-100 font-bold border-t-2 border-slate-300">
                      <td colSpan={3} className="p-2.5 text-left pl-4 text-slate-900">
                        Tổng điểm các nội dung đã lưu trong bảng:
                      </td>
                      <td className="p-2.5 text-center text-sm font-black text-blue-900 bg-blue-100/70 border-x border-slate-300">
                        {stagedScore.toFixed(2)} / {targetTotalScore.toFixed(1)} đ
                      </td>
                      <td className="p-2 text-center text-[11px] font-semibold text-slate-600 bg-slate-50">
                        Đã lưu {stagedItems.length} bài học
                      </td>
                      <td className="p-2.5 text-center">
                        {isScoreExact ? (
                          <span className="text-[11px] font-bold text-emerald-700 bg-emerald-100 px-1.5 py-0.5 rounded">
                            ✓ Đủ điểm
                          </span>
                        ) : isScoreUnder ? (
                          <span className="text-[11px] font-bold text-amber-700 bg-amber-100 px-1.5 py-0.5 rounded">
                            Thiếu {scoreDiff.toFixed(2)}đ
                          </span>
                        ) : (
                          <span className="text-[11px] font-bold text-red-700 bg-red-100 px-1.5 py-0.5 rounded">
                            Thừa {Math.abs(scoreDiff).toFixed(2)}đ
                          </span>
                        )}
                      </td>
                    </tr>
                  </tfoot>
                </table>
              </div>
            )}
          </div>

          {/* CẢNH BÁO ĐIỂM & TIỆN ÍCH BÙ ĐIỂM */}
          {stagedItems.length > 0 && (isScoreUnder || isScoreOver) && (
            <div className="mt-3 p-3 rounded-xl border bg-white shadow-2xs flex flex-wrap items-center justify-between gap-2.5">
              <div className="flex items-center gap-2">
                <AlertTriangle className={`w-4 h-4 shrink-0 ${isScoreUnder ? 'text-amber-600' : 'text-red-600'}`} />
                <span className="text-xs font-semibold text-slate-700">
                  {isScoreUnder
                    ? `Tổng điểm hiện tại là ${stagedScore.toFixed(2)}đ (còn thiếu ${scoreDiff.toFixed(2)}đ so với tổng ${targetTotalScore.toFixed(1)}đ).`
                    : `Tổng điểm hiện tại là ${stagedScore.toFixed(2)}đ (vượt quá ${Math.abs(scoreDiff).toFixed(2)}đ so với tổng ${targetTotalScore.toFixed(1)}đ).`}
                </span>
              </div>

              <div className="flex flex-wrap items-center gap-1.5 text-xs">
                {isScoreUnder && (
                  <>
                    <button
                      type="button"
                      onClick={handleAutoFillRemainingScore}
                      className="px-2.5 py-1 bg-amber-100 hover:bg-amber-200 text-amber-900 rounded-md font-semibold cursor-pointer transition-colors"
                    >
                      ⚡ Bù {scoreDiff.toFixed(2)}đ vào bài cuối
                    </button>
                    <button
                      type="button"
                      onClick={handleDistributeScoreEqually}
                      className="px-2.5 py-1 bg-blue-50 hover:bg-blue-100 text-blue-800 rounded-md font-semibold cursor-pointer transition-colors border border-blue-200"
                    >
                      ⚡ Chia đều {targetTotalScore.toFixed(1)}đ cho {stagedItems.length} bài
                    </button>
                  </>
                )}
                {isScoreOver && (
                  <button
                    type="button"
                    onClick={handleNormalizeProportional}
                    className="px-2.5 py-1 bg-red-50 hover:bg-red-100 text-red-800 rounded-md font-semibold cursor-pointer transition-colors border border-red-200"
                  >
                    ⚡ Tự động quy đổi tỉ lệ về đúng {targetTotalScore.toFixed(1)}đ
                  </button>
                )}
              </div>
            </div>
          )}

          {/* CÁC NÚT CHỨC NĂNG LƯU VÀ THÊM CHỦ ĐỀ NẰM BÊN DƯỚI BẢNG */}
          <div className="mt-4 pt-3.5 border-t border-slate-200 flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2.5">
              {/* Nút Lưu */}
              <button
                type="button"
                onClick={handleSaveTopicToTable}
                className="inline-flex items-center justify-center gap-1.5 px-4 py-2.5 bg-emerald-600 hover:bg-emerald-700 active:bg-emerald-800 text-white font-bold text-xs rounded-xl shadow-xs transition-colors cursor-pointer"
                title="Lưu chủ đề và nội dung đang nhập vào bảng danh sách bên trên"
              >
                <Save className="w-4 h-4" />
                <span>Lưu chủ đề vào bảng</span>
              </button>

              {/* Nút Thêm chủ đề */}
              <button
                type="button"
                onClick={handleAddNewTopicClick}
                className="inline-flex items-center justify-center gap-1.5 px-4 py-2.5 bg-indigo-600 hover:bg-indigo-700 active:bg-indigo-800 text-white font-bold text-xs rounded-xl shadow-xs transition-colors cursor-pointer"
                title="Làm mới ô nhập để tiếp tục thêm chủ đề mới vào bảng"
              >
                <Plus className="w-4 h-4" />
                <span>Thêm chủ đề</span>
              </button>

              {/* Nút Làm mới đề thi */}
              {onResetToBlank && (
                <button
                  type="button"
                  id="btn-matrix-bottom-reset"
                  onClick={onResetToBlank}
                  className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2.5 bg-white hover:bg-red-50 text-slate-700 hover:text-red-700 font-bold text-xs rounded-xl border border-slate-300 hover:border-red-300 shadow-2xs transition-colors cursor-pointer"
                  title="Làm mới để bắt đầu tạo ma trận đề kiểm tra mới"
                >
                  <RotateCcw className="w-4 h-4 text-slate-500 hover:text-red-600" />
                  <span>Làm mới đề thi</span>
                </button>
              )}
            </div>

            {/* Nút Tạo ma trận mới */}
            <div className="flex flex-wrap items-center gap-2">
              {plan.items.length > 0 && (
                <button
                  type="button"
                  id="btn-matrix-bottom-save"
                  onClick={handleSaveMatrixChanges}
                  className={`w-full sm:w-auto inline-flex items-center justify-center gap-1.5 px-4 py-2.5 text-xs font-bold rounded-xl shadow-xs transition-colors cursor-pointer ${
                    hasLocalManualEdits || hasManualEdits
                      ? 'bg-emerald-600 hover:bg-emerald-700 text-white ring-2 ring-emerald-300 animate-pulse-subtle'
                      : 'bg-white hover:bg-emerald-50 text-emerald-800 border border-emerald-300'
                  }`}
                  title="Lưu các nội dung chỉnh sửa thủ công trên ma trận"
                >
                  <Save className="w-4 h-4" />
                  <span>Lưu thay đổi ma trận</span>
                  {(hasLocalManualEdits || hasManualEdits) && (
                    <span className="w-2 h-2 rounded-full bg-amber-300"></span>
                  )}
                </button>
              )}

              <button
                type="button"
                id="btn-confirm-generate-matrix"
                onClick={handleTriggerGenerateOrUpdate}
                className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-6 py-2.5 bg-blue-600 hover:bg-blue-700 active:bg-blue-800 text-white font-bold text-xs rounded-xl shadow-md transition-colors cursor-pointer"
                title={plan.items.length > 0 ? "Thiết kế phương án ma trận mới luân chuyển các bài học" : "Xác nhận cấu hình & Tạo Ma trận, Bản đặc tả"}
              >
                <Sparkles className="w-4 h-4 text-amber-300" />
                <span>
                  {plan.items.length > 0
                    ? '✨ Tạo ma trận mới'
                    : '✨ Xác nhận cấu hình & Tạo Ma trận, Bản đặc tả'}
                </span>
              </button>
            </div>
          </div>
        </div>

      {/* MODAL CẢNH BÁO KHI TẠO MA TRẬN MỚI SẼ MẤT NỘI DUNG CHỈNH SỬA THỦ CÔNG */}
      {showConfirmOverwriteModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs">
          <div className="bg-white rounded-2xl shadow-xl border border-slate-200 w-full max-w-md p-5 text-slate-800 animate-in fade-in zoom-in-95 duration-150">
            <div className="flex items-center gap-3 mb-3">
              <div className="w-10 h-10 rounded-xl bg-amber-100 text-amber-700 flex items-center justify-center shrink-0">
                <AlertTriangle className="w-5 h-5" />
              </div>
              <div>
                <h3 className="text-sm font-bold text-slate-900">Xác nhận tạo ma trận mới</h3>
                <p className="text-xs text-amber-700 font-semibold">Thiết kế phương án phân bổ mới</p>
              </div>
            </div>

            <div className="text-xs text-slate-600 mb-4 leading-relaxed bg-amber-50/80 p-3.5 rounded-xl border border-amber-200">
              <p className="font-bold text-amber-950 mb-1.5 flex items-center gap-1.5">
                <span>⚠️ Thầy/cô có chắc chắn muốn tạo ma trận mới không?</span>
              </p>
              <p className="text-slate-700 leading-relaxed">
                Hệ thống nhận thấy bạn đã có <strong>nội dung chỉnh sửa thủ công</strong> (số câu hỏi, mức độ đánh giá hoặc điểm tự luận) trong Bảng ma trận hoặc Bản đặc tả trước đó.
              </p>
              <p className="text-red-700 font-bold mt-2 leading-relaxed">
                Khi tạo ma trận mới, hệ thống sẽ thiết kế phương án phân bổ mới cho các bài học và các nội dung chỉnh sửa thủ công trước đó sẽ được tính toán lại theo cấu hình ban đầu.
              </p>
            </div>

            <div className="flex flex-col sm:flex-row items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setShowConfirmOverwriteModal(false)}
                className="w-full sm:w-auto px-4 py-2 text-xs font-semibold text-slate-600 hover:text-slate-800 bg-slate-100 hover:bg-slate-200 rounded-lg transition-colors cursor-pointer"
              >
                Hủy bỏ (Giữ nội dung đã sửa)
              </button>
              <button
                type="button"
                onClick={() => {
                  setShowConfirmOverwriteModal(false);
                  handleGenerateNewMatrixVariant();
                }}
                className="w-full sm:w-auto inline-flex items-center justify-center gap-1.5 px-4 py-2 text-xs font-bold text-white bg-blue-600 hover:bg-blue-700 active:bg-blue-800 rounded-lg shadow-xs transition-colors cursor-pointer"
              >
                <Sparkles className="w-4 h-4 text-amber-300" />
                <span>Xác nhận tạo ma trận mới</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* MODAL XÁC NHẬN KHI LƯU CÓ SAI LỆCH VỚI CÀI ĐẶT BAN ĐẦU */}
      {discrepancyModalData && (
        <div className="fixed inset-0 z-60 flex items-center justify-center p-4 bg-slate-950/70 backdrop-blur-xs">
          <div className="bg-white rounded-2xl shadow-2xl border-2 border-amber-400 w-full max-w-lg p-5 text-slate-800 animate-in fade-in zoom-in-95 duration-200">
            <div className="flex items-start gap-3 mb-3">
              <div className="w-10 h-10 rounded-xl bg-amber-100 text-amber-700 flex items-center justify-center shrink-0">
                <AlertTriangle className="w-6 h-6 text-amber-600" />
              </div>
              <div>
                <h4 className="text-sm font-bold text-slate-900">
                  Phát hiện thông số chưa khớp với Cài đặt ban đầu!
                </h4>
                <p className="text-xs text-amber-800 font-semibold mt-0.5">
                  Tổng điểm, phần trăm hoặc tỉ lệ khác với thiết lập ban đầu
                </p>
              </div>
            </div>

            {/* Bảng chi tiết so sánh */}
            <div className="bg-slate-50 border border-slate-200 rounded-xl p-3 my-3 text-xs space-y-2">
              <div className="font-bold text-slate-800 text-[11px] uppercase tracking-tight border-b pb-1">
                Chi tiết so sánh (Hiện tại vs Cài đặt ban đầu):
              </div>

              {/* Tổng điểm */}
              <div className="flex items-center justify-between py-0.5">
                <span className="font-medium text-slate-700">Tổng điểm:</span>
                <span className={`font-bold ${discrepancyModalData.totalScore.isMismatch ? 'text-red-700' : 'text-emerald-700'}`}>
                  {discrepancyModalData.totalScore.actual} đ / {discrepancyModalData.totalScore.target} đ{' '}
                  {discrepancyModalData.totalScore.isMismatch && (
                    <span className="text-[10px] ml-1 px-1.5 py-0.5 rounded font-bold bg-red-100 text-red-700">
                      {discrepancyModalData.totalScore.diff > 0 ? `+${discrepancyModalData.totalScore.diff}đ (Thừa)` : `${discrepancyModalData.totalScore.diff}đ (Thiếu)`}
                    </span>
                  )}
                </span>
              </div>

              {/* Tỉ lệ nhận thức */}
              <div className="flex items-center justify-between py-0.5 border-t border-slate-200/60 pt-1">
                <span className="font-medium text-slate-700">Tỉ lệ Nhận biết - Thông hiểu - Vận dụng:</span>
                <span className="font-bold text-slate-900 text-[11px]">
                  {discrepancyModalData.cognitiveRatios.recognition.actual}% - {discrepancyModalData.cognitiveRatios.comprehension.actual}% - {discrepancyModalData.cognitiveRatios.application.actual}%
                  <span className="text-slate-400 font-normal ml-1">
                    (chuẩn: {discrepancyModalData.cognitiveRatios.recognition.target}% - {discrepancyModalData.cognitiveRatios.comprehension.target}% - {discrepancyModalData.cognitiveRatios.application.target}%)
                  </span>
                </span>
              </div>

              {/* Điểm các phần */}
              <div className="grid grid-cols-2 gap-2 border-t border-slate-200/60 pt-1 text-[11px]">
                <div>
                  <span className="text-slate-600">I. Nhiều lựa chọn: </span>
                  <span className={discrepancyModalData.formatScores.multipleChoice.isMismatch ? 'text-red-700 font-bold' : 'text-blue-900 font-bold'}>
                    {discrepancyModalData.formatScores.multipleChoice.actual}đ / {discrepancyModalData.formatScores.multipleChoice.target}đ
                  </span>
                </div>
                <div>
                  <span className="text-slate-600">II. Đúng - Sai: </span>
                  <span className={discrepancyModalData.formatScores.trueFalse.isMismatch ? 'text-red-700 font-bold' : 'text-indigo-900 font-bold'}>
                    {discrepancyModalData.formatScores.trueFalse.actual}đ / {discrepancyModalData.formatScores.trueFalse.target}đ
                  </span>
                </div>
                <div>
                  <span className="text-slate-600">III. Trả lời ngắn: </span>
                  <span className={discrepancyModalData.formatScores.shortAnswer.isMismatch ? 'text-red-700 font-bold' : 'text-purple-900 font-bold'}>
                    {discrepancyModalData.formatScores.shortAnswer.actual}đ / {discrepancyModalData.formatScores.shortAnswer.target}đ
                  </span>
                </div>
                <div>
                  <span className="text-slate-600">IV. Tự luận: </span>
                  <span className={discrepancyModalData.formatScores.essay.isMismatch ? 'text-red-700 font-bold' : 'text-emerald-900 font-bold'}>
                    {discrepancyModalData.formatScores.essay.actual}đ / {discrepancyModalData.formatScores.essay.target}đ
                  </span>
                </div>
              </div>

              {/* Gợi ý cụ thể */}
              {discrepancyModalData.suggestions.length > 0 && (
                <div className="mt-2 pt-2 border-t border-slate-200">
                  <div className="font-bold text-slate-700 text-[10px] uppercase mb-1">Gợi ý cần chỉnh sửa:</div>
                  <ul className="text-[11px] text-red-700 space-y-1 list-disc pl-4">
                    {discrepancyModalData.suggestions.map((sug, sIdx) => (
                      <li key={sIdx}>{sug}</li>
                    ))}
                  </ul>
                </div>
              )}
            </div>

            <p className="text-xs text-slate-600 mb-4 leading-relaxed">
              Thầy/cô muốn tiếp tục lưu thay đổi này hay quay lại chỉnh sửa để điều chỉnh các phần đang bị lệch?
            </p>

            {/* 2 NÚT BẤM THEO ĐÚNG YÊU CẦU CỦA NGƯỜI DÙNG */}
            <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-end gap-2">
              <button
                type="button"
                onClick={handleReturnToEdit}
                className="inline-flex items-center justify-center gap-1.5 px-4 py-2 text-xs font-bold text-red-700 bg-red-50 hover:bg-red-100 border border-red-300 rounded-lg transition-colors cursor-pointer"
              >
                <AlertTriangle className="w-3.5 h-3.5" />
                <span>Quay lại chỉnh sửa (Tô đỏ gợi ý)</span>
              </button>
              <button
                type="button"
                onClick={handleConfirmSaveDespiteDiscrepancy}
                className="px-4 py-2 text-xs font-bold text-white bg-blue-600 hover:bg-blue-700 rounded-lg shadow-xs transition-colors cursor-pointer text-center"
              >
                Tiếp tục lưu
              </button>
            </div>
          </div>
        </div>
      )}

      {/* MODAL CẢNH BÁO KHI TỔNG ĐIỂM CHƯA KHỚP 10 ĐIỂM */}
      {showConfirmScoreModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs">
          <div className="bg-white rounded-2xl shadow-xl border border-slate-200 w-full max-w-md p-5 text-xs">
            <div className="flex items-center gap-2 text-amber-600 font-bold text-sm mb-2">
              <AlertTriangle className="w-5 h-5" />
              <span>Cảnh báo điểm số chưa khớp tổng điểm cài đặt</span>
            </div>
            <p className="text-slate-600 mb-3 leading-relaxed">
              Tổng điểm các nội dung bạn đã lưu là <strong>{stagedScore.toFixed(2)} điểm</strong>,{' '}
              {scoreDiff > 0
                ? `còn thiếu ${scoreDiff.toFixed(2)} điểm`
                : `vượt quá ${Math.abs(scoreDiff).toFixed(2)} điểm`}{' '}
              so với tổng điểm cài đặt trước đó (<strong>{targetTotalScore.toFixed(1)} điểm</strong>).
            </p>
            <p className="text-slate-500 mb-4">
              Bạn có muốn hệ thống <strong>tự động cân đối tỉ lệ điểm</strong> để tròn đúng {targetTotalScore.toFixed(1)} điểm và tạo ma trận ngay không?
            </p>

            <div className="flex flex-col gap-2">
              <button
                type="button"
                onClick={() => handleConfirmAndGenerateMatrix(true)}
                className="w-full py-2.5 px-4 bg-blue-600 hover:bg-blue-700 text-white font-bold rounded-lg text-center cursor-pointer transition-colors"
              >
                ✓ Tự động cân đối điểm về {targetTotalScore.toFixed(1)}đ & Tạo ngay
              </button>
              <button
                type="button"
                onClick={() => {
                  setShowConfirmScoreModal(false);
                  handleConfirmAndGenerateMatrix(true);
                }}
                className="w-full py-2 px-4 bg-slate-100 hover:bg-slate-200 text-slate-700 font-semibold rounded-lg text-center cursor-pointer transition-colors"
              >
                Vẫn tiếp tục tạo với {stagedScore.toFixed(2)} điểm
              </button>
              <button
                type="button"
                onClick={() => setShowConfirmScoreModal(false)}
                className="w-full py-2 px-4 text-slate-500 hover:text-slate-800 text-center cursor-pointer"
              >
                Quay lại điều chỉnh điểm
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Main Matrix Table or Empty State */}
      {plan.items.length === 0 ? (
        <div className="p-10 text-center bg-white border-t border-slate-200">
          <div className="w-14 h-14 mx-auto mb-3.5 rounded-2xl bg-blue-50 flex items-center justify-center text-blue-600 border border-blue-100 shadow-2xs">
            <TableProperties className="w-7 h-7" />
          </div>
          <h3 className="text-sm font-bold text-slate-800">Chưa tạo ma trận đề kiểm tra</h3>
          <p className="text-xs text-slate-500 max-w-md mx-auto mt-1 mb-4 leading-relaxed">
            {stagedItems.length > 0
              ? `Bạn đã có ${stagedItems.length} bài học trong bảng danh sách bên trên. Hãy bấm nút tạo ma trận bên dưới để hoàn tất!`
              : 'Vui lòng nhập Chủ đề và Nội dung kiến thức, bấm "Lưu" để đưa vào bảng, sau đó bấm "Xác nhận cấu hình & Tạo Ma trận, Bản đặc tả" để hoàn tất.'}
          </p>
          <div className="flex flex-wrap items-center justify-center gap-2">
            {stagedItems.length > 0 && (
              <button
                type="button"
                id="btn-empty-state-generate"
                onClick={() => handleConfirmAndGenerateMatrix(true)}
                className="inline-flex items-center gap-1.5 px-5 py-2.5 text-xs font-bold text-white bg-blue-600 hover:bg-blue-700 active:bg-blue-800 rounded-xl shadow-md transition-colors cursor-pointer"
              >
                <Sparkles className="w-4 h-4 text-amber-300" />
                <span>✨ Bấm để tạo Ma trận & Bản đặc tả ngay ({stagedItems.length} bài học)</span>
              </button>
            )}
            {!showAddTopicForm && (
              <button
                type="button"
                onClick={() => setShowAddTopicForm(true)}
                className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-bold text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg transition-colors cursor-pointer"
              >
                <PlusCircle className="w-4 h-4 text-blue-600" />
                <span>Mở khung cấu hình chủ đề</span>
              </button>
            )}
          </div>
        </div>
      ) : (() => {
        const liveDiscrepancy = checkMatrixDiscrepancy(plan);

        return (
        <>
          {/* BANNER TÔ ĐỎ GỢI Ý KHI NGƯỜI DÙNG QUAY LẠI CHỈNH SỬA */}
          {showRedHighlights && liveDiscrepancy.hasDiscrepancy && (
            <div className="m-4 p-4 rounded-xl bg-red-50 border-2 border-red-500 shadow-md text-red-950 animate-in fade-in duration-200">
              <div className="flex flex-col sm:flex-row items-start justify-between gap-3">
                <div className="flex items-start gap-2.5">
                  <div className="p-2 bg-red-100 rounded-lg text-red-700 shrink-0 mt-0.5">
                    <AlertTriangle className="w-5 h-5 text-red-600" />
                  </div>
                  <div>
                    <h4 className="font-black text-sm text-red-900 flex items-center gap-2">
                      <span>⚠️ CẦN XEM VÀ CHỈNH SỬA LẠI CÁC PHẦN ĐANG TÔ ĐỎ:</span>
                    </h4>
                    <p className="text-xs text-red-800 mt-0.5 font-medium">
                      Các cột mức độ, thang điểm hoặc ô tổng điểm bị lệch so với Cài đặt ban đầu ({targetTotalScore.toFixed(1)}đ, {plan.scoreSettings.ratioRecognition}%-{plan.scoreSettings.ratioComprehension}%-{plan.scoreSettings.ratioApplication}%).
                    </p>
                    <ul className="text-xs text-red-900 mt-2 space-y-1 list-disc pl-5">
                      {liveDiscrepancy.suggestions.map((sug, sIdx) => (
                        <li key={sIdx} className="leading-relaxed font-semibold">
                          {sug}
                        </li>
                      ))}
                    </ul>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2 shrink-0 self-end sm:self-start">
                  <button
                    type="button"
                    onClick={() => handleConfirmAndGenerateMatrix(true)}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-bold text-white bg-blue-600 hover:bg-blue-700 rounded-lg shadow-2xs transition-colors cursor-pointer"
                    title="Tự động chia đều lại câu hỏi theo đúng chuẩn ban đầu"
                  >
                    <Sparkles className="w-3.5 h-3.5 text-amber-300" />
                    <span>Tự động cân bằng chuẩn</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setShowRedHighlights(false)}
                    className="px-3 py-1.5 text-xs font-semibold text-slate-600 hover:text-slate-800 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 transition-colors cursor-pointer"
                  >
                    Ẩn tô đỏ
                  </button>
                </div>
              </div>
            </div>
          )}

          {/* THANH THAO TÁC TRÊN BẢNG MA TRẬN */}
          <div className="px-4 py-3 bg-slate-50 border-y border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <span className="font-extrabold text-xs text-slate-800 uppercase tracking-tight">
                Bảng Ma trận ({plan.items.length} bài học, {totals.grandTotalQuestions} câu)
              </span>
              {(hasLocalManualEdits || hasManualEdits) && (
                <span className="text-[10px] px-2 py-0.5 rounded-full font-bold bg-amber-100 text-amber-800 border border-amber-300 animate-pulse-subtle">
                  Có chỉnh sửa thủ công
                </span>
              )}
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={handleSaveMatrixChanges}
                className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-bold rounded-lg shadow-xs transition-colors cursor-pointer ${
                  hasLocalManualEdits || hasManualEdits
                    ? 'bg-emerald-600 hover:bg-emerald-700 text-white ring-2 ring-emerald-300 animate-pulse-subtle'
                    : 'bg-white hover:bg-emerald-50 text-emerald-800 border border-emerald-300'
                }`}
                title="Lưu các nội dung thầy/cô đã chỉnh sửa trên Ma trận"
              >
                <Save className="w-4 h-4" />
                <span>Lưu thay đổi ma trận</span>
              </button>

              <button
                type="button"
                onClick={handleTriggerGenerateOrUpdate}
                className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-bold text-white bg-blue-600 hover:bg-blue-700 rounded-lg shadow-xs transition-colors cursor-pointer"
                title="Thiết kế phương án ma trận mới"
              >
                <Sparkles className="w-3.5 h-3.5 text-amber-300" />
                <span>✨ Tạo ma trận mới</span>
              </button>
            </div>
          </div>

          <div id="matrix-table-results" className="overflow-x-auto">
            <table className="w-full text-xs border-collapse text-center">
              <thead>
                {/* Header Row 1 */}
                <tr className="bg-slate-100 text-slate-800 font-bold border-b border-slate-300">
                  <th rowSpan={3} className="p-2 border border-slate-300 w-10">TT</th>
                  <th rowSpan={3} className="p-2 border border-slate-300 min-w-[140px] text-left">Chủ đề/Chương</th>
                  <th rowSpan={3} className="p-2 border border-slate-300 min-w-[170px] text-left">Nội dung/đơn vị kiến thức</th>
                  <th colSpan={totalEvalColSpan} className="p-2 border border-slate-300 bg-slate-200 text-slate-900">
                    Mức độ đánh giá
                  </th>
                  <th colSpan={activeLevels.length} rowSpan={2} className="p-2 border border-slate-300 bg-slate-200">
                    Tổng số câu
                  </th>
                  <th rowSpan={3} className={`p-2 border border-slate-300 w-20 font-bold ${
                    showRedHighlights && liveDiscrepancy.highlightHints.highlightTotalScore
                      ? 'bg-red-100 border-red-500 text-red-950 ring-2 ring-red-400'
                      : 'bg-blue-100/70 text-blue-950'
                  }`}>
                    Tổng điểm
                  </th>
                  <th rowSpan={3} className="p-2 border border-slate-300 w-16 bg-slate-100">
                    Tỉ lệ % điểm
                  </th>
                  <th rowSpan={3} className="p-2 border border-slate-300 w-20 print:hidden">
                    Thao tác
                  </th>
                </tr>

                {/* Header Row 2: TNKQ vs Tự Luận (only if active) */}
                <tr className="bg-slate-50 text-slate-800 font-semibold border-b border-slate-300">
                  {tnkqColSpan > 0 && (
                    <th colSpan={tnkqColSpan} className="p-1.5 border border-slate-300 bg-blue-50/60 text-blue-900">
                      TNKQ
                    </th>
                  )}
                  {essayColSpan > 0 && (
                    <th colSpan={essayColSpan} className="p-1.5 border border-slate-300 bg-emerald-50/60 text-emerald-900">
                      Tự luận
                    </th>
                  )}
                  {totalEvalColSpan === 0 && (
                    <th className="p-1.5 border border-slate-300 text-slate-400">Không có câu hỏi</th>
                  )}
                </tr>

                {/* Header Row 3: Question Formats & Sub-columns */}
                <tr className="bg-slate-50 text-slate-700 font-medium border-b border-slate-300 text-[11px]">
                  {activeFormats.map((f) => {
                    const isFormatMismatch = showRedHighlights && liveDiscrepancy.formatScores[f.key]?.isMismatch;
                    return (
                      <th
                        key={f.key}
                        colSpan={activeLevels.length}
                        className={`p-1 border border-slate-300 transition-all ${
                          isFormatMismatch
                            ? 'bg-red-100 border-2 border-red-500 ring-1 ring-red-400'
                            : f.bgSubHeader
                        }`}
                      >
                        <div className={`font-bold flex items-center justify-center gap-1 ${
                          isFormatMismatch ? 'text-red-950' : f.textColor
                        }`}>
                          <span>{f.label}</span>
                          {isFormatMismatch && (
                            <span className="text-[9px] bg-red-200 text-red-900 px-1 py-0.2 rounded font-black">
                              ⚠️ Lệch
                            </span>
                          )}
                        </div>
                        <div
                          className="grid text-[10px] text-slate-500 pt-0.5 border-t border-slate-200"
                          style={{ gridTemplateColumns: `repeat(${activeLevels.length}, minmax(0, 1fr))` }}
                        >
                          {activeLevels.map((lvl) => (
                            <span
                              key={lvl}
                              title={
                                lvl === 'recognition'
                                  ? 'Nhận biết'
                                  : lvl === 'comprehension'
                                  ? 'Thông hiểu'
                                  : 'Vận dụng'
                              }
                            >
                              {lvl === 'recognition' ? 'Biết' : lvl === 'comprehension' ? 'Hiểu' : 'VD'}
                            </span>
                          ))}
                        </div>
                      </th>
                    );
                  })}

                  {/* Sub-columns under "Tổng" */}
                  {activeLevels.map((lvl) => {
                    const isLevelMismatch =
                      showRedHighlights &&
                      liveDiscrepancy.highlightHints[
                        lvl === 'recognition'
                          ? 'highlightRecognition'
                          : lvl === 'comprehension'
                          ? 'highlightComprehension'
                          : 'highlightApplication'
                      ];

                    return (
                      <th
                        key={`total-head-${lvl}`}
                        className={`p-1 border border-slate-300 font-bold w-10 transition-all ${
                          isLevelMismatch
                            ? 'bg-red-200 border-2 border-red-500 text-red-950 ring-1 ring-red-400 font-black'
                            : lvl === 'recognition'
                            ? 'bg-amber-50 text-amber-950'
                            : lvl === 'comprehension'
                            ? 'bg-sky-50 text-sky-950'
                            : 'bg-rose-50 text-rose-950'
                        }`}
                      >
                        {lvl === 'recognition' ? 'Biết' : lvl === 'comprehension' ? 'Hiểu' : 'VD'}
                        {isLevelMismatch && <span className="block text-[8px] text-red-800">⚠️</span>}
                      </th>
                    );
                  })}
                </tr>
              </thead>

              <tbody className="divide-y divide-slate-200 text-slate-800">
                {plan.items.map((item, idx) => {
                  const prevSub = idx > 0 ? (plan.items[idx - 1].subSubject || '').trim() : '';
                  const currSub = (item.subSubject || '').trim();
                  const showSubHeader =
                    Boolean(plan.scoreSettings.enableSubSubjects && currSub) &&
                    (idx === 0 || currSub.toLowerCase() !== prevSub.toLowerCase());

                  const subConfig = (plan.scoreSettings.subSubjects || []).find(
                    (s) => s.name.trim().toLowerCase() === currSub.toLowerCase()
                  );
                  const subItems = showSubHeader
                    ? plan.items.filter(
                        (it) => (it.subSubject || '').trim().toLowerCase() === currSub.toLowerCase()
                      )
                    : [];
                  const subTotalScore = subConfig
                    ? subConfig.totalScore
                    : Number(subItems.reduce((s, it) => s + getItemRowTotalScore(it), 0).toFixed(2));

                  const rowRec =
                    (showMC ? item.multipleChoice.recognition || 0 : 0) +
                    (showTF ? item.trueFalse.recognition || 0 : 0) +
                    (showSA ? item.shortAnswer.recognition || 0 : 0) +
                    (showES ? item.essay.recognition || 0 : 0);

                  const rowComp =
                    (showMC ? item.multipleChoice.comprehension || 0 : 0) +
                    (showTF ? item.trueFalse.comprehension || 0 : 0) +
                    (showSA ? item.shortAnswer.comprehension || 0 : 0) +
                    (showES ? item.essay.comprehension || 0 : 0);

                  const rowApp =
                    (showMC ? item.multipleChoice.application || 0 : 0) +
                    (showTF ? item.trueFalse.application || 0 : 0) +
                    (showSA ? item.shortAnswer.application || 0 : 0) +
                    (showES ? item.essay.application || 0 : 0);

                  return (
                    <React.Fragment key={item.id || idx}>
                      {showSubHeader && (
                        <tr className="bg-indigo-100/90 text-indigo-950 font-bold border-y-2 border-indigo-300">
                          <td
                            colSpan={3 + totalEvalColSpan + activeLevels.length}
                            className="p-2 text-left pl-3 border border-indigo-200"
                          >
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <span className="uppercase tracking-tight text-xs font-extrabold text-indigo-950">
                                PHÂN MÔN: {currSub}
                              </span>
                              <span className="text-[11px] font-semibold text-indigo-800 bg-white/80 px-2 py-0.5 rounded border border-indigo-200">
                                Tổng điểm phân môn: <strong>{subTotalScore}đ</strong>
                                {subConfig && (
                                  <>
                                    {' '}
                                    | TN: <strong>{subConfig.multipleChoiceCount} câu ({subConfig.multipleChoiceScore}đ)</strong> | TL:{' '}
                                    <strong>{subConfig.essayCount} câu ({subConfig.essayScore}đ)</strong>
                                  </>
                                )}
                              </span>
                            </div>
                          </td>
                          <td className="p-2 border border-indigo-200 text-center font-black text-indigo-950 bg-indigo-200/60">
                            {subTotalScore.toFixed(1).replace('.', ',')} đ
                          </td>
                          <td className="p-2 border border-indigo-200 text-center font-bold text-indigo-900">
                            {targetTotalScore > 0 ? `${Math.round((subTotalScore / targetTotalScore) * 100)}%` : '0%'}
                          </td>
                          <td className="p-1 border border-indigo-200 print:hidden" />
                        </tr>
                      )}
                      <tr className="hover:bg-slate-50/80 transition-colors">
                        {/* Topic Number */}
                        {topicSpans[idx] > 0 && (
                          <td
                            rowSpan={topicSpans[idx]}
                            className="p-2 border border-slate-200 font-bold text-slate-600 align-top bg-slate-50/40 text-center"
                          >
                            {topicOrderMap[idx]}
                          </td>
                        )}

                        {/* Topic */}
                        {topicSpans[idx] > 0 && (
                          <td
                            rowSpan={topicSpans[idx]}
                            className="p-2.5 border border-slate-200 text-left font-medium text-slate-900 align-top bg-slate-50/50"
                          >
                            {plan.scoreSettings.enableSubSubjects && item.subSubject && (
                              <div className="mb-1 inline-block px-1.5 py-0.5 rounded bg-indigo-100 text-indigo-800 text-[10px] font-bold border border-indigo-200">
                                {item.subSubject}
                              </div>
                            )}
                            <div className="font-bold text-slate-900 leading-snug">{item.topicName}</div>
                            {topicSpans[idx] > 1 && (
                              <div className="mt-1 inline-flex items-center gap-1 text-[10px] px-1.5 py-0.5 rounded bg-blue-100/80 text-blue-800 font-medium">
                                {topicSpans[idx]} nội dung kiến thức
                              </div>
                            )}
                          </td>
                        )}

                      {/* Unit Name & Allocated Score Pill */}
                      <td className="p-2 border border-slate-200 text-left text-slate-700">
                        <div className="flex items-center justify-between gap-1.5">
                          <span className="font-semibold text-slate-900">{item.unitName}</span>
                          {typeof item.allocatedScore === 'number' && (
                            <span className="px-1.5 py-0.5 rounded bg-blue-50 text-blue-800 font-bold text-[10px] shrink-0 border border-blue-200">
                              {item.allocatedScore} đ
                            </span>
                          )}
                        </div>
                      </td>

                      {/* Dynamic Format Cells */}
                      {activeFormats.map((f) =>
                        activeLevels.map((lvl) => {
                          if (f.key === 'essay') {
                            const essayCount = item.essay[lvl] || 0;
                            const essayPt =
                              item.essayScores?.[lvl] ??
                              (essayCount > 0
                                ? (() => {
                                    const ptMC = plan.scoreSettings.pointPerMC || 0.25;
                                    const ptTFSub = plan.scoreSettings.pointPerTF ? plan.scoreSettings.pointPerTF / 4 : 0.25;
                                    const ptSA = plan.scoreSettings.pointPerSA || 0.5;
                                    const otherPts =
                                      ((item.multipleChoice?.recognition || 0) + (item.multipleChoice?.comprehension || 0) + (item.multipleChoice?.application || 0)) * ptMC +
                                      ((item.trueFalse?.recognition || 0) + (item.trueFalse?.comprehension || 0) + (item.trueFalse?.application || 0)) * ptTFSub +
                                      ((item.shortAnswer?.recognition || 0) + (item.shortAnswer?.comprehension || 0) + (item.shortAnswer?.application || 0)) * ptSA;

                                    if (typeof item.allocatedScore === 'number' && item.allocatedScore > otherPts) {
                                      return Number(((item.allocatedScore - otherPts) / essayCount).toFixed(2));
                                    }

                                    const totalEsInExam = plan.items.reduce(
                                      (sum, it) => sum + (it.essay?.recognition || 0) + (it.essay?.comprehension || 0) + (it.essay?.application || 0),
                                      0
                                    );
                                    if (totalEsInExam > 0 && plan.scoreSettings.essayScore > 0) {
                                      return Number(((plan.scoreSettings.essayScore / totalEsInExam) * essayCount).toFixed(2));
                                    }
                                    return 1.0;
                                  })()
                                : 0);

                            return (
                              <td key={`${f.key}-${lvl}`} className={`p-1 border border-slate-200 ${f.bgCell}`}>
                                <div className="print:hidden flex items-center justify-center gap-0.5">
                                  <input
                                    type="number"
                                    min="0"
                                    value={essayCount || ''}
                                    onChange={(e) => {
                                      const newCount = parseInt(e.target.value) || 0;
                                      handleCellCountChange(item.id, 'essay', lvl, newCount);
                                      if (newCount > 0 && (!item.essayScores || item.essayScores[lvl] === undefined)) {
                                        handleEssayScoreChange(item.id, lvl, 1.0);
                                      }
                                    }}
                                    className="w-7 h-7 text-center font-bold text-emerald-950 bg-transparent hover:bg-white focus:bg-white border border-transparent focus:border-emerald-400 rounded focus:outline-hidden text-xs"
                                    title="Số câu tự luận"
                                  />
                                  {essayCount > 0 && (
                                    <div
                                      className="flex items-center text-[10px] text-emerald-800 font-bold bg-white/90 border border-emerald-300 px-1 py-0.5 rounded shadow-2xs"
                                      title="Điểm của câu tự luận này (bấm để sửa điểm)"
                                    >
                                      <span>(</span>
                                      <input
                                        type="number"
                                        step="0.25"
                                        min="0.25"
                                        value={essayPt}
                                        onChange={(e) =>
                                          handleEssayScoreChange(item.id, lvl, parseFloat(e.target.value) || 0)
                                        }
                                        className="w-7 text-center font-bold text-emerald-800 bg-transparent focus:outline-hidden"
                                      />
                                      <span>đ)</span>
                                    </div>
                                  )}
                                </div>
                                <div className="hidden print:block font-bold text-emerald-950">
                                  {essayCount > 0
                                    ? `${essayCount} (${essayPt.toFixed(1).replace('.0', '').replace('.', ',')}đ)`
                                    : ''}
                                </div>
                              </td>
                            );
                          }

                          return (
                            <td key={`${f.key}-${lvl}`} className={`p-1 border border-slate-200 ${f.bgCell}`}>
                              <input
                                type="number"
                                min="0"
                                value={item[f.key][lvl] || ''}
                                onChange={(e) =>
                                  handleCellCountChange(item.id, f.key, lvl, parseInt(e.target.value) || 0)
                                }
                                className="w-8 h-7 text-center font-semibold text-slate-900 bg-transparent hover:bg-white focus:bg-white border border-transparent focus:border-blue-400 rounded focus:outline-hidden"
                              />
                            </td>
                          );
                        })
                      )}

                      {/* Row Total Cells */}
                      {activeLevels.map((lvl) => {
                        const count = lvl === 'recognition' ? rowRec : lvl === 'comprehension' ? rowComp : rowApp;
                        const bgClass =
                          lvl === 'recognition'
                            ? 'bg-amber-50/40 text-amber-900'
                            : lvl === 'comprehension'
                            ? 'bg-sky-50/40 text-sky-900'
                            : 'bg-rose-50/40 text-rose-900';
                        return (
                          <td key={`row-total-${lvl}`} className={`p-1 border border-slate-200 font-bold ${bgClass}`}>
                            {count || ''}
                          </td>
                        );
                      })}

                      {/* Cột Tổng điểm theo từng nội dung (Trước cột Tỉ lệ % điểm) */}
                      <td className="p-1 border border-slate-200 font-black text-blue-900 bg-blue-50/50 text-center">
                        {getItemRowTotalScore(item).toFixed(1).replace('.', ',')} đ
                      </td>

                      {/* Row Points Ratio % */}
                      <td className="p-1 border border-slate-200 font-semibold text-slate-700 bg-slate-50/60">
                        {totals.pointsByFormat.total > 0
                          ? `${Math.round((getItemRowTotalScore(item) / totals.pointsByFormat.total) * 100)}%`
                          : targetTotalScore > 0
                          ? `${Math.round((getItemRowTotalScore(item) / targetTotalScore) * 100)}%`
                          : '0%'}
                      </td>

                      {/* Actions */}
                      <td className="p-1 border border-slate-200 print:hidden">
                        <div className="flex items-center justify-center gap-1">
                          <button
                            onClick={() => onEditUnit(item, 'matrix')}
                            className="p-1 text-slate-500 hover:text-blue-600 hover:bg-blue-50 rounded cursor-pointer"
                            title="Chỉnh sửa số câu, mức độ & thang điểm trên Ma trận"
                          >
                            <Edit2 className="w-3.5 h-3.5" />
                          </button>
                          <button
                            onClick={() => handleCloneItem(item)}
                            className="p-1 text-slate-500 hover:text-indigo-600 hover:bg-indigo-50 rounded cursor-pointer"
                            title="Nhân bản dòng này"
                          >
                            <Copy className="w-3.5 h-3.5" />
                          </button>
                          <button
                            onClick={() => handleDeleteItem(item.id)}
                            className="p-1 text-slate-400 hover:text-red-600 hover:bg-red-50 rounded cursor-pointer"
                            title="Xóa bài học này"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </td>
                    </tr>
                    </React.Fragment>
                  );
                })}

                {/* Bottom Summary Rows */}
                {/* 1. Tổng số câu */}
                <tr className="bg-slate-100 font-bold text-slate-900 border-t-2 border-slate-300">
                  <td colSpan={3} className="p-2 border border-slate-300 text-left font-bold pl-4">
                    Tổng số câu
                  </td>
                  {activeFormats.map((f) =>
                    activeLevels.map((lvl) => {
                      const val =
                        f.key === 'multipleChoice'
                          ? lvl === 'recognition' ? totals.mcRec : lvl === 'comprehension' ? totals.mcComp : totals.mcApp
                          : f.key === 'trueFalse'
                          ? lvl === 'recognition' ? totals.tfRec : lvl === 'comprehension' ? totals.tfComp : totals.tfApp
                          : f.key === 'shortAnswer'
                          ? lvl === 'recognition' ? totals.saRec : lvl === 'comprehension' ? totals.saComp : totals.saApp
                          : lvl === 'recognition' ? totals.esRec : lvl === 'comprehension' ? totals.esComp : totals.esApp;
                      return (
                        <td key={`sum-q-${f.key}-${lvl}`} className={`p-1 border border-slate-300 ${f.textColor}`}>
                          {val || ''}
                        </td>
                      );
                    })
                  )}

                  {/* Total Levels */}
                  {activeLevels.map((lvl) => {
                    const val = lvl === 'recognition' ? totals.totalRec : lvl === 'comprehension' ? totals.totalComp : totals.totalApp;
                    const bg =
                      lvl === 'recognition'
                        ? 'bg-amber-100 text-amber-950'
                        : lvl === 'comprehension'
                        ? 'bg-sky-100 text-sky-950'
                        : 'bg-rose-100 text-rose-950';
                    return (
                      <td key={`sum-lvl-${lvl}`} className={`p-1 border border-slate-300 ${bg}`}>
                        {val}
                      </td>
                    );
                  })}

                  <td className="p-1 border border-slate-300 bg-blue-100/70 text-blue-950 font-black text-center">
                    {totals.pointsByFormat.total.toFixed(1).replace('.', ',')} đ
                  </td>
                  <td className="p-1 border border-slate-300 bg-slate-200 text-slate-900 font-black">
                    100%
                  </td>
                  <td className="p-1 border border-slate-300 print:hidden" />
                </tr>

                {/* 2. Tổng điểm (theo mức độ của mỗi phần) */}
                <tr className="bg-amber-50/50 font-bold text-slate-900 border-t border-slate-300">
                  <td colSpan={3} className="p-2 border border-slate-300 text-left font-bold pl-4 text-slate-900">
                    Tổng điểm
                  </td>
                  {activeFormats.map((f) =>
                    activeLevels.map((lvl) => {
                      const pts =
                        totals.pointsByFormatAndLevel?.[f.key as keyof typeof totals.pointsByFormatAndLevel]?.[lvl] || 0;
                      return (
                        <td
                          key={`sum-pts-lvl-${f.key}-${lvl}`}
                          className={`p-1 border border-slate-300 font-bold text-center ${f.textColor}`}
                        >
                          {pts > 0 ? pts.toFixed(2) : ''}
                        </td>
                      );
                    })
                  )}

                  {/* Total points by Level (Nhận biết, Thông hiểu, Vận dụng) */}
                  {activeLevels.map((lvl) => {
                    const pts =
                      lvl === 'recognition'
                        ? totals.pointsByLevel.recognition
                        : lvl === 'comprehension'
                        ? totals.pointsByLevel.comprehension
                        : totals.pointsByLevel.application;
                    const bg =
                      lvl === 'recognition'
                        ? 'bg-amber-100 text-amber-950'
                        : lvl === 'comprehension'
                        ? 'bg-sky-100 text-sky-950'
                        : 'bg-rose-100 text-rose-950';
                    return (
                      <td key={`sum-pts-total-lvl-${lvl}`} className={`p-1 border border-slate-300 font-bold text-center ${bg}`}>
                        {pts > 0 ? pts.toFixed(2) : '0.00'}
                      </td>
                    );
                  })}

                  <td className="p-1 border border-slate-300 bg-blue-100 text-blue-900 font-black text-center">
                    {totals.pointsByFormat.total.toFixed(1).replace('.', ',')} đ
                  </td>
                  <td className="p-1 border border-slate-300 bg-slate-100 text-slate-800 font-bold text-center">
                    100%
                  </td>
                  <td className="p-1 border border-slate-300 print:hidden" />
                </tr>

                {/* 3. Tổng số điểm (gộp theo từng phần) */}
                <tr className="bg-blue-50/50 font-bold text-slate-900 border-t border-b border-slate-300">
                  <td colSpan={3} className="p-2 border border-slate-300 text-left font-bold pl-4 text-blue-950">
                    Tổng số điểm
                  </td>
                  {activeFormats.map((f) => (
                    <td
                      key={`pts-${f.key}`}
                      colSpan={activeLevels.length}
                      className={`p-1.5 border border-slate-300 font-black text-center ${f.textColor}`}
                    >
                      {f.score.toFixed(2)} đ
                    </td>
                  ))}
                  {activeLevels.map((lvl) => {
                    const pts =
                      lvl === 'recognition'
                        ? totals.pointsByLevel.recognition
                        : lvl === 'comprehension'
                        ? totals.pointsByLevel.comprehension
                        : totals.pointsByLevel.application;
                    return (
                      <td key={`pts-lvl-${lvl}`} className="p-1.5 border border-slate-300 font-black text-center text-slate-900">
                        {pts.toFixed(2)}
                      </td>
                    );
                  })}
                  <td className="p-1.5 border border-slate-300 font-black text-center text-blue-900 bg-blue-100">
                    {totals.pointsByFormat.total.toFixed(1).replace('.', ',')} đ
                  </td>
                  <td className="p-1.5 border border-slate-300 font-black text-center text-slate-800 bg-slate-100">
                    100%
                  </td>
                  <td className="p-1 border border-slate-300 print:hidden" />
                </tr>

                {/* 4. Tỉ lệ % */}
                <tr className="bg-slate-50 font-semibold text-slate-800 text-[11px]">
                  <td colSpan={3} className="p-2 border border-slate-300 text-left pl-4 font-bold text-slate-700">
                    Tỉ lệ %
                  </td>
                  {activeFormats.map((f) => {
                    const ratio =
                      f.key === 'multipleChoice'
                        ? totals.ratioByFormat.multipleChoice
                        : f.key === 'trueFalse'
                        ? totals.ratioByFormat.trueFalse
                        : f.key === 'shortAnswer'
                        ? totals.ratioByFormat.shortAnswer
                        : totals.ratioByFormat.essay;
                    return (
                      <td
                        key={`ratio-${f.key}`}
                        colSpan={activeLevels.length}
                        className="p-1 border border-slate-300 text-center font-bold text-slate-700"
                      >
                        {ratio}%
                      </td>
                    );
                  })}
                  {activeLevels.map((lvl) => {
                    const ratio =
                      lvl === 'recognition'
                        ? totals.ratioByLevel.recognition
                        : lvl === 'comprehension'
                        ? totals.ratioByLevel.comprehension
                        : totals.ratioByLevel.application;
                    return (
                      <td key={`ratio-lvl-${lvl}`} className="p-1 border border-slate-300 text-center font-bold text-slate-700">
                        {ratio}%
                      </td>
                    );
                  })}
                  <td className="p-1 border border-slate-300 text-center font-bold text-blue-900 bg-blue-50">
                    {totals.pointsByFormat.total.toFixed(1).replace('.', ',')} đ
                  </td>
                  <td className="p-1 border border-slate-300 text-center font-bold text-slate-900 bg-slate-100">
                    100%
                  </td>
                  <td className="p-1 border border-slate-300 print:hidden" />
                </tr>
              </tbody>
            </table>
          </div>
        </>
        );
      })()}
    </div>
  );
};
