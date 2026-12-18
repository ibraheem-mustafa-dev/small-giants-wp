// The breadcrumb's `current` part maps its resting colour (Spec 48 FR-48-81, G19). Fill writes a setting through the part the
// framework DB places it on: with `css:color` only under the part's hover state, `currentColour` sat on the link part (`item`),
// so the resolver offered the current crumb's colour to `linkColour` and refused it as unpaired, and the draft's current
// crumb stayed the block's own colour beside a written font weight.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname( fileURLToPath( import.meta.url ) );
const block = JSON.parse( fs.readFileSync( path.resolve( HERE, '../../../plugins/sgs-blocks/src/blocks/breadcrumbs/block.json' ), 'utf8' ) );
const current = block.supports.sgs.elements.current;

test( 'MUST FAIL: the current part maps its resting colour and colour gradient beside its font settings', () => {
	assert.equal( current.attrMap[ 'css:color' ], 'currentColour' );
	assert.equal( current.attrMap[ 'css:color-gradient' ], 'currentColourGradient' );
	assert.equal( current.attrMap[ 'css:font-weight' ], 'currentFontWeight', 'the part keeps its font settings' );
} );

test( 'the hover colour stays under the part\'s hover state, and the link part keeps its own colour setting', () => {
	assert.equal( current.states.hover.attrMap[ 'css:color' ], 'currentColourHover' );
	assert.equal( block.supports.sgs.elements.item.attrMap[ 'css:color-link' ], 'linkColour' );
} );

test( 'every attribute the part maps is declared by the block', () => {
	const mapped = [ ...Object.values( current.attrMap ), ...Object.values( current.states.hover.attrMap ) ];
	assert.deepEqual( mapped.filter( ( a ) => ! ( a in block.attributes ) ), [] );
} );
