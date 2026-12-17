// Who may import whom. `web/` runs in the browser; `src/` runs in the Worker, which also renders web/app.tsx.
/** @type {import("dependency-cruiser").IConfiguration} */
module.exports = {
	forbidden: [
		{
			name: "browser-never-imports-worker",
			comment: "Code in web/ is sent to the reader's browser, so importing src/ would ship server code. Put what both need in web/types.ts (shapes) or web/route.ts (addresses).",
			severity: "error",
			from: { path: "^web/" },
			to: { path: "^(src|scripts|tests)/" },
		},
		{
			name: "browser-carries-only-react",
			comment: "Every package web/ imports is downloaded before the page responds. Render it on the server in src/reader/ and send the result, as markdown.ts does.",
			severity: "error",
			from: { path: "^web/" },
			to: { dependencyTypesNot: ["local"], pathNot: "node_modules/(@types/)?(react|react-dom)/" },
		},
		{
			name: "only-the-reading-room-knows-the-app",
			comment: "The library (tools, facts, books) does not depend on how it is displayed. Move the code that needs web/ into src/reader/.",
			severity: "error",
			from: { path: "^src/", pathNot: "^src/reader/" },
			to: { path: "^web/" },
		},
		{
			name: "the-app-is-entered-by-its-front-door",
			comment: "src/reader/ uses the app through app.tsx, icons.tsx, route.ts and types.ts. Other web/ files are its internals and may need a browser.",
			severity: "error",
			from: { path: "^src/reader/" },
			to: { path: "^web/", pathNot: "^web/(app|icons)\\.tsx$|^web/(route|types)\\.ts$" },
		},
		{
			name: "text-stands-alone",
			comment: "src/text.ts is the pure base the property tests rest on. Code that needs the database or a lane belongs in core.ts or above.",
			severity: "error",
			from: { path: "^src/text\\.ts$" },
			to: { path: "." },
		},
		{
			name: "no-cycles",
			comment: "Modules that import each other cannot be read or tested apart. Move what they share into the lower of the two. A cycle of types alone is allowed: it is gone when built.",
			severity: "error",
			from: {},
			to: { circular: true, viaOnly: { dependencyTypesNot: ["type-only"] } },
		},
	],
	options: {
		tsConfig: { fileName: "tsconfig.json" },
		tsPreCompilationDeps: true,
		doNotFollow: { path: "node_modules" },
	},
};
