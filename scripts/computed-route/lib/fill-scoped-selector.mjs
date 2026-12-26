// The selector a Custom CSS rule names a block's part by, and the parts no rule can name.
import { declaredAttr } from './fill-behaviour.mjs';
import { openDb } from './db.mjs';

// A part's path under the block's scope `&`, with `suffix` (a guard and a state) before its pseudo-element. The root's own
// pseudo-element is `&::before`, never a descendant's. A link or heading wrapper is printed only by an instance with a link
// or a heading level, so a path through one holds with it and without it.
export function scopedSelector( slot = '', suffix = '' ) {
	const [ , path, pseudo = '' ] = /^(.*?)(::[\w-]+)?$/.exec( String( slot ?? '' ) );
	const [ , above, wrapper, below ] = /^(?:(.*) > )?(\.sgs-[\w-]+__(?:link|heading)) > (.+)$/.exec( path ) || [];
	let at = `&${ path ? ` ${ path }` : '' }`;
	if ( wrapper ) {
		at = `:is(${ above ? `& ${ above }, & ${ above } > ${ wrapper }` : `&, & ${ wrapper }` }) > ${ below }`;
	}
	return `${ at }${ suffix }${ pseudo }`;
}

let attrsDb = null;
// Whether the block prints its inlined SVG with ids of its own per instance (it has an SVG part setting, whose renderer
// runs includes/helpers-svg-instance-scope.php::sgs_svg_scope_instance).
const scopesSvgIds = ( block, db ) => !! ( db || ( attrsDb ||= openDb() ) ).prepare( "SELECT 1 FROM block_attributes WHERE block_slug = ? AND lower( attr_name ) LIKE '%svgparts'" ).get( block );

const empty = ( v ) => null === v || undefined === v || '' === v || ( 'object' === typeof v && ! Object.keys( v ).length );

// Why this instance prints nothing a rule for `slot` could match, or null: an id inside an SVG the block renames, or the
// background media box of an instance that holds no background media.
export function partNotPrinted( { block, attributes = {}, slot, db = null } ) {
	if ( /^#/.test( slot ?? '' ) && scopesSvgIds( block, db ) ) {
		return 'the part is an element of the block\'s inlined SVG, whose ids are renamed for each instance on render, so no rule can name it';
	}
	if ( /(^| )\.sgs-bg-media(?![\w-])/.test( slot ?? '' ) && empty( attributes.backgroundSource ) && declaredAttr( block, 'backgroundSource', db ) ) {
		return 'the instance holds no background media, so it prints no .sgs-bg-media box';
	}
	return null;
}
