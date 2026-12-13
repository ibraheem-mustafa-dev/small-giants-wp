// R083 (3): a review slide's bold title is the block's summary phrase, read at the summary part. Mama's product page prints each review
// as a card with a star run, a bold title (an h3: "Healthy and filling snack"), the review text and the reviewer's initials; the
// slide block (sgs/testimonial) holds the title as `summaryPhrase`, which the review-card variant prints with its own font size and
// colour. The card's slide named only its quote and its reviewer name (rules.slider.slideSlots), so the title's look was never read
// and its words had no part to go to. Each slide now names the element that prints the title at the part `summaryFontSize` is
// calibrated on, as it does the quote and the name.
import test from 'node:test';
import assert from 'node:assert/strict';
import { N, run, find } from './fixtures/skeleton-widgets/build.mjs';

const LOGIC = `class Component {
	state = { rev: 0 };
	trackRef = React.createRef();
	componentDidMount() { this.auto = setInterval( () => this.step( 1 ), 6000 ); }
	step( dir ) { const t = this.trackRef.current; if ( ! t ) return; t.scrollTo( { left: t.scrollLeft + dir * 300 } ); }
	renderVals() {
		return {
			trackRef: this.trackRef,
			reviews: [ { title: 'Healthy and filling snack', text: 'Lovely cookies.', name: 'KA' }, { title: 'Soft', text: 'Soft and filling.', name: 'BO' }, { title: 'A kind gift', text: 'A kind gift.', name: 'CY' } ],
			prev: () => this.step( -1 ),
			next: () => this.step( 1 ),
		};
	}
}`;
const card = ( fields ) => N( 'article', { loop: { list: 'reviews', as: 'r', copies: 3 } }, [
	...( fields.includes( 'title' ) ? [ N( 'h3', { words: ( c ) => `title ${ c }`, text: 'r.title' } ) ] : [] ),
	N( 'p', { words: ( c ) => `text ${ c }`, text: 'r.text' } ),
	N( 'b', { words: ( c ) => `name ${ c }`, text: 'r.name' } ),
] );
const page = ( fields = [ 'title', 'text', 'name' ] ) => N( 'section', {}, [
	N( 'div', { style: 'display:flex' }, [ N( 'button', { click: 'prev', attrs: { 'aria-label': 'Previous' }, words: '←' } ), N( 'button', { click: 'next', attrs: { 'aria-label': 'Next' }, words: '→' } ) ] ),
	N( 'div', { ref: 'trackRef' }, [ card( fields ) ] ),
] );
const CAL = { quoteFontSize: { slot: '.sgs-testimonial__quote' }, nameFontWeight: { slot: '.n > .name' }, summaryFontSize: { slot: '.sgs-testimonial__summary' } };
const slidesOf = ( r ) => find( r.skeleton, ( x ) => 'sgs/testimonial-slider' === x.name )[ 0 ]?.innerBlocks ?? [];
const cal = ( c = CAL ) => ( slug ) => ( 'sgs/testimonial' === slug ? c : {} );

test( 'MUST FAIL: each slide names the draft element that prints its title at the summary part, beside the quote and the name', () => {
	const s = slidesOf( run( page(), LOGIC, { calSettings: cal() } ) );
	assert.equal( s.length, 3 );
	s.forEach( ( slide, c ) => {
		assert.deepEqual( Object.keys( slide.draftSlots ).sort(), [ '.n > .name', '.sgs-testimonial__quote', '.sgs-testimonial__summary' ], `slide ${ c }` );
		const title = slide.draftSlots[ '.sgs-testimonial__summary' ];
		assert.ok( title.tpl.endsWith( `#${ c }` ), `slide ${ c } reads its own title` );
		assert.notEqual( title.tpl, slide.draftSlots[ '.sgs-testimonial__quote' ].tpl, 'the title and the quote are different elements' );
	} );
} );

test( 'controls: a card with no title names none, a block with no summary calibration names none, and the quote and name are unchanged', () => {
	const none = slidesOf( run( page( [ 'text', 'name' ] ), LOGIC, { calSettings: cal() } ) );
	none.forEach( ( slide ) => assert.deepEqual( Object.keys( slide.draftSlots ).sort(), [ '.n > .name', '.sgs-testimonial__quote' ] ) );
	const bare = slidesOf( run( page(), LOGIC, { calSettings: cal( { quoteFontSize: CAL.quoteFontSize, nameFontWeight: CAL.nameFontWeight } ) } ) );
	bare.forEach( ( slide ) => assert.deepEqual( Object.keys( slide.draftSlots ).sort(), [ '.n > .name', '.sgs-testimonial__quote' ] ) );
} );
