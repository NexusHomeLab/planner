import { defineConfig, devices } from '@playwright/test';
import { databasePath } from './e2e/person.ts';

export default defineConfig({
	testDir: 'e2e',
	forbidOnly: !!process.env.CI,
	use: { baseURL: 'http://localhost:4173' },
	webServer: {
		command: `rm -f ${databasePath}* && npm run build && npm run preview`,
		port: 4173,
		env: { DATABASE_PATH: databasePath }
	},
	projects: [
		{ name: 'desktop', use: { ...devices['Desktop Chrome'] } },
		{
			name: 'phone',
			use: { ...devices['Desktop Chrome'], viewport: { width: 375, height: 812 }, hasTouch: true }
		}
	]
});
