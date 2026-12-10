// Is this a device to go easy on? Touch-first screens, few cores, little
// memory, or the reader asking to save data. Effects then run at ≤30 fps, on
// a backing store of at most 1.5× and with fewer particles; nothing else
// about them changes.
const mq = (q) => typeof window !== 'undefined' && window.matchMedia?.(q).matches;
const nav = typeof navigator !== 'undefined' ? navigator : {};

export const LITE =
	mq('(pointer: coarse)') ||
	(nav.hardwareConcurrency || 8) <= 4 ||
	(nav.deviceMemory || 8) <= 3 ||
	Boolean(nav.connection?.saveData);
