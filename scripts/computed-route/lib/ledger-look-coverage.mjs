// Whether the clone ledger reads every property a visitor sees painted (Spec 48 FR-48-45, the group sweep): the properties the draft inventory records an
// element painting (lib/skeleton-inventory.mjs: RESOLVED, PAINT_INITIAL, PAINT_CURRENT_COLOUR) and the properties the framework DB's settings paint
// (block_attributes.css_property), each against the list the ledger reads on every paired element (lib/ledger-page.mjs::LOOK_PROPS). A property with a
// shorthand is read when all its longhands are. The DB's properties that are not a painted look are named by the reason they are read another way, so a
// new painted property in the DB shows here as unread until the ledger reads it or the list below says why not.
import { RESOLVED, PAINT_INITIAL, PAINT_CURRENT_COLOUR } from './skeleton-inventory.mjs';
import { longhandsOf } from './css-families.mjs';
import { listedProperties } from './db.mjs';

// The width and height are read as the element's box (a `w` and `h` row), not as a style.
export const BOX_PROPS = [ 'width', 'height' ];

// The DB's setting properties that paint no look of their own, and how each is read instead.
export const READ_ANOTHER_WAY = {
	'places or sizes boxes (the box and place rows, the layout signature)': [ 'align-content', 'align-self', 'flex-basis', 'flex-direction', 'flex-wrap', 'flex', 'grid-auto-columns', 'grid-auto-rows', 'grid-column', 'grid-template-areas', 'grid-template-columns:count', 'grid-template-columns:min', 'grid-template-rows', 'justify-items', 'max-height', 'min-width', 'order', 'columns', 'writing-mode', 'translate-y' ],
	'motion (the transition and animation rows, the entrance sampler)': [ 'animation', 'transition' ],
	'scrolling behaviour (the accordion scroll reading, lib/motion-behaviour-settings.mjs)': [ 'scroll-margin-top' ],
	'a custom property or a framework setting with no CSS property': [ '--sgs-card-grid-columns', 'rule', 'tag' ],
	'the pseudo-element layers (PSEUDO_PROPS)': [ 'content' ],
	'the icon reads (icon-fill, icon-stroke, icon-stroke-width, icon-stroke-dasharray)': [ 'fill', 'stroke', 'stroke-dasharray', 'stroke-width' ],
	'the shadow colour parts of box-shadow and text-shadow': [ 'box-shadow-color', 'text-shadow-color' ],
};
const OTHER = new Set( Object.values( READ_ANOTHER_WAY ).flat() );

// The painted properties the records and the DB name: [ { property, from } ].
export function paintedProperties( db ) {
	const out = new Map();
	const add = ( p, from ) => ! out.has( p ) && out.set( p, from );
	[ ...RESOLVED, ...Object.keys( PAINT_INITIAL ), ...PAINT_CURRENT_COLOUR, 'color', 'min-height' ].forEach( ( p ) => add( p, 'the draft inventory records it' ) );
	for ( const r of db.prepare( 'SELECT DISTINCT css_property FROM block_attributes WHERE css_property IS NOT NULL' ).all() ) {
		for ( const p of listedProperties( r.css_property ) ) {
			! p.startsWith( 'input:' ) && ! OTHER.has( p ) && add( p, 'a block setting paints it (block_attributes.css_property)' );
		}
	}
	return [ ...out ].map( ( [ property, from ] ) => ( { property, from } ) );
}

// The painted properties `look` (LOOK_PROPS) does not read: neither the property nor all of its longhands.
export function unreadPainted( look, painted ) {
	const have = new Set( [ ...look, ...BOX_PROPS ] );
	return painted.filter( ( { property } ) => {
		if ( have.has( property ) ) {
			return false;
		}
		const parts = longhandsOf( property );
		return ! ( parts.length && parts.every( ( x ) => have.has( x ) ) && ! parts.includes( property ) );
	} );
}
