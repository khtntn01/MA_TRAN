import express from 'express';
import fs from 'fs';
import path from 'path';
import dns from 'dns';
import net from 'net';
import os from 'os';
import crypto from 'crypto';
import type {
  GoogleGenAI,
  Type as GeminiSchemaType,
  ThinkingLevel as GeminiThinkingLevel,
} from '@google/genai';
import dotenv from 'dotenv';

const Type = {
  TYPE_UNSPECIFIED: 'TYPE_UNSPECIFIED',
  STRING: 'STRING',
  NUMBER: 'NUMBER',
  INTEGER: 'INTEGER',
  BOOLEAN: 'BOOLEAN',
  ARRAY: 'ARRAY',
  OBJECT: 'OBJECT',
} as unknown as typeof GeminiSchemaType;

const ThinkingLevel = {
  THINKING_LEVEL_UNSPECIFIED: 'THINKING_LEVEL_UNSPECIFIED',
  MINIMAL: 'MINIMAL',
  LOW: 'LOW',
  MEDIUM: 'MEDIUM',
  HIGH: 'HIGH',
} as unknown as typeof GeminiThinkingLevel;

let _mammothMod: any = null;
async function getMammoth() {
  if (!_mammothMod) {
    const mod = await import('mammoth');
    _mammothMod = (mod as any).default || mod;
  }
  return _mammothMod;
}

let _PDFParseCtor: any = null;
async function getPdfParseCtor() {
  if (!_PDFParseCtor) {
    const mod = await import('pdf-parse');
    _PDFParseCtor = (mod as any).PDFParse || (mod as any).default?.PDFParse || (mod as any).default;
  }
  return _PDFParseCtor;
}
import { sanitizeExamObject, isAnswerWithDiagram, generateSvgForQuestion } from './src/utils/vietnameseHelper';
import {
  ensureTraditionalLearningObjectives,
  ensureCV7991LearningObjectives,
  inferKnowledgeUnitsForTopic,
  buildStrictCurriculumLockInstruction,
  buildTextbookReferenceInstruction,
} from './src/utils/gdpt2018';

function buildContentsWithTextbookPdf(userPrompt: string, textbookData?: any): any {
  const hasBase64 = Boolean(textbookData?.base64Data);
  const extractedLen = (textbookData?.extractedText || '').trim().length;
  if (hasBase64 && extractedLen < 200) {
    return [
      {
        inlineData: {
          data: textbookData.base64Data,
          mimeType: textbookData.mimeType || 'application/pdf',
        },
      },
      { text: userPrompt },
    ];
  }
  return userPrompt;
}
import {
  normalizeAndSyncTraditionalMatrix,
  syncConfiguredTopicsFromMatrixItems,
  buildQuestionBlueprintFromSpec,
  enforceExamPaperMatchesBlueprint,
} from './src/utils/traditionalCalculations';
import {
  parseQuestionsFromOriginalExamText,
  normalizeAndEnsureSimilarExamQuestions,
} from './src/utils/examVariantHelper';
import {
  buildMatrixSlotBlueprint,
  extractImagesFromHtmlAndConvertMarkers,
} from './src/utils/matrixDocumentExtractor';
import {
  UploadedDocPayload,
  ANALYZE_MATRIX_SYSTEM_PROMPT,
  ANALYZE_MATRIX_RESPONSE_SCHEMA,
  buildAnalyzeMatrixContents,
  normalizeAnalyzedMatrix,
  buildDynamicUploadedExamSchema,
  buildGenerateFromUploadedMatrixSystemPrompt,
  buildGenerateExamFromMatrixContents,
  finalizeGeneratedMatrixExam,
  fillMissingAnswerDiagramsOnExam,
} from './src/utils/uploadedMatrixPrompts';
import {
  repairExamDiagramsUsingCaller,
  searchWikimediaCommonsImages,
  generateGoogleEducationalImage,
  REGENERATE_DIAGRAM_SYSTEM_PROMPT,
  buildRegenerateDiagramUserPrompt,
} from './src/utils/diagramRepairAndWebImage';
import { compareVersions } from './src/version';
import {
  resolveCurrentVersionInfo,
  resolveEffectiveUpdateSource,
  fetchRemoteUpdateManifest,
  applyUpdateFromZipBuffer,
  downloadAndApplyZipUpdate,
} from './src/utils/appUpdater';
import {
  DEFAULT_LICENSE_SCRIPT_URL,
  LICENSE_SHEET_NAME,
  LICENSE_TAB_NAME,
  LicenseInfo,
  LicenseStatus,
  formatVnDateFromMs,
  normalizeAppsScriptUrl,
} from './src/utils/licenseManager';
import { createLicenseStore } from './src/server/licenseGuard';

dotenv.config();

process.on('uncaughtException', (err) => {
  console.error('[Server Process] Uncaught Exception:', err);
});
process.on('unhandledRejection', (reason, promise) => {
  console.error('[Server Process] Unhandled Rejection at:', promise, 'reason:', reason);
});

const app = express();
const PORT = Number(process.env.PORT) || 3890;
const licenseStore = createLicenseStore();
const requireActiveLicense = licenseStore.createExpressGuardMiddleware();

app.post(
  '/api/extract-textbook-binary',
  requireActiveLicense,
  express.raw({ type: ['application/octet-stream', 'application/pdf'], limit: '300mb' }),
  async (req, res) => {
    try {
      const buffer = Buffer.isBuffer(req.body) ? req.body : Buffer.from([]);
      if (!buffer || buffer.length === 0) {
        return res.status(400).json({ error: 'Không nhận được dữ liệu file nhị phân.' });
      }
      const rawName = String(req.headers['x-file-name'] || 'sgk.pdf');
      let fileName = rawName;
      try {
        fileName = decodeURIComponent(rawName);
      } catch (_) {}
      const bookSeries = String(req.headers['x-book-series'] || '');
      const subject = String(req.headers['x-subject'] || '');
      const grade = String(req.headers['x-grade'] || '');

      const result = await extractTextbookBufferServer(buffer, fileName, '', {
        apiKey: getApiKeyFromReq(req),
        subject: decodeURIComponentSafe(subject),
        grade: decodeURIComponentSafe(grade),
        bookSeries: decodeURIComponentSafe(bookSeries),
      });

      if (!result.extractedText) {
        return res.status(400).json({
          error:
            'File PDF lớn này có thể là ảnh scan chưa có lớp văn bản. Hãy gắn link Google Drive/SGK hoặc tách chương <= 15MB để AI OCR.',
        });
      }

      return res.json({
        success: true,
        data: {
          fileName,
          extractedText: result.extractedText.slice(0, 60000),
          charCount: Math.min(result.extractedText.length, 60000),
          pageCount: result.pageCount,
        },
      });
    } catch (error: any) {
      console.error('Error in /api/extract-textbook-binary:', error);
      return res.status(error?.statusCode || 500).json({ error: extractErrorMessage(error) });
    }
  }
);

// Apply manual .zip update package (for Web server or Desktop local bundle)
app.post(
  '/api/apply-update-zip',
  express.raw({ type: ['application/zip', 'application/x-zip-compressed', 'application/octet-stream'], limit: '150mb' }),
  (req, res) => {
    try {
      const buffer = Buffer.isBuffer(req.body) ? req.body : Buffer.from([]);
      if (!buffer || buffer.length === 0) {
        return res.status(400).json({ error: 'Không nhận được tệp gói cập nhật .zip.' });
      }
      const result = applyUpdateFromZipBuffer(buffer);
      const current = resolveCurrentVersionInfo();
      return res.json({
        success: true,
        newVersion: result.newVersion || current.version,
        updatedTargets: result.updatedTargets,
        requiresReload: true,
        message: `Đã cài đặt bản cập nhật${result.newVersion ? ` v${result.newVersion}` : ''} thành công! Hệ thống sẽ tải lại giao diện mới.`,
      });
    } catch (error: any) {
      console.error('Error in /api/apply-update-zip:', error);
      return res.status(400).json({ error: extractErrorMessage(error) });
    }
  }
);

app.use(express.json({ limit: '45mb' }));

// Safely parse JSON from Gemini output even if wrapped in markdown fences or extra text
function safeParseAiJson(rawText: string | undefined, fallback: any = {}): any {
  if (!rawText || typeof rawText !== 'string') return fallback;
  const trimmed = rawText.trim();
  if (!trimmed) return fallback;

  try {
    return JSON.parse(trimmed);
  } catch (_) {
    const fenceMatch = trimmed.match(/```(?:json)?\s*([\s\S]*?)```/i);
    if (fenceMatch && fenceMatch[1]) {
      try {
        return JSON.parse(fenceMatch[1].trim());
      } catch (_) {}
    }

    const firstBrace = trimmed.indexOf('{');
    const lastBrace = trimmed.lastIndexOf('}');
    const firstBracket = trimmed.indexOf('[');
    const lastBracket = trimmed.lastIndexOf(']');

    if (
      firstBracket !== -1 &&
      lastBracket > firstBracket &&
      (firstBrace === -1 || firstBracket < firstBrace)
    ) {
      try {
        return JSON.parse(trimmed.slice(firstBracket, lastBracket + 1));
      } catch (_) {}
    }

    if (firstBrace !== -1 && lastBrace > firstBrace) {
      try {
        return JSON.parse(trimmed.slice(firstBrace, lastBrace + 1));
      } catch (_) {}
    }
  }

  return fallback;
}

// Helper to extract user's own API key passed from client (never uses author's key)
function getApiKeyFromReq(req: express.Request): string | undefined {
  const headerKey = req.headers['x-gemini-api-key'] || req.headers['x-api-key'] || (req.body && req.body.apiKey);
  if (typeof headerKey === 'string' && headerKey.trim().length > 5) {
    return headerKey.trim();
  }
  return undefined;
}

// Initialize Gemini client strictly using the user's API key (or host server GEMINI_API_KEY env var if configured by server owner)
let aiClient: GoogleGenAI | null = null;
let _GoogleGenAICtor: any = null;
async function getGenAI(customApiKey?: string): Promise<GoogleGenAI> {
  const envKey = (process.env.GEMINI_API_KEY || '').trim();
  const validEnvKey = envKey && envKey !== 'MY_GEMINI_API_KEY' ? envKey : '';
  const effectiveKey =
    customApiKey && customApiKey.trim().length > 0
      ? customApiKey.trim()
      : validEnvKey;

  if (!effectiveKey) {
    throw Object.assign(
      new Error('Chưa có Gemini API Key. Thầy/cô vui lòng bấm vào nút "Cấu hình API Key" ở góc trên bên phải để nhập mã Gemini API Key cá nhân của mình (tạo miễn phí tại Google AI Studio).'),
      { statusCode: 401 }
    );
  }

  // Reuse default instance if no custom key provided
  if (!customApiKey && aiClient) {
    return aiClient;
  }

  if (!_GoogleGenAICtor) {
    const mod = await import('@google/genai');
    _GoogleGenAICtor = mod.GoogleGenAI;
  }

  const client = new _GoogleGenAICtor({
    apiKey: effectiveKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });

  if (!customApiKey) {
    aiClient = client;
  }
  return client;
}

// Helper: Robust Gemini caller with retry on transient errors and model fallback
interface GeminiCallOptions {
  systemInstruction?: string;
  contents: any;
  responseMimeType?: string;
  responseSchema?: any;
  preferredModel?: string;
  fastMode?: boolean;
  timeoutMs?: number;
}

function extractErrorMessage(err: any): string {
  if (!err) return 'Lỗi không xác định khi gọi AI';
  const raw = err.message || String(err);
  try {
    const parsed = JSON.parse(raw);
    if (parsed.error?.message) {
      if (parsed.error.code === 503 || parsed.error.status === 'UNAVAILABLE') {
        return 'Máy chủ AI hiện đang có lưu lượng truy cập cao đột biến (503 High Demand). Hệ thống đã thử các kênh dự phòng. Thầy/cô vui lòng bấm Thử lại sau vài giây!';
      }
      return parsed.error.message;
    }
  } catch (e) {
    // not JSON
  }
  if (raw.includes('503') || raw.includes('high demand') || raw.includes('UNAVAILABLE')) {
    return 'Máy chủ AI đang có lưu lượng truy cập cao đột biến (503). Thầy/cô vui lòng bấm Thử lại để kết nối qua máy chủ dự phòng!';
  }
  return raw;
}

function getModelThinkingConfig(model: string, fastMode = false): any {
  if (
    model === 'gemini-helium' ||
    model === 'gemini-4-neon' ||
    model === 'gemini-4-carbon' ||
    model === 'gemini-4-hydrogen' ||
    model === 'gemini-3.8-flash'
  ) {
    return { thinkingLevel: fastMode ? ThinkingLevel.MINIMAL : ThinkingLevel.LOW };
  }
  if (model === 'gemini-3.1-pro-preview') {
    return { thinkingLevel: ThinkingLevel.LOW };
  }
  return undefined;
}

const STRONGEST_GEMINI_MODELS = [
  'gemini-helium',
  'gemini-4-neon',
  'gemini-4-carbon',
  'gemini-4-hydrogen',
  'gemini-3.8-flash',
  'gemini-3.1-pro-preview',
  'gemini-2.5-flash',
];

const unavailableModelUntil = new Map<string, number>();

async function callGeminiWithFallback(ai: GoogleGenAI, options: GeminiCallOptions) {
  // Ưu tiên sử dụng các model mới nhất, mạnh nhất & tốc độ cao nhất (Gemini Helium / Gemini 4 Neon / Gemini 4 Carbon)
  const preferred = options.preferredModel || 'gemini-helium';
  const orderedModels = [preferred, ...STRONGEST_GEMINI_MODELS].filter(
    (m, i, a) => Boolean(m) && a.indexOf(m) === i
  );
  const now = Date.now();
  const activeModels = orderedModels.filter((m) => (unavailableModelUntil.get(m) || 0) <= now);
  const modelsToTry = activeModels.length > 0 ? activeModels : orderedModels;

  let lastError: any = null;

  for (const model of modelsToTry) {
    let stripThinking = false;
    for (let attempt = 1; attempt <= 2; attempt++) {
      try {
        console.log(`[Gemini API] Requesting ${model} (attempt ${attempt})...`);
        const config: any = {};
        if (options.systemInstruction) config.systemInstruction = options.systemInstruction;
        if (options.responseMimeType) config.responseMimeType = options.responseMimeType;
        if (options.responseSchema) config.responseSchema = options.responseSchema;

        const thinkingConfig = stripThinking ? undefined : getModelThinkingConfig(model, Boolean(options.fastMode));
        if (thinkingConfig) {
          config.thinkingConfig = thinkingConfig;
        }

        const abortController = options.timeoutMs && options.timeoutMs > 0 ? new AbortController() : null;
        let timeoutId: ReturnType<typeof setTimeout> | undefined;
        if (abortController && options.timeoutMs) {
          config.abortSignal = abortController.signal;
          timeoutId = setTimeout(() => abortController.abort(), options.timeoutMs);
        }

        let response: any;
        try {
          response = await ai.models.generateContent({
            model,
            contents: options.contents,
            config,
          });
        } finally {
          if (timeoutId) clearTimeout(timeoutId);
        }

        if (response && response.text) {
          console.log(`[Gemini API] Successfully generated with ${model}`);
          return response;
        }
      } catch (err: any) {
        lastError = err;
        const msg = String(err?.message || err);
        console.warn(`[Gemini API] ${model} attempt ${attempt} failed: ${msg.slice(0, 160)}`);

        const lowerMsg = msg.toLowerCase();
        if (err?.name === 'AbortError' || lowerMsg.includes('aborted') || lowerMsg.includes('timeout')) {
          unavailableModelUntil.set(model, Date.now() + 60 * 1000);
          break;
        }
        if (
          !stripThinking &&
          attempt < 2 &&
          (lowerMsg.includes('thinkingconfig') || lowerMsg.includes('thinking_level') || lowerMsg.includes('thinking level'))
        ) {
          stripThinking = true;
          continue;
        }

        if (lowerMsg.includes('404') || lowerMsg.includes('not_found') || lowerMsg.includes('is not found')) {
          unavailableModelUntil.set(model, Date.now() + 30 * 60 * 1000);
        } else if (lowerMsg.includes('429') || lowerMsg.includes('resource_exhausted')) {
          unavailableModelUntil.set(model, Date.now() + 60 * 1000);
        }

        const isTransient =
          msg.includes('503') ||
          msg.includes('high demand') ||
          msg.includes('UNAVAILABLE') ||
          msg.includes('500');

        if (isTransient && attempt < 2) {
          await new Promise((r) => setTimeout(r, 600));
          continue;
        }
        break; // Switch immediately to next fallback model on 429/quota/404 or persistent error
      }
    }
  }

  throw lastError;
}

// Health check endpoint
app.get('/api/health', (req, res) => {
  const info = resolveCurrentVersionInfo();
  res.json({ status: 'ok', version: info.version, time: new Date().toISOString() });
});

// Current app version & update configuration
app.get('/api/app-version', (req, res) => {
  const info = resolveCurrentVersionInfo();
  res.json({
    success: true,
    version: info.version,
    releaseDate: info.releaseDate,
    changelog: info.changelog,
    configuredManifestUrl: resolveEffectiveUpdateSource(),
  });
});

function isPrivateOrLocalIp(ip: string): boolean {
  const clean = (ip || '').trim().toLowerCase();
  if (!clean) return true;
  if (clean === '::1' || clean === '::' || clean.startsWith('fe80:') || clean.startsWith('fc') || clean.startsWith('fd')) {
    return true;
  }
  const v4 = clean.startsWith('::ffff:') ? clean.slice(7) : clean;
  if (net.isIPv4(v4)) {
    const parts = v4.split('.').map((n) => parseInt(n, 10));
    if (parts.length !== 4 || parts.some((n) => isNaN(n))) return true;
    const [a, b] = parts;
    if (a === 10 || a === 127 || a === 0) return true;
    if (a === 169 && b === 254) return true;
    if (a === 172 && b >= 16 && b <= 31) return true;
    if (a === 192 && b === 168) return true;
    if (a === 100 && b >= 64 && b <= 127) return true;
  }
  return false;
}

// Proxy external educational images safely to base64 Data URL for CORS-free Word .docx export
app.get('/api/proxy-image-base64', async (req, res) => {
  try {
    const rawUrl = String(req.query?.url || '').trim();
    if (!rawUrl) {
      return res.status(400).json({ error: 'Thiếu tham số url.' });
    }
    let parsed: URL;
    try {
      parsed = new URL(rawUrl);
    } catch {
      return res.status(400).json({ error: 'URL không hợp lệ.' });
    }
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
      return res.status(400).json({ error: 'Chỉ hỗ trợ URL HTTP/HTTPS.' });
    }
    const host = parsed.hostname.toLowerCase();
    if (
      host === 'localhost' ||
      host.endsWith('.local') ||
      host.endsWith('.internal') ||
      (net.isIP(host) !== 0 && isPrivateOrLocalIp(host))
    ) {
      return res.status(403).json({ error: 'Không cho phép truy cập địa chỉ nội bộ.' });
    }

    const resolvedIps = await dns.promises.lookup(host, { all: true }).catch(() => []);
    if (!resolvedIps.length || resolvedIps.some((r) => isPrivateOrLocalIp(r.address))) {
      return res.status(403).json({ error: 'Địa chỉ đích không hợp lệ hoặc nằm trong mạng nội bộ.' });
    }

    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 8000);
    let upstream: Response;
    try {
      upstream = await fetch(parsed.toString(), {
        headers: {
          'User-Agent': 'EduMatrixApp/1.2 (+https://github.com)',
          Accept: 'image/*,*/*;q=0.8',
        },
        signal: controller.signal,
      });
    } finally {
      clearTimeout(timeout);
    }

    if (!upstream.ok) {
      return res.status(502).json({ error: `Không tải được ảnh nguồn (${upstream.status}).` });
    }

    const contentType = (upstream.headers.get('content-type') || '').split(';')[0].trim().toLowerCase();
    const allowedMime =
      contentType.startsWith('image/') &&
      (contentType.includes('png') ||
        contentType.includes('jpeg') ||
        contentType.includes('jpg') ||
        contentType.includes('webp') ||
        contentType.includes('gif') ||
        contentType.includes('svg'));
    if (!allowedMime) {
      return res.status(415).json({ error: 'Định dạng tài nguyên không phải hình ảnh hợp lệ.' });
    }

    const arrBuf = await upstream.arrayBuffer();
    if (arrBuf.byteLength === 0 || arrBuf.byteLength > 5 * 1024 * 1024) {
      return res.status(413).json({ error: 'Kích thước ảnh vượt quá giới hạn cho phép (5MB).' });
    }

    const b64 = Buffer.from(arrBuf).toString('base64');
    return res.json({
      success: true,
      mimeType: contentType,
      dataUrl: `data:${contentType};base64,${b64}`,
    });
  } catch (err: any) {
    return res.status(500).json({ error: err?.message || 'Lỗi tải ảnh qua proxy.' });
  }
});

// Check for newer release from author's GitHub repo / Releases / manifest URL
app.post('/api/check-update', async (req, res) => {
  try {
    const info = resolveCurrentVersionInfo();
    const rawUrl = resolveEffectiveUpdateSource(
      typeof req.body?.manifestUrl === 'string' ? req.body.manifestUrl : undefined
    );

    if (!rawUrl) {
      return res.json({
        success: true,
        currentVersion: info.version,
        latestVersion: info.version,
        releaseDate: info.releaseDate,
        hasUpdate: false,
        manifestConfigured: false,
        notes: info.changelog,
        message: `Đang ở phiên bản v${info.version}. Hệ thống chưa gắn địa chỉ kho GitHub mặc định của tác giả (DEFAULT_GITHUB_REPO / biến môi trường GITHUB_UPDATE_REPO).`,
      });
    }

    const { manifest, resolvedUrl } = await fetchRemoteUpdateManifest(rawUrl);
    const hasUpdate = compareVersions(manifest.version, info.version) > 0;

    return res.json({
      success: true,
      currentVersion: info.version,
      latestVersion: manifest.version,
      releaseDate: manifest.releaseDate || info.releaseDate,
      hasUpdate,
      manifestConfigured: true,
      sourceUrl: resolvedUrl,
      notes: manifest.notes || [],
      downloadUrl: manifest.downloadUrl || '',
      packageZipUrl: manifest.packageZipUrl || '',
      webUrl: manifest.webUrl || '',
      canAutoApply: Boolean(manifest.packageZipUrl),
      message: hasUpdate
        ? `Phát hiện phiên bản mới v${manifest.version} trên GitHub (hiện tại v${info.version})!`
        : `Phần mềm đang ở phiên bản mới nhất (v${info.version}).`,
    });
  } catch (error: any) {
    console.error('Error in /api/check-update:', error);
    return res.status(400).json({ error: extractErrorMessage(error) });
  }
});

// Download and apply update package from remote URL
app.post('/api/apply-update', async (req, res) => {
  try {
    let packageZipUrl =
      typeof req.body?.packageZipUrl === 'string' ? req.body.packageZipUrl.trim() : '';
    const manifestUrl = resolveEffectiveUpdateSource(
      typeof req.body?.manifestUrl === 'string' ? req.body.manifestUrl : undefined
    );

    if (!packageZipUrl && manifestUrl) {
      const { manifest } = await fetchRemoteUpdateManifest(manifestUrl);
      packageZipUrl = manifest.packageZipUrl || '';
    }

    if (!packageZipUrl) {
      return res.status(400).json({
        error: 'Bản phát hành chưa cấu hình link gói cập nhật tự động (packageZipUrl). Vui lòng tải bản cài đặt hoặc chọn tệp .zip cập nhật thủ công.',
      });
    }

    const result = await downloadAndApplyZipUpdate(packageZipUrl);
    const updatedInfo = resolveCurrentVersionInfo();
    return res.json({
      success: true,
      newVersion: result.newVersion || updatedInfo.version,
      updatedTargets: result.updatedTargets,
      requiresReload: true,
      message: `Đã cập nhật thành công lên phiên bản v${result.newVersion || updatedInfo.version}! Trang sẽ tự động tải lại.`,
    });
  } catch (error: any) {
    console.error('Error in /api/apply-update:', error);
    return res.status(400).json({ error: extractErrorMessage(error) });
  }
});

// =========================================================================
// QUẢN LÝ BẢN QUYỀN & KÍCH HOẠT KEY (GOOGLE SHEET: QUẢN LÝ BẢN QUYỀN BHT MATRIX)
// =========================================================================
function getMachineHwidServer(): string {
  return licenseStore.hwid;
}

function readStoredLicenseServer(): LicenseInfo {
  return licenseStore.getStatus();
}

function writeStoredLicenseServer(data: Partial<LicenseInfo>, serverNowMs?: number): LicenseInfo {
  return licenseStore.saveUpdate(data, serverNowMs);
}

function resolveEffectiveLicenseScriptUrl(overrideUrl?: string): string {
  const stored = readStoredLicenseServer();
  const candidates = [
    overrideUrl,
    stored.scriptUrl,
    process.env.LICENSE_SCRIPT_URL,
    DEFAULT_LICENSE_SCRIPT_URL,
  ];
  for (const c of candidates) {
    const norm = normalizeAppsScriptUrl(String(c || ''));
    if (norm) return norm;
  }
  return '';
}

async function callGoogleAppsScriptServer(
  rawUrl: string,
  payload: { action: 'ping' | 'activate' | 'verify'; licenseKey?: string; hwid?: string }
): Promise<any> {
  const cleanUrl = normalizeAppsScriptUrl(rawUrl);
  if (!cleanUrl) {
    throw new Error('Chưa cấu hình URL Google Apps Script (/exec) của bảng QUẢN LÝ BẢN QUYỀN BHT MATRIX.');
  }
  const parsed = new URL(cleanUrl);
  if (parsed.protocol !== 'https:') {
    throw new Error('URL Google Apps Script phải bắt đầu bằng https://');
  }
  const host = parsed.hostname.toLowerCase();
  if (
    host === 'localhost' ||
    host.endsWith('.local') ||
    host.endsWith('.internal') ||
    (net.isIP(host) !== 0 && isPrivateOrLocalIp(host))
  ) {
    throw new Error('Không cho phép địa chỉ nội bộ.');
  }
  const resolvedIps = await dns.promises.lookup(host, { all: true }).catch(() => []);
  if (!resolvedIps.length || resolvedIps.some((r) => isPrivateOrLocalIp(r.address))) {
    throw new Error('Địa chỉ máy chủ Google Apps Script không hợp lệ.');
  }

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 15000);
  try {
    let resp: Response;
    if (payload.action === 'ping') {
      const sep = cleanUrl.includes('?') ? '&' : '?';
      resp = await fetch(`${cleanUrl}${sep}action=ping&_t=${Date.now()}`, {
        method: 'GET',
        redirect: 'follow',
        signal: controller.signal,
      });
    } else {
      resp = await fetch(cleanUrl, {
        method: 'POST',
        headers: { 'Content-Type': 'text/plain;charset=utf-8' },
        redirect: 'follow',
        body: JSON.stringify({
          ...payload,
          sheetName: LICENSE_SHEET_NAME,
          tabName: LICENSE_TAB_NAME,
          appName: 'BHT MATRIX',
        }),
        signal: controller.signal,
      });
    }
    if (!resp.ok) {
      throw new Error(`Google Apps Script trả về lỗi HTTP ${resp.status}.`);
    }
    const dateHdr = resp.headers.get('date');
    const hdrMs = dateHdr ? Date.parse(dateHdr) : NaN;
    const text = await resp.text();
    try {
      const json = JSON.parse(text);
      if (json && typeof json === 'object' && Number.isFinite(hdrMs) && !json.serverNowMs) {
        json.serverNowMs = hdrMs;
      }
      return json;
    } catch {
      throw new Error(
        'Google Apps Script chưa trả về JSON hợp lệ. Vui lòng kiểm tra lại quyền truy cập Web App ("Bất kỳ ai" / "Anyone").'
      );
    }
  } finally {
    clearTimeout(timeout);
  }
}

