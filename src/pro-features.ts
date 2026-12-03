import type { WhatProFeature } from './license/github-obsidian';

export const PRO_FEATURES: WhatProFeature[] = [
	{
		id: 'roadmap-scale',
		line: 'Track up to 150 goals across unlimited quarters and annual horizons instead of the 6-goal free cap.',
		gate: {
			file: 'src/modal.ts',
			text: 'if (report.truncated && !isPro()) { proNotice(ROADMAP_SCALE_PRO_LEAD); }',
		},
	},
	{
		id: 'dependency-blockers',
		line: 'Export cross-goal dependency blocker chains and cycle alerts as an RFC-4180 CSV table.',
		gate: {
			file: 'src/modal.ts',
			text: 'if (this.showBlockerExport && !isPro()) { proNotice(DEPENDENCY_GRAPH_PRO_LEAD); }',
		},
	},
	{
		id: 'review-export',
		line: 'Write dated quarterly review Markdown briefings and RFC-4180 goal roadmap CSV files into your vault.',
		gate: {
			file: 'src/main.ts',
			text: 'if (!isPro()) { proNotice(REVIEW_EXPORT_PRO_LEAD); return; }',
		},
	},
];
