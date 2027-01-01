// The product page's texts that change from product to product (Spec 48 FR-48-116). A draft prints some of a product's words from its
// own record (`{{ cur.brand }}`) and some from a method over it (a spec grid row `curDims.eye + ' mm'`), so a text read from the draft at
// one product is that product's, not the page's. The inventory of the product page reads each text at every catalogue product
// (lib/skeleton-product-texts.mjs) and `classifyTexts` sorts them:
//   - the same at every product: static, nothing to bind;
//   - at every product, a field the catalogue holds (the brand, the code, a facet's terms): bound to that field, `bound`;
//   - at every product, a text no field holds: bound to a product meta the site build writes per product, `meta`;
//   - missing at some product (a branch only some products draw): `partial`, never bound, reported; inside a record branch (the
//     reader's `branches`, a control-free `sc-if` some products draw) a text that differs between the products drawing it is
//     `meta` with only their values, one that is the same at each stays typed.
// A `meta` text that holds other elements (a sentence with its numbers in a `<strong>`) also carries `part`, the run of its own words
// that changes, written as a second meta (`<meta>_part`), so the block can keep the sentence and take only that run per product.
// The meta keys and values go into catalogue.json's `texts` (`withTexts`), and `textsOf` gives one product's.
// A text that is the second line under an option of a product attribute (a size's measurements: the element sits beside the element
// that prints the option's own words, which are an option of a catalogue attribute) is the option's, and its meta key is built from the
// option's identity, `_sgs_opt_<attribute>_<option>_caption`, not from the draft's element number: the number changes when the draft is
// exported again, and the option picker (`subLabelSource` product-meta) finds the caption by the option's own slug. Such a text drawn at
// only some products (a product without that size) is still written for the products that draw it.
// A text that changes with a product's chosen option (lib/catalogue-choices.mjs) is `meta` whatever field prints it at the
// default, and also carries `variations`: each draft id's text per variation SKU.
const norm = ( s ) => String( s ?? '' ).replace( /\s+/g, ' ' ).trim();

// The product meta key for a draft element: `Root/432#2` gives `_sgs_pt_432_2`.
export const metaKeyOf = ( elementKey ) => `_sgs_pt_${ String( elementKey ).replace( /^[^/]*\//, '' ).replace( /[^a-z0-9]+/gi, '_' ).replace( /^_+|_+$/g, '' ).toLowerCase() }`;

// The part of a meta key that names an attribute or an option: lower case, every run of other characters one `_`
// (plugins/sgs-blocks/src/blocks/option-picker/sub-label-support.php::sgs_option_picker_product_caption_key builds the same).
const part = ( s ) => String( s ?? '' ).toLowerCase().replace( /[^a-z0-9]+/g, '_' ).replace( /^_+|_+$/g, '' );

// The product meta key holding one option's caption: `_sgs_opt_size_s_caption` for the attribute `size` (or `pa_size`) and the option `S`.
export const captionMetaKey = ( attribute, option ) => {
	const a = part( String( attribute ?? '' ).replace( /^pa_/i, '' ) );
	const o = part( option );
	return a && o ? `_sgs_opt_${ a }_${ o }_caption` : '';
};

// The option a caption element belongs to: { attribute (slug), value (the option's term) } when the element's siblings include exactly one
// whose words are an option of one catalogue attribute, else null. `elements` is a Map of inventory key to { parentKey, words }.
export function optionOf( { key, elements, products } ) {
	const el = elements?.get( key );
	if ( ! el ) {
		return null;
	}
	const found = new Map();
	for ( const [ k, s ] of elements ) {
		if ( k === key || s.parentKey !== el.parentKey || ! norm( s.words ) ) {
			continue;
		}
		for ( const p of products ) {
			for ( const a of p.attributes || [] ) {
				for ( const o of a.options || [] ) {
					const hit = [ o.value, o.term ].some( ( w ) => w && norm( w ).toLowerCase() === norm( s.words ).toLowerCase() );
					hit && found.set( `${ a.slug }|${ o.term ?? o.value }`, { attribute: a.slug, value: o.term ?? o.value } );
				}
			}
		}
	}
	return 1 === found.size && captionMetaKey( [ ...found.values() ][ 0 ].attribute, [ ...found.values() ][ 0 ].value ) ? [ ...found.values() ][ 0 ] : null;
}

// The product field holding a product's badge (site-build-catalogue writes it from the draft's card).
export const BADGE_FIELD = 'meta._sgs_card_badge';

