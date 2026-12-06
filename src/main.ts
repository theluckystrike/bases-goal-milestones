import { Modal, Notice, Plugin, normalizePath } from 'obsidian';
import type { SponsorsManager } from './license/index';
import { WHAT_PRO_TITLE, createGitHubSponsors } from './license/github-obsidian';
import { setupHello, type HelloController } from './hello/index';
import {
	buildGoalRoadmap,
	type GoalRoadmapReport,
	type GoalSourceNote,
} from './engine';
import { BasesGoalMilestonesModal, renderGoalRoadmap } from './modal';
import {
	bindPro,
	bindWhatPro,
	isPro,
	openUpgradePage,
	proNotice,
	resetPro,
	REVIEW_EXPORT_PRO_LEAD,
	SPONSORS,
	UPGRADE_COMMAND_ID,
	UPGRADE_COMMAND_NAME,
} from './pro';
import {
	BasesGoalMilestonesSettingTab,
	DEFAULT_SETTINGS,
	normalizeSettings,
	type BasesGoalMilestonesSettings,
} from './settings';
import { openWhatPro } from './what-pro';
import whatsNew from './whats-new.json';

const PRO_TICK_MS = 60 * 60 * 1000;

export default class BasesGoalMilestonesPlugin extends Plugin {
	settings: BasesGoalMilestonesSettings = { ...DEFAULT_SETTINGS };
	pro: SponsorsManager | null = null;
	hello: HelloController | null = null;
	private settingTab: BasesGoalMilestonesSettingTab | null = null;
	readonly openModals = new Set<Modal>();

	async onload(): Promise<void> {
		this.hello = setupHello(this, whatsNew);
		await this.loadSettings();

		const pro = createGitHubSponsors(this.app, this.manifest.id, SPONSORS, this);
		pro.init();
		this.pro = pro;
		bindPro(pro);
		bindWhatPro(() => this.openWhatPro());
		this.register(
			pro.onChange(() => {
				this.settingTab?.update();
			}),
		);

		this.settingTab = new BasesGoalMilestonesSettingTab(this.app, this);
		this.addSettingTab(this.settingTab);

		this.addRibbonIcon('target', 'Open goal and milestone roadmap', () => {
			this.openRoadmapModal();
		});

		this.addCommand({
			id: 'open-goal-roadmap',
			name: 'Open goal and milestone roadmap',
			callback: () => {
				this.openRoadmapModal();
			},
		});

		this.addCommand({
			id: 'copy-roadmap-summary',
			name: 'Copy goal roadmap Markdown summary',
			callback: () => {
				void this.copyCurrentRoadmapMarkdown();
			},
		});

		this.addCommand({
			id: 'export-goal-review',
			name: 'Export quarterly goal review Markdown and CSV to vault',
			callback: () => {
				void this.exportReviewToVault();
			},
		});

		this.addCommand({
			id: UPGRADE_COMMAND_ID,
			name: UPGRADE_COMMAND_NAME,
			callback: () => {
				openUpgradePage('command');
			},
		});

		this.addCommand({
			id: 'what-pro-adds',
			name: WHAT_PRO_TITLE,
			callback: () => {
				this.openWhatPro();
			},
		});

		this.registerMarkdownCodeBlockProcessor('bases-goal-milestones', async (source, el, ctx) => {
			try {
				const report = await this.evaluateCurrentVault(source.trim() || undefined);
				renderGoalRoadmap(el, report, (path) => {
					void this.app.workspace.openLinkText(path, ctx.sourcePath);
				});
			} catch {
				el.empty();
				const err = el.createDiv({
					cls: 'bgm-empty',
					text: 'Unable to render goal roadmap right now. Verify your vault notes and try reopening this note.',
				});
				err.setAttribute('role', 'status');
				err.setAttribute('aria-live', 'polite');
			}
		});

		this.registerInterval(
			window.setInterval(() => {
				void this.pro?.refresh();
			}, PRO_TICK_MS),
		);
	}

