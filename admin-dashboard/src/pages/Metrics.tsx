import React, { useState, useEffect } from 'react';
import {
  Box,
  Typography,
  Card,
  CardContent,
  Grid,
  Select,
  MenuItem,
  FormControl,
  InputLabel,
  Button,
  Chip,
  Alert,
  LinearProgress,
  Stack,
  ToggleButton,
  ToggleButtonGroup,
} from '@mui/material';
import {
  Refresh as RefreshIcon,
  TrendingUp as TrendingUpIcon,
  Speed as SpeedIcon,
  Memory as MemoryIcon,
  Storage as StorageIcon,
} from '@mui/icons-material';
import {
  LineChart,
  Line,
  AreaChart,
  Area,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
  ResponsiveContainer,
  PieChart,
  Pie,
  Cell,
} from 'recharts';
import { format, subHours, subDays } from 'date-fns';
import { useQuery } from 'react-query';

import { apiService } from '../services/api';
import { Metric } from '../types';

const Metrics: React.FC = () => {
  const [timeRange, setTimeRange] = useState('1h');
  const [selectedService, setSelectedService] = useState('');
  const [metricType, setMetricType] = useState('all');

  const {
    data: metrics = [],
    isLoading,
    error,
    refetch,
  } = useQuery(
    ['metrics', timeRange, selectedService, metricType],
    () => apiService.getMetrics({
      metric: metricType || undefined,
      service: selectedService || undefined,
      step: '1m',
    }),
    {
      refetchInterval: 30000, // Refresh every 30 seconds
    }
  );

  const {
    data: services = [],
  } = useQuery('services', apiService.getServices);

  // Process metrics data for charts
  const processedMetrics = React.useMemo(() => {
    const grouped = metrics.reduce((acc, metric) => {
      const key = `${metric.labels.service || 'unknown'}_${metric.name}`;
      if (!acc[key]) {
        acc[key] = [];
      }
      acc[key].push({
        ...metric,
        timestamp: new Date(metric.timestamp).getTime(),
        formattedTime: format(new Date(metric.timestamp), 'HH:mm'),
      });
      return acc;
    }, {} as Record<string, any[]>);

    // Sort by timestamp
    Object.keys(grouped).forEach(key => {
      grouped[key].sort((a, b) => a.timestamp - b.timestamp);
    });

    return grouped;
  }, [metrics]);

  // Calculate aggregated statistics
  const stats = React.useMemo(() => {
    const now = Date.now();
    const recentMetrics = metrics.filter(m => 
      now - new Date(m.timestamp).getTime() < 5 * 60 * 1000 // Last 5 minutes
    );

    const responseTimeMetrics = recentMetrics.filter(m => m.name === 'response_time');
    const errorRateMetrics = recentMetrics.filter(m => m.name === 'error_rate');
    const throughputMetrics = recentMetrics.filter(m => m.name === 'throughput');
    const cpuMetrics = recentMetrics.filter(m => m.name === 'cpu_usage');
    const memoryMetrics = recentMetrics.filter(m => m.name === 'memory_usage');

    return {
      avgResponseTime: responseTimeMetrics.length > 0 
        ? responseTimeMetrics.reduce((sum, m) => sum + m.value, 0) / responseTimeMetrics.length 
        : 0,
      avgErrorRate: errorRateMetrics.length > 0 
        ? errorRateMetrics.reduce((sum, m) => sum + m.value, 0) / errorRateMetrics.length 
        : 0,
      totalThroughput: throughputMetrics.reduce((sum, m) => sum + m.value, 0),
      avgCpuUsage: cpuMetrics.length > 0 
        ? cpuMetrics.reduce((sum, m) => sum + m.value, 0) / cpuMetrics.length 
        : 0,
      avgMemoryUsage: memoryMetrics.length > 0 
        ? memoryMetrics.reduce((sum, m) => sum + m.value, 0) / memoryMetrics.length 
        : 0,
    };
  }, [metrics]);

  // Prepare chart data
  const responseTimeData = React.useMemo(() => {
    const timePoints = new Set<string>();
    const serviceData: Record<string, Record<string, number>> = {};

    Object.entries(processedMetrics).forEach(([key, data]) => {
      if (key.includes('response_time')) {
        const service = key.split('_')[0];
        data.forEach(point => {
          timePoints.add(point.formattedTime);
          if (!serviceData[service]) serviceData[service] = {};
          serviceData[service][point.formattedTime] = point.value;
        });
      }
    });

    return Array.from(timePoints).sort().map(time => {
      const point: any = { time };
      Object.keys(serviceData).forEach(service => {
        point[service] = serviceData[service][time] || null;
      });
      return point;
    });
  }, [processedMetrics]);

  const throughputData = React.useMemo(() => {
    const timePoints = new Set<string>();
    const serviceData: Record<string, Record<string, number>> = {};

    Object.entries(processedMetrics).forEach(([key, data]) => {
      if (key.includes('throughput')) {
        const service = key.split('_')[0];
        data.forEach(point => {
          timePoints.add(point.formattedTime);
          if (!serviceData[service]) serviceData[service] = {};
          serviceData[service][point.formattedTime] = point.value;
        });
      }
    });

    return Array.from(timePoints).sort().map(time => {
      const point: any = { time };
      Object.keys(serviceData).forEach(service => {
        point[service] = serviceData[service][time] || 0;
      });
      return point;
    });
  }, [processedMetrics]);

  const errorRateData = React.useMemo(() => {
    const serviceErrors: Record<string, number> = {};
    
    Object.entries(processedMetrics).forEach(([key, data]) => {
      if (key.includes('error_rate')) {
        const service = key.split('_')[0];
        const avgError = data.length > 0 
          ? data.reduce((sum, point) => sum + point.value, 0) / data.length 
          : 0;
        serviceErrors[service] = avgError;
      }
    });

    return Object.entries(serviceErrors).map(([service, errorRate]) => ({
      service,
      errorRate: Number(errorRate.toFixed(2)),
    }));
  }, [processedMetrics]);

  const resourceUsageData = React.useMemo(() => {
    const latest: Record<string, { cpu: number; memory: number }> = {};

    Object.entries(processedMetrics).forEach(([key, data]) => {
      if (data.length === 0) return;
      
      const service = key.split('_')[0];
      const latestPoint = data[data.length - 1];
      
      if (!latest[service]) latest[service] = { cpu: 0, memory: 0 };
      
      if (key.includes('cpu_usage')) {
        latest[service].cpu = latestPoint.value;
      } else if (key.includes('memory_usage')) {
        latest[service].memory = latestPoint.value;
      }
    });

    return Object.entries(latest).map(([service, usage]) => ({
      service,
      cpu: Number(usage.cpu.toFixed(1)),
      memory: Number(usage.memory.toFixed(1)),
    }));
  }, [processedMetrics]);

  const colors = ['#8884d8', '#82ca9d', '#ffc658', '#ff7300', '#00ff00', '#ff00ff'];

  return (
    <Box>
      <>
        <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', mb: 3 }}>
        <Typography variant="h4">
          Metrics & Performance
        </Typography>
        <Stack direction="row" spacing={2}>
          <FormControl size="small" sx={{ minWidth: 120 }}>
            <InputLabel>Time Range</InputLabel>
            <Select
              value={timeRange}
              label="Time Range"
              onChange={(e) => setTimeRange(e.target.value)}
            >
              <MenuItem value="15m">Last 15 minutes</MenuItem>
              <MenuItem value="1h">Last hour</MenuItem>
              <MenuItem value="6h">Last 6 hours</MenuItem>
              <MenuItem value="24h">Last 24 hours</MenuItem>
              <MenuItem value="7d">Last 7 days</MenuItem>
            </Select>
          </FormControl>
          <FormControl size="small" sx={{ minWidth: 120 }}>
            <InputLabel>Service</InputLabel>
            <Select
              value={selectedService}
              label="Service"
              onChange={(e) => setSelectedService(e.target.value)}
            >
              <MenuItem value="">All Services</MenuItem>
              {services.map((service) => (
                <MenuItem key={service.name} value={service.name}>
                  {service.name}
                </MenuItem>
              ))}
            </Select>
          </FormControl>
          <Button
            variant="outlined"
            startIcon={<RefreshIcon />}
            onClick={() => refetch()}
          >
            Refresh
          </Button>
        </Stack>
      </Box>

      {isLoading && <LinearProgress sx={{ mb: 2 }} />}
      
      {error && (
        <Alert severity="error" sx={{ mb: 2 }}>
          Failed to load metrics. Please try again.
        </Alert>
      )}

      {/* Key Metrics Cards */}
      <Grid container spacing={3} sx={{ mb: 4 }}>
        <Grid item xs={12} sm={6} md={3}>
          <Card>
            <CardContent>
              <Box sx={{ display: 'flex', alignItems: 'center', mb: 1 }}>
                <SpeedIcon color="primary" sx={{ mr: 1 }} />
                <Typography color="text.secondary" variant="body2">
                  Avg Response Time
                </Typography>
              </Box>
              <Typography variant="h4">
                {stats.avgResponseTime.toFixed(0)}ms
              </Typography>
              <Typography variant="body2" color={stats.avgResponseTime > 500 ? 'error.main' : 'success.main'}>
                {stats.avgResponseTime > 500 ? 'High' : 'Normal'}
              </Typography>
            </CardContent>
          </Card>
        </Grid>
        <Grid item xs={12} sm={6} md={3}>
          <Card>
            <CardContent>
              <Box sx={{ display: 'flex', alignItems: 'center', mb: 1 }}>
                <TrendingUpIcon color="error" sx={{ mr: 1 }} />
                <Typography color="text.secondary" variant="body2">
                  Error Rate
                </Typography>
              </Box>
              <Typography variant="h4" color={stats.avgErrorRate > 5 ? 'error.main' : 'text.primary'}>
                {stats.avgErrorRate.toFixed(2)}%
              </Typography>
              <Typography variant="body2" color={stats.avgErrorRate > 5 ? 'error.main' : 'success.main'}>
                {stats.avgErrorRate > 5 ? 'High' : 'Normal'}
              </Typography>
            </CardContent>
          </Card>
        </Grid>
        <Grid item xs={12} sm={6} md={3}>
          <Card>
            <CardContent>
              <Box sx={{ display: 'flex', alignItems: 'center', mb: 1 }}>
                <MemoryIcon color="warning" sx={{ mr: 1 }} />
                <Typography color="text.secondary" variant="body2">
                  CPU Usage
                </Typography>
              </Box>
              <Typography variant="h4" color={stats.avgCpuUsage > 80 ? 'error.main' : 'text.primary'}>
                {stats.avgCpuUsage.toFixed(1)}%
              </Typography>
              <Typography variant="body2" color={stats.avgCpuUsage > 80 ? 'error.main' : 'success.main'}>
                {stats.avgCpuUsage > 80 ? 'High' : 'Normal'}
              </Typography>
            </CardContent>
          </Card>
        </Grid>
        <Grid item xs={12} sm={6} md={3}>
          <Card>
            <CardContent>
              <Box sx={{ display: 'flex', alignItems: 'center', mb: 1 }}>
                <StorageIcon color="info" sx={{ mr: 1 }} />
                <Typography color="text.secondary" variant="body2">
                  Memory Usage
                </Typography>
              </Box>
              <Typography variant="h4" color={stats.avgMemoryUsage > 80 ? 'error.main' : 'text.primary'}>
                {stats.avgMemoryUsage.toFixed(1)}%
              </Typography>
              <Typography variant="body2" color={stats.avgMemoryUsage > 80 ? 'error.main' : 'success.main'}>
                {stats.avgMemoryUsage > 80 ? 'High' : 'Normal'}
              </Typography>
            </CardContent>
          </Card>
        </Grid>
      </Grid>

      {/* Charts */}
      <Grid container spacing={3}>
        {/* Response Time Chart */}
        <Grid item xs={12} lg={6}>
          <Card>
            <CardContent>
              <Typography variant="h6" gutterBottom>
                Response Time Trends
              </Typography>
              <ResponsiveContainer width="100%" height={300}>
                <LineChart data={responseTimeData}>
                  <CartesianGrid strokeDasharray="3 3" />
                  <XAxis dataKey="time" />
                  <YAxis />
                  <Tooltip />
                  <Legend />
                  {Object.keys(responseTimeData[0] || {})
                    .filter(key => key !== 'time')
                    .map((service, index) => (
                      <Line
                        key={service}
                        type="monotone"
                        dataKey={service}
                        stroke={colors[index % colors.length]}
                        strokeWidth={2}
                        connectNulls={false}
                      />
                    ))}
                </LineChart>
              </ResponsiveContainer>
            </CardContent>
          </Card>
        </Grid>

        {/* Throughput Chart */}
        <Grid item xs={12} lg={6}>
          <Card>
            <CardContent>
              <Typography variant="h6" gutterBottom>
                Throughput (Requests/sec)
              </Typography>
              <ResponsiveContainer width="100%" height={300}>
                <AreaChart data={throughputData}>
                  <CartesianGrid strokeDasharray="3 3" />
                  <XAxis dataKey="time" />
                  <YAxis />
                  <Tooltip />
                  <Legend />
                  {Object.keys(throughputData[0] || {})
                    .filter(key => key !== 'time')
                    .map((service, index) => (
                      <Area
                        key={service}
                        type="monotone"
                        dataKey={service}
                        stackId="1"
                        stroke={colors[index % colors.length]}
                        fill={colors[index % colors.length]}
                        fillOpacity={0.6}
                      />
                    ))}
                </AreaChart>
              </ResponsiveContainer>
            </CardContent>
          </Card>
        </Grid>

        {/* Error Rate Chart */}
        <Grid item xs={12} lg={6}>
          <Card>
            <CardContent>
              <Typography variant="h6" gutterBottom>
                Error Rate by Service
              </Typography>
              <ResponsiveContainer width="100%" height={300}>
                <BarChart data={errorRateData}>
                  <CartesianGrid strokeDasharray="3 3" />
                  <XAxis dataKey="service" />
                  <YAxis />
                  <Tooltip />
                  <Bar dataKey="errorRate" fill="#ff7300" />
                </BarChart>
              </ResponsiveContainer>
            </CardContent>
          </Card>
        </Grid>

        {/* Resource Usage Chart */}
        <Grid item xs={12} lg={6}>
          <Card>
            <CardContent>
              <Typography variant="h6" gutterBottom>
                Resource Usage by Service
              </Typography>
              <ResponsiveContainer width="100%" height={300}>
                <BarChart data={resourceUsageData}>
                  <CartesianGrid strokeDasharray="3 3" />
                  <XAxis dataKey="service" />
                  <YAxis />
                  <Tooltip />
                  <Legend />
                  <Bar dataKey="cpu" fill="#8884d8" name="CPU %" />
                  <Bar dataKey="memory" fill="#82ca9d" name="Memory %" />
                </BarChart>
              </ResponsiveContainer>
            </CardContent>
          </Card>
        </Grid>

        {/* Service Health Distribution */}
        <Grid item xs={12}>
          <Card>
            <CardContent>
              <Typography variant="h6" gutterBottom>
                Service Health Distribution
              </Typography>
              <Grid container spacing={2}>
                {services.map((service) => (
                  <Grid item xs={12} sm={6} md={4} lg={3} key={service.name}>
                    <Card variant="outlined">
                      <CardContent>
                        <Typography variant="subtitle1" gutterBottom>
                          {service.name}
                        </Typography>
                        <Box sx={{ display: 'flex', justifyContent: 'space-between', mb: 1 }}>
                          <Typography variant="body2">Status:</Typography>
                          <Chip
                            size="small"
                            label={service.status}
                            color={
                              service.status === 'healthy' ? 'success' :
                              service.status === 'unhealthy' ? 'error' : 'warning'
                            }
                            variant="outlined"
                          />
                        </Box>
                        <Box sx={{ display: 'flex', justifyContent: 'space-between', mb: 1 }}>
                          <Typography variant="body2">Response:</Typography>
                          <Typography variant="body2">{service.responseTime}ms</Typography>
                        </Box>
                        <Box sx={{ display: 'flex', justifyContent: 'space-between', mb: 1 }}>
                          <Typography variant="body2">Error Rate:</Typography>
                          <Typography 
                            variant="body2"
                            color={service.errorRate > 5 ? 'error.main' : 'text.primary'}
                          >
                            {service.errorRate.toFixed(2)}%
                          </Typography>
                        </Box>
                        <Box sx={{ display: 'flex', justifyContent: 'space-between' }}>
                          <Typography variant="body2">Uptime:</Typography>
                          <Typography variant="body2">
                            {Math.floor(service.uptime / 3600)}h {Math.floor((service.uptime % 3600) / 60)}m
                          </Typography>
                        </Box>
                      </CardContent>
                    </Card>
                  </Grid>
                ))}
              </Grid>
            </CardContent>
          </Card>
        </Grid>
      </Grid>
      </>
    </Box>
  );
};

export default Metrics;