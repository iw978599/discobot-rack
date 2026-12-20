#!/usr/bin/env bash
# Builds every port into <out>. Needs Emscripten active (.github/workflows/ports.yml).
#   ports/build.sh <work dir> <out dir>
set -euo pipefail
here="$(cd "$(dirname "$0")" && pwd)"
work="$(mkdir -p "$1" && cd "$1" && pwd)"
out="$(mkdir -p "$2" && cd "$2" && pwd)"

while read -r name url commit; do
  [ -n "$name" ] || continue
  if [ ! -d "$work/$name/.git" ]; then
    git init -q "$work/$name"
    git -C "$work/$name" remote add origin "$url"
    git -C "$work/$name" fetch -q --depth 1 origin "$commit"
    git -C "$work/$name" checkout -q FETCH_HEAD
  fi
  test "$(git -C "$work/$name" rev-parse HEAD)" = "$commit"
done < "$here/SOURCES"
root="$work/eurorack"
# The code asks for "stmlib/...", which is a submodule there.
rm -rf "$root/stmlib" && cp -r "$work/stmlib" "$root/stmlib"

# The one change made to their code. A sound that dies away goes on as numbers too small to write in the
# usual way, which the original chip rounds to nothing and a browser works out at up to fifty times the
# cost. A constant 300 dB down, in the filters where it happens, keeps them out of that range.
tiny() {
  local file="$root/$1" from="$2" to="$3" wanted="$4"
  test "$(grep -cF "$from" "$file")" = "$wanted" || { echo "$1 is not as it was: $from" >&2; exit 1; }
  sed -i "s/$(printf '%s' "$from" | sed 's/[*.[]/\\&/g')/$to/" "$file"
  ! grep -qF "$from" "$file"
}
tiny stmlib/dsp/filter.h 'hp = (in - ' 'hp = (in + 1e-15f - ' 2
tiny stmlib/dsp/filter.h 'hp = (*in - ' 'hp = (*in + 1e-15f - ' 6
tiny plaits/dsp/physical_modelling/resonator.h 'hp = (s_in - ' 'hp = (s_in + 1e-15f - ' 1
tiny stmlib/dsp/dsp.h '* ((in) - out);' '* ((in) + 1e-15f - out);' 1

# TEST gives the plain C++ in place of the chip's own instructions.
flags=(-O3 -std=c++14 -fno-exceptions -fno-rtti -DTEST -include cstdio -include cstdlib -include cmath -include algorithm
  -Wno-everything -I"$root" -I"$here/src" -ffile-prefix-map="$work"=. -ffile-prefix-map="$here"=ports
  -sSTANDALONE_WASM --no-entry -sSTACK_SIZE=131072 -sINITIAL_MEMORY=4194304 -sALLOW_MEMORY_GROWTH=0 -sASSERTIONS=0)
shared=("$root/stmlib/dsp/units.cc" "$root/stmlib/dsp/atan.cc" "$root/stmlib/utils/random.cc")

build() {
  local name="$1"; shift
  em++ "${flags[@]}" "$here/src/$name.cc" "$@" "${shared[@]}" -o "$out/$name.wasm" 2> "$out/$name.log" || { head -60 "$out/$name.log"; return 1; }
  rm "$out/$name.log"
}
cc() { find "$@" -name '*.cc' | sort; }
jobs=()
build voices $(cc "$root/plaits/dsp") "$root/plaits/resources.cc" & jobs+=($!)
build resonator $(cc "$root/rings/dsp") "$root/rings/resources.cc" & jobs+=($!)
build struck $(cc "$root/elements/dsp") "$root/elements/resources.cc" & jobs+=($!)
build grains $(cc "$root/clouds/dsp") "$root/clouds/resources.cc" & jobs+=($!)
build blender $(cc "$root/warps/dsp") "$root/warps/resources.cc" & jobs+=($!)
build tidal "$root/tides2/poly_slope_generator.cc" "$root/tides2/resources.cc" & jobs+=($!)
build tunes $(cc "$root/marbles/random") "$root/marbles/ramp/ramp_extractor.cc" "$root/marbles/resources.cc" & jobs+=($!)
failed=0
for job in "${jobs[@]}"; do wait "$job" || failed=1; done
[ "$failed" = 0 ]

(cd "$out" && { echo "$(em++ --version | head -1)"; cat "$here/SOURCES"; sha256sum *.wasm; } > BUILD.txt)
cat "$out/BUILD.txt"
ls -l "$out"
