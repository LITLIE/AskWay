import { Alert, AlertTitle, Box, Typography } from '@mui/material';
import type { ValidationResult } from '../../api/types';

/** Persisted uncertainty remains visible without re-querying or inventing historical facts. */
export default function ValidationNotice({ validation, warnings = [], title = '已保存安排' }: { validation?: ValidationResult; warnings?: string[]; title?: string }) {
  const violations = [...new Set((validation?.violations ?? []).map(item => item.message))];
  const items = [...new Set([...(validation?.uncertainties ?? []).map(item => item.message), ...warnings])].filter(message => !violations.includes(message));
  if (items.length === 0 && violations.length === 0) return null;
  return (
    <>
    {violations.length > 0 && <Alert severity="error" sx={{ my: 1 }}>
      <AlertTitle>{title} · {violations.length} 项约束未满足</AlertTitle>
      {violations.map((message, index) => <Typography key={index} variant="body2" sx={{ mt: 0.5 }}>• {message}</Typography>)}
    </Alert>}
    {items.length > 0 && <Alert severity="warning" sx={{ my: 1, py: 0.25, '& .MuiAlert-message': { width: '100%', minWidth: 0 } }}>
      <Box component="details">
        <Box component="summary" tabIndex={0} sx={{ cursor: 'pointer', fontSize: 14 }}>{title} · {items.length} 项提示与待核实信息</Box>
        {items.map((message, index) => <Typography key={index} variant="body2" sx={{ mt: 0.5 }}>• {message}</Typography>)}
      </Box>
    </Alert>}
    </>
  );
}
