// R205 (MM-178): Mama's home reviews slider. The draft prints each review's headline ('Works like magic!') and its date ('June 2026');
// the clone printed neither, because the slide kept the block's default variant (classic-card prints the stars, the quote and the
// name only). Fill now chooses the variant of the item block that prints every setting the items write: the block declares which
// settings each variant owns (`supports.sgs.variants`) and which parts it leaves out (`elements.<part>.absentIn`).
// Offline: the real draft's reviews (sites/mamas-munches-redesign/handoff/store.js, the loop in Home.dc.html), the real framework DB and
// the real sgs/testimonial block.json. The live proof is the rebuild of Mama's home; the block's own render is proved by
// plugins/sgs-blocks/tests/php/TestimonialReviewFieldsByVariantTest.php.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { listContentWrites, expandTemplate, applyChildren, itemVariantsFirst } from '../lib/fill-list-content.mjs';
import { variantSpec, coveringVariant } from '../lib/fill-item-variant.mjs';
import { openDb } from '../lib/db.mjs';
import { blockSchema } from '../lib/resolve.mjs';

const HERE = path.dirname( fileURLToPath( import.meta.url ) );
const HANDOFF = path.join( HERE, '..', '..', '..', 'sites', 'mamas-munches-redesign', 'handoff' );
const db = openDb();
const C = 'Home';

