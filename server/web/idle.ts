// Work the reader does not need to see the page: it waits until the page has loaded and the browser is idle,
// so it never competes with the first paint.
type IdleWindow = { requestIdleCallback?: typeof requestIdleCallback; cancelIdleCallback?: (handle: number) => void };

export function whenIdle(work: () => void): () => void {
	const w = globalThis as IdleWindow;
	const schedule = (): void => {
		if (w.requestIdleCallback) {
			const handle = w.requestIdleCallback(work, { timeout: 2000 });
			cancel = () => w.cancelIdleCallback?.(handle);
		} else {
			const timer = setTimeout(work, 300);
			cancel = () => clearTimeout(timer);
		}
	};
	let cancel = (): void => removeEventListener("load", schedule);
	if (document.readyState === "complete") schedule();
	else addEventListener("load", schedule, { once: true });
	return () => cancel();
}
