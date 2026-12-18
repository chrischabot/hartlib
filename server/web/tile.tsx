// One media item in a grid: its picture, or the kind of file it is, over its title.
import { useEffect, useRef, useState } from "react";
import { Nav } from "./nav";
import type { MediaItem, Route } from "./types";

const extension = (name: string): string => name.match(/\.([a-z0-9]{1,8})$/i)?.[1]?.toUpperCase() ?? "FILE";

/** A recording's first picture. It is fetched as the tile comes near, as a browser does by itself for pictures but not for this. */
function Still({ id }: { id: string }) {
	const video = useRef<HTMLVideoElement>(null);
	const [near, setNear] = useState(false);
	useEffect(() => {
		if (near) return;
		const watcher = new IntersectionObserver((seen) => seen.some((entry) => entry.isIntersecting) && setNear(true), { rootMargin: "300px" });
		watcher.observe(video.current!);
		return () => watcher.disconnect();
	}, [near]);
	// A moment in, because a recording often opens on black.
	return <video ref={video} src={`/media/${id}/file#t=0.1`} muted playsInline preload={near ? "metadata" : "none"} tabIndex={-1} aria-hidden="true" />;
}

export function Face({ item }: { item: MediaItem }) {
	return (
		<>
			<span className="face">
				{item.picture ? (
					<img src={`/media/${item.id}/small`} alt="" loading="lazy" decoding="async" />
				) : item.kind === "video" ? (
					<Still id={item.id} />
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
