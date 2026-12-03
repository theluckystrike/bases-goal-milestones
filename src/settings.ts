import { PluginSettingTab, type App, type Setting, type SettingDefinitionItem } from 'obsidian';
import { helloSettingItems } from './hello/settings';
import {
	proNoticeKind,
	renderProValueCard,
	sponsorsSettingItemsWithWhatPro,
} from './license/github-obsidian';
import type BasesGoalMilestonesPlugin from './main';
import { PLUGIN_ID, PRO_UI } from './pro';

export interface BasesGoalMilestonesSettings {
	scopeFolder: string;
	scopeTag: string;
	defaultHorizon: string;
	exportFolder: string;
}

export const DEFAULT_SETTINGS: BasesGoalMilestonesSettings = {
	scopeFolder: '',
	scopeTag: '',
	defaultHorizon: '',
	exportFolder: 'Goal-Reviews',
};

export function normalizeSettings(
	raw: Partial<BasesGoalMilestonesSettings> | null | undefined,
): BasesGoalMilestonesSettings {
	return {
		scopeFolder: typeof raw?.scopeFolder === 'string' ? raw.scopeFolder.trim() : '',
		scopeTag: typeof raw?.scopeTag === 'string' ? raw.scopeTag.trim().replace(/^#/, '') : '',
		defaultHorizon: typeof raw?.defaultHorizon === 'string' ? raw.defaultHorizon.trim() : '',
		exportFolder:
			typeof raw?.exportFolder === 'string' && raw.exportFolder.trim()
				? raw.exportFolder.trim()
				: DEFAULT_SETTINGS.exportFolder,
	};
}

export class BasesGoalMilestonesSettingTab extends PluginSettingTab {
	private plugin: BasesGoalMilestonesPlugin;

	constructor(app: App, plugin: BasesGoalMilestonesPlugin) {
		super(app, plugin);
		this.plugin = plugin;
	}

	getSettingDefinitions(): SettingDefinitionItem[] {
		return [
			...(this.plugin.hello ? helloSettingItems(this.plugin.hello) : []),
			{
				name: 'Roadmap defaults',
				items: [
					{
						name: 'Scope folder',
						desc: 'Optional folder path to scan when no .base snippet is supplied.',
						control: { type: 'text', key: 'scopeFolder', placeholder: 'Goals' },
					},
					{
						name: 'Scope tag',
						desc: 'Optional tag filter without the leading hash.',
						control: { type: 'text', key: 'scopeTag', placeholder: 'goal' },
					},
					{
						name: 'Default horizon',
						desc: 'Optional quarter or annual horizon to filter by default.',
						control: { type: 'text', key: 'defaultHorizon', placeholder: 'Q4 2026' },
					},
					{
						name: 'Export folder',
						desc: 'Vault folder where Pro writes review Markdown and RFC-4180 CSV reports.',
						control: { type: 'text', key: 'exportFolder', placeholder: 'Goal-Reviews' },
					},
				],
			},
			{
				name: 'Pro catalog value',
				visible: () => !this.plugin.pro || proNoticeKind(this.plugin.pro) === 'pitch',
				render: (setting: Setting) => {
					setting.settingEl.empty();
					renderProValueCard(setting.settingEl, {
						pluginId: PLUGIN_ID,
						surface: 'settings',
						detail: PRO_UI.proSummary,
					});
				},
			},
			...(this.plugin.pro
				? sponsorsSettingItemsWithWhatPro(this.plugin.pro, PRO_UI, () => this.plugin.openWhatPro())
				: []),
		];
	}

	getControlValue(key: string): unknown {
		return (this.plugin.settings as unknown as Record<string, unknown>)[key];
	}

	async setControlValue(key: string, value: unknown): Promise<void> {
		const next: Record<string, unknown> = { ...this.plugin.settings, [key]: value };
		this.plugin.settings = normalizeSettings(next);
		await this.plugin.saveSettings();
	}
}
