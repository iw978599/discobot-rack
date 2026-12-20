// Grain Cloud: a sound remembered for a moment and played back in pieces, from clouds. It runs at 32 kHz.
#include "port.h"
#include "clouds/dsp/frame.h"
#include "clouds/dsp/granular_processor.h"

PORT(4, 2, 48)
// In: left and right from -1 to 1, the freeze gate and the grain trigger.
// Settings: mode, position, size, pitch in semitones, density, texture, blend, spread, feedback, reverb, freeze.
static clouds::GranularProcessor processor;
static uint8_t large[118784] __attribute__((aligned(16)));
static uint8_t small[65536 - 128] __attribute__((aligned(16)));
static Resampler<2, 3, 32, 48> down[2];
static Resampler<3, 2, 32, 32> up[2];
static const int kInner = 32;
static bool was_high;

PORT_EXPORT(port_init) void port_init(uint32_t seed) {
  stmlib::Random::Seed(seed);
  processor.Init(large, sizeof(large), small, sizeof(small));
  processor.set_quality(0);
  processor.set_silence(false);
  for (int c = 0; c < 2; ++c) { down[c].Init(); up[c].Init(); }
}

PORT_EXPORT(port_render) void port_render() {
  processor.set_playback_mode(static_cast<clouds::PlaybackMode>(static_cast<int>(set_[0] + 0.5f)));
  clouds::Parameters* p = processor.mutable_parameters();
  p->position = Limit(set_[1], 0.0f, 1.0f);
  p->size = Limit(set_[2], 0.0f, 1.0f);
  p->pitch = Limit(set_[3], -48.0f, 48.0f);
  p->density = Limit(set_[4], 0.0f, 1.0f);
  p->texture = Limit(set_[5], 0.0f, 1.0f);
  p->dry_wet = Limit(set_[6], 0.0f, 1.0f);
  p->stereo_spread = Limit(set_[7], 0.0f, 1.0f);
  p->granular.stereo_spread = p->stereo_spread;
  p->feedback = Limit(set_[8], 0.0f, 1.0f);
  p->reverb = Limit(set_[9], 0.0f, 1.0f);
  bool high = false;
  for (int i = 0; i < kFrames; ++i) high = high || in_[3][i] > 1.0f;
  p->trigger = high && !was_high;
  p->gate = high;
  was_high = high;
  processor.set_freeze(set_[10] > 0.5f || in_[2][kFrames - 1] > 1.0f);

  float l[kInner], r[kInner];
  clouds::ShortFrame in[kInner], out[kInner];
  down[0].Process(in_[0], l, kFrames);
  down[1].Process(in_[1], r, kFrames);
  for (int i = 0; i < kInner; ++i) { in[i].l = ToShort(l[i]); in[i].r = ToShort(r[i]); }
  processor.Process(in, out, kInner);
  processor.Prepare();
  // The original lets the dry sound out at about a third of what it was. Here it comes out as it went in.
  const float dry = 1.0f - p->dry_wet, gain = (1.0f + 1.86f * dry * dry) / 32768.0f;
  for (int i = 0; i < kInner; ++i) { l[i] = out[i].l * gain; r[i] = out[i].r * gain; }
  up[0].Process(l, out_[0], kInner);
  up[1].Process(r, out_[1], kInner);
}
