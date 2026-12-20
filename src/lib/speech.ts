export function canSpeak(): boolean {
  return typeof window !== "undefined" && "speechSynthesis" in window;
}

export function pickVoice(lang: "en" | "tr" = "en"): SpeechSynthesisVoice | null {
  if (!canSpeak()) return null;
  const voices = window.speechSynthesis.getVoices();
  if (!voices.length) return null;
  const exact = lang === "tr" ? "tr-tr" : "en-us";
  const prefix = lang === "tr" ? "tr" : "en";
  return (
    voices.find((v) => v.lang.toLowerCase().replace("_", "-") === exact) ??
    voices.find((v) => v.lang.toLowerCase().startsWith(prefix)) ??
    null
  );
}

export function stopSpeaking() {
  if (!canSpeak()) return;
  try {
    window.speechSynthesis.cancel();
  } catch {
    /* ignore */
  }
}

export function speakText(
  text: string,
  lang: "en" | "tr" = "en",
  opts?: { rate?: number; onStart?: () => void; onEnd?: () => void },
): boolean {
  if (!canSpeak()) return false;
  stopSpeaking();
  try {
    const utt = new SpeechSynthesisUtterance(text);
    const voice = pickVoice(lang);
    utt.lang = voice?.lang || (lang === "tr" ? "tr-TR" : "en-US");
    if (voice) utt.voice = voice;
    utt.rate = opts?.rate ?? 0.98;
    utt.onstart = () => opts?.onStart?.();
    utt.onend = () => opts?.onEnd?.();
    utt.onerror = () => opts?.onEnd?.();
    window.speechSynthesis.speak(utt);
    return true;
  } catch {
    opts?.onEnd?.();
    return false;
  }
}
