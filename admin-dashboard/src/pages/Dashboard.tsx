import React from 'react';
import {
  Grid,
  Card,
  CardContent,
  Typography,
  Box,
  Chip,
  LinearProgress,
  Alert,
  Paper,
  List,
  ListItem,
  ListItemText,
  ListItemIcon,
  Avatar,
} from '@mui/material';
import {
  CheckCircle as HealthyIcon,
  Error as ErrorIcon,
  Warning as WarningIcon,
  Speed as SpeedIcon,
  TrendingUp as TrendingUpIcon,
  People as PeopleIcon,
  ShoppingCart as OrdersIcon,
  AttachMoney as RevenueIcon,
} from '@mui/icons-material';
import { useQuery } from 'react-query';

import { useServices } from '../hooks/useServices';
import { useEvents } from '../hooks/useEvents';
import apiService from '../services/api';

const Dashboard: React.FC = () => {
  const { services, isLoading: servicesLoading, getServiceStats } = useServices();
  const { getEventStats } = useEvents({ limit: 100, realTime: true });
  
  const { data: systemStatus, isLoading: systemLoading } = useQuery(
    'system-status',
    apiService.getSystemStatus,
    { refetchInterval: 30000 }
  );

  const { data: analyticsOverview, isLoading: analyticsLoading } = useQuery(
    'analytics-overview',
    apiService.getAnalyticsOverview,
    { refetchInterval: 60000 }
  );

  const serviceStats = getServiceStats();
  const eventStats = getEventStats();

  const getStatusColor = (status: string) => {
    switch (status) {
      case 'healthy':
      case 'up':
        return 'success';
      case 'unhealthy':
      case 'down':
        return 'error';
      case 'degraded':
        return 'warning';
      default:
        return 'default';
    }
  };

  const getStatusIcon = (status: string) => {
    switch (status) {
      case 'healthy':
      case 'up':
        return <HealthyIcon color="success" />;
      case 'unhealthy':
      case 'down':
        return <ErrorIcon color="error" />;
      case 'degraded':
        return <WarningIcon color="warning" />;
      default:
        return <WarningIcon color="disabled" />;
    }
  };

  if (servicesLoading || systemLoading) {
    return (
      <Box sx={{ width: '100%' }}>
        <LinearProgress />
        <Typography sx={{ mt: 2 }}>Loading dashboard...</Typography>
      </Box>
    );
  }

  return (
    <Box>
      <Typography variant="h4" gutterBottom>
        System Dashboard
      </Typography>

      {/* System Health Alert */}
      {serviceStats.unhealthy > 0 && (
        <Alert severity="error" sx={{ mb: 3 }}>
          {serviceStats.unhealthy} service(s) are currently unhealthy. Please check the Services page for details.
        </Alert>
      )}

      {/* Overview Cards */}
      <Grid container spacing={3} sx={{ mb: 4 }}>
        <Grid item xs={12} sm={6} md={3}>
          <Card>
            <CardContent>
              <Box sx={{ display: 'flex', alignItems: 'center', mb: 1 }}>
                <Avatar sx={{ bgcolor: 'primary.main', mr: 2 }}>
                  <SpeedIcon />
                </Avatar>
                <Typography variant="h6">Services</Typography>
              </Box>
              <Typography variant="h4" color="primary">
                {serviceStats.total}
              </Typography>
              <Box sx={{ display: 'flex', gap: 1, mt: 1 }}>
                <Chip
                  size="small"
                  label={`${serviceStats.healthy} Healthy`}
                  color="success"
                  variant="outlined"
                />
                {serviceStats.unhealthy > 0 && (
                  <Chip
                    size="small"
                    label={`${serviceStats.unhealthy} Down`}
                    color="error"
                    variant="outlined"
                  />
                )}
              </Box>
            </CardContent>
          </Card>
        </Grid>

        <Grid item xs={12} sm={6} md={3}>
          <Card>
            <CardContent>
              <Box sx={{ display: 'flex', alignItems: 'center', mb: 1 }}>
                <Avatar sx={{ bgcolor: 'secondary.main', mr: 2 }}>
                  <TrendingUpIcon />
                </Avatar>
                <Typography variant="h6">Events (1h)</Typography>
              </Box>
              <Typography variant="h4" color="secondary">
                {eventStats.recentCount}
              </Typography>
              <Typography variant="body2" color="text.secondary">
                Total: {eventStats.total}
              </Typography>
            </CardContent>
          </Card>
        </Grid>

        {analyticsOverview && (
          <>
            <Grid item xs={12} sm={6} md={3}>
              <Card>
                <CardContent>
                  <Box sx={{ display: 'flex', alignItems: 'center', mb: 1 }}>
                    <Avatar sx={{ bgcolor: 'success.main', mr: 2 }}>
                      <PeopleIcon />
                    </Avatar>
                    <Typography variant="h6">Active Users</Typography>
                  </Box>
                  <Typography variant="h4" color="success.main">
                    {analyticsOverview.activeUsers.toLocaleString()}
                  </Typography>
                  <Typography variant="body2" color="text.secondary">
                    Total: {analyticsOverview.totalUsers.toLocaleString()}
                  </Typography>
                </CardContent>
              </Card>
            </Grid>

            <Grid item xs={12} sm={6} md={3}>
              <Card>
                <CardContent>
                  <Box sx={{ display: 'flex', alignItems: 'center', mb: 1 }}>
                    <Avatar sx={{ bgcolor: 'warning.main', mr: 2 }}>
                      <RevenueIcon />
                    </Avatar>
                    <Typography variant="h6">Revenue</Typography>
                  </Box>
                  <Typography variant="h4" color="warning.main">
                    ${analyticsOverview.totalRevenue.toLocaleString()}
                  </Typography>
                  <Typography variant="body2" color="text.secondary">
                    AOV: ${analyticsOverview.averageOrderValue.toFixed(2)}
                  </Typography>
                </CardContent>
              </Card>
            </Grid>
          </>
        )}
      </Grid>

      <Grid container spacing={3}>
        {/* Services Status */}
        <Grid item xs={12} md={6}>
          <Card>
            <CardContent>
              <Typography variant="h6" gutterBottom>
                Services Status
              </Typography>
              <List dense>
                {services.map((service) => (
                  <ListItem key={service.name}>
                    <ListItemIcon>
                      {getStatusIcon(service.status)}
                    </ListItemIcon>
                    <ListItemText
                      primary={service.name}
                      secondary={
                        <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
                          <Chip
                            size="small"
                            label={service.status}
                            color={getStatusColor(service.status) as any}
                            variant="outlined"
                          />
                          <Typography variant="caption">
                            {service.responseTime}ms
                          </Typography>
                        </Box>
                      }
                    />
                  </ListItem>
                ))}
              </List>
            </CardContent>
          </Card>
        </Grid>

        {/* Recent Events by Service */}
        <Grid item xs={12} md={6}>
          <Card>
            <CardContent>
              <Typography variant="h6" gutterBottom>
                Events by Service
              </Typography>
              <List dense>
                {Object.entries(eventStats.byService)
                  .sort(([, a], [, b]) => b - a)
                  .slice(0, 6)
                  .map(([service, count]) => (
                    <ListItem key={service}>
                      <ListItemText
                        primary={service}
                        secondary={`${count} events`}
                      />
                      <Chip
                        size="small"
                        label={count}
                        color="primary"
                        variant="outlined"
                      />
                    </ListItem>
                  ))}
              </List>
            </CardContent>
          </Card>
        </Grid>

        {/* System Information */}
        {systemStatus && (
          <Grid item xs={12}>
            <Card>
              <CardContent>
                <Typography variant="h6" gutterBottom>
                  System Information
                </Typography>
                <Grid container spacing={2}>
                  <Grid item xs={12} sm={4}>
                    <Paper sx={{ p: 2 }}>
                      <Typography variant="subtitle2" color="text.secondary">
                        Kafka
                      </Typography>
                      <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
                        <Chip
                          size="small"
                          label={systemStatus.kafka.status}
                          color={systemStatus.kafka.status === 'healthy' ? 'success' : 'error'}
                          variant="outlined"
                        />
                        <Typography variant="body2">
                          {systemStatus.kafka.topics} topics
                        </Typography>
                      </Box>
                    </Paper>
                  </Grid>
                  <Grid item xs={12} sm={4}>
                    <Paper sx={{ p: 2 }}>
                      <Typography variant="subtitle2" color="text.secondary">
                        MongoDB
                      </Typography>
                      <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
                        <Chip
                          size="small"
                          label={systemStatus.mongodb.status}
                          color={systemStatus.mongodb.status === 'healthy' ? 'success' : 'error'}
                          variant="outlined"
                        />
                        <Typography variant="body2">
                          {systemStatus.mongodb.collections} collections
                        </Typography>
                      </Box>
                    </Paper>
                  </Grid>
                  <Grid item xs={12} sm={4}>
                    <Paper sx={{ p: 2 }}>
                      <Typography variant="subtitle2" color="text.secondary">
                        Redis
                      </Typography>
                      <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
                        <Chip
                          size="small"
                          label={systemStatus.redis.status}
                          color={systemStatus.redis.status === 'healthy' ? 'success' : 'error'}
                          variant="outlined"
                        />
                        <Typography variant="body2">
                          {systemStatus.redis.memory}
                        </Typography>
                      </Box>
                    </Paper>
                  </Grid>
                </Grid>
              </CardContent>
            </Card>
          </Grid>
        )}
      </Grid>
    </Box>
  );
};

export default Dashboard;