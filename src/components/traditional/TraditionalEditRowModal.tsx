import React, { useState, useEffect } from 'react';
import { TraditionalMatrixItem } from '../../types/traditionalExam';
import { TextbookReferenceData } from '../../types';
import {
  ensureTraditionalLearningObjectives,
  generateTraditionalGDPTObjectives,
  parseUserCustomObjectives,
} from '../../utils/gdpt2018';
import { safeApiCall } from '../../utils/apiHelper';
import { X, Check, BookOpen, Layers, Sparkles, Loader2 } from 'lucide-react';

interface TraditionalEditRowModalProps {
  isOpen: boolean;
  item: TraditionalMatrixItem | null;
  onClose: () => void;
  onSave: (updatedItem: TraditionalMatrixItem) => void;
  subject?: string;
  grade?: string;
  textbookData?: TextbookReferenceData;
}

export const TraditionalEditRowModal: React.FC<TraditionalEditRowModalProps> = ({
  isOpen,
  item,
  onClose,
  onSave,
  subject = '',
  grade = '',
  textbookData,
}) => {
  const [formData, setFormData] = useState<TraditionalMatrixItem | null>(null);
  const [activeTab, setActiveTab] = useState<'matrix' | 'spec'>('matrix');
  const [isAIThinkingObjectives, setIsAIThinkingObjectives] = useState(false);

  useEffect(() => {
    if (item) {
      const cloned: TraditionalMatrixItem = JSON.parse(JSON.stringify(item));
      cloned.learningObjectives = ensureTraditionalLearningObjectives(cloned, subject, grade);
      setFormData(cloned);
    }
  }, [item, subject, grade]);

  if (!isOpen || !formData) return null;

  const handleAIThinkObjectives = async () => {
    const coreText = (formData.customObjectivesRaw || '').trim();
    const defaultObj = generateTraditionalGDPTObjectives(
      formData.unitName,
      formData.topicName,
      subject,
      grade
    );
    const localExpanded =
      (coreText
        ? parseUserCustomObjectives(coreText, formData.unitName, defaultObj, formData.topicName, subject, grade)
        : defaultObj) || defaultObj;

    // Nếu người dùng đã tự nhập YCCĐ cốt lõi -> giữ nguyên văn 100%, không để AI tự ý thêm bớt
    if (coreText) {
      setFormData({
        ...formData,
        userProvidedObjectives: true,
        learningObjectives: localExpanded,
      });
      return;
    }

    setIsAIThinkingObjectives(true);
    try {
      const apiRes = await safeApiCall('/api/generate-gdpt-objectives', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          subject,
          grade,
          topicName: formData.topicName,
          unitName: formData.unitName,
          includeAdvanced: true,
          textbookData,
        }),
      });
      const aiObj = apiRes.data?.data;
      if (apiRes.ok && apiRes.data?.success && aiObj) {
        const merged = ensureTraditionalLearningObjectives(
          {
            ...formData,
            customObjectivesRaw: undefined,
            userProvidedObjectives: false,
            learningObjectives: {
              recognition: aiObj.recognition || localExpanded.recognition,
              comprehension: aiObj.comprehension || localExpanded.comprehension,
              application: aiObj.application || localExpanded.application,
              advanced: aiObj.advanced || localExpanded.advanced,
            },
          },
          subject,
          grade
        );
        setFormData({
          ...formData,
          userProvidedObjectives: false,
          learningObjectives: merged,
        });
        return;
      }
    } catch (e) {
      console.warn('AI expand objectives fallback to local:', e);
    } finally {
      setIsAIThinkingObjectives(false);
    }

    setFormData({
      ...formData,
      userProvidedObjectives: false,
      learningObjectives: localExpanded,
    });
  };

  const handleSave = () => {
    onSave({
      ...formData,
      learningObjectives: ensureTraditionalLearningObjectives(formData, subject, grade),
    });
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-4">
      <div className="bg-white rounded-2xl shadow-xl border border-slate-200 w-full max-w-2xl max-h-[90vh] flex flex-col overflow-hidden animate-in fade-in zoom-in-95 duration-150">
        {/* Header */}
        <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between bg-slate-50">
          <div>
            <h3 className="text-base font-bold text-slate-800">
              Chỉnh Sửa Đơn Vị Kiến Thức
            </h3>
            <p className="text-xs text-slate-500">
              {formData.unitCode ? `${formData.unitCode} - ` : ''}{formData.unitName || 'Mục mới'}
            </p>
          </div>
          <button
            onClick={onClose}
            className="p-1 text-slate-400 hover:text-slate-600 rounded-lg hover:bg-slate-200 transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Tab switch */}
        <div className="px-6 pt-3 bg-white border-b border-slate-200 flex gap-2">
          <button
            onClick={() => setActiveTab('matrix')}
            className={`pb-2.5 px-3 text-xs font-bold border-b-2 transition-colors cursor-pointer flex items-center gap-1.5 ${
              activeTab === 'matrix'
                ? 'border-blue-600 text-blue-600'
                : 'border-transparent text-slate-500 hover:text-slate-800'
            }`}
          >
            <Layers className="w-3.5 h-3.5" />
            <span>Phân Bố Số Câu (Ma Trận)</span>
          </button>
          <button
            onClick={() => setActiveTab('spec')}
            className={`pb-2.5 px-3 text-xs font-bold border-b-2 transition-colors cursor-pointer flex items-center gap-1.5 ${
              activeTab === 'spec'
                ? 'border-blue-600 text-blue-600'
                : 'border-transparent text-slate-500 hover:text-slate-800'
            }`}
          >
            <BookOpen className="w-3.5 h-3.5" />
            <span>Yêu Cầu Cần Đạt (Bản Đặc Tả)</span>
          </button>
        </div>

        {/* Body content */}
        <div className="p-6 overflow-y-auto space-y-4 text-xs">
          {/* General Information */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className="font-semibold text-slate-700 block mb-1">STT Chủ đề:</label>
              <input
                type="text"
                value={formData.topicIndex}
                onChange={(e) => setFormData({ ...formData, topicIndex: e.target.value })}
                className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 focus:ring-1 focus:ring-blue-500"
              />
            </div>
            <div className="sm:col-span-2">
              <label className="font-semibold text-slate-700 block mb-1">Tên Chủ đề / Nội dung lớn:</label>
              <input
                type="text"
                value={formData.topicName}
                onChange={(e) => {
                  const newTopic = e.target.value;
                  setFormData({
                    ...formData,
                    topicName: newTopic,
                    learningObjectives: formData.userProvidedObjectives
                      ? formData.learningObjectives
                      : ensureTraditionalLearningObjectives(
                          {
                            ...formData,
                            topicName: newTopic,
                            learningObjectives: undefined,
                          },
                          subject,
                          grade
                        ),
                  });
                }}
                className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 focus:ring-1 focus:ring-blue-500"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className="font-semibold text-slate-700 block mb-1">Mã đơn vị (vd: 1.1, 2.3):</label>
              <input
                type="text"
                value={formData.unitCode}
                onChange={(e) => setFormData({ ...formData, unitCode: e.target.value })}
                className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 focus:ring-1 focus:ring-blue-500"
              />
            </div>
            <div className="sm:col-span-2">
              <div className="flex items-center justify-between mb-1">
                <label className="font-semibold text-slate-700">Tên đơn vị kiến thức:</label>
                <button
                  type="button"
                  onClick={handleAIThinkObjectives}
                  disabled={isAIThinkingObjectives}
                  className="inline-flex items-center gap-1 text-[10px] font-bold text-emerald-700 bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 px-1.5 py-0.5 rounded cursor-pointer disabled:opacity-60"
                  title="Giữ nguyên YCCĐ cốt lõi đã nhập và để AI suy nghĩ phát triển YCCĐ phù hợp cho cả 4 mức độ theo đơn vị kiến thức & chủ đề này"
                >
                  {isAIThinkingObjectives ? (
                    <Loader2 className="w-3 h-3 animate-spin" />
                  ) : (
                    <Sparkles className="w-3 h-3" />
                  )}
                  <span>AI phát triển YCCĐ theo 4 mức độ</span>
                </button>
              </div>
              <input
                type="text"
                value={formData.unitName}
                onChange={(e) => {
                  const newUnit = e.target.value;
                  setFormData({
                    ...formData,
                    unitName: newUnit,
                    learningObjectives: formData.userProvidedObjectives
                      ? formData.learningObjectives
                      : ensureTraditionalLearningObjectives(
                          {
                            ...formData,
                            unitName: newUnit,
                            learningObjectives: undefined,
                          },
                          subject,
                          grade
                        ),
                  });
                }}
                className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 focus:ring-1 focus:ring-blue-500"
              />
            </div>
          </div>

          <div>
            <label className="font-semibold text-slate-700 block mb-1">
              Tiêu đề nhóm con (hiển thị màu đỏ như &quot;Nguyên tử&quot;, &quot;Nguyên tố hóa học&quot; - Tùy chọn):
            </label>
            <input
              type="text"
              value={formData.subTopicHeader || ''}
              onChange={(e) => setFormData({ ...formData, subTopicHeader: e.target.value })}
              placeholder="vd: Nguyên tử, Phân tử. Đơn chất. Hợp chất..."
              className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 focus:ring-1 focus:ring-blue-500 text-red-600 font-semibold"
            />
          </div>

          {activeTab === 'matrix' ? (
            /* Matrix distribution inputs */
            <div className="space-y-3 pt-2 border-t border-slate-100">
              <h4 className="font-bold text-slate-800 uppercase tracking-wide">
                Số lượng câu hỏi theo 4 mức độ:
              </h4>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-center">
                {/* Nhận biết */}
                <div className="p-3 rounded-xl border border-blue-200 bg-blue-50/40">
                  <span className="font-bold text-blue-900 block mb-2">1. Nhận biết</span>
                  <div className="space-y-2">
                    <div className="flex items-center justify-between text-2xs">
                      <span className="font-medium text-slate-600">Trắc nghiệm:</span>
                      <input
                        type="number"
                        min="0"
                        value={formData.recognition?.tn ?? 0}
                        onChange={(e) =>
                          setFormData({
                            ...formData,
                            recognition: { ...formData.recognition, tn: Math.max(0, parseInt(e.target.value) || 0) },
                          })
                        }
                        className="w-12 px-1.5 py-1 text-center font-bold bg-white border border-slate-300 rounded"
                      />
                    </div>
                    <div className="flex items-center justify-between text-2xs">
                      <span className="font-medium text-slate-600">Tự luận:</span>
                      <input
                        type="number"
                        min="0"
                        value={formData.recognition?.tl ?? 0}
                        onChange={(e) =>
                          setFormData({
                            ...formData,
                            recognition: { ...formData.recognition, tl: Math.max(0, parseInt(e.target.value) || 0) },
                          })
                        }
                        className="w-12 px-1.5 py-1 text-center font-bold bg-white border border-slate-300 rounded"
                      />
                    </div>
                  </div>
                </div>

                {/* Thông hiểu */}
                <div className="p-3 rounded-xl border border-indigo-200 bg-indigo-50/40">
                  <span className="font-bold text-indigo-900 block mb-2">2. Thông hiểu</span>
                  <div className="space-y-2">
                    <div className="flex items-center justify-between text-2xs">
                      <span className="font-medium text-slate-600">Trắc nghiệm:</span>
                      <input
                        type="number"
                        min="0"
                        value={formData.comprehension?.tn ?? 0}
                        onChange={(e) =>
                          setFormData({
                            ...formData,
                            comprehension: { ...formData.comprehension, tn: Math.max(0, parseInt(e.target.value) || 0) },
                          })
                        }
                        className="w-12 px-1.5 py-1 text-center font-bold bg-white border border-slate-300 rounded"
                      />
                    </div>
                    <div className="flex items-center justify-between text-2xs">
                      <span className="font-medium text-slate-600">Tự luận:</span>
                      <input
                        type="number"
                        min="0"
                        value={formData.comprehension?.tl ?? 0}
                        onChange={(e) =>
                          setFormData({
                            ...formData,
                            comprehension: { ...formData.comprehension, tl: Math.max(0, parseInt(e.target.value) || 0) },
                          })
                        }
                        className="w-12 px-1.5 py-1 text-center font-bold bg-white border border-slate-300 rounded"
                      />
                    </div>
                  </div>
                </div>

                {/* Vận dụng */}
                <div className="p-3 rounded-xl border border-amber-200 bg-amber-50/40">
                  <span className="font-bold text-amber-900 block mb-2">3. Vận dụng</span>
                  <div className="space-y-2">
                    <div className="flex items-center justify-between text-2xs">
                      <span className="font-medium text-slate-600">Trắc nghiệm:</span>
                      <input
                        type="number"
                        min="0"
                        value={formData.application?.tn ?? 0}
                        onChange={(e) =>
                          setFormData({
                            ...formData,
                            application: { ...formData.application, tn: Math.max(0, parseInt(e.target.value) || 0) },
                          })
                        }
                        className="w-12 px-1.5 py-1 text-center font-bold bg-white border border-slate-300 rounded"
                      />
                    </div>
                    <div className="flex items-center justify-between text-2xs">
                      <span className="font-medium text-slate-600">Tự luận:</span>
                      <input
                        type="number"
                        min="0"
                        value={formData.application?.tl ?? 0}
                        onChange={(e) =>
                          setFormData({
                            ...formData,
                            application: { ...formData.application, tl: Math.max(0, parseInt(e.target.value) || 0) },
                          })
                        }
                        className="w-12 px-1.5 py-1 text-center font-bold bg-white border border-slate-300 rounded"
                      />
                    </div>
                  </div>
                </div>

                {/* Vận dụng cao */}
                <div className="p-3 rounded-xl border border-red-200 bg-red-50/40">
                  <span className="font-bold text-red-900 block mb-2">4. Vận dụng cao</span>
                  <div className="space-y-2">
                    <div className="flex items-center justify-between text-2xs">
                      <span className="font-medium text-slate-600">Trắc nghiệm:</span>
                      <input
                        type="number"
                        min="0"
                        value={formData.advanced?.tn ?? 0}
                        onChange={(e) =>
                          setFormData({
                            ...formData,
                            advanced: { ...formData.advanced, tn: Math.max(0, parseInt(e.target.value) || 0) },
                          })
                        }
                        className="w-12 px-1.5 py-1 text-center font-bold bg-white border border-slate-300 rounded"
                      />
                    </div>
                    <div className="flex items-center justify-between text-2xs">
                      <span className="font-medium text-slate-600">Tự luận:</span>
                      <input
                        type="number"
                        min="0"
                        value={formData.advanced?.tl ?? 0}
                        onChange={(e) =>
                          setFormData({
                            ...formData,
                            advanced: { ...formData.advanced, tl: Math.max(0, parseInt(e.target.value) || 0) },
                          })
                        }
                        className="w-12 px-1.5 py-1 text-center font-bold bg-white border border-slate-300 rounded"
                      />
                    </div>
                  </div>
                </div>
              </div>
            </div>
          ) : (
            /* Specification details */
            <div className="space-y-3 pt-2 border-t border-slate-100">
              <div className="p-3 rounded-xl bg-emerald-50/70 border border-emerald-200 space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <label className="font-bold text-emerald-900 block">
                    Yêu cầu cần đạt cốt lõi (do giáo viên nhập):
                  </label>
                  <button
                    type="button"
                    onClick={handleAIThinkObjectives}
                    disabled={isAIThinkingObjectives || Boolean((formData.customObjectivesRaw || '').trim())}
                    className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-[11px] font-bold shadow-xs transition-colors cursor-pointer disabled:opacity-60"
                    title={(formData.customObjectivesRaw || '').trim() ? 'Đang giữ nguyên văn YCCĐ thầy/cô đã nhập' : 'Dùng AI viết YCCĐ từ SGK / CT GDPT 2018'}
                  >
                    {isAIThinkingObjectives ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      <Sparkles className="w-3.5 h-3.5" />
                    )}
                    <span>
                      {(formData.customObjectivesRaw || '').trim()
                        ? 'Đang giữ nguyên văn YCCĐ đã nhập'
                        : 'AI viết YCCĐ từ SGK / CT GDPT 2018'}
                    </span>
                  </button>
                </div>
                <textarea
                  rows={2}
                  value={formData.customObjectivesRaw || ''}
                  onChange={(e) => {
                    const nextCustom = e.target.value;
                    const defaultObj = generateTraditionalGDPTObjectives(
                      formData.unitName,
                      formData.topicName,
                      subject,
                      grade
                    );
                    const parsedStrict = nextCustom.trim()
                      ? parseUserCustomObjectives(
                          nextCustom,
                          formData.unitName,
                          defaultObj,
                          formData.topicName,
                          subject,
                          grade
                        )
                      : null;
                    setFormData({
                      ...formData,
                      customObjectivesRaw: nextCustom || undefined,
                      userProvidedObjectives: Boolean(nextCustom.trim()),
                      learningObjectives: parsedStrict || defaultObj,
                    });
                  }}
                  placeholder="Nhập yêu cầu cần đạt riêng cho mục này (nếu nhập, hệ thống giữ nguyên văn 100%, không tự ý thêm bớt nội dung)..."
                  className="w-full px-2.5 py-1.5 rounded-lg border border-emerald-300 bg-white focus:ring-1 focus:ring-emerald-500 text-slate-800"
                />
              </div>

              <div>
                <label className="font-semibold text-blue-900 block mb-1">
                  Yêu cầu cần đạt - Nhận biết:
                </label>
                <textarea
                  rows={2}
                  value={formData.learningObjectives?.recognition || ''}
                  onChange={(e) =>
                    setFormData({
                      ...formData,
                      userProvidedObjectives: true,
                      customObjectivesRaw: undefined,
                      learningObjectives: { ...formData.learningObjectives, recognition: e.target.value },
                    })
                  }
                  placeholder="- Nêu được... nhận biết được..."
                  className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 focus:ring-1 focus:ring-blue-500"
                />
              </div>

              <div>
                <label className="font-semibold text-indigo-900 block mb-1">
                  Yêu cầu cần đạt - Thông hiểu:
                </label>
                <textarea
                  rows={2}
                  value={formData.learningObjectives?.comprehension || ''}
                  onChange={(e) =>
                    setFormData({
                      ...formData,
                      userProvidedObjectives: true,
                      customObjectivesRaw: undefined,
                      learningObjectives: { ...formData.learningObjectives, comprehension: e.target.value },
                    })
                  }
                  placeholder="- Giải thích được... phân biệt được..."
                  className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 focus:ring-1 focus:ring-blue-500"
                />
              </div>

              <div>
                <label className="font-semibold text-amber-900 block mb-1">
                  Yêu cầu cần đạt - Vận dụng:
                </label>
                <textarea
                  rows={2}
                  value={formData.learningObjectives?.application || ''}
                  onChange={(e) =>
                    setFormData({
                      ...formData,
                      userProvidedObjectives: true,
                      customObjectivesRaw: undefined,
                      learningObjectives: { ...formData.learningObjectives, application: e.target.value },
                    })
                  }
                  placeholder="- Vận dụng được kiến thức để giải bài toán..."
                  className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 focus:ring-1 focus:ring-blue-500"
                />
              </div>

              <div>
                <label className="font-semibold text-red-900 block mb-1">
                  Yêu cầu cần đạt - Vận dụng cao:
                </label>
                <textarea
                  rows={2}
                  value={formData.learningObjectives?.advanced || ''}
                  onChange={(e) =>
                    setFormData({
                      ...formData,
                      userProvidedObjectives: true,
                      customObjectivesRaw: undefined,
                      learningObjectives: { ...formData.learningObjectives, advanced: e.target.value },
                    })
                  }
                  placeholder="- Giải quyết vấn đề phức tạp, thực tiễn..."
                  className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 focus:ring-1 focus:ring-blue-500"
                />
              </div>

              <div className="pt-2 border-t border-slate-100 grid grid-cols-2 sm:grid-cols-4 gap-2">
                <div>
                  <label className="text-2xs font-semibold text-slate-600 block mb-0.5">Mã câu NB:</label>
                  <input
                    type="text"
                    value={formData.questionCodes?.recognition || ''}
                    onChange={(e) =>
                      setFormData({
                        ...formData,
                        questionCodes: { ...formData.questionCodes, recognition: e.target.value },
                      })
                    }
                    placeholder="C1,2"
                    className="w-full px-2 py-1 rounded border border-slate-300 text-center font-bold text-blue-700"
                  />
                </div>
                <div>
                  <label className="text-2xs font-semibold text-slate-600 block mb-0.5">Mã câu TH:</label>
                  <input
                    type="text"
                    value={formData.questionCodes?.comprehension || ''}
                    onChange={(e) =>
                      setFormData({
                        ...formData,
                        questionCodes: { ...formData.questionCodes, comprehension: e.target.value },
                      })
                    }
                    placeholder="C11,12"
                    className="w-full px-2 py-1 rounded border border-slate-300 text-center font-bold text-indigo-700"
                  />
                </div>
                <div>
                  <label className="text-2xs font-semibold text-slate-600 block mb-0.5">Mã câu VD:</label>
                  <input
                    type="text"
                    value={formData.questionCodes?.application || ''}
                    onChange={(e) =>
                      setFormData({
                        ...formData,
                        questionCodes: { ...formData.questionCodes, application: e.target.value },
                      })
                    }
                    placeholder="C29"
                    className="w-full px-2 py-1 rounded border border-slate-300 text-center font-bold text-amber-700"
                  />
                </div>
                <div>
                  <label className="text-2xs font-semibold text-slate-600 block mb-0.5">Mã câu VDC:</label>
                  <input
                    type="text"
                    value={formData.questionCodes?.advanced || ''}
                    onChange={(e) =>
                      setFormData({
                        ...formData,
                        questionCodes: { ...formData.questionCodes, advanced: e.target.value },
                      })
                    }
                    placeholder="C31"
                    className="w-full px-2 py-1 rounded border border-slate-300 text-center font-bold text-red-700"
                  />
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="px-6 py-3 border-t border-slate-200 bg-slate-50 flex items-center justify-end gap-2">
          <button
            onClick={onClose}
            className="px-4 py-2 rounded-lg text-slate-700 hover:bg-slate-200 text-xs font-semibold transition-colors cursor-pointer"
          >
            Hủy bỏ
          </button>
          <button
            onClick={handleSave}
            className="inline-flex items-center gap-1.5 px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-lg text-xs font-bold shadow-xs transition-colors cursor-pointer"
          >
            <Check className="w-4 h-4" />
            <span>Lưu thay đổi</span>
          </button>
        </div>
      </div>
    </div>
  );
};