// The texts the catalogue's own fields print for a product: [ { key, text } ], `key` the `sgs-product/field` key that prints it.
export function renderings( product ) {
	const out = [];
	product.brand && out.push( { key: 'brand', text: norm( product.brand ) } );
	product.code && out.push( { key: 'meta._sgs_code', text: norm( product.code ) } );
	product.card?.badge && out.push( { key: BADGE_FIELD, text: norm( product.card.badge ) } );
	for ( const [ slug, terms ] of Object.entries( product.facets || {} ) ) {
		if ( Array.isArray( terms ) && terms.length ) {
			out.push( { key: `attribute.pa_${ slug }`, text: terms.map( norm ).join( ', ' ) } );
		}
	}
	return out;
}

// The one run of words that changes between the values: { before, after (the words either side), values: { [id]: run } }, or null.
export function varyingPart( values ) {
	const split = Object.entries( values ).map( ( [ id, t ] ) => [ id, norm( t ).split( ' ' ) ] );
	const [ , first ] = split[ 0 ];
	const shortest = Math.min( ...split.map( ( [ , w ] ) => w.length ) );
	let head = 0;
	while ( head < shortest && split.every( ( [ , w ] ) => w[ head ] === first[ head ] ) ) {
		head++;
	}
	let tail = 0;
	while ( tail < shortest - head && split.every( ( [ , w ] ) => w[ w.length - 1 - tail ] === first[ first.length - 1 - tail ] ) ) {
		tail++;
	}
	// Every product needs a run of its own, so a product with a word fewer takes a shared word into the run.
	const empty = () => split.some( ( [ , w ] ) => w.length <= head + tail );
	while ( empty() && ( head || tail ) ) {
		head ? head-- : tail--;
	}
	if ( empty() || ( ! head && ! tail ) ) {
		return null;
	}
	const end = first.length - tail;
	return { before: first.slice( Math.max( 0, head - 3 ), head ), after: first.slice( end, end + 3 ), values: Object.fromEntries( split.map( ( [ id, w ] ) => [ id, w.slice( head, w.length - tail ).join( ' ' ) ] ) ) };
}

// { [id]: { [sku]: text } } for the products whose text at some variation differs from the text at their default options, or null.
function choiceTexts( ids, texts, said = {} ) {
	const changed = ids.map( ( id, i ) => [ String( id ), said[ String( id ) ], norm( texts[ i ] ) ] ).filter( ( [ , per, at ] ) => Object.values( per || {} ).some( ( t ) => norm( t ) !== at ) );
	return changed.length ? Object.fromEntries( changed.map( ( [ id, per ] ) => [ id, Object.fromEntries( Object.entries( per ).map( ( [ sku, t ] ) => [ sku, norm( t ) ] ) ) ] ) ) : null;
}

// The changing run of a meta text that holds other elements, at each product and (where it changes with the choice) each variation.
function partOf( { values, variations, meta } ) {
	const all = Object.entries( variations || {} ).flatMap( ( [ id, per ] ) => Object.entries( per ).map( ( [ sku, t ] ) => [ `${ id }\u0000${ sku }`, t ] ) );
	const found = varyingPart( { ...values, ...Object.fromEntries( all.filter( ( [ , t ] ) => t ) ) } );
	if ( ! found ) {
		return null;
	}
	const run = ( id ) => found.values[ id ] ?? '';
	const per = variations && Object.fromEntries( Object.entries( variations ).map( ( [ id, v ] ) => [ id, Object.fromEntries( Object.keys( v ).map( ( sku ) => [ sku, run( `${ id }\u0000${ sku }` ) ] ) ) ] ) );
	return { ...found, values: Object.fromEntries( Object.keys( values ).map( ( id ) => [ id, run( id ) ] ) ), ...( per ? { variations: per } : {} ), meta: `${ meta }_part` };
}

