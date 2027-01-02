// The buy box's second tick colour. A draft's logic may draw the tick of a ticked dot in one colour on some options and another
// on the rest; the look pass reads only the colour on screen (`pickerDotTickColour`). This writer reads the other one from the
// draft's logic into `pickerDotTickPaleColour`, which the block uses on the dots the first colour can hardly be seen on.
// It writes only where the logic names exactly one colour beyond the one the draft shows at rest.
import { rootData } from './fill-list-items.mjs';
import { propRefs } from './intake-ast-eval.mjs';
import { subtree } from './intake-ast.mjs';
import { templateKeyOf } from './form-scif-fields.mjs';
import { setAttr } from './tree.mjs';

const BLOCK = 'sgs/buybox';
const ATTR = 'pickerDotTickPaleColour';
const INSIDE = 'pickerDotTickInside';
const TICK = /[\u2713\u2714\u2705]/;
const COLOUR = /^(#[0-9a-f]{3,8}|rgba?\([^)]*\))$/i;
const norm = ( v ) => String( v ).trim().toUpperCase();

// The colours the logic can give `list.field`: every colour literal in the `field` property written inside the value renderVals
// returns for `list` (the list itself may come from data the logic cannot resolve, so the written expression is read).
function logicColours( idx, list, field ) {
	const found = new Set();
	for ( const ref of propRefs( idx, rootData( idx ), list ) ) {
		const under = ref.node ? subtree( idx, ref.node ) : ( idx.all || [] ).filter( ( n ) => 'ObjectProperty' === n.type && list === ( n.key?.name ?? n.key?.value ) ).flatMap( ( n ) => subtree( idx, n ) );
		for ( const prop of under.filter( ( n ) => 'ObjectProperty' === n.type && field === ( n.key?.name ?? n.key?.value ) ) ) {
			subtree( idx, prop.value ).filter( ( n ) => 'StringLiteral' === n.type && COLOUR.test( n.value ) ).forEach( ( n ) => found.add( norm( n.value ) ) );
		}
	}
	return [ ...found ];
}

// The second colour of the tick a component draws on its options, or null.
export function paleTickColour( { facts, component, idx } ) {
	if ( ! idx ) {
		return null;
	}
	for ( const [ key, element ] of Object.entries( facts?.elements || {} ) ) {
		const t = element.template;
		if ( ! t || ! key.startsWith( `${ component }/` ) || ! TICK.test( String( t.words ?? '' ) ) ) {
			continue;
		}
		for ( const hole of ( t.holes || [] ).filter( ( h ) => 'style:color' === h.where ) ) {
			const [ alias, field, ...deeper ] = String( hole.path ).split( '.' );
			const loop = ( t.membership?.scFor || [] ).find( ( f ) => f.as === alias );
			const list = String( loop?.list ?? '' ).replace( /[{}\s]/g, '' );
			if ( ! list || ! field || deeper.length || list.includes( '.' ) ) {
				continue;
			}
			const shown = new Set( Object.values( element.logic?.holes?.[ hole.id ] || {} ).flatMap( ( w ) => ( w?.v || [] ).map( ( v ) => String( v.v ) ) ).filter( ( v ) => COLOUR.test( v ) ).map( norm ) );
			const colours = logicColours( idx, list, field );
			const other = colours.filter( ( c ) => ! shown.has( c ) );
			if ( 1 === shown.size && 1 === other.length ) {
				return other[ 0 ];
			}
		}
	}
	return null;
}

// nodes: Fill's records, each holding its skeleton node and so its draft reference; flat: the tree's nodes, which carry none and are
// the ones written to; refOf( node ): its ref; idxFor( component ): lib/fill-list-content.mjs::logicReader's reader.
// Returns { writes, notes }.
export function buyboxTickWrites( { nodes, flat, refOf, facts, idxFor, attrExists, rootComponent = null } ) {
	const out = { writes: [], notes: [] };
	for ( const rec of nodes.filter( ( r ) => BLOCK === r.name && attrExists( BLOCK, ATTR ) ) ) {
		const node = flat[ rec.index ];
		const component = templateKeyOf( rec.node, rootComponent )?.split( '/' )[ 0 ];
		if ( undefined !== node.attributes?.[ ATTR ] ) {
			continue;
		}
		if ( ! component ) {
			node.attributes?.[ INSIDE ] && out.notes.push( `${ BLOCK } ${ refOf( node ) }: the tick is drawn inside the dot and the block names no draft page, so ${ ATTR } is not read` );
			continue;
		}
		const colour = paleTickColour( { facts, component, idx: idxFor( component ) } );
		if ( colour ) {
			const { before, after } = setAttr( node, { attr: ATTR, value: colour } );
			out.writes.push( { node: refOf( node ), index: rec.index, block: BLOCK, slot: '', prop: '(logic)', attr: ATTR, before, after, widths: [], how: 'buybox-tick', note: 'the second colour the draft\'s logic draws the tick of an option\'s dot in' } );
			out.notes.push( `${ BLOCK }: the draft's logic draws the dot tick in ${ colour } on some options; written as ${ ATTR }` );
		}
	}
	return out;
}
