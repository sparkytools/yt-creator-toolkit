/* YT Creator Toolkit - core functions. No dependencies. Works in browsers and Node. MIT License. */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.Toolkit = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  const TIMING =
    /^\s*((?:\d+:)?\d{1,2}:\d{1,2}(?:[.,]\d{1,3})?)\s*-+>\s*((?:\d+:)?\d{1,2}:\d{1,2}(?:[.,]\d{1,3})?)/;

  /** Remove voice directions such as [whispers]; they are not spoken. */
  function cleanScript(text) {
    return String(text).replace(/\[[^\]\n]*\]/g, ' ');
  }

  /** Words that contain at least one letter or digit, in any script. */
  function words(text) {
    return cleanScript(text).split(/\s+/).filter((w) => /[\p{L}\p{N}]/u.test(w));
  }

  /** Visible length: Hindi matras and other combining marks are not counted. */
  function visibleLength(text) {
    return [...text.replace(/\p{M}/gu, '')].length;
  }

  function checkWpm(wpm) {
    if (!(Number.isFinite(wpm) && wpm > 0)) throw new RangeError('wpm must be a positive number');
  }

  function estimateSeconds(text, wpm = 150) {
    checkWpm(wpm);
    return (words(text).length / wpm) * 60;
  }

  function formatTime(ms, format = 'srt') {
    ms = Math.max(0, Math.round(ms));
    const pad = (n, size) => String(n).padStart(size, '0');
    const h = Math.floor(ms / 3600000);
    const m = Math.floor(ms / 60000) % 60;
    const s = Math.floor(ms / 1000) % 60;
    return `${pad(h, 2)}:${pad(m, 2)}:${pad(s, 2)}${format === 'vtt' ? '.' : ','}${pad(ms % 1000, 3)}`;
  }

  function parseTime(value) {
    const [clock, fraction = '0'] = value.trim().split(/[.,]/);
    const parts = clock.split(':').map(Number);
    while (parts.length < 3) parts.unshift(0);
    return ((parts[0] * 60 + parts[1]) * 60 + parts[2]) * 1000 + Number(fraction.padEnd(3, '0'));
  }

  // Dr. Rs. a.m. e.g. डॉ. and similar: the full stop does not end a sentence.
  const ABBREVIATION = /^["'“‘(]*(?:(?:dr|mr|mrs|ms|prof|rs|st|vs|डॉ|रु|प्रो)|\p{L}(?:\.\p{L})+)\.$/iu;
  const endsSentence = (word) => /[.!?।॥…]["'”’)]*$/.test(word) && !ABBREVIATION.test(word);

  /** Split a script into short captions, never joining two sentences. */
  function splitCaptions(text, maxChars = 42) {
    if (!(Number.isFinite(maxChars) && maxChars > 0)) throw new RangeError('maxChars must be positive');
    const captions = [];
    for (const line of cleanScript(text).split(/\n+/)) {
      let current = '';
      let first = captions.length; // where this sentence's captions begin
      const finish = () => {
        // Avoid a lone last word: move words down from the caption above.
        const above = captions.length > first ? captions.pop().split(' ') : [];
        while (above.length > 1) {
          const longer = `${above[above.length - 1]} ${current}`;
          const shorter = above.slice(0, -1).join(' ');
          const gap = visibleLength(above.join(' ')) - visibleLength(current);
          const newGap = Math.abs(visibleLength(shorter) - visibleLength(longer));
          if (newGap >= gap || visibleLength(longer) > maxChars) break;
          current = longer;
          above.pop();
        }
        if (above.length) captions.push(above.join(' '));
        if (current) captions.push(current);
        current = '';
        first = captions.length;
      };
      for (const word of line.trim().split(/\s+/).filter(Boolean)) {
        const joined = current ? `${current} ${word}` : word;
        if (current && visibleLength(joined) > maxChars) {
          captions.push(current);
          current = word;
        } else {
          current = joined;
        }
        if (endsSentence(word)) finish();
      }
      finish();
    }
    return captions.filter((c) => words(c).length > 0);
  }

  /** Script to timed cues. Pass totalSeconds to fit a known audio length. */
  function scriptToCues(text, { wpm = 150, maxChars = 42, totalSeconds } = {}) {
    checkWpm(wpm);
    const captions = splitCaptions(text, maxChars);
    const counts = captions.map((c) => words(c).length);
    const totalWords = counts.reduce((a, b) => a + b, 0);
    if (!totalWords) return [];
    const totalMs = (totalSeconds > 0 ? totalSeconds : (totalWords / wpm) * 60) * 1000;
    let done = 0;
    return captions.map((caption, i) => {
      const start = Math.round((done / totalWords) * totalMs);
      done += counts[i];
      return { start, end: Math.round((done / totalWords) * totalMs), text: caption };
    });
  }

  /** Read SRT or VTT, including files with missing numbers or blank lines. */
  function parseSubtitles(input) {
    const lines = String(input).replace(/^\uFEFF/, '').replace(/\r\n?/g, '\n').split('\n');
    const isVtt = /^WEBVTT/.test(lines[0]);
    const at = [];
    lines.forEach((line, i) => { if (TIMING.test(line)) at.push(i); });

    return at.map((lineNo, i) => {
      const match = lines[lineNo].match(TIMING);
      let stop = lines.length;
      if (i + 1 < at.length) {
        stop = at[i + 1];
        const before = lines[stop - 1];
        const isNumber = /^\s*\d+\s*$/.test(before);
        const isVttId = isVtt && before.trim() !== '' && (lines[stop - 2] || '').trim() === '';
        if (stop - 1 > lineNo && (isNumber || isVttId)) stop -= 1;
      }
      let body = lines.slice(lineNo + 1, stop);
      if (isVtt) {
        const block = body.findIndex((l, n) =>
          /^(NOTE|STYLE|REGION)(\s|$)/.test(l) && (n === 0 || body[n - 1].trim() === ''));
        if (block >= 0) body = body.slice(0, block);
      }
      return {
        start: parseTime(match[1]),
        end: parseTime(match[2]),
        text: body.map((l) => l.trim()).filter(Boolean).join('\n'),
      };
    });
  }

  /** Repair cues. Returns { cues, report }; the input is not changed. */
  function fixCues(input, { shiftMs = 0, minMs = 700 } = {}) {
    const report = { removed: 0, reordered: 0, badEnd: 0, merged: 0, overlaps: 0, extended: 0 };
    let cues = input.map((c) => ({ ...c, start: c.start + shiftMs, end: c.end + shiftMs }));

    for (let i = 1; i < cues.length; i++) if (cues[i].start < cues[i - 1].start) report.reordered++;
    cues.sort((a, b) => a.start - b.start);

    for (const c of cues) {
      if (c.end <= c.start) { c.end = c.start + minMs; report.badEnd++; }
    }
    const before = cues.length;
    cues = cues.filter((c) => c.text.trim() && c.end > 0);
    report.removed = before - cues.length;
    for (const c of cues) c.start = Math.max(0, c.start);

    const merged = [];
    for (const c of cues) {
      const last = merged[merged.length - 1];
      if (last && c.start - last.start < 200) {
        if (last.text !== c.text) last.text += `\n${c.text}`;
        last.end = Math.max(last.end, c.end);
        report.merged++;
      } else merged.push(c);
    }

    merged.forEach((c, i) => {
      const next = merged[i + 1];
      if (next && c.end > next.start) { c.end = next.start; report.overlaps++; }
      if (c.end - c.start < minMs) {
        const end = Math.min(c.start + minMs, next ? next.start : Infinity);
        if (end > c.end) { c.end = end; report.extended++; }
      }
    });
    return { cues: merged, report };
  }

  function toSrt(cues) {
    return cues.map((c, i) =>
      `${i + 1}\n${formatTime(c.start)} --> ${formatTime(c.end)}\n${c.text}\n`).join('\n');
  }

  function toVtt(cues) {
    return 'WEBVTT\n\n' + cues.map((c) =>
      `${formatTime(c.start, 'vtt')} --> ${formatTime(c.end, 'vtt')}\n${c.text}\n`).join('\n');
  }

  return {
    cleanScript, words, visibleLength, estimateSeconds, formatTime, parseTime,
    splitCaptions, scriptToCues, parseSubtitles, fixCues, toSrt, toVtt,
  };
});