app.get('/api/license/status', (req, res) => {
  const hwid = getMachineHwidServer();
  const pendingVerifyKey = licenseStore.getPendingVerifyKey();
  const license = readStoredLicenseServer();
  const scriptUrl = resolveEffectiveLicenseScriptUrl();
  res.json({
    success: true,
    hwid,
    scriptUrl,
    pendingVerifyKey: pendingVerifyKey || undefined,
    license: {
      ...license,
      scriptUrl: license.scriptUrl || scriptUrl,
    },
  });
});

app.post('/api/license/ping', async (req, res) => {
  try {
    const rawUrl = String(req.body?.scriptUrl || '').trim();
    const effectiveUrl = resolveEffectiveLicenseScriptUrl(rawUrl);
    if (!effectiveUrl) {
      return res.status(400).json({ error: 'Vui lòng dán đường dẫn Google Apps Script (/exec) để kiểm tra kết nối.' });
    }
    const result = await callGoogleAppsScriptServer(effectiveUrl, { action: 'ping' });
    if (result?.ok) {
      const current = readStoredLicenseServer();
      writeStoredLicenseServer({ ...current, scriptUrl: effectiveUrl });
    }
    return res.json({ success: Boolean(result?.ok), data: result, scriptUrl: effectiveUrl });
  } catch (error: any) {
    return res.status(400).json({ error: extractErrorMessage(error) });
  }
});

app.post('/api/license/activate', async (req, res) => {
  try {
    const licenseKey = String(req.body?.licenseKey || '').trim().toUpperCase();
    const customUrl = String(req.body?.scriptUrl || '').trim();
    const effectiveUrl = resolveEffectiveLicenseScriptUrl(customUrl);
    const hwid = getMachineHwidServer();
    const current = readStoredLicenseServer();

    if (!licenseKey) {
      return res.status(400).json({ error: 'Vui lòng nhập Mã Key bản quyền.' });
    }
    if (!effectiveUrl) {
      return res.status(400).json({
        error:
          'Chưa cấu hình Link Google Apps Script (/exec) kết nối với Google Sheet "QUẢN LÝ BẢN QUYỀN BHT MATRIX". Vui lòng cấu hình trong mục Kết nối Google Sheet hoặc liên hệ tác giả.',
      });
    }

    const remote = await callGoogleAppsScriptServer(effectiveUrl, {
      action: 'activate',
      licenseKey,
      hwid,
    });
    const remoteNowMs = typeof remote?.serverNowMs === 'number' ? remote.serverNowMs : Date.now();

    if (!remote?.ok) {
      return res.status(400).json({
        ok: false,
        code: remote?.code || 'ACTIVATION_FAILED',
        error: remote?.message || 'Kích hoạt bản quyền thất bại.',
        hwid,
      });
    }

    const durationDays = typeof remote.durationDays === 'number' ? remote.durationDays : Number(remote.durationDays) || 0;
    let expiresAt = String(remote.expiresAt || '').trim();
    if (durationDays === 0) expiresAt = 'Vĩnh viễn';
    else if (!expiresAt && durationDays > 0) {
      expiresAt = formatVnDateFromMs(remoteNowMs + durationDays * 24 * 60 * 60 * 1000);
    }

    const saved = writeStoredLicenseServer(
      {
        ...current,
        active: true,
        status: 'active',
        licenseKey: String(remote.licenseKey || licenseKey).trim(),
        customerName: String(remote.customerName || '').trim(),
        contact: String(remote.contact || '').trim(),
        durationDays,
        activatedAt: String(remote.activatedAt || '').trim(),
        expiresAt,
        hwid,
        lastCheckedAt: String(remote.lastCheckedAt || '').trim(),
        note: String(remote.note || '').trim(),
        scriptUrl: effectiveUrl,
        trialUsed: true,
        clockTampered: false,
        lastSeenMs: remoteNowMs,
        message: String(remote.message || 'Kích hoạt bản quyền thành công!'),
      },
      remoteNowMs
    );

    if (!saved.accessAllowed) {
      return res.status(400).json({
        ok: false,
        code: 'EXPIRED',
        error: saved.message || 'Mã Key này đã hết hạn.',
        license: saved,
        hwid,
      });
    }

    return res.json({
      success: true,
      ok: true,
      message: saved.message || 'Kích hoạt bản quyền thành công!',
      hwid,
      license: saved,
    });
  } catch (error: any) {
    return res.status(400).json({ error: extractErrorMessage(error) });
  }
});

app.post('/api/license/verify', async (req, res) => {
  try {
    const stored = readStoredLicenseServer();
    const licenseKey = String(req.body?.licenseKey || stored.licenseKey || '').trim().toUpperCase();
    const customUrl = String(req.body?.scriptUrl || '').trim();
    const effectiveUrl = resolveEffectiveLicenseScriptUrl(customUrl);
    const hwid = getMachineHwidServer();

    if (!licenseKey) {
      return res.status(400).json({ error: 'Chưa có Mã Key bản quyền để kiểm tra.' });
    }
    if (!effectiveUrl) {
      return res.status(400).json({ error: 'Chưa cấu hình Link Google Apps Script (/exec).' });
    }

    const remote = await callGoogleAppsScriptServer(effectiveUrl, {
      action: 'verify',
      licenseKey,
      hwid,
    });
    const remoteNowMs = typeof remote?.serverNowMs === 'number' ? remote.serverNowMs : Date.now();

    if (!remote?.ok) {
      const code = String(remote?.code || '');
      const statusMap: Record<string, LicenseStatus> = {
        LOCKED: 'locked',
        EXPIRED: 'expired',
        HWID_MISMATCH: 'mismatch',
        NOT_FOUND: 'expired',
      };
      const updatedInvalid = writeStoredLicenseServer(
        {
          ...stored,
          active: false,
          status: statusMap[code] || 'expired',
          licenseKey,
          hwid,
          trialUsed: true,
          lastSeenMs: remoteNowMs,
          lastCheckedAt: new Date(remoteNowMs).toLocaleString('vi-VN'),
          scriptUrl: effectiveUrl,
          message: remote?.message || 'Bản quyền không còn hợp lệ.',
        },
        remoteNowMs
      );
      return res.status(400).json({
        ok: false,
        code,
        error: updatedInvalid.message,
        license: updatedInvalid,
      });
    }

    const durationDays = typeof remote.durationDays === 'number' ? remote.durationDays : Number(remote.durationDays) || 0;
    let expiresAt = String(remote.expiresAt || stored.expiresAt || '').trim();
    if (durationDays === 0) expiresAt = 'Vĩnh viễn';
    else if (!expiresAt && durationDays > 0) {
      expiresAt = formatVnDateFromMs(remoteNowMs + durationDays * 24 * 60 * 60 * 1000);
    }

    const saved = writeStoredLicenseServer(
      {
        ...stored,
        active: true,
        status: 'active',
        licenseKey: String(remote.licenseKey || licenseKey).trim(),
        customerName: String(remote.customerName || stored.customerName || '').trim(),
        contact: String(remote.contact || stored.contact || '').trim(),
        durationDays,
        activatedAt: String(remote.activatedAt || stored.activatedAt || '').trim(),
        expiresAt,
        hwid,
        lastCheckedAt: String(remote.lastCheckedAt || '').trim(),
        note: String(remote.note || stored.note || '').trim(),
        scriptUrl: effectiveUrl,
        trialUsed: true,
        clockTampered: false,
        lastSeenMs: remoteNowMs,
        message: String(remote.message || 'Bản quyền đang hoạt động hợp lệ.'),
      },
      remoteNowMs
    );

    if (!saved.accessAllowed) {
      return res.status(400).json({
        ok: false,
        code: 'EXPIRED',
        error: saved.message || 'Mã Key bản quyền đã hết hạn.',
        license: saved,
      });
    }

    return res.json({
      success: true,
      ok: true,
      message: saved.message || 'Bản quyền đang hoạt động hợp lệ!',
      license: saved,
    });
  } catch (error: any) {
    return res.status(400).json({ error: extractErrorMessage(error) });
  }
});

app.post('/api/license/deactivate', (_req, res) => {
  const resetInfo = licenseStore.deactivateKey();
  res.json({ success: true, license: resetInfo });
});

// Khóa toàn bộ API nghiệp vụ khi hết hạn bản quyền hoặc hết ngày dùng thử
app.use(
  [
    '/api/generate-matrix',
    '/api/generate-gdpt-objectives',
    '/api/parse-curriculum-file',
    '/api/extract-textbook-content',
    '/api/fetch-textbook-link',
    '/api/parse-exam-file',
    '/api/generate-similar-exams',
    '/api/generate-exam-paper',
    '/api/regenerate-diagram',
    '/api/generate-traditional-exam',
    '/api/regenerate-traditional-exam-paper',
    '/api/solve-traditional-answers',
    '/api/analyze-uploaded-matrix',
    '/api/generate-exam-from-uploaded-matrix',
    '/api/search-educational-images',
    '/api/generate-question-image',
  ],
  requireActiveLicense
);

// Endpoint to verify API Key (supports user custom key test connection)
app.post('/api/verify-api-key', async (req, res) => {
  try {
    const customKey = getApiKeyFromReq(req);
    if (!customKey) {
      return res.status(400).json({ error: 'Vui lòng nhập mã API Key để kiểm tra.' });
    }
    const ai = await getGenAI(customKey);
    const response = await callGeminiWithFallback(ai, {
      preferredModel: 'gemini-helium',
      fastMode: true,
      contents: 'Ping: trả về duy nhất chữ "PONG".',
    });
    return res.json({
      success: true,
      message: 'Kết nối API Key thành công! Mã khóa hoàn toàn hợp lệ và hoạt động tốt.',
      reply: response.text?.trim() || 'PONG',
    });
  } catch (error: any) {
    console.error('Error verifying API Key:', error);
    return res.status(400).json({
      error: `API Key không hợp lệ hoặc không có quyền truy cập: ${extractErrorMessage(error)}`,
    });
  }
});

// AI Generation Endpoint for CV 7991 Matrix & Specification Table
app.post('/api/generate-matrix', async (req, res) => {
  try {
    const {
      subject,
      grade,
      examType,
      duration,
      schoolName,
      topics,
      distributionPreference,
      additionalRequirements,
      textbookData,
    } = req.body;

    if (!subject || !grade) {
      return res.status(400).json({ error: 'Môn học và Khối lớp là bắt buộc.' });
    }

    const ai = await getGenAI(getApiKeyFromReq(req));

    const systemPrompt = `Bạn là chuyên gia khảo thí và đo lường giáo dục của Bộ Giáo dục và Đào tạo Việt Nam, nắm vững Công văn số 7991/BGDĐT-GDTrH ngày 17/12/2024 về thực hiện kiểm tra, đánh giá đối với cấp THCS, THPT theo Chương trình Giáo dục phổ thông 2018 (CT GDPT 2018).

NHIỆM VỤ:
Tạo Ma trận và Bản đặc tả đề kiểm tra định kì chuẩn xác theo cấu trúc Phụ lục 1 và Phụ lục 2 của Công văn 7991/BGDĐT-GDTrH.

CẤU TRÚC ĐỀ THEO CÔNG VĂN 7991/BGDĐT-GDTrH:
1. Hình thức câu hỏi TNKQ:
   - Nhiều lựa chọn (Phần I): Mỗi câu có 4 phương án chọn 1 phương án đúng. Thông thường ~ 3,0 điểm (tỉ lệ 30%).
   - "Đúng – Sai" (Phần II): Mỗi câu có 4 ý a, b, c, d; học sinh chọn Đúng hoặc Sai cho từng ý. Thông thường ~ 2,0 điểm (tỉ lệ 20%).
   - Trả lời ngắn (Phần III): Học sinh điền câu trả lời ngắn. Thông thường ~ 2,0 điểm (tỉ lệ 20%). (Lưu ý: Với môn không dùng dạng trả lời ngắn như Ngữ văn hoặc một số môn đặc thù, số điểm được chuyển phù hợp sang Đúng - Sai hoặc Tự luận).
2. Hình thức Tự luận:
   - Thường ~ 3,0 điểm (tỉ lệ 30%).
3. Tỉ lệ mức độ đánh giá:
   - Biết (Nhận biết): khoảng 40% (4,0 điểm)
   - Hiểu (Thông hiểu): khoảng 30% (3,0 điểm)
   - Vận dụng: khoảng 30% (3,0 điểm)
   - Tổng điểm toàn đề: 10,0 điểm (100%).

Yêu cầu cần đạt trong Bản đặc tả:
- ĐỐI VỚI CHỦ ĐỀ / ĐƠN VỊ KIẾN THỨC MÀ GIÁO VIÊN ĐÃ NHẬP NỘI DUNG YÊU CẦU CẦN ĐẠT: TUYỆT ĐỐI GIỮ NGUYÊN NGUYÊN VĂN nội dung giáo viên đã nhập, KHÔNG ĐƯỢC TỰ Ý THÊM, BỚT hay viết lại nội dung bảng đặc tả yêu cầu cần đạt đó.
- ĐỐI VỚI CHỦ ĐỀ / ĐƠN VỊ KIẾN THỨC MÀ GIÁO VIÊN KHÔNG NHẬP YÊU CẦU CẦN ĐẠT:
  + Nếu giáo viên có tải lên file Sách giáo khoa hoặc tài liệu chứa Yêu cầu cần đạt (textbookData): BẮT BUỘC dựa trực tiếp vào nội dung tài liệu đó để viết Bản đặc tả có Yêu cầu cần đạt phù hợp ĐÚNG môn học, khối lớp và từng bài học/chủ đề.
  + Đầy đủ các mức độ nhận thức (Nhận biết, Thông hiểu, Vận dụng) tương ứng với câu hỏi trong Ma trận.
  + Dùng ngôn ngữ phổ thông cụ thể, rõ ràng, sát SGK hiện hành — TUYỆT ĐỐI KHÔNG dùng từ ngữ hàn lâm, trừu tượng, quá cấp độ hoặc nhầm sang môn/lớp khác.
- Ghi rõ số câu hỏi và mã định danh câu / năng lực (ví dụ: "(1)", "(C1, NL1)").

${buildStrictCurriculumLockInstruction(subject, grade)}

Định dạng JSON trả về phải tuân thủ nghiêm ngặt schema được yêu cầu.`;

    const textbookNote = buildTextbookReferenceInstruction(textbookData, subject, grade);
    const userPrompt = `Hãy tạo Ma trận và Bản đặc tả đề kiểm tra định kì theo Công văn 7991/BGDĐT-GDTrH:
- Môn học: ${subject}
- Lớp: ${grade}
- Kì kiểm tra: ${examType || 'Cuối học kì 1'}
- Thời gian làm bài: ${duration || '90'} phút
- Trường / Đơn vị: ${schoolName || 'TRƯỜNG THPT CHUẨN'}
- Các chủ đề / bài học trọng tâm cần kiểm tra: ${topics ? JSON.stringify(topics) : 'Tự động chọn các chủ đề trọng tâm chuẩn SGK GDPT 2018 của kì thi này'}
- Cấu hình phân phối điểm/câu: ${distributionPreference || 'Chuẩn CV 7991 (Nhiều lựa chọn 3.0đ, Đúng-Sai 2.0đ, Trả lời ngắn 2.0đ, Tự luận 3.0đ; Tỉ lệ Biết 40%, Hiểu 30%, Vận dụng 30%)'}
- Yêu cầu bổ sung của giáo viên: ${additionalRequirements || 'Không'}${textbookNote ? `\n\n${textbookNote}` : ''}`;

    const response = await callGeminiWithFallback(ai, {
      systemInstruction: systemPrompt,
      contents: buildContentsWithTextbookPdf(userPrompt, textbookData),
      responseMimeType: 'application/json',
      responseSchema: {
        type: Type.OBJECT,
        properties: {
          titleInfo: {
            type: Type.OBJECT,
            properties: {
              departmentName: { type: Type.STRING },
              schoolName: { type: Type.STRING },
              examTitle: { type: Type.STRING },
              subject: { type: Type.STRING },
              grade: { type: Type.STRING },
              academicYear: { type: Type.STRING },
              durationMinutes: { type: Type.INTEGER },
            },
            required: ['departmentName', 'schoolName', 'examTitle', 'subject', 'grade', 'durationMinutes'],
          },
          scoreSettings: {
            type: Type.OBJECT,
            properties: {
              multipleChoiceScore: { type: Type.NUMBER },
              trueFalseScore: { type: Type.NUMBER },
              shortAnswerScore: { type: Type.NUMBER },
              essayScore: { type: Type.NUMBER },
              totalScore: { type: Type.NUMBER },
            },
            required: ['multipleChoiceScore', 'trueFalseScore', 'shortAnswerScore', 'essayScore', 'totalScore'],
          },
          items: {
            type: Type.ARRAY,
            description: 'Danh sách các nội dung/đơn vị kiến thức chi tiết',
            items: {
              type: Type.OBJECT,
              properties: {
                id: { type: Type.STRING },
                topicName: { type: Type.STRING, description: 'Chủ đề / Chương' },
                unitName: { type: Type.STRING, description: 'Nội dung / Đơn vị kiến thức' },
                learningObjectives: {
                  type: Type.OBJECT,
                  description: 'Yêu cầu cần đạt chuẩn GDPT 2018',
                  properties: {
                    recognition: { type: Type.STRING, description: 'Nhận biết: gạch đầu dòng các yêu cầu' },
                    comprehension: { type: Type.STRING, description: 'Thông hiểu: gạch đầu dòng các yêu cầu' },
                    application: { type: Type.STRING, description: 'Vận dụng: gạch đầu dòng các yêu cầu' },
                  },
                  required: ['recognition', 'comprehension', 'application'],
                },
                multipleChoice: {
                  type: Type.OBJECT,
                  description: 'TNKQ Nhiều lựa chọn',
                  properties: {
                    recognition: { type: Type.INTEGER },
                    comprehension: { type: Type.INTEGER },
                    application: { type: Type.INTEGER },
                    note: { type: Type.STRING },
                  },
                  required: ['recognition', 'comprehension', 'application'],
                },
                trueFalse: {
                  type: Type.OBJECT,
                  description: 'TNKQ Đúng - Sai',
                  properties: {
                    recognition: { type: Type.INTEGER },
                    comprehension: { type: Type.INTEGER },
                    application: { type: Type.INTEGER },
                    note: { type: Type.STRING },
                  },
                  required: ['recognition', 'comprehension', 'application'],
                },
                shortAnswer: {
                  type: Type.OBJECT,
                  description: 'TNKQ Trả lời ngắn',
                  properties: {
                    recognition: { type: Type.INTEGER },
                    comprehension: { type: Type.INTEGER },
                    application: { type: Type.INTEGER },
                    note: { type: Type.STRING },
                  },
                  required: ['recognition', 'comprehension', 'application'],
                },
                essay: {
                  type: Type.OBJECT,
                  description: 'Tự luận',
                  properties: {
                    recognition: { type: Type.INTEGER },
                    comprehension: { type: Type.INTEGER },
                    application: { type: Type.INTEGER },
                    note: { type: Type.STRING },
                  },
                  required: ['recognition', 'comprehension', 'application'],
                },
              },
              required: ['id', 'topicName', 'unitName', 'learningObjectives', 'multipleChoice', 'trueFalse', 'shortAnswer', 'essay'],
            },
          },
          notes: {
            type: Type.ARRAY,
            items: { type: Type.STRING },
            description: 'Ghi chú chân trang theo CV 7991',
          },
        },
        required: ['titleInfo', 'scoreSettings', 'items'],
      },
    });

    const parsedData = safeParseAiJson(response.text, {});
    if (Array.isArray(parsedData.items)) {
      parsedData.items = parsedData.items.map((it: any) => ({
        ...it,
        learningObjectives: ensureCV7991LearningObjectives(it, subject, grade),
      }));
    }

    return res.json({
      success: true,
      data: parsedData,
    });
  } catch (error: any) {
    console.error('Error generating matrix with Gemini:', error);
    return res.status(error?.statusCode || 500).json({
      error: extractErrorMessage(error),
    });
  }
});

// AI Endpoint to generate exact GDPT 2018 Learning Objectives for a specific lesson/topic
app.post('/api/generate-gdpt-objectives', async (req, res) => {
  try {
    const { subject, grade, topicName, unitName, coreObjectives, includeAdvanced = false, textbookData } = req.body;

    if (!unitName && !topicName) {
      return res.status(400).json({ error: 'Tên bài học hoặc chủ đề không được để trống' });
    }

    const cleanCore = typeof coreObjectives === 'string' ? coreObjectives.trim() : '';

    // Nếu người dùng đã tự nhập YCCĐ cho chủ đề/bài học -> bảo toàn nguyên văn 100%, tuyệt đối không tự ý thêm bớt
    if (cleanCore) {
      const guardedDirect = includeAdvanced
        ? ensureTraditionalLearningObjectives(
            { unitName: unitName || '', topicName: topicName || '', customObjectivesRaw: cleanCore, userProvidedObjectives: true },
            subject || '',
            grade || ''
          )
        : ensureCV7991LearningObjectives(
            { unitName: unitName || '', topicName: topicName || '', customObjectivesRaw: cleanCore, userProvidedObjectives: true },
            subject || '',
            grade || ''
          );
      return res.json({
        success: true,
        data: guardedDirect,
      });
    }

    const ai = await getGenAI(getApiKeyFromReq(req));

    const systemPrompt = `Bạn là chuyên gia thẩm định chương trình giáo dục phổ thông Việt Nam (Chương trình GDPT 2018 theo Thông tư 32/2018/TT-BGDĐT và Công văn 7991/BGDĐT-GDTrH của Bộ GD&ĐT).
Nhiệm vụ của bạn là xây dựng Yêu cầu cần đạt (Bản đặc tả đề kiểm tra) CHÍNH XÁC cho đúng môn học, đúng khối lớp, đúng đơn vị kiến thức (bài học) và chủ đề được yêu cầu.

QUY TẮC BẮT BUỘC:
1. NẾU CÓ TÀI LIỆU SÁCH GIÁO KHOA HOẶC FILE CHỨA YÊU CẦU CẦN ĐẠT ĐÍNH KÈM (textbookData): BẮT BUỘC đọc kĩ và dựa trực tiếp vào nội dung tài liệu đó để viết Yêu cầu cần đạt phù hợp ĐÚNG môn học "${subject || ''}" LỚP "${grade || ''}".
2. Nội dung phải chính xác theo chuẩn CT GDPT 2018 môn học "${subject || ''}" LỚP "${grade || ''}" (Kết nối tri thức, Chân trời sáng tạo, Cánh diều). TUYỆT ĐỐI KHÔNG lấy YCCĐ của khối lớp khác, môn học khác hoặc bài học khác. Viết bằng ngôn ngữ phổ thông gần gũi, dễ hiểu — CẤM TỪ NGỮ HÀN LÂM, đại học hay sáo rỗng.
${buildStrictCurriculumLockInstruction(subject || '', grade || '')}
3. Phân chia rõ ràng các cấp độ nhận thức theo CT GDPT 2018 và Bộ GD&ĐT:
   - recognition (Nhận biết): Dùng các động từ cụ thể như 'Nêu được...', 'Kể tên được...', 'Nhận biết được...', 'Phát biểu được...', 'Chỉ ra được...', 'Xác định được...'.
   - comprehension (Thông hiểu): Dùng các động từ cụ thể như 'Giải thích được vì sao...', 'Phân biệt được...', 'So sánh được...', 'Trình bày được...', 'Mô tả được...'.
   - application (Vận dụng): Dùng các động từ cụ thể như 'Vận dụng được...', 'Tính được...', 'Thực hành/Làm bài tập được...', 'Liên hệ giải thích tình huống thực tế gần gũi...'.
   ${includeAdvanced ? "- advanced (Vận dụng cao): Dùng các động từ cụ thể vừa sức khối lớp như 'Vận dụng linh hoạt kiến thức để giải quyết tình huống thực tế mới...', 'Đề xuất cách làm/phương án phù hợp...'." : ''}
4. Trả về định dạng JSON. Mỗi trường là các gạch đầu dòng '- ', tuyệt đối không để trống bất kỳ mức độ nào.`;

    const textbookNote = buildTextbookReferenceInstruction(textbookData, subject || '', grade || '');
    const userPrompt = `Hãy phân tích và viết Yêu cầu cần đạt chuẩn CT GDPT 2018 theo từng mức độ nhận thức cho:
- Môn học: ${subject || 'Khoa học tự nhiên'}
- Khối lớp: ${grade || 'Lớp 7'}
- Chủ đề: ${topicName || 'Chủ đề bài học'}
- Đơn vị kiến thức / Bài học: ${unitName || topicName}${textbookNote ? `\n\n${textbookNote}` : ''}

Yêu cầu xuất ra JSON tuân thủ đúng nội dung sách giáo khoa/tài liệu đính kèm (nếu có), đúng môn học, khối lớp và dùng ngôn ngữ phổ thông không hàn lâm.`;

    const schemaProperties: Record<string, any> = {
      recognition: { type: Type.STRING, description: 'Yêu cầu cần đạt mức Nhận biết' },
      comprehension: { type: Type.STRING, description: 'Yêu cầu cần đạt mức Thông hiểu' },
      application: { type: Type.STRING, description: 'Yêu cầu cần đạt mức Vận dụng' },
    };
    const requiredFields = ['recognition', 'comprehension', 'application'];
    if (includeAdvanced) {
      schemaProperties.advanced = { type: Type.STRING, description: 'Yêu cầu cần đạt mức Vận dụng cao' };
      requiredFields.push('advanced');
    }

    const response = await callGeminiWithFallback(ai, {
      systemInstruction: systemPrompt,
      contents: buildContentsWithTextbookPdf(userPrompt, textbookData),
      responseMimeType: 'application/json',
      responseSchema: {
        type: Type.OBJECT,
        properties: schemaProperties,
        required: requiredFields,
      },
    });

    const parsedData = safeParseAiJson(response.text, {});
    const guarded = includeAdvanced
      ? ensureTraditionalLearningObjectives(
          { unitName: unitName || '', topicName: topicName || '', customObjectivesRaw: cleanCore, learningObjectives: parsedData },
          subject || '',
          grade || ''
        )
      : ensureCV7991LearningObjectives(
          { unitName: unitName || '', topicName: topicName || '', customObjectivesRaw: cleanCore, learningObjectives: parsedData },
          subject || '',
          grade || ''
        );

    return res.json({
      success: true,
      data: guarded,
    });
  } catch (error: any) {
    console.error('Error generating GDPT objectives with Gemini:', error);
    return res.status(error?.statusCode || 500).json({
      error: extractErrorMessage(error),
    });
  }
});

