// @vitest-environment happy-dom
import { describe, expect, it, vi } from 'vitest';
import { App, type PluginManifest } from 'obsidian';
import BasesGoalMilestonesPlugin from '../src/main';
import { buildGoalRoadmap } from '../src/engine';
import { renderGoalRoadmap } from '../src/modal';
import { normalizeSettings } from '../src/settings';
import { MONTHLY_SPONSOR_URL, ONE_TIME_SPONSOR_URL, PRO_UI, SPONSORS } from '../src/pro';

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
		expect(PRO_UI.priceText).toBe('$29 once or $9 a month');
		expect(ONE_TIME_SPONSOR_URL).toContain('tier_id=690565');
		expect(MONTHLY_SPONSOR_URL).toContain('tier_id=690564');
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
		expect(host.querySelector('.bgm-empty')).not.toBeNull();
	});
});
