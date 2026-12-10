/**
 * The timeline's horizontal-panel rules match the pin as a token (`~=`), the way `fx-scroll-progress.js` does, so the
 * counter shows when another effect shares the root's `data-sgs-fx` list.
 */
import { readFileSync } from 'fs';
import { join } from 'path';

// The width-gated rules live in the partial the stylesheet and the switch template both include.
const scss = [ 'style.scss', '_switch-groups.scss' ]
	.map( ( f ) => readFileSync( join( __dirname, '../../src/blocks/timeline', f ), 'utf8' ) )
	.join( '\n' );

test( 'no horizontal-panel selector uses an exact attribute match', () => {
	expect( scss ).not.toMatch( /data-sgs-fx=["']horizontal-panel["']/ );
} );

test( 'the counter rule matches the pin as a token', () => {
	expect( scss ).toMatch( /\[data-sgs-fx~=["']horizontal-panel["']\]\s*>\s*\.sgs-timeline__counter/ );
} );
