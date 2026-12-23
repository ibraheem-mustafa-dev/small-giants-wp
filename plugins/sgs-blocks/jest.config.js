/**
 * Jest configuration for SGS Blocks.
 *
 * Extends @wordpress/jest-preset-default which provides:
 *   - CSS/SCSS module mocking (style-mock.js)
 *   - jsdom test environment
 *   - WordPress globals setup (SCRIPT_DEBUG, window polyfills…)
 *   - babel-jest transform via @wordpress/babel-preset-default
 *
 * We layer on top:
 *   - moduleNameMapper to redirect @wordpress/* packages that are webpack
 *     externals (not installed as node_modules) to lightweight test mocks.
 *   - Custom setupFilesAfterEnv that sets up the global `wp` object.
 *   - Test discovery scoped to tests/js/
 *
 * ─── Installed vs external @wordpress packages ────────────────────────────
 * Installed (resolve naturally):  @wordpress/element, @wordpress/primitives,
 *   @wordpress/icons, @wordpress/warning, @wordpress/private-apis,
 *   @wordpress/babel-preset-default, @wordpress/jest-preset-default, etc.
 *
 * Externals (need mocks):  @wordpress/i18n, @wordpress/blocks,
 *   @wordpress/block-editor, @wordpress/components, @wordpress/data.
 *
 * @see https://jestjs.io/docs/configuration
 */

'use strict';

const os = require( 'os' );
const path = require( 'path' );
const defaultPreset = require( '@wordpress/jest-preset-default/jest-preset' );

const MOCKS_DIR = '<rootDir>/tests/js/__mocks__';

module.exports = {
	...defaultPreset,

	// ─── Display ────────────────────────────────────────────────────────────
	displayName: 'SGS Blocks',
	verbose: true,

	// At most 8 workers: each loads jsdom and Babel for itself, so a worker per logical processor spends three times the
	// processor time and more memory for a slower run.
	maxWorkers: Math.max( 1, Math.min( 8, os.availableParallelism() - 1 ) ),

	// ─── Test discovery ──────────────────────────────────────────────────────
	testMatch: [
		'<rootDir>/tests/js/**/*.test.[jt]s?(x)',
		'<rootDir>/tests/js/**/*.spec.[jt]s?(x)',
	],

	testPathIgnorePatterns: [
		'/node_modules/',
		'<rootDir>/vendor/',
		'<rootDir>/build/',
		'<rootDir>/tests/php/',
	],

	// ─── Environment ─────────────────────────────────────────────────────────
	testEnvironment: 'jsdom',

	// ─── Setup files ─────────────────────────────────────────────────────────
	setupFilesAfterEnv: [
		...( defaultPreset.setupFilesAfterEnv ?? [] ),
		'<rootDir>/tests/js/setup.js',
	],

	// ─── Module name mapper ───────────────────────────────────────────────────
	// The preset already maps CSS/SCSS and @eslint/eslintrc.
	// We add mocks for @wordpress externals that aren't in node_modules.
	moduleNameMapper: {
		...defaultPreset.moduleNameMapper,

		// @wordpress/* packages that are webpack externals (not installed).
		'^@wordpress/i18n$': `${ MOCKS_DIR }/@wordpress/i18n.js`,
		'^@wordpress/blocks$': `${ MOCKS_DIR }/@wordpress/blocks.js`,
		'^@wordpress/block-editor$': `${ MOCKS_DIR }/@wordpress/block-editor.js`,
		'^@wordpress/components$': `${ MOCKS_DIR }/@wordpress/components.js`,
		'^@wordpress/data$': `${ MOCKS_DIR }/@wordpress/data.js`,
		'^@wordpress/a11y$': `${ MOCKS_DIR }/@wordpress/a11y.js`,
		'^@wordpress/editor$': `${ MOCKS_DIR }/@wordpress/editor.js`,
		'^@wordpress/core-data$': `${ MOCKS_DIR }/@wordpress/core-data.js`,
		'^@wordpress/api-fetch$': `${ MOCKS_DIR }/@wordpress/api-fetch.js`,
		'^@wordpress/url$': `${ MOCKS_DIR }/@wordpress/url.js`,
		'^@wordpress/html-entities$': `${ MOCKS_DIR }/@wordpress/html-entities.js`,
		'^@wordpress/plugins$': `${ MOCKS_DIR }/@wordpress/plugins.js`,
		'^@wordpress/server-side-render$': `${ MOCKS_DIR }/@wordpress/server-side-render.js`,

		// The motion schema extract: a webpack external (window.sgsMotionDefs,
		// handle sgs-motion-defs) in the build, the generated JSON in tests.
		'^@sgs/motion-defs$':
			'<rootDir>/src/components/motion/generated-motion-defs.json',

		// The shared sgs/nav store: the script module @sgs/nav-store in the build, its source entry in tests.
		'^@sgs/nav-store$': '<rootDir>/src/shared/nav-store.js',

		// lucide-react and lucide-static are not installed as node_modules.
		'^lucide-react$': `${ MOCKS_DIR }/lucide-react.js`,
		'^lucide-static$': `${ MOCKS_DIR }/lucide-react.js`,
	},

	// ─── Transform ───────────────────────────────────────────────────────────
	transform: {
		'\\.[jt]sx?$': [
			'babel-jest',
			{
				presets: [
					[
						'@wordpress/babel-preset-default',
						{ runtime: 'automatic' },
					],
				],
			},
		],
	},

	// ─── Coverage ─────────────────────────────────────────────────────────────
	collectCoverageFrom: [
		'src/**/*.js',
		'!src/**/*.test.js',
		'!src/**/__tests__/**',
		'!src/**/index.js',
	],

	coverageDirectory: 'coverage/js',
	coverageReporters: [ 'text', 'lcov', 'clover' ],

	// ─── Module paths ────────────────────────────────────────────────────────
	modulePaths: [ '<rootDir>' ],
};
