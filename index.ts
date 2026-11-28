import { getAgentDir, type ExtensionAPI } from "@earendil-works/pi-coding-agent";
import { loadRulesDir } from "./src/config.ts";
import { showMenu, visible } from "./src/menu.ts";
import { rulesFor } from "./src/rules.ts";

const SECTION = "model_rules";
// Error messages can quote user-chosen paths; keep terminal controls out of notifications.
const message = (error: unknown) => visible(`pi-model-rules: ${error instanceof Error ? error.message : String(error)}`).replaceAll("\n", " ");

export default function (pi: ExtensionAPI) {
	let reported: string | undefined;
	// Rule files are read on every run, so edits and model switches apply without /reload.
	pi.on("before_agent_start", async (event, ctx) => {
		const options = event.systemPromptOptions;
		let rules: string[] = [];
		try {
			if (ctx.model) {
				// Only the unconfigured default folder may be absent; a missing custom folder is a mistake.
				const { dir, custom } = await loadRulesDir(getAgentDir());
				rules = (await rulesFor(dir, ctx.model, !custom)).rules;
			}
			reported = undefined;
		} catch (error) {
			const warning = `${message(error)} — model rules not applied`;
			if (warning !== reported) {
				if (ctx.hasUI) ctx.ui.notify(warning, "warning");
				else console.error(warning);
			}
			reported = warning;
		}
		// Options are rebuilt for every run, so nothing from the previous model needs removing.
		if (!rules.length) return;
		// Pi's <rules> section exists only in its default prompt; a custom prompt gets a section of its own.
		if (options.customPrompt) options.sections[SECTION] = rules.map((rule) => `- ${rule}`).join("\n");
		else options.promptGuidelines.push(...rules);
	});

	pi.registerCommand("pi-model-rules", {
		description: "Show per-model rule files and set the rules folder",
		handler: async (_args, ctx) => {
			if (!ctx.hasUI) return;
			try {
				await showMenu(ctx, getAgentDir());
			} catch (error) {
				ctx.ui.notify(message(error), "error");
			}
		},
	});
}