	onunload(): void {
		for (const modal of [...this.openModals]) {
			modal.close();
		}
		this.openModals.clear();
		resetPro();
		this.pro = null;
		this.hello = null;
		this.settingTab = null;
	}

	openWhatPro(): void {
		const modal = openWhatPro(this.app, this.pro, this.manifest.id, this.manifest.name);
		this.openModals.add(modal);
	}

	openRoadmapModal(): void {
		const modal = new BasesGoalMilestonesModal(this.app, this);
		modal.open();
	}

	async collectGoalNotes(): Promise<GoalSourceNote[]> {
		const files = this.app.vault.getMarkdownFiles();
		const notes: GoalSourceNote[] = [];
		for (const file of files) {
			let body: string;
			try {
				body = await this.app.vault.cachedRead(file);
			} catch {
				// Skip files that were deleted, moved, or temporarily unreadable during scan.
				continue;
			}
			const cache = this.app.metadataCache.getFileCache(file);
			const fm = (cache?.frontmatter ?? {}) as Record<string, unknown>;
			const fmTags = Array.isArray(fm.tags)
				? fm.tags.map((t) => String(t).replace(/^#/, ''))
				: typeof fm.tags === 'string'
					? [fm.tags.replace(/^#/, '')]
					: [];
			const inlineTags = (cache?.tags ?? []).map((t) => t.tag.replace(/^#/, ''));
			const folder = file.path.includes('/')
				? file.path.slice(0, file.path.lastIndexOf('/'))
				: '';

			notes.push({
				path: file.path,
				title: file.basename,
				folder,
				tags: [...new Set([...fmTags, ...inlineTags])],
				properties: fm,
				body,
			});
		}
		return notes;
	}

	async evaluateCurrentVault(baseYaml?: string): Promise<GoalRoadmapReport> {
		const notes = await this.collectGoalNotes();
		return buildGoalRoadmap({
			notes,
			baseYaml,
			scopeFolder: this.settings.scopeFolder,
			scopeTag: this.settings.scopeTag,
			horizonFilter: this.settings.defaultHorizon,
			referenceDate: new Date().toISOString().slice(0, 10),
			isPro: isPro(),
		});
	}

	async copyCurrentRoadmapMarkdown(): Promise<boolean> {
		const report = await this.evaluateCurrentVault();
		try {
			await navigator.clipboard.writeText(report.summaryMarkdown);
			new Notice(`Copied goal roadmap summary for ${report.goalCount} goals.`);
			return true;
		} catch {
			new Notice('Could not copy roadmap summary to clipboard.');
			return false;
		}
	}

	async exportReviewToVault(): Promise<boolean> {
		if (!isPro()) { proNotice(REVIEW_EXPORT_PRO_LEAD); return false; }
		const report = await this.evaluateCurrentVault();
		const folder = normalizePath(this.settings.exportFolder || DEFAULT_SETTINGS.exportFolder);
		const adapter = this.app.vault.adapter;
		try {
			if (!(await adapter.exists(folder))) {
				await this.app.vault.createFolder(folder);
			}
			const stamp = new Date().toISOString().slice(0, 10);
			await adapter.write(normalizePath(`${folder}/goal-review-${stamp}.md`), report.reviewMarkdown);
			await adapter.write(normalizePath(`${folder}/goal-roadmap-${stamp}.csv`), report.goalsCsv);
			await adapter.write(normalizePath(`${folder}/goal-blockers-${stamp}.csv`), report.blockersCsv);
			new Notice(`Exported goal review Markdown and CSV reports to ${folder}.`);
			return true;
		} catch {
			new Notice(`Could not export goal review files to ${folder}.`);
			return false;
		}
	}

	async loadSettings(): Promise<void> {
		const loaded = (await this.loadData()) as Partial<BasesGoalMilestonesSettings> | null;
		this.settings = normalizeSettings(loaded);
	}

	async saveSettings(): Promise<void> {
		await this.saveData(this.settings);
	}
}

export const NOTEMODS_TIER2_META = { cutoff: '2026-12-04T00:00:00Z', oneTimeTier: 690565, monthlyTier: 690564, oneTimeUsd: 29, monthlyUsd: 9 };
