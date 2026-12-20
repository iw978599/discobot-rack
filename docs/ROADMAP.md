# Roadmap

Asked for by the owner, in the order planned. What is done is in the README.

1. **Modules adapted from Mutable Instruments**, under names of our own. The rest of the larger batch is in.
2. **Talking to VCV Rack** (a friend's question). A web page cannot send Open Sound Control, which goes over UDP. Two ways:
   MIDI out, which browsers can send and VCV Rack takes in through a virtual MIDI cable, with nothing of ours to install; or a
   small program on the player's computer that passes OSC on from a WebSocket. MIDI first.
