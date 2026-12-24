/** The RDN faceted category of a modifier (Appendix C). */
type ModifierCategory = "Order" | "Clamp" | "Map" | "Filter" | "Substitute" | "Generate" | "Accumulate" | "Scale" | "Reinterpret" | "Dispatch";
/** A token's category: a modifier's verb (Appendix C), or `Core` and `Special` for dice and syntax. */
type ModifierCategory2 = ModifierCategory | "Core" | "Special";
type TokenCategory = ModifierCategory2 | "unknown";
interface Token {
	readonly text: string;
	/** The key of the token's entry in `@randsum/roller/docs`. */
	readonly key: string;
	readonly category: TokenCategory;
	readonly start: number;
	readonly end: number;
	readonly description: string;
}
/**
* Splits notation into tokens that cover it end to end, each with its docs key,
* category and description. Never throws.
*/
declare function tokenize(notation: string): readonly Token[];
export { Token, TokenCategory, tokenize };
