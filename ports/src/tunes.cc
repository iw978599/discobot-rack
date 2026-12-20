// Random Tunes: chance with a memory, from marbles.
#include "port.h"
#include "marbles/random/random_generator.h"
#include "marbles/random/random_stream.h"
#include "marbles/random/t_generator.h"
#include "marbles/random/x_y_generator.h"

PORT(1, 7, 8)
// In: the clock. Out: three gates (0 or 1), three pitches and a drift, in volts.
// Settings: way of making gates, bias, jitter, memory (0 to 1, where 1 is a loop), length, spread, middle,
// steps, range, scale.
static marbles::RandomGenerator generator;
static marbles::RandomStream stream;
static marbles::TGenerator gates;
static marbles::XYGenerator voltages;
static stmlib::GateFlags clock_[8];
static stmlib::GateFlags last;
static float ramp[4][8];

// How much each note of a scale matters: the less there are, the sooner Steps leaves one out.
static const uint8_t kScales[5][12] = {
  { 255, 4, 96, 4, 160, 112, 4, 224, 4, 96, 4, 64 },
  { 255, 4, 96, 160, 4, 112, 4, 224, 64, 4, 96, 4 },
  { 255, 4, 128, 4, 160, 4, 4, 224, 4, 128, 4, 4 },
  { 255, 4, 4, 160, 4, 128, 4, 224, 4, 4, 128, 4 },
  { 255, 128, 128, 128, 128, 128, 128, 160, 128, 128, 128, 128 },
};

PORT_EXPORT(port_init) void port_init(uint32_t seed) {
  stmlib::Random::Seed(seed);
  generator.Init(seed);
  stream.Init(&generator);
  gates.Init(&stream, 48000.0f);
  voltages.Init(&stream, 48000.0f);
  for (int s = 0; s < 5; ++s) {
    marbles::Scale scale;
    scale.base_interval = 1.0f;
    scale.num_degrees = 12;
    for (int d = 0; d < 12; ++d) { scale.degree[d].voltage = d / 12.0f; scale.degree[d].weight = kScales[s][d]; }
    voltages.LoadScale(s, scale);
  }
}

PORT_EXPORT(port_render) void port_render() {
  for (int i = 0; i < kFrames; ++i) clock_[i] = last = stmlib::ExtractGateFlags(last, in_[0][i] > 1.0f);
  marbles::Ramps ramps;
  ramps.master = ramp[0];
  ramps.external = ramp[1];
  ramps.slave[0] = ramp[2];
  ramps.slave[1] = ramp[3];
  const float memory = Limit(set_[3], 0.0f, 1.0f) * 0.5f;
  const int length = static_cast<int>(Limit(set_[4], 1.0f, 16.0f) + 0.5f);
  bool open[kFrames * 2];
  gates.set_model(static_cast<marbles::TGeneratorModel>(static_cast<int>(set_[0] + 0.5f)));
  gates.set_range(marbles::T_GENERATOR_RANGE_1X);
  gates.set_rate(0.0f);
  gates.set_bias(Limit(set_[1], 0.0f, 1.0f));
  gates.set_jitter(Limit(set_[2], 0.0f, 1.0f));
  gates.set_deja_vu(memory);
  gates.set_length(length);
  gates.set_pulse_width_mean(0.5f);
  gates.set_pulse_width_std(0.0f);
  gates.Process(true, clock_, ramps, open, kFrames);

  marbles::GroupSettings x = {}, y = {};
  x.control_mode = y.control_mode = marbles::CONTROL_MODE_IDENTICAL;
  x.voltage_range = static_cast<marbles::VoltageRange>(static_cast<int>(set_[8] + 0.5f));
  x.spread = Limit(set_[5], 0.0f, 1.0f);
  x.bias = Limit(set_[6], 0.0f, 1.0f);
  x.steps = Limit(set_[7], 0.0f, 1.0f);
  x.deja_vu = memory;
  x.length = length;
  x.ratio.p = x.ratio.q = 1;
  x.scale_index = y.scale_index = static_cast<int>(set_[9] + 0.5f);
  y.voltage_range = marbles::VOLTAGE_RANGE_FULL;
  y.spread = y.bias = 0.5f;
  y.length = 1;
  y.ratio.p = 1;
  y.ratio.q = 8;
  float volts[kFrames * 4];
  voltages.Process(marbles::CLOCK_SOURCE_INTERNAL_T1_T2_T3, x, y, clock_, ramps, volts, kFrames);
  for (int i = 0; i < kFrames; ++i) {
    out_[0][i] = open[i * 2] ? 1.0f : 0.0f;
    out_[1][i] = ramp[0][i] < 0.5f ? 1.0f : 0.0f;
    out_[2][i] = open[i * 2 + 1] ? 1.0f : 0.0f;
    for (int c = 0; c < 4; ++c) out_[3 + c][i] = volts[i * 4 + c];
  }
}
