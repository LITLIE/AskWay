/**
 * config.ts —— 环境变量读取与校验（Key 仅存在于服务端）
 *
 * 设计依据：系统设计 §5.6 —— 服务端 Key 只存 .env，绝不下发客户端。
 * 所有取值均提供默认值，确保零配置也能启动。
 */

import { config as loadDotenv } from 'dotenv';

loadDotenv();

/** 读取字符串环境变量，空值回退默认值。 */
function str(key: string, fallback: string): string {
  const value = process.env[key];
  return value === undefined || value === '' ? fallback : value;
}

/** 读取整数环境变量，非法值回退默认值。 */
function int(key: string, fallback: number): number {
  const raw = process.env[key];
  if (raw === undefined || raw === '') return fallback;
  const parsed = Number.parseInt(raw, 10);
  return Number.isNaN(parsed) ? fallback : parsed;
}

/** 读取逗号分隔的字符串列表（去空白、去空项）。 */
function strList(key: string, fallback: string[]): string[] {
  const raw = process.env[key];
  if (raw === undefined || raw.trim() === '') return fallback;
  return raw
    .split(',')
    .map((s) => s.trim())
    .filter((s) => s.length > 0);
}

/** Reject catch-all proxy trust because it lets a direct caller choose its limiter IP. */
function trustedProxyIps(): string[] {
  const entries = strList('TRUSTED_PROXY_IPS', []);
  const unsafe = entries.filter((entry) => {
    const value = entry.toLowerCase();
    return value === '*' || ['loopback', 'linklocal', 'uniquelocal'].includes(value) || /\/(?:0|00)$/.test(value);
  });
  if (unsafe.length) throw new Error('TRUSTED_PROXY_IPS 必须列出明确代理 IP/CIDR，不能使用通配符、特殊网段别名或 /0');
  return entries;
}

/** 地图 Provider 类型。 */
export type MapProviderKind = 'local' | 'amap';

const ALLOWED_MAP_PROVIDERS: ReadonlySet<string> = new Set(['local', 'amap']);

/** 读取并校验 MAP_PROVIDER；非法值在启动期失败，避免静默落到错误 Provider。 */
function mapProviderFromEnv(): MapProviderKind {
  const raw = str('MAP_PROVIDER', 'local');
  if (!ALLOWED_MAP_PROVIDERS.has(raw)) {
    throw new Error(`MAP_PROVIDER 无效: "${raw}"（仅允许 local | amap）`);
  }
  return raw as MapProviderKind;
}

/**
 * 全局应用配置（单例）。
 */
const nodeEnv = str('NODE_ENV', 'development');

export const appConfig = {
  /** 服务端口（U6 假设：3000）。 */
  port: int('PORT', 3000),
  /** 运行环境。 */
  nodeEnv,
  /** Bind production API to loopback by default; development preserves LAN access. */
  host: str('HOST', nodeEnv === 'production' ? '127.0.0.1' : '0.0.0.0'),
  /** 地图 Provider 选择（G7：无 Key 走 local）。 */
  mapProvider: mapProviderFromEnv(),
  /** 高德 Web 服务 API Key（仅服务端）。 */
  amapWebKey: str('AMAP_WEB_KEY', ''),
  /** 高德 Web 服务 API 基址。 */
  amapWebBase: str('AMAP_WEB_BASE', 'https://restapi.amap.com'),
  /** 大模型 Key（OpenAI 兼容）。空则 RulesEngine 降级。 */
  llmApiKey: str('LLM_API_KEY', ''),
  /** 大模型服务基址。 */
  llmBaseUrl: str('LLM_BASE_URL', ''),
  /** 大模型名称（主力）。 */
  llmModel: str('LLM_MODEL', ''),
  /**
   * 大模型降级链（按顺序尝试的备用模型名，逗号分隔）。
   * 主力模型失败时依次尝试，全部失败才由上层降级到规则引擎。
   */
  llmFallbackModels: strList('LLM_FALLBACK_MODELS', []),
  /**
   * 单次模型调用超时（毫秒）。
   * 注意：降级链可能尝试多个模型，故单次超时应偏小（默认 30s），避免总等待时间过长。
   */
  llmTimeoutMs: int('LLM_TIMEOUT_MS', 30000),
  /** 熔断阈值：某模型连续失败达到该次数后进入冷却期。 */
  llmBreakerThreshold: int('LLM_BREAKER_THRESHOLD', 3),
  /** 熔断冷却时长（毫秒）。冷却期内跳过该模型；结束后放行一次探测。 */
  llmCooldownMs: int('LLM_COOLDOWN_MS', 300000),
  /** JWT 签名密钥。 */
  jwtSecret: str('JWT_SECRET', 'askway-dev-secret-change-me'),
  /** JWT 有效期（秒）。 */
  jwtExpiresIn: int('JWT_EXPIRES_IN', 604800),
  /** SQLite 数据库文件路径（相对项目根）。 */
  dbPath: str('DB_PATH', 'data/askway.db'),
  mediaPath: str('MEDIA_PATH', 'data/media'),
  /** 允许的跨域来源。 */
  corsOrigin: str('CORS_ORIGIN', 'http://localhost:5173'),
  /** Explicit reverse-proxy IPs/CIDRs trusted by Express; empty means X-Forwarded-For is ignored. */
  trustedProxyIps: trustedProxyIps(),
  authRateMax: Math.max(1, int('AUTH_RATE_MAX', 30)),
  authMeRateMax: Math.max(1, int('AUTH_ME_RATE_MAX', 120)),
} as const;

// Fail before starting a production server with a forgeable shared secret.
if (appConfig.nodeEnv === 'production' &&
    (appConfig.jwtSecret === 'askway-dev-secret-change-me' || Buffer.byteLength(appConfig.jwtSecret) < 32)) {
  throw new Error('生产环境必须设置独立的 JWT_SECRET（至少 32 字节），不能使用开发默认值');
}

/** 判断当前是否处于生产环境。 */
export function isProduction(): boolean {
  return appConfig.nodeEnv === 'production';
}
