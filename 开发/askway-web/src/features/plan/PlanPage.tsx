import { Box, Chip, Grid, Stack, Typography } from '@mui/material';
import DialogPanel from '../dialog/DialogPanel';
import ConditionCard from '../condition/ConditionCard';
import ItineraryPanel from '../itinerary/ItineraryPanel';
import { useAppContext } from '../../state/AppContext';

/**
 * PlanPage —— 规划工作台。
 *
 * 布局：上排「左对话 + 右条件卡片」，下排「行程方案（汇总 / 地图 / 时间轴）」。
 */
export default function PlanPage() {
  const { condition, itinerary, savedTrip } = useAppContext();
  const confirmed = condition?.preference.status === 'CONFIRMED';
  return (
    <Box sx={{ display: 'flex', flexDirection: 'column', gap: 2, minWidth: 0 }}>
      <Stack direction="row" sx={{ flexWrap: 'wrap', alignItems: 'center', gap: 1 }}>
        <Chip size="small" variant="outlined" label="1 说出想法" />
        <Chip size="small" color={confirmed ? 'success' : 'default'} label={confirmed ? '2 条件已确认' : '2 核对出行条件'} />
        <Chip size="small" color={itinerary?.validation.passed ? 'primary' : 'default'} label={savedTrip ? `3 已保存 V${savedTrip.version.versionNo}` : '3 生成、核实并保存'} />
        <Typography variant="caption" color="text.secondary">修改条件后需要重新确认和生成。</Typography>
      </Stack>
      <Grid container spacing={2} sx={{ height: { md: 560 } }}>
        <Grid item xs={12} md={7} sx={{ height: { xs: 420, md: '100%' } }}>
          <DialogPanel />
        </Grid>
        <Grid item xs={12} md={5} sx={{ height: { xs: 'auto', md: '100%' }, maxHeight: { xs: 720, md: 'none' } }}>
          <ConditionCard />
        </Grid>
      </Grid>

      <ItineraryPanel />
    </Box>
  );
}
