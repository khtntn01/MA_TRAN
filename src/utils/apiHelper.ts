/**
 * Utility to safely fetch and parse API responses with automatic retry for server boot/warmup
 * and automatic client-side Gemini SDK fallback for standalone / static deployments.
 */

import { executeClientSideGeminiFallback, safeParseJsonText } from './clientGeminiFallback';

interface SafeApiCallOptions {
  maxRetries?: number;
  retryDelayMs?: number;
  onStatusUpdate?: (statusMessage: string) => void;
}

const API_KEY_STORAGE_KEY = 'user_custom_gemini_api_key';

function isLegacySharedKey(val: string): boolean {
  const t = (val || '').trim();
  return t.length === 53 && t.startsWith('AQ.Ab8RN6JKP03-') && t.endsWith('8Y8fsA');
}

export function getUserApiKey(): string {
  try {
    const saved = localStorage.getItem(API_KEY_STORAGE_KEY);
    if (saved && saved.trim().length > 0) {
      if (isLegacySharedKey(saved)) {
        localStorage.removeItem(API_KEY_STORAGE_KEY);
        return '';
      }
      return saved.trim();
    }
    return '';
  } catch (e) {
    return '';
  }
}

export function setUserApiKey(key: string): void {
  try {
    if (!key || key.trim() === '' || isLegacySharedKey(key)) {
      localStorage.removeItem(API_KEY_STORAGE_KEY);
    } else {
      localStorage.setItem(API_KEY_STORAGE_KEY, key.trim());
    }
  } catch (e) {
    console.warn('Could not save API key to localStorage', e);
  }
}

export function clearUserApiKey(): void {
  try {
    localStorage.removeItem(API_KEY_STORAGE_KEY);
  } catch (e) {}
}

function extractRequestPayloadAndKey(
  input: RequestInfo | URL,
  init?: RequestInit
): { endpoint: string; bodyObj: any; apiKey: string } {
  const endpoint = typeof input === 'string' ? input : input instanceof URL ? input.toString() : input.url;
  let bodyObj: any = {};
  if (init?.body && typeof init.body === 'string') {
    try {
      bodyObj = JSON.parse(init.body);
    } catch (_) {}
  }
  const headers = new Headers(init?.headers || {});
  const headerKey = headers.get('x-gemini-api-key') || headers.get('x-api-key') || '';
  const bodyKey = typeof bodyObj?.apiKey === 'string' ? bodyObj.apiKey : '';
  const rawCandidate = (headerKey || bodyKey || getUserApiKey()).trim();
  const apiKey = isLegacySharedKey(rawCandidate) ? '' : rawCandidate;
  return { endpoint, bodyObj, apiKey };
}

function notifyMissingApiKey() {
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent('open-api-key-modal'));
  }
}

const MISSING_KEY_ERROR_MSG =
  'Bạn chưa nhập Gemini API Key cá nhân. Vui lòng dán mã API Key của riêng bạn (tạo miễn phí tại Google AI Studio) vào cửa sổ Cấu hình API Key để sử dụng tính năng AI.';

