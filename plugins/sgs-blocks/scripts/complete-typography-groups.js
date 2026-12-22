'use strict';
/**
 * complete-typography-groups.js: turns on, in every block's typography control, the members a text group lacks.
 *
 * A group whose block.json declares `<p>FontSize` also declares family, weight, line height, letter spacing and case
 * (the rule `check-typography-helper-owns-font.py` CHECK 3 gates). This script sets the matching `show*` flags on the
 * group's control, in the four forms a block writes one: `<TypographyControls prefix="p">`, a `{ prefix: 'p', ... }`
 * target, a `[ 'p', label, { ... } ]` row and a `target( 'p', label, { ... } )` call. It writes no attributes:
 * `audit-typography-attr-declarations.js --fix --apply` declares them from the flags. A group with no control in any of
 * these forms is printed as HAND. `--fix --apply` also declares each incomplete group's missing attributes in
 * block.json, with the shapes `audit-typography-attr-declarations.js` uses, for the controls that script cannot read.
 *
 *   node scripts/complete-typography-groups.js --survey | --fix [--apply] | --check | --self-test
 */
const fs = require( 'fs' );
const path = require( 'path' );
const { parse } = require( '@babel/parser' );
const traverse = require( '@babel/traverse' ).default;
const { SUFFIX_SHAPES, applyFix } = require( './audit-typography-attr-declarations.js' );

const FLAGS = {
	FontFamily: 'showFontFamily',
	FontWeight: 'showWeight',
	LineHeight: 'showLineHeight',
	LetterSpacing: 'showLetterSpacing',
	TextTransform: 'showTransform',
};
const ROOT = path.join( __dirname, '..' );
const BLOCKS = path.join( ROOT, 'src', 'blocks' );
const ACCEPTED = path.join( __dirname, 'data', 'typography-helper-accepted.json' );

const attrName = ( prefix, member ) => ( prefix ? prefix + member : member[ 0 ].toLowerCase() + member.slice( 1 ) );

/** The groups that declare a size and not every member: [ { prefix, flags } ]. */
function incompleteGroups( attributes, accepted = [] ) {
	return Object.keys( attributes )
		.filter( ( k ) => k === 'fontSize' || k.endsWith( 'FontSize' ) )
		.map( ( k ) => ( k === 'fontSize' ? '' : k.slice( 0, -'FontSize'.length ) ) )
		.filter( ( prefix ) => ! accepted.includes( prefix ) )
		.map( ( prefix ) => ( { prefix, flags: Object.keys( FLAGS ).filter( ( m ) => ! ( attrName( prefix, m ) in attributes ) ).map( ( m ) => FLAGS[ m ] ) } ) )
		.filter( ( g ) => g.flags.length );
}

const literal = ( node ) => ( node && node.type === 'StringLiteral' ? node.value : undefined );
const keyOf = ( prop ) => prop.key && ( prop.key.name || prop.key.value );

/** Every control in one source file, as { prefix, node, kind }. */
function findControls( ast ) {
	const found = [];
	traverse( ast, {
		JSXOpeningElement( p ) {
			const n = p.node;
			if ( n.name.name !== 'TypographyControls' || n.attributes.some( ( a ) => a.name && a.name.name === 'targets' ) ) return;
			const attr = n.attributes.find( ( a ) => a.name && a.name.name === 'prefix' );
			const prefix = attr ? literal( attr.value ) ?? literal( attr.value.expression ) : '';
			if ( prefix !== undefined ) found.push( { prefix, node: n, kind: 'jsx' } );
		},
		ObjectExpression( p ) {
			const props = p.node.properties;
			const prefix = literal( ( props.find( ( x ) => keyOf( x ) === 'prefix' ) || {} ).value );
			if ( prefix === undefined ) return;
			if ( ! props.some( ( x ) => keyOf( x ) === 'label' || /^show[A-Z]/.test( keyOf( x ) || '' ) ) ) return;
			found.push( { prefix, node: p.node, kind: 'obj' } );
		},
		ArrayExpression( p ) {
			const [ first, , third ] = p.node.elements;
			if ( literal( first ) !== undefined && third && third.type === 'ObjectExpression' ) found.push( { prefix: first.value, node: third, kind: 'obj' } );
		},
		CallExpression( p ) {
			const [ first, , third ] = p.node.arguments;
			if ( p.node.callee.name === 'target' && literal( first ) !== undefined && third && third.type === 'ObjectExpression' ) {
				found.push( { prefix: first.value, node: third, kind: 'obj' } );
			}
		},
	} );
	return found;
}

