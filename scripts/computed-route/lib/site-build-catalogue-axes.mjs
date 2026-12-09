// A product the route made is brought into line with its catalogue record on every run (Spec 48 FR-48-92: the clone owns what it
// builds, R-48-2). For such a product (its SKU is the catalogue's own, `sgs-draft-*`)
//   - a catalogue attribute the product does not hold as a variation attribute is added with its terms and set as a
//     variation (a filter-only attribute of the same slug becomes the choice);
//   - a choice takes the record's terms: one it lacks is added, one the record does not have is taken off;
//   - the choices stand in the record's order (the order the draft's product page shows their pickers, lib/catalogue-labels.mjs::inPickerOrder),
//     each at its position among the product's attributes, the product's other attributes after them;
//   - a choice the record does not have is taken off the product, or stays as the filter it is when the catalogue's filters hold it;
//   - a variation the catalogue holds and the product lacks (by SKU) is created, and one whose price differs takes the record's;
//   - an old variation (one that gives no value for a choice, or whose SKU the record does not have) is trashed, unless an order
//     holds it, which is set private and reported (the order keeps its line); a variation already private is left as it is.
// A product the route did not make is never changed this way: its missing choices are a note. Pure: the catalogue's product
// and the site's read of it in, what it lacks and what is done out. The write is lib/site-build-catalogue-php.mjs.
import { SKU_PREFIX } from './catalogue-read.mjs';
import { decodeName } from './site-build-catalogue-facets.mjs';

const taxOf = ( slug ) => `pa_${ slug }`;
const skuList = ( rows ) => rows.map( ( r ) => r.sku || `#${ r.id }` ).join( ', ' );

// Whether the found product is the route's own: its SKU is the catalogue product's and carries the route's prefix.
export const routeMade = ( p, s ) => Boolean( s.sku ) && s.sku === p.sku && s.sku.startsWith( SKU_PREFIX );

// What a found variable product lacks of the catalogue product's choices, or null when the read gave no attribute detail
// (a state from before the read gathered it) or the product is no variable product on both sides:
// { axes: [ { slug, label, all (every term the choice has) } ] (choices to add), terms: [ { slug, label, names } ] (terms to add to a choice it has),
//   cut: [ { slug, label, names } ] (terms to take off a choice), gone: [ { tax, filter } ] (choices to take off; `filter`: kept as a filter),
//   placed: [ { slug, label } ] (the record's choices the product already holds, in the record's order, when the product holds them in another order, else []),
//   prices: [ { sku, from, to } ], trash, priv (old variations to trash, to set private: an order holds them), kept (old variations already
//   private), hidden (the record's own variations that are private) }. `filters`: the attribute taxonomies the catalogue's filters write.
export function axisChanges( p, s, filters = [] ) {
	if ( 'variable' !== p.type || 'variable' !== s.type || ! Array.isArray( s.variationAttributes ) || ! p.attributes.length ) {
		return null;
	}
	const have = new Set( s.variationAttributes );
	const held = s.attributeTerms || {};
	const names = ( a ) => a.options.map( ( o ) => o.term );
	const axes = p.attributes.filter( ( a ) => ! have.has( taxOf( a.slug ) ) ).map( ( a ) => ( { slug: a.slug, label: a.label, all: names( a ) } ) );
	const both = p.attributes.filter( ( a ) => have.has( taxOf( a.slug ) ) ).map( ( a ) => ( { slug: a.slug, label: a.label, want: names( a ), got: ( held[ taxOf( a.slug ) ] || [] ).map( decodeName ) } ) );
	const differ = ( from, to ) => both.map( ( x ) => ( { slug: x.slug, label: x.label, names: x[ from ].filter( ( n ) => ! x[ to ].includes( n ) ) } ) ).filter( ( x ) => x.names.length );
	const terms = differ( 'want', 'got' );
	const cut = differ( 'got', 'want' );
	const wanted = p.attributes.filter( ( a ) => have.has( taxOf( a.slug ) ) );
	const placed = s.variationAttributes.filter( ( tax ) => wanted.some( ( a ) => taxOf( a.slug ) === tax ) ).join() === wanted.map( ( a ) => taxOf( a.slug ) ).join() ? [] : wanted.map( ( a ) => ( { slug: a.slug, label: a.label } ) );
	const gone = s.variationAttributes.filter( ( tax ) => ! p.attributes.some( ( a ) => taxOf( a.slug ) === tax ) ).map( ( tax ) => ( { tax, filter: filters.includes( tax ) } ) );
	// Only with a variation the catalogue holds: a product left with none of the catalogue's is never swept bare.
	const price = new Map( p.variations.map( ( v ) => [ v.sku, v.price ] ) );
	const isOld = ( r ) => ! price.has( r.sku ) || ! p.attributes.every( ( a ) => r.options?.[ taxOf( a.slug ) ] );
	const rows = p.variations.length ? s.variationRows || [] : [];
	const old = rows.filter( isOld );
	const own = rows.filter( ( r ) => ! isOld( r ) );
	const prices = own.filter( ( r ) => undefined !== r.price && 'private' !== r.status && ( '' === r.price || Number( r.price ) !== price.get( r.sku ) ) ).map( ( r ) => ( { sku: r.sku, from: r.price, to: price.get( r.sku ) } ) );
	return { axes, terms, cut, gone, placed, prices, hidden: own.filter( ( r ) => 'private' === r.status ), trash: old.filter( ( r ) => 'private' !== r.status && ! r.ordered ), priv: old.filter( ( r ) => 'private' !== r.status && r.ordered ), kept: old.filter( ( r ) => 'private' === r.status ) };
}

