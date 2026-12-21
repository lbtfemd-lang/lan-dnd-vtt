import fs from "node:fs";
import path from "node:path";
import { ZipArchive } from "archiver";
import Fastify from "fastify";
import cors from "@fastify/cors";
import multipart from "@fastify/multipart";
import fastifyStatic from "@fastify/static";
import { Server } from "socket.io";
import type { ClientToServerEvents, ServerToClientEvents } from "@vtt/shared";
import { config, getLanUrls } from "./env.js";
import { initDatabase, sqlite } from "./db/index.js";
import { registerAssetRoutes } from "./assets.js";
import { registerSocketHandlers } from "./socket.js";

async function main() {
  const { campaignId } = initDatabase();

  const app = Fastify({ logger: false });

  await app.register(cors, { origin: true });
  await app.register(multipart, { limits: { fileSize: config.maxUploadBytes } });

  app.get("/api/health", async () => ({
    status: "ok",
    campaignId,
    lanUrls: getLanUrls(config.port),
  }));

  app.get<{ Querystring: { pin?: string } }>("/api/backup/db", async (req, reply) => {
    if (req.query.pin !== config.dmPin) {
      return reply.code(403).send({ error: "Неверный PIN ДМа" });
    }
    const backupName = `vtt-backup-${new Date().toISOString().replace(/[:.]/g, "-")}.sqlite`;
    const backupPath = path.join(config.dataDir, backupName);
    await sqlite.backup(backupPath);
    const data = fs.readFileSync(backupPath);
    fs.unlinkSync(backupPath);
    reply.header("Content-Disposition", `attachment; filename="${backupName}"`);
    reply.type("application/x-sqlite3");
    return reply.send(data);
  });

  app.get<{ Querystring: { pin?: string } }>("/api/backup/zip", async (req, reply) => {
    if (req.query.pin !== config.dmPin) {
      return reply.code(403).send({ error: "Неверный PIN ДМа" });
    }
    const stamp = new Date().toISOString().replace(/[:.]/g, "-");
    const dbSnapName = `vtt-snap-${stamp}.sqlite`;
    const dbSnapPath = path.join(config.dataDir, dbSnapName);
    await sqlite.backup(dbSnapPath);

    reply.raw.writeHead(200, {
      "Content-Type": "application/zip",
      "Content-Disposition": `attachment; filename="lan-dnd-vtt-campaign-${stamp}.zip"`,
    });

    const archive = new ZipArchive({ zlib: { level: 6 } });
    archive.on("end", () => {
      if (fs.existsSync(dbSnapPath)) fs.unlinkSync(dbSnapPath);
    });
    archive.pipe(reply.raw);
    archive.file(dbSnapPath, { name: "vtt.sqlite" });
    if (fs.existsSync(config.uploadsDir)) {
      archive.directory(config.uploadsDir, "uploads");
    }
    await archive.finalize();
    return reply;
  });

  registerAssetRoutes(app, campaignId);

  // Serve built client when running in production mode
  if (fs.existsSync(config.clientDistDir)) {
    await app.register(fastifyStatic, {
      root: config.clientDistDir,
      prefix: "/",
      setHeaders: (res, filePath) => {
        if (filePath.endsWith("index.html")) {
          res.setHeader("Cache-Control", "no-cache, no-store, must-revalidate");
        }
      },
    });
    app.setNotFoundHandler((req, reply) => {
      if (req.url.startsWith("/api/") || req.url.startsWith("/socket.io/")) {
        return reply.code(404).send({ error: "Not found" });
      }
      reply.header("Cache-Control", "no-cache, no-store, must-revalidate");
      return reply.sendFile("index.html");
    });
  } else {
    app.get("/", async () => ({
      message: "VTT Server running. Start client dev server or run `pnpm build`.",
      clientDistMissing: path.relative(process.cwd(), config.clientDistDir),
    }));
  }

  const io = new Server<ClientToServerEvents, ServerToClientEvents>(app.server, {
    cors: { origin: true },
  });
  registerSocketHandlers(io, campaignId);

  await app.listen({ host: config.host, port: config.port });

  const lanUrls = getLanUrls(config.port);
  console.log("\n=== lan-dnd-vtt server started ===");
  console.log(`Local:  http://localhost:${config.port}`);
  for (const url of lanUrls) {
    console.log(`LAN:    ${url}`);
  }
  console.log(`DM PIN: ${config.dmPin}`);
  console.log("==================================\n");
}

main().catch((err) => {
  console.error("Failed to start server:", err);
  process.exit(1);
});
