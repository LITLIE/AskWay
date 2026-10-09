import { Paper, Typography, Box } from '@mui/material';
import ConstructionIcon from '@mui/icons-material/Construction';

/** PlaceholderPage 的属性。 */
interface PlaceholderPageProps {
  /** 页面标题。 */
  title: string;
  /** 页面说明（描述后续将实现的内容）。 */
  description: string;
}

/**
 * PlaceholderPage —— T01 阶段的占位页面。
 *
 * TODO(T04): 用真实功能页替换（规划工作台 / 行程列表）。
 */
export default function PlaceholderPage({ title, description }: PlaceholderPageProps) {
  return (
    <Paper elevation={2} sx={{ p: 6, textAlign: 'center', mt: 4 }}>
      <ConstructionIcon sx={{ fontSize: 56, color: 'text.secondary' }} />
      <Typography variant="h5" sx={{ mt: 2 }}>
        {title}
      </Typography>
      <Box sx={{ mt: 1 }}>
        <Typography variant="body1" color="text.secondary">
          {description}
        </Typography>
      </Box>
    </Paper>
  );
}
