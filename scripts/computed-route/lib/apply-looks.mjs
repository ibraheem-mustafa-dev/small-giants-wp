// The step for parts inside a block that no reader maps. Every part the block prints (its words, fields, pictures, painted boxes
// and drawn marks) is paired with the draft by its words and place, in each state the space step opens, its look is compared, and
// what differs is written where the space step writes. It never writes layout, never pairs a price, a date or an order number, and
// names every part that finds no partner.
import { reads } from '../../parity/lib/visitor-diff.mjs';
import { asDrawn, inkFix } from './apply-ink.mjs';
import { partners } from './apply-partners.mjs';
import { linkContext, linkWrite, resolveDraftLink } from './draft-link.mjs';

const TEXT = [ 'letter-spacing', 'text-transform', 'font-weight', 'font-style', 'font-size', 'line-height', 'color', 'text-decoration-line' ];
const FRAME = [ 'background-color', 'border-width', 'border-style', 'border-color', 'border-radius' ];
const LOOKS = {
	words: TEXT,
	field: [ 'font-size', 'font-weight', 'color', ...FRAME ],
	box: [ ...FRAME, 'box-shadow', 'transform' ],
	picture: [ 'width', 'height', 'color' ],
	mark: [ 'width', 'height', 'top', 'left', 'background-color', 'border-radius' ],
};
// A button or link's own size is part of how it looks.
const CONTROL = [ 'padding', 'min-height' ];
// A drawing larger than this is a photograph or an illustration: its size is layout.
const ICON_MOST = 64;
const DATA = /[£€$]\s?\d|\b\d{1,2}(st|nd|rd|th)?\s+(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\b|#\s?\d{2,}|\border\s+(no\b|number)/i;

const valueOf = ( item, prop ) => {
	const v = item.look[ prop ] ?? '';
	if ( 'matrix(1, 0, 0, 1, 0, 0)' === v && 'transform' === prop ) {
		return 'none';
	}
	return ( 'normal' === v && 'letter-spacing' === prop ) || ( 'auto' === v && 'min-height' === prop ) ? '0px' : v;
};
const numbers = ( v ) => String( v ).match( /-?\d+(\.\d+)?/g )?.map( Number ) ?? [];
// A shadow whose lengths are all zero paints nothing, as `none` does.
const drawnShadow = ( v ) => String( v ).split( /,(?![^(]*\))/ ).some( ( s ) => numbers( s.replace( /[a-z]+\([^)]*\)|#[0-9a-f]+/gi, '' ) ).some( Boolean ) );
const apart = ( prop, d, c ) => {
	if ( reads( prop, d, c ) || ( 'box-shadow' === prop && ! drawnShadow( d ) && ! drawnShadow( c ) ) ) {
		return 0;
	}
	const [ p, q ] = [ numbers( d ), numbers( c ) ];
	return p.length && p.length === q.length ? p.reduce( ( sum, n, i ) => sum + Math.abs( n - q[ i ] ), 0 ) || 1 : 1000;
};
const propsOf = ( d, c ) => {
	if ( 'picture' === c.kind && Math.max( d.w, d.h, c.w, c.h ) > ICON_MOST ) {
		return [];
	}
	const control = 'box' === c.kind && /^(a|button)$/.test( c.tag );
	// A line's colour means nothing where neither side draws the line.
	const lined = [ d, c ].some( ( i ) => numbers( i.look[ 'border-width' ] ).some( Boolean ) && 'none' !== i.look[ 'border-style' ] );
	// A movement caught half way is no size of the part's own: only a plain scale is compared.
	const scaled = [ d, c ].every( ( i ) => /^(none|matrix\([\d.]+, 0, 0, [\d.]+, 0, 0\))$/.test( i.look.transform ) );
	return [ ...LOOKS[ c.kind ], ...( control ? CONTROL : [] ) ].filter( ( p ) => ( lined || ! /^border-(color|style)$/.test( p ) ) && ( scaled || 'transform' !== p ) );
};

// The four sides of a border value, a side with no line as '-': a style or colour stated for it draws nothing. A clear line takes room
// and shows no colour.
const CLEAR = /^(transparent|rgba\([^)]*,\s*0\))$/;
const lines = ( look, prop ) => {
	const four = ( v ) => {
		const [ top, right = top, bottom = top, left = right ] = String( v ).match( /[a-z]+\([^)]*\)|\S+/g ) ?? [ '' ];
		return [ top, right, bottom, left ];
	};
	const [ widths, styles, values ] = [ look[ 'border-width' ], look[ 'border-style' ], look[ prop ] ].map( four );
	return values.map( ( v, i ) => ( parseFloat( widths[ i ] ) > 0 && 'none' !== styles[ i ] && ! ( 'border-color' === prop && CLEAR.test( v ) ) ? v : '-' ) ).join( ' ' );
};
const LINE = [ 'border-width', 'border-style', 'border-color' ];
const unlined = ( look ) => /^[- ]*$/.test( lines( look, 'border-width' ) );

// A value that shows only through the box it draws is no difference where both boxes are drawn alike.
const unseen = ( prop, d, c ) => ( /^border-(width|style|color)$/.test( prop ) && lines( d.look, prop ) === lines( c.look, prop ) ) || ( 'line-height' === prop && Math.abs( d.lh - c.lh ) <= 0.75 ) || ( 'min-height' === prop && Math.abs( d.h - c.h ) <= 1 );

// Two boxes with no words, one over twice the other, are not one part: they were paired by place alone.
const otherBox = ( d, c ) => 'box' === c.kind && ! c.raw && [ 'w', 'h' ].some( ( k ) => Math.max( d[ k ], c[ k ] ) > 2 * Math.min( d[ k ], c[ k ] ) + 16 );

// A bare count in type over half as large again is another count: a basket badge is not a step's number.
const otherCount = ( d, c ) => /^\d{1,3}$/.test( c.raw ) && Math.max( parseFloat( d.look[ 'font-size' ] ), parseFloat( c.look[ 'font-size' ] ) ) > 1.5 * Math.min( parseFloat( d.look[ 'font-size' ] ), parseFloat( c.look[ 'font-size' ] ) );

// The sizes of the clone's parts no rule may change, by each part's number: a picture the draft draws no partner of (its photo is
// the box's own background), and every part of a bar slid out of the window.
export const stillOf = ( clone, paired ) => Object.fromEntries( clone.items.flatMap( ( c, i ) => ( ! c.restless && ( c.parked || ( 'picture' === c.kind && ! paired.has( i ) ) ) ? [ [ c.no ?? i, [ c.w, c.h ] ] ] : [] ) ) );
export const keptStill = ( was = {}, now = {} ) => Object.entries( was ).every( ( [ i, size ] ) => now[ i ] && size.every( ( n, k ) => Math.abs( n - now[ i ][ k ] ) <= 0.75 ) );

// The two readings' parts, paired (apply-partners.mjs); a count's digits are aside.
export function pairParts( draft, clone ) {
	const named = ( items ) => items.map( ( it, i ) => ( { ...it, i, no: it.no ?? i, region: 'page', raw: it.name, name: `${ it.kind }:${ it.as ?? it.name.replace( /\d+/g, '#' ) }` } ) ).filter( ( it ) => ! it.parked );
	const { pairs, left, right } = partners( named( draft.items ), named( clone.items ), draft.root && clone.root ? [ draft.root, clone.root ] : undefined );
	return { pairs: pairs.sort( ( p, q ) => p[ 1 ].i - q[ 1 ].i ), left, right };
}

// How far every paired part's look and size is from the draft, as { id: distance }; `fix` names the looks to close.
export function lookDiffs( from, to ) {
	const [ draft, clone ] = asDrawn( from, to );
	const { pairs, right } = pairParts( draft, clone );
	const off = {};
	const fix = [];
	const odd = [];
	for ( const [ d, c ] of pairs.filter( ( p ) => ! p.some( ( i ) => i.restless ) ) ) {
		off[ `${ c.no }:w` ] = Math.abs( d.w - c.w );
		off[ `${ c.no }:h` ] = Math.abs( d.h - c.h );
		// Another block's part, or one showing a price or a date, takes no rule of its own, and no rule may move its look away either.
		const watched = c.nested || [ d, c ].some( ( i ) => DATA.test( i.raw ) );
		if ( otherBox( d, c ) || otherCount( d, c ) ) {
			watched || odd.push( `${ c.kind }:${ c.sel }` );
			continue;
		}
		for ( const prop of propsOf( d, c ) ) {
			const [ want, has ] = [ valueOf( d, prop ), valueOf( c, prop ) ];
			const id = `${ c.no }:${ prop }`;
			const ink = inkFix( c, prop, want, has );
			off[ id ] = unseen( prop, d, c ) || ink?.same ? 0 : apart( prop, want, has );
			// A part with no line yet takes the draft's whole, its width, style and colour in one try: a width alone would be drawn in the text's colour.
			const whole = LINE.includes( prop ) && unlined( c.look ) && ! unlined( d.look );
			if ( whole && 'border-width' !== prop ) {
				continue;
			}
			off[ id ] && ! watched && fix.push( { id, item: c, on: { d: [ d.no ], c: [ c.no ] }, prop, value: ink?.value ?? want, from: ink?.from ?? has, ...( whole ? { also: LINE.slice( 1 ).map( ( p ) => ( { id: `${ c.no }:${ p }`, prop: p, value: valueOf( d, p ), from: valueOf( c, p ) } ) ) } : {} ) } );
		}
	}
	const order = [ ...new Set( Object.values( LOOKS ).flat() ) ];
	fix.sort( ( a, b ) => order.indexOf( a.prop ) - order.indexOf( b.prop ) );
	return { fix, off, still: stillOf( clone, new Set( pairs.map( ( p ) => p[ 1 ].i ) ) ), alone: [ ...odd, ...right.filter( ( c ) => ! c.nested && 'mark' !== c.kind && c.name.split( ':' )[ 1 ] ).map( ( c ) => c.name ) ] };
}

// A try is kept where the look reaches the draft and nothing else moved away from it (the part's own size aside: it follows).
export function looksBetter( was, now, fix ) {
	const own = [ `${ fix.item.no }:w`, `${ fix.item.no }:h` ];
	return [ fix, ...( fix.also ?? [] ) ].every( ( f ) => 0 === now.off[ f.id ] ) && keptStill( was.still, now.still ) && Object.keys( was.off ).every( ( k ) => own.includes( k ) || undefined !== now.off[ k ] && now.off[ k ] <= was.off[ k ] + ( /:[wh]$/.test( k ) ? 0.75 : 0 ) );
}

// The element that draws a look: the layer of a part's own ground, what fills a part and draws its lines, or the part itself.
const drawnBy = ( { item, prop } ) => {
	if ( item.layer && 'background-color' === prop ) {
		return { ...item, sel: item.sel + item.layer };
	}
	return item.edge && /^border-(width|style|color)$/.test( prop ) ? { ...item, ...item.edge } : item;
};

// Closes the looks of one root in one view. `attempt( rules )` puts the rules on the page and reads the root again.
export async function closeLooks( { key, draft, live, rules, attempt, ruled } ) {
	const kept = [];
	let read = live;
	let now = lookDiffs( draft, read );
	let tries = 120;
	for ( let changed = true; changed; ) {
		changed = false;
		for ( const fix of now.fix ) {
			if ( ! now.fix.some( ( f ) => f.id === fix.id ) || tries <= 0 ) {
				continue;
			}
			const { sel, variant, state, part, chain } = drawnBy( fix );
			for ( const selector of state ? [ state + sel ] : [ ...new Set( [ sel, variant + sel ] ) ] ) {
				const set = [ fix, ...( fix.also ?? [] ) ].map( ( f ) => ( { f, rule: { key, selector, prop: f.prop, value: f.value, part, chain } } ) );
				if ( set.some( ( { rule } ) => rules.some( ( r ) => r.key === key && r.selector === selector && r.prop === rule.prop ) || ruled( rule ) ) ) {
					continue;
				}
				tries--;
				const next = await attempt( [ ...rules, ...set.map( ( s ) => s.rule ) ] );
				const after = lookDiffs( draft, next );
				if ( looksBetter( now, after, fix ) ) {
					rules.push( ...set.map( ( s ) => s.rule ) );
					kept.push( ...set.map( ( { f, rule } ) => ( { ...rule, said: fix.item.name, from: f.from, id: f.id, on: fix.on } ) ) );
					[ now, read, changed ] = [ after, next, true ];
					break;
				}
			}
		}
	}
	await attempt( rules );
	return { kept, read, stays: now.fix, alone: now.alone };
}

// A search with nothing to show: the box only the empty view draws. Its words go to the block's own settings (`spec`, the block's
// `emptyView` entry of data/part-live-selectors.json), and what the draft's box holds is named as the clone's, so their looks are
// compared though their words differ. `links` is the draft's link context (lib/draft-link.mjs): a link that reaches no page of the
// site is left as words.
export function emptyView( { draft, clone, atRest, spec, links = linkContext( {} ) } ) {
	const said = new Set( atRest.items.map( ( i ) => i.text ).filter( Boolean ) );
	const box = draft.items.filter( ( i ) => i.text && ! i.top && ! said.has( i.text ) ).sort( ( a, b ) => a.w * a.h - b.w * b.h )[ 0 ];
	const mine = clone.items.find( ( i ) => 'box' === i.kind && i.as );
	if ( ! box || ! mine ) {
		return [];
	}
	const within = ( i ) => i.x >= box.x - 1 && i.y >= box.y - 1 && i.x + i.w <= box.x + box.w + 1 && i.y + i.h <= box.y + box.h + 1;
	draft.items.filter( within ).forEach( ( i ) => ( i.as = 'the empty view' ) );
	if ( box.text === mine.text ) {
		return [];
	}
	const url = box.link ? linkWrite( resolveDraftLink( box.link.href, links ), box.link.href ).value : null;
	const message = url ? box.text.replace( box.link.label, '' ).trim() : box.text;
	return [ { attr: spec.message, value: message }, ...( url ? [ { attr: spec.link, value: { url, label: box.link.label } } ] : [] ) ];
}
