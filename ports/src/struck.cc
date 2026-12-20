// Struck Objects: bowing, blowing and striking things that ring, from elements. It runs at 32 kHz.
#include "port.h"
#include "elements/dsp/dsp.h"
#include "elements/dsp/part.h"

PORT(2, 2, 24)
// In: sound from outside, and the gate.
// Settings: note, bow, blow, strike, hardness, shape, brightness, damping, position, space, strength.
static elements::Part part;
static uint16_t memory[32768];
static Resampler<2, 3, 32, 24> down;
static Resampler<3, 2, 32, 16> up[2];
static const int kInner = 16;

PORT_EXPORT(port_init) void port_init(uint32_t seed) {
  stmlib::Random::Seed(seed);
  part.Init(memory);
  part.Seed(&seed, 1);
  down.Init(); up[0].Init(); up[1].Init();
}

PORT_EXPORT(port_render) void port_render() {
  elements::Patch* patch = part.mutable_patch();
  const float most = 0.9995f;
  patch->exciter_envelope_shape = 0.5f;
  patch->exciter_bow_level = set_[1];
  patch->exciter_blow_level = set_[2];
  patch->exciter_strike_level = set_[3];
  patch->exciter_bow_timbre = patch->exciter_blow_timbre = Limit(set_[4], 0.0f, most);
  patch->exciter_strike_timbre = Limit(set_[4], 0.0f, 0.995f);
  patch->exciter_blow_meta = patch->exciter_strike_meta = 0.5f;
  patch->resonator_geometry = Limit(set_[5], 0.0f, most);
  patch->resonator_brightness = Limit(set_[6], 0.0f, most);
  patch->resonator_damping = Limit(set_[7], 0.0f, most);
  patch->resonator_position = Limit(set_[8], 0.0f, most);
  patch->space = set_[9];
  elements::PerformanceState state;
  state.gate = in_[1][kFrames - 1] > 1.0f;
  state.note = set_[0];
  state.modulation = 0.0f;
  state.strength = Limit(set_[10], 0.0f, 0.999f);
  float sound[kInner], silence[kInner] = {}, main[kInner], aux[kInner];
  down.Process(in_[0], sound, kFrames);
  part.Process(state, silence, sound, main, aux, kInner);
  up[0].Process(aux, out_[0], kInner);
  up[1].Process(main, out_[1], kInner);
}
