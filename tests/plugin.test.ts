// @vitest-environment happy-dom
import { describe, expect, it, vi } from 'vitest';
import { App, type PluginManifest } from 'obsidian';
import BasesGoalMilestonesPlugin from '../src/main';
import { buildGoalRoadmap } from '../src/engine';
import { filterRoadmapGoals, renderGoalRoadmap } from '../src/modal';
import { normalizeSettings } from '../src/settings';
import { MONTHLY_SPONSOR_URL, ONE_TIME_SPONSOR_URL, PRO_UI, SPONSORS } from '../src/pro';
import {
	PRO_MONTHLY_CHECKOUT_URL,
	PRO_SPONSOR_CHECKOUT_URL,
	PRO_VALUE_HEADLINE,
	PRO_VALUE_PRICE_LOCK,
} from '../src/license/pro-value-card';
import { TIER2_CUTOFF_MS } from '../src/license/github';

const MANIFEST: PluginManifest = {
	id: 'bases-goal-milestones',
	name: 'Bases Goal Milestones',
	version: '1.0.0',
	minAppVersion: '1.13.4',
	description: 'Goal roadmap',
	author: 'Michael Lip',
	isDesktopOnly: false,
};

describe('BasesGoalMilestonesPlugin', () => {
	it('aligns Pro thresholds and native tier URLs from Day 1', () => {
		expect(SPONSORS.minMonthlyUsd).toBe(9);
		expect(SPONSORS.oneTimeUsd).toBe(29);
		expect(PRO_UI.priceText).toBe('$29 once or $9/mo (cancel anytime)');
		expect(ONE_TIME_SPONSOR_URL).toContain('tier_id=690565&frequency=one-time');
		expect(MONTHLY_SPONSOR_URL).toContain('tier_id=690564&frequency=recurring');
		expect(PRO_SPONSOR_CHECKOUT_URL).toContain('tier_id=690565&frequency=one-time');
		expect(PRO_MONTHLY_CHECKOUT_URL).toContain('tier_id=690564&frequency=recurring');
		expect(PRO_VALUE_HEADLINE).toContain('278+');
		expect(PRO_VALUE_PRICE_LOCK).toContain('cancel anytime');
		expect(TIER2_CUTOFF_MS).toBe(Date.parse('2026-12-04T00:00:00Z'));
	});

	it('normalizes settings safely', () => {
		const s = normalizeSettings({ scopeFolder: ' Goals ', scopeTag: '#goal', exportFolder: '' });
		expect(s.scopeFolder).toBe('Goals');
		expect(s.scopeTag).toBe('goal');
		expect(s.exportFolder).toBe('Goal-Reviews');
	});

	it('loads and unloads commands and code block processor cleanly', async () => {
		const app = new App();
		const plugin = new BasesGoalMilestonesPlugin(app, MANIFEST);
		const cmdSpy = vi.spyOn(plugin, 'addCommand');
		const cbSpy = vi.spyOn(plugin, 'registerMarkdownCodeBlockProcessor');
		await plugin.onload();
		expect(cmdSpy).toHaveBeenCalled();
		expect(cbSpy).toHaveBeenCalledWith('bases-goal-milestones', expect.any(Function));
		plugin.onunload();
		expect(plugin.pro).toBeNull();
	});

	it('renders KPI cards, completion rings, and blocker pills into the DOM', () => {
		const report = buildGoalRoadmap({
			notes: [
				{
					path: 'Goals/SSO.md',
					title: 'Ship SSO',
					properties: { type: 'goal', quarter: 'Q4 2026', owner: 'Marcus' },
					body: '- [x] Spec (weight: 1)\n- [ ] Audit (weight: 1, blocked_by: Vendor)',
				},
			],
			referenceDate: '2026-12-03',
		});
		const host = document.createElement('div');
		renderGoalRoadmap(host, report);
		expect(host.querySelectorAll('.bgm-kpi-card').length).toBe(4);
		expect(host.querySelectorAll('.bgm-ring').length).toBe(1);
		expect(host.querySelectorAll('.bgm-blocker-pill').length).toBeGreaterThanOrEqual(1);
	});

	it('renders empty state cleanly when no goals match', () => {
		const report = buildGoalRoadmap({ notes: [], referenceDate: '2026-12-03' });
		const host = document.createElement('div');
		renderGoalRoadmap(host, report);
		const empty = host.querySelector('.bgm-empty');
		expect(empty).not.toBeNull();
		expect(empty?.getAttribute('role')).toBe('status');
		expect(empty?.getAttribute('aria-live')).toBe('polite');
	});

	it('adds ARIA progressbar and region semantics and filters goals cleanly', () => {
		const report = buildGoalRoadmap({
			notes: [
				{
					path: 'Goals/SSO.md',
					title: 'Ship SSO',
					properties: { type: 'goal', quarter: 'Q4 2026', owner: 'Marcus' },
					body: '- [x] Spec (weight: 1)\n- [ ] Audit (weight: 1, blocked_by: Vendor)',
				},
				{
					path: 'Goals/API.md',
					title: 'Launch API',
					properties: { type: 'goal', quarter: 'Q1 2027', owner: 'Elena' },
					body: '- [x] Ship v2 (weight: 1)',
				},
			],
			referenceDate: '2026-12-03',
		});
		const host = document.createElement('div');
		renderGoalRoadmap(host, report, () => undefined);
		expect(host.querySelector('[role="region"]')).not.toBeNull();
		const bars = host.querySelectorAll('[role="progressbar"]');
		expect(bars.length).toBe(2);
		expect(bars[0]?.getAttribute('aria-valuemin')).toBe('0');
		expect(bars[0]?.getAttribute('aria-valuemax')).toBe('100');

		const byOwner = filterRoadmapGoals(report, 'elena', 'all');
		expect(byOwner.goals.map((g) => g.title)).toEqual(['Launch API']);

		const onlyBlocked = filterRoadmapGoals(report, '', 'blocked');
		expect(onlyBlocked.goals.map((g) => g.title)).toEqual(['Ship SSO']);
	});

	it('skips unreadable files gracefully in collectGoalNotes', async () => {
		const app = new App();
		const plugin = new BasesGoalMilestonesPlugin(app, MANIFEST);
		const fakeFiles = [
			{ path: 'Goals/Bad.md', basename: 'Bad' },
			{ path: 'Goals/Good.md', basename: 'Good' },
		];
		vi.spyOn(app.vault, 'getMarkdownFiles').mockReturnValue(fakeFiles as never);
		vi.spyOn(app.vault, 'cachedRead').mockImplementation(async (f) => {
			if (f.path === 'Goals/Bad.md') throw new Error('ENOENT');
			return '- [x] Done';
		});
		vi.spyOn(app.metadataCache, 'getFileCache').mockReturnValue(null);
		const notes = await plugin.collectGoalNotes();
		expect(notes.length).toBe(1);
		expect(notes[0]?.path).toBe('Goals/Good.md');
	});
});
