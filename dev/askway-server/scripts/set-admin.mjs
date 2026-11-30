/** Service operator command. Run from askway-server after building; never creates a default account/password. */
import { getDb, closeDatabase } from '../dist/db/index.js';
const account=process.argv[2];
if(!account||process.argv.length!==3){console.error('用法：在askway-server目录执行 node scripts/set-admin.mjs <已有账号>');process.exitCode=1;}
else {
  try {
    const db=getDb();
    const user=db.prepare('SELECT user_id FROM USER WHERE account=?').get(account);
    if(!user)throw new Error('该账号不存在，请先在客户端注册后再授予管理员。');
    db.prepare(`INSERT INTO ACCOUNT_ACCESS VALUES(?,'ADMIN',0,'',?) ON CONFLICT(user_id) DO UPDATE SET role='ADMIN',restricted=0,restriction_reason='',updated_at=excluded.updated_at`).run(user.user_id,new Date().toISOString());
    console.log('已授予管理员权限。客户端刷新账号信息后可进入内容管理。');
  } catch(error){console.error(error instanceof Error?error.message:'操作失败');process.exitCode=1;}
  finally{closeDatabase();}
}
