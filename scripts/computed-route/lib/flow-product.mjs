// The questions of a choice flow that are attributes of the product it adds to the basket (Spec 48 FR-48-92, Spec 43 FR-43-10),
// read from the draft code, never by matching words:
//   - the flow sells a catalogue product when its component's basket calls name exactly one
//     (lib/site-build-flow-product.mjs::basketIdsOf, the reading that sets the saved flow's product);
//   - what it asks for that product is the state keys its basket lines read (lib/catalogue-options.mjs::lineKeys, a key gated
//     by another left out), each with the options its setter's mapped list gives and the render binding that list is kept
//     under, which the question's loop draws (`<sc-for list="{{ packs }}">`);
//   - such a choice is the product's attribute when both hold the same option values (the code's values, not their words).
// A choice of several options is never an attribute's step: the block takes one answer there (Spec 43 FR-43-27).
import { catalogueSources } from './catalogue-source.mjs';
import { basketLines, keyOptions, lineKeys } from './catalogue-options.mjs';
import { basketIdsOf } from './site-build-flow-product.mjs';

const sameValues = ( a, b ) => a.length > 0 && a.length === b.length && a.every( ( v ) => b.includes( v ) );

// { product (the catalogue product), steps [{ binding, key, attribute }], unasked (the attributes no question of the flow sets) },
// or null when the component adds no catalogue product or several. folder: the handoff folder; component: the flow's component.
export function flowSale( { folder, component, catalogue } ) {
	const products = catalogue?.products || [];
	const named = products.length ? basketIdsOf( folder, component, products.map( ( p ) => p.draftId ) ) : [];
	if ( 1 !== named.length ) {
		return null;
	}
	const product = products.find( ( p ) => p.draftId === named[ 0 ] );
	const ctx = catalogueSources( folder );
	const file = `${ component }.dc.html`;
	const key = catalogue.source.idKey;
	const lines = basketLines( ctx, { key, records: [ { [ key ]: product.draftId } ] }, file ).filter( ( l ) => l.src.file === file && 'literal' === l.id.kind );
	const asked = lines.flatMap( ( l ) => lineKeys( ctx, l ).filter( ( k ) => ! k.gatedBy ).map( ( k ) => keyOptions( ctx, l.src, k ) ) );
	const steps = asked.filter( ( c ) => c.name && 'choice' === c.kind )
		.map( ( c ) => ( { binding: c.name, key: c.key, attribute: product.attributes.find( ( a ) => sameValues( a.options.map( ( o ) => o.value ), c.options.map( ( o ) => o.value ) ) ) } ) )
		.filter( ( s, i, all ) => s.attribute && all.findIndex( ( x ) => x.binding === s.binding ) === i );
	return { product, steps, unasked: product.attributes.filter( ( a ) => ! steps.some( ( s ) => s.attribute === a ) ) };
}
