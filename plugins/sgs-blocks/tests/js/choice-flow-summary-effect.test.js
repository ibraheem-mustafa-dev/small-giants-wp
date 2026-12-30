/**
 * A chosen option's photo treatment (Spec 43 FR-43-24) reaches every summary picture of the showcase layout: the stage
 * photo and the narrow row's thumbnail each get the effect class and the tag that names it. The compact layout draws no
 * treatment on its narrow row, so nothing is added there. What the class draws is tested in a browser
 * (scripts/tests/test-choice-flow-summary-effect.mjs).
 */
import { renderSummaryPanel } from '../../src/blocks/choice-flow/summary.js';
import { buildSummary } from '../../src/blocks/choice-flow/summary-lines.js';

jest.mock( '../../src/blocks/choice-flow/summary-lines.js', () => ( {
	buildSummary: jest.fn(),
	formatMinor: () => '',
} ) );

const PICTURES = [ 'sgs-choice-flow__summary-summary-media', 'sgs-choice-flow__summary-media' ];

const render = ( flow, effect, effectLabel ) => {
	buildSummary.mockReturnValue( { meta: '', lines: [], totalMinor: null, effect, effectLabel } );
	renderSummaryPanel( flow, { base: { variationId: 0, decimals: 2 }, addonRows: [] } );
};

const flowWithPictures = ( layout = 'showcase' ) => {
	const flow = document.createElement( 'div' );
	flow.className = `sgs-choice-flow sgs-choice-flow--layout-${ layout }`;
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

test( 'the compact narrow row gets no treatment and no tag for a screen reader to read', () => {
	const flow = flowWithPictures( 'compact' );
	const row = flow.querySelector( '.sgs-choice-flow__summary-summary-media' );
	render( flow, 'dim', 'Tinted to match' );
	expect( row.classList.contains( 'is-effect-dim' ) ).toBe( false );
	expect( row.querySelector( '.sgs-choice-flow__summary-effect' ) ).toBeNull();
	expect( row.textContent ).toBe( '' );
} );

test( 'a flow with no effect adds no tag', () => {
	const flow = flowWithPictures();
	render( flow, '', '' );
	expect( flow.querySelector( '.sgs-choice-flow__summary-effect' ) ).toBeNull();
} );
