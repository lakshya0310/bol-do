"use client";
import { useEffect, useRef, useState } from "react";
import { pickMime } from "@/lib/audio";
import { MicIcon } from "./icons";

const clock = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, "0")}`;

type Props = {
  soft: number; // the marker
  hard: number; // recording stops here
  hint: string;
  sendLabel: string;
  small?: boolean;
  flood?: boolean; // sitting on the orange opening screen
  disabled?: boolean;
  onRecording: (on: boolean) => void;
  onSend: (blob: Blob, seconds: number) => void;
};

export function Recorder({ soft, hard, hint, sendLabel, small, flood, disabled, onRecording, onSend }: Props) {
  const [on, setOn] = useState(false);
  const [secs, setSecs] = useState(0);
  const [take, setTake] = useState<{ blob: Blob; url: string; secs: number } | null>(null);
  const [problem, setProblem] = useState("");
  const rec = useRef<MediaRecorder | null>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const cleanup = useRef<() => void>(() => {});
  const starting = useRef(false);

  useEffect(() => () => cleanup.current(), []);
  useEffect(() => () => { if (take) URL.revokeObjectURL(take.url); }, [take]);

  async function start() {
    if (starting.current) return;
    starting.current = true;
    setProblem("");
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: { echoCancellation: true, noiseSuppression: true, channelCount: 1 },
      });
      const r = new MediaRecorder(stream, { mimeType: pickMime(), audioBitsPerSecond: 32_000 });
      const ctx = new AudioContext();
      const analyser = ctx.createAnalyser();
      analyser.fftSize = 256;
      ctx.createMediaStreamSource(stream).connect(analyser);
      const chunks: Blob[] = [];
      const began = performance.now();
      let frame = 0;
      let hitLimit = false;

      const data = new Uint8Array(analyser.frequencyBinCount);
      const draw = () => {
        frame = requestAnimationFrame(draw);
        const c = canvas.current;
        const g = c?.getContext("2d");
        if (!c || !g) return;
        analyser.getByteTimeDomainData(data);
        g.clearRect(0, 0, c.width, c.height);
        g.fillStyle = "#ff6b35";
        const bars = 40;
        for (let i = 0; i < bars; i++) {
          const v = Math.abs(data[Math.floor((i / bars) * data.length)] - 128) / 128;
          const h = Math.max(4, Math.min(1, v * 2.5) * c.height);
          g.fillRect((i * c.width) / bars, (c.height - h) / 2, c.width / bars - 6, h);
        }
      };
      // WebM blobs often report an infinite duration, so length comes from this timer.
      const timer = setInterval(() => {
        const s = (performance.now() - began) / 1000;
        setSecs(s);
        if (s >= hard && r.state === "recording") {
          hitLimit = true;
          r.stop();
        }
      }, 200);
      const release = () => {
        clearInterval(timer);
        cancelAnimationFrame(frame);
        stream.getTracks().forEach((t) => t.stop());
        if (ctx.state !== "closed") void ctx.close();
      };
      r.ondataavailable = (e) => e.data.size && chunks.push(e.data);
      r.onstop = () => {
        release();
        cleanup.current = () => {};
        setOn(false);
        onRecording(false);
        const blob = new Blob(chunks, { type: r.mimeType });
        const length = (performance.now() - began) / 1000;
        if (length < 1.5) return setProblem("That was too short. Tap and talk for a bit longer.");
        setTake({ blob, url: URL.createObjectURL(blob), secs: length });
        if (hitLimit) onSend(blob, length);
      };
      cleanup.current = () => {
        r.onstop = null;
        if (r.state !== "inactive") r.stop();
        release();
      };
      rec.current = r;
      r.start(1000);
      draw();
      setTake(null);
      setSecs(0);
      setOn(true);
      onRecording(true);
    } catch (e) {
      const denied = e instanceof DOMException && e.name === "NotAllowedError";
      setProblem(denied ? "The browser blocked the microphone. Allow it in the address bar, then tap again." : "No microphone found. Plug one in, or try your phone.");
    } finally {
      starting.current = false;
    }
  }

  if (take && !on)
    return (
      <div className="rise flex w-full max-w-md flex-col items-center gap-4">
        <audio src={take.url} controls className="w-full" aria-label="Your recording" />
        <p className="text-meta text-dim">{clock(take.secs)} recorded</p>
        <div className="flex gap-3">
          <button className="btn" disabled={disabled} onClick={start}>Record again</button>
          <button className="btn btn-main" disabled={disabled} onClick={() => onSend(take.blob, take.secs)}>{sendLabel}</button>
        </div>
        {problem && <p role="alert" className="text-meta text-accent">{problem}</p>}
      </div>
    );

  return (
    <div className="flex w-full flex-col items-center gap-5">
      {on && (
        <>
          <p className={`font-display font-bold tabular-nums ${small ? "text-mic" : "text-[88px] leading-none"}`} role="timer">{clock(secs)}</p>
          <canvas ref={canvas} width={800} height={180} className={`w-full ${small ? "max-w-xs" : "max-w-2xl"}`} aria-hidden />
        </>
      )}
      <button
        aria-label={on ? "Stop recording" : "Start recording"}
        disabled={disabled}
        onClick={() => (on ? rec.current?.state === "recording" && rec.current.stop() : start())}
        className="group relative isolate rounded-full"
      >
        <span className={`block rounded-full ${on ? "" : flood ? "rings text-bg" : "rings text-accent"}`}>
          <span className={`flex items-center justify-center rounded-full ${small || on ? "size-20" : "size-36 md:size-48"} ${flood ? "bg-bg text-accent" : "bg-accent text-bg"}`}>
            {on ? <span className="size-7 rounded-[6px] bg-bg" /> : <MicIcon size={small ? 36 : 72} />}
          </span>
        </span>
      </button>
      {!on && !small && <p className="mt-6 text-lead font-semibold">Tap and talk</p>}
      {on && (
        <>
          <div className="relative h-1 w-64 rounded-full bg-line" aria-hidden>
            <div className="h-1 rounded-full bg-accent" style={{ width: `${Math.min(100, (secs / hard) * 100)}%` }} />
            <div className="absolute -top-1 h-3 w-0.5 bg-ink" style={{ left: `${(soft / hard) * 100}%` }} />
          </div>
        </>
      )}
      {on && <p className="max-w-sm text-center text-dim">{hint}</p>}
      {problem && <p role="alert" className={`max-w-sm text-center text-meta ${flood ? "font-semibold" : "text-accent"}`}>{problem}</p>}
    </div>
  );
}
