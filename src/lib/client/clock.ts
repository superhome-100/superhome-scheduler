import { derived, readable } from 'svelte/store';
import { getYYYYMMDD } from '$lib/datetimeUtils';

// One timer for all open calendars and forms. Recheck after mobile browsers resume.
export const bookingClock = readable(Date.now(), (set) => {
	if (typeof window === 'undefined') {
		set(Date.now());
		return;
	}
	let timer: number;
	function refresh() {
		window.clearTimeout(timer);
		const now = Date.now();
		set(now);
		timer = window.setTimeout(refresh, 60_000 - (now % 60_000));
	}
	refresh();
	window.addEventListener('focus', refresh);
	document.addEventListener('visibilitychange', refresh);
	return () => {
		window.clearTimeout(timer);
		window.removeEventListener('focus', refresh);
		document.removeEventListener('visibilitychange', refresh);
	};
});

export const storedCurrentDay = derived(bookingClock, (now) => getYYYYMMDD(now));