// The first three reviews of the draft's store, as the draft prints them.
const REVIEWS = [ ...fs.readFileSync( path.join( HANDOFF, 'store.js' ), 'utf8' ).matchAll( /\{ name: '([^']+)', date: '([^']+)', title: '([^']+)', text: '([^']+)'/g ) ].slice( 0, 3 ).map( ( m ) => ( { name: m[ 1 ], date: m[ 2 ], title: m[ 3 ], text: m[ 4 ] } ) );

const fact = ( n, tag, holes = [], chain = [] ) => [ `${ C }/${ n }`, { template: { key: `${ C }/${ n }`, tag, realTag: tag, holes: holes.map( ( [ where, p ] ) => ( { where, path: p } ) ), parentChain: chain.map( ( x ) => `${ C }/${ x }` ), membership: {} } } ];
const inv = ( key, parentKey, tag, words = '', loop = true ) => ( { key, parentKey, tag, words, attrs: {}, membership: loop ? [ { kind: 'sc-for', tpl: '11', as: 'r' } ] : [] } );

// The review loop of Home.dc.html: an article per review holding (optionally) h3 {{ r.title }}, p {{ r.text }}, b {{ r.name }}, span {{ r.date }}.
function slider( fields, { slideAttrs = {}, sliderAttrs = {}, template = true } = {} ) {
	const holes = { title: 'r.title', text: 'r.text', name: 'r.name', date: 'r.date' };
	const tags = { title: 'h3', text: 'p', name: 'b', date: 'span' };
	const ids = { title: 13, text: 14, name: 15, date: 16 };
	const facts = { elements: Object.fromEntries( [ fact( 270, 'div' ), fact( 11, 'sc-for', [ [ 'attr:list', 'reviews' ] ], [ 270 ] ), fact( 12, 'article', [], [ 11, 270 ] ),
		...fields.map( ( f ) => fact( ids[ f ], tags[ f ], [ [ 'text', holes[ f ] ] ], [ 12, 11, 270 ] ) ) ] ) };
	facts.elements[ `${ C }/12` ].template.membership = { scFor: [ { as: 'r', key: `${ C }/11` } ] };
	const inventory = { elements: [ inv( 'Root/270#0', null, 'div', '', false ), ...REVIEWS.flatMap( ( r, i ) => [ inv( `Root/12#${ i }`, 'Root/270#0', 'article' ), ...fields.map( ( f ) => inv( `Root/${ ids[ f ] }#${ i }`, `Root/12#${ i }`, tags[ f ], r[ f ] ) ) ] ) ] };
	const slide = { name: 'sgs/testimonial', attributes: { className: 'cr-ref-t-1', ...slideAttrs }, innerBlocks: [] };
	const flat = [ { name: 'sgs/testimonial-slider', attributes: { className: 'cr-ref-t-0', ...sliderAttrs }, innerBlocks: template ? [ slide ] : [] }, slide ];
	const nodes = [ { index: 0, name: 'sgs/testimonial-slider', children: template ? [ 1 ] : [], node: {}, targets: [ { id: '0:', slot: '', finder: { tpl: 'Root/270#0' } } ] }, { index: 1, name: 'sgs/testimonial', children: [], node: { itemTemplate: true }, targets: [] } ];
	const r = listContentWrites( { nodes, flat, refOf: ( n ) => n.attributes.className, facts, inventory, idxFor: () => null, db, schemaOf: blockSchema, media: {}, rootComponent: C } );
	applyChildren( flat, r.children );
	return { r, flat, slides: flat[ 0 ].innerBlocks };
}

test( 'the fixture reads the real draft: three reviews with a headline and a date', () => {
	assert.equal( REVIEWS.length, 3 );
	assert.equal( REVIEWS[ 0 ].date, 'June 2026' );
	assert.ok( REVIEWS.every( ( r ) => r.title && r.date && r.name && r.text ) );
	const { slides } = slider( [ 'title', 'text', 'name', 'date' ] );
	assert.equal( slides.length, 3 );
	assert.deepEqual( slides.map( ( s ) => s.attributes.summaryPhrase ), REVIEWS.map( ( r ) => r.title ), 'the words are matched to the summary phrase' );
	assert.deepEqual( slides.map( ( s ) => s.attributes.reviewDate ), REVIEWS.map( ( r ) => r.date ) );
} );

test( 'MUST FAIL: a slide whose draft draws a headline and a date takes the variant that prints both (review-card)', () => {
	const { slides, r } = slider( [ 'title', 'text', 'name', 'date' ] );
	assert.deepEqual( slides.map( ( s ) => s.attributes.variant ), [ 'review-card', 'review-card', 'review-card' ] );
	assert.ok( r.writes.some( ( w ) => 'variant' === w.attr && 'review-card' === w.after ) );
	assert.ok( r.notes.some( ( n ) => /variant is "review-card".*summaryPhrase, reviewDate|variant is "review-card".*reviewDate/.test( n ) ), r.notes.join( '\n' ) );
} );

test( 'MUST FAIL: a variant Fill already wrote that hides the headline and the date (minimal-quote) is replaced', () => {
	const { slides } = slider( [ 'title', 'text', 'name', 'date' ], { slideAttrs: { variant: 'minimal-quote' } } );
	assert.deepEqual( slides.map( ( s ) => s.attributes.variant ), [ 'review-card', 'review-card', 'review-card' ] );
} );

test( 'control: a slide drawing only the quote and the name keeps the minimal variant it holds, and writes none when it holds none', () => {
	const held = slider( [ 'text', 'name' ], { slideAttrs: { variant: 'minimal-quote' } } );
	assert.deepEqual( held.slides.map( ( s ) => s.attributes.variant ), [ 'minimal-quote', 'minimal-quote', 'minimal-quote' ] );
	const none = slider( [ 'text', 'name' ] );
	assert.deepEqual( none.slides.map( ( s ) => s.attributes.variant ), [ undefined, undefined, undefined ] );
	assert.ok( ! none.r.writes.some( ( w ) => 'variant' === w.attr ) );
} );

test( 'control: a variant that already prints every drawn setting is kept (a review-card, or the slider\'s own review-card)', () => {
	assert.deepEqual( slider( [ 'title', 'text', 'name', 'date' ], { slideAttrs: { variant: 'review-card' } } ).slides.map( ( s ) => s.attributes.variant ), Array( 3 ).fill( 'review-card' ) );
	assert.deepEqual( slider( [ 'title', 'text', 'name', 'date' ], { sliderAttrs: { variant: 'review-card' } } ).slides.map( ( s ) => s.attributes.variant ), Array( 3 ).fill( undefined ), 'the slide inherits the slider\'s review-card, so none is written' );
} );

test( 'control: a headline alone fits two variants (pull-quote-editorial, review-card): none is guessed, and it is a note', () => {
	const { slides, r } = slider( [ 'title', 'text', 'name' ] );
	assert.deepEqual( slides.map( ( s ) => s.attributes.variant ), [ undefined, undefined, undefined ] );
	assert.ok( r.notes.some( ( n ) => /pull-quote-editorial, review-card fit equally; none written/.test( n ) ), r.notes.join( '\n' ) );
} );

test( 'coveringVariant: the block\'s own declaration decides (real sgs/testimonial), a part a variant leaves out vetoes it', () => {
	const spec = variantSpec( db, 'sgs/testimonial' );
	assert.equal( spec.attr, 'variant' );
	assert.deepEqual( spec.variants[ 'review-card' ].sort(), [ 'ratingStars', 'reviewDate', 'reviewFooterBorder', 'reviewFooterJustify', 'reviewFooterPadding', 'summaryPhrase' ] );
	assert.equal( coveringVariant( { spec, written: { reviewDate: 'June 2026' }, held: 'classic-card' } ).value, undefined, 'a date alone fits rating-led and review-card' );
	assert.equal( coveringVariant( { spec, written: { reviewDate: 'June 2026', sourcePlatform: 'Trustpilot' }, held: '' } ).value, 'rating-led' );
	// The role is a part the review-card leaves out: a headline, a date and a role fit no variant, so nothing is written.
	const withRole = coveringVariant( { spec, written: { summaryPhrase: 'Great', reviewDate: 'June 2026', reviewerRole: 'Mum' }, held: '' } );
	assert.equal( withRole.value, undefined );
	assert.match( withRole.note, /no variant prints them all/ );
	assert.equal( coveringVariant( { spec, written: { quote: 'x', reviewerName: 'y' }, held: 'minimal-quote' } ), null );
	assert.equal( coveringVariant( { spec, written: { ratingStars: 5, quote: 'x' }, held: '' } ), null, 'stars are printed by the block\'s default (its first listed variant), so an empty variant needs none written' );
	assert.equal( variantSpec( db, 'sgs/container' ), null, 'a block with no variant setting has no spec' );
} );

test( 'MUST FAIL: the variant is on the tree before any look is judged, and nothing else is written by that pass', () => {
	// The style pass compares a node with the paint of the variant it is drawn in, so a card a later variant prints must hold it first.
	const slide = { name: 'sgs/testimonial', attributes: { className: 'cr-ref-t-1' }, innerBlocks: [] };
	const flat = [ { name: 'sgs/testimonial-slider', attributes: { className: 'cr-ref-t-0' }, innerBlocks: [ slide ] }, slide ];
	const nodes = [ { index: 0, name: 'sgs/testimonial-slider', children: [ 1 ], node: {}, targets: [ { id: '0:', slot: '', finder: { tpl: 'Root/270#0' } } ] }, { index: 1, name: 'sgs/testimonial', children: [], node: { itemTemplate: true }, targets: [] } ];
	const facts = { elements: Object.fromEntries( [ fact( 270, 'div' ), fact( 11, 'sc-for', [ [ 'attr:list', 'reviews' ] ], [ 270 ] ), fact( 12, 'article', [], [ 11, 270 ] ), fact( 13, 'h3', [ [ 'text', 'r.title' ] ], [ 12, 11, 270 ] ), fact( 16, 'span', [ [ 'text', 'r.date' ] ], [ 12, 11, 270 ] ) ] ) };
	facts.elements[ `${ C }/12` ].template.membership = { scFor: [ { as: 'r', key: `${ C }/11` } ] };
	const inventory = { elements: [ inv( 'Root/270#0', null, 'div', '', false ), ...REVIEWS.flatMap( ( r, i ) => [ inv( `Root/12#${ i }`, 'Root/270#0', 'article' ), inv( `Root/13#${ i }`, `Root/12#${ i }`, 'h3', r.title ), inv( `Root/16#${ i }`, `Root/12#${ i }`, 'span', r.date ) ] ) ] };
	const rows = itemVariantsFirst( { nodes, flat, refOf: ( n ) => n.attributes.className, facts, inventory, idxFor: () => null, db, schemaOf: blockSchema, rootComponent: C } );
	assert.equal( slide.attributes.variant, 'review-card' );
	assert.equal( slide.attributes.summaryPhrase, undefined, 'the content is left to the list pass' );
	assert.deepEqual( flat[ 0 ].innerBlocks, [ slide ], 'the items are left to the list pass' );
	assert.ok( rows.length && rows.every( ( w ) => 'variant' === w.attr && 'review-card' === w.after ) );
} );
