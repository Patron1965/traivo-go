import http from "http";
import { Server as SocketIOServer } from "socket.io";
import app from "./app";
import { logger } from "./lib/logger";

const rawPort = process.env["PORT"];

if (!rawPort) {
  throw new Error(
    "PORT environment variable is required but was not provided.",
  );
}

const port = Number(rawPort);

if (Number.isNaN(port) || port <= 0) {
  throw new Error(`Invalid PORT value: "${rawPort}"`);
}

const server = http.createServer(app);

const io = new SocketIOServer(server, {
  cors: { origin: "*", methods: ["GET", "POST"] },
  path: "/api/ws",
  transports: ["websocket", "polling"],
});

// Expose socket.io globally so route handlers can emit events
(global as any).__socketIO = io;

io.on("connection", (socket) => {
  logger.info({ socketId: socket.id }, "Socket.IO client connected");

  socket.on("join_driver_room", (driverId: string) => {
    const room = `driver_${driverId}`;
    socket.join(room);
    logger.debug({ socketId: socket.id, driverId, room }, "Driver joined room");
  });

  socket.on("join_planner_room", (tenantId: string) => {
    const room = `planner_${tenantId}`;
    socket.join(room);
    logger.debug({ socketId: socket.id, tenantId, room }, "Planner joined room");
  });

  socket.on("disconnect", (reason) => {
    logger.debug({ socketId: socket.id, reason }, "Socket.IO client disconnected");
  });
});

server.listen(port, () => {
  logger.info({ port }, "Server listening");
});
