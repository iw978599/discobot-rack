// Many Voices: twenty-four ways of making a sound, from plaits.
#include "port.h"
#include "plaits/dsp/dsp.h"
#include "plaits/dsp/voice.h"

PORT(1, 2, 12)
// Settings: voice, note, harmonics, timbre, morph, decay, colour, whether Trigger is plugged in.
static plaits::Voice voice;
static char memory[32768] __attribute__((aligned(16)));

PORT_EXPORT(port_init) void port_init(uint32_t seed) {
  stmlib::Random::Seed(seed);
  stmlib::BufferAllocator allocator(memory, sizeof(memory));
  voice.Init(&allocator);
}

PORT_EXPORT(port_render) void port_render() {
  plaits::Patch patch = {};
  plaits::Modulations more = {};
  patch.engine = static_cast<int>(set_[0] + 0.5f);
  patch.note = 0.0f;
  more.note = set_[1];
  patch.harmonics = set_[2];
  patch.timbre = set_[3];
  patch.morph = set_[4];
  patch.decay = set_[5];
  patch.lpg_colour = set_[6];
  more.trigger_patched = set_[7] > 0.5f;
  more.trigger = in_[0][kFrames - 1] > 1.0f ? 1.0f : 0.0f;
  more.level = 1.0f;
  // The game chip has an envelope of its own, set by this and not by the decay: the lower, the longer.
  patch.timbre_modulation_amount = patch.engine == 7 ? 0.8f - 0.6f * patch.decay : 0.0f;
  plaits::Voice::Frame frames[kFrames];
  voice.Render(patch, more, frames, kFrames);
  for (int i = 0; i < kFrames; ++i) {
    out_[0][i] = frames[i].out / 32768.0f;
    out_[1][i] = frames[i].aux / 32768.0f;
  }
}
