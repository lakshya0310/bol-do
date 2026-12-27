// A live call with the Sarvam voice agent, in the browser. Sarvam's own SDK also installs a second copy of
// Node and native audio packages, so this speaks the same messages without it.
import { LANGS, ENGLISH, type Lang } from "./languages";
import { scriptShare } from "./check";

export type Line = { role: "user" | "bot"; text: string };
export type CallState = "connecting" | "listening" | "speaking";
export const CALL_LIMIT_S = 180;

const RATE = 16000;
const CHUNK = RATE * 0.03; // 30 ms

export function toPcm(input: Float32Array): Int16Array {
  return Int16Array.from(input, (v) => Math.max(-1, Math.min(1, v)) * 0x7fff);
}
export const toBase64 = (pcm: Int16Array) => {
  let s = "";
  for (const b of new Uint8Array(pcm.buffer, pcm.byteOffset, pcm.byteLength)) s += String.fromCharCode(b);
  return btoa(s);
};
/** 16-bit samples, with or without a 44-byte WAV header in front. */
export function fromBase64(b64: string): Float32Array {
  const raw = Uint8Array.from(atob(b64), (c) => c.charCodeAt(0));
  const at = raw.length > 44 && String.fromCharCode(...raw.subarray(0, 4)) === "RIFF" ? 44 : 0;
  const view = new DataView(raw.buffer, at);
  return Float32Array.from({ length: Math.floor(view.byteLength / 2) }, (_, i) => view.getInt16(i * 2, true) / 0x8000);
}

/** Turns microphone audio at any rate into 16 kHz chunks, keeping the leftover for the next call. */
export function chunker(from: number, send: (pcm: Int16Array) => void) {
  const step = from / RATE;
  let at = 0;
  let last = 0;
  let out: number[] = [];
  return (input: Float32Array) => {
    for (; at < input.length; at += step) {
      const i = Math.floor(at);
      const before = i ? input[i - 1] : last;
      out.push(before + (input[i] - before) * (at - i));
      if (out.length === CHUNK) { send(toPcm(Float32Array.from(out))); out = []; }
    }
    at -= input.length;
    last = input[input.length - 1] ?? last;
  };
}

/**
 * Talking over the interviewer makes Sarvam send the same answer again, a little longer or corrected.
 * The fuller one is kept, so nothing is said twice.
 */
export function addLine(lines: Line[], next: Line): Line[] {
  if (next.role !== "user") return [...lines, next];
  const words = (t: string) => t.toLowerCase().match(/[\p{L}\p{M}\p{N}]+/gu) ?? [];
  const inside = (a: string, b: string) => {
    const [short, long] = [words(a), new Set(words(b))];
    return short.length > 2 && short.length <= words(b).length && short.filter((w) => long.has(w)).length / short.length > 0.8;
  };
  // One update can cover several earlier answers.
  const kept = lines.filter((l) => l.role !== "user" || !inside(l.text, next.text));
  return kept.some((l) => l.role === "user" && inside(next.text, l.text)) ? lines : [...kept, next];
}

/** Only what the person said. The interviewer's questions never become part of the note. */
export const answers = (lines: Line[]) => lines.filter((l) => l.role === "user").map((l) => l.text.trim()).filter(Boolean).join("\n");

/** The language of the answers, from their script. `chosen` settles Hindi or Marathi, which share one. */
export function languageOf(text: string, chosen: string): Lang {
  const seen = LANGS.filter((l) => scriptShare(text, l) > 0.3);
  return seen.find((l) => l.id === chosen) ?? seen[0] ?? ENGLISH;
}

type Handlers = { onLine: (l: Line) => void; onState: (s: CallState) => void; onEnd: (seconds: number, failed: boolean) => void };

