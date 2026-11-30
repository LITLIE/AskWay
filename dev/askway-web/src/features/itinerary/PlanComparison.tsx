import { useEffect, useState } from 'react';
import { Alert, Box, Stack, Table, TableBody, TableCell, TableHead, TableRow, Typography } from '@mui/material';
import type { Attraction, Itinerary } from '../../api/types';
import { formatMeters, formatMinutes, formatMoney } from '../../utils/format';
import { TRAVEL_MODE_LABELS } from '../../utils/labels';
import { isWalkingComplete } from '../../utils/walking';
import MapView from '../map/MapView';
import { buildPointsFromPlan } from '../map/types';
import Timeline from './Timeline';
import ValidationNotice from './ValidationNotice';
import { routeCountLabel } from './route-count';
import { isWaypointMode, WAYPOINT_MODE_LABELS } from '../plan/waypoint-suggestion-state';

/** Compare the signed displayed baseline with the proposed result, without changing either. */
export default function PlanComparison({ before, after, changes, afterLabel, attractions }: {
  before: Itinerary; after: Itinerary; changes: string[]; afterLabel: string; attractions: Attraction[];
}) {
  const [selectedId, setSelectedId] = useState<string | null>(null);
  useEffect(() => { setSelectedId(null); }, [after]);
  const sources = (plan: Itinerary) => [...new Set((plan.legs ?? []).map(leg => leg.source === 'amap' ? '高德查询' : '本地估算'))].join('、') || '来源待核实';
  const walkIncomplete = !isWalkingComplete(before.summary) || !isWalkingComplete(after.summary);
  const walking = (plan: Itinerary) => `${formatMeters(plan.summary.walkMeters)}${isWalkingComplete(plan.summary) ? '' : '（已知步行）'}`;
  const modeLabel = (plan: Itinerary) => { const mode = plan.waypointMode === undefined ? 'MANUAL' : plan.waypointMode; return isWaypointMode(mode) ? WAYPOINT_MODE_LABELS[mode] : '未知途经模式'; };
  const rows = [
    ['总时长', formatMinutes(before.summary.totalMinutes), formatMinutes(after.summary.totalMinutes)],
    ['途经模式', modeLabel(before), modeLabel(after)],
    ['已计入费用', formatMoney(before.summary.totalFee), formatMoney(after.summary.totalFee)],
    ['步行', walking(before), walking(after)],
    [before.routeStops?.length || after.routeStops?.length ? '路线安排' : '景点数', routeCountLabel(before.activities.length, before.routeStops)!, routeCountLabel(after.activities.length, after.routeStops)!],
    ['交通方式', before.summary.travelModes.map(mode => TRAVEL_MODE_LABELS[mode]).join('、'), after.summary.travelModes.map(mode => TRAVEL_MODE_LABELS[mode]).join('、')],
    ['路线来源', sources(before), sources(after)],
  ];
  return <Stack spacing={2} sx={{ minWidth: 0 }}>
    <Table size="small" aria-label="方案变化比较" sx={{ tableLayout: 'fixed', '& td, & th': { overflowWrap: 'anywhere', px: { xs: 0.75, sm: 2 } } }}>
      <TableHead><TableRow><TableCell sx={{ width: '25%' }}>项目</TableCell><TableCell>当前方案</TableCell><TableCell>{afterLabel}</TableCell></TableRow></TableHead>
      <TableBody>{rows.map(([label, oldValue, newValue]) => <TableRow key={label}><TableCell component="th" scope="row">{label}</TableCell><TableCell>{oldValue}</TableCell><TableCell sx={{ fontWeight: oldValue !== newValue ? 700 : undefined }}>{newValue}</TableCell></TableRow>)}</TableBody>
    </Table>
    {(before.summary.feeComplete === false || after.summary.feeComplete === false) && <Alert severity="info">费用仍有未知项，表中的金额不代表完整花费。</Alert>}
    {walkIncomplete && <Alert severity="info">标注「已知步行」的方案仍有接驳步行待查询，合计尚不完整，不能据此认定减少了总步行。</Alert>}
    <Box><Typography variant="subtitle2">当前景点顺序</Typography><Typography variant="body2" sx={{ overflowWrap: 'anywhere' }}>{before.activities.map(a => a.attractionName).join(' → ') || (before.routeStops?.length ? '无额外游览，按路线点顺序经过' : '暂无游览活动')}</Typography></Box>
    <Box><Typography variant="subtitle2">{afterLabel}景点顺序</Typography><Typography variant="body2" sx={{ overflowWrap: 'anywhere' }}>{after.activities.map(a => a.attractionName).join(' → ') || (after.routeStops?.length ? '无额外游览，按路线点顺序经过' : '暂无可行活动')}</Typography></Box>
    {before.routeStops?.length ? <Box><Typography variant="subtitle2">当前路线点顺序</Typography><Typography variant="body2">{before.routeStops.map(stop => `${stop.name}（${stop.stayMinutes ? `用户停留 ${stop.stayMinutes} 分` : '仅经过'}）`).join(' → ')}</Typography></Box> : null}
    {after.routeStops?.length ? <Box><Typography variant="subtitle2">{afterLabel}路线点顺序</Typography><Typography variant="body2">{after.routeStops.map(stop => `${stop.name}（${stop.stayMinutes ? `用户停留 ${stop.stayMinutes} 分` : '仅经过'}）`).join(' → ')}</Typography></Box> : null}
    <Box><Typography variant="subtitle2">变化说明</Typography>{changes.length ? changes.map((change, index) => <Typography variant="body2" key={index} sx={{ mt: 0.5, overflowWrap: 'anywhere' }}>• {change}</Typography>) : <Typography variant="body2">汇总未变化，请继续核对逐段路线与来源。</Typography>}</Box>
    {!after.validation.passed && <Alert severity="error"><Typography variant="subtitle2">当前结果不能采用</Typography>{after.validation.violations.map((violation, i) => <Typography key={i} variant="body2">{violation.message}</Typography>)}{!after.validation.violations.length && '路线查询或完整性检查未通过，请重新查询。'}</Alert>}
    <ValidationNotice validation={after.validation} warnings={after.warnings} title={`${afterLabel}核对`} />
    <Box component="details"><Box component="summary" tabIndex={0} sx={{ cursor: 'pointer', fontWeight: 600 }}>查看{afterLabel}路线与导航</Box><Box sx={{ mt: 1 }}>
      <MapView points={buildPointsFromPlan(after.activities, attractions, after)} height={300} selectedId={selectedId} onSelect={setSelectedId} />
      <Timeline routeStops={after.routeStops} waypointMode={after.waypointMode} stayEvents={after.stayEvents} activities={after.activities} origin={after.origin} destination={after.destination} legs={after.legs} routeComplete={after.routeComplete} timeZone={after.timeZone} selectedId={selectedId} onSelect={setSelectedId} />
    </Box></Box>
  </Stack>;
}
