"use client";

import { useEffect, useRef, useState } from "react";
import { Square, Volume2 } from "lucide-react";
import type { Report } from "../lib/api";
import styles from "./results.module.css";

const hindiPeriods: Record<string, string> = {
  Morning: "सुबह", Afternoon: "दोपहर", Evening: "शाम", Night: "रात",
  Unspecified: "समय की पुष्टि करें",
};

function readout(report: Report, hindi: boolean): string[] {
  const lines = [hindi ? "यह चिकित्सा सलाह नहीं है। दवा में बदलाव से पहले फ़ार्मासिस्ट या डॉक्टर से सलाह लें।" : report.disclaimer];
  if (report.status === "needs_review" || !report.findings.length) {
    lines.push(hindi ? report.summary.hi : report.summary.en);
  }
  if (report.status === "partial" && report.findings.length) {
    lines.push(hindi ? "कुछ जाँचें अधूरी हैं।" : "Some checks were incomplete.");
  }
  for (const item of report.findings) {
    if (hindi) {
      const drugs = item.ingredients.join(" और ");
      const priority = item.severity === "HIGH" ? "उच्च प्राथमिकता। " : "";
      lines.push(priority + (item.kind === "duplicate"
        ? `एक से अधिक दवाओं में ${drugs} है।`
        : `${drugs} को साथ लेने के जोखिम की जाँच कराएँ।`));
    } else {
      lines.push(`${item.severity.toLowerCase()} priority. ${item.title}.`, item.mechanism, item.action);
    }
  }
  for (const [time, items] of Object.entries(report.schedule)) {
    if (!items.length) continue;
    lines.push(hindi ? hindiPeriods[time] : time === "Unspecified" ? "Time to confirm" : time);
    for (const item of items) {
      lines.push([item.name, item.dosage, time === "Unspecified" && item.frequency].filter(Boolean).join(", "));
    }
  }
  return lines;
}

export default function VoiceReadout({ report }: { report: Report }) {
  const [language, setLanguage] = useState("en");
  const [speaking, setSpeaking] = useState(false);
  const [error, setError] = useState("");
  const session = useRef(0);

  useEffect(() => {
    setSpeaking(false);
    setError("");
    if (!("speechSynthesis" in window) || !("SpeechSynthesisUtterance" in window)) {
      setError("This browser does not support speech.");
      return;
    }
    const speech = window.speechSynthesis;
    speech.getVoices();
    return () => {
      session.current++;
      speech.cancel();
    };
  }, [report]);

  function toggle() {
    const speech = window.speechSynthesis;
    if (!speech || !window.SpeechSynthesisUtterance) return;
    const token = ++session.current;
    speech.cancel();
    if (speaking) {
      setSpeaking(false);
      return;
    }
    const hindi = language === "hi";
    const voices = speech.getVoices();
    const voice = voices.find((v) => v.lang.toLowerCase() === (hindi ? "hi-in" : "en-in"))
      ?? voices.find((v) => v.lang.toLowerCase().split(/[-_]/)[0] === language);
    if (voices.length && !voice) {
      setError(`No ${hindi ? "Hindi" : "English"} voice available on this device.`);
      return;
    }
    setError("");
    setSpeaking(true);
    const lines = readout(report, hindi);
    function speakNext() {
      if (token !== session.current) return;
      const line = lines.shift();
      if (!line) {
        setSpeaking(false);
        return;
      }
      const utterance = new SpeechSynthesisUtterance(line);
      utterance.lang = voice?.lang ?? (hindi ? "hi-IN" : "en-US");
      if (voice) utterance.voice = voice;
      utterance.onend = speakNext;
      utterance.onerror = () => {
        if (token !== session.current) return;
        setSpeaking(false);
        setError("Speech unavailable. Check your device’s installed voices.");
      };
      speech.speak(utterance);
    }
    speakNext();
  }

  return (
    <div className={styles.voice}>
      <div>
        <select aria-label="Readout language" disabled={speaking} value={language}
          onChange={(event) => { setLanguage(event.target.value); setError(""); }}>
          <option value="en">English</option>
          <option value="hi">हिन्दी</option>
        </select>
        <button type="button" onClick={toggle}>
          {speaking ? <Square size={15} fill="currentColor" /> : <Volume2 size={18} />}
          {speaking ? "Stop" : "Listen"}
        </button>
      </div>
      {error && <p role="status">{error}</p>}
    </div>
  );
}
