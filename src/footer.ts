import { FooterComponent, type ExtensionContext } from "@earendil-works/pi-coding-agent";
import { Container, Editor, stripTerminalSequences, visibleWidth, type Component } from "@earendil-works/pi-tui";
import type { Profile } from "./profile.ts";

const KEY = "pi-model-rules";

function status(ctx: ExtensionContext, profile: Profile): string | undefined {
	const { theme } = ctx.ui;
	const parts = [];
	if (profile.replacement) parts.push(theme.fg("warning", "AGENTS ↻"));
	const count = profile.bullets.length;
	if (count) parts.push(theme.fg("muted", `rules +${count}`));
	if (profile.rulesError || profile.agentsError) parts.push(theme.fg("error", "⚠ rules"));
	return parts.join(theme.fg("muted", " · ")) || undefined;
}

// A busy footer may truncate the status after the first label.
function hit(row: string, text: string, x: number) {
	const line = stripTerminalSequences(row);
	const label = stripTerminalSequences(text);
	let index = line.indexOf(label);
	let end = visibleWidth(line);
	if (index < 0 && line.endsWith("...")) {
		index = line.lastIndexOf(label.split(" ")[0]);
		if (index < 0 || !label.startsWith(line.slice(index, -3))) return false;
		end -= 3;
	}
	if (index < 0) return false;
	const start = visibleWidth(line.slice(0, index));
	return x >= start && x < Math.min(end, start + visibleWidth(label));
}

// setStatus has no mouse callback. Keep Pi's native footer and attach only a
// click handler, falling back to the slash command on other footer layouts.
export function attachFooter(ctx: ExtensionContext, open: () => void) {
	let text: string | undefined;
	let detach: (() => void) | undefined;
	ctx.ui.setWidget(KEY, (tui) => {
		const footer: Component | undefined = tui.children
			.flatMap(child => child instanceof Container ? child.children : [])
			.find(child => child instanceof FooterComponent);
		if (footer && !footer.handleMouse) {
			const click: NonNullable<Component["handleMouse"]> = (event) => {
				if (!text || event.type !== "click" || event.button !== "left" || event.ctrl || event.alt || event.shift) return;
				// Don't replace a dialog that already owns keyboard focus.
				if (!("getFocusedComponent" in tui) || typeof tui.getFocusedComponent !== "function") return;
				if (!(tui.getFocusedComponent() instanceof Editor)) return;
				// Read the actual rendered row: other statuses, truncation and the session ID can move it.
				const lines = footer.render(event.width);
				if (event.y !== lines.length - 1 || !hit(lines[event.y], text, event.x)) return;
				open();
				return { handled: true };
			};
			footer.handleMouse = click;
			detach = () => { if (footer.handleMouse === click) delete footer.handleMouse; };
		}
		return { render: () => [], invalidate() {} };
	});
	ctx.ui.setWidget(KEY, undefined);
	return {
		update(profile: Profile) {
			text = status(ctx, profile);
			ctx.ui.setStatus(KEY, text);
		},
		dispose() {
			detach?.();
			ctx.ui.setStatus(KEY, undefined);
		},
	};
}
