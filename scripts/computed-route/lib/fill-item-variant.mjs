// The variant a list's item block draws every drawn field in (Spec 48 FR-48-82 item children, R205). A block with several ways of
// drawing one item (sgs/testimonial's `variant`) prints each content setting in only some of them: the headline (`summaryPhrase`)
// and the date (`reviewDate`) in the review-card variant, never in classic-card or minimal-quote. Presence evidence cannot choose
// for them: the setting record's presence entries list only the parts the default render held, so a slide whose draft draws a
// headline and a date matched no entry and kept the block's default, which printed neither. The block says which settings each
// variant owns (`supports.sgs.variants`, in the framework DB's `block_supports` row `sgs`) and which parts a variant leaves out
// (`supports.sgs.elements.<part>.absentIn`, the part named like the setting: `reviewerRole` is `reviewer-role`), so the variant
// covering every owned setting the items write, and hiding none of the others, is read from the block, never from a table here.
import { variantInfo } from './db.mjs';
import { absentPart } from './resolve.mjs';

const kebab = ( name ) => String( name ).replace( /([a-z0-9])([A-Z])/g, '$1-$2' ).toLowerCase();
const filled = ( v ) => ( 'string' === typeof v ? '' !== v.trim() : 'number' === typeof v ? 0 !== v : true === v );

// A block's variant facts from the framework DB: { attr, variants: { value: [ owned setting ] }, absentIn: { part: [ value ] } },
// or null for a block with no variant setting or no declared ownership.
export function variantSpec( db, block ) {
	let attr = null;
	let sgs = {};
	try {
		attr = variantInfo( db, block ).variantAttr;
		sgs = attr ? JSON.parse( db.prepare( 'SELECT support_value FROM block_supports WHERE block_slug = ? AND support_name = ?' ).get( block, 'sgs' )?.support_value ?? '{}' ) : {};
	} catch ( e ) {
		// A database without the variant tables (a test's minimal one) declares no variants.
		if ( /no such table/.test( e.message ) ) {
			return null;
		}
		throw e;
	}
	if ( ! attr || ! sgs?.variants || 0 === Object.keys( sgs.variants ).length ) {
		return null;
	}
	return { attr, variants: sgs.variants, absentIn: Object.fromEntries( Object.entries( sgs.elements || {} ).filter( ( [ , e ] ) => Array.isArray( e?.absentIn ) ).map( ( [ part, e ] ) => [ part, e.absentIn ] ) ) };
}

// The variant the node prints in: its own, its parent's (a slider hands it down), else the block's first listed.
export function variantOf( db, rec, flat, nodes ) {
	const spec = variantSpec( db, rec.name );
	if ( ! spec ) {
		return null;
	}
	const above = nodes[ rec.parent ];
	return flat[ rec.index ].attributes?.[ spec.attr ] || ( above && flat[ above.index ].attributes?.[ spec.attr ] ) || Object.keys( spec.variants )[ 0 ];
}

// The node's calibration without the settings of the parts its variant leaves out (lib/resolve.mjs::absentPart). The
// resolver and every other pass read a setting through this view and take none it does not hold, so none writes one that prints a rule
// matching nothing. Built once per calibration and variant.
const present = new WeakMap();
export function withoutAbsent( cal, db, block, variant ) {
	if ( ! cal?.settings || ! variant ) {
		return cal;
	}
	const byVariant = present.get( cal ) || new Map();
	present.set( cal, byVariant );
	if ( ! byVariant.has( variant ) ) {
		const absent = new Set( db.prepare( 'SELECT attr_name, css_element FROM block_attributes WHERE block_slug = ?' ).all( block ).filter( ( r ) => absentPart( block, r.css_element, variant ) ).map( ( r ) => r.attr_name ) );
		byVariant.set( variant, absent.size ? { ...cal, settings: Object.fromEntries( Object.entries( cal.settings ).filter( ( [ a ] ) => ! absent.has( a ) ) ) } : cal );
	}
	return byVariant.get( variant );
}

// The variant to write: { value } when the held variant leaves a drawn setting unprinted and exactly one variant prints all of them,
// { note } when none or several do (nothing is written), null when the held variant already prints them all or no variant-owned
// setting is drawn. spec: variantSpec; written: the settings the items (and the template) hold, { name: value }; held: the
// variant the slide or its slider holds ('' is the block's first listed variant, its default).
export function coveringVariant( { spec, written, held = '' } ) {
	const owners = ( name ) => Object.entries( spec.variants ).filter( ( [ , owned ] ) => owned.includes( name ) ).map( ( [ value ] ) => value );
	const drawn = Object.keys( written ).filter( ( name ) => filled( written[ name ] ) );
	const needed = drawn.filter( ( name ) => owners( name ).length );
	if ( ! needed.length ) {
		return null;
	}
	const prints = ( value ) => needed.every( ( n ) => owners( n ).includes( value ) ) && ! drawn.some( ( n ) => spec.absentIn[ kebab( n ) ]?.includes( value ) );
	const current = held || Object.keys( spec.variants )[ 0 ];
	if ( prints( current ) ) {
		return null;
	}
	const fits = Object.keys( spec.variants ).filter( prints );
	if ( 1 === fits.length ) {
		return { value: fits[ 0 ], note: `${ spec.attr } is ${ JSON.stringify( fits[ 0 ] ) }: the draft's items draw ${ needed.join( ', ' ) }, which ${ JSON.stringify( current ) } does not print` };
	}
	return { note: `${ spec.attr } ${ JSON.stringify( current ) } does not print ${ needed.join( ', ' ) } and ${ fits.length ? `${ fits.join( ', ' ) } fit equally` : 'no variant prints them all with the other settings the items hold' }; none written` };
}
