import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import type { FastifyInstance } from "fastify";
import { and, eq } from "drizzle-orm";
import { nanoid } from "nanoid";
import sharp from "sharp";
import { AssetKindSchema, type AssetPublic } from "@vtt/shared";
import { config } from "./env.js";
import { db } from "./db/index.js";
import * as schema from "./db/schema.js";

function toAssetPublic(row: typeof schema.assets.$inferSelect): AssetPublic {
  return {
    id: row.id,
    kind: row.kind as AssetPublic["kind"],
    originalName: row.originalName,
    mimeType: row.mimeType,
    url: `/api/assets/${row.id}/file`,
    thumbUrl: row.thumbPath ? `/api/assets/${row.id}/thumb` : null,
    width: row.width,
    height: row.height,
    sizeBytes: row.sizeBytes,
  };
}

export function registerAssetRoutes(app: FastifyInstance, campaignId: string) {
  app.get("/api/assets", async () => {
    const rows = db
      .select()
      .from(schema.assets)
      .where(eq(schema.assets.campaignId, campaignId))
      .all();
    return rows.map(toAssetPublic);
  });

  app.post("/api/assets", async (req, reply) => {
    const part = await req.file();
    if (!part) {
      return reply.code(400).send({ error: "Файл не передан" });
    }

    const rawKind = (part.fields.kind as { value?: string } | undefined)?.value ?? "map";
    const parsedKind = AssetKindSchema.safeParse(rawKind);
    const kind = parsedKind.success ? parsedKind.data : "map";

    const buffer = await part.toBuffer();
    const hash = crypto.createHash("sha256").update(buffer).digest("hex");

    // Deduplicate identical uploads within campaign
    const existing = db
      .select()
      .from(schema.assets)
      .where(and(eq(schema.assets.campaignId, campaignId), eq(schema.assets.hash, hash)))
      .get();

    if (existing) {
      return reply.code(200).send(toAssetPublic(existing));
    }

    const assetId = nanoid(12);
    const isImage = part.mimetype.startsWith("image/");

    let storagePath: string;
    let thumbPath: string | null = null;
    let mimeType = part.mimetype;
    let width: number | null = null;
    let height: number | null = null;
    let sizeBytes = buffer.byteLength;

    if (isImage) {
      const fileName = `${assetId}.webp`;
      const thumbName = `${assetId}_thumb.webp`;
      const fullOut = path.join(config.uploadsDir, fileName);
      const thumbOut = path.join(config.uploadsDir, thumbName);

      const maxDim = kind === "map" ? 4096 : 512;
      const info = await sharp(buffer)
        .rotate()
        .resize({ width: maxDim, height: maxDim, fit: "inside", withoutEnlargement: true })
        .webp({ quality: kind === "map" ? 84 : 88 })
        .toFile(fullOut);

      await sharp(buffer)
        .rotate()
        .resize({ width: 320, height: 320, fit: "inside", withoutEnlargement: true })
        .webp({ quality: 75 })
        .toFile(thumbOut);

      storagePath = fileName;
      thumbPath = thumbName;
      mimeType = "image/webp";
      width = info.width;
      height = info.height;
      sizeBytes = info.size;
    } else {
      const safeExt = path.extname(part.filename).replace(/[^a-zA-Z0-9.]/g, "").slice(0, 10) || ".bin";
      const fileName = `${assetId}${safeExt}`;
      const fullOut = path.join(config.uploadsDir, fileName);
      fs.writeFileSync(fullOut, buffer);
      storagePath = fileName;
    }

    const row: typeof schema.assets.$inferInsert = {
      id: assetId,
      campaignId,
      kind,
      originalName: part.filename,
      mimeType,
      hash,
      storagePath,
      thumbPath,
      width,
      height,
      sizeBytes,
      createdAt: Date.now(),
    };

    db.insert(schema.assets).values(row).run();

    const saved = db.select().from(schema.assets).where(eq(schema.assets.id, assetId)).get()!;
    return reply.code(201).send(toAssetPublic(saved));
  });

  app.get<{ Params: { id: string } }>("/api/assets/:id/file", async (req, reply) => {
    const asset = db
      .select()
      .from(schema.assets)
      .where(eq(schema.assets.id, req.params.id))
      .get();
    if (!asset) {
      return reply.code(404).send({ error: "Ассет не найден" });
    }
    const fullPath = path.join(config.uploadsDir, asset.storagePath);
    if (!fs.existsSync(fullPath)) {
      return reply.code(404).send({ error: "Файл отсутствует на диске" });
    }
    reply.header("Cache-Control", "public, max-age=31536000, immutable");
    reply.type(asset.mimeType);
    return reply.send(fs.createReadStream(fullPath));
  });

  app.get<{ Params: { id: string } }>("/api/assets/:id/thumb", async (req, reply) => {
    const asset = db
      .select()
      .from(schema.assets)
      .where(eq(schema.assets.id, req.params.id))
      .get();
    if (!asset || !asset.thumbPath) {
      return reply.code(404).send({ error: "Миниатюра не найдена" });
    }
    const fullPath = path.join(config.uploadsDir, asset.thumbPath);
    if (!fs.existsSync(fullPath)) {
      return reply.code(404).send({ error: "Файл отсутствует на диске" });
    }
    reply.header("Cache-Control", "public, max-age=31536000, immutable");
    reply.type("image/webp");
    return reply.send(fs.createReadStream(fullPath));
  });
}