/** The text edits [ start, end, text ] that turn `flags` on in one control. */
function editsFor( src, control, flags ) {
	const edits = [];
	const jsx = control.kind === 'jsx';
	const items = jsx ? control.node.attributes : control.node.properties;
	const add = [];
	for ( const flag of flags ) {
		const at = items.find( ( x ) => ( jsx ? x.name && x.name.name : keyOf( x ) ) === flag );
		if ( ! at ) {
			add.push( flag );
			continue;
		}
		const value = jsx ? at.value && at.value.expression : at.value;
		if ( value && value.type === 'BooleanLiteral' && value.value === false ) edits.push( [ value.start, value.end, 'true' ] );
	}
	// A later spread would not override a key written before it, so new keys always go last.
	if ( add.length ) {
		if ( jsx ) {
			const last = items.length ? items[ items.length - 1 ].end : control.node.name.end;
			edits.push( [ last, last, ' ' + add.join( ' ' ) ] );
		} else {
			const text = add.map( ( f ) => f + ': true' ).join( ', ' );
			const last = items[ items.length - 1 ];
			edits.push( last ? [ last.end, last.end, ', ' + text ] : [ control.node.start, control.node.end, '{ ' + text + ' }' ] );
		}
	}
	return edits;
}

function apply( src, edits ) {
	return edits.slice().sort( ( a, b ) => b[ 0 ] - a[ 0 ] ).reduce( ( s, [ from, to, text ] ) => s.slice( 0, from ) + text + s.slice( to ), src );
}

const parseJs = ( src ) => parse( src, { sourceType: 'module', plugins: [ 'jsx' ] } );

function jsFiles( dir, out = [] ) {
	for ( const e of fs.readdirSync( dir, { withFileTypes: true } ) ) {
		const full = path.join( dir, e.name );
		if ( e.isDirectory() ) jsFiles( full, out );
		else if ( e.name.endsWith( '.js' ) ) out.push( full );
	}
	return out;
}

/** The attributes a group's flags need that block.json does not declare, in the audit script's shape. */
function declarations( attributes, group ) {
	return group.flags.flatMap( ( flag ) =>
		SUFFIX_SHAPES[ flag ]
			.map( ( { suffix, shape } ) => ( { name: attrName( group.prefix, suffix ), shape, prefix: group.prefix } ) )
			.filter( ( m ) => ! ( m.name in attributes ) )
	);
}

