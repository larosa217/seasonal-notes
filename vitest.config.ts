import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vitest/config';

export default defineConfig({
	resolve: {
		alias: {
			// The obsidian package only has types, so tests use a small stand-in.
			obsidian: fileURLToPath(
				new URL('./tests/obsidian-stub.ts', import.meta.url),
			),
		},
	},
	test: {
		include: ['tests/**/*.test.ts'],
		// Child processes, because the tests switch process.env.TZ.
		pool: 'forks',
	},
});
