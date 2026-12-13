import { kobo, type Kobo } from "./money";

export type cartLine = {
	unitPriceKobo: Kobo;
	quantity: number;
	discountKobo: Kobo;
	taxable: Boolean;
	status: "ACTIVE" | "VOIDED";
};

export type orderDiscount =
	| { type: "NONE" }
	| { type: "FIXED"; accountKodo: Kobo }
	| { type: "PERCENT"; percent: number };

export type Total = {
	subTotalKobo: Kobo;
	discountKobo: Kobo;
	vatKobo: Kobo;
	totalKobo: Kobo
}