// AI Endpoint to parse curriculum text from uploaded Word/Excel documents
app.post('/api/parse-curriculum-file', async (req, res) => {
  try {
    const { fileText, fileName, subject, grade } = req.body;
    if (!fileText || fileText.trim().length === 0) {
      return res.status(400).json({ error: 'Nội dung file rỗng' });
    }

    const ai = await getGenAI(getApiKeyFromReq(req));

    const systemPrompt = `Bạn là trợ lí chuyên gia giáo dục của Bộ GD&ĐT Việt Nam theo Chương trình GDPT 2018 (CV 7991/BGDĐT-GDTrH).
Nhiệm vụ: Trích xuất và cấu trúc hóa các Chủ đề, Bài học / Nội dung kiến thức và Yêu cầu cần đạt (YCCĐ) theo các mức độ nhận thức (Nhận biết, Thông hiểu, Vận dụng) từ tài liệu do giáo viên tải lên (${subject ? `Môn: ${subject}` : ''} ${grade ? `Lớp: ${grade}` : ''}).

QUY TẮC BẮT BUỘC:
1. Trích xuất chính xác tên Chủ đề (topicName) và tên từng Bài học / Đơn vị kiến thức (unitName).
2. NẾU TÀI LIỆU ĐÃ CÓ SẴN NỘI DUNG YÊU CẦU CẦN ĐẠT cho từng chủ đề/bài học: BẮT BUỘC giữ NGUYÊN VĂN nội dung YCCĐ đó (đặt vào recognition/comprehension/application tương ứng), TUYỆT ĐỐI KHÔNG tự ý thêm bớt hoặc viết lại. Mức độ nào trong tài liệu không ghi thì để chuỗi rỗng "".
3. NẾU TÀI LIỆU LÀ SÁCH GIÁO KHOA / BÀI GIẢNG CHƯA GHI SẴN BẢNG YCCĐ: Hãy dựa trực tiếp vào nội dung kiến thức trong tài liệu đó kết hợp chuẩn CT GDPT 2018 đúng môn "${subject || ''}" lớp "${grade || ''}" để viết Yêu cầu cần đạt phù hợp bằng ngôn ngữ phổ thông cụ thể, dễ hiểu — TUYỆT ĐỐI KHÔNG dùng từ ngữ hàn lâm.
4. Nếu tài liệu có ghi điểm số hoặc số tiết tương ứng, trích xuất vào allocatedScore (số thập phân, ví dụ 1.5, 2.0).`;

    const userPrompt = `Hãy trích xuất danh sách Chủ đề, Bài học và Yêu cầu cần đạt từ tài liệu "${fileName || 'Tài liệu'}" (${subject || ''} ${grade || ''}):

${fileText.slice(0, 25000)}`;

    const response = await callGeminiWithFallback(ai, {
      systemInstruction: systemPrompt,
      contents: userPrompt,
      responseMimeType: 'application/json',
      responseSchema: {
        type: Type.ARRAY,
        items: {
          type: Type.OBJECT,
          properties: {
            topicName: { type: Type.STRING },
            unitName: { type: Type.STRING },
            allocatedScore: { type: Type.NUMBER },
            learningObjectives: {
              type: Type.OBJECT,
              properties: {
                recognition: { type: Type.STRING },
                comprehension: { type: Type.STRING },
                application: { type: Type.STRING },
              },
              required: ['recognition', 'comprehension', 'application'],
            },
          },
          required: ['topicName', 'unitName', 'learningObjectives'],
        },
      },
    });

    const parsedData = safeParseAiJson(response.text, []);
    return res.json({
      success: true,
      data: parsedData,
    });
  } catch (error: any) {
    console.error('Error parsing curriculum file with Gemini:', error);
    return res.status(error?.statusCode || 500).json({
      error: extractErrorMessage(error),
    });
  }
});

function decodeURIComponentSafe(val: string): string {
  try {
    return decodeURIComponent(val || '');
  } catch {
    return val || '';
  }
}

function isDisallowedExternalHost(hostname: string): boolean {
  const h = (hostname || '').toLowerCase().trim();
  if (!h) return true;
  if (h === 'localhost' || h === '::1' || h === '[::1]' || h.endsWith('.local') || h.endsWith('.internal')) {
    return true;
  }
  const ipMatch = h.match(/^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/);
  if (ipMatch) {
    const a = Number(ipMatch[1]);
    const b = Number(ipMatch[2]);
    if (a === 127 || a === 10 || a === 0) return true;
    if (a === 169 && b === 254) return true;
    if (a === 192 && b === 168) return true;
    if (a === 172 && b >= 16 && b <= 31) return true;
  }
  return false;
}

function normalizeTextbookShareUrl(urlObj: URL): string {
  const host = urlObj.hostname.toLowerCase();
  const full = urlObj.toString();
  // Google Docs -> direct plain text export
  const docsMatch = full.match(/docs\.google\.com\/document\/d\/([a-zA-Z0-9_-]+)/);
  if (docsMatch && docsMatch[1]) {
    return `https://docs.google.com/document/d/${docsMatch[1]}/export?format=txt`;
  }
  // Google Drive file -> direct download
  if (host.includes('drive.google.com')) {
    const fileMatch = full.match(/\/file\/d\/([a-zA-Z0-9_-]+)/);
    const idParam = urlObj.searchParams.get('id');
    const fileId = fileMatch?.[1] || idParam;
    if (fileId) {
      return `https://drive.google.com/uc?export=download&id=${fileId}`;
    }
  }
  return full;
}

function stripHtmlToReadableText(html: string): { title: string; text: string } {
  const titleMatch = html.match(/<title[^>]*>([\s\S]*?)<\/title>/i);
  const title = titleMatch ? titleMatch[1].replace(/\s+/g, ' ').trim() : '';
  const cleaned = html
    .replace(/<script[\s\S]*?<\/script>/gi, ' ')
    .replace(/<style[\s\S]*?<\/style>/gi, ' ')
    .replace(/<noscript[\s\S]*?<\/noscript>/gi, ' ')
    .replace(/<svg[\s\S]*?<\/svg>/gi, ' ')
    .replace(/<\/(p|div|li|h[1-6]|tr|br)>/gi, '\n')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&quot;/gi, '"')
    .replace(/[ \t]+/g, ' ')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
  return { title, text: cleaned };
}

async function extractTextbookBufferServer(
  buffer: Buffer,
  fileName: string,
  fileType: string,
  opts: { apiKey?: string; subject?: string; grade?: string; bookSeries?: string } = {}
): Promise<{ extractedText: string; pageCount?: number }> {
  let extractedText = '';
  let pageCount: number | undefined;
  const lowerName = (fileName || '').toLowerCase();

  if (fileType === 'docx' || lowerName.endsWith('.docx')) {
    try {
      const mammoth = await getMammoth();
      const mammothRes = await mammoth.extractRawText({ buffer });
      extractedText = (mammothRes?.value || '').trim();
    } catch (mErr: any) {
      console.warn('Textbook mammoth extract warning:', mErr?.message);
    }
  } else if (fileType === 'pdf' || lowerName.endsWith('.pdf')) {
    try {
      const PDFParseCtor = await getPdfParseCtor();
      const parser = new PDFParseCtor({ data: buffer });
      const textRes = await parser.getText();
      await parser.destroy();
      extractedText = String(textRes?.text || (typeof textRes === 'string' ? textRes : '')).trim();
      if (typeof (textRes as any)?.total === 'number') {
        pageCount = (textRes as any).total;
      }
    } catch (pErr: any) {
      console.warn('Textbook PDFParse warning (will try Gemini OCR if small):', pErr?.message);
    }

    // Nếu PDF scan dưới 18MB và chưa lấy được text đáng kể, dùng Gemini OCR
    if (extractedText.length < 120 && buffer.length <= 18 * 1024 * 1024) {
      try {
        if (opts.apiKey || process.env.GEMINI_API_KEY) {
          const ai = await getGenAI(opts.apiKey || '');
          const ocrRes = await callGeminiWithFallback(ai, {
            preferredModel: 'gemini-helium',
            fastMode: true,
            contents: [
              {
                inlineData: {
                  data: buffer.toString('base64'),
                  mimeType: 'application/pdf',
                },
              },
              {
                text: `Hãy trích xuất nguyên văn các mục, tên bài học, khái niệm cốt lõi, phân loại, tính chất, công thức, ví dụ và Yêu cầu cần đạt có trong tài liệu Sách giáo khoa này (${opts.bookSeries || ''} ${opts.subject || ''} ${opts.grade ? `Lớp ${opts.grade}` : ''}). Giữ nguyên thuật ngữ và phân loại đúng theo sách giáo khoa, trình bày gọn gàng theo từng bài/mục.`,
              },
            ],
          });
          const aiText = (ocrRes.text || '').trim();
          if (aiText.length > extractedText.length) {
            extractedText = aiText;
          }
        }
      } catch (ocrErr: any) {
        console.warn('Gemini textbook PDF OCR fallback warning:', ocrErr?.message);
      }
    }
  } else {
    extractedText = buffer.toString('utf8').trim();
  }

  return { extractedText, pageCount };
}

// Endpoint trích xuất văn bản Sách giáo khoa / Tài liệu tham khảo (.pdf, .docx, .txt) để AI bám sát SGK
app.post('/api/extract-textbook-content', async (req, res) => {
  try {
    const { fileName, fileType, base64Data, fileText, subject, grade, bookSeries } = req.body || {};
    let extractedText = typeof fileText === 'string' ? fileText.trim() : '';

    if (base64Data && !extractedText) {
      const buffer = Buffer.from(base64Data, 'base64');
      const parsed = await extractTextbookBufferServer(buffer, fileName || '', fileType || '', {
        apiKey: getApiKeyFromReq(req),
        subject,
        grade,
        bookSeries,
      });
      extractedText = parsed.extractedText;
    }

    if (!extractedText) {
      return res.status(400).json({
        error: 'Không đọc được chữ từ file tải lên (có thể file PDF là ảnh scan chưa có API Key Gemini). Hãy kiểm tra API Key hoặc dán nội dung SGK trực tiếp.',
      });
    }

    return res.json({
      success: true,
      data: {
        fileName: fileName || 'sgk',
        extractedText: extractedText.slice(0, 60000),
        charCount: Math.min(extractedText.length, 60000),
      },
    });
  } catch (error: any) {
    console.error('Error in /api/extract-textbook-content:', error);
    return res.status(error?.statusCode || 500).json({
      error: extractErrorMessage(error),
    });
  }
});

// Endpoint đọc nội dung từ Link chứa tài liệu / SGK / Google Docs / Google Drive / Trang web bài học
app.post('/api/fetch-textbook-link', async (req, res) => {
  try {
    const { url, title, subject, grade } = req.body || {};
    const rawUrl = String(url || '').trim();
    if (!rawUrl) {
      return res.status(400).json({ error: 'Vui lòng nhập đường dẫn URL tài liệu.' });
    }

    let parsedUrl: URL;
    try {
      parsedUrl = new URL(rawUrl);
    } catch {
      return res.status(400).json({ error: 'Đường link không đúng định dạng URL.' });
    }

    if (!['http:', 'https:'].includes(parsedUrl.protocol) || isDisallowedExternalHost(parsedUrl.hostname)) {
      return res.status(400).json({ error: 'Chỉ cho phép gắn đường dẫn công khai (http/https) hợp lệ.' });
    }

    const fetchTarget = normalizeTextbookShareUrl(parsedUrl);
    let resp: Response;
    try {
      resp = await fetch(fetchTarget, {
        method: 'GET',
        redirect: 'follow',
        signal: AbortSignal.timeout(25000),
        headers: {
          'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/125.0 Safari/537.36',
          Accept: 'text/html,application/pdf,text/plain,*/*',
        },
      });
    } catch (fetchErr: any) {
      return res.json({
        success: true,
        data: {
          url: rawUrl,
          title: title || parsedUrl.hostname,
          status: 'saved_only',
          extractedText: '',
          warning: `Không kết nối tự động được tới trang web (${fetchErr?.message || 'Timeout'}). Đã gắn link tham khảo.`,
        },
      });
    }

    if (!resp.ok) {
      return res.json({
        success: true,
        data: {
          url: rawUrl,
          title: title || parsedUrl.hostname,
          status: 'saved_only',
          extractedText: '',
          warning: `Trang đích trả về HTTP ${resp.status} (có thể yêu cầu đăng nhập hoặc quyền công khai). Đã gắn link tham khảo.`,
        },
      });
    }

    const ct = (resp.headers.get('content-type') || '').toLowerCase();
    const arrayBuf = await resp.arrayBuffer();
    if (arrayBuf.byteLength > 80 * 1024 * 1024) {
      return res.json({
        success: true,
        data: {
          url: rawUrl,
          title: title || parsedUrl.hostname,
          status: 'saved_only',
          extractedText: '',
          warning: 'Tệp tại đường link vượt quá 80MB để tải trực tiếp từ máy chủ. Đã gắn link tham khảo.',
        },
      });
    }

    const buf = Buffer.from(arrayBuf);
    let extractedTitle = title || parsedUrl.hostname;
    let extractedText = '';

    if (ct.includes('application/pdf') || fetchTarget.toLowerCase().includes('.pdf')) {
      const pdfRes = await extractTextbookBufferServer(buf, 'linked.pdf', 'pdf', {
        apiKey: getApiKeyFromReq(req),
        subject,
        grade,
      });
      extractedText = pdfRes.extractedText;
    } else if (ct.includes('wordprocessingml') || fetchTarget.toLowerCase().includes('.docx')) {
      const docxRes = await extractTextbookBufferServer(buf, 'linked.docx', 'docx', {});
      extractedText = docxRes.extractedText;
    } else if (ct.includes('text/html') || buf.slice(0, 300).toString('utf8').toLowerCase().includes('<html')) {
      const htmlStr = buf.toString('utf8');
      const parsedHtml = stripHtmlToReadableText(htmlStr);
      if (!title && parsedHtml.title) extractedTitle = parsedHtml.title;
      extractedText = parsedHtml.text;
    } else {
      extractedText = buf.toString('utf8').trim();
    }

    const trimmed = (extractedText || '').trim().slice(0, 35000);
    return res.json({
      success: true,
      data: {
        url: rawUrl,
        title: extractedTitle,
        status: trimmed.length > 40 ? 'fetched' : 'saved_only',
        extractedText: trimmed,
        warning: trimmed.length <= 40 ? 'Trang web dùng nội dung động/cần đăng nhập nên chưa đọc được chữ tự động. Đã lưu link tham khảo.' : undefined,
      },
    });
  } catch (error: any) {
    console.error('Error in /api/fetch-textbook-link:', error);
    return res.status(error?.statusCode || 500).json({ error: extractErrorMessage(error) });
  }
});

// JSON Schema for Similar Exam Generation
function buildSimilarExamSchema(flags?: {
  hasPart1?: boolean;
  hasPart2?: boolean;
  hasPart3?: boolean;
  hasPart4?: boolean;
}) {
  const requiredFields = ['examCode', 'title', 'scoreScale'];
  if (flags?.hasPart1) requiredFields.push('part1');
  if (flags?.hasPart2) requiredFields.push('part2');
  if (flags?.hasPart3) requiredFields.push('part3');
  if (flags?.hasPart4) requiredFields.push('part4');
  if (requiredFields.length === 3) {
    requiredFields.push('part1');
  }

  return {
    type: Type.ARRAY,
    description: 'Danh sách các mã đề thi tương tự được tạo ra từ đề thi gốc',
    items: {
      type: Type.OBJECT,
      properties: {
        examCode: { type: Type.STRING, description: 'Mã đề thi, vd: 101, 102' },
        title: { type: Type.STRING, description: 'Tiêu đề đề thi' },
        subject: { type: Type.STRING, description: 'Môn học' },
        grade: { type: Type.STRING, description: 'Khối lớp' },
        durationMinutes: { type: Type.INTEGER, description: 'Thời gian làm bài tính bằng phút' },
        academicYear: { type: Type.STRING },
        schoolName: { type: Type.STRING },
        departmentName: { type: Type.STRING },
        scoreScale: {
          type: Type.OBJECT,
          description: 'Thang điểm tổng và điểm phân bổ từng phần',
          properties: {
            part1Score: { type: Type.NUMBER, description: 'Điểm phần I (TN 4 lựa chọn)' },
            part2Score: { type: Type.NUMBER, description: 'Điểm phần II (TN Đúng Sai)' },
            part3Score: { type: Type.NUMBER, description: 'Điểm phần III (TN Trả lời ngắn)' },
            part4Score: { type: Type.NUMBER, description: 'Điểm phần IV (Tự luận)' },
            totalScore: { type: Type.NUMBER, description: 'Tổng điểm toàn đề (10.0đ)' },
          },
        },
        part1: {
          type: Type.OBJECT,
          description: 'Phần I: TN nhiều phương án lựa chọn (4 chọn 1)',
          properties: {
            title: { type: Type.STRING },
            instructions: { type: Type.STRING },
            questions: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  questionNumber: { type: Type.INTEGER },
                  questionText: { type: Type.STRING },
                  hasImage: { type: Type.BOOLEAN },
                  imageDescription: { type: Type.STRING },
                  imageSvg: { type: Type.STRING },
                  optionA: { type: Type.STRING },
                  optionB: { type: Type.STRING },
                  optionC: { type: Type.STRING },
                  optionD: { type: Type.STRING },
                  correctAnswer: { type: Type.STRING, enum: ['A', 'B', 'C', 'D'] },
                  explanation: { type: Type.STRING },
                  topic: { type: Type.STRING },
                  level: { type: Type.STRING },
                },
                required: ['questionNumber', 'questionText', 'optionA', 'optionB', 'optionC', 'optionD', 'correctAnswer'],
              },
            },
          },
          required: ['title', 'questions'],
        },
        part2: {
          type: Type.OBJECT,
          description: 'Phần II: TN Đúng - Sai (mỗi câu 4 ý a, b, c, d)',
          properties: {
            title: { type: Type.STRING },
            instructions: { type: Type.STRING },
            questions: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  questionNumber: { type: Type.INTEGER },
                  contextText: { type: Type.STRING },
                  hasImage: { type: Type.BOOLEAN },
                  imageDescription: { type: Type.STRING },
                  imageSvg: { type: Type.STRING },
                  items: {
                    type: Type.ARRAY,
                    items: {
                      type: Type.OBJECT,
                      properties: {
                        label: { type: Type.STRING, enum: ['a', 'b', 'c', 'd'] },
                        text: { type: Type.STRING },
                        isCorrect: { type: Type.BOOLEAN },
                        explanation: { type: Type.STRING },
                      },
                      required: ['label', 'text', 'isCorrect'],
                    },
                  },
                  topic: { type: Type.STRING },
                  level: { type: Type.STRING },
                },
                required: ['questionNumber', 'contextText', 'items'],
              },
            },
          },
          required: ['title', 'questions'],
        },
        part3: {
          type: Type.OBJECT,
          description: 'Phần III: TN Trả lời ngắn',
          properties: {
            title: { type: Type.STRING },
            instructions: { type: Type.STRING },
            questions: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  questionNumber: { type: Type.INTEGER },
                  questionText: { type: Type.STRING },
                  hasImage: { type: Type.BOOLEAN },
                  imageDescription: { type: Type.STRING },
                  imageSvg: { type: Type.STRING },
                  correctAnswer: { type: Type.STRING },
                  explanation: { type: Type.STRING },
                  topic: { type: Type.STRING },
                  level: { type: Type.STRING },
                },
                required: ['questionNumber', 'questionText', 'correctAnswer'],
              },
            },
          },
          required: ['title', 'questions'],
        },
        part4: {
          type: Type.OBJECT,
          description: 'Phần IV: Tự luận kèm Lời giải chi tiết và Hướng dẫn chấm (Barem điểm)',
          properties: {
            title: { type: Type.STRING },
            instructions: { type: Type.STRING },
            questions: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  questionNumber: { type: Type.INTEGER },
                  points: { type: Type.NUMBER },
                  questionText: { type: Type.STRING },
                  hasImage: { type: Type.BOOLEAN },
                  imageDescription: { type: Type.STRING },
                  imageSvg: { type: Type.STRING },
                  answerImageSvg: { type: Type.STRING, description: 'Chuỗi mã SVG hoàn chỉnh vẽ hình chiếu / sơ đồ mạch điện / tia sáng / biểu diễn lực / đồ thị chính xác cho phần Đáp án tự luận (nếu câu hỏi yêu cầu vẽ hình)' },
                  answerImageDescription: { type: Type.STRING, description: 'Mô tả hình vẽ đáp án tự luận' },
                  detailedSolution: { type: Type.STRING },
                  guideSteps: {
                    type: Type.ARRAY,
                    items: {
                      type: Type.OBJECT,
                      properties: {
                        stepText: { type: Type.STRING },
                        points: { type: Type.NUMBER },
                      },
                      required: ['stepText', 'points'],
                    },
                  },
                  topic: { type: Type.STRING },
                  level: { type: Type.STRING },
                },
                required: ['questionNumber', 'points', 'questionText', 'detailedSolution', 'guideSteps'],
              },
            },
          },
          required: ['title', 'questions'],
        },
      },
      required: requiredFields,
    },
  };
}

