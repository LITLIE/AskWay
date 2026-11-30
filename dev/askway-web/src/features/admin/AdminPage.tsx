import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { Alert, Box, Button, Chip, Dialog, DialogActions, DialogContent, DialogTitle, Divider, MenuItem, Paper, Stack, Tab, Tabs, TextField, Typography } from '@mui/material';
import { api } from '../../api/client';
import { contentApi, messageOf, statusLabel, type Article, type Comment, type CommunityProfile, type Post } from '../../api/content';
import { useAppContext } from '../../state/AppContext';
import ContentState from '../../components/ContentState';
import { EDITORIAL_STAY_MAX, parseEditorialStay, validEditorialStops } from '../discover/editorial-route';
import { ProtectedImage } from '../community/CommunityPage';
type Area = 'posts' | 'comments' | 'reports' | 'discover' | 'users';
type Report = {
    id: string;
    targetType: string;
    targetId: string;
    reason: string;
    status: string;
    resolution?: string;
    target?: {
        title?: string;
        body: string;
        status: string;
        postId?: string;
    };
};
type Account = {
    userId: string;
    account: string;
    nickname: string;
    role: string;
    restricted: boolean;
    restrictionReason: string;
};
type Item = Post | Comment | Article | Report | Account;
interface Editorial {
    title: string;
    summary: string;
    body: string;
    city: string;
    theme: string;
    coverKey: string;
    tags: string;
    sourceRefs: string;
    status: string;
    stops: {
        attractionId: string;
        stayMinutes: number;
    }[];
}
const newArticle = (): Editorial => ({ title: '', summary: '', body: '', city: '珠海', theme: '海湾初见', coverKey: 'bay', tags: '', sourceRefs: '', status: 'DRAFT', stops: [] });
export default function AdminPage() {
    const app = useAppContext();
    const [profile, setProfile] = useState<CommunityProfile | null>(null), [checking, setChecking] = useState(true), [accessError, setAccessError] = useState(''), [area, setArea] = useState<Area>('posts'), [status, setStatus] = useState('PENDING'), [keyword, setKeyword] = useState(''), [items, setItems] = useState<Item[]>([]), [overview, setOverview] = useState<Record<string, number>>({}), [loading, setLoading] = useState(false), [error, setError] = useState(''), [reload, setReload] = useState(0), [page, setPage] = useState(1), [total, setTotal] = useState(0), [working, setWorking] = useState(false), [target, setTarget] = useState<Item | null>(null), [action, setAction] = useState(''), [note, setNote] = useState(''), [editing, setEditing] = useState<Article | null>(null), [editor, setEditor] = useState(false), [form, setForm] = useState<Editorial>(newArticle);
    const lock = useRef(false), scope = useRef(app.token);
    scope.current = app.token;
    useEffect(() => { let live = true; setChecking(true); setProfile(null); setAccessError(''); setTarget(null); setEditor(false); if (!app.user) {
        setChecking(false);
        return;
    } contentApi.profile().then(v => { if (live)
        setProfile(v); }).catch(e => { if (live)
        setAccessError(messageOf(e)); }).finally(() => { if (live)
        setChecking(false); }); return () => { live = false; }; }, [app.token, app.user?.userId]);
    useEffect(() => { if (profile?.role !== 'ADMIN')
        return; let live = true; setLoading(true); setError(''); const q = new URLSearchParams({ page: String(page), pageSize: '20' }); if (status && area !== 'users' && area !== 'discover')
        q.set('status', status); if (keyword && area === 'users')
        q.set('keyword', keyword); Promise.all([api.get<{
            items: Item[];
            total: number;
        }>('/api/admin/' + area + '?' + q), api.get<Record<string, number>>('/api/admin/overview')]).then(([r, o]) => { if (live) {
        setItems(r.items);
        setTotal(r.total);
        setOverview(o);
    } }).catch(e => { if (live)
        setError(messageOf(e)); }).finally(() => { if (live)
        setLoading(false); }); return () => { live = false; }; }, [profile, area, status, keyword, page, reload, app.token]);
    const operate = async (fn: () => Promise<void>) => { if (lock.current)
        return; lock.current = true; setWorking(true); setError(''); try {
        await fn();
    }
    catch (e) {
        setError(messageOf(e));
    }
    finally {
        lock.current = false;
        setWorking(false);
    } };
    const startArticle = (a?: Article) => { setEditing(a ?? null); setForm(a ? { title: a.title, summary: a.summary, body: a.body, city: a.city, theme: a.theme, coverKey: a.coverKey, tags: a.tags.join('、'), sourceRefs: a.sourceRefs.map(s => s.label + ' | ' + s.url).join('\n'), status: a.status, stops: a.stops.map(s => ({ attractionId: s.attractionId, stayMinutes: s.stayMinutes })) } : newArticle()); setEditor(true); setError(''); };
    const saveArticle = () => void operate(async () => { if (!validEditorialStops(form.stops)) throw Error('请填写2–7个不同目录地点，停留为0–1440分钟整数。'); const sources = form.sourceRefs.split('\n').filter(s => s.trim()).map(s => { const at = s.indexOf('|'); if (at < 1)
        throw Error('来源格式应为“名称 | https://网址”，每行一条。'); const url = s.slice(at + 1).trim(); if (!/^https?:\/\//i.test(url))
        throw Error('来源网址须以http或https开头。'); return { label: s.slice(0, at).trim(), url }; }); const payload = { ...form, tags: form.tags.split(/[、,，]/).map(s => s.trim()).filter(Boolean), sourceRefs: sources }; const own = app.token; if (editing)
        await api.patch('/api/admin/discover/' + editing.id, { ...payload, expectedVersion: editing.version });
    else
        await api.post('/api/admin/discover', payload); if (scope.current === own) {
        setEditor(false);
        setReload(v => v + 1);
    } });
    const confirmAction = () => void operate(async () => { if (!target)
        return; const own = app.token; if (area === 'users') {
        const a = target as Account;
        await api.patch('/api/admin/users/' + a.userId, { restricted: !a.restricted, reason: note });
    }
    else if (area === 'reports')
        await api.patch('/api/admin/reports/' + (target as Report).id, { status: 'RESOLVED', resolution: note });
    else
        await api.patch('/api/admin/' + area + '/' + (target as Post).id, { status: action, note, expectedUpdatedAt: (target as Post | Comment).updatedAt }); if (scope.current === own) {
        setTarget(null);
        setReload(v => v + 1);
    } });
    if (checking)
        return <ContentState loading/>;
    if (profile?.role !== 'ADMIN')
        return <Stack spacing={2}><Typography variant="h4">内容管理</Typography><Alert severity="warning">{accessError || '此入口仅向管理员开放。'}</Alert><Button component={Link} to="/me">返回我的</Button>{!app.user && <Button onClick={app.openAuth}>登录</Button>}</Stack>;
    return <Stack spacing={3}><div className="page-header"><Box><Typography className="page-eyebrow">EDITORIAL DESK</Typography><Typography variant="h3" className="section-title" component="h1" sx={{ mt: 1 }}>内容管理</Typography></Box><Button component={Link} to="/me">返回我的</Button></div><Stack direction="row" sx={{ gap: 1, flexWrap: 'wrap' }}>{[['pendingPosts', '待审帖子'], ['pendingComments', '待审评论'], ['openReports', '待处理举报'], ['articles', '精选'], ['restrictedUsers', '限制账号']].map(([key, label]) => <Chip key={key} label={label + ' ' + (overview[key!] ?? 0)} variant="outlined"/>)}</Stack><Tabs value={area} onChange={(_, v: Area) => { setArea(v); setItems([]); setTotal(0); setStatus(v === 'reports' ? 'OPEN' : v === 'users' || v === 'discover' ? '' : 'PENDING'); setPage(1); setTarget(null); }} variant="scrollable" scrollButtons="auto" aria-label="管理分类">{[['posts', '帖子审核'], ['comments', '评论审核'], ['reports', '举报处置'], ['discover', '精选编辑'], ['users', '账号限制']].map(([value, label]) => <Tab key={value} value={value} label={label}/>)}</Tabs><Stack direction="row" sx={{ gap: 2, flexWrap: 'wrap' }}>{area === 'discover' ? <Button variant="contained" onClick={() => startArticle()}>新建精选</Button> : area === 'users' ? <TextField size="small" label="搜索账号或昵称" value={keyword} onChange={e => { setKeyword(e.target.value); setPage(1); }}/> : <TextField id="admin-select-1" select label="状态" size="small" value={status} onChange={e => { setStatus(e.target.value); setPage(1); }} sx={{ minWidth: 160 }}>{(area === 'reports' ? ['OPEN', 'RESOLVED'] : ['PENDING', 'PUBLISHED', 'REJECTED', 'HIDDEN']).map(s => <MenuItem key={s} value={s}>{s === 'OPEN' ? '待处理' : s === 'RESOLVED' ? '已处理' : statusLabel(s)}</MenuItem>)}</TextField>}<Button disabled={loading} onClick={() => setReload(v => v + 1)}>刷新</Button></Stack><ContentState loading={loading} error={!target && !editor ? error : ''} onRetry={() => setReload(v => v + 1)} empty={!loading && !error && !items.length ? '当前没有需要处理的内容' : undefined}/>{!loading && items.map(item => { if (area === 'discover') {
        const a = item as Article;
        return <Paper variant="outlined" key={a.id} sx={{ p: 3 }}><Stack direction="row" sx={{ justifyContent: 'space-between', gap: 2, flexWrap: 'wrap' }}><Box><Typography variant="h6">{a.title}</Typography><Typography color="text.secondary">{statusLabel(a.status)} · 版本 {a.version} · {a.theme}</Typography></Box><Button onClick={() => startArticle(a)}>编辑 / 发布 / 下架</Button></Stack></Paper>;
    } if (area === 'users') {
        const a = item as Account;
        return <Paper key={a.userId} variant="outlined" sx={{ p: 3 }}><Typography variant="h6">{a.nickname}</Typography><Typography color="text.secondary">{a.account} · {a.role} · {a.restricted ? '已限制' : '正常'}</Typography>{a.restrictionReason && <Typography>{a.restrictionReason}</Typography>}<Button disabled={a.role === 'ADMIN'} onClick={() => { setTarget(a); setNote(''); setAction(a.restricted ? '解除账号限制' : '限制账号'); }}>{a.restricted ? '解除限制' : '限制账号'}</Button></Paper>;
    } if (area === 'reports') {
        const r = item as Report;
        return <Paper key={r.id} variant="outlined" sx={{ p: 3 }}><Typography variant="h6">{r.targetType === 'POST' ? '帖子举报' : '评论举报'}</Typography><Typography className="reading-body">{r.reason}</Typography><Typography color="text.secondary">关联内容：{r.targetId}</Typography>{r.target && <Box sx={{ my: 2, p: 2, bgcolor: 'action.hover' }}><Typography variant="subtitle2">{r.target.title ?? '被举报评论'} · {statusLabel(r.target.status)}</Typography><Typography className="reading-body">{r.target.body}</Typography></Box>}{r.resolution && <Typography>处理：{r.resolution}</Typography>}<Button disabled={r.status === 'RESOLVED'} onClick={() => { setTarget(r); setNote(''); setAction('完成举报处置'); }}>填写处理结果</Button></Paper>;
    } const p = item as Post | Comment; return <Paper key={p.id} variant="outlined" sx={{ p: 3 }}><Stack spacing={2}><Typography variant="h6">{'title' in p ? p.title : '评论'}</Typography><Typography color="text.secondary">{p.author.nickname} · {statusLabel(p.status)}</Typography><Typography className="reading-body">{p.body}</Typography>{'media' in p && <div className="post-cover-grid">{p.media.map(m => <ProtectedImage key={m.id} media={m}/>)}</div>}{p.moderationNote && <Typography>审核记录：{p.moderationNote}</Typography>}<Stack direction="row" sx={{ gap: 1, flexWrap: 'wrap' }}>{['PUBLISHED', 'REJECTED', 'HIDDEN'].map(s => <Button key={s} disabled={s === p.status} color={s === 'PUBLISHED' ? 'primary' : 'warning'} onClick={() => { setTarget(p); setAction(s); setNote(''); }}>{s === 'PUBLISHED' ? '通过并发布' : s === 'REJECTED' ? '拒绝' : '下架'}</Button>)}</Stack></Stack></Paper>; })}{total > 20 && <Stack direction="row" spacing={2}><Button disabled={page === 1} onClick={() => setPage(p => p - 1)}>上一页</Button><Typography sx={{ alignSelf: 'center' }}>第 {page} 页</Typography><Button disabled={page * 20 >= total} onClick={() => setPage(p => p + 1)}>下一页</Button></Stack>}
    <Dialog open={!!target} onClose={() => { if (!working)
        setTarget(null); }} maxWidth="sm" fullWidth><DialogTitle>{area === 'users' || area === 'reports' ? action : '确认' + (action === 'PUBLISHED' ? '发布' : action === 'HIDDEN' ? '下架' : '拒绝')}</DialogTitle><DialogContent>{error && <Alert severity="error">{error}</Alert>}<Typography sx={{ mb: 2 }}>请填写必要的说明，操作会立即由服务端执行并保留处理记录。</Typography><TextField label="处理说明" value={note} onChange={e => setNote(e.target.value)} multiline minRows={3} fullWidth inputProps={{ maxLength: area === 'reports' ? 1000 : 500 }}/></DialogContent><DialogActions><Button disabled={working} onClick={() => setTarget(null)}>取消</Button><Button variant="contained" disabled={working || !note.trim()} onClick={confirmAction}>确认执行</Button></DialogActions></Dialog>
    <Dialog open={editor} onClose={() => { if (!working)
        setEditor(false); }} maxWidth="md" fullWidth><DialogTitle>{editing ? '编辑精选' : '创建精选'}</DialogTitle><DialogContent dividers><Stack spacing={2}>{error && <Alert severity="error">{error}</Alert>}<Alert severity="info">精选与推荐理由属于编辑内容。来源与停留建议须明确，现场事实继续标为未核验。</Alert>{(['title', 'summary', 'body', 'city', 'theme', 'tags'] as const).map(field => <TextField key={field} label={{ title: '标题', summary: '简介', body: '正文', city: '城市', theme: '主题', tags: '标签（用顿号分隔）' }[field]} value={form[field]} onChange={e => setForm(f => ({ ...f, [field]: e.target.value }))} multiline={field === 'body' || field === 'summary'} minRows={field === 'body' ? 8 : undefined}/>)}<TextField id="admin-select-2" select label="原创插画封面" value={form.coverKey} onChange={e => setForm(f => ({ ...f, coverKey: e.target.value }))}>{[['bay', '海湾'], ['island', '海岛'], ['city', '城市']].map(([v, l]) => <MenuItem key={v} value={v}>{l}</MenuItem>)}</TextField><TextField label="资料来源（每行：名称 | https://网址）" value={form.sourceRefs} onChange={e => setForm(f => ({ ...f, sourceRefs: e.target.value }))} multiline minRows={3}/><Divider /><Typography variant="h6">有序路线地点</Typography>{form.stops.map((s, i) => <Stack key={i} direction="row" sx={{ gap: 1, flexWrap: 'wrap' }}><TextField select label={'地点 ' + (i + 1)} value={s.attractionId} sx={{ flexGrow: 1, minWidth: 180 }} onChange={e => setForm(f => ({ ...f, stops: f.stops.map((v, j) => i === j ? { ...v, attractionId: e.target.value } : v) }))}>{app.attractions.map(a => <MenuItem key={a.attractionId} value={a.attractionId}>{a.name}</MenuItem>)}</TextField><TextField label="参考停留/分" type="number" sx={{ width: 120 }} value={Number.isNaN(s.stayMinutes) ? '' : s.stayMinutes} inputProps={{ min: 0, max: EDITORIAL_STAY_MAX, step: 1 }} onChange={e => setForm(f => ({ ...f, stops: f.stops.map((v, j) => i === j ? { ...v, stayMinutes: parseEditorialStay(e.target.value) } : v) }))}/><Button onClick={() => setForm(f => ({ ...f, stops: f.stops.filter((_, j) => i !== j) }))}>移除</Button></Stack>)}<Button disabled={form.stops.length >= 7 || !app.attractions.length} onClick={() => setForm(f => ({ ...f, stops: [...f.stops, { attractionId: app.attractions[0]!.attractionId, stayMinutes: 0 }] }))}>添加地点</Button><TextField id="admin-select-3" select label="保存状态" value={form.status} onChange={e => setForm(f => ({ ...f, status: e.target.value }))}>{['DRAFT', 'PUBLISHED', 'HIDDEN'].map(s => <MenuItem key={s} value={s}>{statusLabel(s)}</MenuItem>)}</TextField></Stack></DialogContent><DialogActions><Button disabled={working} onClick={() => setEditor(false)}>取消</Button><Button variant="contained" disabled={working || !form.title.trim() || !form.body.trim() || !validEditorialStops(form.stops)} onClick={saveArticle}>保存{form.status === 'PUBLISHED' ? '并发布' : ''}</Button></DialogActions></Dialog></Stack>;
}
