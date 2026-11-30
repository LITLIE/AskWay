/**
 * api/client.ts —— REST 客户端（统一错误处理 + 会话 token 注入）
 *
 * 约定（系统设计 §5.2 / §5.3）：
 *   - 响应体统一 { code, data, message }
 *   - code = 0 成功；非 0 抛 ApiError，附带错误码与可读中文信息
 *   - 会话 token 存 localStorage，自动注入 Authorization: Bearer
 */

import type { ApiResponse } from './types';

/** 后端基址：dev 走 Vite 代理（同源 /api）。 */
const BASE_URL = '';

/**
 * 单次请求超时（毫秒）。
 * 模型降级链最坏情况 = 单模型超时(30s) × 模型数，故取值须显著大于后端可能的最长处理时间，
 * 避免在「模型正在理解需求」时被前端误判为失败。此处取 120s。
 */
const REQUEST_TIMEOUT_MS = 120000;

/** 本地存储键。 */
const TOKEN_KEY = 'askway.token';

/** 业务错误码（与后端 §5.3 对齐）。 */
export const ErrorCode = {
  OK: 0,
  VALIDATION_FAILED: 1001,
  UNAUTHORIZED: 1002,
  FORBIDDEN: 1003,
  NOT_FOUND: 1004,
  CONDITION_MISSING: 2001,
  CONDITION_CONFLICT: 2002,
  NO_FEASIBLE_PLAN: 3001,
  SOLVE_TIMEOUT_NO_CANDIDATE: 3002,
  SOLVE_TIMEOUT_WITH_CANDIDATE: 3003,
  VERSION_CONFLICT: 4001,
  AMAP_FAILED: 5001,
  MODEL_UNAVAILABLE: 5002,
  INTERNAL_ERROR: 5000,
} as const;

/** 业务错误码 → 中文可读信息（兜底；后端 message 优先）。 */
export const CODE_MESSAGE: Record<number, string> = {
  1001: '参数校验失败',
  1002: '未登录或会话已失效，请重新登录',
  1003: '无权限访问该资源',
  1004: '资源不存在',
  2001: '条件尚不完整，请补充后重试',
  2002: '条件存在冲突，请调整后再确认',
  3001: '暂无可行行程，请调整条件后重试',
  3002: '求解超时，请重试或调整条件',
  3003: '未在时限内找到更优解，已返回当前候选',
  4001: '行程版本冲突，请刷新后重试',
  5001: '地图服务暂不可用，已使用估算数据',
  5002: '智能模型不可用，已切换简易模式',
  5000: '服务器内部错误',
};

/** 会话 token 存取。 */
export function getToken(): string | null {
  try {
    return localStorage.getItem(TOKEN_KEY);
  } catch {
    return null;
  }
}

/** 写入会话 token。 */
export function setToken(token: string | null): void {
  try {
    if (token) localStorage.setItem(TOKEN_KEY, token);
    else localStorage.removeItem(TOKEN_KEY);
  } catch {
    /* 忽略存储异常（隐私模式等） */
  }
}

/**
 * API 异常：携带业务错误码。
 *
 * 注意：部分业务码（规划类 3001/3002/3003）在返回非 0 码的同时仍携带 `data`
 * 载荷（含 adjust 建议、warnings、validation）。为不丢失这些信息，异常对象
 * 会保留原始 `data`，供上层按需渲染「无解说明 + 调整建议」。
 */
export class ApiError extends Error {
  public readonly code: number;
  /** 随错误码一并返回的业务载荷（可能为 undefined）。 */
  public readonly data?: unknown;

  constructor(code: number, message: string, data?: unknown) {
    super(message);
    this.name = 'ApiError';
    this.code = code;
    this.data = data;
  }
}

/** 规划类业务码：非 0 但携带可渲染载荷（行程 + 调整建议）。 */
export const PLAN_PAYLOAD_CODES: readonly number[] = [
  ErrorCode.NO_FEASIBLE_PLAN,
  ErrorCode.SOLVE_TIMEOUT_NO_CANDIDATE,
  ErrorCode.SOLVE_TIMEOUT_WITH_CANDIDATE,
];

/** 是否为「携带载荷的规划类业务码」。 */
export function isPlanPayloadError(err: unknown): err is ApiError & { data: unknown } {
  return err instanceof ApiError && PLAN_PAYLOAD_CODES.includes(err.code) && err.data != null;
}

/** 是否为鉴权失败错误。 */
export function isAuthError(err: unknown): boolean {
  return err instanceof ApiError && (err.code === ErrorCode.UNAUTHORIZED || err.code === ErrorCode.FORBIDDEN);
}

/**
 * 发起请求并解包统一响应体。
 * @param path 接口路径（如 /api/health）
 * @param init fetch 配置
 * @returns 解包后的业务数据
 * @throws {ApiError} 当 code !== 0、网络异常或响应不可解析时
 */
export async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    ...((init?.headers as Record<string, string> | undefined) ?? {}),
  };
  const token = getToken();
  if (token) headers['Authorization'] = `Bearer ${token}`;

  let res: Response;
  try {
    res = await fetch(`${BASE_URL}${path}`, {
      ...init,
      headers,
      // 模型路径可能耗时较长（降级链最坏 60s+），超时窗口放宽到 120s，避免误判失败
      signal: init?.signal ? AbortSignal.any([init.signal, AbortSignal.timeout(REQUEST_TIMEOUT_MS)]) : AbortSignal.timeout(REQUEST_TIMEOUT_MS),
    });
  } catch (err) {
    if (init?.signal?.aborted) throw err;
    if (err instanceof Error && (err.name === 'TimeoutError' || err.name === 'AbortError')) {
      throw new ApiError(ErrorCode.INTERNAL_ERROR, '请求超时，服务可能仍在处理，请稍后重试；若持续失败，可到“我的”检查连接');
    }
    throw new ApiError(ErrorCode.INTERNAL_ERROR, '连接暂时中断。请确认服务电脑已启动、设备处于同一局域网，并到“我的”检查服务连接');
  }

  let body: ApiResponse<T>;
  try {
    body = (await res.json()) as ApiResponse<T>;
  } catch {
    throw new ApiError(ErrorCode.INTERNAL_ERROR, `响应解析失败（HTTP ${res.status}）`);
  }

  if (body.code !== ErrorCode.OK) {
    throw new ApiError(body.code, body.message || CODE_MESSAGE[body.code] || '未知错误', body.data);
  }
  return body.data as T;
}

/** 通用请求方法集合。 */
export const api = {
  get: <T>(path: string) => request<T>(path, { method: 'GET' }),
  post: <T>(path: string, data?: unknown, options?: { signal?: AbortSignal }) =>
    request<T>(path, { method: 'POST', body: data === undefined ? undefined : JSON.stringify(data), signal: options?.signal }),
  patch: <T>(path: string, data?: unknown) =>
    request<T>(path, { method: 'PATCH', body: data === undefined ? undefined : JSON.stringify(data) }),
  put: <T>(path: string, data?: unknown) =>
    request<T>(path, { method: 'PUT', body: data === undefined ? undefined : JSON.stringify(data) }),
  del: <T>(path: string) => request<T>(path, { method: 'DELETE' }),
};
