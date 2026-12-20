# Roadmap

Asked for by the owner, in the order planned. What is done is in the README.

1. **Studio link** and **sample patches with tutorials**: under way (`docs/superpowers/plans`).
2. **Audio export**: a WAV of a length in bars, made faster than real time by the same engine, and recording what is played by hand.
3. **More modules**: about 35, with Orbit, Coral and Parrot, and those adapted from Mutable Instruments.
4. **Accounts and storage, signing in with Discobot Studio's account**: patches kept in the same account, by the same server.
   It needs changes to Discobot's server, which the owner's Discobot agent makes from a prompt, and no second account system here.
5. **Live sessions**, in the manner of Discobot's: several people in one rack. It builds on 4 and on the same server's live rooms.
6. **Talking to VCV Rack** (a friend's question). A web page cannot send Open Sound Control, which goes over UDP. Two ways:
   MIDI out, which browsers can send and VCV Rack takes in through a virtual MIDI cable, with nothing of ours to install; or a
   small program on the player's computer that passes OSC on from a WebSocket. MIDI first.
7. **Rearranging modules** is there (drag a module by its name, or Alt and the arrow keys on it) but is not found easily: show it
   better, with a grip on each panel.
