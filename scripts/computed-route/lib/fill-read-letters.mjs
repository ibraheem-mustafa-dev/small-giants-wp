// A width stated in letters (`32ch`) follows the font the page is drawn in, so one reading of it is not taken as settled: it is read again on a
// page opened afresh, and a value the two readings disagree on is named and left out of what Fill decides from.
import { PX_TOL } from './css-equivalence/tolerance.mjs';

const LETTERS = /[\d.]ch\b/;
const SIZES = [ 'width', 'min-width', 'max-width', 'inline-size', 'min-inline-size', 'max-inline-size', 'flex-basis' ];

// The properties each target states in letters at one width: { [id]: [ property ] }.
export const lettersIn = ( declared = {} ) => Object.fromEntries( Object.entries( declared ).map( ( [ id, own ] ) => [ id, SIZES.filter( ( p ) => LETTERS.test( String( own?.[ p ] ?? '' ) ) ) ] ).filter( ( [ , list ] ) => list.length ) );

// result: lib/fill-read.mjs::readDraft's reading so far. again( width, jobs ): the same targets' snapshots from a fresh page. A target only a
// state shows is not on a page at rest, so it keeps its one reading.
export async function readLettersTwice( { result, jobs, widths, again, trouble = [], log = () => {} } ) {
	for ( const width of widths ) {
		const stated = lettersIn( result.declared[ width ] );
		const list = jobs.filter( ( j ) => stated[ j.id ] && ! j.reveal && result.widths[ width ]?.[ j.id ]?.styles );
		if ( ! list.length ) {
			continue;
		}
		const second = await again( width, list );
		for ( const j of list ) {
			const [ was, now ] = [ result.widths[ width ][ j.id ].styles, second[ j.id ]?.styles ?? {} ];
			for ( const prop of stated[ j.id ].filter( ( p ) => was[ p ] !== now[ p ] && ! ( Math.abs( parseFloat( was[ p ] ) - parseFloat( now[ p ] ) ) < PX_TOL ) ) ) {
				const said = `${ j.id } ${ prop } at ${ width }px (${ result.declared[ width ][ j.id ][ prop ] }) read ${ was[ prop ] } and then ${ now[ prop ] ?? 'nothing' }`;
				log( `${ said }: two readings differ, so it is not used` );
				trouble.push( said );
				delete was[ prop ];
				delete result.declared[ width ][ j.id ][ prop ];
			}
		}
	}
}
