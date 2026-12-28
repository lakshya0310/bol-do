// Browser-only audio helpers: recording format, WAV conversion, and the read-back cache.

export const pickMime = () =>
  ["audio/webm;codecs=opus", "audio/webm", "audio/mp4"].find((t) => MediaRecorder.isTypeSupported(t));

export const toFile = (blob: Blob, name: string) =>
  new File([blob], `${name}.${blob.type.includes("mp4") ? "m4a" : blob.type.includes("wav") ? "wav" : "webm"}`, { type: blob.type });

/** Voice creation does not list WebM or MP4 as accepted, so the sample is sent as 24 kHz mono WAV. */
export async function toWav(blob: Blob, rate = 24000): Promise<Blob> {
  const ctx = new OfflineAudioContext(1, 1, rate);
  const src = await ctx.decodeAudioData(await blob.arrayBuffer()); // resampled to `rate`
  const n = src.length;
  const view = new DataView(new ArrayBuffer(44 + n * 2));
  const str = (at: number, s: string) => [...s].forEach((c, i) => view.setUint8(at + i, c.charCodeAt(0)));
  str(0, "RIFF"); view.setUint32(4, 36 + n * 2, true); str(8, "WAVEfmt ");
  view.setUint32(16, 16, true); view.setUint16(20, 1, true); view.setUint16(22, 1, true);
  view.setUint32(24, rate, true); view.setUint32(28, rate * 2, true);
  view.setUint16(32, 2, true); view.setUint16(34, 16, true);
  str(36, "data"); view.setUint32(40, n * 2, true);
  const ch = Array.from({ length: src.numberOfChannels }, (_, i) => src.getChannelData(i));
  for (let i = 0; i < n; i++) {
    const s = Math.max(-1, Math.min(1, ch.reduce((a, c) => a + c[i], 0) / ch.length));
    view.setInt16(44 + i * 2, s * 0x7fff, true);
  }
  return new Blob([view], { type: "audio/wav" });
}

const db = () =>
  new Promise<IDBDatabase>((ok, no) => {
    const r = indexedDB.open("bol-do", 1);
    r.onupgradeneeded = () => r.result.createObjectStore("audio");
    r.onsuccess = () => ok(r.result);
    r.onerror = () => no(r.error);
  });

// A cache that fails (private mode, full disk) must never stop a read-back.
export async function cachedAudio(key: string): Promise<Blob | undefined> {
  try {
    const d = await db();
    return await new Promise((ok, no) => {
      const r = d.transaction("audio").objectStore("audio").get(key);
      r.onsuccess = () => ok(r.result);
      r.onerror = () => no(r.error);
    });
  } catch {
    return undefined;
  }
}
export async function cacheAudio(key: string, blob: Blob) {
  try {
    (await db()).transaction("audio", "readwrite").objectStore("audio").put(blob, key);
  } catch {}
}
export async function dropAudio(keys: string[]) {
  if (!keys.length) return;
  try {
    const audio = (await db()).transaction("audio", "readwrite").objectStore("audio");
    for (const key of keys) audio.delete(key);
  } catch {}
}
export async function clearAudio() {
  try {
    (await db()).transaction("audio", "readwrite").objectStore("audio").clear();
  } catch {}
}
