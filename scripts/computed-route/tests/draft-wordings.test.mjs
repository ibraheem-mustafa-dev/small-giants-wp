// Every wording a draft can say is read from its own code (lib/draft-wordings.mjs), so a side the read did not show is
// written where a setting pair takes it (lib/part-look-modes.mjs, from.amount) and listed where none does.
import test, { after, before } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { siblingWordings, wordingConditions, wordingReport, writeWordingReport, isWords } from '../lib/draft-wordings.mjs';
import { evaluateModes } from '../lib/part-look-modes.mjs';

const MODES = JSON.parse( fs.readFileSync( new URL( '../data/part-look-modes.json', import.meta.url ), 'utf8' ) );
const PAIR = [ 'freeDeliveryMessage', 'freeDeliverySuccessMessage' ];
const RULES = MODES.blocks[ 'sgs/cart' ].rules.filter( ( r ) => PAIR.includes( r.setting ) );

// Four shops' own ways of writing the same choice, and two choices no setting pair takes.
const DRAFT = `<x-dc>
<p>{{ unlocked }}</p>
<sc-if value="{{ isEmpty }}"><p>Your bag is empty</p><span>{{ n }}</span></sc-if>
</x-dc>
<script type="text/x-dc" data-dc-script>
class Component extends DCLogic {
  renderVals() {
    const sub = this.state.total, left = Math.max(0, 35 - sub);
    const money = (n) => '£' + n.toFixed(2);
    return {
      one: sub >= 75 ? 'Free UK delivery unlocked' : 'Add £' + (75 - sub) + ' more for free UK delivery',
      two: left > 0 ? 'You’re ' + money(left) + ' away from free UK delivery' : 'You’ve unlocked free UK delivery',
      stock: this.state.inStock ? 'In stock — dispatched tomorrow' : 'Ordered in from the brand — 3–5 days',
      gift: \`\${ sub < 50 ? \`Spend \${ money(50 - sub) } more for a free gift\` : 'Your free gift is in' }\`,
      colour: sub ? '#fff' : 'transparent',
      label: this.state.added ? 'Added ✓' : 'Add to bag',
      n: this.state.n === 1 ? 'post found' : 'posts found',
      tally: this.state.n + ' ' + (this.state.n === 1 ? 'recipe' : 'recipes') + ' saved',
    };
  }
}
</script>`;

let dir;
let conditions;
before( () => {
	dir = fs.mkdtempSync( path.join( os.tmpdir(), 'wordings-' ) );
	fs.mkdirSync( path.join( dir, 'sites', 'shop', 'handoff' ), { recursive: true } );
	fs.mkdirSync( path.join( dir, 'sites', 'shop', 'build', 'trees' ), { recursive: true } );
	fs.writeFileSync( path.join( dir, 'sites', 'shop', 'handoff', 'Home.dc.html' ), DRAFT );
	fs.writeFileSync( path.join( dir, 'sites', 'shop', 'build', 'trees', 'header.json' ), JSON.stringify( [ { attributes: { freeDeliveryMessage: "You're %s away from free UK delivery", inStockLabel: 'In stock — dispatched tomorrow', content: '<strong>Your bag is empty</strong>' } } ] ) );
	conditions = wordingConditions( path.join( dir, 'sites', 'shop', 'handoff' ) );
} );
after( () => fs.rmSync( dir, { recursive: true, force: true } ) );

const write = ( shown, wordings ) => evaluateModes( { block: 'sgs/cart', rules: RULES, rows: PAIR.map( ( attr_name ) => ( { attr_name } ) ), reads: { freeDeliveryText: { 1440: [ { text: shown, styles: {} } ] } }, wordings } );
const written = ( out ) => Object.fromEntries( out.writes.map( ( w ) => [ w.attr, w.value ] ) );

