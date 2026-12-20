import { add, notes, plug, turn, type Sample } from './build.ts';

// The sample patches, from the simplest. Each is here for an idea the others do not show, and its
// steps are its tutorial (build.ts).

export const SAMPLES: Sample[] = [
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
        actions: [add('env', 'envelope'), add('amp', 'amplifier'), plug('seq.gate', 'env.gate'), plug('env.out', 'amp.move'), plug('tone.out', 'amp.in'), plug('amp.out', 'out.left')],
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
];