// 1. Phân tích tài liệu đề thi gốc từ file Word (.docx) hoặc PDF (.pdf)
app.post('/api/parse-exam-file', async (req, res) => {
  try {
    let { fileText, base64Data, fileName, fileType, extractedImages } = req.body;
    let extractedHtml = '';
    let collectedImages: Array<{ id?: string; mimeType: string; base64Data: string }> = Array.isArray(extractedImages)
      ? extractedImages.filter((im: any) => im && im.base64Data && im.mimeType)
      : [];

    if (base64Data) {
      const buffer = Buffer.from(base64Data, 'base64');
      const lowerName = (fileName || '').toLowerCase();

      if (fileType === 'docx' || lowerName.endsWith('.docx')) {
        try {
          const mammoth = await getMammoth();
          const htmlRes = await mammoth.convertToHtml({ buffer });
          if (htmlRes?.value && htmlRes.value.trim().length > 0) {
            const parsedHtml = extractImagesFromHtmlAndConvertMarkers(htmlRes.value);
            extractedHtml = parsedHtml.sanitizedHtml;
            if (collectedImages.length === 0 && parsedHtml.images.length > 0) {
              collectedImages = parsedHtml.images.map((im) => ({
                id: im.id,
                mimeType: im.mimeType,
                base64Data: im.base64Data,
              }));
            }
            if (!fileText || fileText.trim().length < 20) {
              fileText = parsedHtml.textWithMarkers;
            }
          }
          if (!fileText || fileText.trim().length < 20) {
            const mammothResult = await mammoth.extractRawText({ buffer });
            fileText = mammothResult.value;
          }
        } catch (mErr: any) {
          console.warn('Mammoth extraction failed:', mErr);
        }
      } else if (fileType === 'pdf' || lowerName.endsWith('.pdf')) {
        if (!fileText || fileText.trim().length < 40) {
          try {
            const PDFParseCtor = await getPdfParseCtor();
            const parser = new PDFParseCtor({ data: buffer });
            const textRes = await parser.getText();
            await parser.destroy();
            const extracted = textRes?.text || (typeof textRes === 'string' ? textRes : '');
            if (extracted && extracted.trim().length > 30) {
              fileText = extracted;
            }
          } catch (pErr: any) {
            console.warn('PDFParse extraction failed, will use multimodal Gemini:', pErr);
          }
        }
      }
    }

    if ((!fileText || fileText.trim().length === 0) && (!base64Data || (fileType !== 'pdf' && !(fileName || '').toLowerCase().endsWith('.pdf')))) {
      return res.status(400).json({ error: 'Không thể đọc được nội dung văn bản từ file tải lên. Vui lòng thử lại với file .docx, .pdf khác hoặc dán nội dung đề thi trực tiếp.' });
    }

    const ai = await getGenAI(getApiKeyFromReq(req));
    const hasUsableFileText = Boolean(fileText && fileText.trim().length >= 80);

    const systemPrompt = `Bạn là chuyên gia khảo thí và đo lường đánh giá giáo dục hàng đầu của Bộ GD&ĐT Việt Nam theo Chương trình GDPT 2018 (Công văn 7991/BGDĐT-GDTrH, Thông tư 22/2021/TT-BGDĐT).
Nhiệm vụ: Phân tích nhanh & chính xác cấu trúc ĐỀ THI GỐC do giáo viên tải lên (bao gồm cả hình ảnh / đồ thị / sơ đồ có trong đề gốc).
Trả về JSON gọn nhẹ với:
1. Thông tin kỳ thi:
   - detectedSubject: Tên môn học (Toán, Vật lí, Hóa học, Sinh học, KHTN, Lịch sử, Địa lí, Ngữ văn, Tiếng Anh...)
   - detectedGrade: Khối lớp (6, 7, 8, 9, 10, 11, 12)
   - detectedDuration: Thời gian làm bài (phút, mặc định 45 hoặc 90 phút nếu không ghi rõ)
   - detectedTitle: Tiêu đề đề thi (ĐỀ KIỂM TRA CUỐI HỌC KÌ I, GIỮA KÌ II...)
   - detectedSchool: Tên trường hoặc Sở GD&ĐT nếu có
2. Cấu trúc câu hỏi:
   - part1MC, part2TF, part3SA, part4Essay, totalEstimatedQuestions, totalEstimatedScore.
3. questionImageMap: Liệt kê TẤT CẢ các câu hỏi trong đề gốc có chứa hình ảnh, đồ thị, sơ đồ, hình học hoặc dấu hiệu [HÌNH ẢNH ĐỀ GỐC #k] (questionNumber, part, hasImage: true, description: mô tả ngắn gọn chính xác nội dung hình đó, imageIndex).
4. Tóm tắt súc tích: summary (1-2 câu) và topicsList (3-6 chủ đề kiến thức).${
      hasUsableFileText
        ? '\nKHÔNG cần chép lại toàn bộ đề thi vì hệ thống đã trích xuất sẵn văn bản đầy đủ.'
        : '\n5. cleanExamText: Nội dung đề thi gốc trích xuất đầy đủ từ file PDF scan, giữ nguyên các câu hỏi và dấu hiệu [HÌNH ẢNH ĐỀ GỐC #k] nếu có.'
    }`;

    const isPdf = fileType === 'pdf' || (fileName || '').toLowerCase().endsWith('.pdf');
    const canSendPdfInline = Boolean(
      isPdf && base64Data && (!hasUsableFileText || base64Data.length <= 8 * 1024 * 1024)
    );
    const trimmedRefText = (fileText || '').slice(0, hasUsableFileText ? 18000 : 12000);
    let contentsPayload: any;

    if (canSendPdfInline) {
      contentsPayload = [
        {
          inlineData: {
            data: base64Data,
            mimeType: 'application/pdf',
          },
        },
        {
          text: hasUsableFileText
            ? `Phân tích cấu trúc đề thi và nhận diện TẤT CẢ hình ảnh/đồ thị trong PDF "${fileName || 'De_thi_goc.pdf'}" (KHÔNG chép lại văn bản đề).\nVăn bản đã trích xuất:\n${trimmedRefText}`
            : `Hãy trích xuất nội dung câu hỏi vào cleanExamText, nhận diện TẤT CẢ hình ảnh/đồ thị vào questionImageMap và phân tích cấu trúc đề thi trong file PDF đính kèm "${fileName || 'De_thi_goc.pdf'}".`,
        },
      ];
    } else if (collectedImages.length > 0) {
      contentsPayload = [
        {
          text: `Dưới đây là nội dung đề thi gốc "${fileName || 'Đề kiểm tra'}" (các dấu [HÌNH ẢNH ĐỀ GỐC #1], [#2]... ứng với các ảnh đính kèm theo đúng thứ tự):\n\n${(fileText || '').slice(0, 22000)}`,
        },
        ...collectedImages.slice(0, 8).map((im) => ({
          inlineData: {
            data: im.base64Data,
            mimeType: im.mimeType,
          },
        })),
      ];
    } else {
      contentsPayload = `Dưới đây là nội dung tài liệu đề thi gốc "${fileName || 'Đề kiểm tra'}":\n\n${(fileText || '').slice(0, 24000)}`;
    }

    const baseSchemaProperties: any = {
      detectedSubject: { type: Type.STRING },
      detectedGrade: { type: Type.STRING },
      detectedDuration: { type: Type.INTEGER },
      detectedTitle: { type: Type.STRING },
      detectedSchool: { type: Type.STRING },
      summary: { type: Type.STRING },
      totalEstimatedQuestions: { type: Type.INTEGER },
      partCounts: {
        type: Type.OBJECT,
        properties: {
          part1MC: { type: Type.INTEGER },
          part2TF: { type: Type.INTEGER },
          part3SA: { type: Type.INTEGER },
          part4Essay: { type: Type.INTEGER },
        },
        required: ['part1MC', 'part2TF', 'part3SA', 'part4Essay'],
      },
      totalEstimatedScore: { type: Type.NUMBER },
      topicsList: {
        type: Type.ARRAY,
        items: { type: Type.STRING },
      },
      questionImageMap: {
        type: Type.ARRAY,
        items: {
          type: Type.OBJECT,
          properties: {
            questionNumber: { type: Type.INTEGER },
            part: { type: Type.STRING },
            hasImage: { type: Type.BOOLEAN },
            description: { type: Type.STRING },
            imageIndex: { type: Type.INTEGER },
          },
          required: ['questionNumber', 'hasImage', 'description'],
        },
      },
    };
    if (!hasUsableFileText) {
      baseSchemaProperties.cleanExamText = { type: Type.STRING };
    }
    const responseSchemaObj = {
      type: Type.OBJECT,
      properties: baseSchemaProperties,
      required: hasUsableFileText
        ? ['summary', 'totalEstimatedQuestions', 'partCounts']
        : ['summary', 'totalEstimatedQuestions', 'partCounts', 'cleanExamText'],
    };

    try {
      let response: any;
      try {
        response = await callGeminiWithFallback(ai, {
          systemInstruction: systemPrompt,
          contents: contentsPayload,
          responseMimeType: 'application/json',
          responseSchema: responseSchemaObj,
          preferredModel: 'gemini-helium',
          fastMode: true,
          timeoutMs: hasUsableFileText ? (canSendPdfInline ? 15000 : 15000) : 45000,
        });
      } catch (primaryErr) {
        // Nếu PDF đa phương thức bị quá thời gian/lỗi nhưng đã có văn bản trích xuất, chuyển nhanh sang phân tích thuần văn bản
        if (hasUsableFileText && (canSendPdfInline || collectedImages.length > 0)) {
          console.warn('Multimodal parse-exam-file failed/timed out, retrying fast text-only:', (primaryErr as any)?.message);
          response = await callGeminiWithFallback(ai, {
            systemInstruction: systemPrompt,
            contents: `Phân tích cấu trúc đề thi gốc "${fileName || 'Đề kiểm tra'}" (KHÔNG chép lại đề):\n\n${(fileText || '').slice(0, 22000)}`,
            responseMimeType: 'application/json',
            responseSchema: responseSchemaObj,
            preferredModel: 'gemini-helium',
            fastMode: true,
            timeoutMs: 12000,
          });
        } else {
          throw primaryErr;
        }
      }

      const parsedAnalysis = safeParseAiJson(response.text, {});
      parsedAnalysis.fileName = fileName;
      if (
        fileText &&
        (hasUsableFileText ||
          !parsedAnalysis.cleanExamText ||
          parsedAnalysis.cleanExamText.trim().length < fileText.trim().length * 0.65)
      ) {
        parsedAnalysis.cleanExamText = fileText.slice(0, 30000);
      }

      return res.json({
        success: true,
        data: parsedAnalysis,
        extractedText: fileText || parsedAnalysis.cleanExamText || '',
        extractedHtml: extractedHtml || undefined,
      });
    } catch (aiErr: any) {
      if (fileText && fileText.trim().length > 20) {
        const cleanText = fileText.replace(/\r\n/g, '\n').replace(/\n{3,}/g, '\n\n').trim();
        const qMatches = cleanText.match(/(?:^|\n)\s*Câu\s+\d+\s*[.:(\-]/gi) || [];
        const totalQ = Math.max(1, qMatches.length);
        const fallbackData = {
          fileName: fileName || 'Đề gốc',
          detectedSubject: 'Khoa học tự nhiên',
          detectedGrade: '9',
          detectedDuration: 90,
          detectedTitle: 'ĐỀ KIỂM TRA ĐỊNH KÌ',
          detectedSchool: 'TRƯỜNG THCS / THPT',
          summary: `Đã trích xuất nội dung đề gốc (${totalQ} câu hỏi).`,
          totalEstimatedQuestions: totalQ,
          partCounts: {
            part1MC: totalQ,
            part2TF: 0,
            part3SA: 0,
            part4Essay: 0,
          },
          totalEstimatedScore: 10.0,
          topicsList: ['Nội dung kiến thức từ đề gốc'],
          cleanExamText: cleanText,
        };
        return res.json({
          success: true,
          data: fallbackData,
          extractedText: cleanText,
        });
      }
      throw aiErr;
    }
  } catch (error: any) {
    console.error('Error in /api/parse-exam-file:', error);
    return res.status(error?.statusCode || 500).json({
      error: extractErrorMessage(error),
    });
  }
});

// 2. Tạo các mã đề thi tương tự (hoạt động độc lập) kèm đáp án chi tiết & thang điểm
app.post('/api/generate-similar-exams', async (req, res) => {
  try {
    const {
      originalExamText,
      originalPdfBase64,
      originalImages,
      questionImageMap,
      settings,
    } = req.body;
    if (!originalExamText || originalExamText.trim().length === 0) {
      return res.status(400).json({ error: 'Nội dung đề thi gốc không được để trống' });
    }

    const ai = await getGenAI(getApiKeyFromReq(req));
    const count = Math.min(4, Math.max(1, Number(settings?.count) || 2));
    const examCodes: string[] = (settings?.examCodes && Array.isArray(settings.examCodes) && settings.examCodes.length >= count)
      ? settings.examCodes.slice(0, count)
      : Array.from({ length: count }, (_, i) => String(101 + i));

    const similarityType = settings?.similarityType || 'parallel';
    const subject = settings?.subject || 'Toán học';
    const grade = settings?.grade || '12';
    const duration = settings?.durationMinutes || 90;
    const school = settings?.schoolName || 'TRƯỜNG THPT CHUYÊN';
    const year = settings?.academicYear || '2026 - 2027';
    const examTitle = settings?.examTitle || 'ĐỀ KIỂM TRA ĐỊNH KÌ';

    const parsedOrig = parseQuestionsFromOriginalExamText(String(originalExamText));

    const systemPrompt = `Bạn là chuyên gia khảo thí và đo lường đánh giá giáo dục hàng đầu của Bộ GD&ĐT Việt Nam theo Chương trình GDPT 2018 (Công văn 7991/BGDĐT-GDTrH).
Nhiệm vụ cốt lõi: Dựa trên VĂN BẢN ĐỀ THI GỐC được cung cấp, bạn hãy xây dựng chính xác ${count} BỘ ĐỀ THI TƯƠNG TỰ (Mã đề: ${examCodes.join(', ')}), hoạt động độc lập, có chất lượng sư phạm xuất sắc.

QUY TẮC BẮT BUỘC VỀ SỰ TƯƠNG ĐỒNG VÀ CHUẨN MỰC RA ĐỀ:
1. ĐẦY ĐỦ 100% CÂU HỎI RÕ RÀNG:
   - BẮT BUỘC tạo đầy đủ toàn bộ danh sách câu hỏi trong các phần tương ứng với đề gốc:
     * Phần I (part1.questions): ${parsedOrig.part1Questions.length > 0 ? `Bắt buộc tạo đủ ${parsedOrig.part1Questions.length} câu hỏi trắc nghiệm 4 lựa chọn A, B, C, D rõ ràng.` : 'Nếu đề gốc có câu trắc nghiệm 4 lựa chọn thì tạo đầy đủ.'}
     * Phần II (part2.questions): ${parsedOrig.part2Questions.length > 0 ? `Bắt buộc tạo đủ ${parsedOrig.part2Questions.length} câu hỏi Đúng/Sai, mỗi câu đủ 4 ý a, b, c, d rõ ràng.` : 'Nếu đề gốc có câu Đúng/Sai thì tạo đầy đủ.'}
     * Phần III (part3.questions): ${parsedOrig.part3Questions.length > 0 ? `Bắt buộc tạo đủ ${parsedOrig.part3Questions.length} câu hỏi trả lời ngắn rõ ràng.` : 'Nếu đề gốc có câu trả lời ngắn thì tạo đầy đủ.'}
     * Phần IV (part4.questions): ${parsedOrig.part4Questions.length > 0 ? `Bắt buộc tạo đủ ${parsedOrig.part4Questions.length} câu hỏi tự luận kèm lời giải chi tiết rõ ràng.` : 'Nếu đề gốc có câu tự luận thì tạo đầy đủ.'}
   - Trong trường questionText KHÔNG ghi lặp lại "Câu 1:", trong trường optionA/B/C/D KHÔNG ghi lặp lại "A.", "B.", "C.", "D.".
   - TUYỆT ĐỐI KHÔNG được bỏ trống mảng questions của bất kỳ phần nào có trong đề gốc!
   - Thang điểm tổng (totalScore = 10.0đ) và phân bổ điểm cho từng phần phải chuẩn xác.

2. CHẾ ĐỘ TẠO ĐỀ TƯƠNG TỰ (${similarityType.toUpperCase()}):
   ${
     similarityType === 'parallel'
       ? '- TƯƠNG ĐỒNG CAO (ĐỔI SỐ LIỆU & NGỮ CẢNH): Giữ nguyên 100% dạng toán, phương pháp tư duy, hiện tượng khoa học của câu gốc; thay đổi số liệu, thông số, hệ số hàm số, tên nhân vật, bối cảnh thực tế sao cho phép tính logic, nghiệm đẹp, tuyệt đối không bị vô nghiệm hoặc mâu thuẫn toán học.'
       : similarityType === 'shuffle_variant'
       ? '- HOÁN ĐỔI & BIẾN THỂ CHỐNG GIAN LẬN: Đổi số liệu tương đương, đồng thời hoán đổi vị trí câu hỏi trong cùng mức độ nhận thức và đảo ngẫu nhiên vị trí các phương án đúng A/B/C/D giữa các mã đề để chống nhìn bài.'
       : '- PHÁT TRIỂN TƯƠNG ĐƯƠNG THEO CHUẨN ĐẦU RA: Giữ nguyên mức độ nhận thức (Nhận biết, Thông hiểu, Vận dụng) và mạch kiến thức, xây dựng bài toán tương đương nhưng có tình huống sáng tạo, phong phú hơn.'
   }

3. HÌNH VẼ, ĐỒ THỊ VÀ SƠ ĐỒ (SVG CHUẨN ĐẸP):
   - Đối với các câu hỏi về khảo sát hàm số, đồ thị chuyển động, hình học không gian, bảng biến thiên, sơ đồ mạch điện:
     * BẮT BUỘC đặt hasImage: true
     * imageSvg: Cung cấp mã SVG hoàn chỉnh (<svg viewBox="0 0 400 240" xmlns="http://www.w3.org/2000/svg">...</svg>) vẽ chính xác trục Ox, Oy, lưới toạ độ, đường cong hàm số, điểm cắt, nhãn toạ độ rõ nét, đúng tỷ lệ số liệu mới của mã đề đó!
     * imageDescription: Mô tả ngắn gọn hình vẽ.

4. ĐÁP ÁN VÀ THANG ĐIỂM (BAREM CHẤM) CHI TIẾT:
   - Với Phần I: correctAnswer ('A' | 'B' | 'C' | 'D') và explanation chi tiết.
   - Với Phần II: mỗi ý (a, b, c, d) có isCorrect (boolean) và explanation rõ ràng.
   - Với Phần III: correctAnswer (số hoặc phân số rút gọn) và explanation từng bước.
   - Với Phần IV (Tự luận):
     + Đáp án / Hướng dẫn giải chi tiết (detailedSolution và từng bước stepText trong guideSteps) BẮT BUỘC PHẢI LÀ LỜI GIẢI CHI TIẾT CỤ THỂ CHO MỖI CÂU HỎI, TUYỆT ĐỐI KHÔNG VIẾT CHUNG CHUNG KIỂU TIÊU CHÍ CHẤM:
       * VÍ DỤ BẮT BUỘC: Thay vì viết "Liệt kê đầy đủ 04 quy tắc an toàn chính xác" hoặc "Học sinh nêu đúng 4 quy tắc được điểm tối đa", BẮT BUỘC PHẢI LIỆT KÊ ĐẦY ĐỦ, CHÍNH XÁC NỘI DUNG CỤ THỂ CỦA CẢ 4 QUY TẮC ĐÓ (ví dụ: "1. Không ăn, uống, làm mất trật tự trong phòng thực hành; 2. Cặp, túi, ba lô phải để đúng nơi quy định, đầu tóc gọn gàng, đi giày/dép bít mũi; 3. Đọc kĩ hướng dẫn và nhãn hóa chất trước khi sử dụng; 4. Sử dụng đầy đủ dụng cụ bảo hộ như kính bảo vệ mắt, găng tay, khẩu trang và thông báo ngay cho giáo viên khi gặp sự cố").
       * Nếu câu hỏi là bài tập tính toán: phải viết rõ công thức, phép thay số cụ thể, các bước biến đổi và kết quả cuối cùng kèm đơn vị.
       * Nếu câu hỏi yêu cầu VẼ HÌNH (như vẽ hình chiếu đứng, hình chiếu bằng, hình chiếu cạnh; vẽ sơ đồ mạch điện; vẽ tia sáng/ảnh qua gương hoặc thấu kính; biểu diễn lực; vẽ đồ thị): phần Đáp án BẮT BUỘC phải cung cấp mã SVG hình vẽ đáp án tương ứng chính xác trong trường answerImageSvg và mô tả trong answerImageDescription.
   - scoreScale: Thống kê tổng kết thang điểm cho từng phần và tổng điểm toàn đề (10.0đ).`;

    const imageHintLines =
      Array.isArray(questionImageMap) && questionImageMap.length > 0
        ? `\nDANH SÁCH CÂU HỎI CÓ HÌNH ẢNH TRONG ĐỀ GỐC (BẮT BUỘC câu tương tự tương ứng phải có hasImage: true và hình vẽ/đồ thị/sơ đồ tương tự khớp 100% dữ kiện mới):\n${questionImageMap
            .map((qm: any) => `- Câu ${qm.questionNumber}: ${qm.description || 'Có hình minh họa'}`)
            .join('\n')}`
        : '';

    const userPrompt = `ĐỀ THI GỐC ĐỂ PHÂN TÍCH VÀ TẠO ĐỀ TƯƠNG TỰ:
Môn: ${subject} - Lớp: ${grade} - Thời gian: ${duration} phút
Trường: ${school} - Năm học: ${year}
Tiêu đề: ${examTitle}
${imageHintLines}

NỘI DUNG ĐỀ GỐC:
${originalExamText.slice(0, 30000)}

LƯU Ý ĐẶC BIỆT VỀ HÌNH ẢNH TƯƠNG TỰ:
Nếu đề gốc (hoặc file PDF / hình ảnh đính kèm) có câu hỏi sử dụng hình vẽ, đồ thị, mạch điện, hình học hay ảnh minh họa thì câu hỏi tương tự TƯƠNG ỨNG BẮT BUỘC phải đặt hasImage: true, mô tả rõ imageDescription và vẽ imageSvg (hoặc mô tả chính xác để tìm/tạo ảnh) KHỚP TUYỆT ĐỐI VỚI SỐ LIỆU / TÊN ĐỈNH MỚI CỦA ĐỀ TƯƠNG TỰ.

Hãy tạo đầy đủ ${count} mã đề thi tương tự (${examCodes.join(', ')}) với toàn bộ câu hỏi rõ ràng, chi tiết cho từng phần. Trả về định dạng JSON array theo đúng schema.`;

    const hasImageCues =
      (Array.isArray(questionImageMap) && questionImageMap.length > 0) ||
      /(\[HÌNH ẢNH|hình vẽ|hình bên|đồ thị|sơ đồ|hình chiếu|mạch điện|bảng biến thiên|thấu kính|gương|quang tâm|lực tác dụng)/i.test(
        String(originalExamText)
      );

    const validOrigImages =
      hasImageCues && Array.isArray(originalImages)
        ? originalImages.filter((im: any) => im && im.base64Data && im.mimeType).slice(0, 6)
        : [];
    const canAttachPdf = Boolean(
      hasImageCues && originalPdfBase64 && String(originalPdfBase64).length <= 8 * 1024 * 1024
    );

    const perExamSchema = buildSimilarExamSchema({
      hasPart1: parsedOrig.hasPart1,
      hasPart2: parsedOrig.hasPart2,
      hasPart3: parsedOrig.hasPart3,
      hasPart4: parsedOrig.hasPart4,
    });

    const trimmedOrigText = String(originalExamText).slice(0, 26000);

    // Tạo song song từng mã đề (mỗi request AI chỉ sinh đúng 1 mã đề) giúp giảm 2x–4x thời gian chờ so với sinh nối tiếp
    const buildSingleCodeContents = (targetCode: string, idx: number): any => {
      const singleUserPrompt = `ĐỀ THI GỐC ĐỂ PHÂN TÍCH VÀ TẠO ĐỀ TƯƠNG TỰ:
Môn: ${subject} - Lớp: ${grade} - Thời gian: ${duration} phút
Trường: ${school} - Năm học: ${year}
Tiêu đề: ${examTitle}
${imageHintLines}

NỘI DUNG ĐỀ GỐC:
${trimmedOrigText}

LƯU Ý ĐẶC BIỆT VỀ HÌNH ẢNH TƯƠNG TỰ:
Nếu đề gốc (hoặc file PDF / hình ảnh đính kèm) có câu hỏi sử dụng hình vẽ, đồ thị, mạch điện, hình học hay ảnh minh họa thì câu hỏi tương tự TƯƠNG ỨNG BẮT BUỘC phải đặt hasImage: true, mô tả rõ imageDescription và vẽ imageSvg (hoặc mô tả chính xác để tìm/tạo ảnh) KHỚP TUYỆT ĐỐI VỚI SỐ LIỆU / TÊN ĐỈNH MỚI CỦA ĐỀ TƯƠNG TỰ.

Hãy tạo DUY NHẤT 1 MÃ ĐỀ thi tương tự: Mã đề ${targetCode} (phiên bản ${idx + 1}/${count}${
        count > 1 ? ' — đổi bộ số liệu, tham số, thứ tự phương án A/B/C/D khác biệt rõ rệt với các mã đề khác' : ''
      }) với toàn bộ câu hỏi rõ ràng, đầy đủ đáp án & thang điểm. Trả về mảng JSON chứa đúng 1 phần tử theo schema.`;

      if (canAttachPdf) {
        return [
          { inlineData: { data: originalPdfBase64, mimeType: 'application/pdf' } },
          { text: singleUserPrompt },
        ];
      }
      if (validOrigImages.length > 0) {
        return [
          { text: singleUserPrompt },
          ...validOrigImages.map((im: any) => ({
            inlineData: { data: im.base64Data, mimeType: im.mimeType },
          })),
        ];
      }
      return singleUserPrompt;
    };

    const settledExams = await Promise.allSettled(
      examCodes.map(async (targetCode, idx) => {
        const resp = await callGeminiWithFallback(ai, {
          systemInstruction: systemPrompt,
          contents: buildSingleCodeContents(targetCode, idx),
          responseMimeType: 'application/json',
          responseSchema: perExamSchema,
          preferredModel: 'gemini-helium',
          timeoutMs: 65000,
        });
        const parsed = safeParseAiJson(resp.text, []);
        return Array.isArray(parsed) ? parsed[0] || {} : parsed || {};
      })
    );

    const listData = settledExams.map((r) => (r.status === 'fulfilled' ? r.value : null));
    const firstFulfilled = listData.find((it) => it && typeof it === 'object' && Object.keys(it).length > 0);
    if (!firstFulfilled) {
      const firstErr = settledExams.find((r): r is PromiseRejectedResult => r.status === 'rejected');
      throw firstErr?.reason || new Error('Không thể tạo đề tương tự lúc này. Vui lòng thử lại.');
    }

    const finalExams = examCodes.map((targetCode, idx) => {
      const rawItem = listData[idx] || firstFulfilled;
      const normalizedItem = normalizeAndEnsureSimilarExamQuestions(
        { ...rawItem, examCode: targetCode },
        String(originalExamText),
        targetCode,
        idx,
        {
          examTitle,
          subject,
          grade,
          durationMinutes: duration,
          schoolName: school,
          academicYear: year,
        }
      );

      return sanitizeExamObject(normalizedItem);
    });

    const rasterImgFn = async (opts: { prompt: string; questionText: string; subject: string; grade: string }) => {
      const r = await generateGoogleEducationalImage(ai, {
        ...opts,
        preferFast: true,
        timeoutMs: 12000,
        overallBudgetMs: 20000,
      });
      return r.ok ? r.dataUrl || null : null;
    };

    const repairedExams = await Promise.all(
      finalExams.map(async (ex: any) => {
        const rep = await repairExamDiagramsUsingCaller(
          ex,
          subject,
          grade,
          async (opts) => {
            const r = await callGeminiWithFallback(ai, {
              systemInstruction: opts.systemInstruction,
              contents: opts.contents,
              responseMimeType: 'application/json',
              responseSchema: opts.responseSchema,
              preferredModel: 'gemini-helium',
              timeoutMs: 25000,
            });
            return safeParseAiJson(r.text, []);
          },
          rasterImgFn
        );
        return sanitizeExamObject(fillMissingAnswerDiagramsOnExam(rep, subject, grade));
      })
    );

    return res.json({
      success: true,
      data: repairedExams.map((ex: any) => sanitizeExamObject(ex)),
    });
  } catch (error: any) {
    console.error('Error in /api/generate-similar-exams:', error);
    return res.status(error?.statusCode || 500).json({
      error: extractErrorMessage(error),
    });
  }
});

// Dynamic Single Exam JSON Schema generator based on active formats in the matrix
function buildDynamicExamSchema(flags: { hasMC: boolean; hasTF: boolean; hasSA: boolean; hasES: boolean }) {
  const properties: Record<string, any> = {
    examCode: { type: Type.STRING, description: 'Mã đề thi, vd: 101' },
    title: { type: Type.STRING, description: 'Tiêu đề đề thi' },
    subject: { type: Type.STRING },
    grade: { type: Type.STRING },
    durationMinutes: { type: Type.INTEGER },
    academicYear: { type: Type.STRING },
    schoolName: { type: Type.STRING },
    departmentName: { type: Type.STRING },
  };

  const required = ['examCode', 'title'];

  // Phần I: Trắc nghiệm 4 lựa chọn (CHỈ THÊM KHI MA TRẬN CÓ CÂU HỎI NHIỀU LỰA CHỌN)
  if (flags.hasMC) {
    properties.part1 = {
      type: Type.OBJECT,
      description: 'Phần I: TN nhiều phương án lựa chọn',
      properties: {
        title: { type: Type.STRING },
        instructions: { type: Type.STRING },
        questions: {
          type: Type.ARRAY,
          items: {
            type: Type.OBJECT,
            properties: {
              questionNumber: { type: Type.INTEGER },
              questionText: { type: Type.STRING },
              hasImage: { type: Type.BOOLEAN, description: 'true nếu câu hỏi có chứa hình vẽ, đồ thị, sơ đồ minh họa' },
              imageDescription: { type: Type.STRING, description: 'Mô tả ngắn gọn hình vẽ' },
              imageSvg: { type: Type.STRING, description: 'Chuỗi mã SVG hoàn chỉnh (<svg viewBox="0 0 400 240" xmlns="http://www.w3.org/2000/svg">...</svg>) vẽ chính xác hình minh họa theo đúng nội dung câu hỏi' },
              optionA: { type: Type.STRING },
              optionB: { type: Type.STRING },
              optionC: { type: Type.STRING },
              optionD: { type: Type.STRING },
              correctAnswer: { type: Type.STRING, enum: ['A', 'B', 'C', 'D'] },
              explanation: { type: Type.STRING },
              topic: { type: Type.STRING },
              level: { type: Type.STRING },
            },
            required: ['questionNumber', 'questionText', 'optionA', 'optionB', 'optionC', 'optionD', 'correctAnswer'],
          },
        },
      },
      required: ['title', 'questions'],
    };
    required.push('part1');
  }

  // Phần II: Đúng - Sai (CHỈ THÊM KHI MA TRẬN CÓ CÂU HỎI ĐÚNG - SAI)
  if (flags.hasTF) {
    properties.part2 = {
      type: Type.OBJECT,
      description: 'Phần II: TN Đúng - Sai',
      properties: {
        title: { type: Type.STRING },
        instructions: { type: Type.STRING },
        questions: {
          type: Type.ARRAY,
          items: {
            type: Type.OBJECT,
            properties: {
              questionNumber: { type: Type.INTEGER },
              contextText: { type: Type.STRING, description: 'Đoạn dẫn hoặc ngữ cảnh bài toán' },
              hasImage: { type: Type.BOOLEAN, description: 'true nếu câu hỏi có chứa hình vẽ, đồ thị, sơ đồ' },
              imageDescription: { type: Type.STRING },
              imageSvg: { type: Type.STRING, description: 'Chuỗi mã SVG hoàn chỉnh (<svg viewBox="0 0 400 240" xmlns="http://www.w3.org/2000/svg">...</svg>) minh họa chính xác dữ liệu bài toán' },
              items: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    label: { type: Type.STRING, enum: ['a', 'b', 'c', 'd'] },
                    text: { type: Type.STRING },
                    isCorrect: { type: Type.BOOLEAN, description: 'true = Đúng, false = Sai' },
                    explanation: { type: Type.STRING },
                  },
                  required: ['label', 'text', 'isCorrect'],
                },
              },
              topic: { type: Type.STRING },
              level: { type: Type.STRING },
            },
            required: ['questionNumber', 'contextText', 'items'],
          },
        },
      },
      required: ['title', 'questions'],
    };
    required.push('part2');
  }

  // Phần III: Trả lời ngắn (CHỈ THÊM KHI MA TRẬN CÓ CÂU HỎI TRẢ LỜI NGẮN)
  if (flags.hasSA) {
    properties.part3 = {
      type: Type.OBJECT,
      description: 'Phần III: TN Trả lời ngắn',
      properties: {
        title: { type: Type.STRING },
        instructions: { type: Type.STRING },
        questions: {
          type: Type.ARRAY,
          items: {
            type: Type.OBJECT,
            properties: {
              questionNumber: { type: Type.INTEGER },
              questionText: { type: Type.STRING },
              hasImage: { type: Type.BOOLEAN, description: 'true nếu có hình vẽ, đồ thị' },
              imageDescription: { type: Type.STRING },
              imageSvg: { type: Type.STRING, description: 'Chuỗi mã SVG hoàn chỉnh minh họa chính xác hình vẽ đề bài' },
              correctAnswer: { type: Type.STRING },
              explanation: { type: Type.STRING },
              topic: { type: Type.STRING },
              level: { type: Type.STRING },
            },
            required: ['questionNumber', 'questionText', 'correctAnswer'],
          },
        },
      },
      required: ['title', 'questions'],
    };
    required.push('part3');
  }

  // Phần IV: Tự luận (CHỈ THÊM KHI MA TRẬN CÓ CÂU HỎI TỰ LUẬN)
  if (flags.hasES) {
    properties.part4 = {
      type: Type.OBJECT,
      description: 'Phần IV: Tự luận kèm Lời giải chi tiết và Hướng dẫn chấm',
      properties: {
        title: { type: Type.STRING },
        instructions: { type: Type.STRING },
        questions: {
          type: Type.ARRAY,
          items: {
            type: Type.OBJECT,
            properties: {
              questionNumber: { type: Type.INTEGER },
              points: { type: Type.NUMBER, description: 'Số điểm của câu tự luận này' },
              questionText: { type: Type.STRING },
              hasImage: { type: Type.BOOLEAN, description: 'true nếu có hình vẽ hình học, đồ thị, sơ đồ' },
              imageDescription: { type: Type.STRING },
              imageSvg: { type: Type.STRING, description: 'Chuỗi mã SVG hoàn chỉnh minh họa hình vẽ câu hỏi' },
              answerImageSvg: { type: Type.STRING, description: 'Chuỗi mã SVG hoàn chỉnh vẽ hình chiếu / sơ đồ mạch điện / tia sáng / biểu diễn lực / đồ thị chính xác cho phần Đáp án tự luận (nếu câu hỏi yêu cầu vẽ hình)' },
              answerImageDescription: { type: Type.STRING, description: 'Mô tả hình vẽ đáp án tự luận' },
              detailedSolution: {
                type: Type.STRING,
                description: 'Lời giải chi tiết toàn diện từng bước, chuẩn mực sư phạm, liệt kê cụ thể nội dung trả lời (không ghi tiêu chí chấm chung chung), có đầy đủ công thức toán học/khoa học, biến đổi số liệu, giải thích logic, kết luận rõ ràng, không được làm tắt.',
              },
              guideSteps: {
                type: Type.ARRAY,
                description: 'Barem điểm chi tiết cho từng bước giải (mỗi bước từ 0,25đ đến 1,0đ)',
                items: {
                  type: Type.OBJECT,
                  properties: {
                    stepText: { type: Type.STRING, description: 'Nội dung lời giải chi tiết cụ thể từng bước (ghi trực tiếp nội dung câu trả lời hoặc phép tính, tuyệt đối không ghi chung chung kiểu "Liệt kê đủ 4 quy tắc")' },
                    points: { type: Type.NUMBER, description: 'Số điểm của bước giải này (vd: 0.25, 0.5, 1.0)' },
                  },
                  required: ['stepText', 'points'],
                },
              },
              topic: { type: Type.STRING },
              level: { type: Type.STRING },
            },
            required: ['questionNumber', 'points', 'questionText', 'detailedSolution', 'guideSteps'],
          },
        },
      },
      required: ['title', 'questions'],
    };
    required.push('part4');
  }

  return {
    type: Type.OBJECT,
    properties,
    required,
  };
}

