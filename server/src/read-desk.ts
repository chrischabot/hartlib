// One named desk shares admission across isolates. Only already-authenticated MCP reads reach it.
import { DurableObject } from "cloudflare:workers";
import { type Env, isBusy, type Lane, Refusal } from "./core";
import { notices, type ReadArgs, read, readPicture } from "./views";

const ACTIVE_READS = 6;
const WAITING_READS = 32;

function busy() {
	const delay = 1000 + Math.floor(Math.random() * 2000);
	return {
		content: [
			{
				type: "text" as const,
				text: `Read capacity is busy. Retry this read in ${delay} ms. For fact IDs send read(ids:[...]) in sequential batches of up to 25.`,
			},
		],
		isError: true,
		_meta: { retryAfterMs: delay, reason: "read_capacity" },
	};
}

type Content = { type: "text"; text: string } | { type: "image"; data: string; mimeType: string };
type Reply = { content: Content[]; isError?: boolean; _meta?: Record<string, unknown> };

export class ReadDesk extends DurableObject<Env> {
	private active = 0;
	private waiting: (() => void)[] = [];
	private pending = new Map<string, Promise<Reply>>();

	async execute(lane: Lane, args: ReadArgs): Promise<Reply> {
		const key = JSON.stringify([lane.name, lane.family, lane.scope, args]);
		const existing = this.pending.get(key);
		if (existing) return existing;
		if (this.waiting.length >= WAITING_READS) return busy();

		const work = this.serve(lane, args);
		this.pending.set(key, work);
		try {
			return await work;
		} finally {
			this.pending.delete(key);
		}
	}

	private async serve(lane: Lane, args: ReadArgs): Promise<Reply> {
		const received = Date.now();
		if (this.active < ACTIVE_READS) this.active++;
		else await new Promise<void>((resolve) => this.waiting.push(resolve));
		const started = Date.now();
		try {
			// None of the three waits on another. A picture that fails fails the read, once the read itself has had its say.
			const told = notices(this.env, lane).catch(() => "Notices temporarily unavailable.");
			const seen = readPicture(this.env, args);
			seen.catch(() => undefined);
			const text = await read(this.env, lane, args);
			const [notice, picture] = await Promise.all([told, seen]);
			return {
				content: [{ type: "text", text: notice ? `${text}\n\n${notice}` : text }, ...(picture ? [{ type: "image" as const, ...picture }] : [])],
				_meta: { queueMs: started - received, serviceMs: Date.now() - started },
			};
		} catch (error) {
			if (error instanceof Refusal) return { content: [{ type: "text", text: `REFUSED: ${error.message}` }], isError: true };
			console.error("read", JSON.stringify(args), error);
			if (isBusy(error)) return busy();
			return { content: [{ type: "text", text: "The read failed. Retry this read." }], isError: true };
		} finally {
			const next = this.waiting.shift();
			if (next) next();
			else this.active--;
		}
	}
}
