import { useSyncExternalStore } from 'react';
import type { Sample } from '../patch/build.ts';
import type { Patch } from '../patch/types.ts';

// The words of Help and of the tour, and which of them is open.

export interface TourStep {
  title: string; text: string;
  // What it points at: a kind of module (and one of its knobs, to be tried), or a part of the page.
  module?: string; knob?: string; part?: string;
  needsCables?: boolean;
}

export const TOUR: TourStep[] = [
  { title: 'Welcome', text: 'A modular synth is a box of small parts, each with one job, joined by cables. These six make one voice. The tour takes about two minutes, and you can use the rack while it is open.' },
  { title: 'Play', part: 'play', text: 'Press Play now and leave it running, so you can hear what each part does. The space bar does the same.' },
  { title: 'Sequencer', module: 'sequencer', text: 'It starts here: eight steps, each with a note. Drag a step up or down to change its note, or click one to silence it.' },
  { title: 'Oscillator', module: 'oscillator', knob: 'shape', text: 'This makes the tone, at the note the Sequencer asks for. Turn Shape to go from soft to buzzy.' },
  { title: 'Filter', module: 'filter', knob: 'cutoff', text: 'This takes away the bright part of the tone. Turn Cutoff slowly, all the way down and back up.' },
  { title: 'Envelope', module: 'envelope', knob: 'attack', text: 'You never hear this one. It draws a shape for each note, and that shape moves the Filter and the Amplifier. Turn Attack up and the notes swell.' },
  { title: 'Amplifier', module: 'amplifier', text: 'The Oscillator never stops by itself. The Amplifier opens and shuts with the Envelope, which makes separate notes of it.' },
  { title: 'Output', module: 'output', text: 'The end of the line: whatever is plugged in here goes to your speakers, and its screen shows what you hear.' },
  { title: 'Cables', part: 'cables', needsCables: true, text: 'Point at a cable to read what it does and what is going through it. Double-click it to unplug it. To plug one in, drag from one jack to another. Undo puts back anything you regret.' },
  { title: 'Add module', part: 'add', text: 'There are many more parts in here. Try an LFO into the Filter’s Move, a Delay before the Output, or Flock in place of the Oscillator.' },
  { title: 'Finding your way', part: 'help', text: 'Point at any module, knob or jack to see what it does. Help has everything else, and this tour again. Have fun.' },
];

// The tour for a rack as it stands: steps about what is not there are left out.
export const tourSteps = (patch: Patch): TourStep[] => TOUR.filter(step =>
  (!step.module || patch.modules.some(module => module.type === step.module)) && (!step.needsCables || patch.cables.length > 0));

export const HELP: Array<{ title: string; lines: Array<[what: string, how: string]> }> = [
  { title: 'Cables', lines: [
    ['Plug in', 'Drag from one jack to another, or click one and then the other. An output can feed many inputs. An input takes one cable.'],
    ['Unplug one', 'Double-click the cable. Or drag its plug out of the input and let go over nothing.'],
    ['Move one', 'Drag its plug out of the input and into another.'],
    ['Unplug all', 'Clear cables, at the top.'],
    ['See what one does', 'Point at it. While the rack plays, it also shows what is going through. Click it to keep that up.'],
  ] },
  { title: 'Knobs', lines: [
    ['Turn', 'Drag up and down, rest the pointer on it and scroll, or use the arrow keys.'],
    ['Set exactly', 'Click the number under it and type.'],
    ['Put back', 'Click it with the middle mouse button.'],
  ] },
  { title: 'Modules', lines: [
    ['Add', 'Add module, at the top. Search by name or by what it does.'],
    ['Move', 'Drag it by the dots before its name, or press Alt and the arrow keys on it.'],
    ['Copy or remove', 'The small arrow on its panel.'],
    ['Find out more', 'Point at any part of it, or press its question mark.'],
    ['The lamps', 'Each output has one, which glows with what is coming out of it.'],
  ] },
  { title: 'What the colours mean', lines: [
    ['Sound, red', 'What you hear.'],
    ['Pitch, blue', 'Which note to play: one volt for each octave.'],
    ['Gate, yellow', 'On or off: when a note starts and stops.'],
    ['Movement, green', 'Turns a knob for you, quickly or slowly.'],
    ['Mixing them', 'Any output can go to any input. Nothing can be broken, so try things.'],
  ] },
  { title: 'Playing and keys', lines: [
    ['Space', 'Play and stop.'],
    ['A to K', 'Play notes, once there is a Keyboard in the rack. Z and X change octave.'],
    ['A real keyboard', 'Add MIDI In and press Connect on its screen.'],
    ['Ctrl+Z, Ctrl+Y', 'Undo and redo.'],
    ['Tab, Enter, Delete', 'Go from jack to jack, plug in, unplug.'],
    ['Escape', 'Put down a cable, or close what is open.'],
  ] },
  { title: 'With Discobot Studio', lines: [
    ['Connect', 'In Discobot, choose Project, Add Guest Instrument, and give this page\u2019s address. Tempo, Play and Stop then come from Discobot.'],
    ['Play a lane', 'Choose Play With on a synth lane there. A Discobot Lane module is added and cabled in for you.'],
    ['Use the drums', 'Discobot Drums gives a pulse for each drum that is hit.'],
    ['Scenes', 'The rack is kept with the project, and each scene can have its own.'],
  ] },
  { title: 'Saving', lines: [
    ['By itself', 'The rack is kept in this browser as you work.'],
    ['By name', 'Save and Open, in the Patch menu.'],
    ['In your account', 'Sign in with your Discobot Studio account, and Save as can keep a rack there. Open finds it in any browser, and shares it with people you name.'],
    ['Together', 'A shared rack is live: while several of you have it open, each sees what the others do. Undo takes back only your own. Each person presses Play for themselves.'],
    ['In a muddle', 'Tidy up, in the Patch menu, puts each voice together from left to right, with the Output last. Nothing sounds any different. In a busy rack, point at a module to see only its own cables.'],
    ['Something new', 'Sample patches, in the Patch menu, has racks to open or to build step by step.'],
    ['As sound', 'Export audio, in the Patch menu, makes a WAV of some bars, or records what you play.'],
    ['Somewhere else', 'Export file and Import file, in the Patch menu, take a rack to another computer or person.'],
    ['Your own module', 'Make a module, in the Patch menu, turns several modules into one, with the knobs you choose on its front. Its menu opens it up again, keeps it for other racks, or saves it as a file for a friend.'],
  ] },
  { title: 'No sound?', lines: [
    ['Follow it back', 'Start at the Output: its screen shows whether anything arrives. Then go back along the cables one module at a time.'],
    ['Check the basics', 'Play is on, Volume is up, and something is plugged into the Output.'],
  ] },
];

type Open = 'help' | 'tour' | 'samples' | Sample | null;
let open: Open = null;
const listeners = new Set<() => void>();
// Builds a sample patch, step by step.
export const showTutorial = (sample: Sample) => showGuide(sample);
export const showGuide = (next: Open) => { open = next; listeners.forEach(listener => listener()); };
export const useGuide = () => useSyncExternalStore(listener => { listeners.add(listener); return () => { listeners.delete(listener); }; }, () => open);
