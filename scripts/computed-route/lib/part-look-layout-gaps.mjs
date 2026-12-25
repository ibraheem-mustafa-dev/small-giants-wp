// The layout a draft states inside a surface's parts that no setting holds (Spec 48 FR-48-135), listed for a person and never written: a
// row of buttons that wraps on a phone, a column's gap, the side its children sit on. Two kinds of element can state one:
//   - a located part, when no setting of any part read from the same element holds the property;
//   - an element no locator names, between two located parts (inside one, around another): the block draws that place itself, and with no
//     locator nothing else in the route can say so.
// An element another node of the tree was read from is that node's to lay out (unownedGaps). A value that is the CSS initial, or that lays out
// nothing there (a gap round one child, a wrap that never happens), is no gap.
//
// readHolders runs in the draft page beside findPartsInPage; layoutGaps is pure.
import fs from 'node:fs';
import path from 'node:path';

export const LAYOUT_PROPS = [ 'align-items', 'align-self', 'justify-content', 'gap', 'flex-wrap' ];
// The settings' properties that hold each: a gap is held by either axis's setting.
const HOLDS = { gap: [ 'gap', 'row-gap', 'column-gap' ] };
const NOTHING = { 'align-items': /^(normal|stretch)$/, 'align-self': /^(auto|normal|stretch)$/, 'justify-content': /^(normal|flex-start|start|left|stretch)$/, gap: /^(normal|0px|0px 0px|normal normal)$/, 'flex-wrap': /^nowrap$/ };

// In page. items: [ { part, selector } ]. Returns [ { parts (located on it), inside, around (located parts round and in it), named, tag, words,
// layout: { property: value } } ] for each located element and each element between two located ones that lays out something.
export const layoutInPage = ( { items, keyOf } ) => {
	const draftKeyOf = new Function( `return ( ${ keyOf } )` )();
	const parts = new Map();
	for ( const { part, selector } of items ) {
		const el = document.querySelector( selector );
		el && parts.set( el, [ ...( parts.get( el ) || [] ), part ] );
	}
	const between = new Map();
	for ( const [ el, names ] of parts ) {
		const chain = [];
		let at = el.parentElement;
		while ( at && at !== document.body && ! parts.has( at ) ) {
			chain.push( at );
			at = at.parentElement;
		}
		if ( at && parts.has( at ) ) {
			chain.forEach( ( c ) => between.set( c, { inside: parts.get( at ), around: [ ...( between.get( c )?.around || [] ), ...names ] } ) );
		}
	}
	const lays = ( s ) => /flex|grid/.test( s.display );
	const drawn = ( n ) => ( 3 === n.nodeType ? '' !== n.textContent.trim() : 1 === n.nodeType && 'none' !== getComputedStyle( n ).display && ! /^(absolute|fixed)$/.test( getComputedStyle( n ).position ) );
	const one = ( el ) => {
		const s = getComputedStyle( el );
		const many = [ ...el.childNodes ].filter( drawn ).length > 1;
		const layout = {};
		if ( lays( s ) && many ) {
			layout[ 'align-items' ] = s.alignItems;
			layout[ 'justify-content' ] = s.justifyContent;
			layout.gap = s.rowGap === s.columnGap ? s.rowGap : `${ s.rowGap } ${ s.columnGap }`;
			/flex/.test( s.display ) && ( layout[ 'flex-wrap' ] = s.flexWrap );
		}
		el.parentElement && lays( getComputedStyle( el.parentElement ) ) && ( layout[ 'align-self' ] = s.alignSelf );
		return layout;
	};
	const row = ( el, extra ) => ( { named: el.hasAttribute( 'data-dc-tpl' ) ? draftKeyOf( el ) : null, tag: el.tagName.toLowerCase(), words: el.textContent.replace( /\s+/g, ' ' ).trim().slice( 0, 60 ), layout: one( el ), ...extra } );
	return [
		...[ ...parts ].map( ( [ el, names ] ) => row( el, { parts: names } ) ),
		...[ ...between ].map( ( [ el, at ] ) => row( el, { parts: [], inside: [ ...new Set( at.inside ) ], around: [ ...new Set( at.around ) ] } ) ),
	];
};

// The layout elements of one page read. found: findPartsInPage's answer ({ part: [ instance ] }); selectorOf( key ): an instance's CSS selector
// (lib/part-look-run.mjs passes its own).
export async function readHolders( { page, found, keyOf, selectorOf } ) {
	const items = Object.entries( found ).flatMap( ( [ part, list ] ) => list.map( ( i ) => ( { part, selector: selectorOf( i.key ) } ) ) ).filter( ( i ) => i.selector );
	return items.length ? page.evaluate( layoutInPage, { items, keyOf } ) : [];
}

// holders: { width: readHolders' answer }; rows: the block's settings (framework DB rows).
// Returns [ { part (null for an element no locator names), inside, around, element, tag, words, property, draft: { width: value } } ], one row
// per element and property (the copies of a repeated element are one).
export function layoutGaps( { holders = {}, rows = [] } ) {
	const held = new Map();
	for ( const r of rows.filter( ( x ) => x.css_element && ! x.css_state ) ) {
		String( r.css_property ?? '' ).split( ',' ).forEach( ( p ) => held.set( r.css_element, ( held.get( r.css_element ) || new Set() ).add( p.trim() ) ) );
	}
	const out = new Map();
	for ( const [ width, list ] of Object.entries( holders ) ) {
		for ( const h of list ) {
			for ( const property of LAYOUT_PROPS ) {
				const value = h.layout[ property ];
				if ( ! value || NOTHING[ property ].test( value ) || h.parts.some( ( p ) => ( HOLDS[ property ] || [ property ] ).some( ( q ) => held.get( p )?.has( q ) ) ) ) {
					continue;
				}
				const id = `${ h.named?.replace( /#\d+$/, '' ) ?? `${ h.tag } ${ h.words }` }|${ h.parts.join( ',' ) }|${ property }`;
				const row = out.get( id ) ?? out.set( id, { part: h.parts.join( ', ' ) || null, inside: h.inside ?? [], around: h.around ?? [], element: h.named, tag: h.tag, words: h.words, property, draft: {} } ).get( id );
				row.draft[ width ] ??= value;
			}
		}
	}
	return [ ...out.values() ];
}

// The rows of layoutGaps no node of the tree lays out: `flat` the tree's nodes in order, each naming the draft element it was read from
// (`draftRef`) and those of its slots (`draftSlots`).
export function unownedGaps( gaps, flat ) {
	const owned = new Set( flat.flatMap( ( n ) => [ n?.draftRef?.tpl, ...Object.values( n?.draftSlots || {} ).map( ( f ) => f?.tpl ) ] ).filter( Boolean ) );
	return gaps.filter( ( g ) => g.part || ! owned.has( g.element ) );
}

// The run's line over its surfaces' Fill reports, or null when every layout has a setting. runs: [ { key, out (the Fill run folder) } ].
export function layoutGapsLine( runs ) {
	const counts = runs.map( ( { key, out } ) => {
		const file = path.join( out, 'fill-report.json' );
		return [ key, fs.existsSync( file ) ? ( JSON.parse( fs.readFileSync( file, 'utf8' ) ).layoutGaps || [] ).length : 0 ];
	} ).filter( ( [ , n ] ) => n );
	return counts.length ? `layout no setting holds: ${ counts.reduce( ( n, [ , c ] ) => n + c, 0 ) } (${ counts.map( ( [ k, n ] ) => `${ k } ${ n }` ).join( ', ' ) }), listed in each Fill report under "Layout no setting holds"` : null;
}
