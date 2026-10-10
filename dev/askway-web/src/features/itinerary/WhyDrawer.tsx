import {
  Alert,
  Box,
  Chip,
  Divider,
  Drawer,
  IconButton,
  List,
  ListItem,
  ListItemText,
  Stack,
  Typography,
} from '@mui/material';
import CloseIcon from '@mui/icons-material/Close';
import CheckCircleOutlineIcon from '@mui/icons-material/CheckCircleOutline';
import RemoveCircleOutlineIcon from '@mui/icons-material/RemoveCircleOutline';
import type { Explanation, ValidationResult } from '../../api/types';

interface WhyDrawerProps {
  open: boolean;
  onClose: () => void;
  explanations: Explanation[];
  warnings: string[];
  adjustments: string[];
  validation: ValidationResult | null;
}

/**
 * WhyDrawer —— 「为什么选它」抽屉：入选/淘汰原因 + 折返/避晒/交通建议 + 校验结果。
 */
export default function WhyDrawer({ open, onClose, explanations, warnings, adjustments, validation }: WhyDrawerProps) {
  const included = explanations.filter((e) => e.included);
  const excluded = explanations.filter((e) => !e.included);

  return (
    <Drawer anchor="right" open={open} onClose={onClose} PaperProps={{ sx: { width: { xs: '90vw', sm: 420 } } }}>
      <Box sx={{ p: 2, display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
        <Typography variant="h6">为什么这样安排？</Typography>
        <IconButton onClick={onClose}>
          <CloseIcon />
        </IconButton>
      </Box>
      <Divider />

      <Box sx={{ p: 2, overflowY: 'auto' }}>
        <Typography variant="subtitle2" sx={{ mb: 0.5 }}>
          校验结果
        </Typography>
        {validation ? (
          <Stack direction="row" spacing={1} sx={{ mb: 1.5, flexWrap: 'wrap', gap: 0.5 }}>
            <Chip
              size="small"
              color={validation.passed ? validation.verdict === 'ESTIMATED' ? 'warning' : 'success' : 'error'}
              label={validation.passed ? validation.verdict === 'ESTIMATED' ? '估算可行 · 有待核实项' : '已知约束检查通过' : '存在违规'}
            />
            <Chip size="small" variant="outlined" label={`总时长 ${validation.metrics.totalMinutes} 分`} />
            <Chip size="small" variant="outlined" label={`${validation.uncertainties?.some(item => item.code === 'TRANSIT_WALK_UNKNOWN') ? '已知步行' : '步行'} ${validation.metrics.walkMeters} 米`} />
          </Stack>
        ) : (
          <Typography variant="body2" color="text.secondary" sx={{ mb: 1.5 }}>
            暂无校验数据。
          </Typography>
        )}

        {validation && validation.violations.length > 0 && (
          <Alert severity="error" sx={{ mb: 1.5 }}>
            <Stack spacing={0.5}>
              {validation.violations.map((v) => (
                <Typography key={v.code} variant="body2">
                  • {v.message}
                </Typography>
              ))}
            </Stack>
          </Alert>
        )}
        {Boolean(validation?.uncertainties?.length) && <Alert severity="warning" sx={{ mb: 1.5 }}><Typography variant="subtitle2">尚待核实的信息</Typography>{validation!.uncertainties!.map((item, index) => <Typography key={index} variant="body2">• {item.message}</Typography>)}</Alert>}

        <Typography variant="subtitle2" sx={{ mt: 1 }}>
          入选景点（{included.length}）
        </Typography>
        <List dense>
          {included.map((e) => (
            <ListItem key={e.attractionId} disableGutters>
              <CheckCircleOutlineIcon fontSize="small" sx={{ color: 'success.main', mr: 1 }} />
              <ListItemText primary={e.name} secondary={e.reason} primaryTypographyProps={{ variant: 'body2' }} secondaryTypographyProps={{ variant: 'caption' }} />
            </ListItem>
          ))}
        </List>

        {excluded.length > 0 && (
          <>
            <Typography variant="subtitle2">未入选景点（{excluded.length}）</Typography>
            <List dense>
              {excluded.map((e) => (
                <ListItem key={e.attractionId} disableGutters>
                  <RemoveCircleOutlineIcon fontSize="small" sx={{ color: 'text.disabled', mr: 1 }} />
                  <ListItemText primary={e.name} secondary={e.reason} primaryTypographyProps={{ variant: 'body2' }} secondaryTypographyProps={{ variant: 'caption' }} />
                </ListItem>
              ))}
            </List>
          </>
        )}

        {warnings.length > 0 && (
          <>
            <Typography variant="subtitle2" sx={{ mt: 1 }}>
              提示
            </Typography>
            <Stack spacing={0.5}>
              {warnings.map((w, i) => (
                <Typography key={i} variant="body2" color="text.secondary">
                  • {w}
                </Typography>
              ))}
            </Stack>
          </>
        )}

        {adjustments.length > 0 && validation && !validation.passed && (
          <Alert severity="info" sx={{ mt: 2 }}>
            <Typography variant="subtitle2" sx={{ mb: 0.5 }}>
              调整建议
            </Typography>
            <Stack spacing={0.5}>
              {adjustments.map((a, i) => (
                <Typography key={i} variant="body2">
                  • {a}
                </Typography>
              ))}
            </Stack>
          </Alert>
        )}
      </Box>
    </Drawer>
  );
}
