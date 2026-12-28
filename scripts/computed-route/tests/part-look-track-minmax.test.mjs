// The side column of a two-column grid is read from its track however the draft writes the fraction: `1.35fr 1fr`,
// `minmax(0, 1fr) minmax(0, 1.65fr)`, or a px track beside a minmax one. Equal fractions and the larger fraction's column state no width.
import test from 'node:test';
import assert from 'node:assert/strict';
import { chromium } from 'playwright';
import { findPartsInPage, primitive } from '../lib/fill-part-look.mjs';

const grid = ( columns ) => `<div style="display:grid;width:1000px;column-gap:24px;grid-template-columns:${ columns }"><p>a</p><p>b</p></div>`;
const GRIDS = {
	brackets: 'minmax(0, 1.65fr) minmax(0, 1fr)', // the reported case
	plain: '1.35fr 1fr', // a second: what was read before
	fixed: '96px minmax(0,1fr)', // a px track beside a fluid one
	invented: 'minmax(min(200px, 100%), 1fr) minmax(0, 2fr)',
	equal: 'minmax(0, 1fr) minmax(0, 1fr)', // the opposite: no column states a width
};

test( 'MUST FAIL: a track written as minmax(x, Nfr) is read as its fraction', async () => {
	const browser = await chromium.launch();
	try {
		const page = await browser.newPage();
		await page.setContent( Object.entries( GRIDS ).map( ( [ id, columns ] ) => grid( columns ) ).join( '' ) );
		const ids = Object.keys( GRIDS ).flatMap( ( id ) => [ `${ id }-a`, `${ id }-b` ] );
		const parts = Object.fromEntries( ids.map( ( n, index ) => [ n, { from: 'page', match: { tag: [ 'p' ] }, pick: { index } } ] ) );
		const got = await page.evaluate( findPartsInPage, { spec: { anchors: {}, parts }, names: ids, props: [ 'width' ], pages: {} } );
		const read = Object.fromEntries( ids.map( ( n ) => [ n, got[ n ]?.[ 0 ]?.styles[ 'track:width' ] ] ) );
		const column = ( share, of ) => `${ Math.round( ( 976 * share ) / of * 10 ) / 10 }px`;
		assert.equal( read[ 'brackets-b' ], column( 1, 2.65 ) );
		assert.equal( read[ 'brackets-a' ], '' );
		assert.equal( read[ 'plain-b' ], column( 1, 2.35 ) );
		assert.equal( read[ 'fixed-a' ], '96px' );
		assert.equal( read[ 'invented-a' ], column( 1, 3 ) );
		assert.equal( read[ 'equal-a' ], '' );
		assert.equal( read[ 'equal-b' ], '' );
		// A fraction column is its share of the row less the gap; a px track states no share.
		const share = Object.fromEntries( ids.map( ( n ) => [ n, got[ n ]?.[ 0 ]?.styles[ 'track:share' ] ] ) );
		assert.equal( share[ 'brackets-b' ], 'calc((100% - 24px) * 0.3774)' );
		assert.equal( share[ 'plain-b' ], 'calc((100% - 24px) * 0.4255)' );
		assert.equal( share[ 'invented-a' ], 'calc((100% - 24px) * 0.3333)' );
		assert.equal( share[ 'fixed-a' ], '' );
		assert.equal( share[ 'equal-b' ], '' );
		// A typed length setting holds the share; a slider holds the px read.
		const styles = got[ 'plain-b' ][ 0 ].styles;
		assert.equal( primitive( 'width', styles, { attr_type: 'string' } ), 'calc((100% - 24px) * 0.4255)' );
		assert.equal( primitive( 'width', styles, { attr_type: 'string', inspector_control_type: 'RangeControl' } ), Number( column( 1, 2.35 ).replace( 'px', '' ) ) );
	} finally {
		await browser.close();
	}
} );
