// Controls that scroll a row no slider block takes are the row's own block's arrows and dots (rules.slider.scrollRow): the row
// stays a container, switches on those the draft draws, takes the draft's buttons and reads their look at its arrow and dot parts.
// Inputs: a synthetic draft (tests/fixtures/skeleton-widgets/build.mjs) and invented container calibration slots.
import test from 'node:test';
import assert from 'node:assert/strict';
import { N, find } from './fixtures/skeleton-widgets/build.mjs';
import { runWidgets } from './fix-skeleton-helper.mjs';

const ARROW = '.sgs-container__scroll-nav > .sgs-container__arrow';
const DOT_ROW = '.sgs-container__scroll-nav > .sgs-container__dots';
const SLOTS = {
	arrowColourBorder: { slots: [ `${ ARROW }:nth-of-type(1)`, `${ ARROW }:nth-of-type(2)` ] },
	dotGap: { slot: DOT_ROW },
};
const CAL_SETTINGS = ( slug ) => ( 'sgs/container' === slug ? SLOTS : {} );
const LOGIC = `class Component {
	giftRef = React.createRef();
	step( dir ) { const t = this.giftRef.current; if ( ! t ) return; t.scrollTo( { left: t.scrollLeft + dir * 270 } ); }
	go( i ) { const t = this.giftRef.current; if ( ! t ) return; t.scrollTo( { left: i * 270 } ); }
	renderVals() {
		return {
			giftRef: this.giftRef,
			gifts: [ { moment: 'Birthday', name: 'Box', line: 'Six cookies', price: '12', href: 'a' }, { moment: 'Thanks', name: 'Bag', line: 'Four cookies', price: '9', href: 'b' }, { moment: 'New baby', name: 'Tin', line: 'Ten cookies', price: '20', href: 'c' } ],
			dots: [ 1, 2, 3 ],
			prev: () => this.step( -1 ),
			next: () => this.step( 1 ),
			goTo: () => this.go( 0 ),
		};
	}
}`;
const word = ( tag, f ) => N( tag, { words: ( c ) => `${ f } ${ c }`, text: `g.${ f }` } );
const cards = N( 'a', { loop: { list: 'gifts', as: 'g', copies: 3 }, attrs: { href: '/gift' } }, [ word( 'span', 'moment' ), word( 'h3', 'name' ), word( 'p', 'line' ), word( 'b', 'price' ) ] );
const arrows = () => N( 'div', { style: 'display:flex' }, [ N( 'button', { click: 'prev', attrs: { 'aria-label': 'Previous' }, words: '←' } ), N( 'button', { click: 'next', attrs: { 'aria-label': 'Next' }, words: '→' } ) ] );
const dotRow = () => N( 'div', { style: 'display:flex' }, [ N( 'button', { loop: { list: 'dots', as: 'd', copies: 3 }, click: 'goTo', attrs: { 'aria-label': 'Go to slide' } } ) ] );
const page = ( { withArrows = true, withDots = true } = {} ) => N( 'section', {}, [
	N( 'h2', { words: 'Gifts' } ),
	N( 'div', { ref: 'giftRef', style: 'display:grid' }, [ cards ] ),
	...( withDots ? [ dotRow() ] : [] ),
	...( withArrows ? [ arrows() ] : [] ),
] );
const run = ( root ) => {
	const r = runWidgets( root, LOGIC, { calSettings: CAL_SETTINGS } );
	const rows = find( r.skeleton, ( n ) => 'sgs/container' === n.name && ( n.attributes?.scrollArrows || n.attributes?.scrollDots ) );
	return { r, rows, row: rows[ 0 ], buttons: r.proposal.rows.filter( ( x ) => 'button' === x.tag ).map( ( x ) => x.key ), blocks: find( r.skeleton, ( n ) => /button/.test( n.name ?? '' ) ) };
};

test( 'MUST FAIL without the rule: the row switches on the arrows and dots the draft draws, and no button blocks are built for them', () => {
	const { rows, row, blocks, buttons } = run( page() );
	assert.equal( rows.length, 1 );
	assert.equal( row.attributes.scrollArrows, true );
	assert.equal( row.attributes.scrollDots, true );
	assert.deepEqual( blocks.filter( ( b ) => buttons.includes( b.draftRef?.tpl ) ), [], 'no block is built for a control' );
} );

test( 'their look is read at the row\'s arrow parts and dot row', () => {
	const { row, buttons } = run( page() );
	const slots = row.draftSlots ?? {};
	const arrowKeys = [ 1, 2 ].map( ( i ) => slots[ `${ ARROW }:nth-of-type(${ i })` ]?.tpl );
	assert.ok( arrowKeys.every( ( k ) => buttons.includes( k ) ), JSON.stringify( slots ) );
	assert.notEqual( arrowKeys[ 0 ], arrowKeys[ 1 ] );
	assert.ok( slots[ DOT_ROW ], 'the dot row is read' );
} );

test( 'only the controls the draft draws are switched on', () => {
	const dots = run( page( { withArrows: false } ) ).row;
	assert.equal( dots.attributes.scrollDots, true );
	assert.equal( dots.attributes.scrollArrows, undefined );
	const arrowsOnly = run( page( { withDots: false } ) ).row;
	assert.equal( arrowsOnly.attributes.scrollArrows, true );
	assert.equal( arrowsOnly.attributes.scrollDots, undefined );
} );

test( 'a row the draft also turns by itself is reported: the container has no autoplay', () => {
	const timed = LOGIC.replace( 'renderVals() {', 'componentDidMount() { this.auto = setInterval( () => this.step( 1 ), 6000 ); }\n\trenderVals() {' );
	const rows = runWidgets( page(), timed, { calSettings: CAL_SETTINGS } ).proposal.rows;
	assert.ok( rows.some( ( x ) => /also turns by itself/.test( x.missingFeature ?? '' ) ) );
	assert.ok( run( page() ).r.proposal.rows.every( ( x ) => ! /also turns by itself/.test( x.missingFeature ?? '' ) ), 'control: an untimed row reports nothing' );
} );

test( 'control: a row the draft gives no controls switches nothing on', () => {
	assert.equal( run( page( { withArrows: false, withDots: false } ) ).rows.length, 0 );
} );
