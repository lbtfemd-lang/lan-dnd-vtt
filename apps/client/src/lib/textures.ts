import { Texture } from "pixi.js";

const textureCache = new Map<string, Promise<Texture>>();

/**
 * Loads an image URL into a PixiJS v8 Texture using HTMLImageElement.
 * Works reliably for extension-less endpoints like `/api/assets/:id/file`.
 */
export function loadImageTexture(url: string): Promise<Texture> {
  const existing = textureCache.get(url);
  if (existing) return existing;

  const promise = new Promise<Texture>((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = "anonymous";
    img.decoding = "async";
    img.onload = () => {
      try {
        resolve(Texture.from(img));
      } catch (err) {
        textureCache.delete(url);
        reject(err);
      }
    };
    img.onerror = (err) => {
      textureCache.delete(url);
      reject(new Error(`Failed to load image: ${url} (${String(err)})`));
    };
    img.src = url;
  });

  textureCache.set(url, promise);
  return promise;
}
