/**
 * A chosen option's photo treatment (Spec 43 FR-43-24) reaches every summary picture: the stage photo and the narrow
 * row's thumbnail each get the effect class and the tag that names it.
 */
import { renderSummaryPanel } from '../../src/blocks/choice-flow/summary.js';
import { buildSummary } from '../../src/blocks/choice-flow/summary-lines.js';

jest.mock( '../../src/blocks/choice-flow/summary-lines.js', () => ( {
	buildSummary: jest.fn(),
	formatMinor: () => '',
} ) );

const fs = require( 'fs' );
const path = require( 'path' );

const css = fs.readFileSync( path.resolve( __dirname, '../../src/blocks/choice-flow/style.css' ), 'utf8' );

const PICTURES = [ 'sgs-choice-flow__summary-summary-media', 'sgs-choice-flow__summary-media' ];

const render = ( flow, effect, effectLabel ) => {
	buildSummary.mockReturnValue( { meta: '', lines: [], totalMinor: null, effect, effectLabel } );
	renderSummaryPanel( flow, { base: { variationId: 0, decimals: 2 }, addonRows: [] } );
};

const flowWithPictures = () => {
	const flow = document.createElement( 'div' );
	flow.innerHTML = `<aside class="sgs-choice-flow__summary">${ PICTURES.map(
		( name ) => `<span class="${ name }"><img class="sgs-choice-flow__summary-image" alt=""></span>`
	).join( '' ) }</aside>`;
	return flow;
};

test.each( PICTURES )( '%s is treated and tagged while an effect is chosen, and cleared without one', ( name ) => {
	const flow = flowWithPictures();
	const picture = flow.querySelector( `.${ name }` );

	render( flow, 'dim', 'Tinted to match' );
	expect( picture.classList.contains( 'is-effect-dim' ) ).toBe( true );
	const tag = picture.querySelector( '.sgs-choice-flow__summary-effect' );
	expect( tag.textContent ).toBe( 'Tinted to match' );
	expect( tag.hidden ).toBe( false );

	render( flow, '', '' );
	expect( picture.classList.contains( 'is-effect-dim' ) ).toBe( false );
	expect( tag.hidden ).toBe( true );
	expect( picture.querySelectorAll( '.sgs-choice-flow__summary-effect' ) ).toHaveLength( 1 );
} );

test( 'a flow with no effect adds no tag', () => {
	const flow = flowWithPictures();
	render( flow, '', '' );
	expect( flow.querySelector( '.sgs-choice-flow__summary-effect' ) ).toBeNull();
} );

test( 'the thumbnail holds the tag, and the showcase treatments cover it', () => {
	const bare = css.replace( /\/\*[\s\S]*?\*\//g, '' );
	const rule = bare.match( /\.sgs-choice-flow--layout-showcase \.sgs-choice-flow__summary-summary-media \{([^}]*)\}/ );
	expect( rule[ 1 ] ).toMatch( /position:\s*relative/ );
	[ 'dim', 'deepen', 'soften', 'brighten' ].forEach( ( effect ) => {
		expect( bare ).toContain( `:is(.sgs-choice-flow__summary-media, .sgs-choice-flow__summary-summary-media).is-effect-${ effect } ` );
	} );
} );
