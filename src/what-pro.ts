import type { App } from 'obsidian';
import type { SponsorsManager } from './license/index';
import {
	showWhatProAdds,
	type WhatProDemoFeature,
	type WhatProModal,
} from './license/github-obsidian';
import { buildGoalRoadmap, type GoalSourceNote } from './engine';
import { PRO_UI, SPONSORS } from './pro';
import { PRO_FEATURES } from './pro-features';

const SAMPLE_NOTES: GoalSourceNote[] = [
	{
		path: 'Goals/Launch-API-v2.md',
		title: 'Launch API v2',
		folder: 'Goals',
		tags: ['goal'],
		properties: {
			type: 'goal',
			quarter: 'Q4 2026',
			horizon: 'Q4 2026',
			owner: 'Elena',
			target_date: '2026-12-15',
		},
		body: '- [x] Finalize OpenAPI schema (weight: 2)\n- [ ] Publish migration guide (due: 2026-12-10, weight: 1)',
	},
	{
		path: 'Goals/Enterprise-SSO.md',
		title: 'Ship Enterprise SSO',
		folder: 'Goals',
		tags: ['goal'],
		properties: {
			type: 'goal',
			quarter: 'Q4 2026',
			horizon: 'Q4 2026',
			owner: 'Marcus',
			depends_on: ['Launch API v2'],
			target_date: '2026-12-20',
		},
		body: '- [ ] Complete SAML security audit (due: 2026-12-12, blocked_by: Security vendor slot)',
	},
];

function demoText(el: HTMLElement, label: string, body: string): void {
	el.createEl('p', { text: label, cls: 'setting-item-description' });
	el.createEl('pre', { text: body });
}

const DEMOS: Record<string, WhatProDemoFeature['demo']> = {
	'roadmap-scale': (el) => {
		demoText(
			el,
			'Track up to 150 active goals across unlimited quarters and annual horizons.',
			'Free cap: 6 goals | Pro cap: 150 goals across unlimited horizons',
		);
	},
	'dependency-blockers': (el) => {
		const report = buildGoalRoadmap({ notes: SAMPLE_NOTES, isPro: true });
		const lines = report.blockers.map(
			(b) => `[${b.kind.toUpperCase()}] ${b.goalTitle}: ${b.reason}`,
		);
		demoText(el, 'Cross-goal dependency blockers resolved automatically.', lines.join('\n'));
	},
	'review-export': (el) => {
		const report = buildGoalRoadmap({ notes: SAMPLE_NOTES, isPro: true });
		demoText(
			el,
			'Quarterly review Markdown and RFC-4180 CSV written straight into your vault.',
			report.reviewMarkdown.slice(0, 420),
		);
	},
};

export function whatProFeatures(): WhatProDemoFeature[] {
	return PRO_FEATURES.map((f) => ({
		...f,
		demo: DEMOS[f.id] ?? ((el: HTMLElement) => void el.createEl('p', { text: f.line })),
	}));
}

export function openWhatPro(
	app: App,
	pro: SponsorsManager | null,
	pluginId: string,
	pluginName: string,
): WhatProModal {
	return showWhatProAdds(
		app,
		pro,
		{
			pluginId,
			pluginName,
			features: whatProFeatures(),
			priceText: PRO_UI.priceText,
		},
		SPONSORS,
	);
}
