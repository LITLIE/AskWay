import { Chip, Stack, Typography } from '@mui/material';
import type { MapPoint } from './types';
import { ROUTE_MODE_COLORS, routeQualityLabel } from './types';
import { TRAVEL_MODE_LABELS } from '../../utils/labels';

export default function RouteLegend({ points }: { points: MapPoint[] }) {
  const modes = [...new Set(points.flatMap(point => point.legMode ? [point.legMode] : []))];
  const incomplete = points.filter((point, index) => index > 0 && !point.noMovement && point.geometryQuality !== 'FULL');
  return <Stack spacing={0.75} sx={{ mt: 1 }}>
    <Stack direction="row" sx={{ alignItems: 'center', flexWrap: 'wrap', gap: 1 }}>
      {modes.map(mode => <Chip key={mode} size="small" label={TRAVEL_MODE_LABELS[mode]} sx={{ bgcolor: ROUTE_MODE_COLORS[mode], color: '#fff' }} />)}
      {points.some(point => point.legSource === 'amap' && point.geometrySegments?.length && point.geometryQuality !== 'NONE') && <Chip size="small" label="真实道路片段（实线）" />}
      <Chip size="small" variant="outlined" label="路线待查询（虚线）" />
    </Stack>
    {incomplete.map((point, index) => <Typography key={`${point.legSeq ?? index}-${point.id}`} variant="caption" color="warning.dark">第 {point.legSeq ?? point.seq} 段 · {routeQualityLabel(point)}</Typography>)}
    <Typography variant="caption" color="text.secondary">起 / 终为出发与到达位置；虚线仅标记查询缺口，不能作为走法。</Typography>
  </Stack>;
}
