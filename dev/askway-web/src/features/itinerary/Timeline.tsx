import { useEffect, useRef } from 'react';
import { Box, Button, Chip, Divider, Stack, Tooltip, Typography } from '@mui/material';
import DirectionsWalkIcon from '@mui/icons-material/DirectionsWalk';
import DirectionsBikeIcon from '@mui/icons-material/DirectionsBike';
import DirectionsBusIcon from '@mui/icons-material/DirectionsBus';
import DirectionsCarIcon from '@mui/icons-material/DirectionsCar';
import LocalTaxiIcon from '@mui/icons-material/LocalTaxi';
import ArrowUpwardIcon from '@mui/icons-material/ArrowUpward';
import TurnLeftIcon from '@mui/icons-material/TurnLeft';
import TurnRightIcon from '@mui/icons-material/TurnRight';
import TurnSlightLeftIcon from '@mui/icons-material/TurnSlightLeft';
import TurnSlightRightIcon from '@mui/icons-material/TurnSlightRight';
import UTurnLeftIcon from '@mui/icons-material/UTurnLeft';
import CallMergeIcon from '@mui/icons-material/CallMerge';
import CallSplitIcon from '@mui/icons-material/CallSplit';
import FlagIcon from '@mui/icons-material/Flag';
import LoopIcon from '@mui/icons-material/Loop';
import HelpOutlineIcon from '@mui/icons-material/HelpOutline';
import OpenInNewIcon from '@mui/icons-material/OpenInNew';
import StarBorderIcon from '@mui/icons-material/StarBorder';
import RemoveCircleOutlineIcon from '@mui/icons-material/RemoveCircleOutline';
import SwapHorizIcon from '@mui/icons-material/SwapHoriz';
import { formatClock, formatMeters, formatMoney, formatSeconds } from '../../utils/format';
import { TRAVEL_MODE_LABELS } from '../../utils/labels';
import { navigationUrl, routeGeometryQuality, routeQualityLabel } from '../map/types';
import type { HoveredRouteStep } from '../map/types';
import type { JourneyView, Maneuver, PlannedActivity, RouteFare, RouteSelection, RouteStop, TravelMode, TripActivityView, TripLeg } from '../../api/types';

interface TimelineProps extends JourneyView {
  activities: (PlannedActivity | TripActivityView)[];
  onRemove?: (attractionId: string, name: string) => void;
  onMakeMust?: (attractionId: string, name: string) => void;
  onReplace?: (attractionId: string, name: string) => void;
  actionable?: boolean;
  historical?: boolean;
  selectionOnly?: boolean;
  selectedId?: string | null;
  onSelect?: (id: string) => void;
  mustVisit?: string[];
  hoveredStep?: HoveredRouteStep | null;
  onStepHover?: (step: HoveredRouteStep | null) => void;
  onRouteSelection?: (selection: RouteSelection) => void;
}

function modeIcon(mode: TravelMode) {
  if (mode === 'WALK') return <DirectionsWalkIcon fontSize="small" />;
  if (mode === 'BIKE') return <DirectionsBikeIcon fontSize="small" />;
  if (mode === 'DRIVE') return <DirectionsCarIcon fontSize="small" />;
  if (mode === 'TAXI') return <LocalTaxiIcon fontSize="small" />;
  return <DirectionsBusIcon fontSize="small" />;
}

function maneuverIcon(maneuver: Maneuver = 'UNKNOWN') {
  const icons = {STRAIGHT:ArrowUpwardIcon,LEFT:TurnLeftIcon,RIGHT:TurnRightIcon,KEEP_LEFT:TurnSlightLeftIcon,KEEP_RIGHT:TurnSlightRightIcon,UTURN:UTurnLeftIcon,MERGE:CallMergeIcon,ENTER_MAIN_ROAD:CallMergeIcon,ENTER_SIDE_ROAD:CallSplitIcon,ROUNDABOUT:LoopIcon,ARRIVE:FlagIcon,UNKNOWN:HelpOutlineIcon};
  const Icon = icons[maneuver] ?? HelpOutlineIcon;
  return <Icon fontSize="small" />;
}

function fareLabel(fare?: RouteFare, mode?: TravelMode): string {
  if (mode === 'DRIVE') return '油费与停车费待核实';
  if (!fare || fare.state === 'UNKNOWN' || fare.amount == null || !Number.isFinite(fare.amount)) return '交通费用待核实';
  return `${formatMoney(fare.amount)} / ${fare.scope === 'PER_PERSON' ? '人' : mode === 'TAXI' ? '车' : '全组'}${fare.source === 'estimate' ? '（估计）' : ''}`;
}

