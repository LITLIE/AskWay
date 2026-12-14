import { useEffect, useRef, useState } from 'react';
import { useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import { Accordion, AccordionDetails, AccordionSummary, Alert, Box, Button, Card, Checkbox, Chip, Dialog, DialogActions, DialogContent, DialogTitle, Divider, FormControlLabel, Grid, MenuItem, Stack, TextField, Typography } from '@mui/material';
import Add from '@mui/icons-material/Add';
import FavoriteBorder from '@mui/icons-material/FavoriteBorder';
import BookmarkBorder from '@mui/icons-material/BookmarkBorder';
import ExpandMore from '@mui/icons-material/ExpandMore';
import { api, getToken } from '../../api/client';
import { contentApi, messageOf, statusLabel, type Comment, type Media, type Post } from '../../api/content';
import { useAppContext } from '../../state/AppContext';
import ContentState from '../../components/ContentState';
interface Draft {
    title: string;
    body: string;
    type: 'STORY' | 'QUESTION';
    topic: string;
    attractionIds: string[];
    mediaIds: string[];
    clientRequestId: string;
}
const fresh = (): Draft => ({ title: '', body: '', type: 'STORY', topic: '旅行交流', attractionIds: [], mediaIds: [], clientRequestId: crypto.randomUUID() });
export function ProtectedImage({ media }: {
    media: Media;
}) { const { token: sessionToken } = useAppContext(); const [url, setUrl] = useState(''), [failed, setFailed] = useState(false); useEffect(() => { const control = new AbortController(); let objectUrl = ''; setUrl(''); setFailed(false); const token = getToken(); fetch('/api/community/media/' + encodeURIComponent(media.id), { headers: token ? { Authorization: 'Bearer ' + token } : {}, signal: control.signal }).then(r => { if (!r.ok)
    throw Error(); return r.blob(); }).then(blob => { if (!control.signal.aborted) {
    objectUrl = URL.createObjectURL(blob);
    setUrl(objectUrl);
    } }).catch(() => { if (!control.signal.aborted)
    setFailed(true); }); return () => { control.abort(); if (objectUrl)
    URL.revokeObjectURL(objectUrl); }; }, [media.id, sessionToken]); return <Box sx={{ width: '100%', aspectRatio: '4 / 3', overflow: 'hidden', borderRadius: 1.5, bgcolor: 'action.hover', display: 'grid', placeItems: 'center' }}>{url ? <img src={url} alt="用户分享的旅行照片" loading="lazy" style={{ width: '100%', height: '100%', objectFit: 'cover' }}/> : <Typography variant="body2" color="text.secondary">{failed ? '图片暂不可用' : '图片加载中…'}</Typography>}</Box>; }
export default function CommunityPage() {
    const app = useAppContext(), navigate = useNavigate(), location = useLocation();
    const [params] = useSearchParams();
    const [keyword, setKeyword] = useState(''), [topic, setTopic] = useState(''), [type, setType] = useState(''), [unanswered, setUnanswered] = useState(false), [filter, setFilter] = useState(params.get('mine') === '1' ? 'mine' : params.get('favorites') === '1' ? 'favorites' : ''), [page, setPage] = useState(1);
    const [items, setItems] = useState<Post[]>([]), [total, setTotal] = useState(0), [loading, setLoading] = useState(true), [error, setError] = useState(''), [reload, setReload] = useState(0);
    const [selected, setSelected] = useState<Post | null>(null), [comments, setComments] = useState<Comment[]>([]), [commentsPage, setCommentsPage] = useState(1), [commentsTotal, setCommentsTotal] = useState(0), [commentsError, setCommentsError] = useState(''), [comment, setComment] = useState(''), [reply, setReply] = useState<Comment | null>(null), [editingComment, setEditingComment] = useState<Comment | null>(null);
    const [composer, setComposer] = useState(false), [draft, setDraft] = useState<Draft>(fresh), [editing, setEditing] = useState<string | null>(null), [preview, setPreview] = useState(false), [media, setMedia] = useState<Media[]>([]), [working, setWorking] = useState(false), [actionError, setActionError] = useState(''), [notice, setNotice] = useState(''), [confirm, setConfirm] = useState<{
        type: 'deletePost' | 'deleteComment' | 'reportPost' | 'reportComment' | 'discardDraft';
        id: string;
    } | null>(null), [reason, setReason] = useState('');
    const lock = useRef(false), scope = useRef(app.token);
    scope.current = app.token;
    const currentId = useRef<string | null>(null);
    currentId.current = selected?.id ?? null;
    const draftOwner = useRef<string | null>(null);
    const originalMediaIds = useRef<Set<string>>(new Set());
    const draftKey = 'askway.community.draft.' + (app.user?.userId ?? 'guest');
    useEffect(() => { setPage(1); }, [keyword, topic, type, unanswered, filter]);
    useEffect(() => { let active = true; setLoading(true); setError(''); const timer = setTimeout(() => contentApi.posts({ keyword, topic, type, unanswered: unanswered ? '1' : undefined, page: String(page), mine: filter === 'mine' ? '1' : undefined, favorites: filter === 'favorites' ? '1' : undefined }).then(r => { if (active) {
        setItems(r.items);
        setTotal(r.total);
    } }).catch(e => { if (active)
        setError(messageOf(e)); }).finally(() => { if (active)
        setLoading(false); }), 200); return () => { active = false; clearTimeout(timer); }; }, [keyword, topic, type, unanswered, filter, page, reload, app.token]);
    useEffect(() => { draftOwner.current = null; originalMediaIds.current = new Set(); setSelected(null); setComposer(false); setDraft(fresh()); setMedia([]); setComments([]); setComment(''); setReply(null); setConfirm(null); setActionError(''); setNotice(''); }, [app.token]);
    useEffect(() => { if (!composer || editing || !app.user || draftOwner.current !== app.user.userId)
        return; try {
        sessionStorage.setItem(draftKey, JSON.stringify({ draft, media }));
    }
    catch { } }, [draft, media, composer, editing, draftKey, app.user]);
    useEffect(() => { if (!selected) {
        setComments([]);
        return;
    } let active = true; setCommentsError(''); api.get<{
        items: Comment[];
        total: number;
    }>('/api/community/posts/' + selected.id + '/comments?pageSize=20&page=' + commentsPage).then(r => { if (active) {
        setComments(r.items);
        setCommentsTotal(r.total);
    } }).catch(e => { if (active)
        setCommentsError(messageOf(e)); }); return () => { active = false; }; }, [selected?.id, reload, app.token, commentsPage]);
    const act = async (fn: () => Promise<void>) => { if (lock.current)
        return; lock.current = true; setWorking(true); setActionError(''); try {
        await fn();
    }
    catch (e) {
        setActionError(messageOf(e));
    }
    finally {
        lock.current = false;
        setWorking(false);
    } };
    const requireLogin = () => { if (app.user)
        return true; app.openAuth(); return false; };
    const start = (post?: Post) => { if (!requireLogin())
        return; draftOwner.current = app.user!.userId; setPreview(false); setActionError(''); setEditing(post?.id ?? null); if (post) {
        originalMediaIds.current = new Set(post.media.map(item => item.id));
        setDraft({ title: post.title, body: post.body, type: post.type, topic: post.topic, attractionIds: [...post.attractionIds], mediaIds: post.media.map(m => m.id), clientRequestId: crypto.randomUUID() });
        setMedia(post.media);
    }
    else {
        originalMediaIds.current = new Set();
        let saved: null | {
            draft: Draft;
            media: Media[];
        } = null;
        try {
            saved = JSON.parse(sessionStorage.getItem(draftKey) ?? 'null');
        }
        catch { }
        ;
        setDraft(saved?.draft ?? fresh());
        setMedia(saved?.media ?? []);
    } setComposer(true); };
    useEffect(() => { if ((location.state?.shareDraft || location.state?.resumeDraft || location.state?.share === true) && app.user) {
        start();
        const shared=location.state?.shareDraft;
        if(shared){const ids=Array.isArray(shared.attractionIds)?shared.attractionIds.filter((id:unknown)=>typeof id==='string'&&app.attractions.some(a=>a.attractionId===id)).slice(0,7):[];setDraft({...fresh(),title:String(shared.title??'我的旅行地点分享').slice(0,120),body:String(shared.body??'').slice(0,8000),attractionIds:ids});setMedia([]);setPreview(true);}
        navigate('/community', { replace: true, state: null });
    } }, [location.state, app.user?.userId]);
    const open = async (post: Post) => { setSelected(post); setComments([]); setCommentsPage(1); setActionError(''); setComment(''); setReply(null); setEditingComment(null); };
    const upload = (files: FileList | null) => { if (!files?.length)
        return; void act(async () => { if (media.length + files.length > 6)
        throw Error('每篇最多6张图片。'); for (const file of Array.from(files)) {
        if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type) || file.size > 4 * 1024 * 1024)
            throw Error('请选择4MB以内的JPG、PNG或WebP图片。');
    } const own = app.token; for (const file of Array.from(files)) {
        const dataBase64 = await new Promise<string>((resolve, reject) => { const reader = new FileReader(); reader.onload = () => resolve(String(reader.result).split(',')[1]!); reader.onerror = () => reject(Error('读取图片失败')); reader.readAsDataURL(file); });
        if (scope.current !== own)
            return;
        const m = await api.post<Media>('/api/community/media', { filename: file.name, mimeType: file.type, dataBase64 });
        if (scope.current !== own)
            return;
        setMedia(old => [...old, m]);
        setDraft(old => ({ ...old, mediaIds: [...old.mediaIds, m.id] }));
    } }); };
    const removeMedia = (item: Media) => void act(async () => {
        const own = app.token;
        if (!originalMediaIds.current.has(item.id)) await api.del('/api/community/media/' + encodeURIComponent(item.id));
        if (scope.current !== own) return;
        setMedia(old => old.filter(value => value.id !== item.id));
        setDraft(old => ({ ...old, mediaIds: old.mediaIds.filter(id => id !== item.id) }));
    });
    const submit = () => void act(async () => { const own = app.token; const payload = { title: draft.title.trim(), body: draft.body.trim(), type: draft.type, topic: draft.topic.trim(), attractionIds: draft.attractionIds, mediaIds: draft.mediaIds }; const post = editing ? await api.patch<Post>('/api/community/posts/' + editing, payload) : await api.post<Post>('/api/community/posts', { ...payload, clientRequestId: draft.clientRequestId }); if (scope.current !== own)
        return; if (!editing)
        sessionStorage.removeItem(draftKey); setComposer(false); setSelected(post); setFilter('mine'); setReload(v => v + 1); setNotice('已提交审核。你可以在“我的发布”中查看状态；审核通过后公开。'); });
    const react = (kind: 'like' | 'favorite') => { if (!selected || !requireLogin())
        return; void act(async () => { const own = app.token, id = selected.id; const r = await api.put<Partial<Post>>('/api/community/posts/' + id + '/' + kind, { active: kind === 'like' ? !selected.liked : !selected.favorite }); if (scope.current === own && currentId.current === id) {
        setSelected(old => old ? { ...old, ...r } : old);
        setReload(v => v + 1);
    } }); };
    const sendComment = () => { if (!selected || !requireLogin())
        return; void act(async () => { const own = app.token, id = selected.id; if (editingComment)
        await api.patch('/api/community/comments/' + editingComment.id, { body: comment.trim() });
    else
        await api.post('/api/community/posts/' + id + '/comments', { body: comment.trim(), ...(reply ? { parentId: reply.id } : {}) }); if (scope.current !== own || currentId.current !== id)
        return; setComment(''); setReply(null); setEditingComment(null); setReload(v => v + 1); setNotice('评论已提交审核。'); }); };
    const finishConfirm = () => void act(async () => { if (!confirm)
        return; const own = app.token; if (confirm.type === 'discardDraft') {
        for (const item of media) {
            if (originalMediaIds.current.has(item.id)) continue;
            try {
                await api.del('/api/community/media/' + encodeURIComponent(item.id));
                if (scope.current !== own) return;
                setMedia(old => old.filter(value => value.id !== item.id));
                setDraft(old => ({ ...old, mediaIds: old.mediaIds.filter(id => id !== item.id) }));
            } catch (error) {
                if (scope.current !== own) return;
                throw Error(`${messageOf(error)} 尚未关联的图片已尽量清理；仍被帖子引用的图片会保留。`);
            }
            if (scope.current !== own) return;
        }
        if (scope.current !== own) return;
        sessionStorage.removeItem(draftKey);
        setComposer(false); setEditing(null); setPreview(false); setMedia([]); setDraft(fresh()); setConfirm(null);
        setNotice('草稿已放弃，未关联的图片已清理。');
        return;
    } else if (confirm.type === 'deletePost')
        await api.del('/api/community/posts/' + confirm.id);
    else if (confirm.type === 'deleteComment')
        await api.del('/api/community/comments/' + confirm.id);
    else
        await api.post('/api/community/reports', { targetType: confirm.type === 'reportPost' ? 'POST' : 'COMMENT', targetId: confirm.id, reason: reason.trim() }); if (scope.current !== own)
        return; if (confirm.type === 'deletePost')
        setSelected(null); setNotice(confirm.type.startsWith('report') ? '举报已交给管理员处理。' : '已删除。'); setConfirm(null); setReload(v => v + 1); });
    return <Stack spacing={3}><div className="page-header"><Box><Typography className="page-eyebrow">TRAVEL TOGETHER</Typography><Typography component="h1" variant="h3" className="section-title" sx={{ mt: 1 }}>一路见闻，一起分享。</Typography><Typography color="text.secondary" sx={{ mt: 1.5 }}>聊聊走过的地方，也问问下一段旅程。</Typography></Box><Button startIcon={<Add />} variant="contained" onClick={() => start()}>写游记 / 提问</Button></div>{notice && <Alert onClose={() => setNotice('')}>{notice}</Alert>}<Stack direction="row" sx={{ gap: 2, flexWrap: 'wrap', alignItems: 'center' }}><TextField label="搜索社区" value={keyword} onChange={e => setKeyword(e.target.value)} size="small" sx={{ flexGrow: 1, minWidth: { xs: '100%', sm: 200 } }}/><TextField id="community-select-1" select label="内容" value={type} onChange={e => setType(e.target.value)} size="small" sx={{ minWidth: 110 }}><MenuItem value="">全部</MenuItem><MenuItem value="STORY">游记</MenuItem><MenuItem value="QUESTION">问答</MenuItem></TextField><FormControlLabel control={<Checkbox checked={unanswered} onChange={(_, checked) => { setUnanswered(checked); if (checked) setType('QUESTION'); }} size="small"/>} label="暂无公开回复" sx={{ m: 0 }}/><TextField id="community-select-2" select label="范围" value={filter} onChange={e => { if (e.target.value && !requireLogin())
        return; setFilter(e.target.value); }} size="small" sx={{ minWidth: 130 }}><MenuItem value="">公开社区</MenuItem><MenuItem value="mine">我的发布</MenuItem><MenuItem value="favorites">我的收藏</MenuItem></TextField></Stack><Accordion elevation={0} disableGutters sx={{ bgcolor: 'transparent', border: 1, borderColor: 'divider', '&:before': { display: 'none' } }}><AccordionSummary expandIcon={<ExpandMore />}><Typography variant="body2" color="text.secondary">更多筛选</Typography></AccordionSummary><AccordionDetails><TextField label="主题关键词" value={topic} onChange={e => setTopic(e.target.value)} size="small" fullWidth/></AccordionDetails></Accordion><ContentState loading={loading} error={error} onRetry={() => setReload(v => v + 1)} empty={!loading && !error && !items.length ? '这里的故事，等你来写' : undefined}><Typography color="text.secondary" sx={{ mt: 1 }}>分享一段真实经历，或提出具体的出行问题。</Typography><Stack direction="row" sx={{ justifyContent: 'center', gap: 1, flexWrap: 'wrap', mt: 3 }}>{['海边怎么走', '带家人出游', '城市漫步'].map(t => <Button key={t} variant="outlined" onClick={() => { start(); setDraft(d => ({ ...d, topic: t, type: 'QUESTION' })); }}>{t}</Button>)}</Stack></ContentState>{!loading && !error && <Box><Grid container spacing={2}>{items.map(p => <Grid item xs={12} md={6} key={p.id}><Card variant="outlined" sx={{ p: 3, height: '100%' }}><Stack spacing={2}><Stack direction="row" sx={{ gap: 1, flexWrap: 'wrap' }}><Chip label={p.type === 'QUESTION' ? '出行问答' : '旅行游记'} size="small"/><Chip label={p.topic} size="small" variant="outlined"/>{p.status !== 'PUBLISHED' && <Chip label={statusLabel(p.status)} size="small" color="warning"/>}</Stack><Typography variant="h5" component="h2">{p.title}</Typography><Typography color="text.secondary" sx={{ whiteSpace: 'pre-wrap' }}>{p.body.slice(0, 150)}{p.body.length > 150 ? '…' : ''}</Typography>{!!p.attractionIds.length && <Stack direction="row" sx={{ gap: 0.75, flexWrap: 'wrap' }}>{p.attractionIds.slice(0, 2).map(id => <Chip key={id} label={app.attractionName(id)} variant="outlined" size="small"/>)}</Stack>}{!!p.media.length && <div className="post-cover-grid">{p.media.slice(0, 3).map(m => <ProtectedImage key={m.id} media={m}/>)}</div>}<Stack direction="row" justifyContent="space-between" alignItems="center"><Typography variant="body2" color="text.secondary">{p.author.nickname} · {p.likeCount} 赞 · {p.type === 'QUESTION' && p.commentCount === 0 ? '暂无回复' : `${p.commentCount} 回复`}</Typography><Button onClick={() => void open(p)}>阅读讨论</Button></Stack></Stack></Card></Grid>)}</Grid></Box>}{total > 20 && <Stack direction="row" spacing={2}><Button disabled={page === 1} onClick={() => setPage(v => v - 1)}>上一页</Button><Typography sx={{ alignSelf: 'center' }}>第 {page} 页</Typography><Button disabled={page * 20 >= total} onClick={() => setPage(v => v + 1)}>下一页</Button></Stack>}
    <Dialog open={!!selected && !composer} onClose={() => { if (!working)
        setSelected(null); }} maxWidth="md" fullWidth><DialogTitle>{selected?.title}</DialogTitle><DialogContent dividers>{selected && <Stack spacing={2.5}>{actionError && <Alert severity="error">{actionError}</Alert>}<Typography color="text.secondary">{selected.author.nickname} · {statusLabel(selected.status)}</Typography>{selected.moderationNote && <Alert severity="info">审核说明：{selected.moderationNote}</Alert>}<Typography className="reading-body">{selected.body}</Typography><div className="post-cover-grid">{selected.media.map(m => <ProtectedImage key={m.id} media={m}/>)}</div><Stack direction="row" sx={{ gap: 1, flexWrap: 'wrap' }}>{selected.attractionIds.map(id => <Chip key={id} label={app.attractionName(id)} variant="outlined" size="small"/>)}</Stack><Stack direction="row" sx={{ gap: 1, flexWrap: 'wrap' }}><Button disabled={working || selected.status !== 'PUBLISHED'} startIcon={<FavoriteBorder />} onClick={() => react('like')}>{selected.liked ? '已赞' : '点赞'} {selected.likeCount}</Button><Button disabled={working || selected.status !== 'PUBLISHED'} startIcon={<BookmarkBorder />} onClick={() => react('favorite')}>{selected.favorite ? '已收藏' : '收藏'}</Button>{selected.isMine ? <><Button onClick={() => start(selected)}>编辑</Button><Button color="error" onClick={() => setConfirm({ type: 'deletePost', id: selected.id })}>删除</Button></> : <Button onClick={() => { if (requireLogin()) {
        setReason('');
        setConfirm({ type: 'reportPost', id: selected.id });
    } }}>举报</Button>}</Stack><Divider /><Typography variant="h6">评论与回复</Typography>{commentsError && <Alert severity="warning" action={<Button onClick={() => setReload(v => v + 1)}>重试</Button>}>{commentsError}</Alert>}{!comments.length && !commentsError && <Typography color="text.secondary">还没有可见评论。</Typography>}{comments.map(c => <Box key={c.id} sx={{ p: 2, bgcolor: 'action.hover', borderRadius: 2, ml: c.parentId ? { xs: 1, sm: 3 } : 0 }}><Typography variant="subtitle2">{c.author.nickname}{c.parentId ? ' · 回复评论' : ''} {c.status !== 'PUBLISHED' ? ' · ' + statusLabel(c.status) : ''}</Typography><Typography className="reading-body">{c.body}</Typography><Stack direction="row" sx={{ gap: 1, flexWrap: 'wrap' }}><Button size="small" disabled={c.status !== 'PUBLISHED'} onClick={() => { if (requireLogin()) {
        setReply(c);
        setEditingComment(null);
        setComment('');
    } }}>回复</Button>{c.isMine ? <><Button size="small" onClick={() => { setEditingComment(c); setReply(null); setComment(c.body); }}>编辑</Button><Button size="small" color="error" onClick={() => setConfirm({ type: 'deleteComment', id: c.id })}>删除</Button></> : <Button size="small" onClick={() => { if (requireLogin()) {
        setReason('');
        setConfirm({ type: 'reportComment', id: c.id });
    } }}>举报</Button>}</Stack></Box>)}{commentsTotal > 20 && <Stack direction="row" spacing={1}><Button disabled={commentsPage === 1} onClick={() => setCommentsPage(p => p - 1)}>上一页评论</Button><Typography sx={{ alignSelf: 'center' }}>第 {commentsPage} 页</Typography><Button disabled={commentsPage * 20 >= commentsTotal} onClick={() => setCommentsPage(p => p + 1)}>下一页评论</Button></Stack>}{(reply || editingComment) && <Alert action={<Button color="inherit" size="small" onClick={() => { setReply(null); setEditingComment(null); setComment(''); }}>{editingComment ? '取消编辑' : '取消回复'}</Button>}>{editingComment ? '编辑评论' : '回复 ' + reply?.author.nickname}</Alert>}<TextField label={app.user ? '写下评论（审核后公开）' : '登录后参与讨论'} multiline minRows={2} value={comment} onChange={e => setComment(e.target.value)} inputProps={{ maxLength: 2000 }} disabled={working || selected.status !== 'PUBLISHED'}/><Button variant="contained" disabled={working || !comment.trim() || selected.status !== 'PUBLISHED'} onClick={sendComment}>提交评论</Button></Stack>}</DialogContent><DialogActions><Button onClick={() => setSelected(null)}>关闭</Button></DialogActions></Dialog>
    <Dialog open={composer} onClose={() => { if (!working) setConfirm({ type: 'discardDraft', id: 'draft' }); }} maxWidth="md" fullWidth><DialogTitle>{preview ? '发布前预览' : editing ? '编辑内容' : '写下你的旅行故事'}</DialogTitle><DialogContent dividers><Stack spacing={2.5}>{actionError && <Alert severity="error">{actionError}</Alert>}<Alert severity="info">公开内容只包含你在这里主动选择的地点、文字和图片。不要填写私人起终点、精确日期、同行资料、预算或轨迹；图片上传会移除位置等元数据。</Alert>{preview ? <div className="privacy-preview"><Typography variant="h5">{draft.title}</Typography><Typography color="text.secondary" sx={{ my: 2 }}>{draft.type === 'STORY' ? '游记' : '问答'} · {draft.topic}</Typography><Typography className="reading-body">{draft.body}</Typography><Stack direction="row" sx={{ gap: 1, flexWrap: 'wrap', my: 2 }}>{draft.attractionIds.map(id => <Chip key={id} label={app.attractionName(id)}/>)}</Stack><div className="post-cover-grid">{media.map(m => <ProtectedImage key={m.id} media={m}/>)}</div></div> : <><TextField label="标题" value={draft.title} onChange={e => setDraft(d => ({ ...d, title: e.target.value }))} inputProps={{ maxLength: 120 }}/><Stack direction="row" spacing={2}><TextField id="community-select-3" select label="内容类型" value={draft.type} onChange={e => setDraft(d => ({ ...d, type: e.target.value as Draft['type'] }))} sx={{ minWidth: 120 }}><MenuItem value="STORY">旅行游记</MenuItem><MenuItem value="QUESTION">出行问答</MenuItem></TextField><TextField label="主题" value={draft.topic} onChange={e => setDraft(d => ({ ...d, topic: e.target.value }))} inputProps={{ maxLength: 40 }} fullWidth/></Stack><TextField label="正文" multiline minRows={7} value={draft.body} onChange={e => setDraft(d => ({ ...d, body: e.target.value }))} inputProps={{ maxLength: 8000 }}/><Box><Typography variant="subtitle2">关联地点（可选，默认不公开任何行程地点）</Typography><Box sx={{ maxHeight: 220, overflow: 'auto' }}>{app.attractions.map(a => <FormControlLabel key={a.attractionId} label={a.name} control={<Checkbox checked={draft.attractionIds.includes(a.attractionId)} disabled={draft.attractionIds.length >= 7 && !draft.attractionIds.includes(a.attractionId)} onChange={(_, checked) => setDraft(d => ({ ...d, attractionIds: checked ? [...d.attractionIds, a.attractionId] : d.attractionIds.filter(id => id !== a.attractionId) }))}/>}/>)}</Box></Box><Button component="label" variant="outlined" disabled={working || media.length >= 6}>添加照片（{media.length}/6）<input hidden type="file" multiple accept="image/jpeg,image/png,image/webp" onChange={e => { upload(e.target.files); e.target.value = ''; }}/></Button><Typography variant="caption" color="text.secondary">每张不超过4MB，仅支持JPG、PNG、WebP。</Typography><div className="post-cover-grid">{media.map(m => <Box key={m.id}><ProtectedImage media={m}/><Button disabled={working} onClick={() => removeMedia(m)}>移除此图</Button></Box>)}</div></>}</Stack></DialogContent><DialogActions><Button disabled={working} onClick={() => preview ? setPreview(false) : setConfirm({ type: 'discardDraft', id: 'draft' })}>{preview ? '返回编辑' : '取消草稿'}</Button>{!editing && !preview && <Button disabled={working} onClick={() => { setComposer(false); setNotice('草稿已暂存，可稍后继续编辑。'); }}>暂存并关闭</Button>}{preview ? <Button variant="contained" disabled={working} onClick={submit}>{working ? '提交中…' : '确认提交审核'}</Button> : <Button variant="contained" disabled={working || !draft.title.trim() || !draft.body.trim() || !draft.topic.trim()} onClick={() => setPreview(true)}>预览公开内容</Button>}</DialogActions></Dialog>
    <Dialog open={!!confirm} onClose={() => { if (!working) setConfirm(null); }} maxWidth="sm" fullWidth><DialogTitle>{confirm?.type === 'discardDraft' ? '取消草稿' : confirm?.type.startsWith('report') ? '举报内容' : '确认删除'}</DialogTitle><DialogContent>{actionError && <Alert severity="error">{actionError}</Alert>}{confirm?.type === 'discardDraft' ? <Typography>取消后会删除尚未关联帖子的图片，已关联到其他帖子的图片会保留。</Typography> : confirm?.type.startsWith('report') ? <TextField autoFocus margin="dense" label="举报原因" fullWidth multiline minRows={3} value={reason} onChange={e => setReason(e.target.value)} inputProps={{ maxLength: 1000 }}/> : <Typography>删除后其他用户将无法查看这条内容。</Typography>}</DialogContent><DialogActions><Button disabled={working} onClick={() => setConfirm(null)}>返回</Button><Button color="error" disabled={working || (confirm?.type.startsWith('report') && reason.trim().length < 3)} onClick={finishConfirm}>{confirm?.type === 'discardDraft' ? '确认取消' : confirm?.type.startsWith('report') ? '确认举报' : '确认删除'}</Button></DialogActions></Dialog></Stack>;
}
