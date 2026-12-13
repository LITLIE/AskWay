import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Accordion, AccordionDetails, AccordionSummary, Alert, Avatar, Box, Button, Chip, Grid, MenuItem, Paper, Stack, TextField, Typography } from '@mui/material';
import ExpandMore from '@mui/icons-material/ExpandMore';
import { useAppContext } from '../../state/AppContext';
import { useProductPreferences } from '../../styles/ProductPreferences';
import { contentApi, type CommunityProfile, messageOf } from '../../api/content';
declare global {
    interface Window {
        askwayDesktop?: {
            info(): Promise<{
                version: string;
                serviceUrl: string | null;
                dataDirectory: string;
                desktop: true;
            }>;
            checkService(url: string): Promise<{
                ok: boolean;
                message: string;
                serviceUrl?: string;
                version?: string;
            }>;
            openConnectionSettings(): Promise<void>;
        };
    }
}
export default function MePage() { const app = useAppContext(), prefs = useProductPreferences(); const [profile, setProfile] = useState<CommunityProfile | null>(null), [desktop, setDesktop] = useState<{
    version: string;
    serviceUrl: string | null;
} | null>(null), [error, setError] = useState(''); useEffect(() => { let live = true; setProfile(null); if (app.user)
    contentApi.profile().then(v => { if (live)
        setProfile(v); }).catch(e => { if (live)
        setError(messageOf(e)); }); window.askwayDesktop?.info().then(v => { if (live)
    setDesktop(v); }).catch(() => { }); return () => { live = false; }; }, [app.token]); return <Stack spacing={3}><div className="page-header"><Box><Typography className="page-eyebrow">YOUR TRAVEL SPACE</Typography><Typography component="h1" variant="h3" className="section-title" sx={{ mt: 1 }}>我的旅行空间</Typography></Box><Chip label={'问途 ' + (desktop?.version ?? '0.5.0')}/></div>{error && <Alert onClose={() => setError('')}>{error}</Alert>}<Paper variant="outlined" sx={{ p: 3 }}><Stack direction="row" sx={{ gap: 2, flexWrap: 'wrap' }} alignItems="center"><Avatar sx={{ width: 60, height: 60, bgcolor: 'primary.main' }}>{app.user?.nickname.slice(0, 1) ?? '途'}</Avatar><Box sx={{ flexGrow: 1, minWidth: 160 }}><Typography variant="h5">{app.user?.nickname ?? '欢迎来到问途'}</Typography><Typography color="text.secondary">{app.user ? '把旅行的灵感、经历与行程放在一起。' : '登录后，在电脑与手机之间继续同一次旅行。'}</Typography></Box>{app.user ? <Button onClick={app.logout}>退出登录</Button> : <Button variant="contained" onClick={app.openAuth}>登录 / 注册</Button>}</Stack></Paper><Box><Grid container spacing={2}>{[['攻略收藏', '/discover?favorites=1', '留下想去的地方'], ['社区收藏', '/community?favorites=1', '重读喜欢的经验'], ['我的发布', '/community?mine=1', '查看内容与审核状态']].map(([title, to, description]) => <Grid item xs={12} md={4} key={to}><Paper variant="outlined" sx={{ p: 3, height: '100%' }}><Typography variant="h6">{title}</Typography><Typography color="text.secondary" sx={{ my: 1 }}>{description}</Typography>{app.user ? <Button component={Link} to={to!}>打开</Button> : <Button onClick={app.openAuth}>登录后查看</Button>}</Paper></Grid>)}</Grid></Box><Box><Grid container spacing={3}><Grid item xs={12} md={6}><Paper variant="outlined" sx={{ p: 3, height: '100%' }}><Typography variant="h6" sx={{ mb: 2 }}>显示偏好</Typography><Stack spacing={2}><TextField id="display-theme" select label="主题" value={prefs.appearance} onChange={e => prefs.setAppearance(e.target.value as typeof prefs.appearance)}><MenuItem value="system">跟随系统</MenuItem><MenuItem value="light">浅色</MenuItem><MenuItem value="dark">深色</MenuItem></TextField><TextField id="display-font-size" select label="字号" value={prefs.fontSize} onChange={e => prefs.setFontSize(e.target.value as typeof prefs.fontSize)}><MenuItem value="small">紧凑</MenuItem><MenuItem value="standard">标准</MenuItem><MenuItem value="large">大字</MenuItem></TextField><Typography variant="body2" color="text.secondary">偏好保存在这台设备，修改不会改变正在编辑的行程。</Typography></Stack></Paper></Grid><Grid item xs={12} md={6}><Paper variant="outlined" sx={{ p: 3, height: '100%' }}><Typography variant="h6" sx={{ mb: 2 }}>服务连接</Typography><Alert severity={app.backend === 'up' ? 'success' : 'warning'}>{app.backend === 'up' ? '已连接，可以浏览、规划和同步。' : '暂未连接。请确认服务电脑已启动，并与此设备处于同一局域网。'}</Alert><Typography sx={{ my: 2, overflowWrap: 'anywhere' }}>{desktop?.serviceUrl ?? '当前网页连接的问途服务'}</Typography><Stack direction="row" sx={{ gap: 1, flexWrap: 'wrap' }}><Button disabled={app.busy} onClick={() => void app.bootstrap()}>重新检查连接</Button>{window.askwayDesktop && <Button onClick={() => void window.askwayDesktop?.openConnectionSettings()}>配置局域网地址</Button>}</Stack><Accordion elevation={0} disableGutters sx={{ mt: 2 }}><AccordionSummary expandIcon={<ExpandMore />}>连接详情</AccordionSummary><AccordionDetails><Typography variant="body2">地图来源：{app.mapProvider}；条件理解：{app.modelAvailable ? '智能辅助' : '基础规则'}。</Typography><Typography variant="body2">服务关闭或离开局域网后，社区互动和跨端同步不可用。网页版通过当前站点连接；桌面版可设置服务地址。</Typography></AccordionDetails></Accordion></Paper></Grid></Grid></Box><Paper variant="outlined" sx={{ p: 3 }}><Typography variant="h6">在手机上继续旅行</Typography><Typography color="text.secondary" sx={{ mt: 1 }}>先在问途页保存行程，再让手机连接相同服务地址并登录相同账号，到“行程”打开。出发前在App下载离线资料；只有成功下载的行程和讲解可以离线使用。</Typography><Typography variant="body2" sx={{ mt: 2 }}>更新方式：由维护者提供新版安装包，核对版本后更新。服务电脑应先备份数据库与社区图片目录。</Typography></Paper>{profile?.role === 'ADMIN' && <Paper variant="outlined" sx={{ p: 3 }}><Typography variant="h6">内容管理</Typography><Typography color="text.secondary" sx={{ my: 1 }}>维护精选、审核社区内容、处理举报与账号限制。</Typography><Button variant="contained" component={Link} to="/admin">进入管理端</Button></Paper>}</Stack>; }
