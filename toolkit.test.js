'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const T = require('./toolkit.js');

test('counts Hindi and English words, skipping voice tags and lone punctuation', () => {
  assert.equal(T.words('नमस्ते दोस्तों - [whispers softly] welcome back!').length, 4);
});

test('estimates duration from words per minute', () => {
  assert.equal(T.estimateSeconds('word '.repeat(150), 150), 60);
  assert.equal(T.estimateSeconds('', 150), 0);
  assert.throws(() => T.estimateSeconds('hi', 0), RangeError);
});

test('formats and parses times', () => {
  assert.equal(T.formatTime(3723004), '01:02:03,004');
  assert.equal(T.formatTime(59999.6), '00:01:00,000');
  assert.equal(T.parseTime('01:02:03,004'), 3723004);
  assert.equal(T.parseTime('02:03.5'), 123500);
});

test('does not count Hindi matras in caption length', () => {
  assert.equal(T.visibleLength('हिन्दी'), 3);
});

test('splits captions at the danda and at the length limit', () => {
  assert.deepEqual(T.splitCaptions('यह पहला है। यह दूसरा है।'), ['यह पहला है।', 'यह दूसरा है।']);
  assert.deepEqual(T.splitCaptions('one two three four', 9), ['one two', 'three', 'four']);
  assert.deepEqual(T.splitCaptions('aa bb cc dd ee. ff', 11), ['aa bb cc', 'dd ee.', 'ff']);
});

test('fits cues to a known audio length without gaps', () => {
  const cues = T.scriptToCues('One two three. Four five. Six.', { totalSeconds: 12 });
  assert.equal(cues[0].start, 0);
  assert.equal(cues.at(-1).end, 12000);
  for (let i = 1; i < cues.length; i++) assert.equal(cues[i].start, cues[i - 1].end);
  assert.deepEqual(T.scriptToCues('  '), []);
});

test('SRT and VTT survive a round trip', () => {
  const cues = [{ start: 0, end: 1500, text: 'नमस्ते' }, { start: 1500, end: 3000, text: 'a\nb' }];
  assert.deepEqual(T.parseSubtitles(T.toSrt(cues)), cues);
  assert.deepEqual(T.parseSubtitles(T.toVtt(cues)), cues);
});

test('reads messy SRT: BOM, CRLF, dots, missing blank lines and numbers', () => {
  const srt = '\uFEFF1\r\n00:00:01.000 --> 00:00:02.000\r\nHello\r\n2\r\n00:00:03,000 --> 00:00:04,000\r\nWorld\r\n\r\n00:00:05,000 --> 00:00:06,000\r\nEnd';
  assert.deepEqual(T.parseSubtitles(srt).map((c) => c.text), ['Hello', 'World', 'End']);
});

test('ignores VTT ids and notes', () => {
  const vtt = 'WEBVTT\n\nintro\n00:01.000 --> 00:02.000 align:start\nHi\n\nNOTE secret\n\nend\n00:03.000 --> 00:04.000\nBye';
  assert.deepEqual(T.parseSubtitles(vtt).map((c) => c.text), ['Hi', 'Bye']);
});

test('fixes order, overlaps, bad ends, empty and duplicate cues', () => {
  const input = [
    { start: 5000, end: 6000, text: 'C' },
    { start: 0, end: 3000, text: 'A' },
    { start: 2000, end: 1000, text: 'B' },
    { start: 5000, end: 6500, text: 'C' },
    { start: 8000, end: 9000, text: ' ' },
  ];
  const { cues, report } = T.fixCues(input);
  assert.deepEqual(cues, [
    { start: 0, end: 2000, text: 'A' },
    { start: 2000, end: 2700, text: 'B' },
    { start: 5000, end: 6500, text: 'C' },
  ]);
  assert.deepEqual(report, { removed: 1, reordered: 1, badEnd: 1, merged: 1, overlaps: 1, extended: 0 });
  assert.equal(input[0].start, 5000);
});

test('shifts cues and drops those that end before zero', () => {
  const { cues } = T.fixCues(
    [{ start: 0, end: 1000, text: 'A' }, { start: 1500, end: 4000, text: 'B' }], { shiftMs: -2000 });
  assert.deepEqual(cues, [{ start: 0, end: 2000, text: 'B' }]);
});

test('abbreviations do not end a caption', () => {
  assert.deepEqual(T.splitCaptions('Dr. Smith left at 9 a.m. on Monday. Bye.'), ['Dr. Smith left at 9 a.m. on Monday.', 'Bye.']);
  assert.deepEqual(T.splitCaptions('डॉ. शर्मा ने Rs. 500 दिए।'), ['डॉ. शर्मा ने Rs. 500 दिए।']);
});

test('does not leave a short last word alone', () => {
  assert.deepEqual(T.splitCaptions('500 mahina bachata hai.', 20), ['500 mahina', 'bachata hai.']);
});
