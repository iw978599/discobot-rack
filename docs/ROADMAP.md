# Roadmap

Asked for by the owner, in the order planned. What is done is in the README.

1. **More modules**: about 35, with Orbit, Coral and Parrot, and those adapted from Mutable Instruments.
2. **Accounts and storage, signing in with Discobot Studio's account**: patches kept in the same account, by the same server.
   Discobot's server needs somewhere to keep racks: `docs/PROMPT_FOR_DISCOBOT_ACCOUNTS.md` is the prompt for the owner's Discobot
   agent, and holds the contract both sides are built to. The two apps share an address, so they share the sign-in.
3. **Live sessions**, in the manner of Discobot's: several people in one rack. It builds on 2 and on the same server's live rooms.
4. **Talking to VCV Rack** (a friend's question). A web page cannot send Open Sound Control, which goes over UDP. Two ways:
   MIDI out, which browsers can send and VCV Rack takes in through a virtual MIDI cable, with nothing of ours to install; or a
   small program on the player's computer that passes OSC on from a WebSocket. MIDI first.
