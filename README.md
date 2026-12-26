# YT Creator Toolkit

Free browser tools for YouTube creators who work in Hindi, Hinglish or English. No sign-up, no upload, no dependencies.

- **Script to time:** estimates how long a script takes to speak.
- **Script to subtitles:** makes an SRT or VTT file, optionally fitted to your real audio length.
- **Subtitle repair:** fixes overlaps, wrong order, reversed times, empty captions and numbering, and shifts timing.

Hindi is handled properly: sentences end at `।`, and matras are not counted in caption length.

## Use it

Open **https://sparkytools.github.io/yt-creator-toolkit/** in any browser, on a computer or phone.

To use it offline, download the project and open `index.html`.

## Use the functions in code

```js
const T = require('./toolkit.js');

T.estimateSeconds('Namaste dosto, welcome back!', 150);
T.toSrt(T.scriptToCues('Pehla sentence. Doosra sentence.', { totalSeconds: 5 }));
T.toSrt(T.fixCues(T.parseSubtitles(brokenSrt), { shiftMs: 500 }).cues);
```

## Limits

- Script timing is an estimate from words per minute. It does not listen to audio, so check captions against the video.
- Subtitle files must be UTF-8.
- VTT styling, positions and notes are not kept.

## Test

Needs Node.js 18 or newer.

```
node --test
```

## Contributing

Bug reports and pull requests are welcome. For a subtitle bug, include a short sample file that shows it, and add a test with your fix.

## License

[MIT](LICENSE)
