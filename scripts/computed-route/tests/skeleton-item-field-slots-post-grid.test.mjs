// A post grid's card parts are read at the draft elements that print them (data/skeleton-decisions.json `rules.itemFieldSlots`,
// lib/skeleton-item-field-slots.mjs): the title, the date (the block's `meta` line), the excerpt and the category badge each at the
// element of the loop's first copy that prints that field, and the card's own settings (radius, fill, shadow) at the first copy
// itself. A draft `cat` field is the category part by the `category` role (data/item-roles.json). Before this the article's
// "More from the blog" grid had no card slots, so its card title, date, excerpt and tag were never read (Indus register IN-129).
// The fields and words are the Indus draft's own post list (`cat`, `date`, `title`, `excerpt`); the other clients' drafts draw no post grid.
// The one-setting-two-elements tie (lib/fill-resolve-element.mjs::ownerKeeps) is tested in tests/fill-owner-initial-read.test.mjs.
// Pure functions and a temporary folder only: no command, no site. Mutation list: tests/skeleton-item-field-slots-post-grid.mutations.json.
import test from 'node:test';
import assert from 'node:assert/strict';
import { decisionsProblems } from '../lib/skeleton-facts.mjs';
import { ITEM_ROLES, fieldRoles } from '../lib/fill-list-content.mjs';
import { facts, N, run, find, REPO } from './fixtures/skeleton-widgets/build.mjs';

const POSTS = [
	{ cat: 'Seasonal', date: 'Feb 2026', title: 'Supporting the trade through Ramadan', excerpt: 'How we plan stock across rice, flour, oils and spices.' },
	{ cat: 'Company news', date: 'Jan 2026', title: 'Inside our Birmingham packing line', excerpt: 'A look at how orders are packed.' },
	{ cat: 'Products', date: 'Dec 2025', title: 'Falak rice exclusive UK distribution', excerpt: 'Our new exclusive range.' },
	{ cat: 'Industry', date: 'Nov 2025', title: 'Ordering ahead for Eid', excerpt: 'Plan stock early.' },
];
const LOGIC = `class Component { renderVals() { return { ps: ${ JSON.stringify( POSTS ) } }; } }`;
const CARD = '.sgs-post-grid__inner > .sgs-post-grid__card:nth-of-type(1)';
const SLOT = { title: `${ CARD } > .sgs-post-grid__content > .sgs-post-grid__title`, meta: `${ CARD } > .sgs-post-grid__content > .sgs-post-grid__meta`, excerpt: `${ CARD } > .sgs-post-grid__content > .sgs-post-grid__excerpt`, badge: `${ CARD } > .sgs-post-grid__category-badge` };
// Settings of sgs/post-grid as calibration records them: the part's own colour and size settings, each at its slot.
const PARTS = { titleColour: SLOT.title, titleFontSize: SLOT.title, metaColour: SLOT.meta, metaFontSize: SLOT.meta, excerptColour: SLOT.excerpt, excerptFontSize: SLOT.excerpt, categoryBadgeColour: SLOT.badge, categoryBadgeBgColour: SLOT.badge };
const CARD_SETTINGS = { cardRadius: CARD, cardBgColour: CARD, shadow: CARD };
const cal = ( ...maps ) => () => Object.fromEntries( maps.flatMap( ( m ) => Object.entries( m ) ).map( ( [ s, slot ] ) => [ s, { slot } ] ) );
const WORDS = ( key ) => ( i ) => POSTS[ i ][ key ];
// Field order is the draft's: category, date, title, excerpt.
const page = ( names = { cat: 'p.cat', date: 'p.date', title: 'p.title', excerpt: 'p.excerpt' } ) => N( 'section', {}, [ N( 'div', { style: 'display:grid' }, [ N( 'div', { loop: { list: 'ps', as: 'p', copies: 4 }, row: true, box: [ 150, 100 ] }, [
	N( 'span', { words: WORDS( 'cat' ), text: names.cat } ), N( 'span', { words: WORDS( 'date' ), text: names.date } ), N( 'span', { words: WORDS( 'title' ), text: names.title } ), N( 'span', { words: WORDS( 'excerpt' ), text: names.excerpt } ),
] ) ] ) ] );
const decided = { surfaces: { fixture: { 'Root/2#0': { block: 'sgs/post-grid' } } } };
const result = ( root, o = {} ) => run( root, LOGIC, { clientDecisions: decided, calSettings: cal( PARTS ), ...o } );
const grid = ( root, o ) => find( result( root, o ).skeleton, ( x ) => 'sgs/post-grid' === x.name )[ 0 ];
const notes = ( root, o ) => result( root, o ).proposal.rows.find( ( x ) => 'sgs/post-grid' === x.block ).slotNotes;

