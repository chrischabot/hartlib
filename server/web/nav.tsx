// Links that move within the app without reloading it, while remaining real links: they work before the
// script arrives, open in a new tab with a modifier, and read correctly to assistive technology.
import { createContext, type MouseEvent, type ReactNode, useContext } from "react";
import { routeHref } from "./route";
import type { Route } from "./types";

export interface Navigator {
	go: (route: Route, options?: { replace?: boolean }) => void;
	back: () => void;
	prefetch: (route: Route) => void;
}

export const NavContext = createContext<Navigator>({ go: () => {}, back: () => {}, prefetch: () => {} });
export const useNav = (): Navigator => useContext(NavContext);

const plain = (event: MouseEvent): boolean => event.button === 0 && !event.metaKey && !event.ctrlKey && !event.shiftKey && !event.altKey;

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
