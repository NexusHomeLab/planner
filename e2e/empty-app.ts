import { spawn } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { expect } from '@playwright/test';

/** Starts the app with a database of its own, where nobody has an account. */
export async function startEmpty(port: number) {
	const folder = mkdtempSync(path.join(tmpdir(), 'planner-'));
	const address = `http://localhost:${port}`;
	// The build, as in the container. `vite preview` only runs once at a time.
	const app = spawn(process.execPath, ['build'], {
		env: {
			...process.env,
			DATABASE_PATH: path.join(folder, 'planner.db'),
			PORT: String(port),
			ORIGIN: address
		}
	});
	let log = '';
	app.stdout.on('data', (text: Buffer) => (log += text.toString()));
	app.stderr.on('data', (text: Buffer) => (log += text.toString()));
	const stop = async () => {
		const stopped = new Promise((done) => app.once('exit', done));
		if (app.exitCode === null && app.kill()) await stopped;
		rmSync(folder, { recursive: true, force: true });
	};
	try {
		await expect
			.poll(
				() =>
					fetch(`${address}/health`).then(
						({ ok }) => ok,
						() => false
					),
				{ timeout: 20_000 }
			)
			.toBe(true);
		await expect.poll(() => log).toMatch(/with this code: \S+/);
	} catch (problem) {
		await stop();
		throw new Error(`The app didn’t start:\n${log}`, { cause: problem });
	}
	/** The last code in the logs. */
	const lastCode = () => [...log.matchAll(/with this code: ([\w-]+)/g)].at(-1)![1];
	return { address, lastCode, log: () => log, stop };
}