test( 'the card title, date, excerpt and category are each read at the draft element that prints them', () => {
	const n = grid( page() );
	assert.ok( n, 'the fixture proposes an sgs/post-grid node' );
	const slots = n.draftSlots || {};
	assert.deepEqual( Object.keys( slots ).sort(), Object.values( SLOT ).sort(), `post-grid draftSlots are ${ JSON.stringify( slots ) }; expected one per card part (title, meta, excerpt, category badge)` );
	assert.deepEqual( slots[ SLOT.title ], { tpl: 'Root/6#0' }, 'the title span' );
	assert.deepEqual( slots[ SLOT.meta ], { tpl: 'Root/5#0' }, 'the date span' );
	assert.deepEqual( slots[ SLOT.excerpt ], { tpl: 'Root/7#0' }, 'the excerpt span' );
	assert.deepEqual( slots[ SLOT.badge ], { tpl: 'Root/4#0' }, 'the category span' );
} );

test( 'the part is found by the field it prints, whatever the order the draft prints them in, and a field named category is the category too', () => {
	const swapped = N( 'section', {}, [ N( 'div', { style: 'display:grid' }, [ N( 'div', { loop: { list: 'ps', as: 'p', copies: 4 }, row: true, box: [ 150, 100 ] }, [
		N( 'span', { words: WORDS( 'title' ), text: 'p.title' } ), N( 'span', { words: WORDS( 'excerpt' ), text: 'p.excerpt' } ), N( 'span', { words: WORDS( 'date' ), text: 'p.date' } ), N( 'span', { words: WORDS( 'cat' ), text: 'p.category' } ),
	] ) ] ) ] );
	const slots = grid( swapped ).draftSlots;
	assert.deepEqual( slots[ SLOT.title ], { tpl: 'Root/4#0' } );
	assert.deepEqual( slots[ SLOT.excerpt ], { tpl: 'Root/5#0' } );
	assert.deepEqual( slots[ SLOT.meta ], { tpl: 'Root/6#0' } );
	assert.deepEqual( slots[ SLOT.badge ], { tpl: 'Root/7#0' } );
} );

