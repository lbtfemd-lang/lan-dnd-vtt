import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
export const REPO_ROOT = path.resolve(__dirname, "../../..");

export const config = {
  host: process.env.HOST ?? "0.0.0.0",
  port: Number(process.env.PORT ?? 3000),
  dmPin: process.env.DM_PIN ?? "1234",
  dataDir: process.env.DATA_DIR ?? path.join(REPO_ROOT, "data"),
  uploadsDir: process.env.UPLOADS_DIR ?? path.join(REPO_ROOT, "data", "uploads"),
  dbPath: process.env.DB_PATH ?? path.join(REPO_ROOT, "data", "vtt.sqlite"),
  clientDistDir: path.join(REPO_ROOT, "apps", "client", "dist"),
  maxUploadBytes: 30 * 1024 * 1024, // 30 MB
};

export function getLanUrls(port: number): string[] {
  const urls: string[] = [];
  const interfaces = os.networkInterfaces();
  for (const list of Object.values(interfaces)) {
    if (!list) continue;
    for (const info of list) {
      if (info.family === "IPv4" && !info.internal) {
        urls.push(`http://${info.address}:${port}`);
      }
    }
  }
  return urls;
}