test( 'every side of every choice is read, with run-time parts as %s, and code values left out', () => {
	const sides = conditions.map( ( c ) => c.sides );
	assert.ok( sides.some( ( s ) => s.includes( 'Add £%s more for free UK delivery' ) && s.includes( 'Free UK delivery unlocked' ) ) );
	assert.ok( sides.some( ( s ) => s.includes( 'You’re %s away from free UK delivery' ) && s.includes( 'You’ve unlocked free UK delivery' ) ) );
	assert.ok( sides.some( ( s ) => 'Your bag is empty' === s[ 0 ] ), 'a template sc-if with fixed words' );
	assert.ok( ! sides.flat().some( ( s ) => /#fff|transparent/.test( s ) ) );
	assert.ok( sides.some( ( s ) => s.includes( '%s recipe saved' ) && s.includes( '%s recipes saved' ) ), 'a choice inside a sentence is read as the whole sentence' );
} );

test( 'MUST FAIL: the draft shows the unlocked sentence; the away one is written from its own condition', () => {
	assert.deepEqual( written( write( 'Free UK delivery unlocked', [] ) ), { freeDeliverySuccessMessage: 'Free UK delivery unlocked' } );
	assert.deepEqual( written( write( 'Free UK delivery unlocked', conditions ) ), { freeDeliveryMessage: 'Add %s more for free UK delivery', freeDeliverySuccessMessage: 'Free UK delivery unlocked' } );
} );

test( 'a second shop, the other way round: the away sentence shows and the unlocked one is written', () => {
	assert.deepEqual( written( write( 'You’re £12.00 away from free UK delivery', conditions ) ), { freeDeliveryMessage: 'You’re %s away from free UK delivery', freeDeliverySuccessMessage: 'You’ve unlocked free UK delivery' } );
} );

test( 'an invented gift threshold written in a template string is read both ways', () => {
	assert.deepEqual( written( write( 'Your free gift is in', conditions ) ), { freeDeliveryMessage: 'Spend %s more for a free gift', freeDeliverySuccessMessage: 'Your free gift is in' } );
} );

test( 'the opposite case: words no choice holds are written as shown, and nothing is invented for the other side', () => {
	assert.deepEqual( written( write( 'Free delivery on every order', conditions ) ), { freeDeliverySuccessMessage: 'Free delivery on every order' } );
	assert.deepEqual( siblingWordings( conditions, 'Free delivery on every order' ), [] );
} );

test( 'the report lists each side as held or not, and names a held other side', () => {
	const report = wordingReport( { conditions, saved: [ "You're %s away from free UK delivery", 'In stock — dispatched tomorrow' ] } );
	const row = ( w ) => report.rows.find( ( r ) => r.wording === w );
	assert.equal( row( 'You’re %s away from free UK delivery' ).held, true );
	assert.deepEqual( [ row( 'Ordered in from the brand — 3–5 days' ).held, row( 'Ordered in from the brand — 3–5 days' ).other ], [ false, 'In stock — dispatched tomorrow' ] );
	assert.equal( row( 'Add to bag' ).held, false );
	const line = writeWordingReport( { repo: dir, client: 'shop' } );
	assert.match( line, /^draft wordings: \d+ in \d+ conditions, 0 said by the block itself, \d+ held by neither/ );
	const file = fs.readFileSync( path.join( dir, 'sites', 'shop', 'build', 'qa', 'draft-wordings.md' ), 'utf8' );
	assert.match( file, /Added ✓/ );
	assert.doesNotMatch( file, /\| Your bag is empty \|/ );
} );

// A client draft whose logic chooses each of the wordings given.
const writeConditions = ( root, sides ) => {
	const folder = path.join( root, 'sites', 'shop', 'handoff' );
	fs.mkdirSync( folder, { recursive: true } );
	const values = sides.map( ( s, i ) => `v${ i }: this.state.x ? ${ JSON.stringify( s ).replace( /%s/g, '" + this.state.n + "' ) } : ''` );
	fs.writeFileSync( path.join( folder, 'Home.dc.html' ), `<x-dc>\n<p>{{ v0 }}</p>\n</x-dc>\n<script type="text/x-dc" data-dc-script>\nclass Component extends DCLogic {\n  renderVals() {\n    return { ${ values.join( ', ' ) } };\n  }\n}\n</script>\n` );
};

// A shop block that says words of its own, beside a helper every block shares.
const pluginOf = ( root ) => {
	const put = ( file, text ) => {
		fs.mkdirSync( path.dirname( path.join( root, file ) ), { recursive: true } );
		fs.writeFileSync( path.join( root, file ), text );
	};
	const shared = "require_once dirname( __DIR__, 3 ) . '/includes/shared.php';";
	put( 'src/blocks/plan/block.json', JSON.stringify( { name: 'sgs/plan', attributes: { pauseLabel: { type: 'string', default: 'Pause for a month' }, endLabel: { type: 'string', default: 'End my plan' } } } ) );
	put( 'src/blocks/plan/render.php', `<?php\n// Never printed: "Restart the plan"\n${ shared }\nrequire_once dirname( __DIR__, 3 ) . '/includes/own.php';\necho esc_html__( 'Cancel subscription', 'x' );\nprintf( __( 'Next box on %1$s', 'x' ), $day );\n?>\n<p class="a b">Skip a box</p>` );
	put( 'src/blocks/plan/view.js', "import './parts';\n// Never printed: 'Changed your mind'\nel.textContent = `Saved ${ n } boxes`;" );
	put( 'src/blocks/plan/parts.js', "export const gone = 'Plan ended';" );
	put( 'includes/own.php', "<?php return __( 'Yes, cancel', 'x' );" );
	put( 'includes/shared.php', "<?php return __( 'Shared apology text', 'x' );" );
	[ 'a', 'b', 'c' ].forEach( ( slug ) => put( `src/blocks/${ slug }/render.php`, `<?php\n${ shared }` ) );
	return root;
};

test( 'MUST FAIL: a wording the placed block says itself is its own state, never listed as missing', () => {
	const root = fs.mkdtempSync( path.join( os.tmpdir(), 'sgs-block-words-' ) );
	const plugin = pluginOf( path.join( root, 'plugin' ) );
	const trees = path.join( root, 'trees' );
	fs.mkdirSync( trees );
	fs.writeFileSync( path.join( trees, 'account.json' ), JSON.stringify( [ { name: 'sgs/plan', attributes: { endLabel: 'Stop it' } } ] ) );
	const sides = [ 'Cancel subscription', 'Next box on %s', 'Skip a box', 'Saved %s boxes', 'Plan ended', 'Yes, cancel', 'Pause for a month', 'End my plan', 'Restart the plan', 'Changed your mind', 'Shared apology text' ];
	const conditions = sides.map( ( s ) => ( { file: 'Home.dc.html', line: 1, test: 'x', sides: [ s, '' ] } ) );
	writeConditions( root, sides );
	const line = writeWordingReport( { repo: root, client: 'shop', saved: [ trees ], plugin, out: path.join( root, 'out' ) } );
	assert.match( line, /7 said by the block itself, 4 held by neither/ );
	const rows = JSON.parse( fs.readFileSync( path.join( root, 'out.json' ), 'utf8' ) ).rows;
	assert.deepEqual( rows.filter( ( r ) => r.block ).map( ( r ) => r.wording ), sides.slice( 0, 7 ) );
	assert.deepEqual( wordingReport( { conditions, saved: [] } ).unheld, sides.length, 'with no block read, every one counts' );
	fs.rmSync( root, { recursive: true, force: true } );
} );

test( 'MUST FAIL: a CSS value of any number of parts is no wording, a word with brackets still is', () => {
	const css = [ '0 0 auto', '0 0 0 0 currentColor', 'px -', '0 0 0 0 rgba(216,202,80,0)', 'minmax(0,1.1fr) minmax(0,1fr)', 'repeat(%s,minmax(0,1fr))', 'minmax(0, 1fr) auto' ];
	assert.deepEqual( css.filter( isWords ), [] );
	assert.deepEqual( [ 'DipTp(IP)', 'Order (2 items)', 'Auto renew', 'None of these', 'No box this month' ].filter( isWords ).length, 5 );
} );
