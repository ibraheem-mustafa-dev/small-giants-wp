// The selector a Custom CSS rule names a block's part by, and the parts no rule can name.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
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

const BLOCKS_DIR = path.join( path.dirname( fileURLToPath( import.meta.url ) ), '..', '..', '..', 'plugins', 'sgs-blocks', 'src', 'blocks' );
const roots = new Map();
// The classes a block can carry on its own root element: its name's (`sgs-<slug>`), WordPress's for the block, and the class of
// an element its block.json declares as the surface with no selector of its own (a media element printed with no wrapper).
export function rootClasses( block ) {
	const name = String( block );
	if ( ! roots.has( name ) ) {
		const short = name.replace( /^sgs\//, '' );
		const file = path.join( BLOCKS_DIR, short, 'block.json' );
		const elements = name.startsWith( 'sgs/' ) && fs.existsSync( file ) ? JSON.parse( fs.readFileSync( file, 'utf8' ) ).supports?.sgs?.elements ?? {} : {};
		const bare = Object.values( elements ).filter( ( e ) => e?.surface && ! e.selector ).map( ( e ) => /^\.([\w-]+)$/.exec( e.motionSelector ?? '' )?.[ 1 ] ).filter( Boolean );
		roots.set( name, [ ...( name.startsWith( 'sgs/' ) ? [ `sgs-${ short }` ] : [] ), `wp-block-${ name.replace( /^core\//, '' ).replace( '/', '-' ) }`, ...bare ] );
	}
	return roots.get( name );
}

// A block's own root class as a selector's first step (with a modifier): the rule looks on the block's root itself, and also inside
// it, where the block wraps itself in one of its modes. `selector` is one selector or a whole sheet of scoped rules.
export function onRootClass( selector, block ) {
	const root = rootClasses( block ).join( '|' );
	return selector.replace( new RegExp( `(^|[{}]\\s*|:is\\(|, )& (\\.(?:${ root })(?:--[\\w-]+)?(?![\\w-])(?:\\.[\\w-]+|:(?!:)[\\w-]+(?:\\([^()]*\\))?|\\[[^\\]]*\\])*)`, 'g' ), ( found, lead, compound, at, whole ) => whole.slice( 0, at ).endsWith( `:is(&${ compound }` ) ? found : `${ lead }:is(&${ compound }, & ${ compound })` );
}

let attrsDb = null;
// Whether the block prints its inlined SVG with ids of its own per instance (it has an SVG part setting, whose renderer
// runs includes/helpers-svg-instance-scope.php::sgs_svg_scope_instance).
const scopesSvgIds = ( block, db ) => !! ( db || ( attrsDb ||= openDb() ) ).prepare( "SELECT 1 FROM block_attributes WHERE block_slug = ? AND lower( attr_name ) LIKE '%svgparts'" ).get( block );

const empty = ( v ) => null === v || undefined === v || '' === v || ( 'object' === typeof v && ! Object.keys( v ).length );

// Why this instance prints nothing a rule for `slot` could match, or null: an id inside an SVG the block renames, or the
// background media box of an instance that holds no background media.
export function partNotPrinted( { block, attributes = {}, slot, db = null } ) {
	if ( /^(#|\[id=)/.test( slot ?? '' ) && scopesSvgIds( block, db ) ) {
		return 'the part is an element of the block\'s inlined SVG, whose ids are renamed for each instance on render, so no rule can name it';
	}
	if ( /(^| )\.sgs-bg-media(?![\w-])/.test( slot ?? '' ) && empty( attributes.backgroundSource ) && declaredAttr( block, 'backgroundSource', db ) ) {
		return 'the instance holds no background media, so it prints no .sgs-bg-media box';
	}
	return null;
}