export function LegRow({ leg, activity, timeZone, historical, hoveredStep, onStepHover, onRouteSelection }: { leg?: TripLeg; activity?: PlannedActivity | TripActivityView; timeZone?: 'Asia/Shanghai'; historical: boolean; hoveredStep?: HoveredRouteStep | null; onStepHover?: (step:HoveredRouteStep|null)=>void; onRouteSelection?: (selection:RouteSelection)=>void }) {
  const mode = leg?.mode ?? activity?.legMode;
  if (!mode) return null;
  const source = leg?.source ?? (historical ? undefined : activity?.legSource);
  const seconds = leg?.seconds ?? activity?.legRouteTime;
  const meters = leg?.meters ?? (historical ? undefined : activity?.legMeters);
  const url = leg ? navigationUrl(leg) : null;
  return (
    <Box sx={{ pl: { xs: 0, sm: 4.5 }, py: 1 }}>
      <Stack direction="row" sx={{ alignItems: 'center', flexWrap: 'wrap', gap: 0.75 }}>
        {modeIcon(mode)}
        <Typography variant="body2">{TRAVEL_MODE_LABELS[mode]} · {seconds == null ? '耗时未记录' : formatSeconds(seconds)}{meters != null ? ` · ${formatMeters(meters)}` : ''}</Typography>
        <Chip size="small" variant="outlined" color={source === 'estimate' ? 'warning' : 'default'} label={source === 'amap' ? '地图查询' : source === 'estimate' ? '估算' : '历史来源未记录'} />
        {leg && <Typography variant="body2" color="text.secondary">{formatClock(leg.plannedDepart, timeZone)} → {formatClock(leg.plannedArrive, timeZone)}</Typography>}
        {url && <Button component="a" href={url} target="_blank" rel="noopener noreferrer" size="small" endIcon={<OpenInNewIcon fontSize="inherit" />} aria-label={`查询从${leg!.from.name}到${leg!.to.name}的${TRAVEL_MODE_LABELS[mode]}导航`}>本段导航</Button>}
      </Stack>
      {leg && !leg.noMovement && <Typography variant="body2" sx={{ mt:0.5 }}>剩余 {(leg.meters / 1000).toFixed(1)} 公里 · 约 {Math.ceil(leg.seconds / 60)} 分钟</Typography>}
      {leg && <Typography variant="body2" color={routeGeometryQuality(leg) === 'FULL' ? 'text.secondary' : 'warning.dark'} sx={{ display:'block',mt:0.5 }}>{routeQualityLabel({legSource:leg.source,geometryQuality:routeGeometryQuality(leg),degradationReason:leg.degradationReason,noMovement:leg.noMovement})}</Typography>}
      {leg?.mode === 'BUS' && <Typography variant="body2" color="text.secondary" sx={{ display: 'block', mt: 0.5 }}>换乘步行 {leg.walkingMeters == null ? '待查询' : formatMeters(leg.walkingMeters)} · {fareLabel(leg.fare,leg.mode)}</Typography>}
      {(leg?.mode === 'DRIVE' || leg?.mode === 'TAXI') && <Typography variant="body2" color="text.secondary" sx={{ display:'block',mt:0.5 }}>{fareLabel(leg.fare,leg.mode)}{leg.mode === 'TAXI' ? ' · 请核对乘车人数与行李' : ''}</Typography>}
      {Boolean(leg?.alternatives?.length) && <Stack direction="row" sx={{flexWrap:'wrap',gap:0.75,mt:1}} aria-label={`第${leg!.seq}段候选路线`}>
        {leg!.alternatives!.map(alternative => <Button key={alternative.routeId} size="small" data-route-id={alternative.routeId} variant={leg!.routeId === alternative.routeId ? 'contained' : 'outlined'} disabled={!onRouteSelection || leg!.routeId === alternative.routeId} aria-pressed={leg!.routeId === alternative.routeId} onClick={()=>onRouteSelection?.({legSeq:leg!.seq,routeId:alternative.routeId})}>
          {alternative.label} · {formatSeconds(alternative.seconds)} · {formatMeters(alternative.meters)} · {fareLabel(alternative.fare,alternative.mode)}{alternative.roadSummary ? ` · ${alternative.roadSummary}` : ''}
        </Button>)}
      </Stack>}
      {leg && !leg.alternatives?.length && <Typography variant="body2" color="text.secondary" sx={{display:'block',mt:0.5}}>当前接口未提供其他候选方案</Typography>}
      {leg?.queriedAt && <Typography variant="body2" color="text.secondary">查询于 {new Date(leg.queriedAt).toLocaleString('zh-CN', { timeZone: 'Asia/Shanghai' })}（北京时间）</Typography>}
      {(Boolean(leg?.transitLines?.length) || Boolean(leg?.steps?.length)) && <Box component="details" sx={{ mt: 0.5 }}><Box component="summary" tabIndex={0} sx={{ cursor: 'pointer', fontSize: 13 }}>查看本段走法{leg?.transitLines?.length ? ` · ${leg.transitLines.map(line => line.name).join(' → ')}` : ''}</Box>
        {leg?.transitLines?.map((line, i) => <Typography key={`line-${i}`} variant="body2" sx={{ mt: 0.75 }}>{line.name}：{line.departureStop} 上车 → {line.arrivalStop} 下车 · 途经 {line.viaStops} 站</Typography>)}
        {leg?.steps?.map((step, i) => <Box key={`step-${i}`} data-step-index={i} data-maneuver={step.maneuver ?? 'UNKNOWN'} tabIndex={0} onMouseEnter={()=>onStepHover?.({legSeq:leg.seq,stepIndex:i})} onMouseLeave={()=>onStepHover?.(null)} onFocus={()=>onStepHover?.({legSeq:leg.seq,stepIndex:i})} onBlur={()=>onStepHover?.(null)} sx={{display:'flex',gap:1,p:0.75,mt:0.5,borderRadius:1,bgcolor:hoveredStep?.legSeq===leg.seq&&hoveredStep.stepIndex===i?'action.selected':undefined}}>
          {maneuverIcon(step.maneuver)}
          <Box><Typography variant="body2">{i + 1}. {step.instruction || '接口未返回文字指令'}</Typography><Typography variant="body2" color="text.secondary">{step.roadName || step.road || '道路名未返回'} · {formatMeters(step.distanceMeters)} · {formatSeconds(step.durationSeconds)}</Typography></Box>
        </Box>)}
      </Box>}
      {leg?.warnings?.map((warning, index) => <Typography key={index} variant="body2" color="warning.dark" sx={{ display: 'block', mt: 0.5 }}>{warning}</Typography>)}
    </Box>
  );
}

