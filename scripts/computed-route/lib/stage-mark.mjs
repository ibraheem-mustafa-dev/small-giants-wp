// The mark a stage leaves until it ends well, so no later run reads what a failed or stopped stage left as good. A site run
// marks a stage as it starts and takes the mark off when the stage ends well (site-run.mjs); Fill marks its own run folder,
// so a Fill run by hand is judged the same way. lib/run-versions.mjs refuses a run that reads past a mark.
import fs from 'fs';
import path from 'path';

// The stages marked under build/qa/unfinished/; those that write the site's posts are marked per site. The walk needs no mark: it clears its earlier reports before it
// starts and no later stage reads them.
export const MARKED = Object.freeze( [ 'inventory', 'propose', 'build', 'solve', 'apply' ] );
const PER_SITE = [ 'build', 'solve', 'apply' ];
export const FILL_MARK = 'unfinished';
const STOPPED = 'it started and never ended';
const FILL_RUN = /^\d{4}-\d{2}-\d{2}T\d{2}-\d{2}-\d{2}$/;

const fileOf = ( { build, site, surface, stage } ) => path.join( build, 'qa', 'unfinished', PER_SITE.includes( stage ) ? site : 'checkout', `${ surface }.${ stage }` );
const write = ( file, why ) => {
	fs.mkdirSync( path.dirname( file ), { recursive: true } );
	fs.writeFileSync( file, `${ why }\n` );
};
const read = ( file ) => ( fs.existsSync( file ) ? fs.readFileSync( file, 'utf8' ).trim() : null );

// Why the last `stage` of `surface` did not end well, or null.
export const stageMark = ( at ) => read( fileOf( at ) );

// { start( surface, stage ), end( surface, stage, ok, why ) } for one run; a name that is no marked stage is left alone.
export const stageMarks = ( build, site ) => ( {
	start: ( surface, stage ) => MARKED.includes( stage ) && write( fileOf( { build, site, surface, stage } ), STOPPED ),
	end: ( surface, stage, ok, why = null ) => {
		if ( ! MARKED.includes( stage ) ) {
			return;
		}
		const file = fileOf( { build, site, surface, stage } );
		ok ? fs.rmSync( file, { force: true } ) : write( file, String( why ?? 'it failed' ).slice( 0, 300 ) );
	},
} );

export const markFill = ( dir, why = STOPPED ) => write( path.join( dir, FILL_MARK ), why );
export const clearFill = ( dir ) => fs.rmSync( path.join( dir, FILL_MARK ), { force: true } );

// Why the newest Fill run of a surface (`fillRoot` = build/qa/fill/<surface>) is not one to read, or null: it holds the mark,
// or it wrote no tree. An older Fill that did end is no stand-in for it.
export function unfinishedFill( fillRoot ) {
	const last = fs.existsSync( fillRoot ) ? fs.readdirSync( fillRoot ).filter( ( d ) => FILL_RUN.test( d ) ).sort().at( -1 ) : null;
	if ( ! last ) {
		return null;
	}
	const why = read( path.join( fillRoot, last, FILL_MARK ) ) ?? ( fs.existsSync( path.join( fillRoot, last, 'filled.tree.json' ) ) ? null : 'it wrote no tree' );
	return why && `${ last }: ${ why }`;
}
