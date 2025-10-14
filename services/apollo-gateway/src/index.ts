import { gatewayServer } from './server';
import logger from './utils/logger';

// Start the Apollo Gateway
async function main() {
  try {
    logger.info('Starting Apollo Gateway...');
    await gatewayServer.start();
  } catch (error) {
    logger.error('Failed to start Apollo Gateway', {
      error: error instanceof Error ? error.message : 'Unknown error',
      stack: error instanceof Error ? error.stack : undefined,
    });
    process.exit(1);
  }
}

// Run the main function
main();