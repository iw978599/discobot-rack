// Resonator: something that rings when it is struck or fed, from rings.
#include "port.h"
#include "rings/dsp/dsp.h"
#include "rings/dsp/part.h"
#include "rings/dsp/strummer.h"

PORT(2, 2, 24)
// In: sound from -1 to 1, and the strum gate.
// Settings: model, note, structure, brightness, damping, position, how many ring at once, and whether
// In, Strum and Pitch are plugged in.
static rings::Part part;
static rings::Strummer strummer;
static uint16_t memory[32768];
static bool was_high;
static float level;

PORT_EXPORT(port_init) void port_init(uint32_t seed) {
  stmlib::Random::Seed(seed);
  strummer.Init(0.01f, rings::kSampleRate / kFrames);
  part.Init(memory);
}

PORT_EXPORT(port_render) void port_render() {
  rings::Patch patch;
  patch.structure = Limit(set_[2], 0.0f, 0.9995f);
  patch.brightness = Limit(set_[3], 0.0f, 1.0f);
  patch.damping = Limit(set_[4], 0.0f, 0.9995f);
  patch.position = Limit(set_[5], 0.0f, 0.9995f);
  const int voices = static_cast<int>(set_[6] + 0.5f);
  if (voices != part.polyphony()) part.set_polyphony(voices);
  part.set_model(static_cast<rings::ResonatorModel>(static_cast<int>(set_[0] + 0.5f)));

  bool high = false;
  for (int i = 0; i < kFrames; ++i) high = high || in_[1][i] > 1.0f;
  rings::PerformanceState state;
  state.internal_exciter = set_[7] < 0.5f;
  state.internal_strum = set_[8] < 0.5f;
  state.internal_note = set_[9] < 0.5f;
  state.strum = high && !was_high;
  state.tonic = 12.0f;
  state.note = set_[1] - 12.0f;
  state.fm = 0.0f;
  state.chord = static_cast<int>(patch.structure * (rings::kNumChords - 1) + 0.5f);
  was_high = high;

  float sound[kFrames];
  for (int i = 0; i < kFrames; ++i) {
    // As the original does: what is nearly silence is made silence.
    const float error = in_[0][i] * in_[0][i] - level;
    level += error * (error > 0.0f ? 0.1f : 0.0001f);
    sound[i] = in_[0][i] * (level <= 0.00003f ? level / 0.00003f : 1.0f);
  }
  strummer.Process(sound, kFrames, &state);
  part.Process(state, patch, sound, out_[0], out_[1], kFrames);
  // With several notes ringing, every other one comes out of the other side. Some of each is put in
  // both, so that nothing is lost by using only one.
  if (voices > 1) for (int i = 0; i < kFrames; ++i) {
    const float a = out_[0][i], b = out_[1][i];
    out_[0][i] = a * 0.8f + b * 0.5f;
    out_[1][i] = b * 0.8f + a * 0.5f;
  }
}
