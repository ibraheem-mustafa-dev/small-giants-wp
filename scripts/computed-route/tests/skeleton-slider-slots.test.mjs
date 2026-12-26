// A slider's slides read their parts' look at the draft's own elements (lib/skeleton-child-slots.mjs::slideSlots, rules.slider.slideSlots).
// Eye Care Home's review rail is a scrolled track of review cards: each slide is a sgs/testimonial read only at its card, so the
// block's quote and reviewer name were never paired with the card's text and name elements (Fill listed "unpaired-part: quoteFontSize
// paints the quote part ... font-size 17px was read from an element the draft does not pair"), and the block's default quote colour
// (white) stood on a white card. Each slide now names the element that prints each matched field at the part's calibrated path.
import test from 'node:test';
import assert from 'node:assert/strict';
import { N, run, find } from './fixtures/skeleton-widgets/build.mjs';
import { slideSlots } from '../lib/skeleton-child-slots.mjs';

const LOGIC = `class Component {
	state = { rev: 0 };
	trackRef = React.createRef();
	componentDidMount() { this.auto = setInterval( () => this.step( 1 ), 6000 ); }
	step( dir ) { const t = this.trackRef.current; if ( ! t ) return; t.scrollTo( { left: t.scrollLeft + dir * 300 } ); }
	renderVals() {
		return {
			trackRef: this.trackRef,
			reviews: [ { text: 'Lovely cookies.', name: 'Ann' }, { text: 'Soft and filling.', name: 'Bo' }, { text: 'A kind gift.', name: 'Cy' } ],
			prev: () => this.step( -1 ),
			next: () => this.step( 1 ),
		};
	}
}`;
const slides = N( 'article', { loop: { list: 'reviews', as: 'r', copies: 3 } }, [ N( 'p', { words: ( c ) => `text ${ c }`, text: 'r.text' } ), N( 'b', { words: ( c ) => `name ${ c }`, text: 'r.name' } ) ] );
const page = () => N( 'section', {}, [
	N( 'div', { style: 'display:flex' }, [ N( 'button', { click: 'prev', attrs: { 'aria-label': 'Previous' }, words: '←' } ), N( 'button', { click: 'next', attrs: { 'aria-label': 'Next' }, words: '→' } ) ] ),
	N( 'div', { ref: 'trackRef' }, [ slides ] ),
] );
const CAL = { quoteFontSize: { slot: '.sgs-testimonial__quote' }, nameFontWeight: { slot: '.n > .name' }, quoteColour: { slot: '.sgs-testimonial__quote' } };
const slidesOf = ( r ) => find( r.skeleton, ( x ) => 'sgs/testimonial-slider' === x.name )[ 0 ]?.innerBlocks ?? [];

test( 'MUST FAIL: each slide names the draft elements that print its quote and its reviewer name at the calibrated parts', () => {
	const r = run( page(), LOGIC, { calSettings: ( slug ) => ( 'sgs/testimonial' === slug ? CAL : {} ) } );
	const s = slidesOf( r );
	assert.equal( s.length, 3 );
	s.forEach( ( slide, c ) => {
		const slots = slide.draftSlots;
		assert.deepEqual( Object.keys( slots ).sort(), [ '.n > .name', '.sgs-testimonial__quote' ], `slide ${ c } names its two parts` );
		assert.ok( Object.values( slots ).every( ( f ) => f.tpl.endsWith( `#${ c }` ) ), `slide ${ c } reads its own copy, not the first slide's` );
	} );
	assert.notEqual( s[ 0 ].draftSlots[ '.sgs-testimonial__quote' ].tpl, s[ 0 ].draftSlots[ '.n > .name' ].tpl, 'the quote and the name are different elements' );
} );

test( 'negative control: with no calibration, or no slideSlots entry, a slide has no slots', () => {
	assert.equal( slidesOf( run( page(), LOGIC ) ).filter( ( s ) => s.draftSlots ).length, 0, 'no calibrated slot, no draftSlots' );
	const off = run( page(), LOGIC, { calSettings: ( slug ) => ( 'sgs/testimonial' === slug ? CAL : {} ), off: [ 'slider.slideSlots' ] } );
	assert.equal( slidesOf( off ).filter( ( s ) => s.draftSlots ).length, 0, 'MUST FAIL: without the decisions entry nothing is paired' );
} );

