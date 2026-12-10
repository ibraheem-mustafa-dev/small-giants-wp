// The product page's texts that change from product to product (Spec 48 FR-48-116). A draft prints some of a product's words from its
// own record (`{{ cur.brand }}`) and some from a method over it (a spec grid row `curDims.eye + ' mm'`), so a text read from the draft at
// one product is that product's, not the page's. The inventory of the product page reads each text at every catalogue product
// (lib/skeleton-product-texts.mjs) and `classifyTexts` sorts them:
//   - the same at every product: static, nothing to bind;
//   - at every product, a field the catalogue holds (the brand, the code, a facet's terms): bound to that field, `bound`;
//   - at every product, a text no field holds: bound to a product meta the site build writes per product, `meta`;
//   - missing at some product (a branch only some products draw): `partial`, never bound, reported.
// The meta keys and values go into catalogue.json's `texts` (`withTexts`), and `textsOf` gives one product's.
const norm = ( s ) => String( s ?? '' ).replace( /\s+/g, ' ' ).trim();

// The product meta key for a draft element: `Root/432#2` gives `_sgs_pt_432_2`.
export const metaKeyOf = ( elementKey ) => `_sgs_pt_${ String( elementKey ).replace( /^[^/]*\//, '' ).replace( /[^a-z0-9]+/gi, '_' ).replace( /^_+|_+$/g, '' ).toLowerCase() }`;

// The texts the catalogue's own fields print for a product: [ { key, text } ], `key` the `sgs-product/field` key that prints it.
export function renderings( product ) {
	const out = [];
	product.brand && out.push( { key: 'brand', text: norm( product.brand ) } );
	product.code && out.push( { key: 'meta._sgs_code', text: norm( product.code ) } );
	for ( const [ slug, terms ] of Object.entries( product.facets || {} ) ) {
		if ( Array.isArray( terms ) && terms.length ) {
			out.push( { key: `attribute.pa_${ slug }`, text: terms.map( norm ).join( ', ' ) } );
		}
	}
	return out;
}

// reads: { [elementKey]: [ text per id, null where the element is not drawn ] }, in the order of `ids` (draft ids).
// Returns the rows of the texts that are not the same at every product: { key, kind: 'bound' | 'meta' | 'partial', field?, meta?, values: { [id]: text } }.
export function classifyTexts( { ids, reads, products } ) {
	const byId = new Map( products.map( ( p ) => [ String( p.draftId ), p ] ) );
	const shown = ids.map( ( id ) => ( { id: String( id ), say: new Map( renderings( byId.get( String( id) ) || {} ).map( ( r ) => [ r.key, r.text ] ) ) } ) );
	const rows = [];
	for ( const [ key, texts ] of Object.entries( reads ) ) {
		const values = Object.fromEntries( ids.map( ( id, i ) => [ String( id ), texts[ i ] ] ) );
		if ( texts.some( ( t ) => null === t || undefined === t ) ) {
			rows.push( { key, kind: 'partial', values } );
			continue;
		}
		const words = texts.map( norm );
		if ( new Set( words ).size < 2 ) {
			continue;
		}
		const fields = [ ...new Set( shown.flatMap( ( s ) => [ ...s.say.keys() ] ) ) ];
		const field = fields.find( ( f ) => shown.every( ( s, i ) => s.say.get( f ) === words[ i ] ) );
		rows.push( field ? { key, kind: 'bound', field, values } : { key, kind: 'meta', meta: metaKeyOf( key ), values } );
	}
	return rows;
}

// catalogue.json's `texts` from the rows that are `meta`: a product meta key to its element and each draft id's text.
export function textsFromRows( rows ) {
	return Object.fromEntries( rows.filter( ( r ) => 'meta' === r.kind ).map( ( r ) => [ r.meta, { element: r.key, values: Object.fromEntries( Object.entries( r.values ).map( ( [ id, t ] ) => [ id, norm( t ) ] ) ) } ] ) );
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
