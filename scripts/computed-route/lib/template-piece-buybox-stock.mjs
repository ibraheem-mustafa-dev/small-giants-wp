// The buy box's stock line (Spec 48 FR-48-60, EC-115, EC-118): `sgs/buybox` draws the product's stock status itself
// (`showStockStatus`, a coloured dot and the label, `stockInStockLabel`), so a draft's stock line inside the information column
// is that part, never a block kept beside it. Kept as an `sgs/label` extra it printed twice (once above the price, once where
// the block draws its own line) and above the price where the draft draws it beneath.
//
// This is the propose-side twin of the part locator `stock` (data/part-locators.json, group buybox: the words that follow the
// price row, holding no amount and no control), which part-look reads off the live draft to write `showStockStatus`; here the
// same evidence is read off the inventory so the skeleton never keeps the line as a block. Found from the draft's structure:
//   - the price row is the parent of the element the buy box draws itself that holds an amount (the located `price`);
//   - the line is the first shown element after the price row that holds words, among the price row's siblings (failing that,
//     the siblings of the price row's own parent);
//   - it holds no amount and no control, and nothing inside it but marks (an empty dot) beside its own words;
//   - the draft's code computes its words (a hole that reads no field of the product record): an authored note or the product's
//     description beside the price is never taken for a status.
// Where the line sits against the controls decides `stockLinePosition`: before the first control of the run is `above` (the
// block draws the line under the price row, above its pickers); after it is `below`, the block's own default.
const AMOUNT = /[£$€]\s?\d|\d\s?[£$€]/;
const LETTERS = /\p{L}/u;
const CONTROLS = new Set( [ 'button', 'a', 'input', 'select', 'textarea' ] );
const SHOWN = ( e ) => Object.values( e?.visible || {} ).some( Boolean );
const WORDS = ( e ) => String( e?.allText ?? e?.words ?? '' ).replace( /\s+/g, ' ' ).trim();

// The inventory key of the draft's stock line inside `column`, or null. `price`: the keys of the elements the buy box draws itself
// (the price), `column`: the information column's key, `status( element )`: whether the element's words are a status the draft's
// code computes rather than authored words or a product record's field (template-piece-buybox.mjs::statusOf).
export function stockLineOf( { index, price = [], column = null, status = () => true } ) {
	const inColumn = ( k ) => ! column || index.within( k, column );
	const rows = [ ...new Set( price.filter( ( k ) => AMOUNT.test( WORDS( index.byKey.get( k ) ) ) ).map( ( k ) => index.byKey.get( k )?.parentKey ).filter( ( k ) => index.byKey.has( k ) ) ) ];
	for ( const row of rows ) {
		for ( const anchor of [ row, index.byKey.get( row ).parentKey ] ) {
			const up = index.byKey.get( anchor )?.parentKey;
			if ( ! index.byKey.has( up ) ) {
				continue;
			}
			const after = index.children( up ).filter( ( k ) => index.order( k ) > index.order( anchor ) && SHOWN( index.byKey.get( k ) ) );
			const next = after.find( ( k ) => WORDS( index.byKey.get( k ) ) );
			if ( next && inColumn( next ) && isStockLine( index, next ) && status( index.byKey.get( next ) ) ) {
				return next;
			}
		}
	}
	return null;
}

// Whether the element is a status line: words with a letter, no amount, no control at or inside it, and no element inside it that
// holds words of its own (the dot beside the words is an empty mark).
function isStockLine( index, key ) {
	const e = index.byKey.get( key );
	const inside = index.elements.filter( ( x ) => x.key !== key && index.within( x.key, key ) );
	return LETTERS.test( WORDS( e ) ) && ! AMOUNT.test( WORDS( e ) ) && ! [ e, ...inside ].some( ( x ) => CONTROLS.has( x.tag ) ) && inside.every( ( x ) => ! WORDS( x ) );
}

// Where the line sits against the buy box's controls: 'above' when it comes before the first of the run (the block draws it
// under the price row), else 'below'.
export function stockPosition( index, stock, run ) {
	const first = Math.min( ...run.map( ( k ) => index.order( k ) ) );
	return index.order( stock ) < first ? 'above' : 'below';
}
