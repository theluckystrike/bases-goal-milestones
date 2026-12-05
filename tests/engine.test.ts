import { describe, expect, it } from 'vitest';
import {
	buildGoalRoadmap,
	computeCompletionRing,
	extractGoalMilestones,
	FREE_MAX_GOALS,
	parseBaseRoadmapConfig,
	RING_CIRCUMFERENCE,
	type GoalSourceNote,
} from '../src/engine';

function makeGoal(
	title: string,
	props: Record<string, unknown> = {},
	body = '',
	folder = 'Goals',
	tags: string[] = ['goal'],
): GoalSourceNote {
	return {
		path: `${folder}/${title.replace(/\s+/g, '-')}.md`,
		title,
		folder,
		tags,
		properties: { type: 'goal', quarter: 'Q4 2026', owner: 'Elena', ...props },
		body,
	};
}

describe('parseBaseRoadmapConfig', () => {
	it('returns defaults when yaml is empty', () => {
		const cfg = parseBaseRoadmapConfig('');
		expect(cfg.viewName).toBe('Goal and Milestone Roadmap');
		expect(cfg.folder).toBe('');
		expect(cfg.tag).toBe('');
	});

	it('extracts view name, folder, tag, quarter, horizon, and owner', () => {
		const cfg = parseBaseRoadmapConfig(`
views:
  - type: table
    name: "Q4 Platform Roadmap"
    filters:
      and:
        - file.inFolder("Goals/Platform")
        - file.hasTag("roadmap")
        - quarter == "Q4 2026"
        - horizon == "Annual"
        - owner == "Elena"
`);
		expect(cfg.viewName).toBe('Q4 Platform Roadmap');
		expect(cfg.folder).toBe('Goals/Platform');
		expect(cfg.tag).toBe('roadmap');
		expect(cfg.quarter).toBe('Q4 2026');
		expect(cfg.horizon).toBe('Annual');
		expect(cfg.owner).toBe('Elena');
	});
});

describe('extractGoalMilestones', () => {
	it('parses inline checkboxes with weight, due date, and blocked_by', () => {
		const note = makeGoal(
			'API Launch',
			{},
			'- [x] Spec frozen (weight: 2, due: 2026-10-15)\n- [ ] SDK beta (weight: 3, due: 2026-11-30, blocked_by: Auth team)',
		);
		const ms = extractGoalMilestones(note);
		expect(ms).toHaveLength(2);
		expect(ms[0].completed).toBe(true);
		expect(ms[0].weight).toBe(2);
		expect(ms[0].dueDate).toBe('2026-10-15');
		expect(ms[1].completed).toBe(false);
		expect(ms[1].weight).toBe(3);
		expect(ms[1].blockedBy).toBe('Auth team');
	});

	it('parses frontmatter milestones objects and strings', () => {
		const note = makeGoal('Hiring Plan', {
			milestones: [
				'Draft scorecard',
				{ title: 'Hire staff engineer', done: true, weight: 4, due_date: '2026-11-01' },
			],
		});
		const ms = extractGoalMilestones(note);
		expect(ms).toHaveLength(2);
		expect(ms[0].title).toBe('Draft scorecard');
		expect(ms[1].completed).toBe(true);
		expect(ms[1].weight).toBe(4);
	});
});

