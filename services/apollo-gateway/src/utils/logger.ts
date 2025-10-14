import pino from 'pino';
import { config } from '../config';

const loggerOptions: any = {
  level: config.logging.level,
  formatters: {
    level: (label: string) => {
      return { level: label };
    },
  },
  timestamp: pino.stdTimeFunctions.isoTime,
  base: {
    service: 'apollo-gateway',
    environment: config.environment,
  },
};

if (config.logging.prettyPrint) {
  loggerOptions.transport = {
    target: 'pino-pretty',
    options: {
      colorize: true
    }
  };
}

const logger = pino(loggerOptions);

export default logger;