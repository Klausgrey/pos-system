import { input } from "zod";

export type Kobo = number & { readonly __brand: "Kobo" };

export const kobo = (value: number): Kobo => {
	if (!Number.isInteger(value)) {
		throw new Error(`kobo must be a whole number, got this ${value}`);
	}
	return value as Kobo;
};

export const nairaToKobo = (input: string): Kobo => {
	const clean = input.replace(/[₦,\s]/g, "");
	if (!/^\d+(\.\d{1,2}?$)/.test(clean)) {
		throw new Error(`not a valid amount: ${input}`);
	}
	const [whole = "0", fraction = ""] = clean.split(".");
	return kobo(Number(whole) * 100 + Number(fraction.padEnd(2, "0")));
};

const nariaFormat = new Intl.NumberFormat("en-NG", {
	style: "currency",
	currency: "NGN",
});

export const formatNaria = (amount: Kobo): string => {
	return nariaFormat.format(amount / 100);
};

export const calculateChange = (total: Kobo, tendered: Kobo): number => {
	return tendered - total
}