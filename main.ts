import { App, Notice, Plugin, PluginSettingTab, Setting, TFile } from 'obsidian';

// ============ Types ============
interface TodoMoverSettings {
	todoFilePath: string;
	doneFilePath: string;
	dateFormat: string;
	showRibbonIcon: boolean;
	showNotifications: boolean;
	categoryHeaderLevel: number;
}

interface ParsedTask {
	category: string | null;
	lines: string[];
}

interface ParseResult {
	completedTasks: ParsedTask[];
	remainingContent: string;
}

const DEFAULT_SETTINGS: TodoMoverSettings = {
	todoFilePath: '__TODO.md',
	doneFilePath: '__DONE.md',
	dateFormat: 'YYYY-MM-DD',
	showRibbonIcon: true,
	showNotifications: true,
	categoryHeaderLevel: 3
};

// ============ Task Parser ============
function getIndentLevel(line: string): number {
	return line.length - line.trimStart().length;
}

function parseTasks(content: string, categoryHeaderLevel: number): ParseResult {
	const lines = content.split('\n');
	const completedTasks: ParsedTask[] = [];
	const remainingLines: string[] = [];
	let currentCategory: string | null = null;

	const categoryPattern = new RegExp(`^#{${categoryHeaderLevel}}\\s+(.+)$`);
	const majorHeaderPattern = /^#{1,2}\s+/;

	let i = 0;
	while (i < lines.length) {
		const line = lines[i];

		// Category detection (### headers)
		const categoryMatch = line.match(categoryPattern);
		if (categoryMatch) {
			currentCategory = categoryMatch[1].trim();
			remainingLines.push(line);
			i++;
			continue;
		}

		// Reset category on major headers (# or ##)
		if (majorHeaderPattern.test(line) && categoryHeaderLevel > 2) {
			currentCategory = null;
			remainingLines.push(line);
			i++;
			continue;
		}

		// Check for completed top-level task
		if (line.startsWith('- [x]') && getIndentLevel(line) === 0) {
			const taskLines = [line];
			let j = i + 1;

			// Collect sub-items (indented lines)
			while (j < lines.length) {
				const nextLine = lines[j];

				// Empty line - include but check next line
				if (!nextLine.trim()) {
					// Look ahead to see if there's more indented content
					if (j + 1 < lines.length && getIndentLevel(lines[j + 1]) > 0) {
						taskLines.push(nextLine);
						j++;
						continue;
					}
					break;
				}

				// If indented, it belongs to this task
				if (getIndentLevel(nextLine) > 0) {
					taskLines.push(nextLine);
					j++;
				} else {
					break;
				}
			}

			// Remove trailing empty lines
			while (taskLines.length > 0 && !taskLines[taskLines.length - 1].trim()) {
				taskLines.pop();
			}

			completedTasks.push({
				category: currentCategory,
				lines: taskLines
			});
			i = j;
		} else {
			remainingLines.push(line);
			i++;
		}
	}

	// Ensure content ends with newline
	let remaining = remainingLines.join('\n');
	if (remaining && !remaining.endsWith('\n')) {
		remaining += '\n';
	}

	return {
		completedTasks,
		remainingContent: remaining
	};
}

function formatCompletedTasks(tasks: ParsedTask[]): string[] {
	return tasks.map(task => {
		const taskText = task.lines.join('\n');
		if (task.category) {
			// Insert category prefix after "- [x] "
			return taskText.replace('- [x] ', `- [x] [${task.category}] `);
		}
		return taskText;
	});
}

// ============ Main Plugin ============
export default class TodoMoverPlugin extends Plugin {
	settings: TodoMoverSettings;
	ribbonIconEl: HTMLElement | null = null;

	async onload() {
		await this.loadSettings();

		// Add ribbon icon (optional)
		if (this.settings.showRibbonIcon) {
			this.addRibbonIconButton();
		}

		// Add command
		this.addCommand({
			id: 'move-completed-tasks',
			name: 'Move completed tasks to DONE',
			callback: async () => {
				await this.moveDoneTasks();
			}
		});

		// Add settings tab
		this.addSettingTab(new TodoMoverSettingTab(this.app, this));
	}

	addRibbonIconButton() {
		this.ribbonIconEl = this.addRibbonIcon('check-square', 'Move completed tasks', async () => {
			await this.moveDoneTasks();
		});
	}