export async function startCall(getLink: () => Promise<string>, h: Handlers): Promise<() => void> {
  // Both are made inside the tap, or iPhones keep them silent.
  const speaker = new AudioContext();
  void speaker.resume();
  let mic: MediaStream | null = null;
  let ws: WebSocket | null = null;
  let over = false;
  let began = 0;
  let playUntil = 0;
  let limit: ReturnType<typeof setTimeout> | undefined;
  let quiet: ReturnType<typeof setTimeout> | undefined;
  const playing = new Set<AudioBufferSourceNode>();

  const finish = (failed = false) => {
    if (over) return;
    over = true;
    clearTimeout(limit);
    clearTimeout(quiet);
    mic?.getTracks().forEach((t) => t.stop());
    if (ws && ws.readyState <= 1) ws.close();
    void speaker.close();
    h.onEnd(began ? (Date.now() - began) / 1000 : 0, failed);
  };
  const send = (type: string, body: object = {}) => {
    if (ws?.readyState === 1) ws.send(JSON.stringify({ type, origin: "client", timestamp: Date.now() / 1000, ...body }));
  };
  const hush = () => {
    playing.forEach((p) => p.stop());
    playing.clear();
    playUntil = 0;
  };
  const say = (b64: string, rate: number) => {
    const samples = fromBase64(b64);
    if (!samples.length) return;
    const buffer = speaker.createBuffer(1, samples.length, rate);
    buffer.getChannelData(0).set(samples);
    const src = speaker.createBufferSource();
    src.buffer = buffer;
    src.connect(speaker.destination);
    playing.add(src);
    src.onended = () => playing.delete(src);
    playUntil = Math.max(playUntil, speaker.currentTime);
    src.start(playUntil);
    playUntil += buffer.duration;
    // Some agents send silence between turns, which is not speaking.
    if (samples.some((v) => Math.abs(v) > 0.02)) {
      h.onState("speaking");
      clearTimeout(quiet);
      quiet = setTimeout(() => !over && h.onState("listening"), (playUntil - speaker.currentTime) * 1000 + 200);
    }
  };

  try {
    h.onState("connecting");
    // Ask for the microphone first, so a refusal never starts a paid call.
    mic = await navigator.mediaDevices.getUserMedia({ audio: { channelCount: 1, echoCancellation: true, noiseSuppression: true, autoGainControl: true } });
    const code = `registerProcessor("capture", class extends AudioWorkletProcessor { process([i]) { if (i[0]) this.port.postMessage(i[0].slice(0)); return true; } })`;
    const module = URL.createObjectURL(new Blob([code], { type: "application/javascript" }));
    await speaker.audioWorklet.addModule(module);
    URL.revokeObjectURL(module);
    const link = await getLink();
    ws = new WebSocket(`${link}${link.includes("?") ? "&" : "?"}${new URLSearchParams({
      user_identifier: `web-${crypto.randomUUID()}`, user_identifier_type: "custom",
      input_sample_rate: String(RATE), output_sample_rate: String(RATE), interaction_type: "call",
    })}`);
  } catch (e) {
    over = true;
    mic?.getTracks().forEach((t) => t.stop());
    void speaker.close();
    throw e;
  }

  const capture = new AudioWorkletNode(speaker, "capture");
  const feed = chunker(speaker.sampleRate, (pcm) => send("client.media.audio_chunk", { audio_base64: toBase64(pcm), format: "audio/wav", sample_rate: RATE }));
  capture.port.onmessage = (e) => { if (began) feed(e.data); };
  speaker.createMediaStreamSource(mic).connect(capture);

  // Not every agent announces that it has connected, so the call counts from the moment the line opens.
  let answered = false;
  ws.onopen = () => {
    send("client.action.interaction_start");
    began = Date.now();
    limit = setTimeout(() => finish(), CALL_LIMIT_S * 1000);
  };
  ws.onmessage = (e) => {
    if (over || typeof e.data !== "string") return;
    const m = JSON.parse(e.data);
    if (!answered && !m.type.startsWith("server.system")) { answered = true; h.onState("listening"); }
    if (m.type === "server.system.ping") send("client.system.pong", { event_id: m.event_id });
    else if (m.type === "server.media.audio_chunk" && m.audio_base64) say(m.audio_base64, m.sample_rate ?? RATE);
    else if (m.type === "server.event.user_interrupt") { hush(); h.onState("listening"); }
    else if (m.type === "server.event.transcription" && m.content?.trim()) h.onLine({ role: m.role === "user" ? "user" : "bot", text: m.content.trim() });
    // Let the goodbye finish playing.
    else if (m.type === "server.action.interaction_end") setTimeout(() => finish(), Math.max(0, playUntil - speaker.currentTime) * 1000 + 300);
  };
  ws.onclose = () => { if (!over) setTimeout(() => finish(!answered), Math.max(0, playUntil - speaker.currentTime) * 1000); };
  setTimeout(() => { if (!answered) finish(true); }, 20_000);
  return () => finish();
}
