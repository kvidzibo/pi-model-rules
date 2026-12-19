import { resolve } from "node:path";
import { getAgentDir, type ExtensionAPI, type ExtensionContext } from "@earendil-works/pi-coding-agent";
import { attachFooter } from "./src/footer.ts";
import { showMenu, visible } from "./src/menu.ts";
import { loadProfile, reason } from "./src/profile.ts";
import type { ModelRef } from "./src/rules.ts";

export default function (pi: ExtensionAPI) {
	const agentDir = getAgentDir();
	const globalPath = resolve(agentDir, "AGENTS.md");
	let globalLoaded = false;
	let reported: string | undefined;
	let footer: ReturnType<typeof attachFooter> | undefined;
	let opening = false;
	let revision = 0;

	// Offer a resolver synchronously, not prompt content on the shared bus. Previews
	// re-read the files without changing the footer or consuming run warnings.
	pi.events.on("pi-model-rules:preview:v1", (provide) => {
		if (typeof provide !== "function") return;
		provide(async (model: ModelRef, hasGlobal: boolean) => {
			const { bullets, replacement } = await loadProfile(agentDir, model, hasGlobal);
			return { bullets, replacement };
		});
	});

	async function refresh(ctx: ExtensionContext) {
		const current = ++revision;
		const profile = await loadProfile(agentDir, ctx.model, globalLoaded);
		if (current === revision) footer?.update(profile);
		return profile;
	}

	async function open(ctx: ExtensionContext) {
		if (!ctx.hasUI || opening) return;
		opening = true;
		try {
			await showMenu(ctx, agentDir, () => refresh(ctx));
		} catch (error) {
			ctx.ui.notify(visible(reason(error)), "error");
		} finally {
			opening = false;
		}
	}

	pi.on("session_start", async (_event, ctx) => {
		if (!ctx.hasUI) return;
		// Event contexts only expose the rendered prompt. Preview availability
		// until the first run supplies the authoritative structured file list.
		globalLoaded = ctx.getSystemPrompt().includes(`<project_instructions path="${globalPath}">`);
		if (ctx.mode !== "tui") return;
		footer = attachFooter(ctx, () => void open(ctx));
		await refresh(ctx);
	});
	pi.on("model_select", async (_event, ctx) => {
		if (footer) await refresh(ctx);
	});
	pi.on("session_shutdown", () => {
		revision++;
		footer?.dispose();
		footer = undefined;
	});

	pi.on("before_agent_start", async (event, ctx) => {
		const options = event.systemPromptOptions;
		const global = options.contextFiles?.find(file => file.path === globalPath);
		globalLoaded = !!global;
		const profile = await refresh(ctx);
		const issues = [
			profile.rulesError && `${profile.rulesError} — model rules not applied`,
			profile.agentsError && `${profile.agentsError} — global AGENTS.md unchanged`,
		].filter(Boolean);
		const warning = issues.length ? visible(`pi-model-rules: ${issues.join("; ")}`).replaceAll("\n", " ") : undefined;
		if (warning && warning !== reported) {
			if (ctx.hasUI) ctx.ui.notify(warning, "warning");
			else console.error(warning);
		}
		reported = warning;

		// Pi provides fresh options on every run. Do not edit the file on disk or project instructions.
		if (global && profile.replacement) global.content = profile.replacement.content;
		const rules = profile.bullets;
		if (!rules.length) return;
		if (options.customPrompt) options.sections.model_rules = rules.map(rule => `- ${rule}`).join("\n");
		else options.promptGuidelines.push(...rules);
	});

	pi.registerCommand("pi-model-rules", {
		description: "Inspect model rules and global AGENTS.md replacements or change their folders",
		handler: async (_args, ctx) => open(ctx),
	});
}