// AI Endpoint to generate Full Exam Paper & Detailed Answer Key based on Matrix & Specification Table
app.post('/api/generate-exam-paper', async (req, res) => {
  try {
    const { plan, numberOfExams = 1, textbookData: bodyTextbookData } = req.body;
    const textbookData = bodyTextbookData || plan?.scoreSettings?.textbookData;

    if (!plan || !Array.isArray(plan.items) || plan.items.length === 0) {
      return res.status(400).json({ error: 'Chưa có dữ liệu Ma trận và Bản đặc tả để tạo đề kiểm tra.' });
    }

    const ai = await getGenAI(getApiKeyFromReq(req));

    // 1. Phân tích thống kê chính xác số lượng câu hỏi và điểm số từng dạng từ Ma trận & Bản đặc tả
    let totalMCRec = 0, totalMCComp = 0, totalMCApp = 0;
    let totalTFRec = 0, totalTFComp = 0, totalTFApp = 0;
    let totalSARec = 0, totalSAComp = 0, totalSAApp = 0;
    let totalESRec = 0, totalESComp = 0, totalESApp = 0;

    const essayQuestionsList: Array<{
      unitName: string;
      topicName: string;
      points: number;
      level: string;
    }> = [];

    // Chuẩn bị tóm tắt ma trận và bản đặc tả gửi cho AI
    const matrixSummary = plan.items.map((it: any, idx: number) => {
      const mcRec = Number(it.multipleChoice?.recognition || 0);
      const mcComp = Number(it.multipleChoice?.comprehension || 0);
      const mcApp = Number(it.multipleChoice?.application || 0);
      totalMCRec += mcRec;
      totalMCComp += mcComp;
      totalMCApp += mcApp;

      const tfRec = Number(it.trueFalse?.recognition || 0);
      const tfComp = Number(it.trueFalse?.comprehension || 0);
      const tfApp = Number(it.trueFalse?.application || 0);
      totalTFRec += tfRec;
      totalTFComp += tfComp;
      totalTFApp += tfApp;

      const saRec = Number(it.shortAnswer?.recognition || 0);
      const saComp = Number(it.shortAnswer?.comprehension || 0);
      const saApp = Number(it.shortAnswer?.application || 0);
      totalSARec += saRec;
      totalSAComp += saComp;
      totalSAApp += saApp;

      const esRec = Number(it.essay?.recognition || 0);
      const esComp = Number(it.essay?.comprehension || 0);
      const esApp = Number(it.essay?.application || 0);
      totalESRec += esRec;
      totalESComp += esComp;
      totalESApp += esApp;

      const itemTotalES = esRec + esComp + esApp;
      if (itemTotalES > 0) {
        if (it.essayScores && typeof it.essayScores === 'object') {
          if (esRec > 0 && it.essayScores.recognition) {
            essayQuestionsList.push({
              unitName: it.unitName,
              topicName: it.topicName,
              points: Number(it.essayScores.recognition),
              level: 'Nhận biết',
            });
          }
          if (esComp > 0 && it.essayScores.comprehension) {
            essayQuestionsList.push({
              unitName: it.unitName,
              topicName: it.topicName,
              points: Number(it.essayScores.comprehension),
              level: 'Thông hiểu',
            });
          }
          if (esApp > 0 && it.essayScores.application) {
            essayQuestionsList.push({
              unitName: it.unitName,
              topicName: it.topicName,
              points: Number(it.essayScores.application),
              level: 'Vận dụng',
            });
          }
        } else {
          const perQ = it.allocatedScore && it.allocatedScore > 0 ? Number((it.allocatedScore / itemTotalES).toFixed(2)) : 1.0;
          for (let i = 0; i < esRec; i++) {
            essayQuestionsList.push({ unitName: it.unitName, topicName: it.topicName, points: perQ, level: 'Nhận biết' });
          }
          for (let i = 0; i < esComp; i++) {
            essayQuestionsList.push({ unitName: it.unitName, topicName: it.topicName, points: perQ, level: 'Thông hiểu' });
          }
          for (let i = 0; i < esApp; i++) {
            essayQuestionsList.push({ unitName: it.unitName, topicName: it.topicName, points: perQ, level: 'Vận dụng' });
          }
        }
      }

      return {
        stt: idx + 1,
        chuDe: it.topicName,
        noiDung: it.unitName,
        diemNoiDung: it.allocatedScore,
        yccdBiet: it.learningObjectives?.recognition || '',
        yccdHieu: it.learningObjectives?.comprehension || '',
        yccdVanDung: it.learningObjectives?.application || '',
        tracNghiemNhieuLuaChon: { biet: mcRec, hieu: mcComp, vanDung: mcApp, tong: mcRec + mcComp + mcApp },
        tracNghiemDungSai: { biet: tfRec, hieu: tfComp, vanDung: tfApp, tongY: tfRec + tfComp + tfApp },
        tracNghiemTraLoiNgan: { biet: saRec, hieu: saComp, vanDung: saApp, tong: saRec + saComp + saApp },
        tuLuan: {
          biet: esRec,
          hieu: esComp,
          vanDung: esApp,
          diemChiTiet: it.essayScores || {},
        },
      };
    });

    const totalMCQuestions = totalMCRec + totalMCComp + totalMCApp;
    const totalTFSubQuestions = totalTFRec + totalTFComp + totalTFApp;
    // Theo CV 7991: mỗi câu Đúng - Sai bắt buộc gồm 4 lệnh hỏi/ý a,b,c,d
    const totalTFQuestions = totalTFSubQuestions > 0 ? Math.max(1, Math.round(totalTFSubQuestions / 4)) : 0;
    const totalSAQuestions = totalSARec + totalSAComp + totalSAApp;
    const totalESQuestions = totalESRec + totalESComp + totalESApp;

    const hasMC = totalMCQuestions > 0;
    const hasTF = totalTFQuestions > 0;
    const hasSA = totalSAQuestions > 0;
    const hasES = totalESQuestions > 0;

    if (!hasMC && !hasTF && !hasSA && !hasES) {
      return res.status(400).json({
        error: 'Ma trận hiện tại chưa có câu hỏi nào được phân bổ (số câu = 0). Thầy/cô vui lòng kiểm tra lại thiết lập thang điểm hoặc bấm Cập nhật ma trận trước khi tạo đề.',
      });
    }

    // Xây dựng Schema động: Chỉ chứa các phần (part) thực sự có câu hỏi trong ma trận
    const examSchema = buildDynamicExamSchema({ hasMC, hasTF, hasSA, hasES });

    const countExams = Math.min(4, Math.max(1, parseInt(numberOfExams) || 1));
    const baseCode = 101;
    const examCodes = Array.from({ length: countExams }, (_, i) => `${baseCode + i}`);

    // Xây dựng yêu cầu cấu trúc dạng câu hỏi cực kì chặt chẽ để AI không bao giờ tự bịa thêm dạng câu hỏi
    const formatInstructions: string[] = [];
    if (hasMC) {
      const pMC = plan.scoreSettings.pointPerMC || (totalMCQuestions > 0 ? Number((plan.scoreSettings.multipleChoiceScore / totalMCQuestions).toFixed(2)) : 0.25);
      formatInstructions.push(`1. PHẦN I. TRẮC NGHIỆM NHIỀU PHƯƠNG ÁN LỰA CHỌN:
   - BẮT BUỘC TẠO ĐÚNG CHÍNH XÁC ${totalMCQuestions} CÂU (đánh số từ Câu 1 đến Câu ${totalMCQuestions}).
   - Mỗi câu gồm 4 phương án A, B, C, D (chỉ 1 phương án đúng). Đáp án đúng (correctAnswer) BẮT BUỘC PHẢI ĐƯỢC SẮP XẾP NGẪU NHIÊN VÀ PHÂN BỐ ĐỀU CHO CÁC PHƯƠNG ÁN A, B, C, D (~25% mỗi phương án), TUYỆT ĐỐI KHÔNG TẬP TRUNG VÀO MỘT PHƯƠNG ÁN.
   - Thang điểm: ${pMC} điểm/câu. Tổng điểm Phần I: ${plan.scoreSettings.multipleChoiceScore} điểm.`);
    } else {
      formatInstructions.push(`1. PHẦN I: MA TRẬN KHÔNG CÓ CÂU HỎI NHIỀU LỰA CHỌN (0 CÂU) -> TUYỆT ĐỐI KHÔNG TẠO PHẦN I (BỎ QUA PHẦN I).`);
    }

    if (hasTF) {
      const pTF = plan.scoreSettings.pointPerTF || (totalTFQuestions > 0 ? Number((plan.scoreSettings.trueFalseScore / totalTFQuestions).toFixed(2)) : 1.0);
      formatInstructions.push(`2. PHẦN II. TRẮC NGHIỆM ĐÚNG - SAI:
   - BẮT BUỘC TẠO ĐÚNG CHÍNH XÁC ${totalTFQuestions} CÂU (đánh số từ Câu 1 đến Câu ${totalTFQuestions}).
   - Mỗi câu BẮT BUỘC gồm 1 đoạn dẫn/ngữ cảnh và ĐÚNG 4 Ý a), b), c), d).
   - Thang điểm: ${pTF} điểm/câu (tương đương 0,25đ mỗi ý đúng). Tổng điểm Phần II: ${plan.scoreSettings.trueFalseScore} điểm.`);
    } else {
      formatInstructions.push(`2. PHẦN II: MA TRẬN KHÔNG CÓ CÂU HỎI ĐÚNG - SAI (SỐ CÂU = 0, ĐIỂM = 0) -> TUYỆT ĐỐI KHÔNG TẠO PHẦN II. KHÔNG ĐƯỢC XUẤT HIỆN BẤT KÌ CÂU HỎI ĐÚNG - SAI NÀO.`);
    }

    if (hasSA) {
      const pSA = plan.scoreSettings.pointPerSA || (totalSAQuestions > 0 ? Number((plan.scoreSettings.shortAnswerScore / totalSAQuestions).toFixed(2)) : 0.5);
      formatInstructions.push(`3. PHẦN III. TRẮC NGHIỆM TRẢ LỜI NGẮN:
   - BẮT BUỘC TẠO ĐÚNG CHÍNH XÁC ${totalSAQuestions} CÂU (đánh số từ Câu 1 đến Câu ${totalSAQuestions}).
   - Thí sinh điền kết quả ngắn gọn (số hoặc từ khóa).
   - Thang điểm: ${pSA} điểm/câu. Tổng điểm Phần III: ${plan.scoreSettings.shortAnswerScore} điểm.`);
    } else {
      formatInstructions.push(`3. PHẦN III: MA TRẬN KHÔNG CÓ CÂU HỎI TRẢ LỜI NGẮN (SỐ CÂU = 0, ĐIỂM = 0) -> TUYỆT ĐỐI KHÔNG TẠO PHẦN III. KHÔNG ĐƯỢC XUẤT HIỆN BẤT KÌ CÂU HỎI TRẢ LỜI NGẮN NÀO.`);
    }

    if (hasES) {
      formatInstructions.push(`4. PHẦN IV. TỰ LUẬN:
   - BẮT BUỘC TẠO ĐÚNG CHÍNH XÁC ${totalESQuestions} CÂU TỰ LUẬN (đánh số từ Câu 1 đến Câu ${totalESQuestions}). Tổng điểm Phần IV: ${plan.scoreSettings.essayScore} điểm.`);
      if (essayQuestionsList.length > 0) {
        formatInstructions.push(`   Chi tiết từng câu tự luận cần tạo theo ma trận và bản đặc tả:`);
        essayQuestionsList.forEach((eq, eqIdx) => {
          formatInstructions.push(`   + Câu ${eqIdx + 1} (${eq.points} điểm): Nội dung "${eq.unitName}" (Chủ đề: ${eq.topicName}), mức độ nhận thức: ${eq.level}.`);
        });
      }
    } else {
      formatInstructions.push(`4. PHẦN IV: MA TRẬN KHÔNG CÓ CÂU HỎI TỰ LUẬN (SỐ CÂU = 0, ĐIỂM = 0) -> TUYỆT ĐỐI KHÔNG TẠO PHẦN IV.`);
    }

    const systemPrompt = `Bạn là chuyên gia khảo thí và đo lường giáo dục của Bộ Giáo dục và Đào tạo Việt Nam. Bạn nắm vững Chương trình Giáo dục phổ thông 2018 (CT GDPT 2018) và Công văn số 7991/BGDĐT-GDTrH ngày 17/12/2024.

NHIỆM VỤ TỐI CAO:
Biên soạn ĐỀ KIỂM TRA ĐỊNH KÌ kèm ĐÁP ÁN VÀ HƯỚNG DẪN CHẤM CHI TIẾT dựa trên đúng Bảng Ma trận và Bản đặc tả đề kiểm tra đã cung cấp.

QUY TẮC BẮT BUỘC TUÂN THỦ 100%:
1. ĐÚNG VÀ KHỚP TUYỆT ĐỐI CẤU TRÚC MA TRẬN VÀ BẢN ĐẶC TẢ:
   - SỐ CÂU HỎI của từng phần phải KHỚP 100% với số lượng câu trong ma trận. TUYỆT ĐỐI KHÔNG TỰ Ý TĂNG HOẶC GIẢM SỐ CÂU.
   - DẠNG CÂU HỎI NÀO MA TRẬN KHÔNG CÓ (số câu = 0, điểm = 0) THÌ TUYỆT ĐỐI KHÔNG TẠO PHẦN ĐÓ. Ví dụ: Nếu ma trận không có phần Đúng - Sai thì trong đề thi và JSON trả về TUYỆT ĐỐI KHÔNG CÓ part2; Nếu ma trận không có phần Trả lời ngắn thì TUYỆT ĐỐI KHÔNG CÓ part3.
   - SỐ ĐIỂM của từng câu, từng phần và TỔNG ĐIỂM toàn đề thi phải đúng bằng ${plan.scoreSettings.totalScore || 10.0} điểm.

${buildStrictCurriculumLockInstruction(plan.titleInfo.subject || '', plan.titleInfo.grade || '')}

2. CHUẨN MỰC TIẾNG VIỆT VÀ ĐỊNH DẠNG FONT CHỮ (BẮT BUỘC UNICODE DỰNG SẴN NFC):
   - Ngôn ngữ: Toàn bộ đề bài, các phương án, đáp án, lời giải và chú thích hình ảnh phải hiển thị chuẩn tiếng Việt Unicode dựng sẵn (NFC).
   - TUYỆT ĐỐI KHÔNG dùng ký tự tách rời dấu hay dấu văng (như dấu huyền rời, dấu sắc rời sau chữ). Bắt buộc phải viết thành chữ tiếng Việt liền dấu chuẩn xác: "Đồ thị", "gốc", "kết thúc", "quãng đường", "vật", "thời gian".

3. YÊU CẦU ĐẶC BIỆT KHI CÂU HỎI CÓ HÌNH VẼ, ĐỒ THỊ, SƠ ĐỒ (ĐỀ BÀI CHO HÌNH THÌ FILE ĐỀ PHẢI CHỨA HÌNH CHÍNH XÁC):
   - Khi câu hỏi yêu cầu quan sát hình vẽ, đồ thị hàm số, đồ thị quãng đường - thời gian (s-t), đồ thị v-t, sơ đồ mạch điện, hình chóp/lăng trụ/tam giác hình học, sơ đồ thí nghiệm hóa học/sinh học/vật lý ("Cho hình vẽ sau...", "Quan sát đồ thị hình bên...", "Cho sơ đồ mạch điện như hình...", "Cho hình chóp S.ABC đáy là...", "Hình vẽ sau mô tả..."):
     + BẮT BUỘC đặt hasImage: true.
     + imageDescription: Mô tả ngắn gọn hình vẽ (ví dụ: "Đồ thị quãng đường - thời gian của một vật chuyển động thẳng đều").
     + imageSvg: BẮT BUỘC cung cấp mã SVG hoàn chỉnh, hợp lệ (<svg width="420" height="250" viewBox="0 0 420 250" xmlns="http://www.w3.org/2000/svg" style="background:#ffffff">...</svg>) vẽ chính xác hình dạng, đường nét, trục tọa độ Oxy, các điểm cực trị, đồ thị, dây nối, điện trở, khóa K, nguồn điện, góc (°), đỉnh A, B, C... với stroke nét vẽ rõ ràng, chữ và số trong thẻ <text font-family="Times New Roman, serif"> (KHÔNG dùng thực thể HTML như &deg;/&nbsp;/&times; mà dùng trực tiếp Unicode ° × − ≤ ≥ Ω Δ; KHÔNG lồng nháy đơn trong font-family), nền trắng (#ffffff).
   - QUY TẮC BẮT BUỘC ĐỂ KHÔNG BỊ NGƯỢC HÌNH, NGƯỢC GIÁ TRỊ VÀ LỘN NGƯỢC CHỮ SỐ TRÊN ĐỒ THỊ:
     + TUYỆT ĐỐI KHÔNG dùng transform="scale(1, -1)" hay transform="scaleY(-1)" trên bất kỳ thẻ nào vì sẽ làm toàn bộ chữ và số BỊ LỘN NGƯỢC ĐẦU (UPSIDE DOWN) VÀ NGƯỢC GIÁ TRỊ!
     + Sử dụng hệ tọa độ SVG tự nhiên với gốc O(60, 200) ở góc dưới bên trái màn hình:
       * Trục hoành (thời gian t hoặc biến x): vẽ đường thẳng từ (60, 200) sang phải đến (380, 200), mũi tên chỉ sang phải, nhãn "t (s)" hoặc "x" ở (385, 204). Các vạch chia và số (2, 4, 6, 8...) viết bằng thẻ <text x="..." y="218" text-anchor="middle" font-family="Times New Roman, serif" font-size="13">2</text> bình thường, xuôi chiều từ trái qua phải (ví dụ: vạch 2 tại x=130, vạch 4 tại x=200, vạch 6 tại x=270, vạch 8 tại x=340).
       * Trục tung (quãng đường s, vận tốc v hoặc biến y): vẽ đường thẳng từ gốc (60, 200) thẳng lên trên đến (60, 20), mũi tên chỉ lên trên, nhãn "s (m)" hoặc "y" ở (45, 20).
       * CẢNH BÁO ĐẶC BIỆT VỀ GIÁ TRỊ TRỤC TUNG: Trong SVG, toạ độ y càng NHỎ thì càng ở TRÊN CAO. Do đó:
         - Gốc O (giá trị 0): toạ độ y = 200 (ở dưới đáy) -> <text x="45" y="205" text-anchor="end" font-family="Times New Roman, serif" font-size="13">0</text>
         - Giá trị tăng dần 2, 4, 8: toạ độ y PHẢI GIẢM DẦN tương ứng 160, 120, 40! (Ví dụ: số 2 tại y=160; số 4 tại y=120; số 8 tại y=40).
         - TUYỆT ĐỐI KHÔNG ghi số 8 ở y=160 và số 2 ở y=40 -> SẼ BỊ NGƯỢC GIÁ TRỊ!
     + ĐẶC BIỆT: TÍNH CHÍNH XÁC TUYỆT ĐỐI CỦA GIAO ĐIỂM TỌA ĐỘ VÀ ĐƯỜNG ĐỒ THỊ:
       * Nếu đề bài hoặc đồ thị có điểm tọa độ (2, 4) [ví dụ t = 2s, s = 4m hoặc x = 2, y = 4]:
         - Giao điểm này BẮT BUỘC có toạ độ pixel chính xác là (X=130, Y=120).
         - Nét đứt gióng tọa độ BẮT BUỘC nối chính xác từ trục hoành lên (130, 120) và từ trục tung sang (130, 120):
           <line x1="130" y1="200" x2="130" y2="120" stroke="#94a3b8" stroke-dasharray="4,4"/>
           <line x1="60" y1="120" x2="130" y2="120" stroke="#94a3b8" stroke-dasharray="4,4"/>
         - ĐƯỜNG ĐỒ THỊ (path/line) BẮT BUỘC PHẢI ĐI QUA ĐÚNG CHÍNH XÁC GIAO ĐIỂM (130, 120):
           <path d="M 60 200 L 130 120 L 200 40 L 340 40" stroke="#2563eb" stroke-width="2.5" fill="none"/>
         - Chấm tròn điểm A mốc: <circle cx="130" cy="120" r="4.5" fill="#dc2626"/> và nhãn <text x="130" y="108" text-anchor="middle" font-weight="bold">A(2, 4)</text>.
         - TUYỆT ĐỐI KHÔNG vẽ đường đồ thị lệch khỏi giao điểm nét đứt hoặc không đi qua điểm (2, 4)! Toàn bộ đường nét, nét đứt gióng và điểm đánh dấu phải khớp khít từng pixel!
       * Toàn bộ chữ và số đều thẳng đứng, xuôi mắt nhìn, font-family="Times New Roman, serif", nền trắng.

4. HƯỚNG DẪN CHẤM & THANG ĐIỂM PHẦN IV (TỰ LUẬN) - NỘI DUNG ĐÁP ÁN BẮT BUỘC LÀ LỜI GIẢI CHI TIẾT CỤ THỂ CHO MỖI CÂU HỎI:
   - detailedSolution và từng bước stepText trong guideSteps BẮT BUỘC phải là LỜI GIẢI CHI TIẾT CỤ THỂ của câu hỏi đó, TUYỆT ĐỐI KHÔNG VIẾT CHUNG CHUNG KIỂU HƯỚNG DẪN CHẤM NHƯ "Học sinh nêu đúng...", "Liệt kê đầy đủ 04 quy tắc an toàn chính xác", "Vẽ đúng hình chiếu được điểm tối đa":
     + VÍ DỤ BẮT BUỘC 1 (Câu hỏi lý thuyết / liệt kê): Thay vì viết "Liệt kê đầy đủ 04 quy tắc an toàn chính xác", BẮT BUỘC PHẢI LIỆT KÊ ĐẦY ĐỦ, CHÍNH XÁC NỘI DUNG CẢ 4 QUY TẮC ĐÓ (ví dụ: "1. Không ăn, uống, làm mất trật tự trong phòng thực hành; 2. Cặp, túi, ba lô phải để đúng nơi quy định, đầu tóc gọn gàng, đi giày/dép bít mũi; 3. Đọc kĩ hướng dẫn và nhãn hóa chất trước khi sử dụng; 4. Sử dụng đầy đủ các dụng cụ bảo hộ như kính bảo vệ mắt, găng tay, khẩu trang và thông báo ngay cho giáo viên khi gặp sự cố").
     + VÍ DỤ BẮT BUỘC 2 (Câu hỏi vẽ hình chiếu / vẽ sơ đồ mạch điện / vẽ ảnh quang học / biểu diễn lực / vẽ đồ thị): Đáp án phải mô tả rõ cách dựng hình VÀ BẮT BUỘC cung cấp mã SVG hình vẽ đáp án tương ứng chính xác trong trường answerImageSvg (kèm answerImageDescription).
     + VÍ DỤ BẮT BUỘC 3 (Bài tập tính toán): Trình bày đầy đủ công thức, bước thay số cụ thể, phép tính trung gian và kết quả cuối cùng kèm đơn vị rõ ràng.
   - guideSteps: Barem điểm chia nhỏ theo từng bước giải chi tiết (0,25đ; 0,5đ; 0,75đ...) sao cho mỗi bước ghi trực tiếp nội dung lời giải cụ thể của bước đó và số điểm tương ứng, tổng điểm các bước đúng bằng số điểm của câu tự luận.`;

    // Generate each exam separately or in parallel so outputs are complete, fast, and avoid 503 / token truncation
    const textbookNoteForPaper = buildTextbookReferenceInstruction(
      textbookData,
      plan.titleInfo?.subject || '',
      plan.titleInfo?.grade || ''
    );
    const examGenerations = examCodes.map(async (code, idx) => {
      const userPrompt = `Dưới đây là Bảng Ma trận và Bản đặc tả đề kiểm tra:
- Tên trường: ${plan.titleInfo.schoolName || ''}
- Phòng/Sở: ${plan.titleInfo.departmentName || ''}
- Tên kì kiểm tra: ${plan.titleInfo.examTitle || 'KIỂM TRA ĐỊNH KÌ'}
- Môn học: ${plan.titleInfo.subject}
- Lớp: ${plan.titleInfo.grade}
- Thời gian làm bài: ${plan.titleInfo.durationMinutes} phút
- Tổng thang điểm toàn bài: ${plan.scoreSettings.totalScore || 10.0} điểm

YÊU CẦU CẤU TRÚC ĐỀ THI BẮT BUỘC THEO MA TRẬN:
${formatInstructions.join('\n')}

CHI TIẾT MA TRẬN & BẢN ĐẶC TẢ TỪNG BÀI HỌC:
${JSON.stringify(matrixSummary, null, 2)}${textbookNoteForPaper ? `\n\n${textbookNoteForPaper}` : ''}

Hãy biên soạn đề kiểm tra MÃ ĐỀ: ${code} kèm đáp án chi tiết và barem điểm theo đúng yêu cầu cấu trúc và số câu nói trên${idx > 0 ? ' (hoán vị thứ tự phương án và câu hỏi hoặc thay đổi số liệu tương đương so với mã đề trước để chống nhìn bài)' : ''}.`;

      const response = await callGeminiWithFallback(ai, {
        systemInstruction: systemPrompt,
        contents: buildContentsWithTextbookPdf(userPrompt, textbookData),
        responseMimeType: 'application/json',
        responseSchema: examSchema,
        preferredModel: 'gemini-helium',
      });

      const parsedExam = safeParseAiJson(response.text, {});
      parsedExam.examCode = code;
      parsedExam.schoolName = plan.titleInfo.schoolName || 'TRƯỜNG THPT';
      parsedExam.departmentName = plan.titleInfo.departmentName || 'SỞ GIÁO DỤC VÀ ĐÀO TẠO';
      parsedExam.title = plan.titleInfo.examTitle || 'ĐỀ KIỂM TRA ĐỊNH KÌ';
      parsedExam.subject = plan.titleInfo.subject || 'Toán học';
      parsedExam.grade = plan.titleInfo.grade || '12';
      parsedExam.durationMinutes = plan.titleInfo.durationMinutes || 90;
      parsedExam.academicYear = plan.titleInfo.academicYear || '2024 - 2025';

      // Sanitize: Xóa bỏ các phần mà ma trận không có (đảm bảo không bị lọt vào kết quả)
      if (!hasMC) delete parsedExam.part1;
      if (!hasTF) delete parsedExam.part2;
      if (!hasSA) delete parsedExam.part3;
      if (!hasES) delete parsedExam.part4;

      return sanitizeExamObject(parsedExam);
    });

    const exams = await Promise.all(examGenerations);
    const rasterImgFn = async (opts: { prompt: string; questionText: string; subject: string; grade: string }) => {
      const r = await generateGoogleEducationalImage(ai, opts);
      return r.ok ? r.dataUrl || null : null;
    };
    const repairedExams = await Promise.all(
      exams.map(async (ex: any) => {
        const rep = await repairExamDiagramsUsingCaller(
          ex,
          plan.titleInfo.subject || '',
          plan.titleInfo.grade || '',
          async (opts) => {
            const r = await callGeminiWithFallback(ai, {
              systemInstruction: opts.systemInstruction,
              contents: opts.contents,
              responseMimeType: 'application/json',
              responseSchema: opts.responseSchema,
              preferredModel: 'gemini-helium',
            });
            return safeParseAiJson(r.text, []);
          },
          rasterImgFn
        );
        return sanitizeExamObject(
          fillMissingAnswerDiagramsOnExam(rep, plan.titleInfo.subject || '', plan.titleInfo.grade || '')
        );
      })
    );

    return res.json({
      success: true,
      data: repairedExams.map((ex: any) => sanitizeExamObject(ex)),
    });
  } catch (error: any) {
    console.error('Error generating exam paper with Gemini:', error);
    return res.status(error?.statusCode || 500).json({
      error: extractErrorMessage(error),
    });
  }
});

