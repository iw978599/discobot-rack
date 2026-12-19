import { useSyncExternalStore } from 'react';

// The same width as the narrow block in rack.css.
const query = window.matchMedia('(max-width: 719px)');
export const useNarrow = () => useSyncExternalStore(listener => { query.addEventListener('change', listener); return () => query.removeEventListener('change', listener); }, () => query.matches);
