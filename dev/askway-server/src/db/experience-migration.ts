import type Database from 'better-sqlite3';

/** Additive tables preserve all legacy users, preferences and travel versions. */
export function migrateExperience(db: Database.Database): void {
  db.exec(`
    CREATE TABLE IF NOT EXISTS ACCOUNT_ACCESS (
      user_id TEXT PRIMARY KEY REFERENCES USER(user_id) ON DELETE CASCADE,
      role TEXT NOT NULL DEFAULT 'USER' CHECK(role IN ('USER','ADMIN')),
      restricted INTEGER NOT NULL DEFAULT 0 CHECK(restricted IN (0,1)),
      restriction_reason TEXT NOT NULL DEFAULT '', updated_at TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS DISCOVER_ARTICLE (
      id TEXT PRIMARY KEY,title TEXT NOT NULL,summary TEXT NOT NULL,body TEXT NOT NULL,
      city TEXT NOT NULL,theme TEXT NOT NULL,tags TEXT NOT NULL,cover_key TEXT NOT NULL,
      source_refs TEXT NOT NULL,stops TEXT NOT NULL,status TEXT NOT NULL CHECK(status IN ('DRAFT','PUBLISHED','HIDDEN')),
      version INTEGER NOT NULL DEFAULT 1,created_at TEXT NOT NULL,updated_at TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS CONTENT_FAVORITE (
      user_id TEXT NOT NULL REFERENCES USER(user_id) ON DELETE CASCADE,
      target_type TEXT NOT NULL CHECK(target_type IN ('ARTICLE','POST')),target_id TEXT NOT NULL,created_at TEXT NOT NULL,
      PRIMARY KEY(user_id,target_type,target_id)
    );
    CREATE TABLE IF NOT EXISTS COMMUNITY_POST (
      id TEXT PRIMARY KEY,user_id TEXT NOT NULL REFERENCES USER(user_id),type TEXT NOT NULL CHECK(type IN ('STORY','QUESTION')),
      title TEXT NOT NULL,body TEXT NOT NULL,topic TEXT NOT NULL,attraction_ids TEXT NOT NULL,
      status TEXT NOT NULL CHECK(status IN ('PENDING','PUBLISHED','REJECTED','HIDDEN','DELETED')),
      moderation_note TEXT NOT NULL DEFAULT '',client_request_id TEXT,created_at TEXT NOT NULL,updated_at TEXT NOT NULL,
      UNIQUE(user_id,client_request_id)
    );
    CREATE INDEX IF NOT EXISTS idx_community_post_status ON COMMUNITY_POST(status,created_at);
    CREATE INDEX IF NOT EXISTS idx_community_post_owner ON COMMUNITY_POST(user_id,created_at);
    CREATE INDEX IF NOT EXISTS idx_community_post_status_page ON COMMUNITY_POST(status,created_at DESC,id);
    CREATE INDEX IF NOT EXISTS idx_community_post_owner_page ON COMMUNITY_POST(user_id,created_at DESC,id);
    CREATE TABLE IF NOT EXISTS COMMUNITY_COMMENT (
      id TEXT PRIMARY KEY,post_id TEXT NOT NULL REFERENCES COMMUNITY_POST(id),user_id TEXT NOT NULL REFERENCES USER(user_id),
      parent_id TEXT REFERENCES COMMUNITY_COMMENT(id),body TEXT NOT NULL,
      status TEXT NOT NULL CHECK(status IN ('PENDING','PUBLISHED','REJECTED','HIDDEN','DELETED')),
      moderation_note TEXT NOT NULL DEFAULT '',created_at TEXT NOT NULL,updated_at TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_comment_post ON COMMUNITY_COMMENT(post_id,created_at);
    CREATE INDEX IF NOT EXISTS idx_comment_post_published ON COMMUNITY_COMMENT(post_id,status);
    CREATE TABLE IF NOT EXISTS COMMUNITY_LIKE (
      user_id TEXT NOT NULL REFERENCES USER(user_id),post_id TEXT NOT NULL REFERENCES COMMUNITY_POST(id),created_at TEXT NOT NULL,
      PRIMARY KEY(user_id,post_id)
    );
    CREATE TABLE IF NOT EXISTS COMMUNITY_MEDIA (
      id TEXT PRIMARY KEY,user_id TEXT NOT NULL REFERENCES USER(user_id),filename TEXT NOT NULL,
      mime_type TEXT NOT NULL,bytes INTEGER NOT NULL,created_at TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS COMMUNITY_POST_MEDIA (
      post_id TEXT NOT NULL REFERENCES COMMUNITY_POST(id),media_id TEXT NOT NULL REFERENCES COMMUNITY_MEDIA(id),seq INTEGER NOT NULL,
      PRIMARY KEY(post_id,media_id)
    );
    CREATE TABLE IF NOT EXISTS COMMUNITY_REPORT (
      id TEXT PRIMARY KEY,user_id TEXT NOT NULL REFERENCES USER(user_id),target_type TEXT NOT NULL CHECK(target_type IN ('POST','COMMENT')),
      target_id TEXT NOT NULL,reason TEXT NOT NULL,status TEXT NOT NULL DEFAULT 'OPEN' CHECK(status IN ('OPEN','RESOLVED')),
      resolution TEXT NOT NULL DEFAULT '',created_at TEXT NOT NULL,updated_at TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_report_status ON COMMUNITY_REPORT(status,created_at);
    CREATE TABLE IF NOT EXISTS CONTENT_AUDIT (
      id TEXT PRIMARY KEY,actor_id TEXT NOT NULL REFERENCES USER(user_id),action TEXT NOT NULL,target_id TEXT NOT NULL,
      detail TEXT NOT NULL,created_at TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS DISCOVER_APPLICATION (
      user_id TEXT NOT NULL REFERENCES USER(user_id),request_id TEXT NOT NULL,request_hash TEXT NOT NULL,
      result TEXT NOT NULL,created_at TEXT NOT NULL,PRIMARY KEY(user_id,request_id)
    );
  `);
  db.prepare('INSERT OR IGNORE INTO DATA_MIGRATION(migration_id,applied_at) VALUES(?,?)')
    .run('product-experience-2026-11-29-v1', new Date().toISOString());
  seedArticles(db);
}

