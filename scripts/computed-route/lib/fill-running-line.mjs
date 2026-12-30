// A running line of words (Spec 48 FR-48-109): the draft writes a part as one block of text (words of its own, with inline pieces
// among them), and the block prints that part as a wrapping flex row, where each piece drops to a line of its own as one box. The
// part is written back to running text in the block's Custom CSS: the part a block, its children inline, with a space between them
// in place of the row's gap. Only a part the block's own stylesheet lays out as a wrapping row, and the draft draws as a block with
// its own words and inline pieces, is written. The box that holds the line takes the draft line's own type: a text box draws its
// words on its own font's line, which the wrapping row it replaces did not.
import { setAttr } from './tree.mjs';
import { sheetOf, lastOf, wordsOf } from './block-sheet.mjs';
import { scopedCssPuts, mediaRule, TIER_RANGES } from './fill-width-gate.mjs';

const PART = /^\.sgs-[\w-]+__[\w-]+$/;
const found = ( reads, w, id ) => ( reads.widths[ w ]?.[ id ]?.missing ? null : reads.widths[ w ]?.[ id ]?.styles );
const finderOf = ( t ) => ( 'string' === typeof t.finder ? t.finder : JSON.stringify( t.finder ) );
const TIER_OF = { 768: 'tablet', 375: 'mobile' };

// The line's own font size, and its font family where the block's own box is read in another, on `sel`: the widest look, then a
// media rule for each narrower width that reads another size or family.
function lineType( looks, rootStyles, sel ) {
	const typed = ( { w, s } ) => {
		const family = s.styles[ 'font-family' ];
		const own = family && rootStyles( w )?.[ 'font-family' ];
		return [ s.styles[ 'font-size' ] ? `font-size:${ s.styles[ 'font-size' ] } !important;` : '', own && own !== family ? `font-family:${ family } !important;` : '' ].join( '' );
	};
	const [ widest, ...narrower ] = looks.map( ( l ) => ( { w: l.w, body: typed( l ) } ) );
	if ( ! widest.body && narrower.every( ( l ) => ! l.body ) ) {
		return '';
	}
	let held = widest.body;
	const rules = widest.body ? [ `${ sel }{${ widest.body }}` ] : [];
	for ( const { w, body } of narrower ) {
		body && body !== held && TIER_OF[ w ] && rules.push( mediaRule( TIER_RANGES[ TIER_OF[ w ] ], `${ sel }{${ body }}` ) );
		held = body || held;
	}
	return rules.join( ' ' );
}

// Whether the block's stylesheet lays the part, plain or as one of its modifiers, out as a flex row that wraps.
export function wrapsAsRow( block, part, sheet = sheetOf( block ) ) {
	const name = part.slice( 1 );
	const bodies = sheet.filter( ( rule ) => rule.selectors.some( ( s ) => wordsOf( lastOf( s ) ).classes.some( ( c ) => c === name || c.startsWith( `${ name }--` ) ) ) ).map( ( r ) => r.body );
	return bodies.some( ( b ) => /(^|;|\s)display\s*:\s*(inline-)?flex/.test( b ) && /flex-wrap\s*:\s*wrap/.test( b ) && ! /flex-direction\s*:\s*column/.test( b ) );
}

export function runningLineWrites( { nodes, flat, refOf, reads, declares, sheet = sheetOf } ) {
	const out = { writes: [], notes: [] };
	const widths = Object.keys( reads?.widths || {} ).map( Number ).sort( ( a, b ) => b - a );
	for ( const rec of nodes ) {
		const node = flat[ rec.index ];
		if ( ! declares( rec.name, 'sgsCustomCss' ) ) {
			continue;
		}
		for ( const part of rec.targets.filter( ( t ) => PART.test( String( t.slot ?? '' ) ) && ! t.state ) ) {
			const looks = widths.map( ( w ) => ( { w, s: reads.widths[ w ]?.[ part.id ] } ) ).filter( ( l ) => l.s && ! l.s.missing && l.s.styles?.display );
			if ( ! looks.length || ! looks.every( ( l ) => 'block' === l.s.styles.display && l.s.directText ) || ! wrapsAsRow( rec.name, part.slot, sheet( rec.name ) ) ) {
				continue;
			}
			// The pieces inside the part with a draft element of their own: every one is inline.
			const pieces = rec.targets.filter( ( t ) => ! t.state && String( t.slot ?? '' ).startsWith( `${ part.slot } > ` ) && finderOf( t ) !== finderOf( part ) );
			const displays = pieces.flatMap( ( t ) => widths.map( ( w ) => found( reads, w, t.id )?.display ) ).filter( Boolean );
			if ( ! displays.length || ! displays.every( ( d ) => 'inline' === d ) ) {
				continue;
			}
			const height = looks[ 0 ].s.styles[ 'line-height' ] || 'normal';
			const sel = `& ${ part.slot }`;
			const root = rec.targets.find( ( t ) => ! t.state && '' === ( t.slot ?? '' ) );
			const type = lineType( looks, ( w ) => ( root ? found( reads, w, root.id ) : null ), sel );
			const css = `${ sel }{display:block !important;line-height:${ height } !important;} ${ sel }>*{display:inline !important;line-height:inherit !important;} ${ sel }>*+*::before{content:" ";}${ type ? ` ${ type }` : '' }`;
			const puts = scopedCssPuts( node, { css, label: `${ part.slot }: one running line of words`, index: rec.index, why: 'running-line' } );
			for ( const put of puts ) {
				const set = setAttr( node, { attr: put.attr, value: put.value, merge: 'replace' } );
				out.writes.push( { node: refOf( node ), index: rec.index, block: rec.name, slot: part.slot, prop: 'display', attr: put.attr, before: set.before, after: set.after, widths, how: 'running-line', note: put.prop } );
			}
		}
	}
	return out;
}