test( 'negative controls: no rule, no calibrated slot, and a field no part takes each read nothing, and say why', () => {
	assert.equal( grid( page(), { off: [ 'itemFieldSlots' ] } ).draftSlots, undefined, 'without the rule the grid has no slots' );
	assert.equal( grid( page(), { calSettings: () => ( {} ) } ).draftSlots, undefined, 'a block with no calibrated slot for a part reads nothing' );
	assert.ok( notes( page(), { calSettings: () => ( {} ) } ).some( ( t ) => /no element slot for the category part/.test( t ) ), 'the missing calibration is noted' );
	// A field that is no category, no date, no title and no excerpt takes no part: the category part reads nothing.
	const other = grid( page( { cat: 'p.kicker', date: 'p.date', title: 'p.title', excerpt: 'p.excerpt' } ) );
	assert.equal( other.draftSlots[ SLOT.badge ], undefined, 'a kicker is no category' );
	assert.deepEqual( other.draftSlots[ SLOT.title ], { tpl: 'Root/6#0' }, 'the other parts are still read' );
	assert.ok( notes( page( { cat: 'p.kicker', date: 'p.date', title: 'p.title', excerpt: 'p.excerpt' } ) ).some( ( t ) => /no element of the draft's first entry prints the category field/.test( t ) ) );
	// Settings of another part never land on this part's element: only the title's two settings calibrated, only the title read.
	assert.deepEqual( Object.keys( grid( page(), { calSettings: cal( { titleColour: SLOT.title } ) } ).draftSlots ), [ SLOT.title ] );
} );

test( 'the card\'s own radius, fill and shadow are read at the loop\'s first copy, the box each entry is drawn in', () => {
	const n = grid( page(), { calSettings: cal( PARTS, CARD_SETTINGS ) } );
	assert.deepEqual( n.draftSlots[ CARD ], { tpl: 'Root/3#0' }, 'the card is the copy the loop repeats (template 3), not the first field element' );
	assert.deepEqual( n.draftSlots[ SLOT.title ], { tpl: 'Root/6#0' }, 'the parts are read as before' );
	assert.equal( grid( page() ).draftSlots[ CARD ], undefined, 'no calibrated card setting: no card slot' );
	assert.ok( notes( page() ).some( ( t ) => /entry box's look is not read/.test( t ) ), 'the missing card calibration is noted' );
} );

// The settings the draft's entries state (lib/skeleton-item-field-slots.mjs::statedSettings), on a card that draws a border and no
// shadow, prints its category pill beside a short date and ends in its link words.
const PILL = 'font-size:10.5px;font-weight:700;letter-spacing:0.525px;text-transform:uppercase;border-top-left-radius:3px;padding-top:4px;padding-right:9px;padding-bottom:4px;padding-left:9px';
const card = ( { style = 'border-top-width:1px;border-top-style:solid', link = true, copies = 3 } = {} ) => N( 'section', {}, [ N( 'div', { style: 'display:grid' }, [ N( 'div', { loop: { list: 'ps', as: 'p', copies }, row: true, box: [ 150, 100 ], style }, [
	N( 'div', { style: 'display:flex' }, [ N( 'span', { words: WORDS( 'cat' ), text: 'p.cat', row: true, style: PILL } ), N( 'span', { words: WORDS( 'date' ), text: 'p.date', row: true } ) ] ),
	N( 'span', { words: WORDS( 'title' ), text: 'p.title' } ), N( 'span', { words: WORDS( 'excerpt' ), text: 'p.excerpt' } ), ...( link ? [ N( 'span', { words: 'Read article' } ) ] : [] ),
] ) ] ) ] );
const settings = ( n ) => ( { ...n.attributes, ...n.decided } );

test( 'the link words, date format, bordered card style, inline meta row and category label look are the ones the draft states', () => {
	const got = settings( grid( card() ) );
	assert.equal( got.showReadMore, true );
	assert.equal( got.readMoreText, 'Read article' );
	assert.equal( got.dateFormat, 'M Y' );
	assert.equal( got.cardStyle, 'flat' );
	assert.equal( got.metaLayout, 'inline' );
	assert.deepEqual( got.categoryFontSize, { desktop: 10.5 } );
	assert.equal( got.categoryFontSizeUnit, 'px' );
	assert.equal( got.categoryFontWeight, '700' );
	assert.equal( got.categoryRadius, '3px' );
	assert.deepEqual( got.categoryPadding, { desktop: { top: '4px', right: '9px', bottom: '4px', left: '9px' } } );
	assert.equal( got.postsPerPage, undefined, 'a list page keeps its own count' );
	assert.equal( grid( card() ).attributes.categoryFontWeight, undefined, 'a paint value is decided, never a skeleton attribute' );
} );

test( 'negative controls: a shadowed or borderless card keeps the card style, an entry with no link words shows none, and one post page takes the count', () => {
	for ( const style of [ 'border-top-width:1px;border-top-style:solid;box-shadow:0 2px 8px rgba(0,0,0,.1)', 'border-top-width:0px' ] ) {
		const got = settings( grid( card( { style } ) ) );
		assert.equal( got.cardStyle, undefined, style );
		assert.equal( got.metaLayout, undefined, style );
		assert.equal( got.categoryFontWeight, undefined, style );
	}
	assert.equal( settings( grid( card( { link: false } ) ) ).showReadMore, false );
	assert.equal( settings( grid( card( { copies: 3 } ), { singlePost: true } ) ).postsPerPage, 3 );
} );

test( 'the category role is the category words only: no existing role changes, and a timeline\'s year is still its date', () => {
	assert.deepEqual( fieldRoles( 'cat' ), [ 'category' ] );
	assert.deepEqual( fieldRoles( 'categories' ), [ 'category' ] );
	assert.deepEqual( fieldRoles( 'category' ), [ 'category' ] );
	for ( const word of [ 'tag', 'label', 'title', 'date', 'excerpt', 'text', 'name', 'kicker' ] ) {
		assert.ok( ! fieldRoles( word ).includes( 'category' ), `${ word } is no category` );
	}
	assert.deepEqual( ITEM_ROLES.filter( ( [ r ] ) => 'category' === r ).length, 1 );
	assert.deepEqual( fieldRoles( 'year' ), [ 'date' ] );
} );

test( 'the rule names css_elements the post grid has, and a copy rule is checked the same way', () => {
	const bad = ( mutate ) => {
		const f = facts( REPO );
		mutate( f.decisions.rules.itemFieldSlots.blocks.find( ( b ) => 'sgs/post-grid' === b.block ) );
		return decisionsProblems( f ).filter( ( p ) => /itemFieldSlots/.test( p ) );
	};
	assert.deepEqual( bad( () => {} ), [], 'the shipped rule is valid' );
	assert.equal( bad( ( b ) => { b.parts[ 0 ].elements = [ 'noSuchPart' ]; } ).length, 1 );
	assert.equal( bad( ( b ) => { b.copy = { elements: [ 'noSuchPart' ] }; } ).length, 1 );
	assert.equal( bad( ( b ) => { b.copy = { elements: [] }; } ).length, 1 );
} );

// The mark after the link words (rules.itemFieldSlots words.icon). MUST FAIL: without it the block draws its typed arrow beside a
// drawn one's place, and after words that carry no mark.
test( 'the drawing after the link words names the read more icon, and words with no mark take none', () => {
	const ARROW = '<svg width="15" height="15" viewBox="0 0 16 16"><line x1="3" y1="8" x2="12" y2="8" stroke="currentColor" stroke-width="1.8" fill="none"></line><polyline points="8.5,4.5 12,8 8.5,11.5" stroke="currentColor" stroke-width="1.8" fill="none"></polyline></svg>';
	const page = card();
	const link = ( function words( n ) {
		return 'Read article' === n.o.words ? n : n.kids.map( words ).find( Boolean );
	}( page ) );
	link.o.drawnTail = ARROW;
	assert.equal( settings( grid( page ) ).readMoreIcon, 'arrow-right' );
	assert.equal( settings( grid( card() ) ).readMoreIcon, 'none' );
} );