describe('computeCompletionRing', () => {
	it('computes weighted completion percentage and dash offset', () => {
		const ring = computeCompletionRing({
			milestones: [
				{ id: '1', title: 'A', completed: true, weight: 3, dueDate: '', blockedBy: '' },
				{ id: '2', title: 'B', completed: false, weight: 1, dueDate: '', blockedBy: '' },
			],
			blockerCount: 0,
			overdueMilestones: 0,
		});
		expect(ring.completionPercent).toBe(75);
		expect(ring.ringState).toBe('on-track');
		expect(ring.ringCircumference).toBe(RING_CIRCUMFERENCE);
		expect(ring.ringDashOffset).toBeCloseTo(RING_CIRCUMFERENCE * 0.25, 1);
	});

	it('marks complete at 100% even if blockers were listed', () => {
		const ring = computeCompletionRing({
			milestones: [{ id: '1', title: 'A', completed: true, weight: 1, dueDate: '', blockedBy: '' }],
			blockerCount: 1,
			overdueMilestones: 0,
		});
		expect(ring.ringState).toBe('complete');
		expect(ring.ringDashOffset).toBe(0);
	});

	it('marks blocked when blockerCount > 0 and incomplete', () => {
		const ring = computeCompletionRing({
			milestones: [{ id: '1', title: 'A', completed: false, weight: 1, dueDate: '', blockedBy: 'Legal' }],
			blockerCount: 1,
			overdueMilestones: 0,
		});
		expect(ring.ringState).toBe('blocked');
	});

	it('marks at-risk when overdue milestones exist', () => {
		const ring = computeCompletionRing({
			milestones: [
				{ id: '1', title: 'A', completed: true, weight: 1, dueDate: '2026-10-01', blockedBy: '' },
				{ id: '2', title: 'B', completed: false, weight: 1, dueDate: '2026-10-05', blockedBy: '' },
			],
			blockerCount: 0,
			overdueMilestones: 1,
		});
		expect(ring.ringState).toBe('at-risk');
	});

	it('falls back to frontmatter progress when no milestones exist', () => {
		const ring = computeCompletionRing({
			milestones: [],
			fallbackProgress: 60,
			blockerCount: 0,
			overdueMilestones: 0,
		});
		expect(ring.completionPercent).toBe(60);
		expect(ring.ringState).toBe('on-track');
	});
});

