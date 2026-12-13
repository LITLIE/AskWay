import { useEffect, useRef, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { Alert, Box, Button, Card, Checkbox, Chip, Dialog, DialogActions, DialogContent, DialogTitle, Divider, FormControlLabel, Grid, IconButton, MenuItem, Stack, TextField, Typography } from '@mui/material';
import ArrowForward from '@mui/icons-material/ArrowForward';
import ArrowUpward from '@mui/icons-material/ArrowUpward';
import ArrowDownward from '@mui/icons-material/ArrowDownward';
import DeleteOutline from '@mui/icons-material/DeleteOutline';
import BookmarkBorder from '@mui/icons-material/BookmarkBorder';
import Bookmark from '@mui/icons-material/Bookmark';
import { contentApi, messageOf, type Article } from '../../api/content';
import { api } from '../../api/client';
import { useAppContext } from '../../state/AppContext';
import ContentState from '../../components/ContentState';
import AttractionDetails from './AttractionDetails';
import { EDITORIAL_STAY_MAX, parseEditorialStay, validEditorialStops } from './editorial-route';
export default function DiscoverPage() {
    const app = useAppContext();
    const navigate = useNavigate();
    const [params] = useSearchParams();
    const [keyword, setKeyword] = useState(''), [theme, setTheme] = useState(''), [favorites, setFavorites] = useState(params.get('favorites') === '1');
    const [items, setItems] = useState<Article[]>([]), [total, setTotal] = useState(0), [page, setPage] = useState(1), [loading, setLoading] = useState(true), [error, setError] = useState(''), [reload, setReload] = useState(0);
    const [article, setArticle] = useState<Article | null>(null), [preview, setPreview] = useState(false), [stops, setStops] = useState<{
        attractionId: string;
        stayMinutes: number;
    }[]>([]), [expected, setExpected] = useState<{
        prefId: string;
        updatedAt: string;
    } | null>(null), [accepted, setAccepted] = useState(false), [working, setWorking] = useState(false), [detailError, setDetailError] = useState('');
    const applyRequest = useRef('');
    const lock = useRef(false);
    const scope = useRef(app.token);
    scope.current = app.token;
    useEffect(() => { setPage(1); }, [keyword, theme, favorites]);
    useEffect(() => { let live = true; setLoading(true); setError(''); const timer = setTimeout(() => { contentApi.articles({ keyword, theme, favorites: favorites ? '1' : undefined, page: String(page) }).then(r => { if (live) {
        setItems(r.items);
        setTotal(r.total);
    } }).catch(e => { if (live)
        setError(messageOf(e)); }).finally(() => { if (live)
        setLoading(false); }); }, 220); return () => { live = false; clearTimeout(timer); }; }, [keyword, theme, favorites, page, reload, app.token]);
    useEffect(() => { setArticle(null); setPreview(false); setAccepted(false); setDetailError(''); }, [app.token]);
    const open = async (a: Article) => { setArticle(a); setPreview(false); setDetailError(''); };
    const favorite = async () => { if (!article)
        return; if (!app.user) {
        app.openAuth();
        return;
    } if (lock.current)
        return; lock.current = true; setWorking(true); const own = app.token; try {
        const r = await api.put<{
            favorite: boolean;
        }>('/api/discover/' + article.id + '/favorite', { active: !article.favorite });
        if (scope.current === own) {
            setArticle({ ...article, favorite: r.favorite });
            setReload(v => v + 1);
        }
    }
    catch (e) {
        setDetailError(messageOf(e));
    }
    finally {
        lock.current = false;
        setWorking(false);
    } };
    const beginPreview = () => { if (!app.user) {
        app.openAuth();
        return;
    } if (!app.condition) {
        setDetailError('出行草稿尚未加载，请到问途页重试读取。');
        return;
    } if (!article)
        return; setStops(article.stops.map(s => ({ attractionId: s.attractionId, stayMinutes: s.stayMinutes }))); setExpected({ prefId: app.condition.preference.prefId, updatedAt: app.condition.preference.updatedAt }); applyRequest.current = crypto.randomUUID(); setAccepted(false); setPreview(true); setDetailError(''); };
    const move = (i: number, d: number) => setStops(old => { const next = [...old]; [next[i], next[i + d]] = [next[i + d]!, next[i]!]; return next; });
    const apply = async () => { if (!article || !expected || !accepted || !validEditorialStops(stops) || lock.current)
        return; lock.current = true; setWorking(true); setDetailError(''); const own = app.token; try {
        if (await app.applyEditorial(article.id, expected, stops, applyRequest.current)) {
            if (scope.current === own) {
                setArticle(null);
                navigate('/plan');
            }
        }
        else if (scope.current === own)
            setDetailError('尚未完成应用。预览已保留，请查看提示；若草稿已变化，请返回攻略并重新预览。');
    }
    catch (e) {
        setDetailError(messageOf(e));
    }
    finally {
        lock.current = false;
        setWorking(false);
    } };
    const blocked = app.busy || app.sending || app.adoptionUncertain || app.undoUncertain || app.saveUncertain || !!app.adjustmentPreview || !!app.saveReview;
    return <Stack spacing={4}><section className="discovery-hero"><Box className="discovery-hero-copy"><Typography sx={{ fontSize: 12, letterSpacing: 3, color: '#e8c88c' }}>发现 · 珠海</Typography><Typography component="h1" className="section-title" sx={{ fontSize: { xs: 32, md: 44 }, mt: 2, mb: 2 }}>把向往的地方，<br />慢慢走成自己的路。</Typography><Typography sx={{ color: '#d3e2e6', maxWidth: 450, mb: 3 }}>从海边、岛屿与城市故事出发。先收藏一点灵感，再让问途和你一起安排。</Typography><Button variant="contained" color="secondary" endIcon={<ArrowForward />} onClick={() => navigate('/plan')}>开始规划我的旅行</Button></Box><img src="/editorial/bay.svg" alt="珠海海岸与灯塔的原创示意插画，非实景照片"/></section>
    <Box><div className="page-header"><Box><Typography className="page-eyebrow">CURATED IN ZHUHAI</Typography><Typography component="h2" variant="h4" className="section-title" sx={{ mt: 1 }}>从这里，认识这座城</Typography></Box><Typography color="text.secondary">编辑精选 · 路线灵感由你决定</Typography></div><Stack direction="row" sx={{ gap: 2, flexWrap: 'wrap', mb: 3 }}><TextField label="搜索攻略或地点" value={keyword} onChange={e => setKeyword(e.target.value)} size="small" sx={{ minWidth: 230, flexGrow: 1 }}/><TextField id="discover-select-1" select label="主题" value={theme} onChange={e => setTheme(e.target.value)} size="small" sx={{ minWidth: 150 }}><MenuItem value="">全部主题</MenuItem>{['海湾初见', '海岛与建筑', '认识这座城'].map(t => <MenuItem value={t} key={t}>{t}</MenuItem>)}</TextField><FormControlLabel control={<Checkbox checked={favorites} onChange={(_, v) => { if (v && !app.user) {
        app.openAuth();
        return;
    } setFavorites(v); }}/>} label="我的收藏"/></Stack><ContentState loading={loading} error={error} onRetry={() => setReload(v => v + 1)} empty={!loading && !error && !items.length ? '暂时没有匹配的攻略' : undefined}/>{!loading && !error && <Box><Grid container spacing={3}>{items.map(a => <Grid item xs={12} md={4} key={a.id}><Card elevation={0} className="editorial-card"><img className="cover-image" src={'/editorial/' + (['bay', 'island', 'city'].includes(a.coverKey) ? a.coverKey : 'bay') + '.svg'} alt={a.title + ' · 原创示意插画'}/><div className="editorial-body"><Stack direction="row" sx={{ gap: 1, flexWrap: 'wrap' }}><Chip size="small" label={a.theme}/><Chip size="small" variant="outlined" label={a.stops.length + '个地点'}/></Stack><Typography component="h3" variant="h5" className="section-title">{a.title}</Typography><Typography color="text.secondary" sx={{ flexGrow: 1 }}>{a.summary}</Typography><Button onClick={() => void open(a)} endIcon={<ArrowForward />} sx={{ justifyContent: 'space-between' }}>阅读攻略与路线灵感</Button></div></Card></Grid>)}</Grid></Box>}{total > 20 && <Stack direction="row" spacing={2} sx={{ mt: 3 }}><Button disabled={page === 1} onClick={() => setPage(p => p - 1)}>上一页</Button><Typography sx={{ alignSelf: 'center' }}>第 {page} 页</Typography><Button disabled={page * 20 >= total} onClick={() => setPage(p => p + 1)}>下一页</Button></Stack>}</Box>
    <Alert severity="info" variant="outlined">精选是编辑提供的旅行灵感。开放时间、收费、入口及参考停留仍需核验；应用后请结合自己的日期和预算生成路线。</Alert>
    <Dialog open={!!article} onClose={() => { if (!working)
        setArticle(null); }} maxWidth="md" fullWidth><DialogTitle>{preview ? '编辑路线灵感' : article?.title}</DialogTitle><DialogContent dividers>{article && <Stack spacing={3}>{detailError && <Alert severity="warning">{detailError}</Alert>}{preview ? <><Alert severity="info">将替换当前起点、途经点、终点和原有必去地点，切换为手动途经。保留日期、预算、人数、交通与不去地点；应用后需要重新核对和生成。</Alert>{(app.planDirty || !!app.itinerary) && <Alert severity="warning">当前存在路线方案。应用会使该方案需要重新生成；想保留它，请先取消预览，到问途页保存。</Alert>}{blocked && <Alert severity="warning">当前有处理中、待比较或结果不确定的操作。请先到问途页处理完成，再应用。</Alert>}{stops.map((s, i) => <div className="stop-editor-row" key={i}><TextField select label={i === 0 ? '起点' : i === stops.length - 1 ? '终点' : '途经地点 ' + i} value={s.attractionId} onChange={e => setStops(old => old.map((v, j) => j === i ? { ...v, attractionId: e.target.value } : v))}>{app.attractions.map(a => <MenuItem key={a.attractionId} value={a.attractionId}>{a.name}</MenuItem>)}</TextField><TextField type="number" label="参考停留/分" value={Number.isNaN(s.stayMinutes) ? '' : s.stayMinutes} inputProps={{ min: 0, max: EDITORIAL_STAY_MAX, step: 1 }} onChange={e => setStops(old => old.map((v, j) => j === i ? { ...v, stayMinutes: parseEditorialStay(e.target.value) } : v))}/><Stack className="stop-controls" direction="row"><IconButton aria-label={'上移地点 ' + (i + 1)} disabled={i === 0} onClick={() => move(i, -1)}><ArrowUpward /></IconButton><IconButton aria-label={'下移地点 ' + (i + 1)} disabled={i === stops.length - 1} onClick={() => move(i, 1)}><ArrowDownward /></IconButton><IconButton aria-label={'移除地点 ' + (i + 1)} disabled={stops.length <= 2} onClick={() => setStops(old => old.filter((_, j) => i !== j))}><DeleteOutline /></IconButton></Stack></div>)}<Button disabled={stops.length >= 7 || !app.attractions.length} onClick={() => setStops(old => [...old, { attractionId: app.attractions.find(a => !old.some(s => s.attractionId === a.attractionId))?.attractionId ?? app.attractions[0]!.attractionId, stayMinutes: 0 }])}>添加地点（最多7个）</Button><Typography color="text.secondary">0 分钟表示仅经过。所有参考停留均可修改、待核验；不会自动保证开放、门票或游览安排。</Typography><FormControlLabel control={<Checkbox checked={accepted} onChange={(_, v) => setAccepted(v)}/>} label="我已核对替换范围，同意应用到当前草稿"/></> : <><img className="cover-image" style={{ borderRadius: 12, height: 260 }} src={'/editorial/' + (['bay', 'city', 'island'].includes(article.coverKey) ? article.coverKey : 'bay') + '.svg'} alt="原创旅行示意插画"/><Stack direction="row" sx={{ gap: 1, flexWrap: 'wrap' }}>{article.tags.map(t => <Chip key={t} label={t} size="small"/>)}<Chip size="small" variant="outlined" label="现场事实待核验"/></Stack><Typography className="reading-body">{article.body}</Typography><Divider /><Typography variant="h6">这条灵感路线</Typography>{article.stops.map((s, i) => <Box key={i}><Typography>{i + 1}. {s.attraction.name}</Typography><Typography variant="body2" color="text.secondary">{s.attraction.safetyNote || '开放、收费与入口以现场为准'} · 参考停留 {s.stayMinutes} 分钟（可修改）</Typography><AttractionDetails attraction={s.attraction} /></Box>)}<Box><Typography variant="subtitle2">资料来源</Typography>{article.sourceRefs.map((s, i) => /^https?:\/\//i.test(s.url) && <Typography key={i} variant="body2"><a href={s.url} target="_blank" rel="noopener noreferrer">{s.label}</a></Typography>)}<Typography variant="caption" color="text.secondary">内容版本 {article.version} · 更新 {new Date(article.updatedAt).toLocaleDateString('zh-CN')} · 插画由问途原创</Typography></Box></>}</Stack>}</DialogContent><DialogActions>{preview ? <><Button disabled={working} onClick={() => { setPreview(false); setDetailError(''); }}>取消预览</Button><Button variant="contained" disabled={!accepted || working || blocked || !validEditorialStops(stops)} onClick={() => void apply()}>{working ? '正在应用…' : '明确应用到当前草稿'}</Button></> : <><Button onClick={() => setArticle(null)}>关闭</Button><Button disabled={working} startIcon={article?.favorite ? <Bookmark /> : <BookmarkBorder />} onClick={() => void favorite()}>{article?.favorite ? '已收藏' : '收藏'}</Button><Button variant="contained" onClick={beginPreview}>预览并编辑路线点</Button></>}</DialogActions></Dialog></Stack>;
}
