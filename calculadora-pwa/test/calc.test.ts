import { expect, it } from "vite-plus/test";
import { evaluate } from "../src/calc.ts";

it.each([
	["2+3*4", 14],
	["0.1+0.2", 0.3],
	["200+10%", 220],
	["200-10%", 180],
	["200*10%", 20],
	["50%", 0.5],
	["-5+2", -3],
	["6*-2", -12],
	["8--2", 10],
	["10/4/5", 0.5],
	["5.", 5],
	["-0", 0],
])("%s = %d", (expression, result) => {
	expect(evaluate(expression)).toBe(result);
});

it.each(["", "1/0", "2+", "*3", "1..2", "2 + 2", "alert(1)", "1e5", "%", "5%%"])(
	"rejects %j",
	(expression) => {
		expect(evaluate(expression)).toBeUndefined();
	},
);