export async function safeApiCall<T = any>(
  input: RequestInfo | URL,
  init?: RequestInit,
  options: SafeApiCallOptions = {}
): Promise<{ ok: boolean; status: number; data?: T; error?: string }> {
  const maxRetries = options.maxRetries ?? 3;
  const baseDelay = options.retryDelayMs ?? 1500;
  const { endpoint, bodyObj, apiKey } = extractRequestPayloadAndKey(input, init);

  for (let attempt = 1; attempt <= maxRetries; attempt++) {
    try {
      const headers = new Headers(init?.headers || {});
      if (apiKey && !headers.has('x-gemini-api-key')) {
        headers.set('x-gemini-api-key', apiKey);
      }
      const finalInit: RequestInit = {
        ...init,
        headers,
      };

      const response = await fetch(input, finalInit);
      const contentType = (response.headers.get('content-type') || '').toLowerCase();
      const rawText = await response.text();
      const trimmedText = rawText.trim();

      const isTransientProxy =
        response.status === 502 || response.status === 503 || response.status === 504;

      const isStartingServer =
        trimmedText.toLowerCase().includes('starting server') ||
        trimmedText.toLowerCase().includes('starting app') ||
        trimmedText.toLowerCase().includes('starting container');

      // Check if server returned HTML or plain text instead of JSON
      const looksLikeJson =
        trimmedText.startsWith('{') ||
        trimmedText.startsWith('[') ||
        trimmedText.includes('```json');

      if (!looksLikeJson && (contentType.includes('text/html') || trimmedText.startsWith('<') || !contentType.includes('application/json'))) {
        if ((isStartingServer || isTransientProxy) && attempt < maxRetries) {
          const statusText = isStartingServer
            ? `Máy chủ đang khởi động (${attempt}/${maxRetries}), tự động kết nối lại sau giây lát...`
            : `Hệ thống AI đang bận (${attempt}/${maxRetries}), tự động kết nối lại...`;
          options.onStatusUpdate?.(statusText);
          await new Promise((r) => setTimeout(r, baseDelay));
          continue;
        }

        // If deployed on static/serverless hosting or proxy returned non-JSON, seamlessly execute direct Gemini fallback
        if (endpoint.includes('/api/')) {
          if (!apiKey) {
            notifyMissingApiKey();
            return { ok: false, status: 401, error: MISSING_KEY_ERROR_MSG };
          }
          options.onStatusUpdate?.('Đang kết nối trực tiếp tới Google Gemini AI qua API Key cá nhân...');
          const fallbackRes = await executeClientSideGeminiFallback(endpoint, bodyObj, apiKey);
          if (fallbackRes.ok) {
            return fallbackRes as { ok: boolean; status: number; data?: T; error?: string };
          }
          return {
            ok: false,
            status: fallbackRes.status,
            error: fallbackRes.error,
          };
        }

        return {
          ok: false,
          status: response.status,
          error: `Máy chủ phản hồi mã trạng thái ${response.status}. Thầy/cô vui lòng bấm Thử lại.`,
        };
      }

      let parsed: any = null;
      try {
        parsed = trimmedText ? safeParseJsonText(trimmedText) : {};
      } catch (parseErr: any) {
        // Attempt direct client-side Gemini fallback if server returned malformed/non-JSON output
        if (endpoint.includes('/api/')) {
          if (!apiKey) {
            notifyMissingApiKey();
            return { ok: false, status: 401, error: MISSING_KEY_ERROR_MSG };
          }
          const fallbackRes = await executeClientSideGeminiFallback(endpoint, bodyObj, apiKey);
          if (fallbackRes.ok) {
            return fallbackRes as { ok: boolean; status: number; data?: T; error?: string };
          }
          return {
            ok: false,
            status: fallbackRes.status,
            error: fallbackRes.error,
          };
        }
        return {
          ok: false,
          status: response.status,
          error: 'Định dạng dữ liệu trả về từ máy chủ không đúng chuẩn JSON. Vui lòng bấm Thử lại.',
        };
      }

      if (!response.ok) {
        // If backend returned 404/405/502/503/504, try direct client fallback with API key
        if (
          endpoint.includes('/api/') &&
          (response.status === 404 || response.status === 405 || isTransientProxy)
        ) {
          if (!apiKey) {
            notifyMissingApiKey();
            return { ok: false, status: 401, error: MISSING_KEY_ERROR_MSG };
          }
          const fallbackRes = await executeClientSideGeminiFallback(endpoint, bodyObj, apiKey);
          if (fallbackRes.ok) {
            return fallbackRes as { ok: boolean; status: number; data?: T; error?: string };
          }
        }

        const serverMsg = parsed?.error || parsed?.message || `Lỗi máy chủ (${response.status})`;
        const msgStr = typeof serverMsg === 'string' ? serverMsg : JSON.stringify(serverMsg);
        if (!apiKey && (msgStr.includes('API Key') || msgStr.includes('Chưa có Gemini'))) {
          notifyMissingApiKey();
        }
        return {
          ok: false,
          status: response.status,
          error: msgStr,
        };
      }

      return {
        ok: true,
        status: response.status,
        data: parsed,
      };
    } catch (netErr: any) {
      const msg = netErr?.message || String(netErr);
      const isNetworkIssue =
        msg.includes('Failed to fetch') ||
        msg.includes('NetworkError') ||
        msg.includes('Network request failed');

      if (isNetworkIssue && attempt < maxRetries) {
        options.onStatusUpdate?.(
          `Đang thử kết nối lại với máy chủ (${attempt}/${maxRetries})...`
        );
        await new Promise((r) => setTimeout(r, baseDelay));
        continue;
      }

      if (endpoint.includes('/api/')) {
        if (!apiKey) {
          notifyMissingApiKey();
          return { ok: false, status: 401, error: MISSING_KEY_ERROR_MSG };
        }
        const fallbackRes = await executeClientSideGeminiFallback(endpoint, bodyObj, apiKey);
        if (fallbackRes.ok) {
          return fallbackRes as { ok: boolean; status: number; data?: T; error?: string };
        }
      }

      return {
        ok: false,
        status: 0,
        error: isNetworkIssue
          ? 'Không thể kết nối đến máy chủ. Vui lòng kiểm tra lại kết nối mạng hoặc thử lại sau vài giây.'
          : msg,
      };
    }
  }

  if (endpoint.includes('/api/')) {
    if (!apiKey) {
      notifyMissingApiKey();
      return { ok: false, status: 401, error: MISSING_KEY_ERROR_MSG };
    }
    const fallbackRes = await executeClientSideGeminiFallback(endpoint, bodyObj, apiKey);
    if (fallbackRes.ok) {
      return fallbackRes as { ok: boolean; status: number; data?: T; error?: string };
    }
  }

  return {
    ok: false,
    status: 0,
    error: 'Không thể kết nối đến máy chủ sau nhiều lần thử lại. Thầy/cô vui lòng bấm Thử lại.',
  };
}

