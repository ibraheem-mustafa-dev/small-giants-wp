// One gap setting holds a grid's row gap and column gap, so a size that equals the block's default is right only while the setting is
// unwritten there (lib/fill-gap-axes.mjs): once the other axis is written for desktop, tablet and phone inherit it. Both axes are
// resolved by the real resolver, whichever of the two it reads first. Mutation list: tests/fill-gap-axes.mutations.json.
import test from 'node:test';
import assert from 'node:assert/strict';
import { fillTree } from '../lib/fill-resolve.mjs';
import { skeletonNodes, cleanTree } from '../lib/fill-skeleton.mjs';
import { addRefs } from '../lib/tree.mjs';
import { openDb } from '../lib/db.mjs';
import { keepEqualAxis } from '../lib/fill-gap-axes.mjs';

const db = openDb();
const THREE = [ 375, 768, 1440 ];
const ALL = [ 375, 768, 1024, 1440, 1920 ];
const tier = ( w ) => ( w < 768 ? 375 : w < 1024 ? 768 : 1440 );
const DEFAULT = '0px';
const cal = { block: 'sgs/container', elements: { '': Object.fromEntries( THREE.map( ( w ) => [ w, { display: 'grid', 'row-gap': DEFAULT, 'column-gap': DEFAULT, 'margin-top': '0px', 'margin-bottom': '0px' } ] ) ) }, settings: { gap: { slot: '', slots: [ '' ], reaches: [], property: 'gap', state: null, forms: [], transform: null, reachedAt: THREE, effects: [], tiers: [ [] ], variants: [ 0 ] } }, discovered: {} };

// per: { width: { across, gap } }: two 100px boxes side by side or stacked at that width, `gap` px apart, the draft stating that gap for both axes.
function gapFor( per ) {
	const skeleton = [ { name: 'sgs/container', draftRef: 'root', attributes: {}, innerBlocks: [ 0, 1 ].map( ( i ) => ( { name: 'sgs/text', draftRef: `k${ i }`, attributes: {}, innerBlocks: [] } ) ) } ];
	const nodes = skeletonNodes( skeleton );
	const tree = cleanTree( skeleton );
	addRefs( tree, 'ga' );
	const styles = ( { across, gap } ) => ( { display: 'grid', 'grid-template-columns': across ? '100px 100px' : '100px', 'grid-template-rows': across ? '100px' : '100px 100px', 'row-gap': `${ gap }px`, 'column-gap': `${ gap }px` } );
	const widths = Object.fromEntries( ALL.map( ( w ) => {
		const at = per[ tier( w ) ];
		const kid = ( i ) => ( { styles: { display: 'block', 'margin-top': '0px', 'margin-bottom': '0px' }, pseudo: {}, rect: { x: at.across ? i * ( 100 + at.gap ) : 0, y: at.across ? 0 : i * ( 100 + at.gap ), w: 100, h: 100 }, inFlow: true, words: 'x', href: null } );
		return [ w, { '0:': { styles: styles( at ), pseudo: {}, rect: { x: 0, y: 0, w: 300, h: 300 }, inFlow: true, words: '', href: null, layoutDisplay: 'grid', layoutChildren: 2 }, '1:': kid( 0 ), '2:': kid( 1 ) } ];
	} ) );
	const declared = Object.fromEntries( ALL.map( ( w ) => [ w, { '0:': { 'row-gap': `${ per[ tier( w ) ].gap }px`, 'column-gap': `${ per[ tier( w ) ].gap }px` } } ] ) );
	fillTree( { tree, nodes, reads: { widths, declared, sweep: {}, origin: 'http://127.0.0.1:1' }, db, snapshot: { palette: [], spacing: [], fontSizes: [] }, rawSnapshot: {}, calFor: ( b ) => ( 'sgs/container' === b ? cal : null ), ledger: [], ledgerStates: [], origin: 'http://127.0.0.1:1' } );
	return tree[ 0 ].attributes.gap;
}
// What a device shows from a saved gap: its own value, else the nearest wider one, else the default; the axis that paints there.
const shown = ( gap, device, across ) => {
	const v = String( { desktop: [ gap?.desktop ], tablet: [ gap?.tablet, gap?.desktop ], mobile: [ gap?.mobile, gap?.tablet, gap?.desktop ] }[ device ].find( ( x ) => x ) ?? DEFAULT ).split( /\s+/ );
	return across ? v[ 1 ] ?? v[ 0 ] : v[ 0 ];
};
const right = ( per ) => {
	const gap = gapFor( per );
	for ( const [ device, w ] of [ [ 'desktop', 1440 ], [ 'tablet', 768 ], [ 'mobile', 375 ] ] ) {
		assert.equal( shown( gap, device, per[ w ].across ), `${ per[ w ].gap }px`, `${ device } shows its own gap from ${ JSON.stringify( gap ) }` );
	}
	return gap;
};

test( 'MUST FAIL: side by side at 72px on desktop, stacked at the default 0px below: the stacked sizes are written too', () => {
	right( { 1440: { across: true, gap: 72 }, 768: { across: false, gap: 0 }, 375: { across: false, gap: 0 } } );
} );

test( 'MUST FAIL: the other way round, stacked at 72px on desktop and side by side at the default 0px below', () => {
	right( { 1440: { across: false, gap: 72 }, 768: { across: true, gap: 0 }, 375: { across: true, gap: 0 } } );
} );

test( 'control: a gap that is the default at every size writes nothing', () => {
	assert.equal( right( { 1440: { across: true, gap: 0 }, 768: { across: false, gap: 0 }, 375: { across: false, gap: 0 } } ), undefined );
} );

test( 'control: sizes the written axis already covers are not written again', () => {
	assert.equal( keepEqualAxis( { writtenProp: 'column-gap', written: { 1440: '18px' }, equalProp: 'row-gap', equal: { 375: '18px', 768: '18px' } } ), null );
	assert.equal( keepEqualAxis( { writtenProp: 'column-gap', written: { 768: '18px' }, equalProp: 'row-gap', equal: { 1440: '0px' } } ), null, 'a wider size keeps the default' );
	const kept = keepEqualAxis( { writtenProp: 'column-gap', written: { 1440: '72px' }, equalProp: 'row-gap', equal: { 768: '0px', 1440: '72px' } } );
	assert.deepEqual( [ kept[ 768 ], kept[ 1440 ], Object.keys( kept ).length ], [ '0px', '72px', 2 ] );
} );
