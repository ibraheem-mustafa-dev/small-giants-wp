/**
 * Every border setting that block.json types as string-or-object previews in each shape the type allows.
 *
 * Mounts each block's edit component with its border settings as one value, as `{ desktop: the same value }`, as a value per
 * device and as a box of sides (corners for a radius). It fails when a shape throws where the single value does not, when
 * "[object Object]" reaches the canvas, or when the desktop object previews anything else than the single value. The published
 * page's twin is tests/php/BorderValueShapesTest.php.
 */
'use strict';

const fs = require( 'fs' );
const path = require( 'path' );
const React = require( 'react' );
const { createRoot } = require( 'react-dom/client' );
const { act } = React;
const editor = require( '@wordpress/block-editor' );
const data = require( '@wordpress/data' );

const BLOCKS = path.resolve( __dirname, '../../src/blocks' );
const FIXTURES = require( '../../scripts/setting-record/fixtures.json' );
const SIDES = [ 'top', 'right', 'bottom', 'left' ];
const CORNERS = [ 'topLeft', 'topRight', 'bottomRight', 'bottomLeft' ];

const typesOf = ( def ) => [].concat( def?.type || [] );

/** What a setting holds, from its name; '' when it is no border setting. */
function kindOf( name ) {
	if ( /Gradient/.test( name ) ) {
		return /border/i.test( name ) ? 'gradient' : '';
	}
	if ( /radius/i.test( name ) ) {
		return 'radius';
	}
	const part = /border/i.test( name ) && name.match( /Colour|Style|Width/i );
	return part ? part[ 0 ].toLowerCase() : '';
}

const VALUES = {
	colour: [ '#112233', '#223344', '#334455' ],
	style: [ 'dashed', 'dotted', 'double' ],
	width: [ '13px', '14px', '15px' ],
	radius: [ '13px', '14px', '15px' ],
	gradient: [
		'linear-gradient(90deg,#112233 0%,#445566 100%)',
		'linear-gradient(90deg,#223344 0%,#445566 100%)',
		'linear-gradient(90deg,#334455 0%,#445566 100%)',
	],
};

/** A setting's value in one shape. */
function shaped( kind, shape ) {
	const [ one, two, three ] = VALUES[ kind ];
	const keys = 'radius' === kind ? CORNERS : SIDES;
	const box = { [ keys[ 0 ] ]: two, [ keys[ 2 ] ]: three };
	return {
		single: one,
		desktop: { desktop: one },
		tiers: {
			desktop: one,
			tablet: two,
			mobile: 'gradient' === kind ? three : box,
		},
		box: 'gradient' === kind ? { tablet: two } : box,
	}[ shape ];
}

/** Every block with an edit component and string-or-object border settings. */
const SUBJECTS = fs
	.readdirSync( BLOCKS )
	.filter( ( dir ) => fs.existsSync( path.join( BLOCKS, dir, 'block.json' ) ) )
	.map( ( dir ) => {
		const meta = JSON.parse(
			fs.readFileSync( path.join( BLOCKS, dir, 'block.json' ), 'utf8' )
		);
		const defs = meta.attributes || {};
		const settings = Object.keys( defs ).filter(
			( name ) =>
				kindOf( name ) &&
				typesOf( defs[ name ] ).includes( 'string' ) &&
				typesOf( defs[ name ] ).includes( 'object' )
		);
		const base = {};
		Object.entries( defs ).forEach( ( [ name, def ] ) => {
			if ( undefined !== def?.default ) {
				base[ name ] = def.default;
			}
			if (
				'width' === kindOf( name ) &&
				typesOf( def ).includes( 'object' )
			) {
				base[ name ] = { top: '3px', right: '3px', bottom: '3px', left: '3px' };
			}
		} );
		Object.assign( base, ( FIXTURES.blocks || FIXTURES )[ meta.name ]?.attributes );
		const file = path.join( BLOCKS, dir, 'edit.js' );
		return { name: meta.name, file, settings, base };
	} )
	.filter( ( one ) => one.settings.length && fs.existsSync( one.file ) );

