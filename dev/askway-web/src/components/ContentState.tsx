import { Alert, Box, Button, CircularProgress, Typography } from '@mui/material';
export default function ContentState({ loading, error, empty, onRetry, children }: {
    loading?: boolean;
    error?: string;
    empty?: string;
    onRetry?: () => void;
    children?: React.ReactNode;
}) { if (loading)
    return <Box role="status" sx={{ py: 6, textAlign: 'center' }}><CircularProgress size={28}/><Typography sx={{ mt: 2 }}>正在加载…</Typography></Box>; if (error)
    return <Alert severity="warning" action={onRetry && <Button onClick={onRetry}>重试</Button>}>{error}</Alert>; if (empty)
    return <Box className="empty-state"><Typography variant="h6">{empty}</Typography>{children}</Box>; return null; }
