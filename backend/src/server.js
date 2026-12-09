const { createApp } = require('./app');
const { createPostgresRepo } = require('./repo/postgres');
const { createMemoryRepo } = require('./repo/memory');

const PORT = Number(process.env.PORT || 5000);

async function main() {
  const repo = process.env.STORAGE === 'memory' ? createMemoryRepo() : await createPostgresRepo();
  const app = createApp(repo);
  const server = app.listen(PORT, () => {
    console.log(`StudyMate Lite API ${process.env.APP_VERSION || 'v1'} listening on :${PORT}`);
  });

  // Graceful shutdown so Kubernetes rolling updates don't drop requests
  const shutdown = () => {
    console.log('Shutting down...');
    server.close(async () => {
      if (repo.close) await repo.close();
      process.exit(0);
    });
  };
  process.on('SIGTERM', shutdown);
  process.on('SIGINT', shutdown);
}

main().catch((err) => {
  console.error('Fatal startup error:', err);
  process.exit(1);
});
