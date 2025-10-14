import React, { useState } from 'react';
import {
  Box,
  Typography,
  Grid,
  Card,
  CardContent,
  CardActions,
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
  Collapse,
  Alert,
  LinearProgress,
  Dialog,
  DialogTitle,
  DialogContent,
  DialogActions,
} from '@mui/material';
import {
  ExpandMore as ExpandMoreIcon,
  ExpandLess as ExpandLessIcon,
  Refresh as RefreshIcon,
  OpenInNew as OpenInNewIcon,
  CheckCircle as HealthyIcon,
  Error as ErrorIcon,
  Warning as WarningIcon,
} from '@mui/icons-material';
import { format } from 'date-fns';

import { useServices, useServiceHealth } from '../hooks/useServices';
import { Service, ServiceHealth } from '../types';

const Services: React.FC = () => {
  const { services, isLoading, error, refetch } = useServices();
  const [expandedService, setExpandedService] = useState<string | null>(null);
  const [selectedService, setSelectedService] = useState<Service | null>(null);
  const [healthDialogOpen, setHealthDialogOpen] = useState(false);

  const getStatusColor = (status: string) => {
    switch (status) {
      case 'healthy':
        return 'success';
      case 'unhealthy':
        return 'error';
      case 'unknown':
        return 'warning';
      default:
        return 'default';
    }
  };

  const getStatusIcon = (status: string) => {
    switch (status) {
      case 'healthy':
        return <HealthyIcon color="success" />;
      case 'unhealthy':
        return <ErrorIcon color="error" />;
      case 'unknown':
        return <WarningIcon color="warning" />;
      default:
        return <WarningIcon color="disabled" />;
    }
  };

  const handleExpandClick = (serviceName: string) => {
    setExpandedService(expandedService === serviceName ? null : serviceName);
  };

  const handleHealthCheck = (service: Service) => {
    setSelectedService(service);
    setHealthDialogOpen(true);
  };

  if (isLoading) {
    return (
      <Box>
        <Typography variant="h4" gutterBottom>
          Services
        </Typography>
        <LinearProgress />
        <Typography sx={{ mt: 2 }}>Loading services...</Typography>
      </Box>
    );
  }

  if (error) {
    return (
      <Box>
        <Typography variant="h4" gutterBottom>
          Services
        </Typography>
        <Alert severity="error">
          Failed to load services. Please try again.
        </Alert>
      </Box>
    );
  }

  return (
    <Box>
      <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', mb: 3 }}>
        <Typography variant="h4">
          Services ({services.length})
        </Typography>
        <Button
          variant="outlined"
          startIcon={<RefreshIcon />}
          onClick={() => refetch()}
        >
          Refresh
        </Button>
      </Box>

      {/* Services Grid */}
      <Grid container spacing={3} sx={{ mb: 4 }}>
        {services.map((service) => (
          <Grid item xs={12} sm={6} md={4} key={service.name}>
            <Card>
              <CardContent>
                <Box sx={{ display: 'flex', alignItems: 'center', mb: 2 }}>
                  {getStatusIcon(service.status)}
                  <Typography variant="h6" sx={{ ml: 1, flexGrow: 1 }}>
                    {service.name}
                  </Typography>
                  <Chip
                    size="small"
                    label={service.status}
                    color={getStatusColor(service.status) as any}
                    variant="outlined"
                  />
                </Box>

                <Typography variant="body2" color="text.secondary" gutterBottom>
                  Version: {service.version}
                </Typography>

                <Box sx={{ display: 'flex', justifyContent: 'space-between', mb: 1 }}>
                  <Typography variant="body2">Response Time:</Typography>
                  <Typography variant="body2" fontWeight="bold">
                    {service.responseTime}ms
                  </Typography>
                </Box>

                <Box sx={{ display: 'flex', justifyContent: 'space-between', mb: 1 }}>
                  <Typography variant="body2">Error Rate:</Typography>
                  <Typography 
                    variant="body2" 
                    fontWeight="bold"
                    color={service.errorRate > 5 ? 'error.main' : 'text.primary'}
                  >
                    {service.errorRate.toFixed(2)}%
                  </Typography>
                </Box>

                <Box sx={{ display: 'flex', justifyContent: 'space-between', mb: 1 }}>
                  <Typography variant="body2">Uptime:</Typography>
                  <Typography variant="body2" fontWeight="bold">
                    {Math.floor(service.uptime / 3600)}h {Math.floor((service.uptime % 3600) / 60)}m
                  </Typography>
                </Box>

                <Typography variant="caption" color="text.secondary">
                  Last check: {format(new Date(service.lastHealthCheck), 'HH:mm:ss')}
                </Typography>
              </CardContent>

              <CardActions>
                <Button
                  size="small"
                  onClick={() => handleHealthCheck(service)}
                >
                  Health Details
                </Button>
                <Button
                  size="small"
                  startIcon={<OpenInNewIcon />}
                  onClick={() => window.open(service.url, '_blank')}
                >
                  Open
                </Button>
                <IconButton
                  size="small"
                  onClick={() => handleExpandClick(service.name)}
                >
                  {expandedService === service.name ? <ExpandLessIcon /> : <ExpandMoreIcon />}
                </IconButton>
              </CardActions>

              <Collapse in={expandedService === service.name} timeout="auto" unmountOnExit>
                <CardContent sx={{ pt: 0 }}>
                  <Typography variant="subtitle2" gutterBottom>
                    Service Details
                  </Typography>
                  <Typography variant="body2" color="text.secondary">
                    URL: {service.url}
                  </Typography>
                  <Typography variant="body2" color="text.secondary">
                    Started: {format(new Date(Date.now() - service.uptime * 1000), 'MMM dd, HH:mm')}
                  </Typography>
                </CardContent>
              </Collapse>
            </Card>
          </Grid>
        ))}
      </Grid>

      {/* Services Table */}
      <Card>
        <CardContent>
          <Typography variant="h6" gutterBottom>
            Services Overview
          </Typography>
          <TableContainer>
            <Table>
              <TableHead>
                <TableRow>
                  <TableCell>Service</TableCell>
                  <TableCell>Status</TableCell>
                  <TableCell>Version</TableCell>
                  <TableCell align="right">Response Time</TableCell>
                  <TableCell align="right">Error Rate</TableCell>
                  <TableCell align="right">Uptime</TableCell>
                  <TableCell>Last Check</TableCell>
                </TableRow>
              </TableHead>
              <TableBody>
                {services.map((service) => (
                  <TableRow key={service.name} hover>
                    <TableCell>
                      <Box sx={{ display: 'flex', alignItems: 'center' }}>
                        {getStatusIcon(service.status)}
                        <Typography sx={{ ml: 1 }}>{service.name}</Typography>
                      </Box>
                    </TableCell>
                    <TableCell>
                      <Chip
                        size="small"
                        label={service.status}
                        color={getStatusColor(service.status) as any}
                        variant="outlined"
                      />
                    </TableCell>
                    <TableCell>{service.version}</TableCell>
                    <TableCell align="right">{service.responseTime}ms</TableCell>
                    <TableCell align="right">
                      <Typography
                        color={service.errorRate > 5 ? 'error.main' : 'text.primary'}
                      >
                        {service.errorRate.toFixed(2)}%
                      </Typography>
                    </TableCell>
                    <TableCell align="right">
                      {Math.floor(service.uptime / 3600)}h {Math.floor((service.uptime % 3600) / 60)}m
                    </TableCell>
                    <TableCell>
                      {format(new Date(service.lastHealthCheck), 'MMM dd, HH:mm:ss')}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </TableContainer>
        </CardContent>
      </Card>

      {/* Health Details Dialog */}
      <ServiceHealthDialog
        service={selectedService}
        open={healthDialogOpen}
        onClose={() => setHealthDialogOpen(false)}
      />
    </Box>
  );
};

interface ServiceHealthDialogProps {
  service: Service | null;
  open: boolean;
  onClose: () => void;
}

const ServiceHealthDialog: React.FC<ServiceHealthDialogProps> = ({
  service,
  open,
  onClose,
}) => {
  const { health, isLoading } = useServiceHealth(service?.name || '');

  if (!service) return null;

  return (
    <Dialog open={open} onClose={onClose} maxWidth="md" fullWidth>
      <DialogTitle>
        Health Details - {service.name}
      </DialogTitle>
      <DialogContent>
        {isLoading ? (
          <LinearProgress />
        ) : health ? (
          <Box>
            <Box sx={{ mb: 2 }}>
              <Chip
                label={health.status}
                color={health.status === 'up' ? 'success' : 'error'}
                variant="outlined"
              />
              <Typography variant="body2" color="text.secondary" sx={{ mt: 1 }}>
                Last updated: {format(new Date(health.timestamp), 'MMM dd, yyyy HH:mm:ss')}
              </Typography>
            </Box>

            <Typography variant="h6" gutterBottom>
              Health Checks
            </Typography>
            <TableContainer component={Paper} variant="outlined">
              <Table size="small">
                <TableHead>
                  <TableRow>
                    <TableCell>Check</TableCell>
                    <TableCell>Status</TableCell>
                    <TableCell>Duration</TableCell>
                    <TableCell>Message</TableCell>
                  </TableRow>
                </TableHead>
                <TableBody>
                  {health.checks.map((check, index) => (
                    <TableRow key={index}>
                      <TableCell>{check.name}</TableCell>
                      <TableCell>
                        <Chip
                          size="small"
                          label={check.status}
                          color={
                            check.status === 'pass' ? 'success' :
                            check.status === 'fail' ? 'error' : 'warning'
                          }
                          variant="outlined"
                        />
                      </TableCell>
                      <TableCell>{check.duration}ms</TableCell>
                      <TableCell>{check.message || '-'}</TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </TableContainer>
          </Box>
        ) : (
          <Alert severity="error">
            Failed to load health details for {service.name}
          </Alert>
        )}
      </DialogContent>
      <DialogActions>
        <Button onClick={onClose}>Close</Button>
      </DialogActions>
    </Dialog>
  );
};

export default Services;