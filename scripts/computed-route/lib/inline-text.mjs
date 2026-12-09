// What inline markup each SGS text setting holds (Spec 48 FR-48-97), from the framework's own record and never a list here:
//   - plugins/sgs-blocks/scripts/data/rich-text-format-roles.json `fields`: each RichText (block folder, the attribute its value
//     prop prints) and the shared format list it takes;
//   - plugins/sgs-blocks/src/utils/rich-text-formats.js: each list's formats (core/bold, core/link, sgs/highlight ...), read from
//     its source with the pinned parser.
// Any other text setting (a list item's text) holds plain words.
//
// settingFormats( repo, block, attr ) -> [ format ] (empty: plain words). An array setting's item field is `<array>.<field>`.
// FORMAT_TAG: the tag each core format saves. formatOfTag( tag ): the format an HTML tag draws, or null.
import fs from 'fs';
import path from 'path';
import { parse } from '@babel/parser';

// WordPress's format library registrations; the second tag of a pair is the HTML element that draws the same.
const TAGS = { 'core/bold': [ 'strong', 'b' ], 'core/italic': [ 'em', 'i' ], 'core/strikethrough': [ 's', 'del' ], 'core/link': [ 'a' ] };
export const FORMAT_TAG = Object.fromEntries( Object.entries( TAGS ).map( ( [ f, t ] ) => [ f, t[ 0 ] ] ) );
export const formatOfTag = ( tag ) => Object.keys( TAGS ).find( ( f ) => TAGS[ f ].includes( tag ) ) ?? null;

// Each exported list of rich-text-formats.js: `Object.freeze( [ 'a', ... ] )`, or another list filtered by `'x' !== name`. Any
// other shape throws, naming the list, so a new shape is read and never guessed.
export function formatLists( source ) {
	const lists = {};
	const valueOf = ( name, node ) => {
		const arg = 'CallExpression' === node.type && 'freeze' === node.callee?.property?.name ? node.arguments[ 0 ] : node;
		if ( 'ArrayExpression' === arg.type && arg.elements.every( ( x ) => 'StringLiteral' === x.type ) ) {
			return arg.elements.map( ( x ) => x.value );
		}
		const from = 'CallExpression' === arg.type && 'filter' === arg.callee?.property?.name ? lists[ arg.callee.object.name ] : null;
		const test = from ? arg.arguments[ 0 ]?.body : null;
		if ( 'BinaryExpression' === test?.type && '!==' === test.operator && 'StringLiteral' === test.left.type ) {
			return from.filter( ( f ) => f !== test.left.value );
		}
		throw new Error( `rich-text-formats.js: the format list ${ name } is no list of names nor another list filtered by one name` );
	};
	for ( const st of parse( source, { sourceType: 'module' } ).program.body ) {
		for ( const v of ( 'ExportNamedDeclaration' === st.type ? st.declaration?.declarations : null ) || [] ) {
			lists[ v.id.name ] = valueOf( v.id.name, v.init );
		}
	}
	return lists;
}

const read = new Map();
function record( repo ) {
	if ( ! read.has( repo ) ) {
		const base = path.join( repo, 'plugins', 'sgs-blocks' );
		const lists = formatLists( fs.readFileSync( path.join( base, 'src/utils/rich-text-formats.js' ), 'utf8' ) );
		const out = new Map();
		for ( const [ file, fields ] of Object.entries( JSON.parse( fs.readFileSync( path.join( base, 'scripts/data/rich-text-format-roles.json' ), 'utf8' ) ).fields || {} ) ) {
			const folder = /src\/blocks\/([^/]+)\//.exec( file )?.[ 1 ];
			for ( const [ expr, list ] of Object.entries( folder ? fields : {} ) ) {
				const attr = /^[A-Za-z_$][\w$]*(?:\.[A-Za-z_$][\w$]*)?/.exec( expr.trim() )?.[ 0 ];
				attr && lists[ list ] && out.set( `sgs/${ folder }:${ attr }`, lists[ list ] );
			}
		}
		read.set( repo, out );
	}
	return read.get( repo );
}

// The record names an item field by the variable its edit.js maps over (`entry.description`), so a field with no record of its own
// name takes the block's one item record of that field name; two of one name (two arrays' `text`) are no answer.
export function settingFormats( repo, block, attr ) {
	const all = record( repo );
	const field = /^[\w$]+\.([\w$]+)$/.exec( attr )?.[ 1 ];
	const hits = field && ! all.has( `${ block }:${ attr }` ) ? [ ...all.keys() ].filter( ( k ) => k.startsWith( `${ block }:` ) && k.endsWith( `.${ field }` ) ) : [];
	return all.get( 1 === hits.length ? hits[ 0 ] : `${ block }:${ attr }` ) ?? [];
}
