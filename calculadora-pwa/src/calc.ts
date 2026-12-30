/** Evaluates expressions such as `12.5*3+10%`. Shared by the app and the Worker. */

const TOKEN = /\d+(?:\.\d*)?|\.\d+|[+\-*/%]/gy;

interface Term {
	value: number;
	/** The term is only a percentage, so `200+10%` adds 10% of 200. */
	percent: boolean;
}

export function evaluate(expression: string): number | undefined {
	const tokens = expression.match(TOKEN) ?? [];
	if (tokens.length === 0 || tokens.join("") !== expression) {
		return undefined;
	}
	let at = 0;

	function factor(): Term {
		let sign = 1;
		if (tokens[at] === "-") {
			sign = -1;
			at++;
		}
		const value = Number(tokens[at++] ?? Number.NaN);
		if (tokens[at] === "%") {
			at++;
			return { value: (sign * value) / 100, percent: true };
		}
		return { value: sign * value, percent: false };
	}

	function term(): Term {
		const result = factor();
		while (tokens[at] === "*" || tokens[at] === "/") {
			const operator = tokens[at++];
			const right = factor().value;
			result.value = operator === "*" ? result.value * right : result.value / right;
			result.percent = false;
		}
		return result;
	}

	let total = term().value;
	while (tokens[at] === "+" || tokens[at] === "-") {
		const sign = tokens[at++] === "+" ? 1 : -1;
		const right = term();
		total += sign * (right.percent ? total * right.value : right.value);
	}
	if (at !== tokens.length || !Number.isFinite(total)) {
		return undefined;
	}
	// Hides binary rounding noise: 0.1+0.2 is 0.3.
	return Number(total.toPrecision(12)) || 0;
}
