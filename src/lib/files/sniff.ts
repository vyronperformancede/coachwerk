/**
 * Erkennung des Dateityps anhand der Magic Bytes – der vom Browser gemeldete
 * Content-Type und die Dateiendung werden nicht vertraut.
 */
export type FileKind = "image" | "pdf" | "audio" | "video";
export interface Sniffed { mime: string; ext: string; kind: FileKind }

const ascii = (b: Uint8Array, start: number, len: number) => String.fromCharCode(...b.subarray(start, start + len));
const startsWith = (b: Uint8Array, sig: number[], offset = 0) => sig.every((v, i) => b[offset + i] === v);

export function sniffFile(bytes: Uint8Array): Sniffed | null {
  if (bytes.length < 12) return null;
  if (startsWith(bytes, [0xff, 0xd8, 0xff])) return { mime: "image/jpeg", ext: "jpg", kind: "image" };
  if (startsWith(bytes, [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])) return { mime: "image/png", ext: "png", kind: "image" };
  if (ascii(bytes, 0, 4) === "RIFF" && ascii(bytes, 8, 4) === "WEBP") return { mime: "image/webp", ext: "webp", kind: "image" };
  if (ascii(bytes, 0, 5) === "%PDF-") return { mime: "application/pdf", ext: "pdf", kind: "pdf" };
  if (ascii(bytes, 0, 4) === "OggS") return { mime: "audio/ogg", ext: "ogg", kind: "audio" };
  if (ascii(bytes, 0, 3) === "ID3" || (bytes[0] === 0xff && (bytes[1] & 0xe0) === 0xe0)) return { mime: "audio/mpeg", ext: "mp3", kind: "audio" };
  // Matroska/WebM: EBML-Header; Audio/Video wird über den Aufrufkontext unterschieden
  if (startsWith(bytes, [0x1a, 0x45, 0xdf, 0xa3])) return { mime: "video/webm", ext: "webm", kind: "video" };
  // ISO-BMFF (MP4/MOV/M4A): "ftyp" an Position 4
  if (ascii(bytes, 4, 4) === "ftyp") {
    const brand = ascii(bytes, 8, 4);
    if (brand === "qt  ") return { mime: "video/quicktime", ext: "mov", kind: "video" };
    if (brand.startsWith("M4A")) return { mime: "audio/mp4", ext: "m4a", kind: "audio" };
    return { mime: "video/mp4", ext: "mp4", kind: "video" };
  }
  return null;
}

/** WebM/MP4 ohne Videospur (z. B. MediaRecorder-Audio) als Audio einordnen, wenn der Kontext Audio erwartet. */
export function asAudio(s: Sniffed): Sniffed {
  if (s.mime === "video/webm") return { mime: "audio/webm", ext: "webm", kind: "audio" };
  if (s.mime === "video/mp4") return { mime: "audio/mp4", ext: "m4a", kind: "audio" };
  return s;
}

export const MAX_BYTES: Record<FileKind, number> = {
  image: 15 * 1024 * 1024,
  pdf: 15 * 1024 * 1024,
  audio: 15 * 1024 * 1024,
  video: 50 * 1024 * 1024,
};
