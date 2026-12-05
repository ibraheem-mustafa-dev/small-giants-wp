/**
 * The shape atom's border, held to the shared assembler. PHP prints it through `sgs_border_element_decls()`; the editor twin
 * (`atoms/shape.js`) paints it through `utils/border-preview.js`. The two are not byte-identical (the Node parity gate
 * `scripts/tests/test-media-emitter-parity.mjs` carves the border out), so this test runs the PHP emitter on the same slot and
 * compares what each paints on the surface at desktop, with every shorthand spelled out as one width, style and colour per side.
 */
import { execFileSync } from 'child_process';
import fs from 'fs';
import os from 'os';
import path from 'path';

import { emit as shape } from '../../src/components/media/atoms/shape';

const SLOT = { prefix: 'm' };
const attrsOf = ( settings ) => {
	const attrs = { mSource: { kind: 'image', width: 1600, height: 900 } };
	Object.entries( settings ).forEach( ( [ base, value ] ) => {
		attrs[ `m${ base }` ] = value;
	} );
	return attrs;
};
const box = ( v ) => ( { top: v, right: v, bottom: v, left: v } );
const SIDES = [ 'top', 'right', 'bottom', 'left' ];

const CASES = {
	'plain string width, style and colour': { BorderWidth: box( 2 ), BorderStyle: 'dashed', BorderColour: '#ff0000' },
	'one side': { BorderWidth: { top: 3 }, BorderColour: '#123456' },
	'style per side': { BorderWidth: box( 2 ), BorderStyle: { top: 'dashed', bottom: 'dotted' }, BorderColour: '#111111' },
	'colour per side': { BorderWidth: box( 2 ), BorderStyle: 'solid', BorderColour: { top: '#111111', left: '#222222' } },
};

/** `.u{...}` base rule of a surface at desktop as its declarations. */
function surfaceDecls( css ) {
	const m = /(?:^|\})\.u\{([^{}]*)\}/.exec( css );
	return m ? m[ 1 ].split( ';' ).filter( Boolean ).map( ( d ) => [ d.slice( 0, d.indexOf( ':' ) ), d.slice( d.indexOf( ':' ) + 1 ) ] ) : [];
}

/** Every border declaration as `side-kind: value`, shorthands spelled out in CSS order (the later declaration wins). */
function expand( decls ) {
	const out = {};
	const sidesOf = ( v ) => {
		const p = v.trim().split( /\s+/ );
		const [ t, r = t, b = t, l = r ] = p;
		return { top: t, right: r, bottom: b, left: l };
	};
	for ( const [ prop, value ] of decls ) {
		for ( const kind of [ 'width', 'style', 'color' ] ) {
			if ( prop === `border-${ kind }` ) {
				SIDES.forEach( ( s ) => ( out[ `${ s }-${ kind }` ] = sidesOf( value )[ s ] ) );
			}
			SIDES.forEach( ( s ) => {
				if ( prop === `border-${ s }-${ kind }` ) {
					out[ `${ s }-${ kind }` ] = value.trim();
				}
			} );
		}
	}
	// A zero width paints no border, so its style and colour are not compared.
	for ( const s of SIDES ) {
		if ( ! out[ `${ s }-width` ] || parseFloat( out[ `${ s }-width` ] ) === 0 ) {
			out[ `${ s }-width` ] = '0';
			delete out[ `${ s }-style` ];
			delete out[ `${ s }-color` ];
		}
	}
	return out;
}

describe( 'shape atom border: editor twin and PHP assembler paint the same', () => {
	const tmp = path.join( os.tmpdir(), `sgs-shape-border-${ process.pid }.json` );
	let php;
	beforeAll( () => {
		const cases = Object.entries( CASES ).map( ( [ id, settings ] ) => ( {
			id,
			atom: 'shape',
			slot: SLOT,
			attrs: attrsOf( settings ),
			uid: 'u',
			helper: false,
		} ) );
		fs.writeFileSync( tmp, JSON.stringify( { cases, lengths: [], helpers: [] } ) );
		try {
			php = JSON.parse(
				execFileSync( 'php', [ path.join( __dirname, '..', '..', 'scripts', 'tests', 'php', 'media-emitter-runner.php' ), tmp ], { encoding: 'utf8', maxBuffer: 1 << 26 } )
			);
		} finally {
			fs.unlinkSync( tmp );
		}
	} );

	Object.entries( CASES ).forEach( ( [ id, settings ] ) => {
		it( `${ id }: the same width, style and colour on each side`, () => {
			const js = expand( surfaceDecls( shape( SLOT, attrsOf( settings ), 'u', false ) ) );
			const ph = expand( surfaceDecls( php[ id ] ) );
			expect( Object.keys( ph ).length ).toBeGreaterThan( 0 );
			expect( js ).toEqual( ph );
		} );
	} );

	it( 'a flat hover colour paints on hover in both', () => {
		const settings = { ...CASES[ 'plain string width, style and colour' ], BorderColourHover: '#00ff00' };
		const js = shape( SLOT, attrsOf( settings ), 'u', false );
		expect( js ).toContain( '@media(hover:hover){.u:hover{border-color:#00ff00;}}' );
		const run = ( () => {
			fs.writeFileSync( tmp, JSON.stringify( { cases: [ { id: 'h', atom: 'shape', slot: SLOT, attrs: attrsOf( settings ), uid: 'u', helper: false } ], lengths: [], helpers: [] } ) );
			try {
				return JSON.parse( execFileSync( 'php', [ path.join( __dirname, '..', '..', 'scripts', 'tests', 'php', 'media-emitter-runner.php' ), tmp ], { encoding: 'utf8', maxBuffer: 1 << 26 } ) ).h;
			} finally {
				fs.unlinkSync( tmp );
			}
		} )();
		expect( run ).toContain( '@media(hover:hover){.u:hover{border-color:#00ff00;}}' );
	} );

	it( 'a slot with no width above zero paints no border in either', () => {
		expect( shape( SLOT, attrsOf( { BorderWidth: box( 0 ), BorderColour: '#ff0000' } ), 'u', false ) ).toBe( '' );
	} );

	it( 'a mask paints no border', () => {
		const css = shape( SLOT, attrsOf( { ...CASES[ 'plain string width, style and colour' ], Shape: { shape: 'hexagon' } } ), 'u', true );
		expect( css ).not.toContain( 'border-' );
	} );
} );
