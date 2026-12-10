/**
 * Separators, the editor twin of the item-drawn line path: the outer-lines
 * choices. `after-each` and `before-each` draw one line on every item's own
 * edge, flush inside, and none in the gap, so a list laid out in several columns
 * keeps a line under each item. The PHP side is includes/helpers-separators-line-css.php.
 */
import { separatorsLineCss } from '../../src/utils/separators-line';

const row = { row: { style: 'solid', width: { desktop: '1px' }, colour: '#FFFFFF14' } };
const list = { item: '.x > .item', direction: 'column', gap: '4px' };

describe( 'separatorsLineCss outer lines', () => {
	test( 'after-each draws the line on every item\'s block-end edge, flush inside', () => {
		const css = separatorsLineCss( row, list, 'desktop', 'after-each' );
		expect( css ).toContain( '.x > .item::after{content:"";position:absolute;pointer-events:none;inset-inline:0;inset-block-end:0;border-block-end:1px solid ' );
		expect( css ).not.toContain( ':not(:first-child)' );
		expect( css ).not.toContain( ':last-child' );
		expect( css ).not.toContain( 'calc(' );
	} );

	test( 'before-each draws the line on every item\'s block-start edge, the first included', () => {
		const css = separatorsLineCss( row, list, 'desktop', 'before-each' );
		expect( css ).toContain( '.x > .item::before{content:"";position:absolute;pointer-events:none;inset-inline:0;inset-block-start:0;border-block-start:1px solid ' );
		expect( css ).not.toContain( ':not(:first-child)' );
	} );

	test( 'the default and the older edge values are unchanged', () => {
		const between = separatorsLineCss( row, list, 'desktop' );
		expect( between ).toContain( '.x > .item:not(:first-child)::before{' );
		expect( between ).not.toContain( '.item::after{' );
		expect( separatorsLineCss( row, list, 'desktop', 'end' ) ).toContain( ':last-child::after{' );
		expect( separatorsLineCss( row, list, 'desktop', 'all' ) ).toContain( ':first-child::before{' );
	} );

	test( 'negative control: a setting with no thickness draws nothing in any edge mode', () => {
		const none = { row: { style: 'solid', width: {}, colour: '#FFFFFF14' } };
		expect( separatorsLineCss( none, list, 'desktop', 'after-each' ) ).toBe( '' );
		expect( separatorsLineCss( {}, list, 'desktop', 'before-each' ) ).toBe( '' );
	} );
} );
