// Looks of a part a block draws itself (a form control, a margin between its own parts, a fixed-size box) that the general
// writers do not carry.

// The widths a draft textarea read by one of these targets is an inline-block: the box it sits in keeps the room of its line under
// it, which a block box loses. The field saves that display on its textarea (lib/fill-residual-css.mjs), so the room is never also
// a margin under the field (lib/fill-resolve-element.mjs).
export function inlineTextarea( { reads, targets } ) {
	return Object.keys( reads.widths || {} ).filter( ( w ) => targets.some( ( t ) => {
		const at = reads.widths[ w ]?.[ t.id ];
		return 'textarea' === at?.form?.tag && 'inline-block' === ( at.styles?.display ?? at.layoutDisplay );
	} ) ).map( Number );
}

// The selector a textarea's own display is written on where the draft draws it inline-block; null for every other display row.
export function textareaBox( { prop, state, values, reads, target, slot } ) {
	if ( 'display' !== prop || state || ! /^\.[\w-]+$/.test( slot ) || ! values.length || ! values.every( ( v ) => 'inline-block' === String( v ).trim() ) ) {
		return null;
	}
	return inlineTextarea( { reads, targets: [ target ] } ).length ? `textarea${ slot }` : null;
}