// AI Endpoint to regenerate / custom-edit SVG diagrams according to specific teacher prompts
app.post('/api/regenerate-diagram', async (req, res) => {
  try {
    const { userPrompt, questionText = '', subject = '', grade = '', currentSvg = '', currentCaption = '' } = req.body;
    if (!userPrompt || typeof userPrompt !== 'string' || userPrompt.trim().length === 0) {
      return res.status(400).json({ error: 'Vui lòng nhập yêu cầu chỉnh sửa hình vẽ' });
    }

    const ai = await getGenAI(getApiKeyFromReq(req));
    const prompt = buildRegenerateDiagramUserPrompt({
      userPrompt,
      questionText,
      subject,
      grade,
      currentSvg,
      currentCaption,
    });

    const schema = {
      type: Type.OBJECT,
      properties: {
        imageSvg: {
          type: Type.STRING,
          description: 'Chuỗi SVG hoàn chỉnh chuẩn XML bắt đầu bằng <svg> và kết thúc bằng </svg>',
        },
        imageDescription: {
          type: Type.STRING,
          description: 'Chú thích hình ảnh tiếng Việt có dấu (ví dụ: Đồ thị hàm số đi qua điểm (2, 4))',
        },
      },
      required: ['imageSvg', 'imageDescription'],
    };

    const response = await callGeminiWithFallback(ai, {
      systemInstruction: REGENERATE_DIAGRAM_SYSTEM_PROMPT,
      contents: prompt,
      responseMimeType: 'application/json',
      responseSchema: schema,
      preferredModel: 'gemini-helium',
      timeoutMs: 22000,
    });

    const parsed = safeParseAiJson(response.text, {});
    if (!parsed.imageSvg || !parsed.imageSvg.includes('<svg')) {
      throw new Error('AI không trả về mã SVG hợp lệ.');
    }

    return res.json({
      success: true,
      imageSvg: parsed.imageSvg,
      imageDescription: parsed.imageDescription || 'Hình vẽ minh họa theo yêu cầu',
    });
  } catch (error: any) {
    console.error('Error regenerating diagram with Gemini:', error);
    return res.status(error?.statusCode || 500).json({
      error: extractErrorMessage(error),
    });
  }
});

// Helper to clean learning objectives on server
function cleanObjectivesServer(text: string): string {
  if (!text) return '';
  let cleaned = text
    .replace(/\s*[\(\[]\s*(\d+(\.\d+)+[a-z]?(\s*[,;]\s*\d+(\.\d+)+[a-z]?)*)\s*[\)\]]/gi, '')
    .replace(/\s*[\(\[]\s*[a-z0-9]+(\.[a-z0-9]+){2,}\s*[\)\]]/gi, '')
    .replace(/\s*[\(\[]\s*\d+\.\d+.*?\s*[\)\]]/gi, '')
    .replace(/[-•+*]?\s*Nhận biết,\s*nêu được các kiến thức trọng tâm theo yêu cầu cần đạt\s*:\s*/gi, '- ')
    .replace(/[-•+*]?\s*Hiểu,\s*giải thích và phân tích được các nội dung theo yêu cầu cần đạt\s*:\s*/gi, '- ')
    .replace(/[-•+*]?\s*Vận dụng giải bài tập và xử lí tình huống thực tế theo yêu cầu cần đạt\s*:\s*/gi, '- ')
    .replace(/[-•+*]?\s*Vận dụng cao giải quyết tình huống thực tiễn về\s*:\s*/gi, '- ')
    .replace(/[-•+*]?\s*Nhận biết,\s*nêu được kiến thức cốt lõi\s*:\s*/gi, '- ');
  const lines = cleaned.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
  const resultLines: string[] = [];
  for (const line of lines) {
    const subItems = line.split(/(?<=[.;])\s*(?=[-•+*]|\b[A-ZÀ-Ỹ])/);
    for (let item of subItems) {
      item = item
        .trim()
        .replace(/^[-•+*]\s*/, '')
        .replace(/^(Nhận biết,\s*nêu được các kiến thức trọng tâm theo yêu cầu cần đạt|Hiểu,\s*giải thích và phân tích được các nội dung theo yêu cầu cần đạt|Vận dụng giải bài tập và xử lí tình huống thực tế theo yêu cầu cần đạt|Vận dụng cao giải quyết tình huống thực tiễn về|Nhận biết,\s*nêu được kiến thức cốt lõi)\s*:\s*/i, '')
        .trim();
      if (item) resultLines.push(`- ${item}`);
    }
  }
  return resultLines.join('\n');
}

// AI Generation Endpoint for Traditional Exam Dossier (Matrix, Spec, Exam Paper, HDC)
app.post('/api/generate-traditional-exam', async (req, res) => {
  try {
    const {
      subject,
      grade,
      academicYear = '2026 - 2027',
      examType,
      duration,
      schoolName,
      departmentName = 'UBND PHƯỜNG BÁCH QUANG',
      topicsText,
      configuredTopics,
      totalScore = 10.0,
      multipleChoiceScore = 7.0,
      essayScore = 3.0,
      pointPerMC = 0.25,
      mcCount: inputMCCount,
      essayCount = 3,
      ratioRecognition = 40,
      ratioComprehension = 30,
      ratioApplication = 20,
      ratioAdvancedApplication = 10,
      additionalNotes,
      onlyMatrixAndSpec = false,
      textbookData,
    } = req.body;

    if (!subject || !grade) {
      return res.status(400).json({ error: 'Môn học và Khối lớp là bắt buộc.' });
    }

    const ai = await getGenAI(getApiKeyFromReq(req));

    const actualPointPerMC = Number(pointPerMC) || 0.25;
    const actualMCScore = Number(multipleChoiceScore) || 7.0;
    const actualEssayScore = Number(essayScore) || 3.0;
    const actualTotalScore = Number(totalScore) || 10.0;
    const mcCount = inputMCCount || Math.round(actualMCScore / actualPointPerMC);

    const taskHeadline = onlyMatrixAndSpec
      ? 'Xây dựng KHUNG MA TRẬN VÀ BẢN ĐẶC TẢ ĐỀ KIỂM TRA ĐỊNH KÌ chuẩn mực cấp THCS/THPT (đúng mẫu quy định của Bộ GD&ĐT). Ở bước này, bạn CHỈ CẦN tạo Ma trận và Bản đặc tả chi tiết (gồm các đơn vị kiến thức, yêu cầu cần đạt 4 mức độ nhận thức, phân bố số câu, phân bố điểm, mã câu C1..Cn). TUYỆT ĐỐI KHÔNG TẠO nội dung câu hỏi đề thi hay hướng dẫn chấm.'
      : 'Xây dựng một bộ hồ sơ đề kiểm tra định kì trọn vẹn theo cấu trúc kết hợp Trắc nghiệm nhiều lựa chọn (TN) và Tự luận (TL) chuẩn mực cấp THCS/THPT (đúng thể thức mẫu trong Công văn chỉ đạo của Bộ GD&ĐT):';

    const examPaperRule = onlyMatrixAndSpec
      ? ''
      : `\n4. ĐỀ KIỂM TRA ĐẦY ĐỦ VÀ HƯỚNG DẪN CHẤM (HDC):
   - Đề thi phải KHỚP 100% VỚI MA TRẬN VÀ BẢN ĐẶC TẢ VỀ SỐ CÂU VÀ VỊ TRÍ CÂU:
     * Câu 1 đến Câu ${mcCount} là câu hỏi Trắc nghiệm nhiều lựa chọn (4 phương án A, B, C, D rõ ràng, câu hỏi chất lượng cao, đúng trọng tâm khoa học). ĐÁP ÁN ĐÚNG (correctAnswer) BẮT BUỘC PHẢI ĐƯỢC SẮP XẾP NGẪU NHIÊN VÀ PHÂN BỐ ĐỀU CHO CẢ 4 PHƯƠNG ÁN A, B, C, D, TUYỆT ĐỐI KHÔNG TẬP TRUNG VÀO PHƯƠNG ÁN NÀO.
     * Câu ${mcCount + 1} đến Câu ${mcCount + essayCount} là câu hỏi Tự luận kèm số điểm từng câu (tổng điểm bằng đúng ${actualEssayScore}đ).
   - HƯỚNG DẪN GIẢI VÀ BAREM CHẤM TỰ LUẬN:
     * Đáp án đúng trắc nghiệm A/B/C/D cho toàn bộ các câu C1..C${mcCount} (được phân bố ngẫu nhiên đều giữa A, B, C, D).
     * TỪNG CÂU TỰ LUẬN BẮT BUỘC PHẢI CÓ LỜI GIẢI CHI TIẾT CỤ THỂ CHO TỪNG CÂU HỎI (detailedSolution) VÀ BAREM CHẤM CỤ THỂ (guideSteps: mảng các bước {stepText, points}).
     * CẢNH BÁO QUAN TRỌNG VỀ NỘI DUNG ĐÁP ÁN / HƯỚNG DẪN GIẢI CHI TIẾT:
       + Đáp án / Hướng dẫn giải chi tiết trong phần tự luận PHẢI LÀ LỜI GIẢI CHI TIẾT CỤ THỂ CHO MỖI CÂU HỎI, TUYỆT ĐỐI KHÔNG VIẾT CHUNG CHUNG KIỂU MÔ TẢ TIÊU CHÍ CHẤM:
       + VÍ DỤ BẮT BUỘC 1: Thay vì viết "Liệt kê đầy đủ 04 quy tắc an toàn chính xác" hoặc "Học sinh nêu đúng 4 quy tắc được điểm tối đa", BẮT BUỘC PHẢI LIỆT KÊ ĐẦY ĐỦ, CHÍNH XÁC NỘI DUNG CỤ THỂ CỦA CẢ 4 QUY TẮC ĐÓ (ví dụ: "1. Không ăn, uống, làm mất trật tự trong phòng thực hành; 2. Cặp, túi, ba lô phải để đúng nơi quy định, đầu tóc gọn gàng, đi giày/dép bít mũi; 3. Đọc kĩ hướng dẫn và nhãn hóa chất trước khi sử dụng, chỉ làm thí nghiệm khi có sự hướng dẫn của giáo viên; 4. Sử dụng đầy đủ các dụng cụ bảo hộ như kính bảo vệ mắt, găng tay, khẩu trang và thông báo ngay cho giáo viên khi gặp sự cố").
       + VÍ DỤ BẮT BUỘC 2: Nếu câu hỏi là "Vẽ các hình chiếu vuông góc (hình chiếu đứng, hình chiếu bằng, hình chiếu cạnh) của vật thể" hoặc "Vẽ sơ đồ mạch điện" / "Vẽ ảnh của vật qua gương phẳng" / "Biểu diễn lực": phần Đáp án BẮT BUỘC phải mô tả rõ hình vẽ VÀ cung cấp hình vẽ đáp án tương ứng chính xác trong trường answerImageSvg (mã SVG hoàn chỉnh) kèm answerImageDescription.
       + VÍ DỤ BẮT BUỘC 3: Nếu câu hỏi là bài tập tính toán: phải ghi rõ công thức sử dụng, bước thay số cụ thể, phép tính trung gian và kết quả cuối cùng kèm đơn vị.
     * ĐIỂM CÂU TỰ LUẬN BẮT BUỘC PHẢI LÀ BỘI SỐ CỦA 0,25 (ví dụ: 0,5 điểm; 0,75 điểm; 1,0 điểm; 1,25 điểm; 1,5 điểm; 1,75 điểm; 2,0 điểm...). Điểm từng bước trong barem cũng phải là bội số của 0,25.
   - HÌNH ẢNH / HÌNH VẼ MINH HỌA (QUAN TRỌNG):
      * Hình vẽ minh họa (imageSvg, imageDescription, answerImageSvg, answerImageDescription) BẮT BUỘC PHẢI PHÙ HỢP CHÍNH XÁC VỚI MÔN HỌC, KHỐI LỚP VÀ NỘI DUNG YÊU CẦU CẦN ĐẠT CỦA CÂU HỎI. TUYỆT ĐỐI KHÔNG ĐƯỢC LẪN LỘN GIỮA CÁC MÔN HỌC, KHỐI LỚP (Ví dụ: Không đưa đồ thị toán học vào môn Sinh/Hóa; Không đưa mạch điện vào phần sinh học quang hợp/hô hấp tế bào...). Nếu câu hỏi không thực sự cần hình vẽ, hãy để hasImage: false, imageSvg: '', imageDescription: ''.`;

    const systemPrompt = `Bạn là chuyên gia khảo thí và đo lường đánh giá giáo dục hàng đầu của Bộ Giáo dục và Đào tạo Việt Nam.
NHIỆM VỤ CỦA BẠN:
${taskHeadline}

CÁC NGUYÊN TẮC BẮT BUỘC TUÂN THỦ:
0. ${buildStrictCurriculumLockInstruction(subject, grade)}

1. CHỦ ĐỀ VÀ ĐƠN VỊ KIẾN THỨC THEO CHƯƠNG TRÌNH GDPT 2018:
   - Giáo viên cung cấp danh sách các chủ đề (configuredTopics). Mỗi chủ đề có tên chủ đề (topicName) và ĐIỂM TỔNG CỦA CHỦ ĐỀ (allocatedScore).
   - NẾU PHẦN ĐƠN VỊ KIẾN THỨC (unitName) ĐƯỢC GIÁO VIÊN ĐỂ TRỐNG: AI BẮT BUỘC TỰ PHÂN TÍCH VÀ ĐƯA VÀO CÁC ĐƠN VỊ KIẾN THỨC CHI TIẾT (đánh mã 1.1, 1.2, 2.1, 2.2...) PHÙ HỢP CHÍNH XÁC VỚI NỘI DUNG CHỦ ĐỀ, KHỐI LỚP VÀ MÔN HỌC THEO CHƯƠNG TRÌNH GIÁO DỤC PHỔ THÔNG 2018 (CT GDPT 2018) CỦA BỘ GIÁO DỤC VÀ ĐÀO TẠO.
   - NẾU GIÁO VIÊN ĐÃ NHẬP ĐƠN VỊ KIẾN THỨC: Bám sát và giữ nguyên các đơn vị kiến thức giáo viên đưa vào.
   - BẮT BUỘC ĐIỂM MỖI CHỦ ĐỀ TRONG MA TRẬN PHẢI ĐÚNG NHƯ PHẦN CÀI ĐẶT CỦA TỪNG CHỦ ĐỀ: Tổng điểm các dòng kiến thức của từng chủ đề PHẢI BẰNG ĐÚNG CHÍNH XÁC điểm tổng allocatedScore của chủ đề đó do giáo viên đã cài đặt!

2. PHÂN BỐ CÂU HỎI VÀ TỈ LỆ ĐIỂM BẮT BUỘC KHỚP 100% CẤU HÌNH BAN ĐẦU:
   - Tổng điểm toàn đề: ĐÚNG BẰNG ${actualTotalScore} điểm.
   - Phần Trắc nghiệm: ĐÚNG BẰNG ${mcCount} câu hỏi, mỗi câu đúng được ${actualPointPerMC} điểm (Tổng điểm TN = ${actualMCScore} điểm).
   - Phần Tự luận: ĐÚNG BẰNG ${essayCount} câu hỏi (Tổng điểm TL = ${actualEssayScore} điểm).
   - Điểm mỗi câu tự luận BẮT BUỘC là bội số của 0,25 (0,5đ; 0,75đ; 1,0đ; 1,25đ; 1,5đ; 1,75đ; 2,0đ...).
   - Phân bố 4 mức độ nhận thức bám sát tỉ lệ ban đầu giáo viên cấu hình:
     * Nhận biết: ~${ratioRecognition}%
     * Thông hiểu: ~${ratioComprehension}%
     * Vận dụng: ~${ratioApplication}%
     * Vận dụng cao: ~${ratioAdvancedApplication}%
   - LƯU Ý BẮT BUỘC VỀ PHÂN BỔ CÂU HỎI Ở CÁC MỨC ĐỘ: Mọi mức độ nhận thức có tỉ lệ > 0% (Nhận biết, Thông hiểu, Vận dụng, Vận dụng cao) ĐỀU BẮT BUỘC PHẢI CÓ CÂU HỎI TRONG BẢNG MA TRẬN (tổng số câu ở mỗi mức độ phải >= 1), TUYỆT ĐỐI KHÔNG ĐỂ BẢNG MA TRẬN CÓ MỨC ĐỘ NÀO LẠI KHÔNG CÓ CÂU HỎI NÀO (0 CÂU).

3. BẢN ĐẶC TẢ CHI TIẾT & YÊU CẦU CẦN ĐẠT:
   - ĐỐI VỚI CHỦ ĐỀ / ĐƠN VỊ KIẾN THỨC MÀ NGƯỜI DÙNG ĐÃ NHẬP NỘI DUNG "YÊU CẦU CẦN ĐẠT":
     + BẮT BUỘC GIỮ NGUYÊN NGUYÊN VĂN 100% nội dung yêu cầu cần đạt bảng đặc tả mà người dùng đã nhập, TUYỆT ĐỐI KHÔNG ĐƯỢC TỰ Ý THÊM, BỚT HAY VIẾT LẠI! Nếu người dùng chỉ nhập cho 1 phần/mức độ hoặc nhập dạng đoạn chung thì giữ nguyên đúng nội dung đó, không bịa thêm ở các mức khác.
   - ĐỐI VỚI CHỦ ĐỀ / ĐƠN VỊ KIẾN THỨC MÀ NGƯỜI DÙNG KHÔNG NHẬP YÊU CẦU CẦN ĐẠT:
     + NẾU CÓ FILE SÁCH GIÁO KHOA HOẶC TÀI LIỆU CHỨA YÊU CẦU CẦN ĐẠT TẢI LÊN (textbookData): BẮT BUỘC dựa trực tiếp vào nội dung tài liệu đó để viết Bản đặc tả có Yêu cầu cần đạt phù hợp ĐÚNG với nội dung môn học "${subject}", lớp học "${grade}", đơn vị kiến thức và chủ đề!
     + Cột "Yêu cầu cần đạt" (learningObjectives): có đầy đủ nội dung cho cả 4 mức độ nhận thức tương ứng:
       * recognition (Nhận biết): ghi trực tiếp yêu cầu cần đạt cụ thể '- Nêu được... / Kể tên được... / Nhận biết được...' (ngôn ngữ phổ thông dễ hiểu, CẤM từ ngữ hàn lâm hay nhầm môn/lớp)
       * comprehension (Thông hiểu): '- Giải thích được... / Phân biệt được... / So sánh được... / Trình bày được...'
       * application (Vận dụng): '- Vận dụng được... / Tính được... / Thực hiện được...'
       * advanced (Vận dụng cao): '- Vận dụng linh hoạt kiến thức để giải quyết tình huống thực tế mới... / Đề xuất cách làm, giải pháp phù hợp...'
   - CẢNH BÁO QUAN TRỌNG: TUYỆT ĐỐI KHÔNG GHI NHỮNG CÂU DẪN CHUNG CHUNG kiểu như:
     * "Nhận biết, nêu được các kiến thức trọng tâm theo yêu cầu cần đạt: ..."
     * "Hiểu, giải thích và phân tích được các nội dung theo yêu cầu cần đạt: ..."
     * "Vận dụng giải bài tập và xử lí tình huống thực tế theo yêu cầu cần đạt: ..."
     * "Vận dụng cao giải quyết tình huống thực tiễn về: ..."
   - Mỗi yêu cầu cần đạt phải xuống dòng gọn gàng bằng dấu gạch đầu dòng '- '. TUYỆT ĐỐI KHÔNG GHI CÁC MÃ THAM CHIẾU CHƯƠNG TRÌNH như (8.1.1.1e; 8.1.1.1f), [8.1.2a] vào nội dung AI tự sinh.
   - Cột "Mã câu hỏi" (questionCodes): Điền ĐÚNG VÀ ĐỦ mã câu hỏi theo đúng số lượng câu hỏi trong ma trận (ví dụ: nếu mức Nhận biết có 2 câu TN thì ghi "C1, C2" - đủ 2 mã cho 2 câu, nếu 1 câu TL thì ghi "C29"). Tuyệt đối không để trống hoặc ghi thiếu mã câu.${examPaperRule}

Trả về kết quả bằng định dạng JSON chính xác theo schema.`;

    let topicsPrompt = '';
    if (configuredTopics && Array.isArray(configuredTopics) && configuredTopics.length > 0) {
      topicsPrompt = configuredTopics.map((ct: any, idx: number) => {
        let unitsStr = '';
        if (Array.isArray(ct.units) && ct.units.length > 0) {
          const validUnitEntries = ct.units
            .map((u: any) => ({
              unitName: (typeof u === 'string' ? u : u.unitName || '').trim(),
              unitObj: (typeof u === 'object' && u ? u.learningObjectives || '' : '').trim(),
            }))
            .filter((u: { unitName: string; unitObj: string }) => u.unitName.length > 0);
          if (validUnitEntries.length > 0) {
            unitsStr = validUnitEntries
              .map(
                (u: { unitName: string; unitObj: string }, uIdx: number) =>
                  `\n     + ĐVKT ${idx + 1}.${uIdx + 1}: "${u.unitName}"${
                    u.unitObj ? ` (YCCĐ cốt lõi của ĐVKT này: ${u.unitObj})` : ''
                  }`
              )
              .join('');
          }
        } else if (ct.unitName && ct.unitName.trim().length > 0) {
          unitsStr = `\n     + Các đơn vị kiến thức: ${ct.unitName.trim()}`;
        }
        const userObjStr = ct.learningObjectives && String(ct.learningObjectives).trim().length > 0
          ? `\n     + YÊU CẦU CẦN ĐẠT DO NGƯỜI DÙNG NHẬP CHO CHỦ ĐỀ NÀY (TUYỆT ĐỐI GIỮ NGUYÊN NGUYÊN VĂN 100%, KHÔNG ĐƯỢC TỰ Ý THÊM BỚT HAY VIẾT LẠI): ${String(ct.learningObjectives).trim()}`
          : '';
        const suggestedUnits = unitsStr.length === 0 ? inferKnowledgeUnitsForTopic(ct.topicName || `Chủ đề ${idx + 1}`, subject, grade) : [];
        return `Chủ đề ${idx + 1}: "${ct.topicName}" - Điểm tổng của chủ đề: ${ct.allocatedScore} điểm.${
          unitsStr.length > 0
            ? unitsStr
            : `\n     + Đơn vị kiến thức: (NGƯỜI DÙNG ĐỂ TRỐNG -> BẮT BUỘC AI TỰ ĐỘNG PHÂN TÍCH CHỦ ĐỀ "${ct.topicName}" MÔN ${subject.toUpperCase()} LỚP ${grade} VÀ TÁCH THÀNH 2–4 ĐƠN VỊ KIẾN THỨC CỤ THỂ ĐÁNH MÃ ${idx + 1}.1, ${idx + 1}.2... CHUẨN SGK CT GDPT 2018. Gợi ý chuẩn chương trình: ${suggestedUnits.map((u, uIdx) => `${idx + 1}.${uIdx + 1} ${u}`).join('; ')})`
        }${userObjStr}`;
      }).join('\n');
    } else if (topicsText) {
      topicsPrompt = topicsText;
    } else {
      topicsPrompt = 'Tự động chọn các chủ đề trọng tâm chuẩn SGK GDPT 2018 của kì thi này';
    }

    const actionHeader = onlyMatrixAndSpec
      ? 'Hãy thiết kế KHUNG MA TRẬN VÀ BẢN ĐẶC TẢ ĐỀ KIỂM TRA ĐỊNH KÌ (chỉ tạo Ma trận & Bản đặc tả, chưa tạo đề thi):'
      : 'Hãy thiết kế trọn gói Ma trận, Bản đặc tả, Đề kiểm tra và Hướng dẫn chấm (HDC):';

    const textbookNote = buildTextbookReferenceInstruction(textbookData, subject, grade);
    const userPrompt = `${actionHeader}
- Môn học: ${subject}
- Khối lớp: ${grade}
- Năm học: ${academicYear}
- Tiêu đề đề thi: ${examType || 'ĐỀ KIỂM TRA GIỮA HỌC KỲ I'}
- Thời gian làm bài: ${duration || 90} phút
- Đơn vị cấp trên: ${departmentName || 'UBND PHƯỜNG BÁCH QUANG'}
- Trường: ${schoolName || 'TRƯỜNG TH&THCS BÁCH QUANG'}
- CẤU HÌNH ĐIỂM SỐ BAN ĐẦU:
  + Tổng điểm toàn đề: ${actualTotalScore} điểm
  + Phần Trắc nghiệm: ${actualMCScore} điểm (${mcCount} câu, mỗi câu đúng được ${actualPointPerMC} điểm)
  + Phần Tự luận: ${actualEssayScore} điểm (${essayCount} câu tự luận)
  + Tỉ lệ 4 mức độ: Nhận biết ${ratioRecognition}%, Thông hiểu ${ratioComprehension}%, Vận dụng ${ratioApplication}%, Vận dụng cao ${ratioAdvancedApplication}%
- DANH SÁCH CHỦ ĐỀ & ĐIỂM TỔNG CỦA TỪNG CHỦ ĐỀ:
${topicsPrompt}
- Yêu cầu bổ sung của giáo viên: ${additionalNotes || 'Không có'}${textbookNote ? `\n\n${textbookNote}` : ''}`;

    const schema = {
      type: Type.OBJECT,
      properties: {
        titleInfo: {
          type: Type.OBJECT,
          properties: {
            departmentName: { type: Type.STRING },
            schoolName: { type: Type.STRING },
            examTitle: { type: Type.STRING },
            subject: { type: Type.STRING },
            subField: { type: Type.STRING },
            grade: { type: Type.STRING },
            academicYear: { type: Type.STRING },
            durationMinutes: { type: Type.INTEGER },
            examTiming: { type: Type.STRING },
            examFormat: { type: Type.STRING },
          },
          required: ['departmentName', 'schoolName', 'examTitle', 'subject', 'grade', 'durationMinutes'],
        },
        scoreConfig: {
          type: Type.OBJECT,
          properties: {
            totalScore: { type: Type.NUMBER },
            multipleChoiceScore: { type: Type.NUMBER },
            multipleChoiceCount: { type: Type.INTEGER },
            pointPerMC: { type: Type.NUMBER },
            essayScore: { type: Type.NUMBER },
            essayCount: { type: Type.INTEGER },
            ratioRecognition: { type: Type.NUMBER },
            ratioComprehension: { type: Type.NUMBER },
            ratioApplication: { type: Type.NUMBER },
            ratioAdvancedApplication: { type: Type.NUMBER },
            ratioMultipleChoice: { type: Type.NUMBER },
            ratioEssay: { type: Type.NUMBER },
          },
          required: ['totalScore', 'multipleChoiceScore', 'essayScore'],
        },
        items: {
          type: Type.ARRAY,
          items: {
            type: Type.OBJECT,
            properties: {
              id: { type: Type.STRING },
              topicIndex: { type: Type.INTEGER },
              topicName: { type: Type.STRING },
              unitCode: { type: Type.STRING },
              unitName: { type: Type.STRING },
              subTopicHeader: { type: Type.STRING },
              recognition: {
                type: Type.OBJECT,
                properties: { tn: { type: Type.INTEGER }, tl: { type: Type.INTEGER } },
                required: ['tn', 'tl'],
              },
              comprehension: {
                type: Type.OBJECT,
                properties: { tn: { type: Type.INTEGER }, tl: { type: Type.INTEGER } },
                required: ['tn', 'tl'],
              },
              application: {
                type: Type.OBJECT,
                properties: { tn: { type: Type.INTEGER }, tl: { type: Type.INTEGER } },
                required: ['tn', 'tl'],
              },
              advanced: {
                type: Type.OBJECT,
                properties: { tn: { type: Type.INTEGER }, tl: { type: Type.INTEGER } },
                required: ['tn', 'tl'],
              },
              rowScore: { type: Type.NUMBER },
              learningObjectives: {
                type: Type.OBJECT,
                properties: {
                  recognition: { type: Type.STRING, description: 'Yêu cầu cần đạt mức Nhận biết (bắt buộc có)' },
                  comprehension: { type: Type.STRING, description: 'Yêu cầu cần đạt mức Thông hiểu (bắt buộc có)' },
                  application: { type: Type.STRING, description: 'Yêu cầu cần đạt mức Vận dụng (bắt buộc có)' },
                  advanced: { type: Type.STRING, description: 'Yêu cầu cần đạt mức Vận dụng cao (bắt buộc có)' },
                },
                required: ['recognition', 'comprehension', 'application', 'advanced'],
              },
              questionCodes: {
                type: Type.OBJECT,
                properties: {
                  recognition: { type: Type.STRING },
                  comprehension: { type: Type.STRING },
                  application: { type: Type.STRING },
                  advanced: { type: Type.STRING },
                },
              },
            },
            required: ['topicIndex', 'topicName', 'unitCode', 'unitName', 'recognition', 'comprehension', 'application', 'advanced', 'learningObjectives'],
          },
        },
      },
      required: ['titleInfo', 'scoreConfig', 'items'],
    };

    if (!onlyMatrixAndSpec) {
      (schema.properties as any).examPaper = {
        type: Type.OBJECT,
        properties: {
          title: { type: Type.STRING },
          departmentHeader: { type: Type.STRING },
          schoolHeader: { type: Type.STRING },
          subjectTitle: { type: Type.STRING },
          academicYear: { type: Type.STRING },
          durationMinutes: { type: Type.INTEGER },
          multipleChoicePartTitle: { type: Type.STRING },
          multipleChoiceQuestions: {
            type: Type.ARRAY,
            items: {
              type: Type.OBJECT,
              properties: {
                questionNumber: { type: Type.INTEGER },
                questionText: { type: Type.STRING },
                hasImage: { type: Type.BOOLEAN },
                imageDescription: { type: Type.STRING },
                imageSvg: { type: Type.STRING },
                optionA: { type: Type.STRING },
                optionB: { type: Type.STRING },
                optionC: { type: Type.STRING },
                optionD: { type: Type.STRING },
                correctAnswer: { type: Type.STRING, enum: ['A', 'B', 'C', 'D'] },
                explanation: { type: Type.STRING },
                level: { type: Type.STRING },
                unitCode: { type: Type.STRING },
              },
              required: ['questionNumber', 'questionText', 'optionA', 'optionB', 'optionC', 'optionD', 'correctAnswer'],
            },
          },
          essayPartTitle: { type: Type.STRING },
          essayQuestions: {
            type: Type.ARRAY,
            items: {
              type: Type.OBJECT,
              properties: {
                questionNumber: { type: Type.INTEGER },
                points: { type: Type.NUMBER },
                questionText: { type: Type.STRING },
                hasImage: { type: Type.BOOLEAN },
                imageDescription: { type: Type.STRING },
                imageSvg: { type: Type.STRING },
                answerImageSvg: { type: Type.STRING, description: 'Chuỗi mã SVG hoàn chỉnh vẽ hình chiếu / sơ đồ mạch điện / tia sáng / biểu diễn lực / đồ thị chính xác cho phần Đáp án tự luận (nếu câu hỏi yêu cầu vẽ hình)' },
                answerImageDescription: { type: Type.STRING, description: 'Mô tả hình vẽ đáp án tự luận' },
                level: { type: Type.STRING },
                unitCode: { type: Type.STRING },
                detailedSolution: { type: Type.STRING, description: 'Lời giải chi tiết cụ thể cho câu hỏi (liệt kê trực tiếp đầy đủ nội dung câu trả lời hoặc các bước giải bài tập, tuyệt đối không viết chung chung kiểu "Liệt kê đầy đủ 04 quy tắc")' },
                guideSteps: {
                  type: Type.ARRAY,
                  items: {
                    type: Type.OBJECT,
                    properties: {
                      stepText: { type: Type.STRING, description: 'Lời giải chi tiết cụ thể của bước này (ghi trực tiếp nội dung đáp án/công thức/kết quả)' },
                      points: { type: Type.NUMBER },
                    },
                    required: ['stepText', 'points'],
                  },
                },
              },
              required: ['questionNumber', 'points', 'questionText', 'detailedSolution', 'guideSteps'],
            },
          },
        },
        required: ['title', 'multipleChoiceQuestions', 'essayQuestions'],
      };
      schema.required.push('examPaper');
    }

    const response = await callGeminiWithFallback(ai, {
      systemInstruction: systemPrompt,
      contents: buildContentsWithTextbookPdf(userPrompt, textbookData),
      responseMimeType: 'application/json',
      responseSchema: schema,
      preferredModel: 'gemini-helium',
    });

    const parsedData = safeParseAiJson(response.text, {});
    if (parsedData.titleInfo) {
      if (departmentName) parsedData.titleInfo.departmentName = departmentName;
      if (schoolName) parsedData.titleInfo.schoolName = schoolName;
      if (examType) parsedData.titleInfo.examTitle = examType;
      if (subject) parsedData.titleInfo.subject = subject;
      if (grade) parsedData.titleInfo.grade = grade;
      if (duration) parsedData.titleInfo.durationMinutes = duration;
      parsedData.titleInfo.academicYear = academicYear || parsedData.titleInfo.academicYear || '2026 - 2027';
    }

    // Clean objectives on all items and normalize/sync matrix to match configuredTopics, question counts, scores, and question codes
    const targetScoreConfig = {
      totalScore: actualTotalScore,
      multipleChoiceScore: actualMCScore,
      multipleChoiceCount: mcCount,
      pointPerMC: actualPointPerMC,
      essayScore: actualEssayScore,
      essayCount: Number(essayCount) || 3,
      ratioRecognition: Number(ratioRecognition) || 40,
      ratioComprehension: Number(ratioComprehension) || 30,
      ratioApplication: Number(ratioApplication) || 20,
      ratioAdvancedApplication: Number(ratioAdvancedApplication) || 10,
      ratioMultipleChoice: Math.round((actualMCScore / actualTotalScore) * 100),
      ratioEssay: Math.round((actualEssayScore / actualTotalScore) * 100),
      configuredTopics: Array.isArray(configuredTopics) ? configuredTopics : [],
    };

    if (Array.isArray(parsedData.items)) {
      parsedData.items = parsedData.items.map((it: any) => ({
        ...it,
        learningObjectives: {
          recognition: cleanObjectivesServer(it.learningObjectives?.recognition || ''),
          comprehension: cleanObjectivesServer(it.learningObjectives?.comprehension || ''),
          application: cleanObjectivesServer(it.learningObjectives?.application || ''),
          advanced: cleanObjectivesServer(it.learningObjectives?.advanced || ''),
        },
      }));
    } else {
      parsedData.items = [];
    }

    parsedData.items = normalizeAndSyncTraditionalMatrix(
      parsedData.items,
      targetScoreConfig,
      subject,
      grade
    );

    const syncedConfiguredTopics = syncConfiguredTopicsFromMatrixItems(
      targetScoreConfig.configuredTopics,
      parsedData.items,
      actualPointPerMC
    );

    parsedData.scoreConfig = {
      ...(parsedData.scoreConfig || {}),
      ...targetScoreConfig,
      configuredTopics: syncedConfiguredTopics,
    };

    if (!onlyMatrixAndSpec) {
      parsedData.examPaper = enforceExamPaperMatchesBlueprint(
        parsedData.examPaper || {},
        parsedData.items,
        parsedData.scoreConfig,
        parsedData.titleInfo || {
          departmentName,
          schoolName,
          examTitle: examType,
          subject,
          grade,
          academicYear,
          durationMinutes: duration || 90,
        }
      );

      parsedData.examPaper = await repairExamDiagramsUsingCaller(
        parsedData.examPaper,
        subject || '',
        grade || '',
        async (opts) => {
          const r = await callGeminiWithFallback(ai, {
            systemInstruction: opts.systemInstruction,
            contents: opts.contents,
            responseMimeType: 'application/json',
            responseSchema: opts.responseSchema,
            preferredModel: 'gemini-helium',
          });
          return safeParseAiJson(r.text, []);
        },
        async (opts) => {
          const r = await generateGoogleEducationalImage(ai, opts);
          return r.ok ? r.dataUrl || null : null;
        }
      );
      parsedData.examPaper = sanitizeExamObject(
        fillMissingAnswerDiagramsOnExam(parsedData.examPaper, subject || '', grade || '')
      );
    } else {
      parsedData.examPaper = {
        title: parsedData.titleInfo?.examTitle || examType || 'ĐỀ KIỂM TRA ĐỊNH KÌ',
        departmentHeader: departmentName,
        schoolHeader: schoolName,
        subjectTitle: `${(subject || '').toUpperCase()} – LỚP ${grade || ''}`,
        academicYear: academicYear || parsedData.titleInfo?.academicYear || '2026 - 2027',
        durationMinutes: duration || 90,
        multipleChoicePartTitle: `I. PHẦN TRẮC NGHIỆM (${actualMCScore.toLocaleString('vi-VN')} điểm, gồm ${mcCount} câu, mỗi câu ${actualPointPerMC.toLocaleString('vi-VN')} điểm)`,
        multipleChoiceQuestions: [],
        essayPartTitle: `II. PHẦN TỰ LUẬN (${actualEssayScore.toLocaleString('vi-VN')} điểm, gồm ${essayCount} câu)`,
        essayQuestions: [],
      };
    }

    return res.json({
      success: true,
      data: parsedData,
    });
  } catch (error: any) {
    console.error('Error generating traditional exam:', error);
    return res.status(error?.statusCode || 500).json({
      error: extractErrorMessage(error),
    });
  }
});

