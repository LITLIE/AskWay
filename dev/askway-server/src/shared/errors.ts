/**
 * errors.ts —— 错误码与 AppError 类（系统设计 §5.3，写死）
 */

/** 业务错误码枚举（与前端/安卓约定一致）。 */
export enum ErrorCode {
  /** 成功。 */
  OK = 0,
  /** 参数校验失败。 */
  VALIDATION_FAILED = 1001,
  /** 未登录 / 会话失效。 */
  UNAUTHORIZED = 1002,
  /** 越权访问。 */
  FORBIDDEN = 1003,
  /** 资源不存在。 */
  NOT_FOUND = 1004,
  RATE_LIMITED = 1005,
  /** 条件缺失（硬字段不全）。 */
  CONDITION_MISSING = 2001,
  /** 条件冲突。 */
  CONDITION_CONFLICT = 2002,
  /** 无可行行程。 */
  NO_FEASIBLE_PLAN = 3001,
  /** 求解超时（无通过校验候选）。 */
  SOLVE_TIMEOUT_NO_CANDIDATE = 3002,
  /** 求解超时（有候选，标注未找到更优解）。 */
  SOLVE_TIMEOUT_WITH_CANDIDATE = 3003,
  /** 版本冲突（乐观锁失败）。 */
  VERSION_CONFLICT = 4001,
  /** 高德接口失败。 */
  AMAP_FAILED = 5001,
  /** 模型不可用（降级中）。 */
  MODEL_UNAVAILABLE = 5002,
  /** 服务器内部错误（兜底）。 */
  INTERNAL_ERROR = 5000,
}

/** 错误码 → 默认 HTTP 状态码。 */
const HTTP_STATUS_MAP: Record<number, number> = {
  [ErrorCode.VALIDATION_FAILED]: 400,
  [ErrorCode.UNAUTHORIZED]: 401,
  [ErrorCode.FORBIDDEN]: 403,
  [ErrorCode.NOT_FOUND]: 404,
  [ErrorCode.RATE_LIMITED]: 429,
  [ErrorCode.VERSION_CONFLICT]: 409,
  [ErrorCode.INTERNAL_ERROR]: 500,
};

/**
 * 业务异常：携带业务错误码与 HTTP 状态码。
 */
export class AppError extends Error {
  /** 业务错误码。 */
  public readonly code: ErrorCode;
  /** HTTP 状态码（与 code 分离）。 */
  public readonly httpStatus: number;
  public readonly reason?: 'VERSION_CONFLICT' | 'PLAN_REGENERATION_REQUIRED';

  /**
   * @param code 业务错误码
   * @param message 可读错误信息
   * @param httpStatus 可选 HTTP 状态码；缺省时按 code 映射，默认 200
   */
  constructor(code: ErrorCode, message: string, httpStatus?: number, reason?: 'VERSION_CONFLICT' | 'PLAN_REGENERATION_REQUIRED') {
    super(message);
    this.name = 'AppError';
    this.code = code;
    this.httpStatus = httpStatus ?? HTTP_STATUS_MAP[code] ?? 200;
    this.reason = reason ?? (code === ErrorCode.VERSION_CONFLICT ? 'PLAN_REGENERATION_REQUIRED' : undefined);
  }
}
