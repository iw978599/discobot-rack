import { useSyncExternalStore } from 'react';

// Where the top bar has no room for everything and the rest goes in its menu. The same width as the
// top bar's block in rack.css.
const query = window.matchMedia('(max-width: 1059px)');
export const useNarrow = () => useSyncExternalStore(listener => { query.addEventListener('change', listener); return () => query.removeEventListener('change', listener); }, () => query.matches);
