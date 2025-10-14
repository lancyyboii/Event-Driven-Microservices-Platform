import { io, Socket } from 'socket.io-client';
import { EventLog, Metric, ServiceHealth } from '../types';

class WebSocketService {
  private socket: Socket | null = null;
  private reconnectAttempts = 0;
  private maxReconnectAttempts = 5;
  private reconnectDelay = 1000;

  connect(url: string = 'http://localhost:4000'): void {
    if (this.socket?.connected) {
      return;
    }

    this.socket = io(url, {
      transports: ['websocket'],
      autoConnect: true,
      reconnection: true,
      reconnectionAttempts: this.maxReconnectAttempts,
      reconnectionDelay: this.reconnectDelay,
    });

    this.setupEventListeners();
  }

  disconnect(): void {
    if (this.socket) {
      this.socket.disconnect();
      this.socket = null;
    }
  }

  private setupEventListeners(): void {
    if (!this.socket) return;

    this.socket.on('connect', () => {
      console.log('WebSocket connected');
      this.reconnectAttempts = 0;
    });

    this.socket.on('disconnect', (reason) => {
      console.log('WebSocket disconnected:', reason);
    });

    this.socket.on('connect_error', (error) => {
      console.error('WebSocket connection error:', error);
      this.reconnectAttempts++;
      
      if (this.reconnectAttempts >= this.maxReconnectAttempts) {
        console.error('Max reconnection attempts reached');
      }
    });

    this.socket.on('reconnect', (attemptNumber) => {
      console.log(`WebSocket reconnected after ${attemptNumber} attempts`);
      this.reconnectAttempts = 0;
    });
  }

  // Event Stream Subscriptions
  subscribeToEvents(callback: (event: EventLog) => void): void {
    if (!this.socket) return;
    this.socket.on('new_event', callback);
  }

  unsubscribeFromEvents(): void {
    if (!this.socket) return;
    this.socket.off('new_event');
  }

  subscribeToEventsByService(service: string, callback: (event: EventLog) => void): void {
    if (!this.socket) return;
    this.socket.emit('subscribe_service_events', service);
    this.socket.on(`service_event_${service}`, callback);
  }

  unsubscribeFromEventsByService(service: string): void {
    if (!this.socket) return;
    this.socket.emit('unsubscribe_service_events', service);
    this.socket.off(`service_event_${service}`);
  }

  // Metrics Subscriptions
  subscribeToMetrics(callback: (metrics: Metric[]) => void): void {
    if (!this.socket) return;
    this.socket.on('metrics_update', callback);
  }

  unsubscribeFromMetrics(): void {
    if (!this.socket) return;
    this.socket.off('metrics_update');
  }

  subscribeToServiceMetrics(service: string, callback: (metrics: Metric[]) => void): void {
    if (!this.socket) return;
    this.socket.emit('subscribe_service_metrics', service);
    this.socket.on(`service_metrics_${service}`, callback);
  }

  unsubscribeFromServiceMetrics(service: string): void {
    if (!this.socket) return;
    this.socket.emit('unsubscribe_service_metrics', service);
    this.socket.off(`service_metrics_${service}`);
  }

  // Health Status Subscriptions
  subscribeToHealthUpdates(callback: (health: ServiceHealth) => void): void {
    if (!this.socket) return;
    this.socket.on('health_update', callback);
  }

  unsubscribeFromHealthUpdates(): void {
    if (!this.socket) return;
    this.socket.off('health_update');
  }

  // Trace Updates
  subscribeToTraceUpdates(callback: (trace: any) => void): void {
    if (!this.socket) return;
    this.socket.on('trace_update', callback);
  }

  unsubscribeFromTraceUpdates(): void {
    if (!this.socket) return;
    this.socket.off('trace_update');
  }

  // System Alerts
  subscribeToAlerts(callback: (alert: {
    level: 'info' | 'warning' | 'error';
    message: string;
    service?: string;
    timestamp: string;
  }) => void): void {
    if (!this.socket) return;
    this.socket.on('system_alert', callback);
  }

  unsubscribeFromAlerts(): void {
    if (!this.socket) return;
    this.socket.off('system_alert');
  }

  // Utility methods
  isConnected(): boolean {
    return this.socket?.connected || false;
  }

  getConnectionState(): string {
    if (!this.socket) return 'disconnected';
    return this.socket.connected ? 'connected' : 'disconnected';
  }

  // Send custom events
  emit(event: string, data?: any): void {
    if (!this.socket) return;
    this.socket.emit(event, data);
  }

  // Listen to custom events
  on(event: string, callback: (...args: any[]) => void): void {
    if (!this.socket) return;
    this.socket.on(event, callback);
  }

  off(event: string, callback?: (...args: any[]) => void): void {
    if (!this.socket) return;
    this.socket.off(event, callback);
  }
}

// Create singleton instance
const webSocketService = new WebSocketService();

export default webSocketService;