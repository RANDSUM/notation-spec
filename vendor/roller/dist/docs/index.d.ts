/** The RDN faceted category of a modifier (Appendix C). */
type ModifierCategory = "Order" | "Clamp" | "Map" | "Filter" | "Substitute" | "Generate" | "Accumulate" | "Scale" | "Reinterpret" | "Dispatch";
/** A token's category: a modifier's verb (Appendix C), or `Core` and `Special` for dice and syntax. */
type ModifierCategory2 = ModifierCategory | "Core" | "Special";
interface NotationDoc {
	readonly key: string;
	readonly category: ModifierCategory2;
	readonly title: string;
	readonly description: string;
	readonly displayBase: string;
	readonly forms: readonly {
		readonly notation: string;
		readonly note: string;
	}[];
	readonly comparisons?: readonly {
		readonly operator: string;
		readonly note: string;
	}[];
	readonly examples: readonly {
		readonly description: string;
		readonly notation: string;
	}[];
}
declare const NOTATION_DOCS: Readonly<Record<string, NotationDoc>>;
declare const MODIFIER_DOCS: Readonly<Record<string, NotationDoc>>;
declare const DICE_DOCS: Readonly<Record<string, NotationDoc>>;
export { DICE_DOCS, MODIFIER_DOCS, ModifierCategory2 as ModifierCategory, NOTATION_DOCS, NotationDoc };
