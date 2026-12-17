import { defineConfig } from "vitest/config";

export default defineConfig({
	test: {
		// A random order each run, so no test comes to rely on another. Vitest prints the seed; repeat it with --sequence.seed.
		sequence: { shuffle: { files: true, tests: true } },
		projects: [
			{
				extends: true,
				test: { name: "unit", include: ["tests/{property,golden,contract}/**/*.test.ts"] },
			},
			{
				extends: true,
				test: { name: "browser", include: ["tests/browser/**/*.test.tsx"], environment: "happy-dom" },
			},
			{
				extends: true,
				test: {
					name: "library",
					include: ["tests/library/**/*.test.ts"],
					globalSetup: ["tests/library/setup.ts"],
					testTimeout: 30_000,
					hookTimeout: 60_000,
				},
			},
			{
				extends: true,
				test: {
					name: "integration",
					include: ["tests/integration/**/*.test.ts"],
					globalSetup: ["tests/integration/setup.ts"],
					testTimeout: 60_000,
					hookTimeout: 120_000,
				},
			},
		],
	},
});
