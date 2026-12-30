import { evaluate } from "../src/calc.ts";

interface Item {
	id: number;
	expression: string;
	result: number;
	note: string;
	author: string;
	createdAt: string;
}

function $<T extends HTMLElement>(id: string): T {
	const element = document.getElementById(id);
	if (!element) {
		throw new Error(`Missing #${id}`);
	}
	return element as T;
}

const store = {
	get: (key: string): string => {
		try {
			return localStorage.getItem(`calc.${key}`) ?? "";
		} catch {
			return "";
		}
	},
	set: (key: string, value: string): void => {
		try {
			localStorage.setItem(`calc.${key}`, value);
		} catch {
			// Private mode: the app still works, it only forgets on close.
		}
	},
};

/* ---------- Calculator ---------- */

const numbers = new Intl.NumberFormat("es-MX", { maximumFractionDigits: 10 });
const SYMBOLS: Record<string, string> = { "*": " × ", "/": " ÷ ", "+": " + ", "-": " − " };
const LAST_NUMBER = /(^|[+\-*/])(-?)(\d*\.?\d*%?)$/;

let expression = store.get("expression");
/** True right after "=": the next digit starts a new operation. */
let done = store.get("done") === "1";

const formatNumber = (value: number): string =>
	Math.abs(value) >= 1e15 || (value !== 0 && Math.abs(value) < 1e-9)
		? value.toExponential(6)
		: numbers.format(value);

function pretty(text: string): string {
	return text
		.replaceAll(/(^|[+\-*/])-/g, "$1~")
		.replaceAll(/[+\-*/]/g, (op) => SYMBOLS[op] ?? op)
		.replaceAll("~", "−")
		.replaceAll(/\d+(?=\.|%|\s|$)/g, (digits, at: number, all: string) =>
			all[at - 1] === "." ? digits : numbers.format(BigInt(digits)),
		);
}

/** Lets the result show while an operator is still waiting for its number. */
const complete = (text: string): string => text.replace(/[+\-*/]+$/, "");

function render(): void {
	const value = evaluate(complete(expression));
	const failed = expression !== "" && value === undefined && complete(expression) !== "";
	$("expression").textContent = pretty(expression) + (done ? " =" : "");
	$("result").textContent = failed ? "No se puede calcular" : formatNumber(value ?? 0);
	$("expression").scrollLeft = $("expression").scrollWidth;
	store.set("expression", expression);
	store.set("done", done ? "1" : "");
}

/** Plain decimal text, because the calculator does not read exponents such as 1e+21. */
function plain(value: number): string {
	const text = String(value);
	return text.includes("e") ? "" : text;
}

function press(key: string): void {
	if (key === "=") {
		if (evaluate(complete(expression)) !== undefined) {
			expression = complete(expression);
			done = true;
		}
		render();
		return;
	}
	if (key === "C") {
		expression = "";
	} else if (key === "⌫") {
		expression = expression.slice(0, -1);
	} else {
		if (done) {
			const value = evaluate(expression);
			expression = /[\d.]/.test(key) || value === undefined ? "" : plain(value);
		}
		if (expression.length < 190) {
			append(key);
		}
	}
	done = false;
	render();
}

function append(key: string): void {
	const [tail = "", before = "", sign = "", number = ""] = LAST_NUMBER.exec(expression) ?? [];
	const head = expression.slice(0, expression.length - tail.length) + before;
	if (/\d/.test(key)) {
		if (!number.endsWith("%")) {
			expression = head + sign + (number === "0" ? key : number + key);
		}
	} else if (key === ".") {
		if (!number.includes(".") && !number.endsWith("%")) {
			expression = `${head}${sign}${number || "0"}.`;
		}
	} else if (key === "%") {
		if (/\d/.test(number) && !number.endsWith("%")) {
			expression += "%";
		}
	} else if (key === "±") {
		expression = head + (sign ? "" : "-") + number;
	} else if (complete(expression) !== "") {
		expression = complete(expression) + key;
	}
}

$("keys").addEventListener("click", (event) => {
	const key = (event.target as HTMLElement).closest("button")?.dataset["key"];
	if (key) {
		press(key);
	}
});

document.addEventListener("keydown", (event) => {
	if (event.key === "Escape") {
		showTip(false);
	}
	const target = event.target as HTMLElement;
	if (target.closest("input") || event.ctrlKey || event.metaKey || event.altKey) {
		return;
	}
	const aliases: Record<string, string> = { Backspace: "⌫", Delete: "C", ",": ".", Enter: "=" };
	const key = aliases[event.key] ?? event.key;
	// Enter on a focused button must press that button.
	if (event.key === "Enter" && target.closest("button, summary")) {
		return;
	}
	if (/^[\d.+\-*/%=C⌫]$/.test(key)) {
		event.preventDefault();
		press(key);
	}
});

/* ---------- Theme ---------- */

const dark = matchMedia("(prefers-color-scheme: dark)");

function renderTheme(): void {
	const chosen = store.get("theme");
	const isDark = chosen ? chosen === "dark" : dark.matches;
	document.documentElement.dataset["theme"] = isDark ? "dark" : "light";
	$("theme").textContent = isDark ? "Claro" : "Oscuro";
}

