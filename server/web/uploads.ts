// Files on their way into the library: taken from a drop, a paste or a file dialog, sent a few at a time, and
// accounted for until all have arrived.
import { useCallback, useEffect, useRef, useState } from "react";
import { sendFile } from "./api";

export interface Picked {
	file: File;
	/** The folders it was dropped in, which say what it is of. */
	tags: string[];
}

/** Where files go: into a collection, or onto a page of a book. */
export type Target = { collection?: string; book?: string; chapter?: string };

export const picked = (files: Iterable<File>): Picked[] => [...files].map((file) => ({ file, tags: [] }));

/** Every file in a drop, folders opened. The list of what was dropped is gone once the event is over, so it is read at once. */
export async function dropped(data: DataTransfer): Promise<Picked[]> {
	const entries = [...data.items].filter((item) => item.kind === "file").map((item) => item.webkitGetAsEntry?.() ?? item.getAsFile());
	const out: Picked[] = [];
	const visit = async (entry: FileSystemEntry | File | null, tags: string[]): Promise<void> => {
		if (!entry || entry.name.startsWith(".")) return;
		if (entry instanceof File) out.push({ file: entry, tags });
		else if (entry.isFile) out.push({ file: await new Promise<File>((done, fail) => (entry as FileSystemFileEntry).file(done, fail)), tags });
		else {
			const reader = (entry as FileSystemDirectoryEntry).createReader();
			for (;;) {
				// A folder is read a hundred entries at a time, and says it is done with an empty answer.
				const some = await new Promise<FileSystemEntry[]>((done, fail) => reader.readEntries(done, fail));
				if (!some.length) break;
				for (const inside of some) await visit(inside, [...tags, entry.name]);
			}
		}
	};
	for (const entry of entries) await visit(entry, []);
	return out;
}

const AT_ONCE = 3;

export interface Progress {
	total: number;
	done: number;
	held: number;
	failed: Array<{ name: string; why: string }>;
}
const NONE: Progress = { total: 0, done: 0, held: 0, failed: [] };

export function useUploads(onKept: () => void) {
	const [progress, setProgress] = useState<Progress>(NONE);
	const queue = useRef<Array<Picked & { target: Target }>>([]);
	const running = useRef(0);

	const add = useCallback(
		(files: Picked[], target: Target): void => {
			if (!files.length) return;
			queue.current.push(...files.map((file) => ({ ...file, target })));
			setProgress((p) => ({ ...(p.done === p.total ? NONE : p), total: (p.done === p.total ? 0 : p.total) + files.length }));
			const work = async (): Promise<void> => {
				running.current++;
				for (let next = queue.current.shift(); next; next = queue.current.shift()) {
					const { file, tags, target } = next;
					const about = Object.fromEntries(Object.entries({ ...target, tags: tags.join(",") }).filter(([, value]) => value)) as Record<string, string>;
					try {
						const { held } = await sendFile(file, about);
						setProgress((p) => ({ ...p, done: p.done + 1, held: p.held + (held ? 1 : 0) }));
					} catch (error) {
						const why = error instanceof Error ? error.message : "it could not be sent";
						setProgress((p) => ({ ...p, done: p.done + 1, failed: [...p.failed, { name: file.name, why }] }));
					}
				}
				if (--running.current === 0) onKept();
			};
			// Each takes its first file before the next is started. A page shows its files in the order they arrive, so those go singly.
			while (running.current < (target.book ? 1 : AT_ONCE) && queue.current.length) void work();
		},
		[onKept],
	);
	const clear = useCallback(() => setProgress(NONE), []);

	// Good news leaves by itself. A failure stays until it has been read.
	const over = progress.total > 0 && progress.done === progress.total;
	useEffect(() => {
		if (!over || progress.failed.length) return;
		const t = setTimeout(clear, 3000);
		return () => clearTimeout(t);
	}, [over, progress.failed.length, clear]);

	return { progress, add, clear };
}