/** { writes: Map(file -> new source), hand: [ 'block prefix' ], count } */
function plan() {
	const accepted = JSON.parse( fs.readFileSync( ACCEPTED, 'utf8' ) ).incomplete || [];
	const writes = new Map();
	const hand = [];
	let count = 0;
	for ( const block of fs.readdirSync( BLOCKS ) ) {
		const bj = path.join( BLOCKS, block, 'block.json' );
		if ( ! fs.existsSync( bj ) ) continue;
		const groups = incompleteGroups( JSON.parse( fs.readFileSync( bj, 'utf8' ) ).attributes || {}, accepted.filter( ( a ) => a.block === block ).map( ( a ) => a.prefix ) );
		if ( ! groups.length ) continue;
		count += groups.length;
		const json = JSON.parse( fs.readFileSync( bj, 'utf8' ) );
		const missing = groups.flatMap( ( g ) => declarations( json.attributes, g ) );
		if ( missing.length ) writes.set( bj, applyFix( bj, json, missing ) );
		const seen = new Set();
		for ( const file of jsFiles( path.join( BLOCKS, block ) ) ) {
			const src = fs.readFileSync( file, 'utf8' );
			const edits = [];
			for ( const control of findControls( parseJs( src ) ) ) {
				const group = groups.find( ( g ) => g.prefix === control.prefix );
				if ( ! group ) continue;
				seen.add( group.prefix );
				edits.push( ...editsFor( src, control, group.flags ) );
			}
			if ( edits.length ) writes.set( file, apply( src, edits ) );
		}
		hand.push( ...groups.filter( ( g ) => ! seen.has( g.prefix ) ).map( ( g ) => `${ block } ${ g.prefix || '(root)' }` ) );
	}
	return { writes, hand, count };
}

function selfTest() {
	const assert = require( 'assert' );
	const groups = incompleteGroups( { aFontSize: {}, aFontWeight: {}, bFontSize: {}, bFontFamily: {}, bFontWeight: {}, bLineHeight: {}, bLetterSpacing: {}, bTextTransform: {} } );
	assert.deepStrictEqual( groups.map( ( g ) => g.prefix ), [ 'a' ] );
	assert.ok( ! groups[ 0 ].flags.includes( 'showWeight' ) );
	assert.deepStrictEqual( incompleteGroups( { aFontSize: {} }, [ 'a' ] ), [] );
	const run = ( src ) => {
		const c = findControls( parseJs( src ) ).filter( ( x ) => x.prefix === 'a' );
		return apply( src, c.flatMap( ( x ) => editsFor( src, x, [ 'showLineHeight', 'showTransform' ] ) ) );
	};
	assert.strictEqual( run( '<TypographyControls prefix="a" showLineHeight={ false } />;' ), '<TypographyControls prefix="a" showLineHeight={ true } showTransform />;' );
	assert.strictEqual( run( 'x = { label: "k", prefix: "a", ...T };' ), 'x = { label: "k", prefix: "a", ...T, showLineHeight: true, showTransform: true };' );
	assert.strictEqual( run( 'x = [ "a", L, {} ];' ), 'x = [ "a", L, { showLineHeight: true, showTransform: true } ];' );
	assert.strictEqual( run( 'target( "a", L, { showTransform: true } );' ), 'target( "a", L, { showTransform: true, showLineHeight: true } );' );
	assert.strictEqual( run( 'x = { prefix: "a", colour: 1 }; y = [ "b", L, {} ];' ), 'x = { prefix: "a", colour: 1 }; y = [ "b", L, {} ];' );
	assert.deepStrictEqual( declarations( { aFontSize: {}, aLineHeight: {} }, { prefix: 'a', flags: [ 'showLineHeight' ] } ).map( ( m ) => m.name ), [ 'aLineHeightUnit' ] );
	const done = run( '<TypographyControls prefix="a" />;' );
	assert.strictEqual( run( done ), done );
	console.log( 'self-test ok' );
}

const argv = process.argv.slice( 2 );
if ( argv.includes( '--self-test' ) ) {
	selfTest();
} else {
	const { writes, hand, count } = plan();
	console.log( `${ count } incomplete group(s); ${ writes.size } file(s) to edit; ${ hand.length } group(s) with no control this script reads:` );
	hand.forEach( ( h ) => console.log( `  HAND ${ h }` ) );
	if ( argv.includes( '--fix' ) ) {
		for ( const [ file, out ] of writes ) {
			console.log( `  ${ argv.includes( '--apply' ) ? 'wrote' : 'would write' } ${ path.relative( ROOT, file ) }` );
			if ( argv.includes( '--apply' ) ) fs.writeFileSync( file, out );
		}
	}
	if ( argv.includes( '--check' ) && count ) process.exitCode = 1;
}
