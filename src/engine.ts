export type RingState = 'complete' | 'on-track' | 'at-risk' | 'blocked';
export type BlockerKind = 'dependency' | 'inline' | 'cycle';

export interface GoalSourceNote {
	path: string;
	title: string;
	folder?: string;
	tags?: string[];
	properties: Record<string, unknown>;
	body?: string;
}

export interface GoalMilestone {
	id: string;
	title: string;
	completed: boolean;
	weight: number;
	dueDate: string;
	blockedBy: string;
}

export interface DependencyBlocker {
	id: string;
	goalId: string;
	goalTitle: string;
	goalPath: string;
	horizon: string;
	kind: BlockerKind;
	blockerTitle: string;
	reason: string;
	owner: string;
}

export interface GoalRecord {
	id: string;
	title: string;
	path: string;
	horizon: string;
	quarter: string;
	owner: string;
	targetDate: string;
	dependsOn: string[];
	milestones: GoalMilestone[];
	completedMilestones: number;
	totalMilestones: number;
	completionPercent: number;
	ringCircumference: number;
	ringDashOffset: number;
	ringState: RingState;
	blockerCount: number;
	blockers: DependencyBlocker[];
	overdueMilestones: number;
}

export interface HorizonRollup {
	horizon: string;
	goalCount: number;
	completedGoals: number;
	blockedGoals: number;
	averageCompletionPercent: number;
	totalMilestones: number;
	completedMilestones: number;
}

export interface BaseRoadmapConfig {
	viewName: string;
	folder: string;
	tag: string;
	quarter: string;
	horizon: string;
	owner: string;
}

export interface GoalRoadmapInput {
	notes: GoalSourceNote[];
	baseYaml?: string;
	scopeFolder?: string;
	scopeTag?: string;
	quarterFilter?: string;
	horizonFilter?: string;
	referenceDate?: string;
	isPro?: boolean;
}

export interface GoalRoadmapReport {
	viewName: string;
	isPro: boolean;
	truncated: boolean;
	truncatedReason: string;
	totalGoalsScanned: number;
	goalCount: number;
	completeCount: number;
	onTrackCount: number;
	atRiskCount: number;
	blockedCount: number;
	averageCompletionPercent: number;
	totalMilestones: number;
	completedMilestones: number;
	totalBlockerCount: number;
	availableHorizons: string[];
	goals: GoalRecord[];
	horizons: HorizonRollup[];
	blockers: DependencyBlocker[];
	summaryMarkdown: string;
	reviewMarkdown: string;
	goalsCsv: string;
	blockersCsv: string;
}

export const FREE_MAX_GOALS = 6;
export const PRO_MAX_GOALS = 150;
const RING_RADIUS = 24;
export const RING_CIRCUMFERENCE = round2(2 * Math.PI * RING_RADIUS);

function round2(n: number): number {
	return Math.round(n * 100) / 100;
}

function clamp(n: number, min: number, max: number): number {
	return Math.max(min, Math.min(max, n));
}

function asString(v: unknown): string {
	if (v instanceof Date && Number.isFinite(v.getTime())) {
		return v.toISOString().slice(0, 10);
	}
	if (typeof v === 'string') return v.trim();
	if (typeof v === 'number' || typeof v === 'boolean') return String(v);
	return '';
}

function asNumber(v: unknown): number | null {
	if (typeof v === 'number' && Number.isFinite(v)) return v;
	if (typeof v === 'string') {
		const cleaned = v.replace(/[,%\s]/g, '');
		if (!cleaned) return null;
		const parsed = Number(cleaned);
		if (Number.isFinite(parsed)) return parsed;
	}
	return null;
}

function cleanWikilinkTarget(raw: string): string {
	let s = raw.trim().replace(/^\[\[|\]\]$/g, '').trim();
	const pipeIdx = s.indexOf('|');
	if (pipeIdx >= 0) s = s.slice(0, pipeIdx);
	const hashIdx = s.indexOf('#');
	if (hashIdx >= 0) s = s.slice(0, hashIdx);
	return s.trim();
}

function asStringList(v: unknown): string[] {
	if (Array.isArray(v)) {
		return v
			.map((item) => cleanWikilinkTarget(asString(item)))
			.filter(Boolean);
	}
	const single = asString(v);
	if (!single) return [];
	return single
		.split(',')
		.map((part) => cleanWikilinkTarget(part))
		.filter(Boolean);
}

