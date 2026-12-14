import { unlinkSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { appConfig } from '../../config.js';
import { getDb } from '../../db/index.js';
import { AppError, ErrorCode } from '../../shared/errors.js';
import { logger } from '../../shared/logger.js';
import type { Row } from './service.js';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '../../..');

/** The database row is already committed as deleted before this best-effort cleanup runs. */
export function unlinkCommittedMediaFile(mediaId: string, path: string): void {
  try {
    unlinkSync(path);
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'ENOENT') return;
    logger.warn({ mediaId, error: error instanceof Error ? error.message : String(error) }, '社区图片文件清理失败，数据库记录已删除');
  }
}

/** Delete an owned upload only after the post/media relation update has committed. */
export function deleteUnreferencedMedia(userId: string, mediaId: string): boolean {
  const path = getDb().transaction(() => {
    const db = getDb();
    const row = db.prepare('SELECT * FROM COMMUNITY_MEDIA WHERE id=?').get(mediaId) as Row | undefined;
    if (!row) return null;
    if (row.user_id !== userId) throw new AppError(ErrorCode.FORBIDDEN, '只能删除自己上传的图片');
    if (db.prepare('SELECT 1 FROM COMMUNITY_POST_MEDIA WHERE media_id=?').get(mediaId)) return null;

    const folder = resolve(root, appConfig.mediaPath);
    const filePath = resolve(folder, row.filename);
    if (dirname(filePath) !== folder) throw new AppError(ErrorCode.VALIDATION_FAILED, '图片路径无效');
    db.prepare('DELETE FROM COMMUNITY_MEDIA WHERE id=?').run(mediaId);
    return filePath;
  }).immediate();
  if (!path) return false;
  unlinkCommittedMediaFile(mediaId, path);
  return true;
}
