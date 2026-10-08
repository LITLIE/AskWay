import { Alert, AlertTitle, Box, Typography } from '@mui/material';
import type { ValidationResult } from '../../api/types';

/** Persisted uncertainty remains visible without re-querying or inventing historical facts. */
export default function ValidationNotice({ validation }: { validation?: ValidationResult }) {
  const items = validation?.uncertainties ?? [];
  if (items.length === 0) return null;
  return (
    <Alert severity="warning" sx={{ my: 1 }}>
      <AlertTitle>已保存的估算安排 · {items.length} 项信息待核实</AlertTitle>
      <Box component="details">
        <Box component="summary" sx={{ cursor: 'pointer' }}>查看费用、开放、携宠与交通的核实清单</Box>
        {items.map((item, index) => <Typography key={index} variant="body2" sx={{ mt: 0.5 }}>• {item.message}</Typography>)}
      </Box>
    </Alert>
  );
}
