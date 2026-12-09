// The catalogue step's pick groups (Spec 48 FR-48-92, Spec 27 FR-27-PS1): each `picks` entry of a catalogue product
// (lib/catalogue-picks.mjs) is an attribute of the product that creates no variations, with the record's terms, and its flags
// in the product's `_sgs_attribute_flags`, written through the plugin's own sanitiser (`SGS\Blocks\sgs_picks_sanitise_flags`)
// under `SGS\Blocks\Configurator_Groups::FLAGS_META`, so the buy box's Pick a set mode reads them as the product's
// pick-several group. Only a product the route made (or makes now) is written; another author's product keeps its own groups
// and flags, and a note names what it lacks. Pure: the catalogue product and the site's read of it in, what it lacks out.
// The write is lib/site-build-catalogue-php.mjs (`$sgs_picks`).
import { slugify } from './catalogue-read.mjs';
import { decodeName } from './site-build-catalogue-facets.mjs';

const taxOf = ( slug ) => `pa_${ slug }`;

// The flags one pick group writes, as the plugin stores them (startWith is the term's slug).
export const flagsOf = ( g ) => ( { multi: true, least: g.least, most: g.most, overflow: g.overflow, startWith: g.startWith ? slugify( g.startWith ) : '', share: g.share } );

const same = ( a, b ) => Boolean( a ) && Boolean( b ) && Object.keys( a ).every( ( k ) => String( a[ k ] ) === String( b[ k ] ) );

// What a found product lacks of its record's pick groups: [ text ], empty when it holds them all, the record has none or the read
// gathered none. `s` is the
// read: `attributes` (every attribute taxonomy), `variationAttributes`, `attributeTerms` and `pickFlags` (null when the site's
// plugin has no Pick a set rules, whose flags are then not compared).
export function pickLacks( p, s ) {
	const out = [];
	// A read from before the step gathered pick groups (no `pickFlags` key) holds no detail to compare.
	for ( const g of s && 'pickFlags' in s ? p.picks || [] : [] ) {
		const tax = taxOf( g.slug );
		const has = ( s.attributes || [] ).includes( tax ) && ! ( s.variationAttributes || [] ).includes( tax );
		const got = ( s.attributeTerms?.[ tax ] || [] ).map( decodeName );
		const names = g.options.map( ( o ) => o.term ).filter( ( n ) => ! got.includes( n ) );
		if ( ! has ) {
			out.push( `the pick group ${ g.label } (${ g.options.map( ( o ) => o.term ).join( '/' ) })` );
		} else if ( names.length ) {
			out.push( `${ names.join( '/' ) } on its ${ g.label } pick group` );
		}
		if ( null !== s.pickFlags && ! same( flagsOf( g ), s.pickFlags?.[ tax ] ) ) {
			out.push( `the Pick a set flags of ${ tax } (${ Object.entries( flagsOf( g ) ).map( ( [ k, v ] ) => `${ k } ${ v }` ).join( ', ' ) })` );
		}
	}
	return out;
}

// The notes for a found product: a product the route did not make keeps its own groups; a site whose plugin has no Pick a set
// rules cannot take the flags.
export function pickNotes( p, s, route ) {
	const lacks = pickLacks( p, s );
	if ( ! lacks.length ) {
		return [];
	}
	if ( ! route ) {
		return [ `${ p.draftId }: product ${ s.id } (SKU ${ s.sku || 'none' }) was not made by the route, so it keeps its own pick groups; it lacks ${ lacks.join( ', ' ) }` ];
	}
	return null === s.pickFlags ? [ `${ p.draftId }: the site's sgs-blocks has no Pick a set rules (SGS\\Blocks\\sgs_picks_sanitise_flags), so the flags of its pick groups are not written` ] : [];
}

// The words a pack tile prints from its term, read from the record's pack attribute: { badge, description }, each only where the
// record has one.
const tileWords = ( o ) => Object.fromEntries( [ [ 'badge', o.badge || '' ], [ 'description', o.note || '' ] ].filter( ( [ , v ] ) => v ) );

// What a found product's pack tiles lack of the record (Spec 27 FR-27-PS1): [ text ], one per term missing a word the record has.
// A term already holding a word keeps it (the write fills only an empty one), and a read from before the step gathered the tiles
// (no `packTerms` key) compares nothing.
export function packTileLacks( p, s ) {
	const pack = ( p.attributes || [] ).find( ( a ) => a.packSize );
	if ( ! pack || ! s || ! ( 'packTerms' in s ) ) {
		return [];
	}
	const held = Object.fromEntries( Object.entries( s.packTerms || {} ).map( ( [ k, v ] ) => [ decodeName( k ), v ] ) );
	return pack.options.flatMap( ( o ) => {
		const want = Object.entries( tileWords( o ) ).filter( ( [ k ] ) => ! held[ o.term ]?.[ k ] );
		return want.length ? [ `the ${ want.map( ( [ k, v ] ) => `${ k } ${ v }` ).join( ', ' ) } of its ${ o.term } pack tile` ] : [];
	} );
}
