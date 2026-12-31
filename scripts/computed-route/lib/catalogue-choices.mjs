// A product page text that changes with the chosen option (Spec 48 FR-48-116). A draft builds some of a product's words from the
// option the shopper picked (`curDims[size].eye`, `cur.swatches[curSwatch]`), so a text read at the draft's opening choice is that
// choice's only. The reader (lib/skeleton-product-texts.mjs) drives the draft's own option keys to each variation's options, the
// classifier (lib/catalogue-texts.mjs) keeps what changes, and the site build writes it on the variation under the same meta name.

// The draft's option axes this component can be driven through: a variable product's attributes whose `key` is one of its state
// keys and that offer more than one option.
export const choiceAxes = ( product, stateKeys ) => ( 'variable' !== product?.type ? [] : ( product.attributes || [] ).filter( ( a ) => stateKeys.includes( a.key ) && ( a.options || [] ).length > 1 ) );

const termOf = ( option ) => String( option.term ?? option.value );

// The value the draft's state holds for one option. A key that holds a number at the opening holds either the option's position
// (a swatch index) or the option's own number (a pack of 6): it is the number where the opening value is the default option's.
export function choiceState( axis, index, opening ) {
	const option = axis.options[ index ];
	if ( 'number' !== typeof opening ) {
		return option.value;
	}
	return Number( axis.default ) === opening ? Number( option.value ) : index;
}

const defaultIndex = ( axis ) => Math.max( 0, axis.options.findIndex( ( o ) => o.value === axis.default || o.term === axis.default ) );

// The state keys that put a product on its default options, over the opening values of every option key (so a key another product
// left set is put back).
export const defaultKeys = ( axes, opening ) => ( { ...opening, ...Object.fromEntries( axes.map( ( a ) => [ a.key, choiceState( a, defaultIndex( a ), opening[ a.key ] ) ] ) ) } );

// Each variation of a product as { sku, keys }: the state keys that put the draft on it.
export function variationChoices( product, axes, opening ) {
	const at = ( variation, axis ) => {
		const i = axis.options.findIndex( ( o ) => termOf( o ) === String( variation.options?.[ axis.slug ] ) );
		return choiceState( axis, i < 0 ? defaultIndex( axis ) : i, opening[ axis.key ] );
	};
	return axes.length ? ( product.variations || [] ).filter( ( v ) => v.sku ).map( ( v ) => ( { sku: v.sku, keys: { ...opening, ...Object.fromEntries( axes.map( ( a ) => [ a.key, at( v, a ) ] ) ) } } ) ) : [];
}

// One product's texts per variation: { [sku]: { [meta key]: text } } for the draft id. A text that is the product's short
// description is also the variation's description (`_variation_description`), which the bound description block prints.
export function variationTextsOf( catalogue, draftId ) {
	const out = {};
	for ( const [ meta, t ] of Object.entries( catalogue.texts || {} ) ) {
		for ( const [ sku, text ] of Object.entries( t.variations?.[ String( draftId ) ] || {} ) ) {
			out[ sku ] ||= {};
			out[ sku ][ meta ] = text;
			t.describes && ( out[ sku ]._variation_description = text );
		}
	}
	return out;
}
