import { portsNeeded } from '../patch/made.ts';
import blender from '../ports/blender.wasm?url';
import grains from '../ports/grains.wasm?url';
import resonator from '../ports/resonator.wasm?url';
import struck from '../ports/struck.wasm?url';
import tidal from '../ports/tidal.wasm?url';
import tunes from '../ports/tunes.wasm?url';
import voices from '../ports/voices.wasm?url';

// Fetches the code of the ported modules, each the first time a rack has one.
const ADDRESSES: Record<string, string> = { blender, grains, resonator, struck, tidal, tunes, voices };
const asked = new Map<string, Promise<WebAssembly.Module>>();

export const portsOf = portsNeeded;

export function loadPort(name: string): Promise<WebAssembly.Module> {
  let port = asked.get(name);
  if (!port) {
    port = fetch(ADDRESSES[name]).then(async response => { if (!response.ok) throw new Error(`${name}: ${response.status}`); return WebAssembly.compile(await response.arrayBuffer()); });
    asked.set(name, port);
    // It is tried again the next time it is needed.
    port.catch(() => asked.delete(name));
  }
  return port;
}