// The plan line's "lacks" parts for a route-made product's choices.
export const axisLacks = ( c ) => [
	...c.axes.map( ( a ) => `the choice ${ a.label } (${ a.all.join( '/' ) })` ),
	...c.terms.map( ( t ) => `${ t.names.join( '/' ) } on its ${ t.label } choice` ),
	...( c.placed.length ? [ `its choices in the draft's order (${ c.placed.map( ( a ) => a.label ).join( ', ' ) })` ] : [] ),
	...c.prices.map( ( v ) => `price ${ v.to } on ${ v.sku } (now ${ v.from || 'none' })` ),
];

// The plan line's actions on what the product holds and the record does not.
export const axisActs = ( c ) => [
	...c.gone.map( ( g ) => ( g.filter ? `makes its choice ${ g.tax } a filter only` : `takes off its choice ${ g.tax }` ) ),
	...c.cut.map( ( t ) => `takes ${ t.names.join( '/' ) } off its ${ t.label } choice` ),
	c.trash.length && `trashes ${ c.trash.length } old variation(s) the catalogue does not have (${ skuList( c.trash ) })`,
	c.priv.length && `sets ${ c.priv.length } old variation(s) the catalogue does not have private, an order holds ${ c.priv.length > 1 ? 'them' : 'it' } (${ skuList( c.priv ) })`,
].filter( Boolean );

// The notes for one found product: its missing choices when it is not the route's own, and its old variations kept private.
export function axisNotes( p, s, c, route ) {
	const out = [];
	if ( c && ! route && c.axes.length ) {
		out.push( `${ p.draftId }: product ${ s.id } (SKU ${ s.sku || 'none' }) was not made by the route, so its missing choice(s) ${ c.axes.map( ( a ) => a.label ).join( ', ' ) } are left as they are` );
	}
	if ( c && route && c.kept.length ) {
		out.push( `${ p.draftId }: ${ c.kept.length } old variation(s) the catalogue does not have stay private (${ skuList( c.kept ) })` );
	}
	if ( c && route && c.hidden.length ) {
		out.push( `${ p.draftId }: ${ c.hidden.length } variation(s) the catalogue has are private on the site and stay so (${ skuList( c.hidden ) }): publish each the shop should sell` );
	}
	return out;
}