function normalizeTag(tag: string): string {
	return tag.trim().replace(/^#/, '').toLowerCase();
}

function csvCell(value: string | number | boolean): string {
	const text = String(value);
	if (/[",\r\n]/.test(text)) {
		return `"${text.replace(/"/g, '""')}"`;
	}
	return text;
}

export function parseBaseRoadmapConfig(baseYaml?: string): BaseRoadmapConfig {
	const cfg: BaseRoadmapConfig = {
		viewName: 'Goal and Milestone Roadmap',
		folder: '',
		tag: '',
		quarter: '',
		horizon: '',
		owner: '',
	};
	if (!baseYaml || !baseYaml.trim()) return cfg;

	const nameMatch = baseYaml.match(/^\s*name\s*:\s*["']?([^"'\r\n]+)["']?/m);
	if (nameMatch?.[1]) cfg.viewName = nameMatch[1].trim();

	const folderMatch = baseYaml.match(/file\.inFolder\(\s*["']([^"']+)["']\s*\)/);
	if (folderMatch?.[1]) cfg.folder = folderMatch[1].trim().replace(/^\/+|\/+$/g, '');

	const tagMatch = baseYaml.match(/file\.hasTag\(\s*["']([^"']+)["']\s*\)/);
	if (tagMatch?.[1]) cfg.tag = normalizeTag(tagMatch[1]);

	const quarterMatch = baseYaml.match(/\bquarter\s*==\s*["']([^"']+)["']/);
	if (quarterMatch?.[1]) cfg.quarter = quarterMatch[1].trim();

	const horizonMatch = baseYaml.match(/\bhorizon\s*==\s*["']([^"']+)["']/);
	if (horizonMatch?.[1]) cfg.horizon = horizonMatch[1].trim();

	const ownerMatch = baseYaml.match(/\bowner\s*==\s*["']([^"']+)["']/);
	if (ownerMatch?.[1]) cfg.owner = ownerMatch[1].trim();

	return cfg;
}

export function extractGoalMilestones(note: GoalSourceNote): GoalMilestone[] {
	const milestones: GoalMilestone[] = [];
	const fmMilestones = note.properties.milestones;
	if (Array.isArray(fmMilestones)) {
		fmMilestones.forEach((raw, idx) => {
			if (typeof raw === 'string' && raw.trim()) {
				milestones.push({
					id: `${note.path}#fm-${idx + 1}`,
					title: raw.trim(),
					completed: false,
					weight: 1,
					dueDate: '',
					blockedBy: '',
				});
			} else if (raw && typeof raw === 'object') {
				const rec = raw as Record<string, unknown>;
				const title = asString(rec.title ?? rec.name);
				if (!title) return;
				const status = asString(rec.status).toLowerCase();
				const completed =
					rec.completed === true ||
					rec.done === true ||
					status === 'done' ||
					status === 'complete' ||
					status === 'completed';
				const weight = Math.max(0.1, asNumber(rec.weight) ?? 1);
				milestones.push({
					id: `${note.path}#fm-${idx + 1}`,
					title,
					completed,
					weight: round2(weight),
					dueDate: asString(rec.due_date ?? rec.due ?? rec.dueDate),
					blockedBy: asString(rec.blocked_by ?? rec.blockedBy),
				});
			}
		});
	}

	const body = note.body ?? '';
	if (body.trim()) {
		const lines = body.split(/\r?\n/);
		lines.forEach((line, idx) => {
			const match = line.match(/^\s*[-*]\s*\[([ xX])\]\s*(?:Milestone\s*:\s*)?(.+)$/);
			if (!match) return;
			const completed = (match[1] ?? '').toLowerCase() === 'x';
			let rawText = (match[2] ?? '').trim();
			let dueDate = '';
			let weight = 1;
			let blockedBy = '';

			const parenMatch = rawText.match(/\(([^)]+)\)\s*$/);
			const meta = parenMatch?.[1];
			if (parenMatch && meta) {
				let matchedMeta = false;
				const dueM = meta.match(/due(?:_date)?\s*:\s*([^,]+)/i);
				if (dueM?.[1]) {
					dueDate = dueM[1].trim();
					matchedMeta = true;
				}
				const weightM = meta.match(/weight\s*:\s*([0-9.]+)/i);
				if (weightM?.[1]) {
					const parsed = Number(weightM[1]);
					if (Number.isFinite(parsed) && parsed > 0) weight = parsed;
					matchedMeta = true;
				}
				const blockM = meta.match(/blocked_by\s*:\s*([^,]+)/i);
				if (blockM?.[1]) {
					blockedBy = blockM[1].trim();
					matchedMeta = true;
				}
				if (matchedMeta) {
					rawText = rawText.slice(0, parenMatch.index).trim();
				}
			}

			if (!rawText) return;
			milestones.push({
				id: `${note.path}#line-${idx + 1}`,
				title: rawText,
				completed,
				weight: round2(weight),
				dueDate,
				blockedBy,
			});
		});
	}

	return milestones;
}

export function computeCompletionRing(params: {
	milestones: GoalMilestone[];
	fallbackProgress?: number | null;
	blockerCount: number;
	overdueMilestones: number;
}): {
	completionPercent: number;
	completedMilestones: number;
	totalMilestones: number;
	ringCircumference: number;
	ringDashOffset: number;
	ringState: RingState;
} {
	const totalMilestones = params.milestones.length;
	const completedMilestones = params.milestones.filter((m) => m.completed).length;

	let completionPercent = 0;
	if (totalMilestones > 0) {
		const totalWeight = params.milestones.reduce((acc, m) => acc + m.weight, 0);
		const doneWeight = params.milestones
			.filter((m) => m.completed)
			.reduce((acc, m) => acc + m.weight, 0);
		completionPercent = totalWeight > 0 ? round2((doneWeight / totalWeight) * 100) : 0;
	} else if (params.fallbackProgress !== null && params.fallbackProgress !== undefined) {
		completionPercent = round2(clamp(params.fallbackProgress, 0, 100));
	}

	const ringDashOffset = round2(RING_CIRCUMFERENCE * (1 - completionPercent / 100));

	let ringState: RingState = 'on-track';
	if (completionPercent >= 100) {
		ringState = 'complete';
	} else if (params.blockerCount > 0) {
		ringState = 'blocked';
	} else if (params.overdueMilestones > 0 || completionPercent < 40) {
		ringState = 'at-risk';
	}

	return {
		completionPercent,
		completedMilestones,
		totalMilestones,
		ringCircumference: RING_CIRCUMFERENCE,
		ringDashOffset,
		ringState,
	};
}

function isGoalNote(note: GoalSourceNote): boolean {
	const type = asString(note.properties.type).toLowerCase();
	if (type === 'goal' || type === 'roadmap' || type === 'objective') return true;
	const tags = (note.tags ?? []).map(normalizeTag);
	if (tags.includes('goal') || tags.includes('roadmap')) return true;
	return (
		note.properties.milestones !== undefined ||
		note.properties.quarter !== undefined ||
		note.properties.horizon !== undefined
	);
}

function matchesScope(
	note: GoalSourceNote,
	folder: string,
	tag: string,
	quarter: string,
	horizon: string,
	owner: string,
): boolean {
	if (!isGoalNote(note)) return false;

	if (folder) {
		const noteFolder = (
			note.folder ??
			(note.path.includes('/') ? note.path.slice(0, note.path.lastIndexOf('/')) : '')
		).replace(/^\/+|\/+$/g, '');
		if (noteFolder !== folder && !noteFolder.startsWith(`${folder}/`)) return false;
	}

	if (tag) {
		const normalizedTag = normalizeTag(tag);
		const noteTags = (note.tags ?? []).map(normalizeTag);
		if (!noteTags.includes(normalizedTag)) return false;
	}

	if (quarter) {
		const noteQuarter = asString(note.properties.quarter);
		if (noteQuarter.toLowerCase() !== quarter.toLowerCase()) return false;
	}

	if (horizon) {
		const noteHorizon = asString(note.properties.horizon || note.properties.quarter || 'Unassigned');
		if (noteHorizon.toLowerCase() !== horizon.toLowerCase()) return false;
	}

	if (owner) {
		const noteOwner = asString(note.properties.owner);
		if (noteOwner.toLowerCase() !== owner.toLowerCase()) return false;
	}

	return true;
}

function isPastDate(dateStr: string, referenceDate: string): boolean {
	if (!/^\d{4}-\d{2}-\d{2}$/.test(dateStr)) return false;
	return dateStr < referenceDate;
}

export function buildGoalRoadmap(input: GoalRoadmapInput): GoalRoadmapReport {
	const isProUser = Boolean(input.isPro);
	const baseCfg = parseBaseRoadmapConfig(input.baseYaml);
	const folder = baseCfg.folder || (input.scopeFolder ?? '').trim().replace(/^\/+|\/+$/g, '');
	const tag = baseCfg.tag || normalizeTag(input.scopeTag ?? '');
	const quarter = baseCfg.quarter || (input.quarterFilter ?? '').trim();
	const horizon = baseCfg.horizon || (input.horizonFilter ?? '').trim();
	const owner = baseCfg.owner;
	const refDate =
		input.referenceDate && /^\d{4}-\d{2}-\d{2}$/.test(input.referenceDate)
			? input.referenceDate
			: new Date().toISOString().slice(0, 10);

	const matchedNotes = input.notes.filter((note) =>
		matchesScope(note, folder, tag, quarter, horizon, owner),
	);

	const totalGoalsScanned = matchedNotes.length;
	const cap = isProUser ? PRO_MAX_GOALS : FREE_MAX_GOALS;
	const truncated = totalGoalsScanned > cap;
	const truncatedReason = truncated
		? `Showing ${cap} of ${totalGoalsScanned} goals. Upgrade to Pro to track up to ${PRO_MAX_GOALS} goals.`
		: '';

	const scopedNotes = matchedNotes.slice(0, cap);

	interface DraftGoal {
		id: string;
		title: string;
		path: string;
		horizon: string;
		quarter: string;
		owner: string;
		targetDate: string;
		dependsOn: string[];
		milestones: GoalMilestone[];
		fallbackProgress: number | null;
		overdueMilestones: number;
		rawCompletion: number;
	}

	const drafts: DraftGoal[] = scopedNotes.map((note) => {
		const milestones = extractGoalMilestones(note);
		const fallbackProgress = asNumber(note.properties.progress ?? note.properties.completion);
		const overdueMilestones = milestones.filter(
			(m) => !m.completed && isPastDate(m.dueDate, refDate),
		).length;
		const prelim = computeCompletionRing({
			milestones,
			fallbackProgress,
			blockerCount: 0,
			overdueMilestones,
		});
		const q = asString(note.properties.quarter);
		const h = asString(note.properties.horizon) || q || 'Annual';
		return {
			id: note.path.toLowerCase(),
			title: note.title,
			path: note.path,
			horizon: h,
			quarter: q || h,
			owner: asString(note.properties.owner) || 'Unassigned',
			targetDate: asString(note.properties.target_date ?? note.properties.targetDate),
			dependsOn: asStringList(note.properties.depends_on ?? note.properties.dependsOn),
			milestones,
			fallbackProgress,
			overdueMilestones,
			rawCompletion: prelim.completionPercent,
		};
	});

	const byKey = new Map<string, DraftGoal>();
	for (const d of drafts) {
		byKey.set(d.title.toLowerCase(), d);
		byKey.set(d.path.toLowerCase(), d);
		const stem = d.path.replace(/\.md$/i, '').toLowerCase();
		byKey.set(stem, d);
	}

	const cycleSet = new Set<string>();
	const visitState = new Map<string, number>();
	function dfs(node: DraftGoal): void {
		visitState.set(node.id, 1);
		for (const depRef of node.dependsOn) {
			const dep = byKey.get(depRef.toLowerCase());
			if (!dep) continue;
			const st = visitState.get(dep.id) ?? 0;
			if (st === 1) {
				cycleSet.add(node.id);
				cycleSet.add(dep.id);
			} else if (st === 0) {
				dfs(dep);
			}
		}
		visitState.set(node.id, 2);
	}
	for (const d of drafts) {
		if ((visitState.get(d.id) ?? 0) === 0) dfs(d);
	}

	const allBlockers: DependencyBlocker[] = [];
	const goals: GoalRecord[] = drafts.map((d) => {
		const goalBlockers: DependencyBlocker[] = [];

		if (cycleSet.has(d.id)) {
			goalBlockers.push({
				id: `${d.path}#cycle`,
				goalId: d.id,
				goalTitle: d.title,
				goalPath: d.path,
				horizon: d.horizon,
				kind: 'cycle',
				blockerTitle: 'Circular dependency',
				reason: 'Circular dependency chain detected in depends_on links.',
				owner: d.owner,
			});
		}

		for (const depRef of d.dependsOn) {
			const dep = byKey.get(depRef.toLowerCase());
			if (!dep) {
				goalBlockers.push({
					id: `${d.path}#dep-missing-${depRef.toLowerCase()}`,
					goalId: d.id,
					goalTitle: d.title,
					goalPath: d.path,
					horizon: d.horizon,
					kind: 'dependency',
					blockerTitle: depRef,
					reason: `Upstream dependency "${depRef}" not found in roadmap scope.`,
					owner: d.owner,
				});
			} else if (dep.rawCompletion < 100 && dep.id !== d.id) {
				goalBlockers.push({
					id: `${d.path}#dep-${dep.id}`,
					goalId: d.id,
					goalTitle: d.title,
					goalPath: d.path,
					horizon: d.horizon,
					kind: 'dependency',
					blockerTitle: dep.title,
					reason: `Waiting on "${dep.title}" (${dep.rawCompletion}% complete).`,
					owner: dep.owner,
				});
			}
		}

		for (const m of d.milestones) {
			if (!m.completed && m.blockedBy) {
				goalBlockers.push({
					id: `${m.id}#inline`,
					goalId: d.id,
					goalTitle: d.title,
					goalPath: d.path,
					horizon: d.horizon,
					kind: 'inline',
					blockerTitle: m.blockedBy,
					reason: `Milestone "${m.title}" blocked by ${m.blockedBy}.`,
					owner: d.owner,
				});
			}
		}

		allBlockers.push(...goalBlockers);

		const ring = computeCompletionRing({
			milestones: d.milestones,
			fallbackProgress: d.fallbackProgress,
			blockerCount: goalBlockers.length,
			overdueMilestones: d.overdueMilestones,
		});

		return {
			id: d.id,
			title: d.title,
			path: d.path,
			horizon: d.horizon,
			quarter: d.quarter,
			owner: d.owner,
			targetDate: d.targetDate,
			dependsOn: d.dependsOn,
			milestones: d.milestones,
			completedMilestones: ring.completedMilestones,
			totalMilestones: ring.totalMilestones,
			completionPercent: ring.completionPercent,
			ringCircumference: ring.ringCircumference,
			ringDashOffset: ring.ringDashOffset,
			ringState: ring.ringState,
			blockerCount: goalBlockers.length,
			blockers: goalBlockers,
			overdueMilestones: d.overdueMilestones,
		};
	});

	const stateRank: Record<RingState, number> = {
		blocked: 0,
		'at-risk': 1,
		'on-track': 2,
		complete: 3,
	};
	goals.sort((a, b) => stateRank[a.ringState] - stateRank[b.ringState] || a.title.localeCompare(b.title));

	const horizonMap = new Map<string, GoalRecord[]>();
	for (const g of goals) {
		const list = horizonMap.get(g.horizon) ?? [];
		list.push(g);
		horizonMap.set(g.horizon, list);
	}

	const horizons: HorizonRollup[] = [...horizonMap.entries()]
		.sort(([a], [b]) => a.localeCompare(b))
		.map(([h, list]) => {
			const totalM = list.reduce((s, g) => s + g.totalMilestones, 0);
			const doneM = list.reduce((s, g) => s + g.completedMilestones, 0);
			const avg =
				list.length > 0
					? round2(list.reduce((s, g) => s + g.completionPercent, 0) / list.length)
					: 0;
			return {
				horizon: h,
				goalCount: list.length,
				completedGoals: list.filter((g) => g.ringState === 'complete').length,
				blockedGoals: list.filter((g) => g.ringState === 'blocked').length,
				averageCompletionPercent: avg,
				totalMilestones: totalM,
				completedMilestones: doneM,
			};
		});

	const goalCount = goals.length;
	const completeCount = goals.filter((g) => g.ringState === 'complete').length;
	const onTrackCount = goals.filter((g) => g.ringState === 'on-track').length;
	const atRiskCount = goals.filter((g) => g.ringState === 'at-risk').length;
	const blockedCount = goals.filter((g) => g.ringState === 'blocked').length;
	const averageCompletionPercent =
		goalCount > 0
			? round2(goals.reduce((s, g) => s + g.completionPercent, 0) / goalCount)
			: 0;
	const totalMilestones = goals.reduce((s, g) => s + g.totalMilestones, 0);
	const completedMilestones = goals.reduce((s, g) => s + g.completedMilestones, 0);
	const availableHorizons = horizons.map((h) => h.horizon);

	const summaryLines = [
		`# ${baseCfg.viewName}`,
		'',
		`Goals: ${goalCount} | Complete: ${completeCount} | On track: ${onTrackCount} | At risk: ${atRiskCount} | Blocked: ${blockedCount}`,
		`Average completion: ${averageCompletionPercent}% | Milestones: ${completedMilestones}/${totalMilestones} | Blockers: ${allBlockers.length}`,
		'',
		'| Goal | Horizon | Owner | Completion | State | Blockers |',
		'| --- | --- | --- | --- | --- | --- |',
		...goals.map(
			(g) =>
				`| ${g.title} | ${g.horizon} | ${g.owner} | ${g.completionPercent}% | ${g.ringState} | ${g.blockerCount} |`,
		),
	];
	const summaryMarkdown = summaryLines.join('\n');

	let reviewMarkdown = '';
	let goalsCsv = '';
	let blockersCsv = '';

	if (isProUser) {
		const reviewLines = [
			`# ${baseCfg.viewName} Review`,
			'',
			'## Horizon rollups',
			'',
			'| Horizon | Goals | Completed | Blocked | Avg completion | Milestones |',
			'| --- | --- | --- | --- | --- | --- |',
			...horizons.map(
				(h) =>
					`| ${h.horizon} | ${h.goalCount} | ${h.completedGoals} | ${h.blockedGoals} | ${h.averageCompletionPercent}% | ${h.completedMilestones}/${h.totalMilestones} |`,
			),
			'',
			'## Goal roadmap',
			'',
			'| Goal | Horizon | Owner | Target date | Completion | State | Blockers |',
			'| --- | --- | --- | --- | --- | --- | --- |',
			...goals.map(
				(g) =>
					`| ${g.title} | ${g.horizon} | ${g.owner} | ${g.targetDate || 'TBD'} | ${g.completionPercent}% | ${g.ringState} | ${g.blockerCount} |`,
			),
			'',
			'## Dependency blockers',
			'',
			...(allBlockers.length > 0
				? [
						'| Goal | Kind | Blocker | Owner | Reason |',
						'| --- | --- | --- | --- | --- |',
						...allBlockers.map(
							(b) => `| ${b.goalTitle} | ${b.kind} | ${b.blockerTitle} | ${b.owner} | ${b.reason} |`,
						),
					]
				: ['No active dependency blockers.']),
		];
		reviewMarkdown = reviewLines.join('\n');

		goalsCsv = [
			'Goal,Path,Horizon,Quarter,Owner,TargetDate,CompletionPercent,CompletedMilestones,TotalMilestones,RingState,BlockerCount',
			...goals.map((g) =>
				[
					csvCell(g.title),
					csvCell(g.path),
					csvCell(g.horizon),
					csvCell(g.quarter),
					csvCell(g.owner),
					csvCell(g.targetDate),
					csvCell(g.completionPercent),
					csvCell(g.completedMilestones),
					csvCell(g.totalMilestones),
					csvCell(g.ringState),
					csvCell(g.blockerCount),
				].join(','),
			),
		].join('\r\n');

		blockersCsv = [
			'Goal,GoalPath,Horizon,Kind,Blocker,Owner,Reason',
			...allBlockers.map((b) =>
				[
					csvCell(b.goalTitle),
					csvCell(b.goalPath),
					csvCell(b.horizon),
					csvCell(b.kind),
					csvCell(b.blockerTitle),
					csvCell(b.owner),
					csvCell(b.reason),
				].join(','),
			),
		].join('\r\n');
	}

	return {
		viewName: baseCfg.viewName,
		isPro: isProUser,
		truncated,
		truncatedReason,
		totalGoalsScanned,
		goalCount,
		completeCount,
		onTrackCount,
		atRiskCount,
		blockedCount,
		averageCompletionPercent,
		totalMilestones,
		completedMilestones,
		totalBlockerCount: allBlockers.length,
		availableHorizons,
		goals,
		horizons,
		blockers: allBlockers,
		summaryMarkdown,
		reviewMarkdown,
		goalsCsv,
		blockersCsv,
	};
}
