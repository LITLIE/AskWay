import { useEffect, useState } from 'react';
import { Alert, Box, Button, Chip, Dialog, DialogActions, DialogContent, DialogTitle, Skeleton, Stack, Typography } from '@mui/material';
import type { AlongRoutePoi, PoiCategory, RoutePoint, TravelMode, TripLeg } from '../../api/types';
import { navigationUrl } from './types';
import { POI_CATEGORIES, POI_LABELS, type AlongPoiState, type ForegroundPoiView } from './along-route-state';
const controls={minHeight:48,minWidth:48};
const reasonLabels:Record<string,string>={NO_GEOMETRY:'缺少真实路线',PARTIAL_GEOMETRY:'部分路段缺口',INVALID_GEOMETRY:'路线片段不可用',SAMPLE_LIMIT:'采样上限',REQUEST_LIMIT:'查询预算已用尽',RESULT_LIMIT:'结果数量上限',PAGE_LIMIT:'未继续分页',UNCONFIGURED:'地图服务未配置',LOCAL_MODE:'使用自有目录',NETWORK_ERROR:'网络失败',TIMEOUT:'部分查询超时',RATE_LIMITED:'服务限流',INVALID_KEY:'地图配置不可用',PARSE_FAILED:'数据暂不可用',CANCELLED:'查询已取消',CONTEXT_EXPIRED:'查询已过期',GEOMETRY_CHANGED:'路线已变化'};
export default function AlongRoutePoiPanel({state,view,categories,selectedId,onSelect,onCategories,onJoin,joinBlockedReason,onRetry,canRetry=false,origin,mode='WALK'}:{
  state:AlongPoiState;view:ForegroundPoiView;categories:PoiCategory[];selectedId:string|null;onSelect:(id:string)=>void;onCategories:(categories:PoiCategory[])=>void;
  onRetry?:()=>void;canRetry?:boolean;onJoin:(poi:AlongRoutePoi)=>void;joinBlockedReason:string|null;origin?:RoutePoint;mode?:TravelMode;
}) {
  const [detail,setDetail]=useState<AlongRoutePoi|null>(null);
  useEffect(()=>setDetail(null),[state.result?.contextId,state.result?.geometryRevision]);
  const result=state.result;
  const url=detail&&origin?navigationUrl({from:origin,to:{name:detail.name,coord:detail.coord},mode} as TripLeg):null;
  return <Box component="section" aria-label="沿途地点" data-testid="along-route-panel" sx={{mt:2,minWidth:0}}>
    <Typography variant="subtitle2">沿途地点{result?'（'+result.items.length+'）':''}</Typography>
    <Typography variant="body2">有限采样提供附近地点，未枚举全部商家；距路线直线距离不代表步行入口距离。</Typography>
    <Stack direction="row" sx={{gap:.5,flexWrap:'wrap',my:1}}>{POI_CATEGORIES.map(category=><Button key={category} sx={controls} data-testid={'poi-category-'+category} aria-pressed={categories.includes(category)} variant={categories.includes(category)?'contained':'outlined'} onClick={()=>onCategories(categories.includes(category)?categories.filter(c=>c!==category):[...categories,category])}>{POI_LABELS[category]}</Button>)}</Stack>
    {state.status==='LOADING'&&<Alert severity="info" role="status" data-testid="poi-loading">正在加载沿途地点，主路线可继续查看和保存。</Alert>}
    {state.status==='LOADING'&&!result?.items.length&&<Box aria-hidden="true"><Skeleton animation={false} height={32}/><Skeleton animation={false} height={24}/><Skeleton animation={false} height={24}/></Box>}
    {state.status==='UNAVAILABLE'&&<Alert severity="info" data-testid="poi-unavailable">{state.message||'沿途信息暂不可用，主路线仍可使用。'}</Alert>}
    {result&&<Alert severity={result.status==='PARTIAL'?'warning':'info'} data-testid="poi-coverage">
      {result.status==='PARTIAL'?'沿途信息部分覆盖，不完整。':result.status==='UNAVAILABLE'?'沿途信息暂不可用。':'按有限采样取得结果。'} 查询 {result.coverage.attemptedRequests}/6 · 已成功 {result.coverage.succeededRequests} · 缓存 {result.coverage.cacheHitSamples}。
      {result.coverage.reasons.map(reason=>reasonLabels[reason]??'覆盖受限').join('；')}{result.coverage.incompleteLegSeqs.length?'；未完整覆盖第 '+result.coverage.incompleteLegSeqs.join('、')+' 段。':''}
    </Alert>}
    {onRetry&&(state.status==='UNAVAILABLE'||state.status==='PARTIAL')&&<Button sx={controls} disabled={!canRetry} data-testid="poi-retry" onClick={onRetry}>使用剩余额度重试沿途查询</Button>}
    <Typography variant="body2" role="status" data-testid="poi-order-message" sx={{display:'block',my:1}}>{view.message}</Typography>
    <Stack spacing={1} data-testid="poi-list">{view.entries.filter(entry=>categories.includes(entry.poi.category)).map(({poi,aheadMeters,passed})=><Box key={poi.id} data-testid="poi-list-item" sx={{border:'1px solid',borderColor:selectedId===poi.id?'primary.main':'divider',borderRadius:1,p:1.25,minWidth:0}}>
      <Button sx={{...controls,textAlign:'left',justifyContent:'flex-start',width:'100%',overflowWrap:'anywhere'}} aria-pressed={selectedId===poi.id} data-testid="poi-select" onClick={()=>onSelect(poi.id)}>{poi.name}</Button>
      <Stack direction="row" sx={{gap:.5,flexWrap:'wrap'}}><Chip size="small" label={POI_LABELS[poi.category]}/><Chip size="small" variant="outlined" label={poi.source==='owned'?'自有景点库':'高德地点查询'}/></Stack>
      <Typography variant="body2">距路线直线距离约 {Math.round(poi.distanceToRouteMeters)} 米{poi.rating!==undefined?' · 评分 '+poi.rating:''}{passed?' · 已经过':aheadMeters!==undefined?' · 前方沿线约 '+Math.round(aheadMeters)+' 米':''}</Typography>
      {poi.name.trim().length>64&&<Typography variant="body2" color="warning.main">名称较长，请在路线点编辑器用短名确认后加入。</Typography>}
      {poi.summary&&<Typography variant="body2" sx={{overflowWrap:'anywhere'}}>{poi.summary}</Typography>}
      <Stack direction="row" sx={{gap:1,flexWrap:'wrap'}}><Button sx={controls} data-testid="poi-details" onClick={()=>{onSelect(poi.id);setDetail(poi);}}>查看详情</Button><Button sx={controls} data-testid="poi-join" disabled={!!joinBlockedReason||poi.name.trim().length>64} onClick={()=>onJoin(poi)}>加入行程</Button></Stack>
    </Box>)}</Stack>
    {result&&!view.entries.some(entry=>categories.includes(entry.poi.category))&&<Typography variant="body2">当前类别没有取得沿途地点；可切换类别查看已取得结果。</Typography>}
    {joinBlockedReason&&<Typography variant="body2">{joinBlockedReason}</Typography>}
    <Dialog open={!!detail} onClose={()=>setDetail(null)} fullWidth maxWidth="sm" aria-labelledby="poi-detail-title" data-testid="poi-detail-dialog">
      <DialogTitle id="poi-detail-title">{detail?.name}</DialogTitle><DialogContent dividers>{detail&&<Stack spacing={1}><Typography>{POI_LABELS[detail.category]} · {detail.source==='owned'?'自有景点库':'高德地点查询'}</Typography><Typography>距路线直线距离约 {Math.round(detail.distanceToRouteMeters)} 米；请核对实际入口和开放情况。</Typography>{detail.rating!==undefined&&<Typography>本次查询评分：{detail.rating}</Typography>}{detail.summary&&<Typography sx={{overflowWrap:'anywhere'}}>{detail.summary}</Typography>}{detail.name.trim().length>64&&<Typography color="warning.main">名称较长，请在路线点编辑器用短名确认后加入。</Typography>}<Typography variant="body2">加入行程会先打开草稿，确认插入位置、停留并应用后才更新条件。</Typography></Stack>}</DialogContent>
      <DialogActions sx={{flexWrap:'wrap'}}><Button sx={controls} onClick={()=>setDetail(null)}>关闭详情</Button>{url&&<Button sx={controls} href={url} target="_blank" rel="noopener noreferrer" data-testid="poi-navigate">导航到此处</Button>}<Button sx={controls} disabled={!!joinBlockedReason||!!detail&&detail.name.trim().length>64} onClick={()=>{if(detail){onJoin(detail);setDetail(null);}}}>加入行程</Button></DialogActions>
    </Dialog>
  </Box>;
}



