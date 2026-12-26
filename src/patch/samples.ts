import { add, fitRows, notes, plug, turn, write, type Sample } from './build.ts';

// The sample patches, from the simplest. Each is here for an idea the others do not show, and its
// steps are its tutorial (build.ts).

const WRITTEN: Sample[] = [
  {
    id: 'first-voice', name: 'First voice', tempo: 110,
    about: 'The classic synth voice: a tone, a filter and an envelope. Start here.',
    steps: [
      {
        title: 'A tone', why: 'An Oscillator makes a tone and never stops. The Output takes it to your speakers. This is the smallest patch that makes a sound.',
        actions: [add('tone', 'oscillator'), add('out', 'output'), plug('tone.out', 'out.left')],
      },
      {
        title: 'A tune', why: 'The Sequencer sends a voltage for each note, and the Oscillator turns that into pitch. The notes run together, because nothing is shutting the sound between them yet.',
        actions: [add('seq', 'sequencer'), notes('seq', [0, 3, 7, 10, 12, 7, 5, 3]), plug('seq.pitch', 'tone.pitch')],
      },
      {
        title: 'Separate notes', why: 'The Amplifier opens and shuts the sound. The Envelope tells it when: the Gate says a note has begun, and the Envelope draws how it rises and fades.',
        actions: [add('env', 'envelope', 1), add('amp', 'amplifier'), plug('seq.gate', 'env.gate'), plug('env.out', 'amp.move'), plug('tone.out', 'amp.in'), plug('amp.out', 'out.left')],
      },
      {
        title: 'A filter', why: 'A Filter takes away the bright part of the tone. Set low, it is round and dull. It goes between the tone and the Amplifier.',
        actions: [add('filter', 'filter'), turn('filter.cutoff', 350), plug('tone.out', 'filter.in'), plug('filter.out', 'amp.in')],
      },
      {
        title: 'A filter that moves', why: 'The same Envelope can move the Filter too, so each note starts bright and darkens as it fades. This one cable is most of what people mean by a synth sound.',
        actions: [plug('env.out', 'filter.move'), turn('filter.amount', 0.6), turn('filter.peak', 0.5)],
      },
    ],
  },
  {
    id: 'wobble-bass', name: 'Wobble bass', tempo: 140,
    about: 'A low, growling bass. Shows an LFO turning a knob for you.',
    steps: [
      {
        title: 'A low note', why: 'Two octaves down and nearly a pulse, the Oscillator has plenty of buzz for a filter to work on.',
        actions: [add('seq', 'sequencer'), notes('seq', [0, 0, 0, 3, 0, 0, -2, -5]), turn('seq.speed', 0), turn('seq.length', 90), add('tone', 'oscillator'), turn('tone.octave', -2), turn('tone.shape', 0.75), plug('seq.pitch', 'tone.pitch')],
      },
      {
        title: 'Into a filter', why: 'The Filter is set low, with a strong Peak, so wherever it is moved to will be heard clearly.',
        actions: [add('filter', 'filter'), turn('filter.cutoff', 260), turn('filter.peak', 0.6), add('out', 'output'), plug('tone.out', 'filter.in'), plug('filter.out', 'out.left')],
      },
      {
        title: 'The wobble', why: 'An LFO is a wave too slow to hear. Plugged into Move, it turns the Filter up and down about five times a second. Change its Rate and you change the wobble.',
        actions: [add('lfo', 'lfo'), turn('lfo.rate', 4.67), plug('lfo.out', 'filter.move'), turn('filter.amount', 0.55)],
      },
      {
        title: 'Some dirt', why: 'Drive pushes the sound until it breaks up, which adds harmonics the ear hears as loud and close.',
        actions: [add('drive', 'drive', 1), turn('drive.amount', 0.5), plug('filter.out', 'drive.in'), plug('drive.out', 'out.left')],
      },
      {
        title: 'Notes that let go', why: 'An Envelope and Amplifier shut the bass between notes, which gives it a pulse. The short Release keeps it tight.',
        actions: [add('env', 'envelope', 1), turn('env.sustain', 0.8), turn('env.release', 80), add('amp', 'amplifier', 1), plug('seq.gate', 'env.gate'), plug('env.out', 'amp.move'), plug('drive.out', 'amp.in'), plug('amp.out', 'out.left')],
      },
    ],
  },
  {
    id: 'drum-circle', name: 'Drum circle', tempo: 118,
    about: 'A beat with no sequencer. Shows rhythms made by spreading hits round a circle.',
    steps: [
      {
        title: 'Four on the floor', why: 'Euclid spreads hits as evenly as it can. Four hits in sixteen steps is one on every beat: the kick of most dance music.',
        actions: [add('kickSteps', 'euclid', 0, 'Kick'), turn('kickSteps.steps', 16), turn('kickSteps.hits', 4), add('kick', 'kick'), plug('kickSteps.out', 'kick.trigger'), add('mix', 'mixer'), add('out', 'output'), plug('kick.out', 'mix.in1'), plug('mix.out', 'out.left')],
      },
      {
        title: 'The answer', why: 'Two hits in sixteen, turned so they fall on the second and fourth beats. Turn slides a rhythm round without changing its shape.',
        actions: [add('snareSteps', 'euclid', 1, 'Snare'), turn('snareSteps.steps', 16), turn('snareSteps.hits', 2), turn('snareSteps.turn', 4), add('snare', 'snare', 1), plug('snareSteps.out', 'snare.trigger'), plug('snare.out', 'mix.in2')],
      },
      {
        title: 'Something uneven', why: 'Seven hits will not divide into sixteen, so the gaps have to differ. That unevenness is what makes the hat swing.',
        actions: [add('hatSteps', 'euclid', 1, 'Hat'), turn('hatSteps.steps', 16), turn('hatSteps.hits', 7), add('hat', 'hat', 1), plug('hatSteps.out', 'hat.trigger'), plug('hat.out', 'mix.in3'), turn('mix.level3', 0.45)],
      },
      {
        title: 'A hat that opens', why: 'A slow square LFO holds the hat open for part of the time, so the same hits ring out and then close again.',
        actions: [add('lfo', 'lfo', 2), turn('lfo.shape', 3), turn('lfo.rate', 0.5), plug('lfo.out', 'hat.open')],
      },
      {
        title: 'A room', why: 'A small Reverb puts the three drums in one place, so that they sound like a kit and not three machines.',
        actions: [add('room', 'reverb', 2), turn('room.size', 0.3), turn('room.mix', 0.2), plug('mix.out', 'room.in'), plug('room.left', 'out.left'), plug('room.right', 'out.right')],
      },
    ],
  },
  {
    id: 'random-garden', name: 'Random garden', tempo: 96,
    about: 'Music that writes itself and never repeats. Shows chance kept in key.',
    steps: [
      {
        title: 'Catch something random', why: 'With nothing in its In, Sample and hold catches a new random voltage each time the Clock ticks.',
        actions: [add('clock', 'clock'), turn('clock.speed', 3), add('chance', 'sample-hold'), plug('clock.out', 'chance.trigger')],
      },
      {
        title: 'Make it smaller', why: 'That is ten octaves of chance, which is too much. An Attenuator shrinks it to about two.',
        actions: [add('size', 'attenuator'), turn('size.amount', 0.22), plug('chance.out', 'size.in')],
      },
      {
        title: 'Keep it in key', why: 'A Quantizer moves every voltage to the nearest note of a scale. Five-note scales have no wrong notes, so chance sounds chosen.',
        actions: [add('scale', 'quantizer'), turn('scale.scale', 3), plug('size.out', 'scale.in'), add('tone', 'oscillator'), turn('tone.shape', 0.12), plug('scale.pitch', 'tone.pitch')],
      },
      {
        title: 'Only new notes', why: 'The Quantizer gives a pulse when the note changes. Using that as the gate leaves a gap whenever chance picks the same note twice, so it breathes.',
        actions: [add('env', 'envelope', 1), turn('env.attack', 12), turn('env.decay', 900), turn('env.sustain', 0), turn('env.release', 900), plug('scale.changed', 'env.gate'), add('amp', 'amplifier', 1), plug('env.out', 'amp.move'), plug('tone.out', 'amp.in')],
      },
      {
        title: 'Echoes', why: 'A Delay in time with the tempo repeats each note into the gaps, and the repeats make harmony with what comes next.',
        actions: [add('echo', 'delay', 1), turn('echo.repeats', 0.55), turn('echo.mix', 0.45), plug('amp.out', 'echo.in'), add('out', 'output', 1), plug('echo.out', 'out.left')],
      },
      {
        title: 'A big room', why: 'A long Reverb blurs the edges, and its two sides put you inside the garden and not in front of it.',
        actions: [add('room', 'reverb', 1), turn('room.size', 0.75), turn('room.mix', 0.45), plug('echo.out', 'room.in'), plug('room.left', 'out.left'), plug('room.right', 'out.right')],
      },
    ],
  },
  {
    id: 'the-sea', name: 'The sea', tempo: 90,
    about: 'Waves on a beach, with no notes at all. Shows how noise becomes a place.',
    steps: [
      {
        title: 'Hiss', why: 'Noise has every pitch in it at once. By itself it is an untuned radio, but everything from wind to cymbals can be cut out of it.',
        actions: [add('noise', 'noise'), turn('noise.colour', 0.25), add('out', 'output'), plug('noise.out', 'out.left')],
      },
      {
        title: 'Water', why: 'A Filter takes the hiss off the top, and what is left is the sound of a lot of water a little way away.',
        actions: [add('filter', 'filter'), turn('filter.cutoff', 700), turn('filter.peak', 0.1), plug('noise.out', 'filter.in'), plug('filter.out', 'out.left')],
      },
      {
        title: 'Waves', why: 'One turn of this LFO takes about nine seconds. As it opens the Filter a wave comes in, and as it shuts it the wave draws back.',
        actions: [add('swell', 'lfo'), turn('swell.rate', 0.11), plug('swell.out', 'filter.move'), turn('filter.amount', 0.4)],
      },
      {
        title: 'Near and far', why: 'A second, slower LFO moves the loudness. The two never quite line up, so no wave is the same as the last. The Attenuator lifts it above 0 volts, or the sea would go silent.',
        actions: [add('tide', 'lfo', 1, 'Tide'), turn('tide.rate', 0.07), add('lift', 'attenuator', 1), turn('lift.amount', 0.5), turn('lift.offset', 5), plug('tide.out', 'lift.in'), add('amp', 'amplifier', 1), plug('lift.out', 'amp.move')],
      },
      {
        title: 'Open air', why: 'Through the Amplifier and a wide Reverb, the sea gets its size, and its left and right.',
        actions: [plug('filter.out', 'amp.in'), add('room', 'reverb', 1), turn('room.size', 0.5), turn('room.mix', 0.35), plug('amp.out', 'room.in'), plug('room.left', 'out.left'), plug('room.right', 'out.right')],
      },
    ],
  },
  {
    id: 'glass-bells', name: 'Glass bells', tempo: 104,
    about: 'Bright, metallic plucks. Shows brightness added by folding, where a filter takes it away.',
    steps: [
      {
        title: 'A plain tone', why: 'This starts from the softest wave there is, a sine. It has nothing in it for a filter to take away, so the brightness must be put in.',
        actions: [add('seq', 'sequencer'), notes('seq', [12, 7, null, 14, 3, null, 10, 7]), add('tone', 'oscillator'), turn('tone.shape', 0), plug('seq.pitch', 'tone.pitch')],
      },
      {
        title: 'Fold it', why: 'A Wavefolder bends the wave back on itself when it gets too tall. Each fold adds harmonics that were not there before.',
        actions: [add('fold', 'wavefolder'), turn('fold.fold', 0.08), plug('tone.out', 'fold.in'), add('out', 'output'), plug('fold.out', 'out.left')],
      },
      {
        title: 'Struck', why: 'A struck bell is brightest at the first moment. One quick Envelope opens the folds and the loudness together, and both fall away.',
        actions: [add('env', 'envelope', 1), turn('env.decay', 700), turn('env.sustain', 0), turn('env.release', 700), plug('seq.gate', 'env.gate'), plug('env.out', 'fold.move'), add('amp', 'amplifier', 1), plug('env.out', 'amp.move'), plug('fold.out', 'amp.in')],
      },
      {
        title: 'Several at once', why: 'A Chorus plays wavering copies beside the sound, as if a few bells hung together, a hair out of tune.',
        actions: [add('several', 'chorus', 1), turn('several.depth', 0.35), plug('amp.out', 'several.in'), plug('several.left', 'out.left'), plug('several.right', 'out.right')],
      },
    ],
  },
  {
    id: 'flock-choir', name: 'Flock choir', tempo: 76,
    about: 'A crowd of voices that scatters and comes together. Shows Flock, one of our own.',
    steps: [
      {
        title: 'The flock', why: 'Flock is twenty-four small oscillators that steer like birds. With Follow low they wander, each singing its own pitch.',
        actions: [add('flock', 'flock'), turn('flock.follow', 0.35), turn('flock.spread', 0.6), turn('flock.speed', 0.25), add('out', 'output'), turn('out.volume', 0.25), plug('flock.left', 'out.left'), plug('flock.right', 'out.right')],
      },
      {
        title: 'Somewhere to gather', why: 'Four slow notes give the birds a pitch to fly around. You will hear the crowd drift towards each one and not quite arrive.',
        actions: [add('seq', 'sequencer'), turn('seq.speed', 0), turn('seq.steps', 4), turn('seq.length', 60), notes('seq', [0, -4, 3, -2, 0, 0, 0, 0]), plug('seq.pitch', 'flock.pitch')],
      },
      {
        title: 'Together, then apart', why: 'A slow Envelope moves Follow. As each note begins the flock closes in on it, and as it ends they scatter again.',
        actions: [add('env', 'envelope', 1), turn('env.attack', 260), turn('env.decay', 900), turn('env.sustain', 0.7), turn('env.release', 900), plug('seq.gate', 'env.gate'), plug('env.out', 'flock.follow')],
      },
      {
        title: 'A cathedral', why: 'A choir needs stone around it. A very long Reverb lets each chord hang in the air while the next is gathering.',
        actions: [add('room', 'reverb', 1), turn('room.size', 0.85), turn('room.mix', 0.5), plug('flock.left', 'room.in'), plug('room.left', 'out.left'), plug('room.right', 'out.right')],
      },
    ],
  },
  {
    id: 'little-band', name: 'Little band', tempo: 122,
    about: 'Drums, bass and a lead together. Shows several voices in one rack.',
    steps: [
      {
        title: 'A beat', why: 'Start with the kick and the hat, each with a rhythm of its own, into a Mixer with room for everyone.',
        actions: [add('kickSteps', 'euclid', 0, 'Kick'), turn('kickSteps.steps', 16), turn('kickSteps.hits', 4), add('kick', 'kick'), plug('kickSteps.out', 'kick.trigger'), add('mix', 'mixer'), add('out', 'output'), plug('kick.out', 'mix.in1'), plug('mix.out', 'out.left')],
      },
      {
        title: 'Off the beat', why: 'Four hits turned by two steps fall exactly between the kicks. Kick and hat taking turns is the engine of the groove.',
        actions: [add('hatSteps', 'euclid', 1, 'Hat'), turn('hatSteps.steps', 16), turn('hatSteps.hits', 4), turn('hatSteps.turn', 2), add('hat', 'hat', 1), turn('hat.decay', 0.6), plug('hatSteps.out', 'hat.trigger'), plug('hat.out', 'mix.in2'), turn('mix.level2', 0.4)],
      },
      {
        title: 'The bass line', why: 'A Sequencer plays low notes on an Oscillator. The gaps in it are as important as the notes: they leave room for the kick.',
        actions: [add('bassSeq', 'sequencer', 1, 'Bass'), notes('bassSeq', [null, 0, null, 0, null, 3, null, -2]), add('bass', 'oscillator', 1, 'Bass'), turn('bass.octave', -2), turn('bass.shape', 0.6), plug('bassSeq.pitch', 'bass.pitch')],
      },
      {
        title: 'Shape the bass', why: 'This Filter does two jobs. Moved by an Envelope from very low, it shuts almost completely between notes, so no Amplifier is needed.',
        actions: [add('bassEnv', 'envelope', 2, 'Bass'), turn('bassEnv.sustain', 0.1), turn('bassEnv.release', 90), plug('bassSeq.gate', 'bassEnv.gate'), add('bassFilter', 'filter', 2, 'Bass'), turn('bassFilter.cutoff', 30), plug('bass.out', 'bassFilter.in'), plug('bassEnv.out', 'bassFilter.move'), plug('bassFilter.out', 'mix.in3')],
      },
      {
        title: 'Bring the bass out', why: 'Amount says how far the Envelope throws the Filter open. Further is brighter and louder, so the two knobs here are set together.',
        actions: [turn('bassFilter.amount', 0.75), turn('bassFilter.peak', 0.35), turn('mix.level3', 1)],
      },
      {
        title: 'A tune on top', why: 'Seven steps against everyone else’s sixteen: the lead starts somewhere new each bar, and takes a long while to come round.',
        actions: [add('leadSeq', 'sequencer', 2, 'Lead'), turn('leadSeq.steps', 7), turn('leadSeq.length', 25), notes('leadSeq', [12, null, 15, 10, null, 19, 7, 0]), add('lead', 'oscillator', 2, 'Lead'), turn('lead.shape', 0.25), plug('leadSeq.pitch', 'lead.pitch')],
      },
      {
        title: 'Let it ring', why: 'A quick Envelope and an Amplifier make plucks of it, and the Delay fills the spaces it leaves.',
        actions: [add('leadEnv', 'envelope', 3, 'Lead'), turn('leadEnv.decay', 180), turn('leadEnv.sustain', 0), plug('leadSeq.gate', 'leadEnv.gate'), add('leadAmp', 'amplifier', 3, 'Lead'), plug('leadEnv.out', 'leadAmp.move'), plug('lead.out', 'leadAmp.in')],
      },
      {
        title: 'Join the band', why: 'The lead goes last, and quietest. In a mix the ear finds a moving tune by itself, without it having to be loud.',
        actions: [add('echo', 'delay', 3), turn('echo.repeats', 0.5), plug('leadAmp.out', 'echo.in'), plug('echo.out', 'mix.in4'), turn('mix.level4', 0.45)],
      },
    ],
  },
  {
    id: 'daydream', name: 'Daydream', tempo: 84,
    about: 'Bells that make up a tune, then learn to repeat it. Shows chance with a memory.',
    steps: [
      {
        title: 'Bells by chance', why: 'Random Tunes picks the notes and says when to play them. The Resonator is a bell that rings when it is strummed. Nobody wrote this tune.',
        actions: [add('tunes', 'random-tunes'), turn('tunes.memory', 0), add('bells', 'resonator'), plug('tunes.tune2', 'bells.pitch'), plug('tunes.gate2', 'bells.strum'), add('out', 'output'), plug('bells.left', 'out.left'), plug('bells.right', 'out.right')],
      },
      {
        title: 'Fewer notes to choose from', why: 'Chance sounds better with less to choose from. A five-note scale has no notes that clash, and Steps makes it favour the most restful ones.',
        actions: [turn('tunes.scale', 3), turn('tunes.steps', 0.8)],
      },
      {
        title: 'Something underneath', why: 'The same module makes three tunes at once. The first plays a soft organ two octaves down, only when its own gate opens, so the two never quite move together.',
        actions: [add('low', 'many-voices', 1), turn('low.voice', 12), turn('low.octave', -2), turn('low.decay', 0.75), plug('tunes.tune1', 'low.pitch'), plug('tunes.gate1', 'low.trigger'), add('mix', 'mixer', 1), plug('bells.left', 'mix.in1'), plug('low.out', 'mix.in2')],
      },
      {
        title: 'A room to dream in', why: 'A long Reverb joins each note to the ones after it, so that a tune with gaps in it feels like one long breath.',
        actions: [add('room', 'reverb', 1), turn('room.size', 0.85), turn('room.mix', 0.45), plug('mix.out', 'room.in'), plug('room.left', 'out.left'), plug('room.right', 'out.right')],
      },
      {
        title: 'Remember it', why: 'Memory is how likely it is to repeat itself. Near the top it plays eight steps round and round, and now and then changes one. That is most of how music works.',
        actions: [turn('tunes.memory', 0.9)],
      },
    ],
  },
  {
    id: 'robot-drummer', name: 'Robot drummer', tempo: 98,
    about: 'A drum beat that sings in chords. Shows a vocoder, which gives one sound the shape of another.',
    steps: [
      {
        title: 'A beat to sing', why: 'The Trigger Grid comes with a beat in it. Each row opens its own gate, and each gate hits its own drum. Click the squares to change it.',
        actions: [add('grid', 'trigger-grid'), add('kick', 'kick'), add('snare', 'snare'), add('mix', 'mixer', 1), add('out', 'output', 1), plug('grid.row1', 'kick.trigger'), plug('grid.row2', 'snare.trigger'), plug('kick.out', 'mix.in1'), plug('snare.out', 'mix.in2')],
      },
      {
        title: 'Hear it plain', why: 'Listen to the drums alone first, with a hat to fill the gaps. In a moment you will hear the same hits with a different voice.',
        actions: [add('hat', 'hat'), plug('grid.row3', 'hat.trigger'), plug('hat.out', 'mix.in3'), plug('mix.out', 'out.left')],
      },
      {
        title: 'The robot', why: 'On Vocoder, the Blender listens to how bright and loud B is from moment to moment, and gives that shape to a buzzing wave of its own. The drums now speak with its voice.',
        actions: [add('robot', 'blender', 1), turn('robot.way', 6), turn('robot.carrier', 2), turn('robot.b', 1), plug('mix.out', 'robot.b'), plug('robot.out', 'out.left'), turn('out.volume', 1)],
      },
      {
        title: 'Give it a tune', why: 'The wave inside has a pitch, so the robot can sing. The notes come from the Sequencer and the rhythm still comes from the drums.',
        actions: [add('seq', 'sequencer', 1), turn('seq.speed', 0), notes('seq', [0, 0, 3, 3, -2, -2, 5, 7]), plug('seq.pitch', 'robot.pitch')],
      },
      {
        title: 'Keep some drum', why: 'A robot has no weight to it. Mixing the plain drums back in underneath gives you the punch of one and the voice of the other.',
        actions: [add('both', 'mixer', 2, 'Last'), plug('robot.out', 'both.in1'), turn('both.level1', 1), plug('mix.out', 'both.in2'), turn('both.level2', 0.5), add('echo', 'tape-echo', 2), turn('echo.mix', 0.25), plug('both.out', 'echo.in'), plug('echo.out', 'out.left')],
      },
    ],
  },
  {
    id: 'frozen-moment', name: 'Frozen moment', tempo: 92,
    about: 'Plucked strings that stop in mid air. Shows a sound taken to pieces and held still.',
    steps: [
      {
        title: 'A plucked string', why: 'One of the twenty-four sounds in Many Voices is a string. With a gate in Trigger it is plucked at each note and dies away by itself.',
        actions: [add('seq', 'sequencer'), notes('seq', [0, 7, 10, 12, 15, 12, 10, 7]), add('string', 'many-voices'), turn('string.voice', 19), plug('seq.pitch', 'string.pitch'), plug('seq.gate', 'string.trigger'), add('out', 'output'), turn('out.volume', 1), plug('string.out', 'out.left')],
      },
      {
        title: 'Make the most of it', why: 'A plucked string is loud for a moment and then very quiet. A Compressor holds the loud part down, and Make up lifts everything after it, so that the tail can be heard.',
        actions: [add('even', 'compressor'), turn('even.level', 0.15), turn('even.squeeze', 0.8), turn('even.makeup', 0.8), plug('string.out', 'even.in'), plug('even.out', 'out.left')],
      },
      {
        title: 'Into the cloud', why: 'Grain Cloud remembers the last second of what it hears, and plays it back as a crowd of tiny pieces. You hear the string and its ghost at once.',
        actions: [add('cloud', 'grain-cloud', 1), turn('cloud.density', 0.85), turn('cloud.mix', 0.6), plug('even.out', 'cloud.left'), plug('cloud.left', 'out.left'), plug('cloud.right', 'out.right')],
      },
      {
        title: 'Stop time', why: 'While Freeze is open it hears nothing new, and goes on playing the moment it has. A Clock that ticks once a bar holds it for half of each one.',
        actions: [add('bar', 'clock', 1), turn('bar.speed', 0), plug('bar.out', 'cloud.freeze')],
      },
      {
        title: 'Walk around in it', why: 'Place is where in that second the pieces come from. A slow LFO walks back and forth through it, so even the frozen half is never still.',
        actions: [add('walk', 'lfo', 1), turn('walk.rate', 0.15), turn('walk.shape', 1), plug('walk.out', 'cloud.move'), turn('cloud.place', 0.45)],
      },
      {
        title: 'Let it bloom', why: 'Feedback lets the cloud hear itself, and Reverb puts a room around it. Between them, eight plucks a bar become one slow chord.',
        actions: [turn('cloud.feedback', 0.5), turn('cloud.reverb', 0.6), turn('cloud.texture', 0.8)],
      },
    ],
  },
  {
    id: 'tide-pool', name: 'Tide pool', tempo: 70,
    about: 'Two slow sounds that rise and sink in turn. Shows one module moving several others.',
    steps: [
      {
        title: 'Something growing', why: 'Coral grows a pattern like the spots on a fish, and plays it as a wave. The sound changes as it grows, with nobody touching it.',
        actions: [add('coral', 'coral'), add('seq', 'sequencer', 1), turn('seq.speed', 0), turn('seq.steps', 4), notes('seq', [-12, -12, -7, -9, 0, 0, 0, 0]), plug('seq.pitch', 'coral.pitch'), add('out', 'output', 1), plug('coral.out', 'out.left')],
      },
      {
        title: 'The first wave', why: 'Tidal Shapes rises and falls for ever. Its first output opens and shuts the Amplifier, so the Coral comes in and goes out like water.',
        actions: [add('tide', 'tidal-shapes'), turn('tide.speed', 0.15), add('ampA', 'amplifier', 0, 'Coral'), plug('tide.one', 'ampA.move'), plug('coral.out', 'ampA.in'), plug('ampA.out', 'out.left'), turn('ampA.level', 1), turn('out.volume', 1)],
      },
      {
        title: 'The one that follows', why: 'On Ripple each output does what the one before it did, a little later. The third lets in a chord as the Coral is leaving.',
        actions: [add('chord', 'many-voices', 1), turn('chord.voice', 14), turn('chord.harmonics', 0.2), plug('seq.pitch', 'chord.pitch'), add('ampB', 'amplifier', 0, 'Chord'), plug('tide.three', 'ampB.move'), plug('chord.out', 'ampB.in'), turn('ampB.level', 1)],
      },
      {
        title: 'Both in the pool', why: 'A Mixer brings the two together. Turn Shift on Tidal Shapes and you move them closer in time, or further apart.',
        actions: [add('mix', 'mixer', 1), plug('ampA.out', 'mix.in1'), plug('ampB.out', 'mix.in2'), plug('mix.out', 'out.left')],
      },
      {
        title: 'Light on the water', why: 'There is still an output to spare. The second one turns Timbre, so that the chord brightens as it swells. One tide now moves three things.',
        actions: [plug('tide.two', 'chord.timbre'), add('room', 'reverb', 2), turn('room.size', 0.8), turn('room.mix', 0.45), plug('mix.out', 'room.in'), plug('room.left', 'out.left'), plug('room.right', 'out.right')],
      },
    ],
  },
  {
    id: 'clockwork-planets', name: 'Clockwork planets', tempo: 100,
    about: 'Three things struck by three planets. Shows rhythms of different lengths that meet again.',
    steps: [
      {
        title: 'The first planet', why: 'Each planet in Orbit gives a pulse as it crosses the line. The inner one is the quickest, and here it strikes something made of metal.',
        actions: [add('orbit', 'orbit'), turn('orbit.drift', 0), add('metal', 'struck-objects'), turn('metal.shape', 0.35), turn('metal.ring', 0.75), plug('orbit.a', 'metal.gate'), add('out', 'output', 1), turn('out.volume', 1), plug('metal.left', 'out.left')],
      },
      {
        title: 'The second', why: 'The middle planet goes round three times while the first goes round four. It strums a string, and a Mixer keeps the two in balance.',
        actions: [add('string', 'resonator'), turn('string.kind', 2), turn('string.octave', -1), turn('string.ring', 0.8), plug('orbit.b', 'string.strum'), add('mix', 'mixer', 1), plug('metal.left', 'mix.in1'), plug('string.left', 'mix.in2'), plug('mix.out', 'out.left')],
      },
      {
        title: 'The third', why: 'The outer one goes round twice and hits a low bar of wood. Four, three and two: they only meet at the start, and that is the beat you feel.',
        actions: [add('wood', 'many-voices', 1), turn('wood.voice', 20), turn('wood.octave', -1), turn('wood.timbre', 0.3), plug('orbit.c', 'wood.trigger'), plug('wood.out', 'mix.in3')],
      },
      {
        title: 'A tune from the rhythm', why: 'The Sequencer moves on each time the first planet passes, in place of a steady clock. Eight notes against four beats: the tune takes two turns to come round.',
        actions: [add('seq', 'sequencer', 1), notes('seq', [0, 3, 7, 10, 12, 10, 7, 3]), plug('orbit.a', 'seq.clock'), plug('seq.pitch', 'metal.pitch')],
      },
      {
        title: 'Let them pull', why: 'Real planets tug at one another. With some Drift the beats lean early and late, and no two turns are quite the same. Turn it back to nothing to hear the machine again.',
        actions: [turn('orbit.drift', 0.35), add('room', 'reverb', 1), turn('room.mix', 0.3), plug('mix.out', 'room.in'), plug('room.left', 'out.left'), plug('room.right', 'out.right')],
      },
    ],
  },
  {
    id: 'teach-a-parrot', name: 'Teach a parrot', tempo: 112,
    about: 'A tune, and something that learns it and answers back. Shows Parrot, one of our own.',
    steps: [
      {
        title: 'The teacher', why: 'A short tune on a soft electric voice. The gaps in it matter: the Parrot learns when to be quiet as well as what to say.',
        actions: [add('seq', 'sequencer'), notes('seq', [0, null, 7, 5, null, 3, 5, null]), add('voice', 'many-voices'), turn('voice.voice', 10), turn('voice.timbre', 0.25), plug('seq.pitch', 'voice.pitch'), plug('seq.gate', 'voice.trigger'), add('out', 'output'), plug('voice.out', 'out.left')],
      },
      {
        title: 'The pupil', why: 'The Parrot hears the same notes and gates. After a few bars it knows which note tends to follow which, and makes up a tune of its own from that.',
        actions: [add('parrot', 'parrot'), turn('parrot.wander', 0.4), plug('seq.pitch', 'parrot.pitch'), plug('seq.gate', 'parrot.gate')],
      },
      {
        title: 'A voice for it', why: 'A string an octave up, so that you can tell the two apart. The teacher goes on the left and the Parrot on the right, like two people talking.',
        actions: [add('string', 'resonator', 1), turn('string.kind', 2), turn('string.octave', 1), turn('string.ring', 0.45), plug('parrot.pitch', 'string.pitch'), plug('parrot.gate', 'string.strum'), plug('string.left', 'out.right')],
      },
      {
        title: 'Answer from far away', why: 'A worn Tape Echo on the Parrot alone sets it further off than its teacher, and its repeats fall into the gaps.',
        actions: [add('echo', 'tape-echo', 1), turn('echo.time', 402), turn('echo.repeats', 0.5), plug('string.left', 'echo.in'), plug('echo.out', 'out.right')],
      },
      {
        title: 'Let it have ideas', why: 'Wander is how often it makes up its own mind. Further up, it strays from the lesson but still uses only the notes it was taught. Change the tune and it will learn the new one.',
        actions: [turn('parrot.wander', 0.75)],
      },
    ],
  },
  {
    id: 'arcade', name: 'Arcade', tempo: 136,
    about: 'The sound of an old game machine. Shows how little it takes to make a chord.',
    steps: [
      {
        title: 'One voice, three notes', why: 'Old game machines could hardly play chords, so they ran through the notes too fast to count. The Chip voice does the same: each trigger is the next note of a chord.',
        actions: [add('ticks', 'clock'), turn('ticks.speed', 4), add('chip', 'many-voices'), turn('chip.voice', 7), turn('chip.harmonics', 0.15), turn('chip.decay', 0.4), plug('ticks.out', 'chip.trigger'), add('out', 'output'), plug('chip.out', 'out.left')],
      },
      {
        title: 'Change the chord', why: 'A slow Sequencer moves the whole chord to a new place on each beat. Four moves are enough for a level of any game.',
        actions: [add('seq', 'sequencer'), turn('seq.speed', 0), notes('seq', [0, 0, 0, 0, -4, -4, -2, -2]), plug('seq.pitch', 'chip.pitch')],
      },
      {
        title: 'A cheaper machine', why: 'The Bit Crusher stores the sound in fewer and bigger steps, as a small memory has to. The roughness is the numbers being rounded.',
        actions: [add('crush', 'crusher'), turn('crush.bits', 5), plug('chip.out', 'crush.in'), plug('crush.out', 'out.left')],
      },
      {
        title: 'A beat', why: 'The Trigger Grid has a beat in it already. Kick and Clap take its first two rows, and a Mixer makes room for them.',
        actions: [add('grid', 'trigger-grid', 1), add('kick', 'kick', 1), add('clap', 'clap', 1), plug('grid.row1', 'kick.trigger'), plug('grid.row2', 'clap.trigger'), add('mix', 'mixer', 1), plug('crush.out', 'mix.in1'), plug('kick.out', 'mix.in2'), plug('clap.out', 'mix.in3')],
      },
      {
        title: 'Insert coin', why: 'A Delay in time with the tempo fills the gaps with echoes, so it all seems to go faster without a single new note. Turn it up for the last level.',
        actions: [turn('mix.level1', 0.5), add('echo', 'delay', 2), turn('echo.mix', 0.25), plug('mix.out', 'echo.in'), plug('echo.out', 'out.left')],
      },
    ],
  },
  {
    id: 'by-hand', name: 'Written by hand', tempo: 104,
    about: 'A whole synth voice in four lines of writing. Shows the Formula, where a sound is a sum.',
    steps: [
      {
        title: 'Six letters and two brackets', why: 'In a Formula, f is the note that is played, and sin makes a pure tone of it. That is a complete sound. The Sequencer gives it a tune.',
        actions: [add('seq', 'sequencer'), notes('seq', [0, 7, 3, 10, 12, 10, 3, 7]), add('voice', 'formula', 0, 'Voice'), write('voice', 'sin(f)'), add('out', 'output'), plug('seq.pitch', 'voice.pitch'), plug('seq.gate', 'voice.gate'), plug('voice.left', 'out.left')],
      },
      {
        title: 'Times something that fades', why: 'To make a sound quieter is to multiply it by less. decay(0.4) falls from 1 to nothing in 0.4 seconds each time a note begins, so now there are separate notes. saw is a brighter tone.',
        actions: [write('voice', 'saw(f) * decay(0.4)')],
      },
      {
        title: 'Give things names', why: 'A line such as body = makes something to use further down. Here it is two tones, one of them a hair sharp, and low takes away what is above 900. Try other numbers.',
        actions: [write('voice', 'body = saw(f) + saw(f * 1.007)\nlow(body / 2, 900) * decay(0.5)')],
      },
      {
        title: 'Leave a number to a knob', why: 'x is the knob called X, so you can play this one by hand. sin(0.1) is a tone far too slow to hear, going round once in ten seconds, which makes a fine slow sway.',
        actions: [write('voice', 'body = saw(f) + saw(f * 1.007)\nsway = 0.6 + 0.4 * sin(0.1)\nlow(body / 2, 200 + 6000 * x * sway * decay(0.3), z)\n  * decay(0.5)'), turn('voice.x', 0.75)],
      },
      {
        title: 'An effect is a sum too', why: 'a is whatever is plugged into A. Adding the same sound from a moment ago makes an echo, and different moments for left and right make it wide.',
        actions: [add('echo', 'formula', 0, 'Echo'), write('echo', 'left = a + delay(a, 0.43) / 2\nright = a + delay(a, 0.29) / 2'), plug('voice.left', 'echo.a'), plug('echo.left', 'out.left'), plug('echo.right', 'out.right')],
      },
    ],
  },
  {
    id: 'tin-throat', name: 'Tin throat', tempo: 84,
    about: 'Two throats sing a line of words. Shows the Singer, and why twelve syllables over eight notes stay interesting.',
    steps: [
      {
        title: 'A throat with nothing to say', why: 'The Singer sings one syllable for each gate, at the note it is given. The Sequencer gives it both.',
        actions: [add('seq', 'sequencer'), notes('seq', [0, 3, 7, 5, 3, 7, 10, 2]), add('one', 'singer', 0, 'Tin'), turn('seq.length', 70), plug('seq.pitch', 'one.pitch'), plug('seq.gate', 'one.gate'), add('out', 'output', 1), plug('one.out', 'out.left')],
      },
      {
        title: 'Give it words', why: 'There are eight notes and twelve syllables, so each time round the tune the words fall on different notes. They come back together after three times round.',
        actions: [write('one', 'I am a tin throat singing under silver rain')],
      },
      {
        title: 'Make room for company', why: 'An Output takes one cable a side, so two singers need a Mixer to meet in. The first moves over to it now.',
        actions: [add('mix', 'mixer', 1), plug('one.out', 'mix.in1'), plug('mix.out', 'out.left')],
      },
      {
        title: 'Somebody bigger', why: 'A longer throat rings lower, whatever note it sings. The second Singer has the longest there is, and takes the same tune an octave down.',
        actions: [add('two', 'singer', 1, 'Barrel'), write('two', 'I am a tin throat singing under silver rain'), turn('two.size', 47), plug('seq.down', 'two.pitch'), plug('seq.gate', 'two.gate'), plug('two.out', 'mix.in2'), turn('mix.level2', 0.6)],
      },
      {
        title: 'Somewhere to stand', why: 'Nobody sings in an empty box. A Reverb puts both of them in one room.',
        actions: [add('room', 'reverb', 1), turn('room.size', 0.6), turn('room.mix', 0.35), plug('mix.out', 'room.in'), plug('room.left', 'out.left'), plug('room.right', 'out.right')],
      },
    ],
  },
];

// Their rows are written for modules as wide as they once were.
export const SAMPLES: Sample[] = WRITTEN.map(fitRows);