export default function Timeline({ activities, origin, destination, legs, routeStops, stayEvents, routeComplete, timeZone, onRemove, onMakeMust, onReplace, actionable = false, historical = false, selectionOnly = false, selectedId, onSelect, mustVisit = [], hoveredStep,onStepHover,onRouteSelection }: TimelineProps) {
  const selectedRow = useRef<HTMLDivElement | null>(null);
  useEffect(() => { selectedRow.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' }); }, [selectedId]);
  const renderActivity = (activity: PlannedActivity | TripActivityView, index: number, incoming?: TripLeg, includeIncoming = true) => {
        const unknownFee = activity.feeState !== 'KNOWN';
        return (
          <Box key={activity.attractionId + activity.seq} ref={selectedId === activity.attractionId ? selectedRow : undefined} data-selected={selectedId === activity.attractionId ? 'true' : 'false'} sx={{ borderRadius: 2, bgcolor: selectedId === activity.attractionId ? 'primary.50' : undefined, outline: selectedId === activity.attractionId ? '2px solid #0b6e99' : undefined, px: 1, mt: 0.75 }}>
            {!selectionOnly && includeIncoming && <LegRow leg={incoming} activity={activity} timeZone={timeZone} historical={historical} hoveredStep={hoveredStep} onStepHover={onStepHover} onRouteSelection={actionable ? onRouteSelection : undefined} />}
            <Box sx={{ display: 'flex', gap: 1.5, pt: selectionOnly ? 1 : 0 }}>
              <Box sx={{ width: 30, flexShrink: 0 }}><Box sx={{ width: 26, height: 26, borderRadius: '50%', bgcolor: 'primary.main', color: '#fff', textAlign: 'center', lineHeight: '26px', fontWeight: 700 }}>{activity.seq}</Box></Box>
              <Box sx={{ flexGrow: 1, minWidth: 0, pb: 1.5 }}>
                <Stack direction="row" sx={{ alignItems: 'center', flexWrap: 'wrap', gap: 0.75 }}>
                  {onSelect ? <Button size="small" sx={{ fontWeight: 700, p: 0, justifyContent: 'flex-start' }} aria-pressed={selectedId === activity.attractionId} onClick={() => onSelect(activity.attractionId)}>{activity.attractionName}</Button> : <Typography variant="subtitle2" sx={{ fontWeight: 600 }}>{activity.attractionName}</Typography>}
                  {mustVisit.includes(activity.attractionId) && <Chip size="small" color="primary" label="必去 · 已锁定" />}
                  {!selectionOnly && <Typography variant="body2" color="text.secondary">{formatClock(activity.plannedArrive, timeZone)} – {formatClock(activity.plannedLeave, timeZone)}</Typography>}
                  <Chip size="small" variant="outlined" label={`停留 ${activity.stayDurationMin} 分`} />
                  <Chip size="small" variant="outlined" color={unknownFee ? 'warning' : 'default'} label={unknownFee ? activity.estFee > 0 ? `门票估计 ${formatMoney(activity.estFee)} · 待核实` : '门票费用待核实' : `门票 ${formatMoney(activity.estFee)}`} />
                  {Boolean(activity.waitMinutes) && <Chip size="small" color="warning" variant="outlined" label={`等待开放 ${activity.waitMinutes} 分`} />}
                </Stack>
                <Typography variant="body2" color="text.secondary" sx={{ display: 'block', mt: 0.5 }}>入选理由：{activity.reason}</Typography>
                {(activity.notices ?? []).map((notice, n) => <Typography key={n} variant="body2" color="warning.dark" sx={{ display: 'block', mt: 0.5 }}>待留意 · {notice}</Typography>)}
                {actionable && <Stack direction="row" sx={{ flexWrap: 'wrap', gap: 0.5, mt: 0.5 }}>
                  {onMakeMust && !mustVisit.includes(activity.attractionId) && <Tooltip title="加入必去清单"><Button size="small" startIcon={<StarBorderIcon />} onClick={() => onMakeMust(activity.attractionId, activity.attractionName)}>设为必去</Button></Tooltip>}
                  {onReplace && <Button size="small" startIcon={<SwapHorizIcon />} onClick={() => onReplace(activity.attractionId, activity.attractionName)}>换一个景点</Button>}
                  {onRemove && <Tooltip title="移出并加入不去清单，重新计算行程"><Button size="small" color="warning" startIcon={<RemoveCircleOutlineIcon />} onClick={() => onRemove(activity.attractionId, activity.attractionName)}>移出</Button></Tooltip>}
                </Stack>}
              </Box>
            </Box>
            {index < activities.length - 1 && <Divider sx={{ ml: 4.5 }} />}
          </Box>
        );
  };
  if (routeStops?.length) {
    const renderStop = (stop: RouteStop) => {
      const stay = stayEvents?.find(event => event.stopId === stop.stopId);
      const source = { LIBRARY: '自有景点库', USER_TEXT: '手动填写', POI_SEARCH: '用户搜索选定', MAP_PICK: '用户地图选定', MY_LOCATION: '用户位置选定' }[stop.source];
      return <Box key={stop.stopId} data-stop-id={stop.stopId} data-stop-role={stop.role} ref={selectedId === stop.stopId ? selectedRow : undefined} sx={{ p: 1.25, mt: 0.75, bgcolor: 'grey.100', borderRadius: 1, outline: selectedId === stop.stopId ? '2px solid #0b6e99' : undefined }}>
        <Typography variant="subtitle2">{stop.role === 'ORIGIN' ? '起点' : stop.role === 'DESTINATION' ? '终点' : '途经点'} · {onSelect ? <Button size="small" aria-pressed={selectedId === stop.stopId} onClick={() => onSelect(stop.stopId)}>{stop.name}</Button> : stop.name}</Typography>
        <Typography variant="body2">{(stop.stayMinutes ?? 0) > 0 ? `用户停留 ${stop.stayMinutes} 分钟${stay && stay.stayMinutes !== stop.stayMinutes ? `（库内游览已计入部分，额外 ${stay.stayMinutes} 分钟）` : ''}` : '仅经过 · 不安排游览、收费或讲解'}</Typography>
        {!selectionOnly && stay?.plannedArrive && <Typography variant="body2">{formatClock(stay.plannedArrive, timeZone)} – {formatClock(stay.plannedLeave, timeZone)}</Typography>}
        <Typography variant="body2" color="text.secondary" sx={{ display: 'block' }}>{source} · GCJ02 {stop.coord.lat}, {stop.coord.lng}{stop.source !== 'LIBRARY' ? ' · 未核验 · 该地点由你选定，位置可能变化' : ''}</Typography>
        {stop.note && <Typography variant="body2">备注：{stop.note}</Typography>}
      </Box>;
    };
    const rendered = new Set<PlannedActivity | TripActivityView>();
    return <Stack spacing={0}>
      {selectionOnly && <Typography variant="body2" color="text.secondary">已保存路线点、用户停留与顺序；交通耗时、费用和到达时刻待查询。离线无路线几何。</Typography>}
      {renderStop(routeStops[0])}
      {routeStops.slice(1).map((stop, stageIndex) => <Box key={stop.stopId} data-stage-index={stageIndex}>
        {!selectionOnly && (legs ?? []).filter(leg => leg.stageIndex === stageIndex).map(leg => {
          const activity = activities.find(item => !rendered.has(item) && item.stageIndex === stageIndex && item.attractionId === leg.to.attractionId && (!item.plannedArrive || item.plannedArrive === leg.plannedArrive || !leg.toStopId));
          if (activity) rendered.add(activity);
          return <Box key={`leg-${leg.seq}`}><LegRow leg={leg} timeZone={timeZone} historical={historical} hoveredStep={hoveredStep} onStepHover={onStepHover} onRouteSelection={actionable ? onRouteSelection : undefined} />{activity && renderActivity(activity, activities.indexOf(activity), undefined, false)}</Box>;
        })}
        {activities.filter(activity => activity.stageIndex === stageIndex && !rendered.has(activity)).map(activity => { rendered.add(activity); return renderActivity(activity, activities.indexOf(activity), undefined, false); })}
        {renderStop(stop)}
      </Box>)}
      <Typography variant="body2" color="text.secondary" sx={{ mt: 1.5 }}>路线按用户设置顺序经过全部路线点。{timeZone ? '时刻为北京时间（UTC+8）。' : ''}导航将打开高德重新查询本段走法；交通、班次及开放信息请在出发前核实。</Typography>
    </Stack>;
  }
  if (activities.length === 0) return <Typography variant="body2" color="text.secondary" sx={{ py: 2 }}>暂无行程活动。</Typography>;
  const terminalLeg = legs?.find((leg) => leg.seq === activities.length + 1) ?? (legs && legs.length > activities.length ? legs[legs.length - 1] : undefined);
  return (
    <Stack spacing={0}>
      {selectionOnly && <Typography variant="body2" color="text.secondary" sx={{ py: 1 }}>已保存景点与顺序，交通耗时、费用和到达时刻待查询。</Typography>}
      {origin && <Box sx={{ p: 1.25, bgcolor: 'grey.100', borderRadius: 1 }}><Typography variant="subtitle2">起点 · {origin.name}</Typography>{!selectionOnly && <Typography variant="body2" color="text.secondary">{formatClock(legs?.[0]?.plannedDepart, timeZone)} 出发</Typography>}</Box>}
      {activities.map((activity, index) => renderActivity(activity, index, legs?.find(leg => leg.seq === activity.seq)))}
      {destination && <>
        {!selectionOnly && <LegRow leg={terminalLeg} timeZone={timeZone} historical={historical} hoveredStep={hoveredStep} onStepHover={onStepHover} onRouteSelection={actionable ? onRouteSelection : undefined} />}
        <Box sx={{ p: 1.25, bgcolor: 'grey.100', borderRadius: 1 }}><Typography variant="subtitle2">终点 · {destination.name}</Typography>{!selectionOnly && <Typography variant="body2" color="text.secondary">{terminalLeg ? `${formatClock(terminalLeg.plannedArrive, timeZone)} 到达 · 末段已计入汇总` : '末段耗时未记录'}</Typography>}</Box>
      </>}
      <Typography variant="body2" color="text.secondary" sx={{ display: 'block', mt: 1.5 }}>
        {routeComplete ? '路线包含起终点。' : '此版本未记录完整起终点路线。'}{timeZone ? ' 时刻为北京时间（UTC+8）。' : ' 历史时刻按原版本保留。'} 导航将打开高德重新查询本段走法；估算、班次及开放信息请在出发前核实。
      </Typography>
    </Stack>
  );
}
