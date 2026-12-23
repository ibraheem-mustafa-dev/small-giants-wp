'use strict';
/**
 * The shape WordPress hands a saved tree back in. The REST read of a post re-serialises its block comments through PHP,
 * where an empty object nested inside a setting reads back as an empty list, so a build sends the list from the start and
 * the editor's first load matches what was saved. A setting's own value is left as it is: the editor drops a setting whose
 * value is not its schema's type. PHP reads both forms as the same empty array.
 */

const isPlain = ( v ) => null !== v && 'object' === typeof v && ! Array.isArray( v );

function nested( value ) {
	if ( Array.isArray( value ) ) return value.map( nested );
	if ( ! isPlain( value ) ) return value;
	const entries = Object.entries( value );
	return entries.length ? Object.fromEntries( entries.map( ( [ k, v ] ) => [ k, nested( v ) ] ) ) : [];
}

const setting = ( value ) => ( isPlain( value ) && ! Object.keys( value ).length ? value : nested( value ) );

function asRestReads( tree ) {
	return tree.map( ( block ) => ( {
		...block,
		...( block.attributes ? { attributes: Object.fromEntries( Object.entries( block.attributes ).map( ( [ k, v ] ) => [ k, setting( v ) ] ) ) } : {} ),
		...( block.innerBlocks ? { innerBlocks: asRestReads( block.innerBlocks ) } : {} ),
	} ) );
}

module.exports = { asRestReads };