const LISTS = /^get(?!.*(Settings|Attributes)$).*(s|Order|ByName|ByBlockName)$/;

/** A store whose list selectors return an empty list, so a block that reads its inner blocks mounts with none. */
const emptyStore = () =>
	new Proxy(
		{},
		{
			get: ( target, key ) =>
				'then' === key
					? undefined
					: () => ( LISTS.test( String( key ) ) ? [] : undefined ),
		}
	);

/** The canvas one set of attributes previews, or the error it throws. */
function canvas( Edit, name, attributes ) {
	const holder = document.createElement( 'div' );
	const root = createRoot( holder );
	try {
		act( () => {
			root.render(
				React.createElement( Edit, {
					name,
					attributes,
					clientId: 'border-shapes',
					isSelected: false,
					setAttributes: () => {},
					context: {},
				} )
			);
		} );
		// The canvas alone: the settings panels show a value, and their own tests cover that.
		holder
			.querySelectorAll( '[data-testid^="Inspector"]' )
			.forEach( ( panel ) => panel.remove() );
		// Instance numbers and React's own ids (`:r1:`) grow with every mount.
		return {
			html: holder.innerHTML
				.replace( /\b(sgs-[a-z-]+)-\d+\b/g, '$1-N' )
				.replace( /:r[0-9a-z]+:/g, 'ID' ),
		};
	} catch ( error ) {
		return { error: String( error.message ).split( '\n' )[ 0 ] };
	} finally {
		try {
			act( () => root.unmount() );
		} catch ( error ) {
			// A tree that failed to mount has nothing to take down.
		}
		// React reports the mocks' unknown props; only what the canvas shows is judged here.
		console.error.mockClear();
		console.warn.mockClear();
	}
}

describe( 'border settings in every shape their type allows', () => {
	beforeEach( () => {
		editor.useBlockProps.mockImplementation( ( { className, style } = {} ) => ( { className, style } ) );
		editor.useInnerBlocksProps.mockImplementation( ( { className, style } = {} ) => ( { className, style, children: null } ) );
		editor.Inserter = editor.Inserter || ( () => null );
		data.useDispatch.mockImplementation( () => new Proxy( {}, { get: () => () => {} } ) );
		[ editor, data ].forEach( ( source ) => source.useSelect.mockImplementation( ( read ) => read?.( emptyStore ) ) );
	} );

	test( 'the survey finds the blocks', () => {
		expect( SUBJECTS.length ).toBeGreaterThan( 40 );
	} );

	test.each( SUBJECTS.map( ( one ) => [ one.name, one ] ) )( '%s', ( name, { file, settings, base } ) => {
		const module = require( file );
		const Edit = module.default ?? module;
		const withShape = ( shape, names ) => ( {
			...base,
			...Object.fromEntries( names.map( ( attr ) => [ attr, shaped( kindOf( attr ), shape ) ] ) ),
		} );
		const faults = [];
		// Gradients win over colours, so the flat settings are also previewed without them.
		const flat = settings.filter( ( attr ) => 'gradient' !== kindOf( attr ) );
		[ flat, settings ].forEach( ( names ) => {
			const single = canvas( Edit, name, withShape( 'single', names ) );
			expect( single.error ).toBeUndefined();
			const broken = ( { html } ) => html.split( '[object Object]' ).length;
			const wrong = ( shape, seen ) =>
				seen.error ||
				( broken( seen ) > broken( single ) && '[object Object]' ) ||
				( 'desktop' === shape && seen.html !== single.html && 'previews other output than the single value' );
			[ 'desktop', 'tiers', 'box' ].forEach( ( shape ) => {
				if ( ! wrong( shape, canvas( Edit, name, withShape( shape, names ) ) ) ) {
					return;
				}
				names.forEach( ( attr ) => {
					const what = wrong(
						shape,
						canvas( Edit, name, { ...withShape( 'single', names ), [ attr ]: shaped( kindOf( attr ), shape ) } )
					);
					if ( what ) {
						faults.push( `${ attr } (${ shape }): ${ what }` );
					}
				} );
			} );
		} );
		expect( [ ...new Set( faults ) ] ).toEqual( [] );
	} );
} );
