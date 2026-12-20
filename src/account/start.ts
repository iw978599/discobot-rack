import { useSyncExternalStore } from 'react';
import { shelf } from '../ui/start.ts';
import { AccountApi } from './api.ts';
import { CloudRacks } from './racks.ts';
import { SessionStore } from './session.ts';

// The published rack is built with the address of Discobot's server, as the studio is. Without one
// there are no accounts, and nothing about them is shown.
const sessions = new SessionStore(shelf());
export const account = new AccountApi(import.meta.env.VITE_API_URL ?? '', sessions);
export const cloud = new CloudRacks(account);
window.addEventListener('storage', event => sessions.changedElsewhere(event.key));

export const useUser = () => useSyncExternalStore(sessions.subscribe, () => sessions.user);
export const said = (error: unknown) => error instanceof Error ? error.message : 'Something went wrong. Try again.';
