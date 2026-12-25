// Review cards nothing moves are the testimonial slider with its arrows, dots and autoplay off, and the stars a slide prints
// are its own rating (Spec 48 FR-48-6; lib/skeleton-widgets.mjs, decisions rules.slider.still and rules.slider.rating). Pure
// functions only. Mutation list: tests/skeleton-slider-still.mutations.json.
import test from 'node:test';
import assert from 'node:assert/strict';
import { decisionsProblems } from '../lib/skeleton-facts.mjs';
import { facts, N, run, row, find, REPO } from './fixtures/skeleton-widgets/build.mjs';

const LOGIC = `class Component {
	renderVals() {
		return { reviews: [ { text: 'Lovely, would buy again.', name: 'Ann' }, { text: 'Soft and filling.', name: 'Bo' }, { text: 'A kind gift.', name: 'Cy' } ] };
	}
}`;
const QUOTES = [ 'Lovely, would buy again.', 'Soft and filling.', 'A kind gift.' ];
// A grid of cards: `first` the elements above the quote, `quote` and `name` the elements printing the two fields.
const grid = ( { first = [ N( 'div', { words: '★★★★★' } ) ], quote = {}, name = 'b', last = [], before = [] } = {} ) => N( 'section', {}, [
	N( 'h2', { words: 'Reviews' } ),
	N( 'div', { style: 'display:grid' }, [ ...before, N( 'article', { loop: { list: 'reviews', as: 'r', copies: 3 } }, [
		...first,
		N( quote.tag ?? 'p', { words: ( c ) => ( quote.wrap ?? ( ( w ) => w ) )( QUOTES[ c ] ), text: 'r.text' } ),
		N( name, { words: ( c ) => [ 'Ann', 'Bo', 'Cy' ][ c ], text: 'r.name' } ),
		...last,
	] ) ] ),
] );
const propose = ( o, opts ) => run( grid( o ), LOGIC, opts );
const sliders = ( r ) => find( r.skeleton, ( x ) => 'sgs/testimonial-slider' === x.name );

test( 'MUST FAIL: a still grid of named reviews is the testimonial slider, moving nothing, with one testimonial a card', () => {
	const r = propose();
	const host = row( r, 'Root/3#0' );
	assert.deepEqual( [ host.block, host.rule ], [ 'sgs/testimonial-slider', 'slider' ] );
	assert.deepEqual( host.attributes, { showArrows: false, showDots: false, autoplay: false, loopCarousel: false }, 'the draft draws no control and no timer' );
	assert.deepEqual( sliders( r )[ 0 ].innerBlocks.map( ( k ) => [ k.name, k.draftRef ] ), [ 0, 1, 2 ].map( ( c ) => [ 'sgs/testimonial', { tpl: `Root/4#${ c }` } ] ), 'each card is read at its own element' );
	assert.equal( sliders( propose( {}, { off: [ 'slider.still' ] } ) ).length, 0, 'without the entry the grid stays a container of texts' );
} );

test( 'MUST FAIL: the stars a card prints are its testimonial\'s rating, counted filled', () => {
	const stars = ( words ) => sliders( propose( { first: [ N( 'div', { words } ) ] } ) )[ 0 ].innerBlocks.map( ( k ) => k.attributes );
	assert.deepEqual( stars( ( c ) => [ '★★★★★', '★★★★☆', '★ ★ ★ ☆ ☆' ][ c ] ), [ 5, 4, 3 ].map( ( n ) => ( { showRating: true, ratingStars: n } ) ) );
	assert.deepEqual( stars( '5 out of 5' ), [ {}, {}, {} ], 'a score in words draws no stars, so the block is not told to draw them' );
	assert.deepEqual( sliders( propose( {}, { off: [ 'slider.rating' ] } ) )[ 0 ].innerBlocks.map( ( k ) => k.attributes ), [ {}, {}, {} ] );
} );

test( 'a quotation reads as a review with no rating: quotation marks round the words, or the quotation element', () => {
	assert.equal( sliders( propose( { first: [], quote: { wrap: ( w ) => `“${ w }”` } } ) ).length, 1 );
	assert.equal( sliders( propose( { first: [], quote: { tag: 'blockquote' } } ) ).length, 1 );
} );

test( 'NEGATIVE: a card with no rating or quotation, a priced card, a card headed by its name, one card that is no review, and cards beside other content stay as they are', () => {
	assert.equal( sliders( propose( { first: [] } ) ).length, 0, 'a team or service card: words and a name alone' );
	assert.equal( sliders( propose( { last: [ N( 'span', { words: '£12.00' } ) ] } ) ).length, 0, 'a product card shows its rating and its price' );
	assert.equal( sliders( propose( { name: 'h3' } ) ).length, 0, 'a card headed by its name is about the name, not by it' );
	assert.equal( sliders( propose( { first: [ N( 'div', { words: ( c ) => ( 2 === c ? 'New' : '★★★★★' ) } ) ] } ) ).length, 0, 'every card must read as a review' );
	assert.equal( sliders( propose( { before: [ N( 'p', { words: 'What people say' } ) ] } ) ).length, 0, 'a holder of other content is not the cards\' own grid' );
} );

test( 'MUST FAIL: the decisions data names a rating setting the slide block has', () => {
	const f = facts( REPO );
	assert.deepEqual( decisionsProblems( f ), [] );
	f.decisions.rules.slider = { ...f.decisions.rules.slider, rating: { ...f.decisions.rules.slider.rating, stars: 'nope' } };
	assert.ok( decisionsProblems( f ).some( ( p ) => /rules\.slider\.rating\.stars names nope/.test( p ) ) );
} );
