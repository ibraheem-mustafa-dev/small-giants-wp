// A page whose signed-in view is wider than its signed-out one (Spec 48 FR-48-8; a shop whose sign-in page is capped at 1100px and whose
// account page at 1200px). One page shows both, and its container holds the signed-out cap, so the signed-in account would be drawn
// narrower than the draft's. The container takes the signed-in cap while the account's menu is on the page (scoped Custom CSS: the page
// shows the menu only to a signed-in customer, and no width setting has a signed-in value).
import { setAttr } from './tree.mjs';
import { scopedCssPuts } from './fill-width-gate.mjs';

export const HOW = 'signed-in-width';
const TOL = 1;

// The widest box of the named parts at 1440px.
const wideOf = ( located, parts ) => Math.max( 0, ...parts.flatMap( ( p ) => ( located?.[ p ]?.[ 1440 ] || [] ).map( ( i ) => i.box?.w ?? 0 ) ) );

// signedIn, signedOut: part-look's boxes of the two reads ({ part: { width: [ { box } ] } }), or null. Returns { writes, notes, gaps }.
export function signedInWidthWrites( { signedIn: inside, signedOut: outside, block = 'sgs/account', nodes, flat, refOf } ) {
	const out = { writes: [], notes: [], gaps: [] };
	const rec = nodes.find( ( n ) => n.name === block );
	const signedOut = wideOf( outside, [ 'authPair' ] );
	const signedIn = wideOf( inside, [ 'headerRule' ] );
	if ( ! rec || ! signedOut || signedIn - signedOut <= TOL ) {
		return out;
	}
	for ( let i = rec.parent; null !== i && undefined !== i; i = nodes.find( ( n ) => n.index === i )?.parent ) {
		const node = flat[ i ];
		const cap = /^([\d.]+)px$/.exec( String( node.attributes?.maxWidth?.desktop ?? '' ) )?.[ 1 ];
		if ( ! cap ) {
			continue;
		}
		const wide = Math.round( Number( cap ) + signedIn - signedOut );
		const css = `&&:has(nav.woocommerce-MyAccount-navigation) { max-width: ${ wide }px; }`;
		for ( const w of scopedCssPuts( node, { css, index: i, why: 'signed-in width', label: `Signed in, the page is ${ wide }px wide` } ) ) {
			const { before, after } = setAttr( node, { attr: w.attr, value: w.value, merge: 'replace' } );
			out.writes.push( { node: refOf( node ), index: i, block: node.name, slot: '', prop: w.prop, attr: w.attr, before, after, widths: [ 1440 ], how: HOW } );
		}
		out.gaps.push( { node: refOf( node ), block: node.name, slot: '', properties: [ 'max-width' ], range: [ 0, Infinity ], css, how: HOW, control: [ `a signed-in max-width setting on ${ node.name }` ] } );
		out.notes.push( `${ refOf( node ) } ${ node.name }: the draft's signed-in page is ${ signedIn }px wide inside its padding and the signed-out one ${ signedOut }px, so the container is ${ wide }px wide while a customer is signed in` );
		return out;
	}
	return out;
}
