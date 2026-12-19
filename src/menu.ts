import { readFile } from "node:fs/promises";
import { join } from "node:path";
import type { ExtensionContext } from "@earendil-works/pi-coding-agent";
import { defaultFolder, resolveRulesDir, saveFolders, type Folder } from "./config.ts";
import { matches, type ModelRef, type Rule } from "./rules.ts";
import { reason, type Profile } from "./profile.ts";

const PREVIEW_LINES = 12;
const MODEL_LIMIT = 12;
const name = (model: ModelRef) => `${model.provider}/${model.id}`;
const plural = (count: number, word: string) => `${count} ${word}${count === 1 ? "" : "s"}`;

/** File names and rule text are shown in dialogs; drop terminal control characters, keep tabs and newlines. */
export const visible = (text: string) => text.replace(/[\u0000-\u0008\u000b-\u001f\u007f-\u009f]/g, "");

async function showRule(ctx: ExtensionContext, dir: string, rule: Rule, models: ModelRef[]): Promise<void> {
	const matched = models.filter((model) => matches(rule.pattern, model)).map(name);
	const lines = (await readFile(join(dir, rule.file), "utf8")).trim().split("\n");
	const more = lines.length - PREVIEW_LINES;
	await ctx.ui.select(visible([
		join(dir, rule.file),
		`Pattern: ${rule.pattern}`,
		matched.length
			? `Models: ${matched.slice(0, MODEL_LIMIT).join(", ")}${matched.length > MODEL_LIMIT ? `, +${matched.length - MODEL_LIMIT} more` : ""}`
			: "Models: none available",
		"",
		...(lines[0] ? lines.slice(0, PREVIEW_LINES) : ["(empty file)"]),
		...(more > 0 ? [`… ${plural(more, "more line")}`] : []),
	].join("\n")), ["Back"]);
}

export async function showMenu(ctx: ExtensionContext, agentDir: string, refresh: () => Promise<Profile>): Promise<void> {
	for (;;) {
		const p = await refresh();
		const current = ctx.model;
		const models = ctx.modelRegistry.getAvailable();
		const global = !p.globalLoaded ? "not loaded" : p.replacement ? `replaced by ${p.replacement.file}` : "default";
		const title = visible([
			"pi-model-rules",
			current ? `Current model: ${name(current)} — ${plural(p.active.length, "rule file")} active` : "No model selected",
			`Global AGENTS.md: ${global}`,
			...(p.rulesError ? [`Rules not applied: ${p.rulesError}`] : []),
			...(p.agentsError ? [`Replacement not applied: ${p.agentsError}`] : []),
		].join("\n"));

		const files = [
			...p.agents.map(rule => ({ label: "AGENTS", dir: p.agentsDir, rule, active: p.replacement?.file === rule.file })),
			...p.rules.map(rule => {
				const active = p.active.find(entry => entry.file === rule.file);
				return { label: active ? plural(active.rules.length, "rule") : "Rules", dir: p.rulesDir, rule, active: !!active };
			}),
		].sort((a, b) => Number(b.active) - Number(a.active));
		const rows = files.map(({ label, rule, active }) => {
			const count = models.filter(model => matches(rule.pattern, model)).length;
			return visible(`${label}: ${rule.file} — ${count ? plural(count, "model") : "no available models"}${active ? " · active" : ""}`);
		});
		const folders: [Folder, string][] = [["rulesDir", "Rules folder"], ["agentsDir", "Agents folder"]];
		for (const [key, label] of folders) {
			const path = p.folders[key] ?? (p.configError ? "(invalid setting)" : `${p[key]} (default)`);
			rows.push(visible(`${label}: ${path}`));
		}
		const choice = await ctx.ui.select(title, rows);
		if (choice === undefined) return;
		const index = rows.indexOf(choice);
		if (index < 0) return;
		try {
			if (index < files.length) {
				const { dir, rule } = files[index];
				await showRule(ctx, dir, rule, models);
				continue;
			}
			const [key, label] = folders[index - files.length];
			const fallback = defaultFolder(agentDir, key);
			const input = await ctx.ui.input(`${label} — trusted absolute path; blank resets to default`, visible(p.folders[key] ?? fallback));
			if (input === undefined) continue;
			const next = resolveRulesDir(input);
			if (input.trim() && !next) ctx.ui.notify("Use an absolute path or ~/ path.", "error");
			else await saveFolders(agentDir, { ...p.folders, [key]: next === fallback ? undefined : next });
		} catch (error) {
			ctx.ui.notify(visible(reason(error)), "error");
		}
	}
}
