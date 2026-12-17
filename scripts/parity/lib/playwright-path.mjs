// Where the walker loads Playwright from. A checkout with no `plugins/sgs-blocks/node_modules` (a fresh worktree) still has the route's own pinned
// install, so the walker never stops on a missing plugin folder: the plugin's install first, then the folder `$SGS_NODE_PATH` names (the same
// variable the Python and route tools read for a worktree with no install of its own), then `scripts/computed-route/node_modules`.
import fs from 'fs';
import path from 'path';

// The `playwright/index.mjs` of the first install that holds it, or null. `here` is the folder of the script asking (scripts/parity).
export function playwrightIndex( { here, env = process.env, exists = fs.existsSync } ) {
	return [ path.join( here, '../../plugins/sgs-blocks/node_modules' ), env.SGS_NODE_PATH, path.join( here, '../computed-route/node_modules' ) ]
		.filter( Boolean ).map( ( dir ) => path.join( dir, 'playwright/index.mjs' ) ).find( ( f ) => exists( f ) ) ?? null;
}