describe('buildGoalRoadmap', () => {
	it('resolves upstream depends_on blockers when upstream goal is incomplete', () => {
		const report = buildGoalRoadmap({
			notes: [
				makeGoal('Core API', { progress: 50 }),
				makeGoal('Enterprise SSO', { depends_on: ['Core API'], progress: 40 }),
			],
			referenceDate: '2026-12-03',
		});
		const sso = report.goals.find((g) => g.title === 'Enterprise SSO');
		expect(sso?.ringState).toBe('blocked');
		expect(sso?.blockerCount).toBe(1);
		expect(sso?.blockers[0].kind).toBe('dependency');
		expect(report.blockedCount).toBe(1);
	});

	it('does not block when upstream dependency is 100% complete', () => {
		const report = buildGoalRoadmap({
			notes: [
				makeGoal('Core API', { progress: 100 }),
				makeGoal('Enterprise SSO', { depends_on: ['Core API'], progress: 60 }),
			],
			referenceDate: '2026-12-03',
		});
		const sso = report.goals.find((g) => g.title === 'Enterprise SSO');
		expect(sso?.ringState).toBe('on-track');
		expect(sso?.blockerCount).toBe(0);
	});

	it('detects circular dependency cycles safely', () => {
		const report = buildGoalRoadmap({
			notes: [
				makeGoal('Goal A', { depends_on: ['Goal B'], progress: 20 }),
				makeGoal('Goal B', { depends_on: ['Goal A'], progress: 30 }),
			],
			referenceDate: '2026-12-03',
		});
		expect(report.blockers.some((b) => b.kind === 'cycle')).toBe(true);
		expect(report.blockedCount).toBe(2);
	});

	it('flags missing upstream dependencies', () => {
		const report = buildGoalRoadmap({
			notes: [makeGoal('Mobile Launch', { depends_on: ['Unknown Service'], progress: 50 })],
			referenceDate: '2026-12-03',
		});
		expect(report.blockers[0].blockerTitle).toBe('Unknown Service');
		expect(report.blockers[0].kind).toBe('dependency');
	});

	it('extracts inline blocked_by milestone blockers', () => {
		const report = buildGoalRoadmap({
			notes: [
				makeGoal('SOC2 Audit', {}, '- [ ] Penetration test (due: 2026-12-20, blocked_by: External firm)'),
			],
			referenceDate: '2026-12-03',
		});
		expect(report.blockers).toHaveLength(1);
		expect(report.blockers[0].kind).toBe('inline');
		expect(report.blockers[0].blockerTitle).toBe('External firm');
	});

	it('filters notes using .base YAML folder, tag, and quarter', () => {
		const report = buildGoalRoadmap({
			notes: [
				makeGoal('Included Goal', { quarter: 'Q4 2026', progress: 80 }, '', 'Goals/Q4', ['goal']),
				makeGoal('Wrong Quarter', { quarter: 'Q1 2027', progress: 50 }, '', 'Goals/Q4', ['goal']),
				makeGoal('Wrong Folder', { quarter: 'Q4 2026', progress: 50 }, '', 'Archive', ['goal']),
			],
			baseYaml: 'views:\n  - type: table\n    name: Q4 Active\n    filters:\n      and:\n        - file.inFolder("Goals/Q4")\n        - file.hasTag("goal")\n        - quarter == "Q4 2026"',
			referenceDate: '2026-12-03',
		});
		expect(report.goalCount).toBe(1);
		expect(report.goals[0].title).toBe('Included Goal');
		expect(report.viewName).toBe('Q4 Active');
	});

	it('enforces Free 6-goal cap and hides Pro exports', () => {
		const notes = Array.from({ length: 8 }, (_, i) =>
			makeGoal(`Goal ${i + 1}`, { progress: 50 }),
		);
		const report = buildGoalRoadmap({ notes, isPro: false, referenceDate: '2026-12-03' });
		expect(report.totalGoalsScanned).toBe(8);
		expect(report.goalCount).toBe(FREE_MAX_GOALS);
		expect(report.truncated).toBe(true);
		expect(report.reviewMarkdown).toBe('');
		expect(report.goalsCsv).toBe('');
		expect(report.blockersCsv).toBe('');
	});

	it('generates Pro review Markdown, goals CSV, and blockers CSV when isPro is true', () => {
		const notes = Array.from({ length: 8 }, (_, i) =>
			makeGoal(`Goal ${i + 1}`, { progress: i === 0 ? 100 : 60, horizon: i < 4 ? 'Q4 2026' : 'Annual' }),
		);
		const report = buildGoalRoadmap({ notes, isPro: true, referenceDate: '2026-12-03' });
		expect(report.truncated).toBe(false);
		expect(report.goalCount).toBe(8);
		expect(report.horizons).toHaveLength(2);
		expect(report.reviewMarkdown).toContain('## Horizon rollups');
		expect(report.goalsCsv).toContain('Goal,Path,Horizon,Quarter,Owner');
		expect(report.blockersCsv).toContain('Goal,GoalPath,Horizon,Kind,Blocker,Owner,Reason');
	});

	it('escapes commas and quotes properly in RFC-4180 CSV', () => {
		const report = buildGoalRoadmap({
			notes: [
				makeGoal('Launch "Alpha", v1', { progress: 50, owner: 'Smith, Elena' }),
			],
			isPro: true,
			referenceDate: '2026-12-03',
		});
		expect(report.goalsCsv).toContain('"Launch ""Alpha"", v1"');
		expect(report.goalsCsv).toContain('"Smith, Elena"');
	});

	it('ignores non-goal notes cleanly', () => {
		const report = buildGoalRoadmap({
			notes: [
				{ path: 'Notes/Meeting.md', title: 'Meeting', properties: { type: 'meeting' }, tags: ['notes'] },
			],
			referenceDate: '2026-12-03',
		});
		expect(report.goalCount).toBe(0);
		expect(report.averageCompletionPercent).toBe(0);
	});

	it('resolves wikilink aliases and section anchors in depends_on and preserves non-metadata parentheses', () => {
		const report = buildGoalRoadmap({
			notes: [
				makeGoal('Core API', {
					progress: 100,
					target_date: new Date('2026-12-15T00:00:00Z'),
				}),
				makeGoal(
					'Mobile App',
					{
						depends_on: ['[[Goals/Core-API#Milestones|Core API]]'],
					},
					'- [x] Ship beta (iOS and Android)\n- [ ] GA release (weight: 2, due: 2026-12-20)',
				),
			],
			referenceDate: '2026-12-03',
		});

		const core = report.goals.find((g) => g.title === 'Core API');
		expect(core?.targetDate).toBe('2026-12-15');

		const mobile = report.goals.find((g) => g.title === 'Mobile App');
		expect(mobile?.blockerCount).toBe(0);
		expect(mobile?.milestones[0]?.title).toBe('Ship beta (iOS and Android)');
		expect(mobile?.milestones[1]?.title).toBe('GA release');
	});
});
