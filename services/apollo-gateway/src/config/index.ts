import dotenv from 'dotenv';

// Load environment variables
dotenv.config();

export interface GatewayConfig {
  port: number;
  host: string;
  environment: string;
  env: string;
  cors: {
    origins: string[];
    credentials: boolean;
  };
  rateLimit: {
    windowMs: number;
    max: number;
  };
  slowDown: {
    windowMs: number;
    delayAfter: number;
    delayMs: number;
  };
  jwt: {
    secret: string;
    expiresIn: string;
  };
  gateway: {
    pollIntervalMs: number;
  };
  graphql: {
    maxDepth: number;
    maxComplexity: number;
    introspection: boolean;
    playground: boolean;
    path: string;
  };
  services: {
    userService: {
      name: string;
      url: string;
    };
    productService: {
      name: string;
      url: string;
    };
    orderService: {
      name: string;
      url: string;
    };
    paymentService: {
      name: string;
      url: string;
    };
    notificationService: {
      name: string;
      url: string;
    };
    analyticsService: {
      name: string;
      url: string;
    };
  };
  subgraphs: {
    userService: {
      name: string;
      url: string;
    };
    productService: {
      name: string;
      url: string;
    };
    orderService: {
      name: string;
      url: string;
    };
    paymentService: {
      name: string;
      url: string;
    };
    notificationService: {
      name: string;
      url: string;
    };
    analyticsService: {
      name: string;
      url: string;
    };
  };
  debug: boolean;
  tracing: {
    enabled: boolean;
    serviceName: string;
    jaegerEndpoint: string;
  };
  metrics: {
    enabled: boolean;
    endpoint: string;
    port: number;
  };
  logging: {
    level: string;
    format: string;
    prettyPrint: boolean;
  };
  health: {
    enabled: boolean;
    endpoint: string;
  };
}

export const config: GatewayConfig = {
  port: parseInt(process.env['PORT'] || '4000', 10),
  host: process.env['HOST'] || '0.0.0.0',
  environment: process.env['NODE_ENV'] || 'development',
  env: process.env['NODE_ENV'] || 'development',

  cors: {
    origins: process.env['CORS_ORIGINS']?.split(',') || ['http://localhost:3000'],
    credentials: process.env['CORS_CREDENTIALS'] === 'true',
  },

  rateLimit: {
    windowMs: parseInt(process.env['RATE_LIMIT_WINDOW_MS'] || '900000', 10), // 15 minutes
    max: parseInt(process.env['RATE_LIMIT_MAX'] || '100', 10), // limit each IP to 100 requests per windowMs
  },

  slowDown: {
    windowMs: parseInt(process.env['SLOW_DOWN_WINDOW_MS'] || '900000', 10), // 15 minutes
    delayAfter: parseInt(process.env['SLOW_DOWN_DELAY_AFTER'] || '50', 10), // allow 50 requests per windowMs without delay
    delayMs: parseInt(process.env['SLOW_DOWN_DELAY_MS'] || '500', 10), // add 500ms delay per request after delayAfter
  },

  jwt: {
    secret: process.env['JWT_SECRET'] || 'your-secret-key',
    expiresIn: process.env['JWT_EXPIRES_IN'] || '1d',
  },

  gateway: {
    pollIntervalMs: parseInt(process.env['GATEWAY_POLL_INTERVAL_MS'] || '30000', 10), // 30 seconds
  },

  graphql: {
    maxDepth: parseInt(process.env['GRAPHQL_MAX_DEPTH'] || '10', 10),
    maxComplexity: parseInt(process.env['GRAPHQL_MAX_COMPLEXITY'] || '1000', 10),
    introspection: process.env['NODE_ENV'] !== 'production',
    playground: process.env['NODE_ENV'] !== 'production',
    path: process.env['GRAPHQL_PATH'] || '/graphql',
  },

  services: {
    userService: {
      name: 'users',
      url: process.env['USER_SERVICE_URL'] || 'http://localhost:3000',
    },
    productService: {
      name: 'products',
      url: process.env['PRODUCT_SERVICE_URL'] || 'http://localhost:3002',
    },
    orderService: {
      name: 'orders',
      url: process.env['ORDER_SERVICE_URL'] || 'http://localhost:3001',
    },
    paymentService: {
      name: 'payments',
      url: process.env['PAYMENT_SERVICE_URL'] || 'http://localhost:3003',
    },
    notificationService: {
      name: 'notifications',
      url: process.env['NOTIFICATION_SERVICE_URL'] || 'http://localhost:8004',
    },
    analyticsService: {
      name: 'analytics',
      url: process.env['ANALYTICS_SERVICE_URL'] || 'http://localhost:3005',
    },
  },

  subgraphs: {
    userService: {
      name: 'users',
      url: process.env['USER_SERVICE_URL'] || 'http://localhost:3000/graphql',
    },
    productService: {
      name: 'products',
      url: process.env['PRODUCT_SERVICE_URL'] || 'http://localhost:3002/graphql',
    },
    orderService: {
      name: 'orders',
      url: process.env['ORDER_SERVICE_URL'] || 'http://localhost:3001/graphql',
    },
    paymentService: {
      name: 'payments',
      url: process.env['PAYMENT_SERVICE_URL'] || 'http://localhost:3003/graphql',
    },
    notificationService: {
      name: 'notifications',
      url: process.env['NOTIFICATION_SERVICE_URL'] || 'http://localhost:8004/graphql',
    },
    analyticsService: {
      name: 'analytics',
      url: process.env['ANALYTICS_SERVICE_URL'] || 'http://localhost:3005/graphql',
    },
  },

  debug: process.env['NODE_ENV'] === 'development',

  tracing: {
    enabled: process.env['TRACING_ENABLED'] !== 'false',
    serviceName: process.env['JAEGER_SERVICE_NAME'] || 'apollo-gateway',
    jaegerEndpoint: process.env['JAEGER_ENDPOINT'] || 'http://localhost:14268/api/traces',
  },

  metrics: {
    enabled: process.env['METRICS_ENABLED'] !== 'false',
    endpoint: process.env['METRICS_ENDPOINT'] || '/metrics',
    port: parseInt(process.env['METRICS_PORT'] || '9091', 10),
  },

  logging: {
    level: process.env['LOG_LEVEL'] || 'info',
    format: process.env['LOG_FORMAT'] || 'json',
    prettyPrint: process.env['NODE_ENV'] === 'development',
  },

  health: {
    enabled: process.env['HEALTH_CHECK_ENABLED'] !== 'false',
    endpoint: process.env['HEALTH_CHECK_ENDPOINT'] || '/health',
  },
};

export default config;