// A part that wraps fields (a review card's name-and-date line: its rule and spacing) is no loop field of its own, so it is read
// at the element of the slide that holds exactly those fields (rules.slider.slideWraps).
const DATED = LOGIC.replace( /name: '(\w+)' \}/g, "name: '$1', date: 'May 2026' }" );
const field = ( tag, key ) => N( tag, { words: ( c ) => `${ key } ${ c }`, text: `r.${ key }` } );
const card = ( kids ) => N( 'div', { ref: 'trackRef' }, [ N( 'article', { loop: { list: 'reviews', as: 'r', copies: 3 } }, kids ) ] );
const dated = ( kids ) => N( 'section', {}, [
	N( 'div', { style: 'display:flex' }, [ N( 'button', { click: 'prev', attrs: { 'aria-label': 'Previous' }, words: '←' } ), N( 'button', { click: 'next', attrs: { 'aria-label': 'Next' }, words: '→' } ) ] ),
	card( kids ),
] );
const WRAPPED = { ...CAL, reviewDateFontSize: { slot: '.f > .date' }, reviewFooterBorder: { slot: '.f' } };
const read = ( kids ) => slidesOf( run( dated( kids ), DATED, { calSettings: ( slug ) => ( 'sgs/testimonial' === slug ? WRAPPED : {} ) } ) );

test( 'MUST FAIL: the line holding the reviewer name and the date is read at its own slot, each slide its own copy', () => {
	const s = read( [ field( 'p', 'text' ), N( 'div', {}, [ field( 'b', 'name' ), field( 'span', 'date' ) ] ) ] );
	assert.equal( s.length, 3 );
	s.forEach( ( slide, c ) => assert.ok( slide.draftSlots[ '.f' ]?.tpl.endsWith( `#${ c }` ), `slide ${ c } reads its own line` ) );
	assert.notEqual( s[ 0 ].draftSlots[ '.f' ].tpl, s[ 0 ].draftSlots[ '.n > .name' ].tpl );
} );

test( 'negative control: a card with no line of its own, or one that also holds the quote, has no wrapper slot', () => {
	assert.ok( read( [ field( 'p', 'text' ), field( 'b', 'name' ), field( 'span', 'date' ) ] ).every( ( s ) => ! ( '.f' in s.draftSlots ) ), 'name and date straight in the card' );
	assert.ok( read( [ N( 'div', {}, [ field( 'p', 'text' ), field( 'b', 'name' ), field( 'span', 'date' ) ] ) ] ).every( ( s ) => ! ( '.f' in s.draftSlots ) ), 'one box holding the quote too' );
} );

test( 'negative control: the slide itself is never the line, even where its copy holds no other matched field', () => {
	const slide = { key: 's' };
	const kids = [ { key: 'n', parentKey: 's' }, { key: 'd', parentKey: 's' } ];
	const m = { byKey: { s: slide }, kids: ( e ) => ( e === slide ? kids : [] ) };
	const r = slideSlots( { wraps: { reviewFooterBorder: [ 'reviewerName', 'reviewDate' ] }, fields: [ { key: 'reviewerName', element: 'n' }, { key: 'reviewDate', element: 'd' } ], slide, m, entry: ( e ) => ( { template: { key: e.key } } ), finder: ( e ) => e.key, settings: WRAPPED } );
	assert.deepEqual( r.slots, {} );
} );

// A draft may type its date as loose text in the line itself (`<div><b>{{ name }}</b> · {{ date }}</div>`): the element printing
// that field is then the line.
test( 'the line is the field\'s own element where that element holds the other field', () => {
	const slide = { key: 's' };
	const line = { key: 'd', parentKey: 's' };
	const name = { key: 'n', parentKey: 'd' };
	const kids = { s: [ line ], d: [ name ] };
	const m = { byKey: { s: slide, d: line }, kids: ( e ) => kids[ e.key ] ?? [] };
	for ( const keys of [ [ 'reviewerName', 'reviewDate' ], [ 'reviewDate', 'reviewerName' ] ] ) {
		const r = slideSlots( { wraps: { reviewFooterBorder: keys }, fields: [ { key: 'reviewerName', element: 'n' }, { key: 'reviewDate', element: 'd' } ], slide, m, entry: ( e ) => ( { template: { key: e.key } } ), finder: ( e ) => e.key, settings: WRAPPED } );
		assert.deepEqual( r.slots, { '.f': 'd' }, keys[ 0 ] );
	}
} );