const notice = '\n\n规划前请核对：本文是编辑路线灵感，停留时间是可修改的参考值。地点坐标沿用当前目录，尚未完成入口现场核验；开放、预约、票价、天气与步行条件请出发前向场馆或现场确认。应用后仍需核对个人日期、预算和人数，再生成路线。';
const articles = [
  {
    id:'zhuhai-bay-first', title:'海湾初见：把步子交给海风', summary:'从珠海渔女到香炉湾，再换一个视角看城市。适合第一次认识珠海、愿意慢慢走的你。',
    body:'先留一段不赶路的时间\n把珠海渔女、香炉湾沙滩和城市阳台放在同一份草稿里，可以从城市地标、海湾和观景空间三个角度认识这里。我们建议先看景，再决定拍照与休息的节奏。\n\n怎么游览\n在珠海渔女停留后，把香炉湾作为慢走的一段；如果想换一个视角，再将城市阳台留作收尾。这里的顺序只是编辑建议，你可以在预览中重排、删除地点或修改停留。\n\n留给现场的余地\n海边散步可提前准备饮水与防晒；遇到风雨、潮位变化或临时围挡，以现场标识为准。沙滩出现在路线里不代表允许下水。陪伴长者或儿童时，请把休息与折返时间单独留出来。'+notice,
    theme:'海湾初见',tags:['初次到访','看海','慢游'],coverKey:'bay',stops:[['ZS-001',20],['ZS-002',40],['ZS-003',30]],
    sourceRefs:[{label:'香洲区人民政府：珠海渔女',url:'https://www.zhxz.gov.cn/wlxz/tsjd/content/post_3590048.html'},{label:'香洲区人民政府：香炉湾沙滩',url:'https://www.zhxz.gov.cn/wlxz/tsjd/content/post_3590098.html'},{label:'珠海传媒集团：情侣路城市地标报道（地点背景）',url:'https://pub-zhtb.hizh.cn/a/202410/06/AP670259b1e4b01347065b1b06.html'},{label:'城市阳台项目设计介绍（建筑背景）',url:'https://www.credaward.com/project/284132/'}],
  },
  {
    id:'zhuhai-island-architecture',title:'海岛与建筑：走近日月贝',summary:'把野狸岛与珠海大剧院串成一次轻松观察，留意建筑轮廓与海岸的关系。',
    body:'沿着自己的节奏认识海岛\n这组灵感将野狸岛和珠海大剧院放在一起。香洲区政府的景点介绍将大剧院定位于野狸岛北部，并介绍了双贝壳造型。与其急着收集打卡点，不如先选一个你喜欢的观察角度。\n\n两种观看方式\n喜欢建筑，可以把时间留给大剧院外观；更想放松，可以延长野狸岛的停留。默认地点和时间仅作起点，请结合当天体力和天气修改。\n\n观演需要另行安排\n这份路线不包含演出票，不保证进入剧院内部，也不承诺亮灯时间。若计划观演，请另外查阅剧院的节目、购票及入场安排，再调整出发时间。'+notice,
    theme:'海岛与建筑',tags:['建筑','海岛','散步'],coverKey:'island',stops:[['ZS-005',60],['ZS-004',40]],
    sourceRefs:[{label:'香洲区人民政府：珠海大剧院景点介绍',url:'https://www.zhxz.gov.cn/wlxz/tsjd/content/post_3590056.html'}],
  },
  {
    id:'zhuhai-city-memory',title:'认识这座城：从展厅走向海边',summary:'以珠海博物馆、规划展览馆和海天公园为线索，给城市的过去与未来各留一点时间。',
    body:'先带一个问题走进展厅\n珠海博物馆的官方介绍列有珠海历史、传统艺文与民俗等基本陈列。可以从一个感兴趣的问题开始，再走进规划展览馆，看看城市发展的另一种表达。\n\n把室内与户外搭配起来\n这组灵感最后列入海天公园，作为离开展厅后的可选停留。你不必一天看完所有内容；删掉一个地点，或把参观拆成两次，都可以。\n\n出发前核对场馆安排\n请分别查阅两馆当日的开放、预约和临时展览公告。本文没有把历史公告中的时间或票价作为实时保证，也不把馆内参观与公园游览算作同一个预约。'+notice,
    theme:'认识这座城',tags:['展馆','文化','公园'],coverKey:'city',stops:[['ZS-011',60],['ZS-012',45],['ZS-008',40]],
    sourceRefs:[{label:'香洲区人民政府：海天公园',url:'https://www.zhxz.gov.cn/wlxz/tsjd/content/post_3590100.html'},{label:'珠海市人民政府：珠海博物馆简介',url:'https://www.zhuhai.gov.cn/xw/ztjj/zhszdlyxxgkzl/whjgxxgk/bwgwzgwgk/gk/content/post_3781339.html'},{label:'珠海规划展览馆：参观须知（出发前再核对）',url:'http://www.zhghzlg.com/show_list.php?id=11'}],
  },
];

/** Only seed complete directory-backed stories; never overwrite an editor's changes. */
export function seedArticles(db: Database.Database): void {
  const insert=db.prepare(`INSERT OR IGNORE INTO DISCOVER_ARTICLE
    (id,title,summary,body,city,theme,tags,cover_key,source_refs,stops,status,version,created_at,updated_at)
    VALUES(?,?,?,?,?,?,?,?,?,?,'PUBLISHED',1,?,?)`);
  for(const article of articles){
    if(!article.stops.every(([id])=>db.prepare('SELECT 1 FROM ATTRACTION WHERE attraction_id=?').get(id)))continue;
    const at='2026-11-29T00:00:00.000Z';
    insert.run(article.id,article.title,article.summary,article.body,'珠海',article.theme,JSON.stringify(article.tags),article.coverKey,
      JSON.stringify(article.sourceRefs),JSON.stringify(article.stops.map(([attractionId,stayMinutes])=>({attractionId,stayMinutes}))),at,at);
  }
}
