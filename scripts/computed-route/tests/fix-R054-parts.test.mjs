// R054: a review slide's stars, glyph, title and date are each read at the part that draws them, one reading shared by the slides of
// a list and the one visible card of a current-item slider (lib/skeleton-current-slide.mjs::slideParts, ratingSlot). The
// whole-page proof is tests/fix-R054.test.mjs (Mama's review track); these pin the rules on a small card.
import test from 'node:test';
import assert from 'node:assert/strict';
import { slideParts, ratingSlot } from '../lib/skeleton-current-slide.mjs';

// A card: a row of stars, a quote glyph, a title, a quote, a footer holding the name and the date.
const els = {
	card: { key: 'card', kids: [ 'stars', 'mark', 'title', 'quote', 'foot' ] },
	stars: { key: 'stars', words: '★★★★★', kids: [] },
	mark: { key: 'mark', words: '“', kids: [] },
	title: { key: 'title', words: 'Healthy and filling snack', kids: [] },
	quote: { key: 'quote', words: 'Lovely snack', kids: [] },
	foot: { key: 'foot', words: 'Ann 12 Oct', kids: [ 'name', 'date' ] },
	name: { key: 'name', words: 'Ann', kids: [] },
	date: { key: 'date', words: '12 Oct', kids: [] },
};
const wrapped = { ...els, stars: { key: 'stars', words: '★★★★★', kids: [ 'run' ] }, run: { key: 'run', words: '★★★★★', kids: [] } };
const mOf = ( set ) => ( { kids: ( x ) => ( set[ x.key ]?.kids || [] ).map( ( k ) => set[ k ] ), isPart: () => false, words: ( x ) => set[ x.key ]?.words ?? '', byKey: set } );
const finder = ( x ) => ( { tpl: x.key } );
const entry = ( x ) => ( { template: { key: x.key } } );
const settings = {
	quoteFontSize: { slot: '.t__quote' }, nameFontWeight: { slot: '.t__name' }, summaryFontSize: { slot: '.t__summary' }, reviewDateFontSize: { slot: '.t__foot > .t__date' },
	ratingColour: { slot: '.t__rating' }, quoteMarkSize: { slot: '.t__mark' },
};
const rules = {
	slideSlots: { quote: 'quoteFontSize', reviewerName: 'nameFontWeight', summaryPhrase: 'summaryFontSize', reviewDate: 'reviewDateFontSize' },
	cardMark: { slot: 'quoteMarkSize', text: 'quoteMarkGlyph' },
	rating: { run: '^[★☆⭐✩✭]{3,}$', slot: 'ratingColour' },
};
const fields = [ { key: 'quote', element: 'quote' }, { key: 'reviewerName', element: 'name' }, { key: 'summaryPhrase', element: 'title' }, { key: 'reviewDate', element: 'date' } ];
const parts = ( o = {} ) => slideParts( { rules, fields, card: els.card, m: mOf( els ), entry, finder, settings, ...o } );

test( 'R054: a slide reads its stars, glyph, title and date as well as its quote and name', () => {
	const got = parts();
	assert.deepEqual( got.slots, {
		'.t__quote': { tpl: 'quote' }, '.t__name': { tpl: 'name' }, '.t__summary': { tpl: 'title' }, '.t__foot > .t__date': { tpl: 'date' },
		'.t__mark': { tpl: 'mark' }, '.t__rating': { tpl: 'stars' },
	} );
	assert.deepEqual( got.attributes, { quoteMarkGlyph: '“' }, 'the glyph\'s characters are the slide\'s mark text' );
	assert.deepEqual( got.notes, [] );
} );

test( 'R054: the stars are read at the deepest element holding the run, not the wrapper round it', () => {
	assert.deepEqual( ratingSlot( { cfg: rules.rating, card: wrapped.card, m: mOf( wrapped ), finder, settings } ).slots, { '.t__rating': { tpl: 'run' } } );
} );

test( 'R054: stars and glyph in one wrapper row (Mama\'s review header) are read as the stars and the mark', () => {
	const rowed = { ...els, card: { key: 'card', kids: [ 'head', 'title', 'quote', 'foot' ] }, head: { key: 'head', words: '★★★★★“', kids: [ 'stars', 'mark' ] } };
	const got = slideParts( { rules, fields, card: rowed.card, m: mOf( rowed ), entry, finder, settings } );
	assert.deepEqual( got.slots[ '.t__rating' ], { tpl: 'stars' } );
	assert.deepEqual( got.slots[ '.t__mark' ], { tpl: 'mark' } );
	assert.deepEqual( got.attributes, { quoteMarkGlyph: '“' } );
} );

test( 'R054 negative controls: no star run, no rating entry, or no calibrated slot reads no stars', () => {
	const none = { ...els, stars: { key: 'stars', words: 'Five stars', kids: [] } };
	assert.deepEqual( ratingSlot( { cfg: rules.rating, card: none.card, m: mOf( none ), finder, settings } ), { slots: {}, notes: [] } );
	assert.deepEqual( ratingSlot( { cfg: { run: rules.rating.run }, card: els.card, m: mOf( els ), finder, settings } ).slots, {} );
	const bare = ratingSlot( { cfg: rules.rating, card: els.card, m: mOf( els ), finder, settings: {} } );
	assert.deepEqual( bare.slots, {} );
	assert.match( bare.notes[ 0 ], /no element slot for ratingColour/ );
	assert.ok( ! ( '.t__summary' in parts( { rules: { ...rules, slideSlots: { quote: 'quoteFontSize' } } } ).slots ), 'a field with no slideSlots entry is not read' );
} );
