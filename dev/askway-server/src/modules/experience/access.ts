import { getDb } from '../../db/index.js';
import { AppError, ErrorCode } from '../../shared/errors.js';

export function accountAccess(userId: string): {role:'USER'|'ADMIN';restricted:boolean;restrictionReason:string} {
  const row=getDb().prepare('SELECT role,restricted,restriction_reason FROM ACCOUNT_ACCESS WHERE user_id=?').get(userId) as {role:'USER'|'ADMIN';restricted:number;restriction_reason:string}|undefined;
  return {role:row?.role??'USER',restricted:row?.restricted===1,restrictionReason:row?.restriction_reason??''};
}
export function requireActiveAccount(userId: string): void {
  if(!getDb().prepare('SELECT 1 FROM USER WHERE user_id=?').get(userId))throw new AppError(ErrorCode.UNAUTHORIZED,'账号不存在，请重新登录');
  if(accountAccess(userId).restricted)throw new AppError(ErrorCode.FORBIDDEN,'账号已被限制，请联系服务管理员');
}
export function assertAdmin(userId?: string): asserts userId is string {
  if(!userId)throw new AppError(ErrorCode.UNAUTHORIZED,'请先登录');
  requireActiveAccount(userId);
  if(accountAccess(userId).role!=='ADMIN')throw new AppError(ErrorCode.FORBIDDEN,'仅管理员可执行此操作');
}
