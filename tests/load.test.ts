import assert from "node:assert/strict";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { test } from "node:test";

const root = fileURLToPath(new URL("../", import.meta.url));

async function setup(t: { after(fn: () => void): void }) {
	const home = mkdtempSync(join(tmpdir(), "pi-model-rules-load-"));
	const previous = process.env.PI_CODING_AGENT_DIR;
	process.env.PI_CODING_AGENT_DIR = home;
	t.after(() => {
		if (previous === undefined) delete process.env.PI_CODING_AGENT_DIR;
		else process.env.PI_CODING_AGENT_DIR = previous;
		rmSync(home, { recursive: true, force: true });
	});
	mkdirSync(join(home, "model-rules"));
	writeFileSync(join(home, "model-rules", "claude-*.md"), "- Be terse.\n");

	const { loadExtensions } = await import(new URL("./core/extensions/loader.js", import.meta.resolve("@earendil-works/pi-coding-agent")).href);
	const manifest = JSON.parse(readFileSync(join(root, "package.json"), "utf8"));
	const result = await loadExtensions(manifest.pi.extensions.map((path: string) => join(root, path)), home);
	assert.deepEqual(result.errors, []);
	assert.equal(result.extensions.length, 1);
	const extension = result.extensions[0];
	assert.equal(extension.tools.size, 0);
	assert.deepEqual([...extension.commands.keys()], ["pi-model-rules"]);

	return { home, extension, start: extension.handlers.get("before_agent_start")[0] };
}

test("manifest loads through Pi and model rules follow the active model", async (t) => {
	const { home, extension, start } = await setup(t);
	const warnings: string[] = [];
	// Pi hands every run fresh options; rules join <rules>, or a section of their own under a custom prompt.
	const run = async (id: string, customPrompt?: string) => {
		const options = { customPrompt, promptGuidelines: ["kept"], sections: { other: "kept" } };
		await start({ systemPromptOptions: options },
			{ model: { provider: "test", id }, hasUI: true, ui: { notify: (text: string) => warnings.push(text) } });
		return { promptGuidelines: options.promptGuidelines, sections: options.sections };
	};
	const none = { promptGuidelines: ["kept"], sections: { other: "kept" } };
	assert.deepEqual(await run("claude-fable-5-2"), { promptGuidelines: ["kept", "Be terse."], sections: { other: "kept" } });
	assert.deepEqual(await run("claude-fable-5-2", "custom"),
		{ promptGuidelines: ["kept"], sections: { other: "kept", model_rules: "- Be terse." } });
	assert.deepEqual(await run("gpt-5"), none);

	writeFileSync(join(home, "pi-model-rules.json"), "not json");
	await run("claude-fable-5-2");
	assert.deepEqual(await run("claude-fable-5-2"), none);
	assert.equal(warnings.length, 1);
	assert.match(warnings[0], /Invalid config.*model rules not applied/);

	// The menu still offers the folder row, so a blank value resets the broken setting.
	const titles: string[] = [];
	const picks = [(options: string[]) => options[0], () => undefined];
	await extension.commands.get("pi-model-rules").handler("", {
		hasUI: true, model: { provider: "test", id: "claude-fable-5-2" }, modelRegistry: { getAvailable: () => [] },
		ui: {
			select: async (title: string, options: string[]) => { titles.push(title); return picks.shift()!(options); },
			input: async () => "",
			notify: (text: string) => assert.fail(text),
		},
	});
	assert.match(titles[0], /Rules not applied: Invalid config/);
	assert.match(titles[1], /1 rule file active/);
	assert.equal(existsSync(join(home, "pi-model-rules.json")), false);

	writeFileSync(join(home, "pi-model-rules.json"), JSON.stringify({ rulesDir: join(home, "moved") }));
	assert.deepEqual(await run("claude-fable-5-2"), none);
	assert.match(warnings[1], /ENOENT.*model rules not applied/);

	// Repairing one invalid folder must not reset the other custom path.
	const rulesDir = join(home, "custom-rules");
	const agentsDir = join(home, "custom-agents");
	mkdirSync(rulesDir);
	mkdirSync(agentsDir);
	const config = join(home, "pi-model-rules.json");
	writeFileSync(config, JSON.stringify({ rulesDir, agentsDir: "relative" }));
	await run("claude-fable-5-2");
	assert.match(warnings[2], /model rules not applied.*global AGENTS.md unchanged/);
	let repaired = false;
	await extension.commands.get("pi-model-rules").handler("", {
		hasUI: true, modelRegistry: { getAvailable: () => [] },
		ui: {
			select: async (title: string, options: string[]) => {
				if (repaired) return undefined;
				assert.match(title, /Replacement not applied/);
				assert.ok(options.includes(`Rules folder: ${rulesDir}`));
				return options.find(row => row.startsWith("Agents folder:"));
			},
			input: async () => { repaired = true; return agentsDir; },
			notify: (text: string) => assert.fail(text),
		},
	});
	assert.deepEqual(JSON.parse(readFileSync(config, "utf8")), { rulesDir, agentsDir });
});

test("only the loaded global AGENTS.md is replaced, and switching models or a bad replacement restores it", async (t) => {
	const { home, extension, start } = await setup(t);
	const folder = join(home, "model-agents");
	mkdirSync(folder);
	writeFileSync(join(folder, "claude-*.md"), "Family instructions");
	const exact = join(folder, "test__claude-fable.md");
	const markdown = "# Style\n\nUse short sentences.\n";
	writeFileSync(exact, markdown);
	const global = { path: join(home, "AGENTS.md"), content: "Default" };
	const project = { path: join(home, "project", "AGENTS.md"), content: "Project" };
	const warnings: string[] = [];
	let status: string | undefined;
	const ctx = {
		mode: "tui", hasUI: true, model: { provider: "test", id: "claude-fable" },
		getSystemPrompt: () => `<project_instructions path="${global.path}">`,
		ui: {
			theme: { fg: (_color: string, text: string) => text },
			setWidget() {}, setStatus(_key: string, text: string | undefined) { status = text; },
			notify(text: string) { warnings.push(text); },
		},
	};
	const run = async (files = [global, project]) => {
		const options = { contextFiles: structuredClone(files), promptGuidelines: [] };
		await start({ systemPromptOptions: options }, ctx);
		return options;
	};
	await extension.handlers.get("session_start")[0]({}, ctx);
	assert.equal(status, "AGENTS ↻ · rules +1");
	assert.deepEqual(await run(), { contextFiles: [{ ...global, content: markdown }, project], promptGuidelines: ["Be terse."] });
	ctx.model.id = "gpt-5";
	await extension.handlers.get("model_select")[0]({}, ctx);
	assert.equal(status, undefined);
	assert.deepEqual((await run()).contextFiles, [global, project]);
	ctx.model.id = "claude-fable";
	writeFileSync(exact, "   ");
	assert.deepEqual(await run(), { contextFiles: [global, project], promptGuidelines: ["Be terse."] });
	assert.match(warnings[0], /empty.*AGENTS.md unchanged/);
	assert.equal(status, "rules +1 · ⚠ rules");
	rmSync(exact);
	assert.equal((await run()).contextFiles[0].content, "Family instructions");
	assert.deepEqual((await run([project])).contextFiles, [project]);
	assert.equal(status, "rules +1");
	await extension.handlers.get("session_shutdown")[0]({}, ctx);
	assert.equal(status, undefined);
});
