import { Chip } from '@mui/material';
import CheckCircleIcon from '@mui/icons-material/CheckCircle';
import WarningAmberIcon from '@mui/icons-material/WarningAmber';
import ErrorOutlineIcon from '@mui/icons-material/ErrorOutline';
import HelpOutlineIcon from '@mui/icons-material/HelpOutline';
import type { FieldState } from '../api/types';
import { FIELD_STATE_META } from '../utils/labels';

/** 字段状态徽标。 */
export default function StatusBadge({ state }: { state: FieldState }) {
  const meta = FIELD_STATE_META[state];
  const icon =
    state === 'CONFIRMED' ? (
      <CheckCircleIcon fontSize="small" />
    ) : state === 'PENDING' ? (
      <WarningAmberIcon fontSize="small" />
    ) : state === 'CONFLICT' ? (
      <ErrorOutlineIcon fontSize="small" />
    ) : (
      <HelpOutlineIcon fontSize="small" />
    );

  return <Chip size="small" color={meta.color} variant="outlined" icon={icon} label={meta.label} />;
}
