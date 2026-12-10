import { describe, expect, it } from "vitest";
import { asAudio, sniffFile } from "./sniff";

const pad = (head: number[]) => new Uint8Array([...head, ...new Array(16).fill(0)]);
const str = (s: string) => [...s].map((c) => c.charCodeAt(0));

describe("sniffFile", () => {
  it("erkennt Bildformate unabhängig von Dateiname/Content-Type", () => {
    expect(sniffFile(pad([0xff, 0xd8, 0xff, 0xe0]))?.mime).toBe("image/jpeg");
    expect(sniffFile(pad([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))?.mime).toBe("image/png");
    expect(sniffFile(pad([...str("RIFF"), 0, 0, 0, 0, ...str("WEBP")]))?.mime).toBe("image/webp");
  });
  it("erkennt PDF, Audio und Video", () => {
    expect(sniffFile(pad(str("%PDF-1.7")))?.kind).toBe("pdf");
    expect(sniffFile(pad(str("OggS")))?.mime).toBe("audio/ogg");
    expect(sniffFile(pad([0, 0, 0, 0x20, ...str("ftypisom")]))?.mime).toBe("video/mp4");
    expect(sniffFile(pad([0, 0, 0, 0x20, ...str("ftypqt  ")]))?.mime).toBe("video/quicktime");
    const webm = sniffFile(pad([0x1a, 0x45, 0xdf, 0xa3]))!;
    expect(webm.kind).toBe("video");
    expect(asAudio(webm).mime).toBe("audio/webm");
  });
  it("lehnt unbekannte oder getarnte Inhalte ab", () => {
    expect(sniffFile(pad(str("<html><script>")))).toBeNull();
    expect(sniffFile(pad(str("MZ")))).toBeNull(); // Windows-Programm
    expect(sniffFile(new Uint8Array([0xff, 0xd8]))).toBeNull();
  });
});