// Re-generate Exam Paper & HDC strictly matching current Matrix and Spec items
app.post('/api/regenerate-traditional-exam-paper', async (req, res) => {
  try {
    const { items, scoreConfig, titleInfo, textbookData: bodyTextbookData } = req.body;
    const textbookData = bodyTextbookData || scoreConfig?.textbookData;
    if (!items || !Array.isArray(items) || items.length === 0) {
      return res.status(400).json({ error: 'Danh sách đơn vị kiến thức ma trận không được để trống.' });
    }

    const ai = await getGenAI(getApiKeyFromReq(req));

    const academicYear = titleInfo?.academicYear || '2026 - 2027';

    const systemPrompt = `Bạn là chuyên gia khảo thí và đo lường đánh giá giáo dục hàng đầu của Bộ Giáo dục và Đào tạo Việt Nam.
NHIỆM VỤ CỦA BẠN:
Dựa trên KHUNG MA TRẬN VÀ BẢN ĐẶC TẢ hiện tại đã được giáo viên chỉnh sửa, hãy tạo ĐỀ KIỂM TRA ĐẦY ĐỦ VÀ HƯỚNG DẪN CHẤM (HDC) sao cho:
1. SỐ CÂU VÀ VỊ TRÍ CÂU HỎI KHỚP CHÍNH XÁC 100% VỚI MA TRẬN VÀ BẢN ĐẶC TẢ:
   - ${buildStrictCurriculumLockInstruction(titleInfo?.subject || '', titleInfo?.grade || '')}
   - Các câu hỏi trắc nghiệm nhiều lựa chọn có số thứ tự từ 1 đến hết phần TN (ví dụ Câu 1, Câu 2.. Câu 28), bám sát đúng nội dung và mức độ của từng đơn vị kiến thức. ĐÁP ÁN ĐÚNG (correctAnswer) BẮT BUỘC PHẢI ĐƯỢC SẮP XẾP NGẪU NHIÊN VÀ PHÂN BỐ ĐỀU CHO CÁC PHƯƠNG ÁN A, B, C, D, TUYỆT ĐỐI KHÔNG TẬP TRUNG VÀO MỘT PHƯƠNG ÁN NÀO.
   - Các câu hỏi tự luận có số thứ tự tiếp theo (ví dụ Câu 29, Câu 30, Câu 31), bám sát đúng yêu cầu cần đạt mức Vận dụng/Vận dụng cao.
2. HƯỚNG DẪN CHẤM (HDC) VÀ LỜI GIẢI CHI TIẾT CỤ THỂ CHO MỖI CÂU HỎI:
   - Đáp án đúng trắc nghiệm (A/B/C/D) cho toàn bộ câu hỏi.
   - LỜI GIẢI CHI TIẾT TỪNG BƯỚC CHO PHẦN TỰ LUẬN: Từng câu tự luận BẮT BUỘC có lời giải chi tiết cụ thể (detailedSolution) và Barem chấm cụ thể (guideSteps: mảng các bước {stepText, points}).
   - CẢNH BÁO QUAN TRỌNG: Đáp án / Hướng dẫn giải chi tiết trong phần tự luận PHẢI LÀ LỜI GIẢI CHI TIẾT CỤ THỂ CHO MỖI CÂU HỎI, TUYỆT ĐỐI KHÔNG NÊU CHUNG CHUNG KIỂU TIÊU CHÍ CHẤM:
     + VÍ DỤ BẮT BUỘC 1: Thay vì viết "Liệt kê đầy đủ 04 quy tắc an toàn chính xác" hoặc "Học sinh nêu đúng 4 quy tắc được điểm tối đa", BẮT BUỘC PHẢI LIỆT KÊ ĐẦY ĐỦ, CHÍNH XÁC NỘI DUNG CỤ THỂ CỦA CẢ 4 QUY TẮC ĐÓ (ví dụ: "1. Không ăn, uống, làm mất trật tự trong phòng thực hành; 2. Cặp, túi, ba lô phải để đúng nơi quy định, đầu tóc gọn gàng, đi giày/dép bít mũi; 3. Đọc kĩ hướng dẫn và nhãn hóa chất trước khi sử dụng; 4. Sử dụng đầy đủ các dụng cụ bảo hộ như kính bảo vệ mắt, găng tay, khẩu trang và thông báo ngay cho giáo viên khi gặp sự cố").
     + VÍ DỤ BẮT BUỘC 2: Nếu câu hỏi là vẽ hình chiếu (vẽ các hình chiếu đứng, hình chiếu bằng, hình chiếu cạnh), vẽ sơ đồ mạch điện, vẽ tia sáng/ảnh qua gương hoặc thấu kính, biểu diễn lực, hoặc vẽ đồ thị: phần Đáp án BẮT BUỘC phải mô tả rõ cách vẽ VÀ cung cấp hình vẽ đáp án tương ứng chính xác trong trường answerImageSvg (mã SVG hoàn chỉnh) kèm answerImageDescription.
     + VÍ DỤ BẮT BUỘC 3: Nếu câu hỏi là bài tập tính toán: phải ghi rõ công thức, thay số cụ thể, phép tính trung gian và kết quả cuối cùng kèm đơn vị, phân bổ điểm chi tiết (0.25đ, 0.5đ, 1.0đ) cho từng bước sao cho tổng các bước bằng đúng số điểm câu hỏi.
3. QUY TẮC CÁC CÂU HỎI MỚI VÀ ĐA DẠNG:
   - Khi tạo lại đề mới, các câu hỏi PHẢI CÓ NỘI DUNG, CÂU TỪ VÀ SỐ LIỆU KHÁC CÂU CŨ (có thể giữ lại hoặc lặp lại 1 phần nhỏ nếu đặc thù môn học), không lặp lại nguyên văn câu hỏi trước.
   - Sáng tạo ngữ cảnh bối cảnh thực tế mới, số liệu bài tập đẹp và chính xác, nhưng BẮT BUỘC tuân thủ 100% Yêu cầu cần đạt và cấu trúc trong Bản đặc tả!
4. HÌNH VẼ MINH HỌA: Nếu câu hỏi có dữ kiện hình vẽ (đồ thị, sơ đồ, mạch điện, quang học, hình học, thí nghiệm...), hãy đặt hasImage: true và mô tả chi tiết hình vẽ trong imageDescription.

Định dạng JSON trả về theo schema.`;

    const blueprint = buildQuestionBlueprintFromSpec(
      items,
      scoreConfig || {
        totalScore: 10,
        multipleChoiceScore: 7,
        multipleChoiceCount: 28,
        pointPerMC: 0.25,
        essayScore: 3,
        essayCount: 3,
        ratioRecognition: 40,
        ratioComprehension: 30,
        ratioApplication: 20,
        ratioAdvancedApplication: 10,
        ratioMultipleChoice: 70,
        ratioEssay: 30,
      },
      titleInfo?.subject || 'Khoa học tự nhiên',
      titleInfo?.grade || '7'
    );

    const mcBlueprintText = blueprint.mcBlueprint
      .map(
        (b) =>
          `- Câu ${b.questionNumber} (Mã ${b.questionCode}, ${b.points}đ, Mức độ: ${b.levelLabel}): Đơn vị kiến thức [${b.unitCode}] "${b.unitName}" (Chủ đề: "${b.topicName}"). Yêu cầu cần đạt bắt buộc: ${b.requiredObjective.replace(/\n/g, '; ')}`
      )
      .join('\n');

    const essayBlueprintText = blueprint.essayBlueprint
      .map(
        (b) =>
          `- Câu ${b.questionNumber} (Mã ${b.questionCode}, ${b.points} điểm, Mức độ: ${b.levelLabel}): Đơn vị kiến thức [${b.unitCode}] "${b.unitName}" (Chủ đề: "${b.topicName}"). Yêu cầu cần đạt bắt buộc: ${b.requiredObjective.replace(/\n/g, '; ')}`
      )
      .join('\n');

    const textbookNoteForPaper = buildTextbookReferenceInstruction(
      textbookData,
      titleInfo?.subject || '',
      titleInfo?.grade || ''
    );
    const userPrompt = `Hãy tạo Đề kiểm tra và Hướng dẫn chấm KHỚP TUYỆT ĐỐI 1-1 VỚI BẢN ĐẶC TẢ SAU ĐÂY:
Môn: ${titleInfo?.subject || 'Khoa học tự nhiên'} - Khối: ${titleInfo?.grade || '7'}
Năm học: ${academicYear}
Thời gian: ${titleInfo?.durationMinutes || 90} phút
Trường: ${titleInfo?.schoolName || 'TRƯỜNG TH&THCS BÁCH QUANG'} - Đơn vị: ${titleInfo?.departmentName || 'UBND PHƯỜNG BÁCH QUANG'}
Tiêu đề: ${titleInfo?.examTitle || 'ĐỀ KIỂM TRA ĐỊNH KÌ'}

I. DANH SÁCH CHI TIẾT TỪNG CÂU TRẮC NGHIỆM BẮT BUỘC PHẢI TẠO (ĐÚNG ${blueprint.mcBlueprint.length} CÂU, TỪ CÂU 1 ĐẾN CÂU ${blueprint.mcBlueprint.length}):
${mcBlueprintText || '(Không có câu trắc nghiệm)'}

II. DANH SÁCH CHI TIẾT TỪNG CÂU TỰ LUẬN BẮT BUỘC PHẢI TẠO (ĐÚNG ${blueprint.essayBlueprint.length} CÂU, TỔNG ĐIỂM TỰ LUẬN = ${scoreConfig?.essayScore || 3.0} ĐIỂM):
${essayBlueprintText || '(Không có câu tự luận)'}${textbookNoteForPaper ? `\n\n${textbookNoteForPaper}` : ''}

LƯU Ý BẮT BUỘC:
- Từng câu hỏi (questionNumber) PHẢI đúng thứ tự, đúng đơn vị kiến thức (unitCode), đúng mức độ nhận thức (level) và đúng số điểm (points) như danh sách trên!`;

    const examPaperSchema = {
      type: Type.OBJECT,
      properties: {
        title: { type: Type.STRING },
        departmentHeader: { type: Type.STRING },
        schoolHeader: { type: Type.STRING },
        subjectTitle: { type: Type.STRING },
        academicYear: { type: Type.STRING },
        durationMinutes: { type: Type.INTEGER },
        multipleChoicePartTitle: { type: Type.STRING },
        multipleChoiceQuestions: {
          type: Type.ARRAY,
          items: {
            type: Type.OBJECT,
            properties: {
              questionNumber: { type: Type.INTEGER },
              questionText: { type: Type.STRING },
              hasImage: { type: Type.BOOLEAN },
              imageDescription: { type: Type.STRING },
              imageSvg: { type: Type.STRING },
              optionA: { type: Type.STRING },
              optionB: { type: Type.STRING },
              optionC: { type: Type.STRING },
              optionD: { type: Type.STRING },
              correctAnswer: { type: Type.STRING, enum: ['A', 'B', 'C', 'D'] },
              explanation: { type: Type.STRING },
              level: { type: Type.STRING },
              unitCode: { type: Type.STRING },
            },
            required: ['questionNumber', 'questionText', 'optionA', 'optionB', 'optionC', 'optionD', 'correctAnswer'],
          },
        },
        essayPartTitle: { type: Type.STRING },
        essayQuestions: {
          type: Type.ARRAY,
          items: {
            type: Type.OBJECT,
            properties: {
              questionNumber: { type: Type.INTEGER },
              points: { type: Type.NUMBER },
              questionText: { type: Type.STRING },
              hasImage: { type: Type.BOOLEAN },
              imageDescription: { type: Type.STRING },
              imageSvg: { type: Type.STRING },
              answerImageSvg: { type: Type.STRING, description: 'Chuỗi mã SVG hoàn chỉnh vẽ hình chiếu / sơ đồ mạch điện / tia sáng / biểu diễn lực / đồ thị chính xác cho phần Đáp án tự luận (nếu câu hỏi yêu cầu vẽ hình)' },
              answerImageDescription: { type: Type.STRING, description: 'Mô tả hình vẽ đáp án tự luận' },
              level: { type: Type.STRING },
              unitCode: { type: Type.STRING },
              detailedSolution: { type: Type.STRING, description: 'Lời giải chi tiết cụ thể cho câu hỏi (liệt kê trực tiếp đầy đủ nội dung câu trả lời hoặc các bước giải bài tập, tuyệt đối không viết chung chung kiểu "Liệt kê đầy đủ 04 quy tắc")' },
              guideSteps: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    stepText: { type: Type.STRING, description: 'Lời giải chi tiết cụ thể của bước này (ghi trực tiếp nội dung đáp án/công thức/kết quả)' },
                    points: { type: Type.NUMBER },
                  },
                  required: ['stepText', 'points'],
                },
              },
            },
            required: ['questionNumber', 'points', 'questionText', 'detailedSolution', 'guideSteps'],
          },
        },
      },
      required: ['title', 'multipleChoiceQuestions', 'essayQuestions'],
    };

    const response = await callGeminiWithFallback(ai, {
      systemInstruction: systemPrompt,
      contents: buildContentsWithTextbookPdf(userPrompt, textbookData),
      responseMimeType: 'application/json',
      responseSchema: examPaperSchema,
      preferredModel: 'gemini-helium',
    });

    const rawParsedData = safeParseAiJson(response.text, {});
    const parsedData = enforceExamPaperMatchesBlueprint(
      rawParsedData,
      blueprint.syncedItems,
      scoreConfig || {
        totalScore: 10,
        multipleChoiceScore: 7,
        multipleChoiceCount: 28,
        pointPerMC: 0.25,
        essayScore: 3,
        essayCount: 3,
        ratioRecognition: 40,
        ratioComprehension: 30,
        ratioApplication: 20,
        ratioAdvancedApplication: 10,
        ratioMultipleChoice: 70,
        ratioEssay: 30,
      },
      titleInfo
    );

    const repairedPaper = await repairExamDiagramsUsingCaller(
      parsedData,
      titleInfo?.subject || 'Khoa học tự nhiên',
      titleInfo?.grade || '7',
      async (opts) => {
        const r = await callGeminiWithFallback(ai, {
          systemInstruction: opts.systemInstruction,
          contents: opts.contents,
          responseMimeType: 'application/json',
          responseSchema: opts.responseSchema,
          preferredModel: 'gemini-helium',
        });
        return safeParseAiJson(r.text, []);
      },
      async (opts) => {
        const r = await generateGoogleEducationalImage(ai, opts);
        return r.ok ? r.dataUrl || null : null;
      }
    );
    fillMissingAnswerDiagramsOnExam(
      repairedPaper,
      titleInfo?.subject || 'Khoa học tự nhiên',
      titleInfo?.grade || '7'
    );

    return res.json({
      success: true,
      data: sanitizeExamObject(repairedPaper),
    });
  } catch (error: any) {
    console.error('Error regenerating exam paper:', error);
    return res.status(error?.statusCode || 500).json({
      error: extractErrorMessage(error),
    });
  }
});

