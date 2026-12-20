# Studio link, then sample patches with tutorials

The owner asked for both on 2026-12-19. The link is stage 3 of the design in `../specs`; Discobot's side of it is
already built (its `docs/GUEST_PROTOCOL.md`). The sample patches bring forward the design's "starter patches".

## The link

- **Engine.** `setSync({ bpm, frame, beat })` says which sample a beat falls on. The beat is drawn towards that by at most
  2 % so two clocks that drift never make a step play twice. A tempo change waits for its own beat. `event()` plays a note,
  hit or stop on an exact sample. `setHeld()` says which lanes Discobot has given the rack.
- **Discobot Lane.** Lane (Synth 1 to 5) and Mode (Play, Listen). Out: Pitch, Gate, Velocity. In: Left, Right, the sound
  that goes back to the lane. While the lane is not being played, that sound goes to the speakers with the rest.
- **Discobot Drums.** A pulse for each of the eight drums, and how hard the last was hit.
- **`GuestLink`** speaks the protocol and knows nothing of the browser, so it is tested with a stand-in for Discobot.
- **"Play With" on a lane** adds a Discobot Lane if there is none for it. If it is the rack's first, whatever the Sequencer
  or Keyboard was plugged into, and whatever fed the Output, is moved to it, so the lane sounds at once. One Undo.
- In Discobot the rack has no Play or tempo of its own, saves nothing in this browser, and its whole patch is the guest's
  settings, kept with each scene. A patch over 100,000 characters is not sent, since Discobot would drop it, and says so.
- Stop in Discobot silences the rack. A key played on a lane while stopped wakes it until shortly after the key is let go.

## Sample patches and their tutorials

- About eight, each showing a different idea, in Patch, Sample patches. Opening one is one Undo.
- Each is written as a list of build steps. The patch is what the steps make, so a tutorial can never disagree with it.
- A tutorial starts from an empty rack and does one step at a time, saying why; the player can do a step by hand or have it
  done, go back, and hear the patch grow. It uses the tour's card.

## Checks

Unit tests for the engine's timing, the lane modules, the link, the moves made by "Play With", and every sample patch
(sounds, stays in range, every step changes something). Browser tests with a stand-in for Discobot in a page. Then one look
at the rack inside the real studio.
