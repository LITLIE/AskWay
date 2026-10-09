import { useEffect, useRef } from 'react';
import { Box, Button, Chip, Divider, Stack, Tooltip, Typography } from '@mui/material';
import DirectionsWalkIcon from '@mui/icons-material/DirectionsWalk';
import DirectionsBikeIcon from '@mui/icons-material/DirectionsBike';
import DirectionsBusIcon from '@mui/icons-material/DirectionsBus';
import OpenInNewIcon from '@mui/icons-material/OpenInNew';
import StarBorderIcon from '@mui/icons-material/StarBorder';
import RemoveCircleOutlineIcon from '@mui/icons-material/RemoveCircleOutline';
import SwapHorizIcon from '@mui/icons-material/SwapHoriz';
import { formatClock, formatMeters, formatMoney, formatSeconds } from '../../utils/format';
import { TRAVEL_MODE_LABELS } from '../../utils/labels';
import { navigationUrl } from '../map/types';
import type { JourneyView, PlannedActivity, TravelMode, TripActivityView, TripLeg } from '../../api/types';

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
}

function modeIcon(mode: TravelMode) {
  if (mode === 'WALK') return <DirectionsWalkIcon fontSize="small" />;
  if (mode === 'BIKE') return <DirectionsBikeIcon fontSize="small" />;
  return <DirectionsBusIcon fontSize="small" />;
}

function LegRow({ leg, activity, timeZone, historical }: { leg?: TripLeg; activity?: PlannedActivity | TripActivityView; timeZone?: 'Asia/Shanghai'; historical: boolean }) {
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
        {leg && <Typography variant="caption" color="text.secondary">{formatClock(leg.plannedDepart, timeZone)} → {formatClock(leg.plannedArrive, timeZone)}</Typography>}
        {url && <Button component="a" href={url} target="_blank" rel="noopener noreferrer" size="small" endIcon={<OpenInNewIcon fontSize="inherit" />} aria-label={`查询从${leg!.from.name}到${leg!.to.name}的${TRAVEL_MODE_LABELS[mode]}导航`}>本段导航</Button>}
      </Stack>
      {leg?.mode === 'BUS' && <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mt: 0.5 }}>换乘步行 {leg.walkingMeters == null ? '待查询' : formatMeters(leg.walkingMeters)} · 交通费用 {leg.fare ? `${formatMoney(leg.fare.amount)} / ${leg.fare.scope === 'PER_PERSON' ? '人' : '全组'}${leg.fare.source === 'estimate' ? '（估计）' : ''}` : '待核实'}</Typography>}
      {leg?.queriedAt && <Typography variant="caption" color="text.secondary">查询于 {new Date(leg.queriedAt).toLocaleString('zh-CN', { timeZone: 'Asia/Shanghai' })}（北京时间）</Typography>}
      {(Boolean(leg?.transitLines?.length) || Boolean(leg?.steps?.length)) && <Box component="details" sx={{ mt: 0.5 }}><Box component="summary" sx={{ cursor: 'pointer', fontSize: 13 }}>查看本段走法{leg?.transitLines?.length ? ` · ${leg.transitLines.map(line => line.name).join(' → ')}` : ''}</Box>
        {leg?.transitLines?.map((line, i) => <Typography key={`line-${i}`} variant="body2" sx={{ mt: 0.75 }}>{line.name}：{line.departureStop} 上车 → {line.arrivalStop} 下车 · 途经 {line.viaStops} 站</Typography>)}
        {leg?.steps?.map((step, i) => <Typography key={`step-${i}`} variant="body2" sx={{ mt: 0.5 }}>{i + 1}. {step.instruction || step.road} · {formatMeters(step.distanceMeters)} · {formatSeconds(step.durationSeconds)}</Typography>)}
      </Box>}
      {leg?.warnings?.map((warning, index) => <Typography key={index} variant="caption" color="warning.dark" sx={{ display: 'block', mt: 0.5 }}>{warning}</Typography>)}
    </Box>
  );
}