// reads: { [elementKey]: [ text per id, null where the element is not drawn ] }, in the order of `ids` (draft ids), each product
// at its default options; choices: { [elementKey]: { [id]: { [sku]: text } } }, the same texts at each variation.
// Returns the rows of the texts that are not the same at every product: { key, kind: 'bound' | 'meta' | 'partial', field?, meta?, values: { [id]: text } }.
export function classifyTexts( { ids, reads, products, elements = null, choices = {}, branches = [] } ) {
	const byId = new Map( products.map( ( p ) => [ String( p.draftId ), p ] ) );
	const shown = ids.map( ( id ) => ( { id: String( id ), say: new Map( renderings( byId.get( String( id) ) || {} ).map( ( r ) => [ r.key, r.text ] ) ) } ) );
	const rows = [];
	for ( const [ key, texts ] of Object.entries( reads ) ) {
		const values = Object.fromEntries( ids.map( ( id, i ) => [ String( id ), texts[ i ] ] ) );
		// A branch names its elements by the component's file (`Product/90`); a page served as the draft's index keys them `Root/90`.
		const tpl = key.replace( /#.*$/, '' );
		const inBranch = branches.find( ( b ) => b.tpls.includes( tpl ) || b.tpls.includes( tpl.replace( /^Root\//, `${ b.component }/` ) ) );
		if ( inBranch ) {
			const drawn = inBranch.draws.map( ( id ) => values[ String( id ) ] );
			const same = drawn.every( ( t ) => null !== t && undefined !== t ) && new Set( drawn.map( norm ) ).size < 2;
			same || rows.push( { key, kind: 'meta', meta: metaKeyOf( key ), values: Object.fromEntries( inBranch.draws.map( ( id ) => [ String( id ), values[ String( id ) ] ] ).filter( ( [ , t ] ) => null !== t && undefined !== t ) ) } );
			continue;
		}
		const option = elements ? optionOf( { key, elements, products } ) : null;
		if ( option && texts.some( ( t ) => null !== t && undefined !== t ) ) {
			const drawn = texts.filter( ( t ) => null !== t && undefined !== t ).map( norm );
			drawn.length > 1 && new Set( drawn ).size > 1 && rows.push( { key, kind: 'meta', meta: captionMetaKey( option.attribute, option.value ), option, values: Object.fromEntries( Object.entries( values ).filter( ( [ , t ] ) => null !== t && undefined !== t ) ) } );
			continue;
		}
		if ( texts.some( ( t ) => null === t || undefined === t ) ) {
			rows.push( { key, kind: 'partial', values } );
			continue;
		}
		const words = texts.map( norm );
		const variations = choiceTexts( ids, texts, choices[ key ] );
		if ( new Set( words ).size < 2 ) {
			if ( ! variations ) {
				continue;
			}
		}
		// The words that are each product's own short description follow the variation's description too.
		const describes = variations && ids.every( ( id, i ) => norm( byId.get( String( id ) )?.shortDescription ) === words[ i ] );
		const fields = [ ...new Set( shown.flatMap( ( s ) => [ ...s.say.keys() ] ) ) ];
		const field = fields.find( ( f ) => shown.every( ( s, i ) => s.say.get( f ) === words[ i ] ) );
		const own = { key, kind: 'meta', meta: metaKeyOf( key ), values, ...( variations ? { variations } : {} ), ...( describes ? { describes: 'short_description' } : {} ) };
		rows.push( field && ! variations ? { key, kind: 'bound', field, values } : own );
	}
	for ( const row of rows ) {
		const holds = 'meta' === row.kind && ! row.option && [ ...( elements?.values() || [] ) ].some( ( e ) => e.parentKey === row.key );
		const found = holds ? partOf( row ) : null;
		found && ( row.part = found );
	}
	return rows;
}

// catalogue.json's `texts` from the rows that are `meta`: a product meta key to its element, each draft id's text and, where it
// changes with the choice, each variation's (`variations`); a row's `part` under its own key.
export function textsFromRows( rows ) {
	const clean = ( values ) => Object.fromEntries( Object.entries( values ).map( ( [ k, t ] ) => [ k, norm( t ) ] ) );
	const entry = ( element, meta, { values, variations }, describes ) => [ meta, { element, values: clean( values ), ...( variations ? { variations: Object.fromEntries( Object.entries( variations ).map( ( [ id, per ] ) => [ id, clean( per ) ] ) ) } : {} ), ...( describes ? { describes } : {} ) } ];
	return Object.fromEntries( rows.filter( ( r ) => 'meta' === r.kind ).flatMap( ( r ) => [ entry( r.key, r.meta, r, r.describes ), ...( r.part ? [ entry( r.key, r.part.meta, r.part ) ] : [] ) ] ) );
}

// The catalogue with its `texts` replaced by those of `rows` (every other key as it was); an empty set removes the key.
export function withTexts( catalogue, rows ) {
	const { texts: _old, ...rest } = catalogue;
	const texts = textsFromRows( rows );
	return Object.keys( texts ).length ? { ...rest, texts } : rest;
}

// One product's texts: { [meta key]: text } for the draft id, for the keys that hold a text for it.
export function textsOf( catalogue, draftId ) {
	return Object.fromEntries( Object.entries( catalogue.texts || {} ).filter( ( [ , t ] ) => undefined !== t.values?.[ String( draftId ) ] ).map( ( [ k, t ] ) => [ k, t.values[ String( draftId ) ] ] ) );
}
