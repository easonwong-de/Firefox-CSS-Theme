/**
 * Watches shared stylesheet dependencies and debounces notifications for each
 * target.
 *
 * @module
 */

import path from "node:path";

import { type FSWatcher, watch } from "chokidar";

export type WatchEventType = "add" | "change" | "unlink";

export interface WatchedTarget {
	filePaths: string[];
	onChange: (
		eventType?: WatchEventType,
		changedFilePath?: string,
	) => Promise<void> | void;
}

export type WatchedCssTarget = WatchedTarget;

export class FileWatcher {
	private fileSystemWatcher: FSWatcher | null = null;
	private targets: Set<WatchedTarget> = new Set();
	private timers: Map<WatchedTarget, NodeJS.Timeout> = new Map();

	/** Collects the distinct absolute paths required by all registered targets. */
	private getWatchedPaths(): Set<string> {
		return new Set(
			[...this.targets].flatMap(({ filePaths }) =>
				filePaths.map((filePath) => path.resolve(filePath)),
			),
		);
	}

	/** Updates only the filesystem paths added or removed by a target change. */
	private updateWatches(change: () => void): void {
		const watcher = this.fileSystemWatcher;
		const previousPaths = watcher
			? this.getWatchedPaths()
			: new Set<string>();
		change();
		if (!watcher) return;

		const nextPaths = this.getWatchedPaths();
		for (const filePath of previousPaths) {
			if (!nextPaths.has(filePath)) watcher.unwatch(filePath);
		}
		for (const filePath of nextPaths) {
			if (!previousPaths.has(filePath)) watcher.add(filePath);
		}
	}

	/** Registers a target with its file paths to be watched for changes. */
	public addTarget(target: WatchedTarget): void {
		this.updateWatches(() => this.targets.add(target));
	}

	/**
	 * Updates the file paths of a target, retaining paths shared by other
	 * targets.
	 */
	public updateFilePaths(
		target: WatchedTarget,
		nextFilePaths: string[],
	): void {
		this.updateWatches(() => {
			target.filePaths = nextFilePaths;
		});
	}

	/** Removes a target and cancels any pending callback for it. */
	public removeTarget(target: WatchedTarget): void {
		this.updateWatches(() => this.targets.delete(target));

		const timer = this.timers.get(target);
		if (timer) clearTimeout(timer);
		this.timers.delete(target);
	}

	/** Starts monitoring the registered target paths. */
	public async start(): Promise<void> {
		if (this.fileSystemWatcher) return;

		const watcher = watch([...this.getWatchedPaths()], {
			awaitWriteFinish: { pollInterval: 50, stabilityThreshold: 100 },
			ignoreInitial: true,
			persistent: true,
		});

		this.fileSystemWatcher = watcher;
		watcher.on("change", (changedFilePath) => {
			this.handleFileChange("change", changedFilePath);
		});

		this.fileSystemWatcher.on("add", (addedFilePath) => {
			this.handleFileChange("add", addedFilePath);
		});

		this.fileSystemWatcher.on("unlink", (unlinkedFilePath) => {
			this.handleFileChange("unlink", unlinkedFilePath);
		});

		await new Promise<void>((resolve) => {
			watcher.once("ready", resolve);
		});
	}

	/** Closes the file system watcher and cancels any pending debounce timers. */
	public async close(): Promise<void> {
		for (const timer of this.timers.values()) {
			clearTimeout(timer);
		}
		this.timers.clear();

		if (this.fileSystemWatcher) {
			await this.fileSystemWatcher.close();
			this.fileSystemWatcher = null;
		}
	}

	/** Handles detected file change events with target matching and debouncing. */
	private handleFileChange(
		eventType: WatchEventType,
		changedFilePath: string,
	): void {
		const fullChangedPath = path.resolve(changedFilePath);

		for (const target of this.targets) {
			const isMatch = target.filePaths.some(
				(filePath) => path.resolve(filePath) === fullChangedPath,
			);

			if (isMatch) {
				const existingTimer = this.timers.get(target);
				if (existingTimer) clearTimeout(existingTimer);

				const newTimer = setTimeout(async () => {
					this.timers.delete(target);
					await target.onChange(eventType, fullChangedPath);
				}, 100);

				this.timers.set(target, newTimer);
			}
		}
	}
}

export const fileWatcher = new FileWatcher();
