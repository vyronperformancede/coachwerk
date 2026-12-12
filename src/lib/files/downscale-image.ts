/**
 * Browser-Helfer: verkleinert ein Foto vor dem Upload (z. B. Handyfoto mit 4000 px, HEIC vom iPhone).
 * - Ausrichtung aus EXIF wird übernommen, das Ergebnis ist ein JPEG ohne Metadaten
 * - hält Uploads klein (Serverfunktionen nehmen höchstens 4,5 MB an); der Server kodiert ohnehin erneut
 * Gelingt das Dekodieren nicht, wird die Originaldatei zurückgegeben (Server prüft Typ und Größe).
 */
export async function downscaleImage(file: Blob, maxEdge = 1600, quality = 0.82): Promise<Blob> {
  if (typeof createImageBitmap !== "function" || typeof document === "undefined") return file;
  let bitmap: ImageBitmap;
  try {
    bitmap = await createImageBitmap(file, { imageOrientation: "from-image" });
  } catch {
    return file;
  }
  try {
    const scale = Math.min(1, maxEdge / Math.max(bitmap.width, bitmap.height));
    const w = Math.max(1, Math.round(bitmap.width * scale));
    const h = Math.max(1, Math.round(bitmap.height * scale));
    const canvas = document.createElement("canvas");
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext("2d");
    if (!ctx) return file;
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(0, 0, w, h);
    ctx.drawImage(bitmap, 0, 0, w, h);
    const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/jpeg", quality));
    return blob && blob.size > 0 ? blob : file;
  } finally {
    bitmap.close();
  }
}
