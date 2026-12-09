// A block whose words are printed by its parts takes a text property on the part, not on its root. A draft states such a property
// on the element around the words (a menu's text case on the <nav>), so Fill reads it on the root as well as on the part the words
// sit in. The part's setting holds it; a Custom CSS rule on the root would reach no words of the block's own and only leak into
// what the block prints from elsewhere (a menu's panels, whose own words are set on their own blocks).
//
// textHome( { db, rec, node, reads, target, cal, prop, state } )   the setting that holds the property for the root's words, or null:
//   the property is a text property at rest, read on the root; at every width read the draft element has no words directly inside it
//   (`textLines`, lib/fill-read-collect.mjs), or a part of this node reads those same words; and the node holds a setting painting that property on a part below the root that this
//   node reads.
import { candidates } from './db.mjs';
import { LOOSE } from './resolve.mjs';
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
