// The plain shape every port has. The rack writes a block of inputs and the settings, calls
// port_render, and reads a block of outputs. Everything is at 48,000 samples a second.
#pragma once
#include <cmath>
#include <cstdint>
#include <cstring>
#include "stmlib/stmlib.h"
#include "stmlib/utils/random.h"

#define PORT_EXPORT(name) extern "C" __attribute__((used, export_name(#name)))

#define PORT(INPUTS, OUTPUTS, BLOCK)                                  \
  static const int kIns = INPUTS, kOuts = OUTPUTS, kFrames = BLOCK;   \
  static float in_[INPUTS][BLOCK];                                    \
  static float out_[OUTPUTS][BLOCK];                                  \
  static float set_[16];                                              \
  PORT_EXPORT(port_in) float* port_in() { return &in_[0][0]; }        \
  PORT_EXPORT(port_out) float* port_out() { return &out_[0][0]; }     \
  PORT_EXPORT(port_set) float* port_set() { return set_; }            \
  PORT_EXPORT(port_block) int port_block() { return BLOCK; }

inline float Limit(float x, float low, float high) { return x < low ? low : x > high ? high : x; }
inline short ToShort(float x) { return static_cast<short>(Limit(x, -1.0f, 1.0f) * 32767.0f); }

// Changes the sample rate by L/M, for the ports whose code is written for another one. Each block
// given must come to a whole number of samples.
template<int L, int M, int kTaps, int kMost>
class Resampler {
 public:
  void Init() {
    const double pi = 3.14159265358979323846;
    const int size = kTaps * L;
    const double cutoff = 0.92 / (L > M ? L : M);
    for (int i = 0; i < size; ++i) {
      const double t = i - (size - 1) * 0.5, x = pi * cutoff * t;
      const double wave = fabs(x) < 1e-9 ? 1.0 : sin(x) / x;
      const double w = 2.0 * pi * i / (size - 1);
      taps_[i % L][i / L] = static_cast<float>(wave * (0.42 - 0.5 * cos(w) + 0.08 * cos(2.0 * w)));
    }
    for (int p = 0; p < L; ++p) {
      float sum = 0.0f;
      for (int t = 0; t < kTaps; ++t) sum += taps_[p][t];
      for (int t = 0; t < kTaps; ++t) taps_[p][t] /= sum;
    }
    memset(line_, 0, sizeof(line_));
  }
  void Process(const float* in, float* out, int size) {
    memcpy(&line_[kTaps - 1], in, size * sizeof(float));
    const int count = size * L / M;
    for (int k = 0; k < count; ++k) {
      const float* x = &line_[kTaps - 1 + k * M / L];
      const float* h = taps_[(k * M) % L];
      float sum = 0.0f;
      for (int t = 0; t < kTaps; ++t) sum += h[t] * x[-t];
      out[k] = sum;
    }
    memmove(line_, &line_[size], (kTaps - 1) * sizeof(float));
  }
 private:
  float taps_[L][kTaps];
  float line_[kTaps - 1 + kMost];
};
