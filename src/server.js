import cluster from "node:cluster";
import os from "node:os";
import app from "./app.js";
import { closeAllDatabases, connectAllDatabases } from "./config/databases.js";
import { env } from "./config/env.js";
import { initModels } from "./models/index.js";

async function startWorker() {
  try {
    await connectAllDatabases();
    initModels();
    const tag = cluster.isWorker ? `worker-${cluster.worker.id} (pid ${process.pid})` : `single (pid ${process.pid})`;
    console.log(`[DB] [${tag}] Connected all 4 databases: siona, swati, sudhi, vilaano`);

    const server = app.listen(env.port, () => {
      console.log(`[API] [${tag}] Listening on http://localhost:${env.port}`);
    });

    const shutdown = (signal) => {
      console.log(`[API] [${tag}] ${signal} received, closing server and DB connections...`);
      server.close(async () => {
        await closeAllDatabases();
        process.exit(0);
      });
    };

    process.on("SIGINT", () => shutdown("SIGINT"));
    process.on("SIGTERM", () => shutdown("SIGTERM"));
  } catch (err) {
    console.error("[BOOT] Worker failed to start ERP backend:", err);
    process.exit(1);
  }
}

function startClusterPrimary() {
  cluster.schedulingPolicy = cluster.SCHED_RR;
  const cpuCount = os.availableParallelism();
  const workerCount = env.clusterWorkers > 0 ? env.clusterWorkers : cpuCount;

  console.log(
    `[CLUSTER] Primary pid ${process.pid} spawning ${workerCount} worker(s) (CPUs available: ${cpuCount})`,
  );

  for (let i = 0; i < workerCount; i += 1) {
    cluster.fork();
  }

  let shuttingDown = false;

  cluster.on("exit", (worker, code, signal) => {
    if (shuttingDown) return;
    console.warn(
      `[CLUSTER] Worker ${worker.id} (pid ${worker.process.pid}) exited (code=${code}, signal=${signal}). Respawning...`,
    );
    cluster.fork();
  });

  const stopAll = (signal) => {
    if (shuttingDown) return;
    shuttingDown = true;
    console.log(`[CLUSTER] Primary received ${signal}, shutting down workers...`);
    for (const worker of Object.values(cluster.workers || {})) {
      worker?.process?.kill(signal);
    }
    setTimeout(() => process.exit(0), 3000).unref();
  };

  process.on("SIGINT", () => stopAll("SIGINT"));
  process.on("SIGTERM", () => stopAll("SIGTERM"));
}

if (env.clusterEnabled && cluster.isPrimary) {
  startClusterPrimary();
} else {
  startWorker();
}
