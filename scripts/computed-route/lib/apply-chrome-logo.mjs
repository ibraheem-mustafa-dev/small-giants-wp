// Chrome rules, logo: the animated SVG logo. Its part animation is read from the draft's animation records of the inlined
// SVG's parts drawn on the logo's element or an element around it (lib/svg-parts-from-records.mjs), against the SVG the draft
// puts into the logo (the file injected under the logo's element, else the injected file holding the ids of the most records):
// the inline switch, the parts, the trigger and the hover cooldown. sgs/responsive-logo takes them under its own names,
// sgs/nav-drawer under its `chromeLogo` names. The drawer's logo replays on every open (the draft replays its entrance each
// time the drawer opens), so its trigger is every-visible. A draft logo drawn as a picture (an `img` at every width it is
// read at) has no parts a page can animate, so it gets no row at all. A record no part expresses is a no-setting row.
import { settle } from './apply-chrome-records.mjs';
import { markupId, svgIdsOf, svgPartsFromRecords, svgPartsVocabulary, svgRecordsAround } from './svg-parts-from-records.mjs';

const OWN = { inlineSvg: 'inlineSvg', svgParts: 'svgParts', svgPartsTrigger: 'svgPartsTrigger', svgPartsHoverCooldown: 'svgPartsHoverCooldown' };
const DRAWER = { inlineSvg: 'chromeLogoInlineSvg', svgParts: 'chromeLogoSvgParts', svgPartsTrigger: 'chromeLogoSvgPartsTrigger', svgPartsHoverCooldown: 'chromeLogoSvgPartsHoverCooldown' };

// The logo blocks logoRule writes and each one's inline-SVG switch. Where the draft's records animate the logo's SVG parts
// this stage owns the switch and the parts' motion, hover rate included: Fill leaves them (lib/fill-injected-svg.mjs,
// lib/fill-motion.mjs).
export const LOGO_INLINE = { 'sgs/responsive-logo': OWN.inlineSvg, 'sgs/nav-drawer': DRAWER.inlineSvg };

const ids = ( markup ) => new Set( [ ...String( markup ?? '' ).matchAll( /\sid="([^"]+)"/g ) ].map( ( m ) => m[ 1 ] ) );
const holds = ( markup, r ) => svgIdsOf( r ).every( ( id ) => ids( markup ).has( markupId( markup, id ) ) );

// The SVG the draft puts into the logo: a file injected on the logo's element or inside it, else the injected file that holds
// every id of the most records (the first by name among equals). { source, markup } or null.
export function logoMarkup( { elements, key, injected, records } ) {
	const byKey = new Map( ( elements || [] ).map( ( e ) => [ e.key, e ] ) );
	const under = ( e ) => {
		for ( let x = e; x; x = byKey.get( x.parentKey ) ) {
			if ( x.key === key ) {
				return true;
			}
		}
		return false;
	};
	const sourceOf = ( e ) => Object.values( e.injected || {} ).find( ( v ) => v?.source )?.source ?? null;
	const own = ( elements || [] ).filter( ( e ) => under( e ) ).map( sourceOf ).find( ( s ) => s && injected?.[ s ] );
	if ( own ) {
		return { source: own, markup: injected[ own ] };
	}
	// Another SVG of the draft (a hero drawing a copy of the logo's sun and mountain) may hold some of the records' ids: the
	// logo's file is the one holding the ids of the most records, the first by name among equals.
	const held = ( s ) => records.filter( ( r ) => holds( injected[ s ], r ) ).length;
	const any = Object.keys( injected || {} ).sort().reduce( ( best, s ) => ( held( s ) > ( best ? held( best ) : 0 ) ? s : best ), null );
	return any ? { source: any, markup: injected[ any ] } : null;
}

export function logoRule( { block, target, saved, draft, records, clientData, surface } ) {
	if ( target.slot || ! LOGO_INLINE[ block ] ) {
		return [];
	}
	const read = Object.values( draft ?? {} ).filter( Boolean );
	if ( read.length && read.every( ( f ) => 'img' === f.tag ) ) {
		return [];
	}
	const elements = clientData?.inventories?.[ surface?.name ] ?? [];
	const around = svgRecordsAround( records, elements, target.tpl );
	if ( ! around.length ) {
		return [ { status: 'no-setting', prop: 'svgParts', why: `the draft has no animation record of an inlined SVG's parts on ${ target.tpl } or an element around it, so no part animation to write` } ];
	}
	const svg = logoMarkup( { elements, key: target.tpl, injected: clientData?.injectedSvgs, records: around } );
	if ( ! svg ) {
		return [ { status: 'no-setting', prop: 'svgParts', why: `no SVG the draft injects holds the ids ${ [ ...new Set( around.flatMap( svgIdsOf ) ) ].join( ', ' ) } that ${ around.map( ( r ) => r.id ).join( ', ' ) } animate` } ];
	}
	const mine = around.filter( ( r ) => holds( svg.markup, r ) );
	const { parts, trigger, hoverCooldown, refused } = svgPartsFromRecords( mine, svg.markup, svgPartsVocabulary() );
	const rows = refused.map( ( x ) => ( { status: 'no-setting', prop: 'svgParts', why: x.why } ) );
	if ( ! parts.length ) {
		return rows;
	}
	const drawer = 'sgs/nav-drawer' === block;
	const name = drawer ? DRAWER : OWN;
	const writes = [
		{ attr: name.inlineSvg, value: true },
		{ attr: name.svgParts, value: parts },
		...( trigger ? [ { attr: name.svgPartsTrigger, value: drawer ? 'every-visible' : trigger } ] : [] ),
		...( null !== hoverCooldown ? [ { attr: name.svgPartsHoverCooldown, value: hoverCooldown } ] : [] ),
	];
	return [ settle( { prop: 'svgParts', why: `${ target.tpl } draws the animated logo (${ svg.source }: ${ mine.map( ( r ) => r.id ).join( ', ' ) })`, saved, writes, record: mine[ 0 ].id } ), ...rows ];
}
