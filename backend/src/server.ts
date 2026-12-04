import { Server } from 'node:http';
import { buildApp } from './app';
import { createApiContainer } from './container/createApiContainer';
import { createWorkerContainer, WorkerContainer } from './container/createWorkerContainer';

async function bootstrap(): Promise<void> {
  const container = createApiContainer();
  await container.initialize();

  let workerContainer: WorkerContainer | null = null;
  if (container.config.runInProcessWorker) {
    try {
      workerContainer = createWorkerContainer();
      await workerContainer.initialize();
      await workerContainer.workerManager.registerAll();
      console.log('[API] In-process pg-boss worker initialized and registered.');
    } catch (error) {
      await container.shutdown().catch(() => undefined);
      throw error;
    }
  }

  const app = buildApp(container);
  const port = container.config.port;

  const server: Server = app.listen(port, () => {
    console.log(`[API] Server listening on port ${port} (${container.config.nodeEnv})`);
  });

  let shuttingDown = false;
  const shutdown = async (signal: string): Promise<void> => {
    if (shuttingDown) {
      return;
    }
    shuttingDown = true;
    console.log(`[API] Received ${signal}. Shutting down gracefully...`);

    server.close(async () => {
      try {
        if (workerContainer) {
          await workerContainer.shutdown();
        }
        await container.shutdown();
        console.log('[API] Shutdown complete.');
        process.exit(0);
      } catch (error) {
        console.error('[API] Error during shutdown:', error);
        process.exit(1);
      }
    });
  };

  process.on('SIGINT', () => void shutdown('SIGINT'));
  process.on('SIGTERM', () => void shutdown('SIGTERM'));
}

bootstrap().catch((error) => {
  console.error('[API] Fatal startup error:', error);
  process.exit(1);
});
