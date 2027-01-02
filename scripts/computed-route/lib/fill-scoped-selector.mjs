// The selector a Custom CSS rule names a block's part by, and the parts no rule can name.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { declaredAttr } from './fill-behaviour.mjs';
import { openDb } from './db.mjs';

// A part's path under the block's scope `&`, with `suffix` (a guard and a state) before its pseudo-element. The root's own
// pseudo-element is `&::before`, never a descendant's. A link or heading wrapper is printed only by an instance with a link
// or a heading level, so a path through one holds with it and without it. With `naming` ({ block, cal }) the path names
// each part as the block does (blockNamed).
export function scopedSelector( slot = '', suffix = '', naming = null ) {
	const [ , path, pseudo = '' ] = /^(.*?)(::[\w-]+)?$/.exec( naming ? blockNamed( slot, naming ) : String( slot ?? '' ) );
	const [ , above, wrapper, below ] = /^(?:(.*) > )?(\.sgs-[\w-]+__(?:link|heading)) > (.+)$/.exec( path ) || [];
	let at = `&${ path ? ` ${ path }` : '' }`;
	if ( wrapper ) {
		at = `:is(${ above ? `& ${ above }, & ${ above } > ${ wrapper }` : `&, & ${ wrapper }` }) > ${ below }`;
	}
	return `${ at }${ suffix }${ pseudo }`;
}

const BLOCKS_DIR = path.join( path.dirname( fileURLToPath( import.meta.url ) ), '..', '..', '..', 'plugins', 'sgs-blocks', 'src', 'blocks' );
const blockFile = ( short ) => path.join( BLOCKS_DIR, short, 'block.json' );
const declared = new Map();
// The named parts a block's block.json declares (`supports.sgs.elements`).
function elementsOf( block ) {
	const name = String( block );
	if ( ! declared.has( name ) ) {
		const file = blockFile( name.replace( /^sgs\//, '' ) );
		declared.set( name, name.startsWith( 'sgs/' ) && fs.existsSync( file ) ? Object.values( JSON.parse( fs.readFileSync( file, 'utf8' ) ).supports?.sgs?.elements ?? {} ) : [] );
	}
	return declared.get( name );
}

// The positions of `.cls` (after the path `above`) that a setting was measured to paint.
function paintedAt( setting, above, cls ) {
	const head = `${ above }.${ cls }:nth-of-type(`;
	const slots = setting?.slots?.length ? setting.slots : [ setting?.slot ];
	return new Set( slots.filter( ( s ) => String( s ?? '' ).startsWith( head ) ).map( ( s ) => Number.parseInt( s.slice( head.length ), 10 ) ) );
}

// A calibrated path counts a repeated part on the calibration's own instance, which another instance need not share (a form
// of one step prints its Send button alone, not third). So a position becomes a name where the block gives one: the modifier
// part it declares (`.sgs-x__y--z`) whose settings paint that position and no other, and, for a child block's item found
// under the shared wrapper class, the child block's own class. Every other position is the block's own order and stays.
export function blockNamed( slot, { block, cal = null } ) {
	const items = String( slot ?? '' ).replace( /\.sgs-container:nth-of-type\(\d+\)(?=(?::[\w-]+)? > \.sgs-([\w-]+?)__)/g, ( found, child ) => ( 'container' !== child && `sgs/${ child }` !== block && fs.existsSync( blockFile( child ) ) ? `.sgs-${ child }` : found ) );
	return items.replace( /\.(sgs-[\w-]+?__[A-Za-z0-9-]+):nth-of-type\((\d+)\)/g, ( found, cls, n, at, whole ) => {
		const painted = new Map();
		for ( const e of elementsOf( block ).filter( ( x ) => x.selector?.startsWith( `.${ cls }--` ) && /^\.[\w-]+$/.test( x.selector ) ) ) {
			for ( const attr of Object.values( e.attrMap ?? {} ) ) {
				const positions = paintedAt( cal?.settings?.[ attr ], whole.slice( 0, at ), cls );
				if ( 1 === positions.size ) {
					painted.set( e.selector, ( painted.get( e.selector ) ?? new Set() ).add( ...positions ) );
				}
			}
		}
		const names = [ ...painted ].filter( ( [ , positions ] ) => 1 === positions.size && positions.has( Number( n ) ) );
		return 1 === names.length ? names[ 0 ][ 0 ] : found;
	} );
}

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
	if ( /^#/.test( slot ?? '' ) && scopesSvgIds( block, db ) ) {
		return 'the part is an element of the block\'s inlined SVG, whose ids are renamed for each instance on render, so no rule can name it';
	}
	if ( /(^| )\.sgs-bg-media(?![\w-])/.test( slot ?? '' ) && empty( attributes.backgroundSource ) && declaredAttr( block, 'backgroundSource', db ) ) {
		return 'the instance holds no background media, so it prints no .sgs-bg-media box';
	}
	return null;
}
