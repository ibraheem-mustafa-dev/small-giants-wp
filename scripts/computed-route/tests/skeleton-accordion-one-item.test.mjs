// One button that opens one panel is an accordion of one item; a panel the draft keeps open from a width up, with no button
// there, is an ordinary box from that width up (rules.accordion).
import test from 'node:test';
import assert from 'node:assert/strict';
import { N, run, find } from './fixtures/skeleton-widgets/build.mjs';
import { doubleClaims } from '../lib/skeleton-double-claims.mjs';

const LOGIC = `class Component {
	state = { ck: null };
	isCk( s ) { return null != s.ck ? s.ck : window.innerWidth >= 1024; }
	renderVals() {
		return { open: this.isCk( this.state ), toggle: () => this.setState( ( s ) => ( { ck: ! this.isCk( s ) } ) ) };
	}
}`;
const page = ( { marked = true, panel = [ 1440 ] } = {} ) => N( 'section', {}, [ N( 'aside', { style: 'display:flex;flex-direction:column' }, [
	N( 'div', { style: 'background:#eee;padding:16px' }, [
		N( 'button', { click: 'toggle' }, [ N( 'span', { words: 'Have these ready' } ), ...( marked ? [ N( 'span', { words: '', attrs: { 'aria-hidden': 'true' }, shown: [ 375, 768 ] } ) ] : [] ) ] ),
		N( 'div', { ifOn: '{{ open }}', shown: panel }, [ N( 'p', { words: 'Your registered business name' } ) ] ),
	].map( ( n ) => ( 'button' === n.tag ? { ...n, o: { ...n.o, attrs: { 'aria-expanded': '{{ open }}' } } } : n ) ) ),
	N( 'p', { words: 'Need a hand?' } ),
] ) ] );
const named = ( r, name ) => find( r.skeleton, ( x ) => name === x.name );

test( 'MUST FAIL: one button opening one panel is a one-item accordion below the width the panel is kept open from, and a box from it up', () => {
	const r = run( page(), LOGIC );
	const [ accordion ] = named( r, 'sgs/accordion' );
	assert.ok( accordion, 'an accordion of one item' );
	assert.equal( accordion.innerBlocks.length, 1 );
	assert.equal( accordion.innerBlocks[ 0 ].attributes.title, 'Have these ready' );
	assert.deepEqual( accordion.widthShown, [ 375, 768 ] );
	const box = find( r.skeleton, ( x ) => 'sgs/container' === x.name && String( x.widthShown ) === '1440' );
	assert.equal( box.length, 1, 'the ordinary box from the width up' );
	assert.equal( box[ 0 ].innerBlocks[ 0 ].attributes.text, 'Have these ready' );
	assert.equal( box[ 0 ].innerBlocks.length, 1 + accordion.innerBlocks[ 0 ].innerBlocks.length );
	assert.deepEqual( doubleClaims( r.skeleton ), [] );
} );

test( 'negative control: a panel shut at every width is the accordion alone, with no second box', () => {
	const r = run( page( { marked: false, panel: [] } ), LOGIC );
	assert.equal( find( r.skeleton, ( x ) => Array.isArray( x.widthShown ) && 'sgs/container' === x.name ).length, 0 );
} );

test( 'negative control: two blocks reading one element at a shared width are still one problem', () => {
	const two = [ { name: 'a/one', draftRef: { tpl: 'x' }, widthShown: [ 375, 768 ] }, { name: 'a/two', draftRef: { tpl: 'x' }, widthShown: [ 768 ] } ];
	assert.equal( doubleClaims( two ).length, 1 );
} );

test( 'MUST FAIL: the fold reads its own header and the words of its closed button, at the paths its title setting is measured on', () => {
	const cal = { headerFontWeight: { slot: '.c:nth-of-type(2) > .h' }, headerPadding: { slot: '.c:nth-of-type(2) > .h', slots: [ '.c:nth-of-type(2) > .h' ] }, itemBackgroundOpen: { slot: '.c:nth-of-type(1)', slots: [ '.c:nth-of-type(1)' ] }, itemTitleFontFamily: { slot: '.c:nth-of-type(1) > .h > .t', slots: [ '.c:nth-of-type(1) > .h > .t' ] } };
	const [ accordion ] = named( run( page(), LOGIC, { calSettings: ( slug ) => ( 'sgs/accordion' === slug ? cal : {} ) } ), 'sgs/accordion' );
	assert.equal( accordion.draftSlotsOnly, true );
	assert.deepEqual( Object.keys( accordion.draftSlots ).sort(), [ '.c:nth-of-type(1) > .h > .t', '.c:nth-of-type(2) > .h' ] );
	assert.notEqual( accordion.draftSlots[ '.c:nth-of-type(1) > .h > .t' ].tpl, accordion.draftSlots[ '.c:nth-of-type(2) > .h' ].tpl, 'the title is the words\' own element' );
	assert.equal( accordion.draftSlotStates, undefined, 'a closed title says nothing of the open one' );
} );

test( 'MUST FAIL: an answer built as one box reading the panel element has no answer padding of the accordion\'s own at any width', () => {
	const [ accordion ] = named( run( page(), LOGIC ), 'sgs/accordion' );
	const [ box ] = accordion.innerBlocks[ 0 ].innerBlocks;
	assert.equal( box.name, 'sgs/container', 'the panel is a child box' );
	const set = accordion.attributes.contentPadding ?? accordion.decided?.contentPadding;
	const zero = { top: '0px', right: '0px', bottom: '0px', left: '0px' };
	assert.deepEqual( set, { desktop: zero, tablet: zero, mobile: zero } );
} );
