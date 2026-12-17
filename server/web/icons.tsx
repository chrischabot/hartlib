// Line icons drawn on a 20-unit grid with one stroke weight, so every control reads at the same weight.
import type { ReactNode } from "react";

function Icon({ children, size = 20 }: { children: ReactNode; size?: number }) {
	return (
		<svg
			className="icon"
			width={size}
			height={size}
			viewBox="0 0 20 20"
			fill="none"
			stroke="currentColor"
			strokeWidth="1.6"
			strokeLinecap="round"
			strokeLinejoin="round"
			aria-hidden="true"
			focusable="false"
		>
			{children}
		</svg>
	);
}

export const ChevronLeft = () => (
	<Icon>
		<path d="M12.5 4.5 7 10l5.5 5.5" />
	</Icon>
);
export const ChevronUp = () => (
	<Icon>
		<path d="M4.5 12.5 10 7l5.5 5.5" />
	</Icon>
);
export const ChevronDown = () => (
	<Icon>
		<path d="M4.5 7.5 10 13l5.5-5.5" />
	</Icon>
);
export const ChevronRight = () => (
	<Icon size={16}>
		<path d="M7.5 4.5 13 10l-5.5 5.5" />
	</Icon>
);
export const Disclosure = () => (
	<Icon size={14}>
		<path d="M7.5 5 12.5 10l-5 5" />
	</Icon>
);
export const Search = () => (
	<Icon size={16}>
		<circle cx="8.75" cy="8.75" r="5.25" />
		<path d="m12.75 12.75 3.75 3.75" />
	</Icon>
);
export const Clear = () => (
	<Icon size={16}>
		<circle cx="10" cy="10" r="7" fill="currentColor" stroke="none" opacity=".35" />
		<path d="m7.5 7.5 5 5m0-5-5 5" stroke="var(--surface)" />
	</Icon>
);
export const Link = () => (
	<Icon>
		<path d="M8.5 11.5a3.5 3.5 0 0 0 5 0l2.5-2.5a3.5 3.5 0 0 0-5-5l-1 1" />
		<path d="M11.5 8.5a3.5 3.5 0 0 0-5 0L4 11a3.5 3.5 0 0 0 5 5l1-1" />
	</Icon>
);
export const Check = () => (
	<Icon>
		<path d="m4.5 10.5 3.5 3.5 7.5-8" />
	</Icon>
);
export const Sidebar = () => (
	<Icon>
		<rect x="3" y="4" width="14" height="12" rx="2.5" />
		<path d="M8 4v12" />
	</Icon>
);
export const Latest = () => (
	<Icon size={18}>
		<path d="M3.5 11.5h3.25l1.25 2h4l1.25-2h3.25" />
		<path d="M3.5 11.5 5.25 5a1.5 1.5 0 0 1 1.45-1h6.6a1.5 1.5 0 0 1 1.45 1l1.75 6.5v3a1.5 1.5 0 0 1-1.5 1.5h-10A1.5 1.5 0 0 1 3.5 14.5Z" />
	</Icon>
);
export const Pictures = () => (
	<Icon size={18}>
		<rect x="3" y="4" width="14" height="12" rx="2" />
		<circle cx="7" cy="8" r="1.25" />
		<path d="m3.5 14.5 4-3.5 2.5 2 3-3.5 3.5 4" />
	</Icon>
);
export const Clip = () => (
	<Icon>
		<path d="m15.5 9.5-5.6 5.6a3.4 3.4 0 0 1-4.8-4.8l6-6a2.2 2.2 0 0 1 3.2 3.2l-5.8 5.7a1 1 0 0 1-1.5-1.4l5-5" />
	</Icon>
);
export const Download = () => (
	<Icon>
		<path d="M10 4v8.5M6.5 9 10 12.5 13.5 9M4.5 16h11" />
	</Icon>
);
export const Bin = () => (
	<Icon>
		<path d="M4.5 6h11M8 6V4h4v2M6 6l.6 10h6.8L14 6" />
	</Icon>
);
export const SignOut = () => (
	<Icon size={16}>
		<path d="M8 4H5.5A1.5 1.5 0 0 0 4 5.5v9A1.5 1.5 0 0 0 5.5 16H8" />
		<path d="M11.5 6.5 15 10l-3.5 3.5M15 10H8" />
	</Icon>
);
export const External = () => (
	<Icon size={16}>
		<path d="M11 4h5v5" />
		<path d="M16 4 9 11" />
		<path d="M14 11.5v3a1.5 1.5 0 0 1-1.5 1.5h-7A1.5 1.5 0 0 1 4 14.5v-7A1.5 1.5 0 0 1 5.5 6h3" />
	</Icon>
);
export const Context = () => (
	<Icon size={16}>
		<path d="M4 5h12M4 8.33h12M4 11.67h7M4 15h5" />
	</Icon>
);
export const Unread = ({ on }: { on: boolean }) => (
	<Icon size={16}>
		<circle cx="10" cy="10" r="4" fill={on ? "currentColor" : "none"} />
	</Icon>
);
export const Close = () => (
	<Icon size={16}>
		<path d="m5.5 5.5 9 9m0-9-9 9" />
	</Icon>
);

/** Hartlib's mark: two books standing and one leaning on them, in Ember at falling opacity. */
export function Mark({ size = 22 }: { size?: number }) {
	return (
		<svg className="mark" width={size} height={size} viewBox="0 0 24 24" aria-hidden="true" focusable="false">
			<rect x="3" y="4" width="4.6" height="16" rx="1.3" fill="#d43d1a" />
			<rect x="8.6" y="2.5" width="4.6" height="17.5" rx="1.3" fill="#d43d1a" opacity=".82" />
			<rect x="15.2" y="5" width="4.6" height="15.4" rx="1.3" fill="#d43d1a" opacity=".62" transform="rotate(-12 19.8 20)" />
		</svg>
	);
}

/** The unread mark beside a title. Without a label there is nothing new: it keeps its place, unseen and unspoken. */
export const Dot = ({ label }: { label?: string }) =>
	label ? <span className="dot" role="img" aria-label={label} /> : <span className="dot" data-off="" aria-hidden={true} />;
