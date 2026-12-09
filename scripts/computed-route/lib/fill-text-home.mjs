// A block whose words are printed by its parts takes a text property on the part, not on its root. A draft states such a property
// on the element around the words (a menu's text case on the <nav>), so Fill reads it on the root as well as on the part the words
// sit in. The part's setting holds it; a Custom CSS rule on the root would reach no words of the block's own and only leak into
// what the block prints from elsewhere (a menu's panels, whose own words are set on their own blocks).
//
// textHome( { db, rec, node, reads, target, cal, prop, state } )   the setting that holds the property for the root's words, or null:
//   the property is a text property at rest, read on the root; at every width read the draft element has no words directly inside it
//   (`textLines`, lib/fill-read-collect.mjs), or a part of this node reads those same words; and the node holds a setting painting that property on a part below the root that this
//   node reads.
//
// wordsReach( { cal, attr, prop, target, targets, readAt, widths } )   whether a text property read on a part a setting only
//   reaches (an inherited value) is that setting's to hold: the part holds words of its own at every width it is read, the
//   setting sits on a part (a root setting also reaches the words of the blocks inside the root) and reaches it (calibration's
//   `reaches`), and every other element of the node holding words that the setting reaches
//   either has a setting of its own for the property or shows the same value in the draft. The draft's words decide the look;
//   the element the setting sits on, around the words with none of its own (a menu row's link around its number and its
//   label), shows its own value nowhere.
import { candidates } from './db.mjs';
import { LOOSE } from './resolve.mjs';
import { paintedProps } from './css-families.mjs';
import { INHERITED } from './calibrate-props.mjs';

const isSet = ( v ) => undefined !== v && null !== v && '' !== v && ! ( 'object' === typeof v && ! Object.keys( v ).length );

export function textHome( { db, rec, node, reads, target, cal, prop, state = null } ) {
	if ( state || '' !== ( target?.slot ?? '' ) || ! INHERITED.includes( prop ) ) {
		return null;
	}
	const below = rec.targets.filter( ( t ) => t.slot );
	const at = Object.values( reads.widths || {} ).filter( ( w ) => w?.[ target.id ] && ! w[ target.id ].missing );
	const onPart = ( w ) => ! w[ target.id ].textLines || below.some( ( t ) => w[ t.id ] && ! w[ t.id ].missing && w[ t.id ].words === w[ target.id ].words );
	if ( ! at.length || ! at.every( onPart ) ) {
		return null;
	}
	const parts = new Set( below.map( ( t ) => LOOSE( t.slot ) ) );
	const home = candidates( db, rec.name, prop, null ).find( ( r ) => {
		const c = cal?.settings?.[ r.attr_name ];
		return c && isSet( node.attributes?.[ r.attr_name ] ) && ( c.slots || [ c.slot ] ).some( ( p ) => p && parts.has( LOOSE( p ) ) );
	} );
	return home?.attr_name ?? null;
}

export function wordsReach( { cal, attr, prop, target, targets, readAt, widths } ) {
	const c = cal?.settings?.[ attr ];
	const reach = new Set( ( c?.reaches ?? [] ).map( LOOSE ) );
	const reads = ( t ) => widths.map( ( w ) => readAt( t.id, w ) ).filter( ( s ) => s && ! s.missing );
	const here = reads( target );
	// A setting on the block's root reaches the words of the blocks inside it too, which no read of this node covers.
	if ( ! c || ( c.slots || [ c.slot ] ).includes( '' ) || ! reach.has( LOOSE( target.slot ) ) || ! here.length || ! here.every( ( s ) => s.textLines ) ) {
		return false;
	}
	const owned = ( slot ) => Object.values( cal.settings ).some( ( o ) => o !== c && paintedProps( o ).includes( prop ) && ! o.state && ( o.slots || [ o.slot ] ).some( ( p ) => LOOSE( p ) === LOOSE( slot ) ) );
	const same = ( t ) => widths.every( ( w ) => {
		const [ a, b ] = [ readAt( t.id, w ), readAt( target.id, w ) ];
		return ! a || a.missing || ! b || b.missing || a.styles?.[ prop ] === b.styles?.[ prop ];
	} );
	return targets.filter( ( t ) => t !== target && reach.has( LOOSE( t.slot ) ) && reads( t ).some( ( s ) => s.textLines ) && ! owned( t.slot ) ).every( same );
}
