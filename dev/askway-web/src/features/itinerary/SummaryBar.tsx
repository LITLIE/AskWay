import type { ReactNode } from 'react';
import { routeCountLabel } from './route-count';
import { Box, Chip, Paper, Stack, Tooltip, Typography } from '@mui/material';
import ScheduleIcon from '@mui/icons-material/Schedule';
import PaidIcon from '@mui/icons-material/Paid';
import DirectionsWalkIcon from '@mui/icons-material/DirectionsWalk';
import PlaceIcon from '@mui/icons-material/Place';
import InfoOutlinedIcon from '@mui/icons-material/InfoOutlined';
import { formatMeters, formatMinutes, formatMoney } from '../../utils/format';
import { TRAVEL_MODE_LABELS } from '../../utils/labels';
import { isWalkingComplete } from '../../utils/walking';
import type { ItinerarySummary, TravelMode } from '../../api/types';

interface SummaryBarProps {
  summary: ItinerarySummary;
  /** Actual structured points, including origin and destination; never inferred from activities. */
  routeStops?: readonly unknown[] | null;
  /** 是否含估算数据（任一 estimate 段）。 */
  estimated: boolean;
}

/**
 * SummaryBar —— 行程汇总（总时长 / 总费用 / 总步行 / 景点数 / 交通方式）。
 * 🔴 含估算数据时显式标注「估算」。
 */
export default function SummaryBar({ summary, estimated, routeStops }: SummaryBarProps) {
  const walkComplete = isWalkingComplete(summary);
  return (
    <Paper variant="outlined" sx={{ p: 1.5 }}>
      <Stack direction="row" spacing={1.5} sx={{ flexWrap: 'wrap', gap: 1, alignItems: 'center' }}>
        <Metric icon={<ScheduleIcon fontSize="small" />} label="总时长" value={formatMinutes(summary.totalMinutes)} />
        <Metric icon={<PaidIcon fontSize="small" />} label={summary.feeComplete === false ? '已计入的估计费用' : '估计总费用'} value={formatMoney(summary.totalFee)} />
        <Metric icon={<DirectionsWalkIcon fontSize="small" />} label={walkComplete ? '总步行' : '已知步行'} value={formatMeters(summary.walkMeters)} />
        <Metric icon={<PlaceIcon fontSize="small" />} label={routeStops?.length ? '路线安排' : '景点数'} value={routeStops?.length ? routeCountLabel(summary.spotCount, routeStops)! : `${summary.spotCount} 个`} />
        <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.5 }}>
          <Typography variant="caption" color="text.secondary">
            交通
          </Typography>
          {summary.travelModes.length === 0 ? (
            <Typography variant="body2">—</Typography>
          ) : (
            summary.travelModes.map((m: TravelMode) => (
              <Chip key={m} size="small" variant="outlined" label={TRAVEL_MODE_LABELS[m]} />
            ))
          )}
        </Box>

        {estimated && (
          <Tooltip title="路线耗时、费用或开放信息包含估计与待核实项，请结合逐项提示使用">
            <Chip
              size="small"
              color="warning"
              icon={<InfoOutlinedIcon />}
              label="含估算数据"
              sx={{ ml: 'auto' }}
            />
          </Tooltip>
        )}
      </Stack>
      {summary.feeComplete === false && <Typography variant="caption" color="warning.dark" sx={{ display: 'block', mt: 1 }}>以上金额包含已计入的估算费用；待核实项目请预留额外预算。</Typography>}
      {!walkComplete && <Typography variant="caption" color="warning.dark" sx={{ display: 'block', mt: 1 }}>接驳步行待查询，合计尚不完整；以上仅为已知步行距离。</Typography>}
    </Paper>
  );
}

/** 单项指标。 */
function Metric({ icon, label, value }: { icon: ReactNode; label: string; value: string }) {
  return (
    <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.75 }}>
      <Box sx={{ color: 'primary.main', display: 'flex' }}>{icon}</Box>
      <Typography variant="caption" color="text.secondary">
        {label}
      </Typography>
      <Typography variant="body2" sx={{ fontWeight: 600 }}>
        {value}
      </Typography>
    </Box>
  );
}
