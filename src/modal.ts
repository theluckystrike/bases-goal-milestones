import { Modal, type App } from 'obsidian';
import type { GoalRoadmapReport } from './engine';
import type BasesGoalMilestonesPlugin from './main';
import {
	DEPENDENCY_GRAPH_PRO_LEAD,
	isPro,
	proNotice,
	ROADMAP_SCALE_PRO_LEAD,
} from './pro';

export function renderGoalRoadmap(
	container: HTMLElement,
	report: GoalRoadmapReport,
	onOpenNote?: (path: string) => void,
): void {
	container.empty();
	const root = container.createDiv({ cls: 'bgm-root' });

	const header = root.createDiv({ cls: 'bgm-header' });
	header.createEl('h3', { text: report.viewName, cls: 'bgm-title' });
	header.createSpan({
		text: `${report.goalCount} goals | ${report.completedMilestones}/${report.totalMilestones} milestones`,
		cls: 'bgm-subtitle',
	});

	if (report.truncated && report.truncatedReason) {
		root.createDiv({ cls: 'bgm-banner', text: report.truncatedReason });
	}

	if (report.goals.length === 0) {
		root.createDiv({
			cls: 'bgm-empty',
			text: 'No goal notes matched the active scope. Add type: goal frontmatter or adjust your .base filter.',
		});
		return;
	}

	const kpis = root.createDiv({ cls: 'bgm-kpi-grid' });
	const kpiItems: Array<[string, string]> = [
		['Avg completion', `${report.averageCompletionPercent}%`],
		['Complete', String(report.completeCount)],
		['At risk', String(report.atRiskCount)],
		['Blocked', String(report.blockedCount)],
	];
	for (const [label, value] of kpiItems) {
		const card = kpis.createDiv({ cls: 'bgm-kpi-card' });
		card.createDiv({ cls: 'bgm-kpi-label', text: label });
		card.createDiv({ cls: 'bgm-kpi-value', text: value });
	}

	const list = root.createDiv({ cls: 'bgm-goal-list' });
	for (const goal of report.goals) {
		const card = list.createDiv({ cls: 'bgm-goal-card' });
		const ring = card.createDiv({
			cls: `bgm-ring bgm-ring-${goal.ringState}`,
			text: `${Math.round(goal.completionPercent)}%`,
		});
		ring.setAttribute('aria-label', `${goal.title} ${goal.completionPercent}% complete`);

		const info = card.createDiv({ cls: 'bgm-goal-info' });
		const top = info.createDiv({ cls: 'bgm-goal-top' });
		if (onOpenNote) {
			const link = top.createEl('a', { text: goal.title, href: '#' });
			link.addEventListener('click', (evt) => {
				evt.preventDefault();
				onOpenNote(goal.path);
			});
		} else {
			top.createEl('strong', { text: goal.title });
		}
		top.createSpan({
			cls: `bgm-state-badge bgm-state-${goal.ringState}`,
			text: goal.ringState.replace('-', ' '),
		});

		info.createDiv({
			cls: 'bgm-goal-meta',
			text: `${goal.horizon} | Owner: ${goal.owner} | Milestones: ${goal.completedMilestones}/${goal.totalMilestones}`,
		});

		const bar = info.createDiv({ cls: 'bgm-progress-bar' });
		const fill = bar.createDiv({ cls: `bgm-progress-fill bgm-fill-${goal.ringState}` });
		fill.style.width = `${Math.min(100, Math.max(0, goal.completionPercent))}%`;

		if (goal.blockers.length > 0) {
			const blockerBox = info.createDiv({ cls: 'bgm-blocker-list' });
			for (const b of goal.blockers) {
				blockerBox.createSpan({
					cls: `bgm-blocker-pill bgm-blocker-${b.kind}`,
					text: `${b.kind}: ${b.blockerTitle}`,
				});
			}
		}
	}

	if (report.blockers.length > 0) {
		const section = root.createDiv({ cls: 'bgm-blocker-section' });
		section.createEl('h4', { text: `Dependency blockers (${report.blockers.length})` });
		for (const b of report.blockers) {
			const row = section.createDiv({ cls: 'bgm-blocker-row' });
			row.createSpan({
				cls: `bgm-blocker-pill bgm-blocker-${b.kind}`,
				text: b.kind,
			});
			row.createSpan({ text: `${b.goalTitle}: ${b.reason}` });
		}
	}
}

export class BasesGoalMilestonesModal extends Modal {
	private plugin: BasesGoalMilestonesPlugin;
	private showBlockerExport = false;

	constructor(app: App, plugin: BasesGoalMilestonesPlugin) {
		super(app);
		this.plugin = plugin;
	}

	onOpen(): void {
		this.plugin.openModals.add(this);
		void this.render();
	}

	onClose(): void {
		this.plugin.openModals.delete(this);
		this.contentEl.empty();
	}

	private async render(): Promise<void> {
		const { contentEl } = this;
		contentEl.empty();

		const report = await this.plugin.evaluateCurrentVault();
		if (report.truncated && !isPro()) { proNotice(ROADMAP_SCALE_PRO_LEAD); }

		const toolbar = contentEl.createDiv({ cls: 'bgm-toolbar' });
		const copyBtn = toolbar.createEl('button', { text: 'Copy Markdown summary' });
		copyBtn.addEventListener('click', () => {
			void this.plugin.copyCurrentRoadmapMarkdown();
		});

		const blockerBtn = toolbar.createEl('button', { text: 'Export blockers CSV (Pro)' });
		blockerBtn.addEventListener('click', () => {
			this.showBlockerExport = true;
			if (this.showBlockerExport && !isPro()) { proNotice(DEPENDENCY_GRAPH_PRO_LEAD); }
			else {
				void this.plugin.exportReviewToVault();
			}
		});

		const exportBtn = toolbar.createEl('button', { text: 'Export review Markdown and CSV (Pro)' });
		exportBtn.addEventListener('click', () => {
			void this.plugin.exportReviewToVault();
		});

		const body = contentEl.createDiv();
		renderGoalRoadmap(body, report, (path) => {
			void this.app.workspace.openLinkText(path, '');
			this.close();
		});
	}
}