	async moveDoneTasks() {
		const { vault } = this.app;
		const { todoFilePath, doneFilePath, dateFormat, showNotifications } = this.settings;

		// 1. Get TODO file
		const todoFile = vault.getAbstractFileByPath(todoFilePath);
		if (!(todoFile instanceof TFile)) {
			if (showNotifications) {
				new Notice(`Error: ${todoFilePath} not found`);
			}
			return;
		}

		// 2. Read TODO content
		const todoContent = await vault.read(todoFile);

		// 3. Parse tasks
		const { completedTasks, remainingContent } = parseTasks(
			todoContent,
			this.settings.categoryHeaderLevel
		);

		if (completedTasks.length === 0) {
			if (showNotifications) {
				new Notice('No completed tasks found');
			}
			return;
		}

		// 4. Format completed tasks with category prefix
		const formattedTasks = formatCompletedTasks(completedTasks);

		// 5. Get or create DONE file
		let doneFile = vault.getAbstractFileByPath(doneFilePath);
		let doneContent = '';

		if (doneFile instanceof TFile) {
			doneContent = await vault.read(doneFile);
		}

		// 6. Build new DONE content with date header
		const today = window.moment().format(dateFormat);
		const todayHeader = `## Completed on ${today}`;
		const tasksText = formattedTasks.join('\n');

		let newDoneContent: string;
		if (doneContent.startsWith(todayHeader)) {
			// Append to today's section (after the header line)
			const headerEnd = doneContent.indexOf('\n');
			const restOfContent = headerEnd >= 0 ? doneContent.slice(headerEnd + 1) : '';
			newDoneContent = `${todayHeader}\n${tasksText}\n${restOfContent}`;
		} else {
			// Create new date section at the top
			const newSection = `${todayHeader}\n${tasksText}`;
			newDoneContent = doneContent.trim()
				? `${newSection}\n\n${doneContent.trim()}`
				: newSection;
		}

		// Ensure file ends with newline
		if (!newDoneContent.endsWith('\n')) {
			newDoneContent += '\n';
		}

		// 7. Write files
		try {
			if (doneFile instanceof TFile) {
				await vault.modify(doneFile, newDoneContent);
			} else {
				await vault.create(doneFilePath, newDoneContent);
			}

			await vault.modify(todoFile, remainingContent);

			// 8. Show notification
			if (showNotifications) {
				new Notice(`Moved ${completedTasks.length} task(s) to ${doneFilePath}`);
			}
		} catch (error) {
			if (showNotifications) {
				new Notice(`Error: Could not write to file`);
			}
			console.error('TodoMover Error:', error);
		}
	}

	async loadSettings() {
		this.settings = Object.assign({}, DEFAULT_SETTINGS, await this.loadData());
	}

	async saveSettings() {
		await this.saveData(this.settings);
	}
}

// ============ Settings Tab ============
class TodoMoverSettingTab extends PluginSettingTab {
	plugin: TodoMoverPlugin;

	constructor(app: App, plugin: TodoMoverPlugin) {
		super(app, plugin);
		this.plugin = plugin;
	}

	display(): void {
		const { containerEl } = this;
		containerEl.empty();

		containerEl.createEl('h2', { text: 'Todo Mover Settings' });

		new Setting(containerEl)
			.setName('TODO file path')
			.setDesc('Path to the source file (relative to vault root)')
			.addText(text => text
				.setPlaceholder('__TODO.md')
				.setValue(this.plugin.settings.todoFilePath)
				.onChange(async (value) => {
					this.plugin.settings.todoFilePath = value;
					await this.plugin.saveSettings();
				}));

		new Setting(containerEl)
			.setName('DONE file path')
			.setDesc('Path to the destination file (relative to vault root)')
			.addText(text => text
				.setPlaceholder('__DONE.md')
				.setValue(this.plugin.settings.doneFilePath)
				.onChange(async (value) => {
					this.plugin.settings.doneFilePath = value;
					await this.plugin.saveSettings();
				}));

		new Setting(containerEl)
			.setName('Date format')
			.setDesc('Format for completion date headers (moment.js format)')
			.addText(text => text
				.setPlaceholder('YYYY-MM-DD')
				.setValue(this.plugin.settings.dateFormat)
				.onChange(async (value) => {
					this.plugin.settings.dateFormat = value;
					await this.plugin.saveSettings();
				}));

		new Setting(containerEl)
			.setName('Category header level')
			.setDesc('Which heading level defines categories (e.g., 3 for ###)')
			.addSlider(slider => slider
				.setLimits(1, 6, 1)
				.setValue(this.plugin.settings.categoryHeaderLevel)
				.setDynamicTooltip()
				.onChange(async (value) => {
					this.plugin.settings.categoryHeaderLevel = value;
					await this.plugin.saveSettings();
				}));

		new Setting(containerEl)
			.setName('Show ribbon icon')
			.setDesc('Show checkmark icon in the left sidebar')
			.addToggle(toggle => toggle
				.setValue(this.plugin.settings.showRibbonIcon)
				.onChange(async (value) => {
					this.plugin.settings.showRibbonIcon = value;
					await this.plugin.saveSettings();
					// Reload plugin to apply ribbon change
					if (value && !this.plugin.ribbonIconEl) {
						this.plugin.addRibbonIconButton();
					} else if (!value && this.plugin.ribbonIconEl) {
						this.plugin.ribbonIconEl.remove();
						this.plugin.ribbonIconEl = null;
					}
				}));

		new Setting(containerEl)
			.setName('Show notifications')
			.setDesc('Display success/error messages')
			.addToggle(toggle => toggle
				.setValue(this.plugin.settings.showNotifications)
				.onChange(async (value) => {
					this.plugin.settings.showNotifications = value;
					await this.plugin.saveSettings();
				}));
	}
}