$("theme").addEventListener("click", () => {
	store.set("theme", document.documentElement.dataset["theme"] === "dark" ? "light" : "dark");
	renderTheme();
});
dark.addEventListener("change", renderTheme);

/* ---------- Tooltip ---------- */

const tip = $("tip");
let pinned = false;

function showTip(open: boolean): void {
	pinned &&= open;
	$("tip-text").hidden = !open;
	tip.setAttribute("aria-expanded", String(open));
}

tip.addEventListener("pointerenter", (event) => {
	if (event.pointerType === "mouse") {
		showTip(true);
	}
});
tip.addEventListener("pointerleave", (event) => {
	if (event.pointerType === "mouse" && !pinned) {
		showTip(false);
	}
});
tip.addEventListener("focus", () => {
	if (tip.matches(":focus-visible")) {
		showTip(true);
	}
});
tip.addEventListener("blur", () => showTip(false));
tip.addEventListener("click", () => {
	pinned = !pinned;
	showTip(pinned);
});
document.addEventListener("pointerdown", (event) => {
	if (event.target !== tip) {
		showTip(false);
	}
});

/* ---------- Shared history ---------- */

const noteInput = $<HTMLInputElement>("note");
noteInput.value = store.get("note");
noteInput.addEventListener("input", () => store.set("note", noteInput.value));

const dates = new Intl.DateTimeFormat("es-MX", { dateStyle: "medium", timeStyle: "short" });

function setStatus(text: string): void {
	$("status").textContent = text;
}

/** Returns undefined, after telling the user why, when the request did not work. */
async function api<T>(path: string, init: RequestInit = {}): Promise<T | undefined> {
	try {
		const response = await fetch(path, {
			...init,
			// Access answers an expired session with a redirect to its login page, or 401 with this header.
			redirect: "manual",
			headers: { "Content-Type": "application/json", "X-Requested-With": "XMLHttpRequest" },
		});
		if (response.type === "opaqueredirect" || response.status === 401) {
			$("login").hidden = false;
			setStatus("Tu sesión venció.");
			return undefined;
		}
		const body = (await response.json()) as T & { error?: string };
		if (!response.ok) {
			setStatus(body.error ?? "No se pudo completar.");
			return undefined;
		}
		return body;
	} catch {
		setStatus("Sin conexión. La calculadora sigue funcionando.");
		return undefined;
	}
}

async function loadHistory(): Promise<void> {
	const data = await api<{ email: string; items: Array<Item> }>("/api/history");
	if (!data) {
		return;
	}
	$("history").replaceChildren(...data.items.map((item) => row(item, item.author === data.email)));
	setStatus(data.items.length === 0 ? "Todavía no hay operaciones guardadas." : "");
}

function row(item: Item, mine: boolean): HTMLLIElement {
	const li = document.createElement("li");
	const use = document.createElement("button");
	use.type = "button";
	use.className = "item";
	const strong = document.createElement("strong");
	strong.textContent = formatNumber(item.result);
	const operation = document.createElement("small");
	operation.textContent = pretty(item.expression);
	const meta = document.createElement("small");
	meta.textContent = [item.note, item.author.split("@")[0], dates.format(new Date(item.createdAt))]
		.filter(Boolean)
		.join(" · ");
	use.append(strong, operation, meta);
	use.addEventListener("click", () => {
		expression = item.expression;
		done = true;
		render();
		scrollTo({ top: 0, behavior: "smooth" });
	});
	li.append(use);
	if (mine) {
		const remove = document.createElement("button");
		remove.type = "button";
		remove.className = "remove";
		remove.textContent = "✕";
		remove.setAttribute("aria-label", `Borrar ${pretty(item.expression)}`);
		remove.addEventListener("click", () => {
			void removeItem(item.id);
		});
		li.append(remove);
	}
	return li;
}

async function removeItem(id: number): Promise<void> {
	if (await api(`/api/history/${id}`, { method: "DELETE" })) {
		await loadHistory();
	}
}

async function save(): Promise<void> {
	const operation = complete(expression);
	if (evaluate(operation) === undefined) {
		setStatus("Primero haz una operación.");
		return;
	}
	const body = JSON.stringify({ expression: operation, note: noteInput.value });
	if (await api("/api/history", { method: "POST", body })) {
		noteInput.value = "";
		store.set("note", "");
		await loadHistory();
		setStatus("Guardado para el equipo.");
	}
}

async function copy(): Promise<void> {
	const operation = complete(expression);
	const value = evaluate(operation);
	if (value === undefined) {
		setStatus("Primero haz una operación.");
		return;
	}
	const note = noteInput.value.trim();
	try {
		await navigator.clipboard.writeText(
			`${note ? `${note}: ` : ""}${pretty(operation)} = ${formatNumber(value)}`,
		);
		setStatus("Resumen copiado.");
	} catch {
		setStatus("No se pudo copiar.");
	}
}

$("save").addEventListener("submit", (event) => {
	event.preventDefault();
	void save();
});
$("copy").addEventListener("click", () => void copy());
$("login").addEventListener("click", () => location.reload());
document.addEventListener("visibilitychange", () => {
	if (document.visibilityState === "visible") {
		void loadHistory();
	}
});

renderTheme();
render();
void loadHistory();

if ("serviceWorker" in navigator && import.meta.env.PROD) {
	void navigator.serviceWorker.register("/sw.js");
}
