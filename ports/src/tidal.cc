// Tidal Shapes: four slopes that belong together, from tides (the second one).
#include "port.h"
#include "tides2/poly_slope_generator.h"

PORT(1, 4, 8)
// In: the trigger.
// Settings: mode, what the four outputs are, whether it is fast enough to hear, cycles a sample, slope,
// shape, smoothness, shift, whether Trigger is plugged in.
static tides::PolySlopeGenerator generator;
static stmlib::GateFlags flags[8];
static stmlib::GateFlags last;
static int outputs = -1;
static bool begun;

PORT_EXPORT(port_init) void port_init(uint32_t seed) { stmlib::Random::Seed(seed); generator.Init(); }

PORT_EXPORT(port_render) void port_render() {
  const bool patched = set_[8] > 0.5f;
  for (int i = 0; i < kFrames; ++i) flags[i] = last = patched ? stmlib::ExtractGateFlags(last, in_[0][i] > 1.0f) : stmlib::GATE_FLAG_LOW;
  const int what = static_cast<int>(set_[1] + 0.5f);
  if (what != outputs) { generator.Reset(); outputs = what; }
  tides::PolySlopeGenerator::OutputSample made[kFrames];
  if (!begun) {
    // Once waits for its first trigger. Left to itself it begins with a turn that nobody asked for.
    begun = true;
    static const stmlib::GateFlags none[kFrames] = {};
    if (set_[0] < 0.5f) for (int n = 0; n < 8; ++n) generator.Render(tides::RAMP_MODE_AD, static_cast<tides::OutputMode>(what), tides::RANGE_CONTROL, 0.25f, 0.5f, 0.5f, 0.5f, 0.5f, none, NULL, made, kFrames);
  }
  generator.Render(
      static_cast<tides::RampMode>(static_cast<int>(set_[0] + 0.5f)), static_cast<tides::OutputMode>(what),
      set_[2] > 0.5f ? tides::RANGE_AUDIO : tides::RANGE_CONTROL,
      Limit(set_[3], 0.0000001f, 0.25f), Limit(set_[4], 0.0f, 1.0f), Limit(set_[5], 0.0f, 1.0f), Limit(set_[6], 0.0f, 1.0f), Limit(set_[7], 0.0f, 1.0f),
      flags, NULL, made, kFrames);
  for (int c = 0; c < 4; ++c) for (int i = 0; i < kFrames; ++i) out_[c][i] = made[i].channel[c];
}
