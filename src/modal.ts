import { Modal, type App } from 'obsidian';
import type { GoalRoadmapReport } from './engine';
import type BasesGoalMilestonesPlugin from './main';
import {
	DEPENDENCY_GRAPH_PRO_LEAD,
	isPro,
	proNotice,
	ROADMAP_SCALE_PRO_LEAD,
} from './pro';

export type GoalStateFilter = 'all' | 'on-track' | 'at-risk' | 'blocked' | 'complete';

export function filterRoadmapGoals(
	report: GoalRoadmapReport,
	query: string,
	state: GoalStateFilter,
): GoalRoadmapReport {
	const needle = query.trim().toLowerCase();
	const goals = report.goals.filter((goal) => {
		if (state !== 'all' && goal.ringState !== state) return false;
		if (!needle) return true;
		return (
			goal.title.toLowerCase().includes(needle) ||
			goal.owner.toLowerCase().includes(needle) ||
			goal.horizon.toLowerCase().includes(needle)
		);
	});
	const visiblePaths = new Set(goals.map((g) => g.path));
	const blockers = report.blockers.filter((b) => visiblePaths.has(b.goalPath));
	return {
		...report,
		goals,
		blockers,
	};
}

export function renderGoalRoadmap(
	container: HTMLElement,
	report: GoalRoadmapReport,
	onOpenNote?: (path: string) => void,
): void {
	container.empty();
	const root = container.createDiv({ cls: 'bgm-root' });
	root.setAttribute('role', 'region');
	root.setAttribute('aria-label', `${report.viewName} goal roadmap`);

	const header = root.createDiv({ cls: 'bgm-header' });
	header.createEl('h3', { text: report.viewName, cls: 'bgm-title' });
	header.createSpan({
		text: `${report.goalCount} goals | ${report.completedMilestones}/${report.totalMilestones} milestones`,
		cls: 'bgm-subtitle',
	});

	if (report.truncated && report.truncatedReason) {
		const banner = root.createDiv({ cls: 'bgm-banner', text: report.truncatedReason });
		banner.setAttribute('role', 'status');
		banner.setAttribute('aria-live', 'polite');
	}

	if (report.goals.length === 0) {
		const empty = root.createDiv({
			cls: 'bgm-empty',
			text: 'No goal notes matched the active scope. Add type: goal frontmatter or adjust your .base filter.',
		});
		empty.setAttribute('role', 'status');
		empty.setAttribute('aria-live', 'polite');
		return;
	}

	const kpis = root.createDiv({ cls: 'bgm-kpi-grid' });
	kpis.setAttribute('role', 'list');
	kpis.setAttribute('aria-label', 'Goal summary metrics');
	const kpiItems: Array<[string, string]> = [
		['Avg completion', `${report.averageCompletionPercent}%`],
		['Complete', String(report.completeCount)],
		['At risk', String(report.atRiskCount)],
		['Blocked', String(report.blockedCount)],
	];
	for (const [label, value] of kpiItems) {
		const card = kpis.createDiv({ cls: 'bgm-kpi-card' });
		card.setAttribute('role', 'listitem');
		card.createDiv({ cls: 'bgm-kpi-label', text: label });
		card.createDiv({ cls: 'bgm-kpi-value', text: value });
	}

	const list = root.createDiv({ cls: 'bgm-goal-list' });
	list.setAttribute('role', 'list');
	list.setAttribute('aria-label', 'Goals');
	for (const goal of report.goals) {
		const card = list.createDiv({ cls: 'bgm-goal-card' });
		card.setAttribute('role', 'listitem');
		const pct = Math.min(100, Math.max(0, Math.round(goal.completionPercent)));
		const ring = card.createDiv({
			cls: `bgm-ring bgm-ring-${goal.ringState}`,
			text: `${pct}%`,
		});
		ring.setAttribute('aria-label', `${goal.title} ${pct}% complete`);

		const info = card.createDiv({ cls: 'bgm-goal-info' });
		const top = info.createDiv({ cls: 'bgm-goal-top' });
		if (onOpenNote) {
			const link = top.createEl('a', { text: goal.title, href: '#' });
			link.setAttribute('aria-label', `Open goal note ${goal.title}`);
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
		bar.setAttribute('role', 'progressbar');
		bar.setAttribute('aria-valuemin', '0');
		bar.setAttribute('aria-valuemax', '100');
		bar.setAttribute('aria-valuenow', String(pct));
		bar.setAttribute('aria-label', `${goal.title} completion`);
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
	private searchQuery = '';
	private stateFilter: GoalStateFilter = 'all';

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
		this.searchQuery = '';
		this.stateFilter = 'all';
		this.showBlockerExport = false;
		this.contentEl.empty();
	}

	private async render(): Promise<void> {
		const { contentEl } = this;
		contentEl.empty();

		const report = await this.plugin.evaluateCurrentVault();
		if (report.truncated && !isPro()) { proNotice(ROADMAP_SCALE_PRO_LEAD); }

		const toolbar = contentEl.createDiv({ cls: 'bgm-toolbar' });
		toolbar.setAttribute('role', 'toolbar');
		toolbar.setAttribute('aria-label', 'Goal roadmap actions');

		const copyBtn = toolbar.createEl('button', {
			text: 'Copy Markdown summary',
			attr: { type: 'button', 'aria-label': 'Copy goal roadmap Markdown summary' },
		});
		copyBtn.addEventListener('click', () => {
			void this.plugin.copyCurrentRoadmapMarkdown();
		});

		const blockerBtn = toolbar.createEl('button', {
			text: 'Export blockers CSV (Pro)',
			attr: { type: 'button', 'aria-label': 'Export dependency blockers CSV' },
		});
		blockerBtn.addEventListener('click', () => {
			this.showBlockerExport = true;
			if (this.showBlockerExport && !isPro()) { proNotice(DEPENDENCY_GRAPH_PRO_LEAD); }
			else {
				void this.plugin.exportReviewToVault();
			}
		});

		const exportBtn = toolbar.createEl('button', {
			text: 'Export review Markdown and CSV (Pro)',
			attr: { type: 'button', 'aria-label': 'Export quarterly goal review Markdown and CSV' },
		});
		exportBtn.addEventListener('click', () => {
			void this.plugin.exportReviewToVault();
		});

		const filterBar = contentEl.createDiv({ cls: 'bgm-filter-bar' });
		const searchInput = filterBar.createEl('input', {
			cls: 'bgm-search-input',
			attr: {
				type: 'search',
				placeholder: 'Filter goals by title, owner, or horizon',
				'aria-label': 'Filter goals by title, owner, or horizon',
			},
		});
		searchInput.value = this.searchQuery;

		const filterGroup = filterBar.createDiv({ cls: 'bgm-filter-group' });
		filterGroup.setAttribute('role', 'group');
		filterGroup.setAttribute('aria-label', 'Filter goals by status');

		const statusLive = contentEl.createDiv({ cls: 'bgm-live-status' });
		statusLive.setAttribute('role', 'status');
		statusLive.setAttribute('aria-live', 'polite');

		const body = contentEl.createDiv();
		const filterButtons: Array<{ state: GoalStateFilter; btn: HTMLButtonElement }> = [];
		const renderFiltered = (): void => {
			const filtered = filterRoadmapGoals(report, this.searchQuery, this.stateFilter);
			for (const entry of filterButtons) {
				entry.btn.setAttribute('aria-pressed', String(entry.state === this.stateFilter));
				entry.btn.toggleClass('is-active', entry.state === this.stateFilter);
			}
			statusLive.textContent = `Showing ${filtered.goals.length} of ${report.goals.length} goals.`;
			renderGoalRoadmap(body, filtered, (path) => {
				void this.app.workspace.openLinkText(path, '');
				this.close();
			});
		};

		const filterStates: Array<[GoalStateFilter, string]> = [
			['all', 'All'],
			['on-track', 'On track'],
			['at-risk', 'At risk'],
			['blocked', 'Blocked'],
			['complete', 'Complete'],
		];
		for (const [state, label] of filterStates) {
			const btn = filterGroup.createEl('button', {
				text: label,
				cls: 'bgm-filter-chip',
				attr: { type: 'button', 'aria-pressed': String(state === this.stateFilter) },
			});
			btn.addEventListener('click', () => {
				this.stateFilter = state;
				renderFiltered();
			});
			filterButtons.push({ state, btn });
		}

		searchInput.addEventListener('input', () => {
			this.searchQuery = searchInput.value;
			renderFiltered();
		});
		searchInput.addEventListener('keydown', (evt) => {
			if (evt.key === 'Escape' && searchInput.value) {
				evt.stopPropagation();
				searchInput.value = '';
				this.searchQuery = '';
				renderFiltered();
			}
		});

		renderFiltered();
	}
}
