// =============================================================================
// src/server/index.ts
// Socket.io Server Entry Point — Future Gadget Lab Real-time Engine
// Called by Docker CMD and the standalone server process.
// El Psy Kongroo.
// =============================================================================

import { createSocketServer } from "./socket";

// ---------------------------------------------------------------------------
// Bootstrap
// ---------------------------------------------------------------------------

// Hosting platforms such as Render inject PORT; locally SOCKET_PORT (or 3001) is used.
const PORT = Number(process.env.PORT ?? process.env.SOCKET_PORT ?? 3001);

console.info(`
╔══════════════════════════════════════════════════╗
║     STEINS;GATE: READING STEINER                 ║
║     Future Gadget Lab — Real-time Engine         ║
╚══════════════════════════════════════════════════╝
`);

const io = createSocketServer(PORT);

// ---------------------------------------------------------------------------
// Graceful shutdown
// ---------------------------------------------------------------------------

const shutdown = async (signal: string) => {
  console.info(`\n[Server] ${signal} received — shutting down gracefully...`);

  await new Promise<void>((resolve) => {
    io.close(() => {
      console.info("[Server] Socket.io server closed");
      resolve();
    });
  });

  process.exit(0);
};

process.on("SIGTERM", () => void shutdown("SIGTERM"));
process.on("SIGINT",  () => void shutdown("SIGINT"));

process.on("uncaughtException", (err) => {
  console.error("[Server] Uncaught exception:", err);
  void shutdown("uncaughtException");
});

process.on("unhandledRejection", (reason) => {
  console.error("[Server] Unhandled rejection:", reason);
  void shutdown("unhandledRejection");
});

export { io };