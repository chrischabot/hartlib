// Links that move within the app without reloading it, while remaining real links: they work before the
// script arrives, open in a new tab with a modifier, and read correctly to assistive technology.
import { createContext, type MouseEvent, type ReactNode, useContext } from "react";
import { parseRoute, routeHref } from "./route";
import type { Route } from "./types";

export interface Navigator {
	go: (route: Route, options?: { replace?: boolean }) => void;
	back: () => void;
	prefetch: (route: Route) => void;
}

export const NavContext = createContext<Navigator>({ go: () => {}, back: () => {}, prefetch: () => {} });
export const useNav = (): Navigator => useContext(NavContext);

/** Follows a link written in a page's own text when it leads to another place in the library. Any other is the browser's. */
export function follow(event: MouseEvent, nav: Navigator): void {
	const link = (event.target as HTMLElement).closest<HTMLAnchorElement>('.prose a[href^="/"]:not([data-m])');
	const to = link && plain(event) ? parseRoute(link.pathname, link.search) : null;
	if (!to) return;
	event.preventDefault();
	nav.go(to);
}

export const plain = (event: MouseEvent): boolean => event.button === 0 && !event.metaKey && !event.ctrlKey && !event.shiftKey && !event.altKey;

export function Nav({
	to,
	className,
	children,
	label,
	current,
	replace,
}: {
	to: Route;
	className?: string;
	children: ReactNode;
	label?: string;
	current?: boolean;
	replace?: boolean;
}) {
	const nav = useNav();
	return (
		<a
			href={routeHref(to)}
			className={className}
			aria-label={label}
			aria-current={current ? "page" : undefined}
			onPointerEnter={() => nav.prefetch(to)}
			onFocus={() => nav.prefetch(to)}
			onClick={(event) => {
				if (!plain(event)) return;
				event.preventDefault();
				nav.go(to, { replace });
			}}
		>
			{children}
		</a>
	);
}
