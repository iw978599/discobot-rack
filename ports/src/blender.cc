// Blender: two sounds made into one, in seven ways, from warps. It runs at 96 kHz.
#include "port.h"
#include "warps/dsp/modulator.h"

PORT(2, 2, 24)
// In: the carrier and the modulator, from -1 to 1.
// Settings: way (0 to 1 over nine places), timbre, carrier (0 is the input), note, and both levels.
static warps::Modulator modulator;
static Resampler<2, 1, 32, 24> up[2];
static Resampler<1, 2, 64, 48> down[2];
static const int kInner = 48;

PORT_EXPORT(port_init) void port_init(uint32_t seed) {
  stmlib::Random::Seed(seed);
  modulator.Init(96000.0f);
  for (int c = 0; c < 2; ++c) { up[c].Init(); down[c].Init(); }
}

PORT_EXPORT(port_render) void port_render() {
  warps::Parameters* p = modulator.mutable_parameters();
  p->modulation_algorithm = Limit(set_[0], 0.0f, 1.0f);
  p->modulation_parameter = Limit(set_[1], 0.0f, 1.0f);
  p->carrier_shape = static_cast<int32_t>(set_[2] + 0.5f);
  p->note = Limit(set_[3], 0.0f, 120.0f);
  p->channel_drive[0] = Limit(set_[4], 0.0f, 1.0f);
  p->channel_drive[1] = Limit(set_[5], 0.0f, 1.0f);
  p->frequency_shift_pot = 0.5f;
  p->frequency_shift_cv = p->phase_shift = 0.0f;
  float a[kInner], b[kInner];
  warps::ShortFrame in[kInner], out[kInner];
  up[0].Process(in_[0], a, kFrames);
  up[1].Process(in_[1], b, kFrames);
  for (int i = 0; i < kInner; ++i) { in[i].l = ToShort(a[i]); in[i].r = ToShort(b[i]); }
  modulator.Process(in, out, kInner);
  for (int i = 0; i < kInner; ++i) { a[i] = out[i].l / 32768.0f; b[i] = out[i].r / 32768.0f; }
  down[0].Process(a, out_[0], kInner);
  down[1].Process(b, out_[1], kInner);
}
