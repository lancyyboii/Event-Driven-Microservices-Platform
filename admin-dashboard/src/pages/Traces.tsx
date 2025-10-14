import React, { useState, useCallback } from 'react';
import {
  Box,
  Typography,
  Card,
  CardContent,
  TextField,
  Select,
  MenuItem,
  FormControl,
  InputLabel,
  Button,
  Chip,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  Paper,
  IconButton,
  Dialog,
  DialogTitle,
  DialogContent,
  DialogActions,
  Alert,
  LinearProgress,
  Grid,
  Stack,
  Tooltip,
  Divider,
} from '@mui/material';
import {
  Timeline,
  TimelineItem,
  TimelineSeparator,
  TimelineConnector,
  TimelineContent,
  TimelineDot,
  TimelineOppositeContent,
} from '@mui/lab';
import {
  Search as SearchIcon,
  Refresh as RefreshIcon,
  Visibility as ViewIcon,
  Timeline as TimelineIcon,
  Error as ErrorIcon,
  CheckCircle as SuccessIcon,
  Warning as WarningIcon,
  Schedule as DurationIcon,
} from '@mui/icons-material';
import { format } from 'date-fns';
import { useQuery } from 'react-query';

import { apiService } from '../services/api';
import { Trace, Span } from '../types';

const Traces: React.FC = () => {
  const [searchTerm, setSearchTerm] = useState('');
  const [serviceFilter, setServiceFilter] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [selectedTrace, setSelectedTrace] = useState<Trace | null>(null);
  const [traceDialogOpen, setTraceDialogOpen] = useState(false);

  const {
    data: traces = [],
    isLoading,
    error,
    refetch,
  } = useQuery(
    ['traces', searchTerm, serviceFilter, statusFilter],
    () => apiService.getTraces({
      operation: searchTerm || undefined,
      service: serviceFilter || undefined,
      limit: 100,
    }),
    {
      refetchInterval: 30000, // Refresh every 30 seconds
    }
  );

  const handleSearch = useCallback(() => {
    refetch();
  }, [refetch]);

  const handleViewTrace = (trace: Trace) => {
    setSelectedTrace(trace);
    setTraceDialogOpen(true);
  };

  const getStatusColor = (status: string) => {
    switch (status.toLowerCase()) {
      case 'ok':
      case 'success':
        return 'success';
      case 'error':
      case 'failed':
        return 'error';
      case 'timeout':
      case 'cancelled':
        return 'warning';
      default:
        return 'default';
    }
  };

  const getStatusIcon = (status: string) => {
    switch (status.toLowerCase()) {
      case 'ok':
      case 'success':
        return <SuccessIcon color="success" />;
      case 'error':
      case 'failed':
        return <ErrorIcon color="error" />;
      case 'timeout':
      case 'cancelled':
        return <WarningIcon color="warning" />;
      default:
        return <WarningIcon color="disabled" />;
    }
  };

  const uniqueServices = Array.from(new Set(traces.flatMap(t => t.spans.map(s => s.service))));
  const uniqueStatuses = Array.from(new Set(traces.map(t => t.status)));

  // Calculate statistics
  const totalTraces = traces.length;
  const errorTraces = traces.filter(t => t.status === 'error').length;
  const avgDuration = traces.length > 0 
    ? traces.reduce((sum, t) => sum + t.duration, 0) / traces.length 
    : 0;
  const slowTraces = traces.filter(t => t.duration > 1000).length;

  return (
    <Box>
      <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', mb: 3 }}>
        <Typography variant="h4">
          Distributed Traces ({totalTraces})
        </Typography>
        <Button
          variant="outlined"
          startIcon={<RefreshIcon />}
          onClick={() => refetch()}
        >
          Refresh
        </Button>
      </Box>

      {/* Statistics Cards */}
      <Grid container spacing={3} sx={{ mb: 3 }}>
        <Grid item xs={12} sm={6} md={3}>
          <Card>
            <CardContent>
              <Typography color="text.secondary" gutterBottom>
                Total Traces
              </Typography>
              <Typography variant="h4">
                {totalTraces.toLocaleString()}
              </Typography>
            </CardContent>
          </Card>
        </Grid>
        <Grid item xs={12} sm={6} md={3}>
          <Card>
            <CardContent>
              <Typography color="text.secondary" gutterBottom>
                Error Rate
              </Typography>
              <Typography variant="h4" color={errorTraces > 0 ? 'error.main' : 'text.primary'}>
                {totalTraces > 0 ? ((errorTraces / totalTraces) * 100).toFixed(1) : 0}%
              </Typography>
            </CardContent>
          </Card>
        </Grid>
        <Grid item xs={12} sm={6} md={3}>
          <Card>
            <CardContent>
              <Typography color="text.secondary" gutterBottom>
                Avg Duration
              </Typography>
              <Typography variant="h4">
                {avgDuration.toFixed(0)}ms
              </Typography>
            </CardContent>
          </Card>
        </Grid>
        <Grid item xs={12} sm={6} md={3}>
          <Card>
            <CardContent>
              <Typography color="text.secondary" gutterBottom>
                Slow Traces (&gt;1s)
              </Typography>
              <Typography variant="h4" color={slowTraces > 0 ? 'warning.main' : 'text.primary'}>
                {slowTraces}
              </Typography>
            </CardContent>
          </Card>
        </Grid>
      </Grid>

      {/* Filters */}
      <Card sx={{ mb: 3 }}>
        <CardContent>
          <Typography variant="h6" gutterBottom>
            Filters
          </Typography>
          <Grid container spacing={2} alignItems="center">
            <Grid item xs={12} sm={6} md={4}>
              <TextField
                fullWidth
                label="Search by Trace ID or Operation"
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                onKeyPress={(e) => e.key === 'Enter' && handleSearch()}
                InputProps={{
                  endAdornment: (
                    <IconButton onClick={handleSearch}>
                      <SearchIcon />
                    </IconButton>
                  ),
                }}
              />
            </Grid>
            <Grid item xs={12} sm={6} md={3}>
              <FormControl fullWidth>
                <InputLabel>Service</InputLabel>
                <Select
                  value={serviceFilter}
                  label="Service"
                  onChange={(e) => setServiceFilter(e.target.value)}
                >
                  <MenuItem value="">All Services</MenuItem>
                  {uniqueServices.map((service) => (
                    <MenuItem key={service} value={service}>
                      {service}
                    </MenuItem>
                  ))}
                </Select>
              </FormControl>
            </Grid>
            <Grid item xs={12} sm={6} md={3}>
              <FormControl fullWidth>
                <InputLabel>Status</InputLabel>
                <Select
                  value={statusFilter}
                  label="Status"
                  onChange={(e) => setStatusFilter(e.target.value)}
                >
                  <MenuItem value="">All Statuses</MenuItem>
                  {uniqueStatuses.map((status) => (
                    <MenuItem key={status} value={status}>
                      {status}
                    </MenuItem>
                  ))}
                </Select>
              </FormControl>
            </Grid>
            <Grid item xs={12} sm={6} md={2}>
              <Button
                variant="contained"
                onClick={handleSearch}
                fullWidth
              >
                Apply Filters
              </Button>
            </Grid>
          </Grid>
        </CardContent>
      </Card>

      {/* Traces Table */}
      <Card>
        <CardContent>
          <>
            {isLoading && <LinearProgress sx={{ mb: 2 }} />}
            
            {error && (
              <Alert severity="error" sx={{ mb: 2 }}>
                Failed to load traces. Please try again.
              </Alert>
            )}

            <TableContainer>
            <Table>
              <TableHead>
                <TableRow>
                  <TableCell>Trace ID</TableCell>
                  <TableCell>Root Operation</TableCell>
                  <TableCell>Services</TableCell>
                  <TableCell>Status</TableCell>
                  <TableCell align="right">Duration</TableCell>
                  <TableCell align="right">Spans</TableCell>
                  <TableCell>Start Time</TableCell>
                  <TableCell align="center">Actions</TableCell>
                </TableRow>
              </TableHead>
              <TableBody>
                {traces.map((trace) => (
                  <TableRow key={trace.traceId} hover>
                    <TableCell>
                      <Typography variant="body2" fontFamily="monospace">
                        {trace.traceId.substring(0, 16)}...
                      </Typography>
                    </TableCell>
                    <TableCell>
                      <Typography variant="body2">
                        {trace.spans.find(s => !s.parentSpanId)?.operationName || 'Unknown'}
                      </Typography>
                    </TableCell>
                    <TableCell>
                      <Stack direction="row" spacing={0.5} flexWrap="wrap">
                        {Array.from(new Set(trace.spans.map(s => s.service)))
                          .slice(0, 3)
                          .map(service => (
                            <Chip key={service} size="small" label={service} variant="outlined" />
                          ))}
                        {Array.from(new Set(trace.spans.map(s => s.service))).length > 3 && (
                          <Chip size="small" label={`+${Array.from(new Set(trace.spans.map(s => s.service))).length - 3}`} />
                        )}
                      </Stack>
                    </TableCell>
                    <TableCell>
                      <Box sx={{ display: 'flex', alignItems: 'center' }}>
                        {getStatusIcon(trace.status)}
                        <Chip
                          size="small"
                          label={trace.status}
                          color={getStatusColor(trace.status) as any}
                          variant="outlined"
                          sx={{ ml: 1 }}
                        />
                      </Box>
                    </TableCell>
                    <TableCell align="right">
                      <Typography
                        variant="body2"
                        color={trace.duration > 1000 ? 'warning.main' : 'text.primary'}
                        fontWeight={trace.duration > 1000 ? 'bold' : 'normal'}
                      >
                        {trace.duration.toFixed(2)}ms
                      </Typography>
                    </TableCell>
                    <TableCell align="right">
                      <Typography variant="body2">
                        {trace.spans.length}
                      </Typography>
                    </TableCell>
                    <TableCell>
                      <Tooltip title={format(new Date(trace.startTime), 'MMM dd, yyyy HH:mm:ss.SSS')}>
                        <Typography variant="body2">
                          {format(new Date(trace.startTime), 'HH:mm:ss')}
                        </Typography>
                      </Tooltip>
                    </TableCell>
                    <TableCell align="center">
                      <IconButton
                        size="small"
                        onClick={() => handleViewTrace(trace)}
                      >
                        <ViewIcon />
                      </IconButton>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </TableContainer>

          {traces.length === 0 && !isLoading && (
            <Box sx={{ textAlign: 'center', py: 4 }}>
              <Typography color="text.secondary">
                No traces found matching your criteria.
              </Typography>
            </Box>
          )}
          </>
        </CardContent>
      </Card>

      {/* Trace Details Dialog */}
      <TraceDetailsDialog
        trace={selectedTrace}
        open={traceDialogOpen}
        onClose={() => setTraceDialogOpen(false)}
      />
    </Box>
  );
};

interface TraceDetailsDialogProps {
  trace: Trace | null;
  open: boolean;
  onClose: () => void;
}

const TraceDetailsDialog: React.FC<TraceDetailsDialogProps> = ({
  trace,
  open,
  onClose,
}) => {
  if (!trace) return null;

  const sortedSpans = [...trace.spans].sort((a, b) => new Date(a.startTime).getTime() - new Date(b.startTime).getTime());
  const traceStartTime = Math.min(...trace.spans.map(s => new Date(s.startTime).getTime()));

  const getSpanColor = (span: Span) => {
    if (span.tags?.error || span.status === 'error') return 'error';
    if (span.duration > 500) return 'warning';
    return 'success';
  };

  return (
    <Dialog open={open} onClose={onClose} maxWidth="lg" fullWidth>
      <DialogTitle>
        <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
          <Box>
            <Typography variant="h6">
              Trace Details
            </Typography>
            <Typography variant="body2" color="text.secondary" fontFamily="monospace">
              {trace.traceId}
            </Typography>
          </Box>
          <Box sx={{ display: 'flex', alignItems: 'center', gap: 2 }}>
            <Chip
              icon={<DurationIcon />}
              label={`${trace.duration.toFixed(2)}ms`}
              color={trace.duration > 1000 ? 'warning' : 'default'}
            />
            <Chip
              label={trace.status}
              color={getStatusColor(trace.status) as any}
              variant="outlined"
            />
          </Box>
        </Box>
      </DialogTitle>
      <DialogContent>
        <Grid container spacing={3}>
          {/* Trace Overview */}
          <Grid item xs={12}>
            <Card variant="outlined">
              <CardContent>
                <Typography variant="h6" gutterBottom>
                  Trace Overview
                </Typography>
                <Grid container spacing={2}>
                  <Grid item xs={12} sm={6} md={3}>
                    <Typography variant="body2" color="text.secondary">
                      Root Operation
                    </Typography>
                    <Typography variant="body1">
                      {trace.spans.find(s => !s.parentSpanId)?.operationName || 'Unknown'}
                    </Typography>
                  </Grid>
                  <Grid item xs={12} sm={6} md={3}>
                    <Typography variant="body2" color="text.secondary">
                      Total Duration
                    </Typography>
                    <Typography variant="body1">
                      {trace.duration.toFixed(2)}ms
                    </Typography>
                  </Grid>
                  <Grid item xs={12} sm={6} md={3}>
                    <Typography variant="body2" color="text.secondary">
                      Span Count
                    </Typography>
                    <Typography variant="body1">
                      {trace.spans.length}
                    </Typography>
                  </Grid>
                  <Grid item xs={12} sm={6} md={3}>
                    <Typography variant="body2" color="text.secondary">
                      Services
                    </Typography>
                    <Typography variant="body1">
                      {Array.from(new Set(trace.spans.map(s => s.service))).length}
                    </Typography>
                  </Grid>
                </Grid>
              </CardContent>
            </Card>
          </Grid>

          {/* Span Timeline */}
          <Grid item xs={12}>
            <Card variant="outlined">
              <CardContent>
                <Typography variant="h6" gutterBottom>
                  Span Timeline
                </Typography>
                <Timeline>
                  {sortedSpans.map((span, index) => (
                    <TimelineItem key={span.spanId}>
                      <TimelineOppositeContent sx={{ flex: 0.3 }}>
                        <Typography variant="body2" color="text.secondary">
                          +{(new Date(span.startTime).getTime() - traceStartTime).toFixed(2)}ms
                        </Typography>
                        <Typography variant="caption" color="text.secondary">
                          {span.duration.toFixed(2)}ms
                        </Typography>
                      </TimelineOppositeContent>
                      <TimelineSeparator>
                        <TimelineDot color={getSpanColor(span) as any}>
                          <TimelineIcon />
                        </TimelineDot>
                        {index < sortedSpans.length - 1 && <TimelineConnector />}
                      </TimelineSeparator>
                      <TimelineContent>
                        <Typography variant="body1" fontWeight="bold">
                          {span.operationName}
                        </Typography>
                        <Typography variant="body2" color="text.secondary">
                          {span.service}
                        </Typography>
                        {span.tags?.error && (
                          <Typography variant="body2" color="error.main">
                            Error: {span.tags.error}
                          </Typography>
                        )}
                      </TimelineContent>
                    </TimelineItem>
                  ))}
                </Timeline>
              </CardContent>
            </Card>
          </Grid>

          {/* Span Details Table */}
          <Grid item xs={12}>
            <Card variant="outlined">
              <CardContent>
                <Typography variant="h6" gutterBottom>
                  Span Details
                </Typography>
                <TableContainer>
                  <Table size="small">
                    <TableHead>
                      <TableRow>
                        <TableCell>Operation</TableCell>
                        <TableCell>Service</TableCell>
                        <TableCell align="right">Duration</TableCell>
                        <TableCell align="right">Start Offset</TableCell>
                        <TableCell>Status</TableCell>
                        <TableCell>Tags</TableCell>
                      </TableRow>
                    </TableHead>
                    <TableBody>
                      {sortedSpans.map((span) => (
                        <TableRow key={span.spanId}>
                          <TableCell>
                            <Typography variant="body2">
                              {span.operationName}
                            </Typography>
                          </TableCell>
                          <TableCell>
                            <Chip size="small" label={span.service} variant="outlined" />
                          </TableCell>
                          <TableCell align="right">
                            <Typography
                              variant="body2"
                              color={span.duration > 500 ? 'warning.main' : 'text.primary'}
                            >
                              {span.duration.toFixed(2)}ms
                            </Typography>
                          </TableCell>
                          <TableCell align="right">
                            <Typography variant="body2">
                              +{(new Date(span.startTime).getTime() - traceStartTime).toFixed(2)}ms
                            </Typography>
                          </TableCell>
                          <TableCell>
                            <Chip
                              size="small"
                              label={span.status || 'ok'}
                              color={getSpanColor(span) as any}
                              variant="outlined"
                            />
                          </TableCell>
                          <TableCell>
                            {span.tags && Object.keys(span.tags).length > 0 && (
                              <Tooltip
                                title={
                                  <pre style={{ margin: 0 }}>
                                    {JSON.stringify(span.tags, null, 2)}
                                  </pre>
                                }
                              >
                                <Chip
                                  size="small"
                                  label={`${Object.keys(span.tags).length} tags`}
                                />
                              </Tooltip>
                            )}
                          </TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                </TableContainer>
              </CardContent>
            </Card>
          </Grid>
        </Grid>
      </DialogContent>
      <DialogActions>
        <Button onClick={onClose}>Close</Button>
      </DialogActions>
    </Dialog>
  );
};

const getStatusColor = (status: string) => {
  switch (status.toLowerCase()) {
    case 'ok':
    case 'success':
      return 'success';
    case 'error':
    case 'failed':
      return 'error';
    case 'timeout':
    case 'cancelled':
      return 'warning';
    default:
      return 'default';
  }
};

export default Traces;