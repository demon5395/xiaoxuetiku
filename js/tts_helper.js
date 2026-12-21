/**
 * Zero-dependency Web Speech API (SpeechSynthesis) helper for English/Chinese read-aloud.
 */

export function isSpeechSupported() {
  return (
    typeof window !== "undefined" &&
    "speechSynthesis" in window &&
    typeof SpeechSynthesisUtterance === "function"
  );
}

export function detectSpeechLang(text) {
  const asciiLetters = (String(text || "").match(/[A-Za-z]/g) || []).length;
  const hanziChars = (String(text || "").match(/[\u4e00-\u9fff]/g) || []).length;
  return asciiLetters > hanziChars ? "en-US" : "zh-CN";
}

export function stopSpeaking() {
  if (!isSpeechSupported()) return;
  try {
    window.speechSynthesis.cancel();
  } catch {
    // Ignore browser speech cancel errors.
  }
}

export function speakText(text, { lang = null, rate = 0.9 } = {}) {
  if (!isSpeechSupported() || !text) return false;
  try {
    window.speechSynthesis.cancel();
    const cleaned = String(text)
      .replace(/（\s*）|\(\s*\)|_{2,}/g, " 填空 ")
      .trim();
    if (!cleaned) return false;
    const utter = new SpeechSynthesisUtterance(cleaned);
    utter.lang = lang || detectSpeechLang(cleaned);
    utter.rate = rate;
    window.speechSynthesis.speak(utter);
    return true;
  } catch {
    return false;
  }
}
