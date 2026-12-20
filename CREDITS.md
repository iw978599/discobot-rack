# Credits

Discobot Rack is GPL-3.0. It uses code from:

| Source | Licence | Used for |
|---|---|---|
| [Discobot](https://github.com/iw978599/discobot) | GPL-3.0 | Sound helpers in `src/engine/dsp.ts`; the voices of Kick, Snare, Hat and Clap; how knobs turn (`src/ui/useKnobInteraction.ts`, `knobWheel.ts`); the WAV writer (`src/audio/wav.ts`); the shared clock (`src/guest/clock.ts`, from its example guest) |
| Discobot | GPL-3.0 | The look: colours, rails, panels and lettering in `src/ui/rack.css` |
| [Share Tech Mono](https://fonts.google.com/specimen/Share+Tech+Mono) | OFL-1.1 | Lit figures |
| [Barlow Condensed](https://github.com/jpt/barlow) | OFL-1.1 | Lettering |
| [Emilie Gillet's eurorack and stmlib](https://github.com/pichenettes/eurorack) | MIT | The sound code of Many Voices, Resonator, Struck Objects, Grain Cloud, Blender, Tidal Shapes and Random Tunes, compiled from the commits in `ports/SOURCES`. This is our own adaptation, and its author has no part in it |

## Licence of the ported sound code

Copyright 2012 to 2021 Emilie Gillet.

Permission is hereby granted, free of charge, to any person obtaining a copy of this software and associated documentation
files (the "Software"), to deal in the Software without restriction, including without limitation the rights to use, copy,
modify, merge, publish, distribute, sublicense, and/or sell copies of the Software, and to permit persons to whom the
Software is furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR IMPLIED, INCLUDING BUT NOT LIMITED TO THE
WARRANTIES OF MERCHANTABILITY, FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE AUTHORS OR
COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE,
ARISING FROM, OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE SOFTWARE.