export default function Timeline({ activities, origin, destination, legs, routeComplete, timeZone, onRemove, onMakeMust, onReplace, actionable = false, historical = false, selectionOnly = false, selectedId, onSelect, mustVisit = [] }: TimelineProps) {
  const selectedRow = useRef<HTMLDivElement | null>(null);
  useEffect(() => { selectedRow.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' }); }, [selectedId]);
  if (activities.length === 0) return <Typography variant="body2" color="text.secondary" sx={{ py: 2 }}>暂无行程活动。</Typography>;
  const terminalLeg = legs?.find((leg) => leg.seq === activities.length + 1) ?? (legs && legs.length > activities.length ? legs[legs.length - 1] : undefined);
  return (
    <Stack spacing={0}>
      {selectionOnly && <Typography variant="body2" color="text.secondary" sx={{ py: 1 }}>已保存景点与顺序，交通耗时、费用和到达时刻待查询。</Typography>}
      {origin && <Box sx={{ p: 1.25, bgcolor: 'grey.100', borderRadius: 1 }}><Typography variant="subtitle2">起点 · {origin.name}</Typography>{!selectionOnly && <Typography variant="caption" color="text.secondary">{formatClock(legs?.[0]?.plannedDepart, timeZone)} 出发</Typography>}</Box>}
      {activities.map((activity, index) => {
        const incoming = legs?.find((leg) => leg.seq === activity.seq);
        const unknownFee = activity.feeState !== 'KNOWN';
        return (
          <Box key={activity.attractionId + activity.seq} ref={selectedId === activity.attractionId ? selectedRow : undefined} data-selected={selectedId === activity.attractionId ? 'true' : 'false'} sx={{ borderRadius: 2, bgcolor: selectedId === activity.attractionId ? 'primary.50' : undefined, outline: selectedId === activity.attractionId ? '2px solid #0b6e99' : undefined, px: 1, mt: 0.75 }}>
            {!selectionOnly && <LegRow leg={incoming} activity={activity} timeZone={timeZone} historical={historical} />}
            <Box sx={{ display: 'flex', gap: 1.5, pt: selectionOnly ? 1 : 0 }}>
              <Box sx={{ width: 30, flexShrink: 0 }}><Box sx={{ width: 26, height: 26, borderRadius: '50%', bgcolor: 'primary.main', color: '#fff', textAlign: 'center', lineHeight: '26px', fontWeight: 700 }}>{activity.seq}</Box></Box>
              <Box sx={{ flexGrow: 1, minWidth: 0, pb: 1.5 }}>
                <Stack direction="row" sx={{ alignItems: 'center', flexWrap: 'wrap', gap: 0.75 }}>
                  {onSelect ? <Button size="small" sx={{ fontWeight: 700, p: 0, justifyContent: 'flex-start' }} aria-pressed={selectedId === activity.attractionId} onClick={() => onSelect(activity.attractionId)}>{activity.attractionName}</Button> : <Typography variant="subtitle2" sx={{ fontWeight: 600 }}>{activity.attractionName}</Typography>}
                  {mustVisit.includes(activity.attractionId) && <Chip size="small" color="primary" label="必去 · 已锁定" />}
                  {!selectionOnly && <Typography variant="caption" color="text.secondary">{formatClock(activity.plannedArrive, timeZone)} – {formatClock(activity.plannedLeave, timeZone)}</Typography>}
                  <Chip size="small" variant="outlined" label={`停留 ${activity.stayDurationMin} 分`} />
                  <Chip size="small" variant="outlined" color={unknownFee ? 'warning' : 'default'} label={unknownFee ? activity.estFee > 0 ? `门票估计 ${formatMoney(activity.estFee)} · 待核实` : '门票费用待核实' : `门票 ${formatMoney(activity.estFee)}`} />
                  {Boolean(activity.waitMinutes) && <Chip size="small" color="warning" variant="outlined" label={`等待开放 ${activity.waitMinutes} 分`} />}
                </Stack>
                <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mt: 0.5 }}>入选理由：{activity.reason}</Typography>
                {(activity.notices ?? []).map((notice, n) => <Typography key={n} variant="caption" color="warning.dark" sx={{ display: 'block', mt: 0.5 }}>待留意 · {notice}</Typography>)}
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
      })}
      {destination && <>
        {!selectionOnly && <LegRow leg={terminalLeg} timeZone={timeZone} historical={historical} />}
        <Box sx={{ p: 1.25, bgcolor: 'grey.100', borderRadius: 1 }}><Typography variant="subtitle2">终点 · {destination.name}</Typography>{!selectionOnly && <Typography variant="caption" color="text.secondary">{terminalLeg ? `${formatClock(terminalLeg.plannedArrive, timeZone)} 到达 · 末段已计入汇总` : '末段耗时未记录'}</Typography>}</Box>
      </>}
      <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mt: 1.5 }}>
        {routeComplete ? '路线包含起终点。' : '此版本未记录完整起终点路线。'}{timeZone ? ' 时刻为北京时间（UTC+8）。' : ' 历史时刻按原版本保留。'} 导航将打开高德重新查询本段走法；估算、班次及开放信息请在出发前核实。
      </Typography>
    </Stack>
  );
}
