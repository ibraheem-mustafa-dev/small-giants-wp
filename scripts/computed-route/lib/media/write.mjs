// Spec 49 section 11, Stage B: the route's writer. The draft's visible media at 375, 768 and 1440 (lib/fill-read-collect.mjs
// `media`) becomes one Source per slot, written in the slot schema's shape: kind per device from the visible element, a
// Source with its attachment and width, height and mime (FR-49-16), Decorative for `alt=""`, Alt otherwise. Nothing here
// names an attribute: the slot (lib/media/slots.mjs) does, from the block's own declaration.
import { slotFromReads } from './index.mjs';
import { placement } from './absorb.mjs';
import { mimeOf, kindOfTag } from './kind-per-width.mjs';
import { pickSlot } from './slots.mjs';
import fs from 'node:fs';
import path from 'node:path';
import { BLOCKS_DIR } from '../resolve.mjs';

// The slot schema's responsive keys (a per-device Ratio or Height object, not one value): slotFromReads reads which keys are per device from it.
let schema = null;
const slotSchema = () => ( schema ||= JSON.parse( fs.readFileSync( path.join( BLOCKS_DIR, '..', '..', 'schemas', 'media-slot.schema.json' ), 'utf8' ) ) );

// The sizing a draft media element states that the block's slot holds beside its Source (Spec 49 section 11 rows 2 and 3,
// lib/media/style-rows.mjs and fill-height.mjs): the ratio, the height and the min height (the floor of a box whose height is the
// layout's); every other style row of the element is the universal property route's (never written twice). The sizing written is
// the writer's own decision (`decided`): no styling answer of the property route changes it (lib/fill-prop.mjs::OWNED).
const SIZING = [ 'ratio', 'height', 'minHeight' ];
// The slot keys lib/media/style-rows.mjs reads from an element's computed styles: the universal property route writes those looks.
const PROPERTY_ROUTE = [ 'fit', 'focal', 'shape', 'radius', 'filter', 'colour', 'greyscale', 'borderWidth', 'borderStyle', 'borderColour', 'boxShadow', 'padding', 'opacity', 'blend', 'order', 'alignment' ];

const WIDTHS = [ 1440, 768, 375 ];
const TIER = { 1440: 'desktop', 768: 'tablet', 375: 'mobile' };
const escapeText = ( s ) => String( s ).replace( /&/g, '&amp;' ).replace( /</g, '&lt;' ).replace( />/g, '&gt;' );
const unset = ( v ) => undefined === v || null === v || '' === v || false === v || 0 === v || ( 'object' === typeof v && 0 === Object.keys( v ).length );

// An inline svg read off the draft's page, as a Source holds it: without the draft's `data-` stamps, and without the box its
// root states inline (width, height, display), which the block sizes (a block prints no inline size).
export const drawnMarkup = ( markup ) => String( markup )
	.replace( /\sdata-[\w-]+="[^"]*"/g, '' )
	.replace( /^(<svg\b[^>]*?)\sstyle="([^"]*)"/, ( all, head, style ) => {
		const kept = style.split( ';' ).map( ( d ) => d.trim() ).filter( ( d ) => d && ! /^(?:width|height|display)\s*:/i.test( d ) );
		return kept.length ? `${ head } style="${ kept.join( '; ' ) };"` : head;
	} );

/**
 * One attachment as a Source entry (a list item's picture, section 8.3): the attachment's id and URL with the file's mime.
 *
 * @param {Object} hit Media-map entry { id, url, width?, height? }.
 * @return {Object} { desktop: { kind, id, url, mime, width?, height? } }.
 */
export function itemSource( hit ) {
	const entry = { kind: 'image', id: hit.id, url: hit.url };
	const mime = mimeOf( hit.url );
	mime && ( entry.mime = mime );
	hit.width > 0 && hit.height > 0 && ( entry.width = hit.width, entry.height = hit.height );
	return { desktop: entry };
}