// AI giải và cập nhật lại toàn bộ Đáp án & Hướng dẫn chấm (HDC) khi người dùng chỉnh sửa đề
app.post('/api/solve-traditional-answers', async (req, res) => {
  try {
    const { multipleChoiceQuestions, essayQuestions, subject, grade } = req.body;
    const ai = await getGenAI(getApiKeyFromReq(req));

    const systemPrompt = `Bạn là chuyên gia thẩm định và giải đề thi hàng đầu Việt Nam môn ${subject || 'Khoa học tự nhiên'} Lớp ${grade || '7'}.
NHIỆM VỤ:
1. Giải chính xác từng câu hỏi trắc nghiệm: xác định đáp án đúng (A, B, C hoặc D) và giải thích ngắn gọn, rõ ràng.
2. Giải chi tiết từng câu hỏi tự luận: viết lời giải hoàn chỉnh cụ thể (detailedSolution) và barem chấm điểm chi tiết (guideSteps: mảng các bước {stepText, points}).
   - CẢNH BÁO QUAN TRỌNG: Đáp án / Hướng dẫn giải chi tiết trong phần tự luận PHẢI LÀ LỜI GIẢI CHI TIẾT CỤ THỂ CHO MỖI CÂU HỎI, TUYỆT ĐỐI KHÔNG VIẾT CHUNG CHUNG KIỂU TIÊU CHÍ CHẤM:
     + VÍ DỤ BẮT BUỘC 1: Thay vì viết "Liệt kê đầy đủ 04 quy tắc an toàn chính xác" hoặc "Học sinh nêu đúng 4 quy tắc được điểm tối đa", BẮT BUỘC PHẢI LIỆT KÊ ĐẦY ĐỦ, CHÍNH XÁC NỘI DUNG CỤ THỂ CỦA CẢ 4 QUY TẮC ĐÓ (ví dụ: "1. Không ăn, uống, làm mất trật tự trong phòng thực hành; 2. Cặp, túi, ba lô phải để đúng nơi quy định, đầu tóc gọn gàng, đi giày/dép bít mũi; 3. Đọc kĩ hướng dẫn và nhãn hóa chất trước khi sử dụng; 4. Sử dụng đầy đủ các dụng cụ bảo hộ như kính bảo vệ mắt, găng tay, khẩu trang và thông báo ngay cho giáo viên khi gặp sự cố").
     + VÍ DỤ BẮT BUỘC 2: Nếu câu hỏi yêu cầu vẽ hình chiếu (hình chiếu đứng, bằng, cạnh), vẽ sơ đồ mạch điện, vẽ tia sáng/ảnh qua gương hoặc thấu kính, biểu diễn lực, hoặc vẽ đồ thị: phần Đáp án BẮT BUỘC phải mô tả rõ cách vẽ VÀ cung cấp mã SVG hình vẽ đáp án tương ứng chính xác trong trường answerImageSvg kèm answerImageDescription.
     + VÍ DỤ BẮT BUỘC 3: Nếu là bài tập tính toán: phải viết đầy đủ công thức, bước thay số cụ thể, phép tính trung gian và kết quả cuối cùng kèm đơn vị.
3. QUY TẮC ĐIỂM TỰ LUẬN: Điểm số của từng bước (points) BẮT BUỘC là bội số của 0,25 (vd: 0.25, 0.5, 0.75, 1.0) và tổng điểm các bước phải bằng đúng số điểm của câu hỏi đó.`;

    const userPrompt = `Hãy giải và cập nhật đáp án / hướng dẫn chấm chi tiết cho đề thi sau:

PHẦN TRẮC NGHIỆM:
${JSON.stringify((multipleChoiceQuestions || []).map((q: any) => ({
  questionNumber: q.questionNumber,
  questionText: q.questionText,
  optionA: q.optionA,
  optionB: q.optionB,
  optionC: q.optionC,
  optionD: q.optionD,
})), null, 2)}

PHẦN TỰ LUẬN:
${JSON.stringify((essayQuestions || []).map((q: any) => ({
  questionNumber: q.questionNumber,
  questionText: q.questionText,
  points: q.points,
})), null, 2)}`;

    const solveSchema = {
      type: Type.OBJECT,
      properties: {
        multipleChoiceAnswers: {
          type: Type.ARRAY,
          items: {
            type: Type.OBJECT,
            properties: {
              questionNumber: { type: Type.INTEGER },
              correctAnswer: { type: Type.STRING, enum: ['A', 'B', 'C', 'D'] },
              explanation: { type: Type.STRING },
            },
            required: ['questionNumber', 'correctAnswer'],
          },
        },
        essayAnswers: {
          type: Type.ARRAY,
          items: {
            type: Type.OBJECT,
            properties: {
              questionNumber: { type: Type.INTEGER },
              detailedSolution: { type: Type.STRING, description: 'Lời giải chi tiết cụ thể cho câu hỏi (liệt kê trực tiếp đầy đủ nội dung câu trả lời hoặc các bước giải bài tập, tuyệt đối không viết chung chung kiểu "Liệt kê đầy đủ 04 quy tắc")' },
              answerImageSvg: { type: Type.STRING, description: 'Chuỗi mã SVG hoàn chỉnh vẽ hình chiếu / sơ đồ mạch điện / tia sáng / biểu diễn lực / đồ thị chính xác cho phần Đáp án tự luận (nếu câu hỏi yêu cầu vẽ hình)' },
              answerImageDescription: { type: Type.STRING, description: 'Mô tả hình vẽ đáp án tự luận' },
              guideSteps: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    stepText: { type: Type.STRING, description: 'Lời giải chi tiết cụ thể của bước này (ghi trực tiếp nội dung đáp án/công thức/kết quả)' },
                    points: { type: Type.NUMBER },
                  },
                  required: ['stepText', 'points'],
                },
              },
            },
            required: ['questionNumber', 'detailedSolution', 'guideSteps'],
          },
        },
      },
      required: ['multipleChoiceAnswers', 'essayAnswers'],
    };

    const response = await callGeminiWithFallback(ai, {
      systemInstruction: systemPrompt,
      contents: userPrompt,
      responseMimeType: 'application/json',
      responseSchema: solveSchema,
      preferredModel: 'gemini-helium',
    });

    const parsedData = safeParseAiJson(response.text, {});

    // Chuẩn hóa điểm tự luận là bội số của 0.25 và bổ sung hình vẽ đáp án nếu câu hỏi yêu cầu vẽ hình
    if (Array.isArray(parsedData.essayAnswers) && Array.isArray(essayQuestions)) {
      parsedData.essayAnswers.forEach((ans: any) => {
        const origQ = essayQuestions.find((q: any) => q.questionNumber === ans.questionNumber);
        const targetPts = origQ ? Number(origQ.points) || 1.0 : 1.0;

        if (Array.isArray(ans.guideSteps) && ans.guideSteps.length > 0) {
          let stepSum = 0;
          ans.guideSteps.forEach((st: any) => {
            const rawPts = Number(st.points) || 0.25;
            st.points = Math.max(0.25, Math.round(rawPts * 4) / 4);
            stepSum += st.points;
          });
          const stepDiff = Math.round((targetPts - stepSum) * 4) / 4;
          if (stepDiff !== 0) {
            const lastStep = ans.guideSteps[ans.guideSteps.length - 1];
            lastStep.points = Math.max(0.25, Math.round((lastStep.points + stepDiff) * 4) / 4);
          }
        }

        const mergedQ = { ...(origQ || {}), ...ans };
        if (isAnswerWithDiagram(mergedQ, subject) && (!ans.answerImageSvg || !ans.answerImageSvg.includes('<svg'))) {
          ans.answerImageSvg = generateSvgForQuestion(
            `${origQ?.questionText || ''} ${ans.detailedSolution || ''} ${(ans.guideSteps || []).map((s: any) => s.stepText).join(' ')}`,
            ans.answerImageDescription || origQ?.imageDescription || '',
            subject || 'Khoa học tự nhiên',
            grade || '7'
          );
          ans.answerImageDescription = ans.answerImageDescription || `Hình vẽ đáp án Câu ${ans.questionNumber}`;
        }
      });
    }

    return res.json({
      success: true,
      data: parsedData,
    });
  } catch (error: any) {
    console.error('Error solving exam answers:', error);
    return res.status(error?.statusCode || 500).json({
      error: extractErrorMessage(error),
    });
  }
});

// Helper: Extract text from PDF on server if needed while preserving base64Data for multimodal table reading
async function enrichDocPayloadOnServer(doc?: UploadedDocPayload | null): Promise<UploadedDocPayload | null> {
  if (!doc) return null;
  if (doc.fileType === 'pdf' && doc.base64Data && (!doc.extractedText || doc.extractedText.trim().length < 40)) {
    try {
      const buffer = Buffer.from(doc.base64Data, 'base64');
      const PDFParseCtor = await getPdfParseCtor();
      const parser = new PDFParseCtor({ data: buffer });
      const textRes = await parser.getText();
      await parser.destroy();
      const extracted = textRes?.text || (typeof textRes === 'string' ? textRes : '');
      if (extracted && extracted.trim().length > 20) {
        return { ...doc, extractedText: extracted.trim() };
      }
    } catch (pdfErr) {
      console.warn('Server PDFParse warning (will rely on multimodal Gemini PDF):', pdfErr);
    }
  }
  return doc;
}

// Analyze uploaded matrix, specification table, and reference files
app.post('/api/analyze-uploaded-matrix', async (req, res) => {
  try {
    const {
      matrixFile,
      matrixText = '',
      specFile,
      specText = '',
      referenceFiles = [],
      referenceText = '',
    } = req.body || {};

    if (!matrixFile && (!matrixText || String(matrixText).trim().length < 10)) {
      return res.status(400).json({
        error: 'Vui lòng tải lên File Ma trận hoặc dán nội dung bảng Ma trận trước khi phân tích.',
      });
    }

    const [enrichedMatrix, enrichedSpec, enrichedRefs] = await Promise.all([
      enrichDocPayloadOnServer(matrixFile),
      enrichDocPayloadOnServer(specFile),
      Promise.all((Array.isArray(referenceFiles) ? referenceFiles : []).map((rf) => enrichDocPayloadOnServer(rf))),
    ]);

    const ai = await getGenAI(getApiKeyFromReq(req));
    const contents = buildAnalyzeMatrixContents({
      matrixFile: enrichedMatrix,
      matrixText,
      specFile: enrichedSpec,
      specText,
      referenceFiles: enrichedRefs.filter(Boolean) as UploadedDocPayload[],
      referenceText,
    });

    const response = await callGeminiWithFallback(ai, {
      systemInstruction: ANALYZE_MATRIX_SYSTEM_PROMPT,
      contents,
      responseMimeType: 'application/json',
      responseSchema: ANALYZE_MATRIX_RESPONSE_SCHEMA,
      preferredModel: 'gemini-helium',
    });

    const parsed = safeParseAiJson(response.text, {});
    const normalized = normalizeAnalyzedMatrix(parsed);

    if (!normalized.rows || normalized.rows.length === 0) {
      return res.status(422).json({
        error: 'AI chưa bóc tách được hàng kiến thức nào từ Ma trận tải lên. Vui lòng kiểm tra lại định dạng file hoặc dán rõ nội dung bảng ma trận.',
      });
    }

    return res.json({
      success: true,
      data: normalized,
    });
  } catch (error: any) {
    console.error('Error in /api/analyze-uploaded-matrix:', error);
    return res.status(error?.statusCode || 500).json({
      error: extractErrorMessage(error),
    });
  }
});

// Generate exam paper(s) strictly adhering to the analyzed uploaded matrix
app.post('/api/generate-exam-from-uploaded-matrix', async (req, res) => {
  try {
    const {
      analysis,
      config,
      matrixFile,
      matrixText = '',
      specFile,
      specText = '',
      referenceFiles = [],
      referenceText = '',
    } = req.body || {};

    if (!analysis || !Array.isArray(analysis.rows) || analysis.rows.length === 0) {
      return res.status(400).json({
        error: 'Chưa có dữ liệu ma trận đã phân tích để tạo đề.',
      });
    }

    const blueprint = buildMatrixSlotBlueprint(analysis);
    if (!blueprint.hasMC && !blueprint.hasTF && !blueprint.hasSA && !blueprint.hasES) {
      return res.status(400).json({
        error: 'Ma trận hiện tại đang có tổng số câu = 0. Vui lòng kiểm tra hoặc bổ sung số câu trong bảng ma trận.',
      });
    }

    const [enrichedMatrix, enrichedSpec, enrichedRefs] = await Promise.all([
      enrichDocPayloadOnServer(matrixFile),
      enrichDocPayloadOnServer(specFile),
      Promise.all(
        (Array.isArray(referenceFiles) ? referenceFiles : []).map((rf) => enrichDocPayloadOnServer(rf))
      ),
    ]);
    const validRefs = enrichedRefs.filter(Boolean) as UploadedDocPayload[];

    const ai = await getGenAI(getApiKeyFromReq(req));
    const countExams = Math.min(4, Math.max(1, Number(config?.numberOfExams) || 1));
    const rawCodes = String(config?.examCodes || '101, 102, 103, 104')
      .split(/[,;\s]+/)
      .map((s) => s.trim())
      .filter(Boolean);
    const examCodes = Array.from({ length: countExams }, (_, i) => rawCodes[i] || `${101 + i}`);

    const schema = buildDynamicUploadedExamSchema({
      hasMC: blueprint.hasMC,
      hasTF: blueprint.hasTF,
      hasSA: blueprint.hasSA,
      hasES: blueprint.hasES,
    });
    const systemInstruction = buildGenerateFromUploadedMatrixSystemPrompt(config, analysis);

    const exams = await Promise.all(
      examCodes.map(async (code, idx) => {
        const contents = buildGenerateExamFromMatrixContents({
          analysis,
          config,
          matrixFile: enrichedMatrix,
          matrixText,
          specFile: enrichedSpec,
          specText,
          referenceFiles: validRefs,
          referenceText,
          examCode: code,
          variantIndex: idx,
        });

        const response = await callGeminiWithFallback(ai, {
          systemInstruction,
          contents,
          responseMimeType: 'application/json',
          responseSchema: schema,
          preferredModel: 'gemini-helium',
        });

        const parsed = safeParseAiJson(response.text, {});
        const finalized = finalizeGeneratedMatrixExam(parsed, analysis, config, code, {
          skipAnswerSvgFallback: config?.generateDiagrams !== false,
        });
        if (config?.generateDiagrams !== false) {
          const repaired = await repairExamDiagramsUsingCaller(
            finalized,
            config?.subject || '',
            config?.grade || '',
            async (opts) => {
              const r = await callGeminiWithFallback(ai, {
                systemInstruction: opts.systemInstruction,
                contents: opts.contents,
                responseMimeType: 'application/json',
                responseSchema: opts.responseSchema,
                preferredModel: 'gemini-helium',
              });
              return safeParseAiJson(r.text, []);
            },
            async (opts) => {
              const r = await generateGoogleEducationalImage(ai, opts);
              return r.ok ? r.dataUrl || null : null;
            }
          );
          return sanitizeExamObject(
            fillMissingAnswerDiagramsOnExam(repaired, config?.subject || '', config?.grade || '')
          );
        }
        return finalized;
      })
    );

    return res.json({
      success: true,
      data: exams,
    });
  } catch (error: any) {
    console.error('Error in /api/generate-exam-from-uploaded-matrix:', error);
    return res.status(error?.statusCode || 500).json({
      error: extractErrorMessage(error),
    });
  }
});

// Search accurate educational diagrams/images from Wikimedia Commons with AI query translation
app.post('/api/search-educational-images', async (req, res) => {
  try {
    const { query = '', questionText = '', subject = '' } = req.body || {};
    let searchQuery = String(query || '').trim();
    const qContext = String(questionText || '').trim();

    if (!searchQuery && !qContext) {
      return res.status(400).json({ error: 'Vui lòng nhập từ khóa hoặc nội dung câu hỏi để tìm ảnh.' });
    }

    // Dùng AI chuyển ngữ / tối ưu từ khóa tìm kiếm khoa học trên Wikimedia Commons
    let englishQuery = searchQuery;
    try {
      const ai = await getGenAI(getApiKeyFromReq(req));
      const resp = await callGeminiWithFallback(ai, {
        systemInstruction:
          'You convert Vietnamese school exam questions or descriptions into concise English scientific search keywords (3-6 words) for Wikimedia Commons image search. Return ONLY the English search query string, no quotes or explanation.',
        contents: `Môn học: ${subject || 'Khoa học tự nhiên'}\nTừ khóa người dùng: ${searchQuery}\nCâu hỏi: ${qContext.slice(0, 600)}`,
        preferredModel: 'gemini-helium',
        fastMode: true,
      });
      if (resp?.text && resp.text.trim().length > 2) {
        englishQuery = resp.text.trim().replace(/^["']|["']$/g, '');
      }
    } catch (_) {
      // Fallback to raw searchQuery if AI unavailable
    }

    let results = await searchWikimediaCommonsImages(englishQuery || searchQuery, 8);
    if (results.length === 0 && searchQuery && englishQuery !== searchQuery) {
      results = await searchWikimediaCommonsImages(searchQuery, 8);
    }

    return res.json({
      success: true,
      queryUsed: englishQuery || searchQuery,
      data: results,
    });
  } catch (error: any) {
    return res.status(error?.statusCode || 500).json({
      error: extractErrorMessage(error),
    });
  }
});

// Generate accurate educational raster image using Google's Gemini Image / Imagen models with Wikimedia Commons fallback
app.post('/api/generate-question-image', async (req, res) => {
  try {
    const { prompt = '', questionText = '', subject = '', grade = '', currentCaption = '', preferFast = true } = req.body || {};
    const targetPrompt = String(prompt || questionText || '').trim();
    if (!targetPrompt) {
      return res.status(400).json({ error: 'Vui lòng nhập mô tả hình ảnh hoặc nội dung câu hỏi.' });
    }

    const ai = await getGenAI(getApiKeyFromReq(req));
    const genRes = await generateGoogleEducationalImage(ai, {
      prompt: targetPrompt,
      questionText,
      subject,
      grade,
      currentCaption,
      preferFast: Boolean(preferFast),
      timeoutMs: 16000,
      overallBudgetMs: 32000,
    });

    if (genRes.ok && genRes.dataUrl) {
      return res.json({
        success: true,
        mode: 'ai_image',
        imageUrl: genRes.dataUrl,
        modelUsed: genRes.modelUsed,
      });
    }

    // Fallback automatically to English keyword translation + Wikimedia Commons search
    let englishQuery = targetPrompt.slice(0, 80);
    try {
      const qResp = await callGeminiWithFallback(ai, {
        systemInstruction:
          'Convert the Vietnamese school exam prompt or question into concise English scientific keywords (3-6 words) for Wikimedia Commons image search. Return ONLY the English search query string.',
        contents: `Môn: ${subject}\nMô tả: ${targetPrompt}\nCâu hỏi: ${String(questionText || '').slice(0, 400)}`,
        preferredModel: 'gemini-helium',
        fastMode: true,
        timeoutMs: 8000,
      });
      if (qResp?.text && qResp.text.trim().length > 2) {
        englishQuery = qResp.text.trim().replace(/^["']|["']$/g, '');
      }
    } catch (_) {}

    const webImgs = await searchWikimediaCommonsImages(englishQuery, 6);
    if (webImgs.length > 0) {
      return res.json({
        success: true,
        mode: 'web_image',
        imageUrl: webImgs[0].thumbUrl,
        queryUsed: englishQuery,
        webResults: webImgs,
        fallbackNote:
          'Key Gemini hiện tại chưa bật quota tạo ảnh raster trực tiếp (Google Gemini Image), hệ thống đã tự động tìm ảnh chuẩn khoa học từ Wikimedia Commons.',
      });
    }

    return res.status(422).json({
      error: genRes.error || 'Chưa tạo được ảnh tự động. Thầy/cô vui lòng thử nút "AI Vẽ Lại" (SVG) hoặc tab "Tìm ảnh trên mạng".',
    });
  } catch (error: any) {
    return res.status(error?.statusCode || 500).json({
      error: extractErrorMessage(error),
    });
  }
});

// Ensure any unmatched /api/* route always returns valid JSON
app.use('/api', (req, res) => {
  res.status(404).json({
    error: `Không tìm thấy đường dẫn API (${req.method} ${req.originalUrl}).`,
  });
});

// Global Express error handler so body-parser or unexpected errors always return JSON
app.use((err: any, req: express.Request, res: express.Response, _next: express.NextFunction) => {
  console.error('[Express Error Middleware]:', err);
  const status = err.status || err.statusCode || 500;
  res.status(status).json({
    error: err.message || 'Đã xảy ra lỗi trên máy chủ.',
  });
});

// Vite middleware for dev / static for prod
async function startServer() {
  const isProd =
    process.env.NODE_ENV === 'production' ||
    Boolean(process.argv[1] && process.argv[1].includes('server.cjs'));

  if (!isProd) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const candidateDirs = [
      path.join(process.cwd(), 'dist'),
      __dirname,
      path.join(process.cwd(), 'phien-ban-web', 'static'),
      path.join(process.cwd(), 'phien-ban-may-tinh', 'app'),
      path.join(process.cwd(), 'app'),
    ];
    const distPath =
      candidateDirs.find((dir) => fs.existsSync(path.join(dir, 'index.html'))) ||
      path.join(process.cwd(), 'dist');

    app.use(
      express.static(distPath, {
        setHeaders: (res, filePath) => {
          if (filePath.endsWith('.html')) {
            res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, max-age=0');
            res.setHeader('Pragma', 'no-cache');
          }
        },
      })
    );
    app.get('*', (req, res) => {
      res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, max-age=0');
      res.setHeader('Pragma', 'no-cache');
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  const listenWithFallback = (targetPort: number, remainingAttempts: number) => {
    const server = app.listen(targetPort, '0.0.0.0', () => {
      console.log(`BHT_READY:${targetPort}`);
      console.log(`Server listening on port ${targetPort}`);
      // Khởi tạo cache bản quyền sau khi đã mở cổng kết nối để không làm chậm khởi động
      setImmediate(() => {
        try {
          licenseStore.getStatus();
        } catch (_) {}
      });
    });
    server.setTimeout(300000); // 5 minutes for AI generation
    server.keepAliveTimeout = 120000;
    server.headersTimeout = 125000;
    server.on('error', (err: any) => {
      if (err?.code === 'EADDRINUSE' && remainingAttempts > 0) {
        console.warn(`Port ${targetPort} is in use, switching to port ${targetPort + 1}...`);
        listenWithFallback(targetPort + 1, remainingAttempts - 1);
      } else {
        console.error('Failed to bind server port:', err);
        process.exit(1);
      }
    });
  };

  listenWithFallback(PORT, 20);
}

startServer();

