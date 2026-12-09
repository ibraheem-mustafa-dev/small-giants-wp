// What a choice flow's questions set beyond their options' words, from the option facts lib/choice-flow-items.mjs reads in the
// draft's code (Spec 48 FR-48-6, Spec 43): called by lib/skeleton-choice-flow.mjs with its reading context.
//   prices    an option's printed price as an amount, and the question's group of the site's add-on price list (FR-43-17: a
//             price is never typed into the block, so the question names a group and the group goes to the proposal's
//             `choiceFlow.prices`, which the site build writes to a clone's list);
//   picks     per option: whether its click adds to the bag at once (FR-43-20), the answer it writes and whether the flow starts
//             with that answer;
//   advance   whether picking an option moves the flow on (`advanceMode`): every question before the last one writes the state
//             field that decides which question shows.
import fs from 'node:fs';
import { UNREAD, clickOf, comparedField, fieldOf, initialValue, itemsOf } from './choice-flow-items.mjs';
import { specHit } from './skeleton-facts.mjs';

const squash = ( s ) => String( s ?? '' ).replace( /\s+/g, ' ' ).trim();

// The amount a printed price names, as the list stores it ("+£30" gives "30", "from £1,059.50" "1059.50"), or null. R:
// rules.choiceFlow (priceZero: the words for no charge).
export function amountOf( R, words ) {
	if ( specHit( R.priceZero, words ) ) {
		return '0';
	}
	const found = String( words ).match( /\d[\d.,]*/g ) || [];
	// A comma before exactly three digits groups thousands; before one or two last digits it is the decimal point.
	const n = 1 === found.length ? found[ 0 ].replace( /[.,]$/, '' ).replace( /[.,](?=\d{3}(?!\d))/g, '' ).replace( ',', '.' ) : '';
	return /^\d+(?:\.\d{1,2})?$/.test( n ) ? n : null;
}

// The option reader of one question's loop. d: the flow component's logic, or null; loop: { list, as, button, count }; handler:
// the button's click binding (`o.pick`). Returns:
//   read( path )   the value each option holds for a hole of the loop item (`o.price`), null when it is not read on every one;
//   picks( R )     [{ adds, value (the answer its click writes, null when none), isDefault }], or [] when the clicks are not read;
//   answer         the state field the clicks write a different value to for each option, or null;
//   moves( key )   every click that does not add to the bag writes the state field `key`.
export function optionReader( { d, loop, handler, R } ) {
	const found = d && loop.list ? itemsOf( d, loop.list ) : [];
	const items = found.length === loop.count ? found : [];
	const own = ( path ) => ( String( path ?? '' ).startsWith( `${ loop.as }.` ) ? path.slice( loop.as.length + 1 ) : null );
	const read = ( path ) => {
		const values = own( path ) && items.length ? items.map( ( i ) => fieldOf( d, i, own( path ) ) ) : [];
		return values.length && ! values.includes( UNREAD ) ? values : null;
	};
	const clicks = own( handler ) ? items.map( ( i ) => clickOf( d, i, own( handler ) ) ) : [];
	const known = clicks.length > 0 && clicks.every( Boolean );
	const adds = clicks.map( ( c ) => known && c.calls.some( ( n ) => specHit( R.addToBag?.handlers, n ) ) );
	const staying = known ? clicks.filter( ( c, i ) => ! adds[ i ] ) : [];
	const writeOf = ( c, key ) => c.writes.find( ( w ) => w.key === key );
	const answer = ( staying[ 0 ]?.writes || [] ).find( ( w ) => {
		const values = staying.map( ( c ) => writeOf( c, w.key )?.value ?? UNREAD );
		return staying.length > 1 && ! values.includes( UNREAD ) && new Set( values ).size === values.length;
	} ) ?? null;
	// A question whose every option adds to the bag has no option that ends the flow early.
	const early = staying.length ? adds : adds.map( () => false );
	const start = answer ? initialValue( d, answer ) : UNREAD;
	const picks = known ? clicks.map( ( c, i ) => {
		const value = answer && ! adds[ i ] ? writeOf( c, answer.key ).value : null;
		return { adds: early[ i ], value, isDefault: null !== value && value === start };
	} ) : [];
	return { read, picks, answer, moves: ( key ) => staying.length > 0 && staying.every( ( c ) => !! writeOf( c, key ) ) };
}

// The question's price group. o: { key (the group's key in the list), label, options (the question's options), words (each option's
// printed price), picks }. An option that adds the product at once is no entry: the block prints its zero itself. Returns
// { key, label, options: [{ key, label, price }] }, or null when a price is not one amount.
export function priceGroupOf( R, { key, label, options, words, picks = [] } ) {
	const rows = options.map( ( o, i ) => ( { key: o.value, label: o.label, price: amountOf( R, words[ i ] ), skip: !! picks[ i ]?.adds } ) ).filter( ( r ) => ! r.skip );
	return rows.length && rows.every( ( r ) => null !== r.price ) ? { key, label, options: rows.map( ( { skip, ...r } ) => r ) } : null;
}

// The state field that decides which question shows, with the value each question shows at: { key, at: [value per question] }, or
// null. conditions: the binding of the condition each question sits in (`lq1`), null where it sits in none.
export function stepField( d, conditions ) {
	const read = d ? conditions.map( ( c ) => ( c ? comparedField( d, c ) : null ) ) : [];
	return read.length > 1 && read.every( ( r ) => r && r.key === read[ 0 ].key ) ? { key: read[ 0 ].key, at: read.map( ( r ) => r.value ) } : null;
}

// The named picture effects of the flow's stylesheet (`.is-effect-dim … { filter: … }`): filter -> name.
export function stageEffects( css ) {
	return new Map( [ ...String( css ).matchAll( /\.is-effect-([\w-]+)[^{}]*\{[^{}]*?\bfilter:\s*([^;}]+)/g ) ].map( ( m ) => [ filterKey( m[ 2 ] ), m[ 1 ] ] ) );
}
// Those of a block's own stylesheet in this checkout, or none when it has no such file.
export function blockEffects( block ) {
	const file = new URL( `../../../plugins/sgs-blocks/src/blocks/${ block.split( '/' ).pop() }/style.css`, import.meta.url );
	return fs.existsSync( file ) ? stageEffects( fs.readFileSync( file, 'utf8' ) ) : new Map();
}
// A filter as one comparable string: its functions in order, numbers without a leading or trailing zero.
export const filterKey = ( v ) => squash( v ).toLowerCase().replace( /(\d*\.?\d+)(%?)/g, ( all, n, pc ) => String( pc ? Number( n ) / 100 : Number( n ) ) );
