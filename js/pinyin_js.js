/* Pure-JS longest-forward-match pinyin annotator & exemption engine. */

export const EXEMPT_CATEGORIES = new Set(["看拼音写词语", "字词拼音", "多音字"]);
export const EXEMPT_PROMPT_RE = /读音|读作|注音|声调|声母|韵母|音节|拼音|读法|轻声|儿化|平舌|翘舌|音序|读成/;

export function isPinyinExemptQuestion(category, prompt) {
  if (typeof category === "string" && EXEMPT_CATEGORIES.has(category)) {
    return true;
  }
  if (typeof prompt === "string" && EXEMPT_PROMPT_RE.test(prompt)) {
    return true;
  }
  return false;
}

export function createPinyinAnnotator(dictData = {}) {
  const chars = dictData && typeof dictData.chars === "object" && dictData.chars ? dictData.chars : {};
  const polyphones =
    dictData && typeof dictData.polyphones === "object" && dictData.polyphones
      ? dictData.polyphones
      : {};

  let maxWordLen = 0;
  for (const word of Object.keys(polyphones)) {
    if (word.length > maxWordLen) maxWordLen = word.length;
  }

  function annotateTextSegments(text) {
    if (typeof text !== "string") {
      throw new Error("待注音文本必须是字符串");
    }
    if (text === "") return [];

    const segments = [];
    let plainBuf = "";
    const n = text.length;
    let i = 0;

    function flushPlain() {
      if (plainBuf) {
        segments.push([plainBuf, null]);
        plainBuf = "";
      }
    }

    while (i < n) {
      let matchedWord = "";
      let matchedPinyins = null;
      const maxLen = Math.min(maxWordLen, n - i);
      if (maxLen >= 2) {
        for (let length = maxLen; length >= 2; length -= 1) {
          const cand = text.slice(i, i + length);
          const syls = Object.prototype.hasOwnProperty.call(polyphones, cand) ? polyphones[cand] : null;
          if (Array.isArray(syls)) {
            matchedWord = cand;
            matchedPinyins = syls;
            break;
          }
        }
      }

      if (matchedPinyins) {
        flushPlain();
        for (let k = 0; k < matchedWord.length; k += 1) {
          segments.push([matchedWord[k], matchedPinyins[k] ?? null]);
        }
        i += matchedWord.length;
        continue;
      }

      const ch = text[i];
      const py = Object.prototype.hasOwnProperty.call(chars, ch) ? chars[ch] : null;
      if (py) {
        flushPlain();
        segments.push([ch, py]);
      } else {
        plainBuf += ch;
      }
      i += 1;
    }

    flushPlain();
    return segments;
  }

  function annotateField(text, exempt) {
    if (text === "") return [];
    if (exempt) return [[text, null]];
    return annotateTextSegments(text);
  }

  function annotateQuestion(item) {
    if (!item || typeof item !== "object" || Array.isArray(item)) {
      throw new Error("待注音题目必须是字典对象");
    }
    const prompt = item.prompt;
    if (typeof prompt !== "string" || prompt.trim() === "") {
      throw new Error("题目字段 prompt 必须是非空字符串");
    }
    const category = item.category ?? "";
    if (category !== null && typeof category !== "string") {
      throw new Error("题目字段 category 必须是字符串或 null");
    }
    const rawOptions = item.options ?? [];
    if (!Array.isArray(rawOptions) || !rawOptions.every((o) => typeof o === "string")) {
      throw new Error("题目字段 options 必须是字符串列表");
    }
    const answer = item.answer ?? null;
    if (answer !== null && typeof answer !== "string") {
      throw new Error("题目字段 answer 必须是字符串或 null");
    }
    const explanation = item.explanation ?? null;
    if (explanation !== null && typeof explanation !== "string") {
      throw new Error("题目字段 explanation 必须是字符串或 null");
    }

    const exempt = isPinyinExemptQuestion(category, prompt);
    return {
      exempt,
      prompt_segments: annotateField(prompt, exempt),
      options_segments: rawOptions.map((opt) => annotateField(opt, exempt)),
      answer_segments: answer === null ? null : annotateField(answer, exempt),
      explanation_segments: explanation === null ? null : annotateField(explanation, exempt),
    };
  }

  return {
    isPinyinExemptQuestion,
    annotateTextSegments,
    annotateQuestion,
  };
}
