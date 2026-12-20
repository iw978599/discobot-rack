# Ported modules

Seven modules run Emilie Gillet's code from [pichenettes/eurorack](https://github.com/pichenettes/eurorack) (MIT),
compiled for the browser. Each `src/<name>.cc` here is a small wrapper that gives one of them the same plain shape:
settings in, a block of sound in, a block of sound out.

The maker's name is a trademark and asks not to be used on work made from the code, so the modules have names of our own.
The credit is in `CREDITS.md` and on each module.

- `SOURCES` pins the commits that are built. Nothing of theirs is copied here. `build.sh` makes one change to it, for speed, and says what and why.
- `build.sh <work> <out>` fetches and builds them. It is run by `.github/workflows/ports.yml`, which tests what it made
  and checks that `src/ports/*.wasm` is exactly that.
- To change one: edit it, push, download the run's `ports` artifact into `src/ports`, and commit it.