/**
 * @param {Object} o
 * @param {Object[]} o.slots Block media slots (slots.mjs::blockMediaSlots).
 * @param {Object} o.attributes What the node already holds.
 * @param {Object} o.reads { 1440: [media], 768: [media], 375: [media] }: the media showing at each width.
 * @param {Function} o.resolve ( src ) => { hit } | { reason } | { stock... }: the uploaded attachment for a draft address.
 * @param {Object|null} o.fact Fact record { alt, ratio }.
 * @param {string|null} o.caption The figcaption's words.
 * @return {{writes:Object[], unmapped:Object[], notes:string[], checks:Object[], decided?:Object}} Fill's decisions; `decided` holds
 *     the sizing settings written ({ attr: value }), left out when none is.
 */
export function mediaWrites( { slots, attributes = {}, reads, resolve, fact = null, caption = null } ) {
	const out = { writes: [], unmapped: [], notes: [], checks: [], decided: {} };
	const gap = ( value, reason ) => out.unmapped.push( { property: 'image', value, slot: '', reason } );
	const put = ( attr, value ) => {
		if ( unset( attributes[ attr ] ) ) {
			out.writes.push( { attr, value, merge: 'replace' } );
		} else if ( JSON.stringify( attributes[ attr ] ) !== JSON.stringify( value ) ) {
			out.notes.push( `${ attr } holds ${ JSON.stringify( attributes[ attr ] ) }; the draft media is ${ JSON.stringify( value ) }` );
		}
	};
	const groups = {};
	for ( const w of WIDTHS ) {
		for ( const m of reads?.[ w ] || [] ) {
			const g = placement( m.element );
			( groups[ g ] ||= { [ 1440 ]: [], [ 768 ]: [], [ 375 ]: [] } )[ w ].push( m );
		}
	}
	for ( const [ group, perWidth ] of Object.entries( groups ) ) {
		const label = perWidth[ 1440 ][ 0 ]?.src || WIDTHS.flatMap( ( w ) => perWidth[ w ] ).find( ( m ) => m.src )?.src || group;
		const crowded = WIDTHS.find( ( w ) => perWidth[ w ].length > 1 );
		const all = WIDTHS.flatMap( ( w ) => perWidth[ w ] );
		const { slot, reason } = pickSlot( slots, group, [ ...new Set( all.map( ( m ) => kindOfTag( m.tag ) ).filter( Boolean ) ) ] );
		if ( ! slot ) {
			// Media a descendant block draws is no gap of this one: only the node's own element names it.
			all.some( ( m ) => m.own ) && gap( label, reason );
			continue;
		}
		if ( crowded ) {
			gap( label, `${ perWidth[ crowded ].length } ${ group } elements show at ${ crowded }px and ${ slot.source } holds one` );
			continue;
		}
		const visible = Object.fromEntries( WIDTHS.map( ( w ) => [ w, perWidth[ w ][ 0 ] || null ] ) );
		const drawn = ( v ) => ( v?.markup ? { ...v, markup: drawnMarkup( v.markup ) } : v );
		const composed = slotFromReads( { reads: Object.fromEntries( WIDTHS.map( ( w ) => [ w, { visible: drawn( visible[ w ] ), element: visible[ w ]?.element?.declared ? visible[ w ].element : undefined } ] ) ), schema: slotSchema() } );
		out.notes.push( ...composed.notes );
		const source = {};
		const tierWidth = Object.fromEntries( WIDTHS.map( ( w ) => [ TIER[ w ], w ] ) );
		for ( const [ tier, entry ] of Object.entries( composed.slot.source || {} ) ) {
			const v = visible[ tierWidth[ tier ] ];
			if ( 'none' === entry.kind || 'embed' === entry.kind ) {
				source[ tier ] = entry;
			} else if ( 'svg' === entry.kind ) {
				v?.markup ? ( source[ tier ] = { kind: 'svg', markup: drawnMarkup( v.markup ) } ) : gap( label, `the ${ tier } inline SVG has no readable markup` );
			} else {
				const r = resolve( entry.url );
				if ( ! r.hit ) {
					// A narrower device left out inherits the wider device's file (the Source cascade), so the gap says so.
					gap( entry.url, 'desktop' === tier ? r.reason : `${ r.reason }; until it is uploaded, ${ tier } shows the wider device's file` );
					continue;
				}
				source[ tier ] = { ...entry, id: r.hit.id, url: r.hit.url };
				! source[ tier ].width && r.hit.width > 0 && r.hit.height > 0 && ( source[ tier ].width = r.hit.width, source[ tier ].height = r.hit.height );
				if ( entry.poster ) {
					const p = resolve( entry.poster.url );
					p.hit ? ( source[ tier ].poster = { id: p.hit.id, url: p.hit.url } ) : gap( entry.poster.url, p.reason );
				}
				const seen = out.checks.find( ( c ) => c.attr === slot.source );
				seen || out.checks.push( { slot: '', attr: slot.source, tier, id: r.hit.id, url: r.hit.url, asset: r.hit.asset, ratio: fact?.ratio ?? null, alt: composed.slot.alt ?? fact?.alt ?? null } );
			}
		}
		if ( ! Object.keys( source ).length ) {
			continue;
		}
		put( slot.source, source );
		SIZING.forEach( ( key ) => {
			if ( slot[ key ] && undefined !== composed.slot[ key ] ) {
				put( slot[ key ], composed.slot[ key ] );
				// Written now, or already held as the draft gives it (a rerun over a filled tree): either way the writer's own.
				( out.writes.some( ( w ) => w.attr === slot[ key ] ) || JSON.stringify( attributes[ slot[ key ] ] ) === JSON.stringify( composed.slot[ key ] ) ) && ( out.decided[ slot[ key ] ] = composed.slot[ key ] );
			}
		} );
		// A height the draft states but computes to nothing (height:100% of an indefinite parent) writes no Height, and the setting is still
		// the writer's own: held empty, so the property route cannot write the declared 100% ("Match its space") over the verdict.
		slot.height && composed.inert?.includes( 'height' ) && undefined === composed.slot.height && ( out.decided[ slot.height ] = {} );
		// What the draft states for the picture and no setting of this slot takes (a `width: auto` beside a declared height) is said,
		// never dropped. A look of the picture's own element (its fit, focal point, shape, filter, border, shadow, padding, opacity,
		// blend) is written by the universal property route from the element's computed styles, so it is no gap of this writer.
		const unwritten = Object.keys( composed.slot ).filter( ( key ) => undefined !== composed.slot[ key ] && ! [ 'source', 'alt', 'decorative', ...PROPERTY_ROUTE ].includes( key ) && ! ( SIZING.includes( key ) && slot[ key ] ) );
		unwritten.length && out.notes.push( `the draft media "${ label }" states ${ unwritten.map( ( key ) => `${ key } ${ JSON.stringify( composed.slot[ key ] ) }` ).join( ', ' ) }, which the media slot of ${ slot.source } has no setting for: not written` );
		const alt = composed.slot.alt ?? fact?.alt ?? null;
		if ( composed.slot.decorative && slot.decorative ) {
			put( slot.decorative, true );
		} else if ( alt && slot.alt ) {
			put( slot.alt, alt );
		} else {
			out.notes.push( `the draft media "${ label }" has ${ composed.slot.decorative ? 'an empty alt' : 'no alt' }, so ${ slot.alt ?? slot.source } is left as it is` );
		}
		if ( caption && 'media' === group ) {
			slot.caption ? put( slot.caption, escapeText( caption ) ) : gap( caption, `the draft figure has a figcaption and ${ slot.source }'s slot has no caption setting` );
		}
	}
	Object.keys( out.decided ).length || delete out.decided;
	return out;
}
