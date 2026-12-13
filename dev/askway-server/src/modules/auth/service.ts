/**
 * modules/auth/service.ts —— 认证服务
 *
 * 职责（系统设计 §2.2 / §9-T02）：
 *   - 注册 / 登录 / 会话 token 签发与校验
 *   - 归属校验（ensureOwnership）
 *
 * 实现要点：
 *   - 口令使用 Node 内置 crypto.scrypt 加盐哈希，绝不明文存储
 *   - 会话使用 JWT（HS256），密钥与有效期来自 config（仅服务端）
 */

import { randomBytes, randomUUID, scrypt, timingSafeEqual } from 'node:crypto';
import jwt from 'jsonwebtoken';
import { appConfig } from '../../config.js';
import { getDb } from '../../db/index.js';
import { AppError, ErrorCode } from '../../shared/errors.js';
import { logger } from '../../shared/logger.js';
import { accountAccess, requireActiveAccount } from '../experience/access.js';
import type { User } from '../../shared/types.js';

/** 登录/注册成功返回的会话。 */
export interface Session {
  /** JWT 会话 token。 */
  token: string;
  /** 用户公开信息。 */
  user: User;
}

/** USER 表行结构。 */
interface UserRow {
  user_id: string;
  account: string;
  pwd_hash: string;
  pwd_salt: string;
  nickname: string;
  created_at: string;
  updated_at: string;
}

/**
 * 由数据库行映射为公开 User 对象（不含口令）。
 * @param row USER 表行
 * @returns 公开 User
 */
function toPublicUser(row: UserRow): User {
  return {
    userId: row.user_id,
    account: row.account,
    nickname: row.nickname,
    createdAt: row.created_at,
    role: accountAccess(row.user_id).role,
  };
}

/**
 * 生成口令哈希。
 * @param password 明文口令
 * @param salt 盐（hex）
 * @returns 哈希（hex）
 */
function hashPassword(password: string, salt: string): Promise<string> {
  return new Promise((resolve, reject) => scrypt(password, salt, 64, (error, key) => {
    if (error) reject(error);
    else resolve(key.toString('hex'));
  }));
}

/**
 * 恒定时间比较哈希。
 * @param a hex 哈希 A
 * @param b hex 哈希 B
 * @returns 是否相等
 */
function safeEqualHex(a: string, b: string): boolean {
  const bufA = Buffer.from(a, 'hex');
  const bufB = Buffer.from(b, 'hex');
  if (bufA.length !== bufB.length) return false;
  return timingSafeEqual(bufA, bufB);
}

/**
 * 签发 JWT。
 * @param userId 用户 ID
 * @returns token 字符串
 */
function signToken(userId: string): string {
  return jwt.sign({ userId }, appConfig.jwtSecret, { algorithm: 'HS256', expiresIn: appConfig.jwtExpiresIn });
}

/**
 * 注册新用户。
 * @param account 账号
 * @param password 明文口令
 * @param nickname 昵称
 * @returns 会话（token + 用户）
 * @throws {AppError} 账号已存在（1001）
 */
export async function register(account: string, password: string, nickname: string): Promise<Session> {
  const db = getDb();
  const exists = db.prepare('SELECT user_id FROM USER WHERE account = ?').get(account);
  if (exists) {
    throw new AppError(ErrorCode.VALIDATION_FAILED, `账号已存在：${account}`);
  }

  const now = new Date().toISOString();
  const userId = `U-${randomUUID()}`;
  const salt = randomBytes(16).toString('hex');
  const hash = await hashPassword(password, salt);
  // Hashing yields the event loop; a simultaneous registration may have won in the meantime.
  if (db.prepare('SELECT 1 FROM USER WHERE account = ?').get(account)) {
    throw new AppError(ErrorCode.VALIDATION_FAILED, '账号已存在');
  }

  db.prepare(
    `INSERT INTO USER (user_id, account, pwd_hash, pwd_salt, nickname, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?)`
  ).run(userId, account, hash, salt, nickname, now, now);

  logger.info(`新用户注册：${account}`);
  return { token: signToken(userId), user: { userId, account, nickname, createdAt: now } };
}

/**
 * 登录校验并签发会话。
 * @param account 账号
 * @param password 明文口令
 * @returns 会话（token + 用户）
 * @throws {AppError} 账号或口令错误（1002）
 */
export async function login(account: string, password: string): Promise<Session> {
  const db = getDb();
  const row = db.prepare('SELECT * FROM USER WHERE account = ?').get(account) as UserRow | undefined;
  const expected = await hashPassword(password, row?.pwd_salt ?? 'askway-account-not-found');
  if (!row || !safeEqualHex(expected, row.pwd_hash)) {
    throw new AppError(ErrorCode.UNAUTHORIZED, '账号或口令错误');
  }
  requireActiveAccount(row.user_id);
  return { token: signToken(row.user_id), user: toPublicUser(row) };
}

/**
 * 校验 token 并返回用户 ID。
 * @param token JWT 字符串
 * @returns 用户 ID
 * @throws {AppError} token 无效/过期（1002）
 */
export function verifyToken(token: string): string {
  try {
    const payload = jwt.verify(token, appConfig.jwtSecret, { algorithms: ['HS256'] });
    if (typeof payload === 'string' || typeof payload.userId !== 'string') {
      throw new Error('payload 缺少 userId');
    }
    return payload.userId;
  } catch {
    throw new AppError(ErrorCode.UNAUTHORIZED, '会话无效或已过期');
  }
}

/**
 * 按用户 ID 查询公开用户信息。
 * @param userId 用户 ID
 * @returns 公开 User 或 null
 */
export function getUserById(userId: string): User | null {
  const db = getDb();
  const row = db.prepare('SELECT * FROM USER WHERE user_id = ?').get(userId) as UserRow | undefined;
  return row ? toPublicUser(row) : null;
}

/**
 * 归属校验：确认资源属于当前用户。
 * @param resourceUserId 资源的属主用户 ID
 * @param currentUserId 当前登录用户 ID
 * @throws {AppError} 越权访问（1003）
 */
export function ensureOwnership(resourceUserId: string, currentUserId: string): void {
  if (resourceUserId !== currentUserId) {
    throw new AppError(ErrorCode.FORBIDDEN, '无权访问该资源');
  }
}
