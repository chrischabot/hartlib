// One media item in a grid: its picture, or the kind of file it is, over its title.
import { Nav } from "./nav";
import type { MediaItem, Route } from "./types";

const extension = (name: string): string => name.match(/\.([a-z0-9]{1,8})$/i)?.[1]?.toUpperCase() ?? "FILE";

export function Face({ item }: { item: MediaItem }) {
	return (
		<>
			<span className="face">
				{item.picture ? (
					<img src={`/media/${item.id}/small`} alt="" loading="lazy" decoding="async" />
				) : item.kind === "video" ? (
					// A moment in, because a recording often opens on black.
					<video src={`/media/${item.id}/file#t=0.1`} muted playsInline preload="metadata" tabIndex={-1} aria-hidden="true" />
				) : (
					<span className="face-type">{extension(item.name)}</span>
				)}
			</span>
			<span className="face-title">
				{item.kind === "video" ? "▶ " : ""}
				{item.caption || item.title}
			</span>
		</>
	);
}

export const Tile = ({ item, to, current, replace }: { item: MediaItem; to: Route; current?: boolean; replace?: boolean }) => (
	<Nav to={to} className="tile" current={current} replace={replace}>
		<Face item={item} />
	</Nav>
);
