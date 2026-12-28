"use client";
import { useState } from "react";
import { toWav } from "@/lib/audio";
import { Recorder } from "./Recorder";

const LINES: Record<string, string> = {
  hi: "आज मैंने एक छोटी सी चीज़ ठीक की, और सच बताऊँ तो उसमें पूरा दिन लग गया। पहले लगा कि गलती कहीं और है, फिर धीरे-धीरे समझ आया कि जवाब मेरे सामने ही था। अब वो चल रही है, और मैं खुश हूँ।",
  en: "Today I fixed one small thing, and honestly, it took me the whole day. At first I thought the problem was somewhere else, then I slowly saw that the answer was right in front of me. It works now, and I am happy.",
};

export function VoiceSetup({ langId, status, skipLabel = "Skip, use a Sarvam voice", onSample, onSkip }: {
  langId: string; status: "ask" | "making" | "failed"; skipLabel?: string; onSample: (wav: Blob, lang: "hi" | "en") => void; onSkip: () => void;
}) {
  const [bad, setBad] = useState(false);
  const lang = langId === "hi" ? "hi" : "en";
  return (
    <section className="card rise flex w-full max-w-2xl flex-col items-center gap-4 p-5">
      <h2 className="text-center font-display text-title font-bold">Want to hear posts in your own voice?</h2>
      <p className="text-center text-dim">
        Read this aloud, about 15 seconds. Sarvam makes a cloned voice from it, used only to read your posts back to you.
      </p>
      <p lang={lang} className="rounded-[12px] border border-line bg-bg p-4 text-lead">{LINES[lang]}</p>
      {status === "making" ? (
        <p role="status">Making your voice…</p>
      ) : (
        <Recorder
          small soft={15} hard={25} hint="Read the sentence in your normal voice." sendLabel="Use this voice"
          onRecording={() => {}}
          onSend={async (blob, secs) => {
            setBad(secs < 6);
            if (secs < 6) return;
            try {
              onSample(await toWav(blob), lang);
            } catch {
              setBad(true);
            }
          }}
        />
      )}
      {bad && <p role="alert" className="text-meta text-accent">That sample was too short to use. Read the whole sentence.</p>}
      {status === "failed" && <p role="alert" className="text-meta text-accent">Sarvam could not make a voice from that. Try again, or skip.</p>}
      <button className="btn" disabled={status === "making"} onClick={onSkip}>{skipLabel}</button>
    </section>
  );
}
