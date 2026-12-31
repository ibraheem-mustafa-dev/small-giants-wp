// EC-REST-6: a setting the choice flow's pairing names (skeleton-decisions.json rules.choiceFlow.slots) is one calibration
// measures. A part no fixture render draws is recorded unproved, the block's calibration then has no slot for its setting,
// and the draft's element for it is never read ("no slot for", lib/skeleton-choice-flow-refs.mjs::pieceSlots).
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const json = ( path ) => JSON.parse( readFileSync( new URL( path, import.meta.url ), 'utf8' ) );
const R = json( '../data/skeleton-decisions.json' ).rules.choiceFlow;

// MUST FAIL on a fixture that draws no option badge.
test( 'every setting the choice flow pairing names on a question has a part calibration draws', () => {
	const asked = [ [ R.question, Object.entries( R.slots.question ) ] ];
	const unmeasured = asked.flatMap( ( [ block, roles ] ) => {
		const { entries } = json( `../../../plugins/sgs-blocks/scripts/data/setting-records/${ block.replace( 'sgs/', '' ) }.json` );
		return roles.map( ( [ , setting ] ) => setting )
			.filter( ( setting ) => ! entries.some( ( e ) => e.setting === setting && ! e.unproved ) )
			.map( ( setting ) => `${ block } ${ setting }` );
	} );
	assert.deepEqual( unmeasured, [] );
} );
