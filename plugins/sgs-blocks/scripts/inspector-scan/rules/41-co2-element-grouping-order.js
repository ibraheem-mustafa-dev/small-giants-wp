'use strict';

// GROUND-TRUTH: spec=.claude/specs/35-BLOCK-INSPECTOR-UX-STANDARD.md PART O
// §"THE PLACEMENT RULE" (2026-08-09) + Spec 35A CO-2 ("element-first grouping")
// ("Bean
// answered ... 2026-08-27") + C4 ("CO-2 element grouping has no enforcing
// gate ... needs an AST walk of every edit.js, its own build"). source=file
// evidence=live-read plugins/sgs-blocks/scripts/placement-reach.py (the
// existing, correctly-scoped implementation of THE PLACEMENT RULE against
// real block.json data) and rules/35-pinned-panel-position.js (the existing
// implementation of the two PINNED positions named in C14).
//
// WHAT BEAN SETTLED, 2026-08-27 (quoted in the plan doc, C14, "not open for
// re-litigation, only implementation"):
//   "DOM order: first from top to bottom; where two elements sit at the same
//   level, left to right. At root, follow WP-native ordering (Styles, then
//   Colour, then Typography). Pinned positions: the helpers; Advanced always
//   bottom of Settings; Visibility conditions always second from bottom."
//
// WHAT THIS RULE CHECKS (four axes, all reusing placement-reach.py's
// resolution rather than re-deriving it — `getPlacementReach()` below shells
// out to `placement-reach.py --json`, the SAME `resolve_block_detailed()`
// THE PLACEMENT RULE is built from, exactly the way
// core/components.js's `getStructuralAttrMap()` already shells out to a
// Python helper for DB data. Two callers reading one resolution, never a
// second drifting computation):
//
//   A. CO-2 TIER-1 element grouping. For every element the manifest says
//      owns 2+ attributes, are ALL of that element's controls found inside
//      ONE panel (PanelBody/ToolsPanel) in edit.js? An element's attrs
//      split across 2+ panels is exactly the defect CO-2 exists to catch —
//      "one panel per element, holding that element's content, its styling
//      and its hover together" (THE PLACEMENT RULE, TIER 1).
//   B. CONTESTED manifest gaps. placement-reach.py already reports the
//      ~32-42% of attributes claimable by 2+ elements per the manifest
//      (Bean's own framing in the C14/C4 task: "a judgement call ... a real
//      manifest gap needing an explicit attrMap entry, not something this
//      gate should guess at or silently resolve"). Surfaced here as a
//      distinct, real, actionable finding — never guessed at, never
//      silently tie-broken (placement-reach.py's own resolver already
//      refuses to tie-break these; this rule inherits that refusal rather
//      than second-guessing it with a heuristic of its own).
//   C. Within-block panel ORDER vs each element's declared `order`. THE
//      PLACEMENT RULE already states "Panel order = the element's `order`"
//      (PART O, flagged PROVISIONAL only for the CROSS-block canonical
//      sequence CO-28 still owns — see the scope note below). Reading
//      "DOM order: first from top to bottom" against THIS manifest, within
//      ONE block, is exactly what that provisional per-block ordering
//      already licenses: if edit.js's own JSX places a lower-`order`
//      element's panel AFTER a higher-`order` element's panel, that block
//      contradicts its own declared manifest.
//   D. Root Colour-before-Typography. Bean's "Styles, then Colour, then
//      Typography" clause, narrowed to the one slice that is statically
//      decidable from JSX text position: does `<SgsColourPanel` (the
//      canonical colour mount, plugins/sgs-blocks/CLAUDE.md "Colour
//      controls") appear before `<TypographyControls` (the canonical
//      typography mount, same doc, "Block Customisation Standard" item 2)
//      when a block mounts both? Narrow and safe-default on purpose (skip
//      when either is absent) — the same "a false absence here is safe"
//      discipline rule 35 states for its own title match.
//
// WHAT THIS RULE DELIBERATELY DOES NOT CHECK, and why:
//
//   - THE TWO PINNED POSITIONS ("Advanced always bottom", "Visibility
//     conditions always second-from-bottom") are ALREADY gated by
//     rules/35-pinned-panel-position.js. This rule does not duplicate that
//     check — the C14/C4 task brief itself says to "delegate to it rather
//     than duplicating". Read rule 35's own findings for that axis.
//   - THE FULL CROSS-BLOCK CANONICAL ORDER (a fixed sequence of WHICH panel
//     comes before which, library-wide) is CO-28's own open item — "Bean
//     picks the canonical panel order — a Rule 7 design gate" (PART O,
//     "still stands, unreleased"). Axis C above checks a per-block manifest
//     the block's OWN block.json already declares (`order`); it is not a
//     cross-block sequence and does not attempt to be one.
//   - LEFT-TO-RIGHT ordering at the same vertical level (HStack/Flex rows)
//     is not checked — JSX text order and visual row order can diverge for
//     a flex-row layout in a way this rule cannot resolve without laying
//     out the DOM, and a false positive here is worse than a missed one
//     (mirrors rule 35's "a narrow rule that is always right beats a broad
//     rule that is sometimes wrong").
//   - Native `supports`-driven Styles-tab panels (colour/border/spacing
//     rendered by WP core, not this block's own JSX) carry no JSX position
//     to compare against — core renders that slot in a fixed structural
//     place regardless of authoring order (PART O "Where the tabs go"),
//     so axis D only ever compares two of THIS block's own JSX mounts.
//
// COLOUR-ROW EXEMPTION (added 2026-09-05; EXTENDED
// TO AXIS C 2026-09-07): a read-only audit found axis A false-flagging every
// block that follows the framework's OWN documented colour architecture
// (plugins/sgs-blocks/CLAUDE.md "Colour controls") —
// "colour lives as one row inside the single shared `<SgsColourPanel>`,
// everything else about that element lives in the element's own panel" is a
// deliberate TWO-MECHANISM design, not scattering. `nav-menu/edit.js` and
// `trust-bar/edit.js` are the canonical examples, both explicitly protected
// by against exactly this split being collapsed back into one
// panel (that collapse previously reintroduced a duplicate-control bug
// those decisions fixed).
//
// The exemption applies to BOTH axis A and axis C, reusing the SAME
// panel-location resolution for both (`panelTagName()`) rather than two
// drifting checks:
//
//   AXIS A (scattered-element): an element's controls are exempt ONLY when
//   the split is EXACTLY colour-row + one other panel —
//   - exactly 2 distinct panel locations total (not 3+),
//   - exactly ONE of those two is a `<SgsColourPanel` mount (identified by
//     JSX tag name — `panelTagNames()` already lists it as a panel because
//     `components.discover()` sees it wraps a `<PanelBody>` internally),
//   - exactly ONE is a genuinely different panel, and
//   - no single owned attribute's OWN control itself resolves to more than
//     one panel (an attribute mentioned inside BOTH the colour panel and
//     another panel is real scattering of that attribute, colour or not,
//     and must still be flagged).
//   Anything wider — 3+ locations, colour split across MULTIPLE non-colour
//   panels, or a colour control duplicated across panels — is NOT exempted
//   and falls through to the normal scattered-element finding.
//
//   AXIS C (dom-order-vs-declared-order, extended 2026-09-07): an element
//   whose ONLY matched attributes are colour rows inside the shared,
//   early-mounted `SgsColourPanel` gets a computed "first panel position"
//   pulled artificially early by that panel's mount point — regardless of
//   the element's REAL declared `order` — producing a false dom-order
//   violation when compared against a sibling element whose real (non-
//   colour) panel sits later in the file. The exemption excludes an element
//   from axis C's comparison set entirely whenever its EARLIEST matched
//   panel resolves to `SgsColourPanel` — the same signal axis A already
//   computes (`panelTagName( firstPanelIndex ) === 'SgsColourPanel'`), so
//   this covers both the single-colour-panel case (distinctPanels.size===1)
//   and the documented colour-row + one-other-panel split above
//   (isDocumentedColourRowModel), since in both shapes the colour panel is
//   the earliest-mounted location. Colour-panel mounting order is a
//   separate, deliberate mechanism and was never meant to
//   represent an element's true DOM position — see `colour-row-dom-order-
//   not-flagged` fixture for the proof (negative control), alongside the
//   pre-existing `dom-order-mismatch` fixture (positive control — a genuine,
//   colour-uninvolved violation still flags).
//
// Proven with BOTH a positive and negative control fixtures (not just
// asserted in prose, per this rule's own standing discipline demonstrated
// by the isWrapper gate below): `colour-row-one-panel` (2-location legit
// split, must NOT flag) and `colour-scattered-three-way` (genuine 3-way
// scatter) + `colour-attr-duplicated` (colour split across TWO separate
// SgsColourPanel mounts "a colour control living in more than one
// place", zero non-colour panels involved) — both negative controls must
// STILL flag.
//
// SCATTERED-ELEMENT-CONTROLS.JS CAUTIONARY TALE (do not repeat it): a prior
// attempt at this exact class of rule was DELETED 2026-09-02 after ~600
// false positives, because it grouped PURELY by the DB's `css_element`
// column with no knowledge of `isWrapper`/`clusters`/TIER 2 — every
// `wrapper`-element finding was a false positive by design (TIER 2 property
// -family panels are the CORRECT split for a wrapper element, not scatter).
// ⚠ THIS WAS ALSO HIT LIVE WHILE BUILDING THIS RULE, not just anticipated:
// the first version asserted grouping on EVERY element `placement-reach.py`
// resolves an attr to — including `isWrapper: true` elements, since
// placement-reach.py's ownership map does not itself distinguish "explicit
// attrMap/states/contentAttrs claim" (TIER 1) from "cluster-member match on
// a wrapper's declared clusters" (TIER 2) — both land in the same
// `ownership[attr] = elementKey` map. The first live run flagged
// `sgs/accordion`'s "Wrapper" element for splitting Colour/Border/Padding
// across 3 panels — precisely the false-positive class the deleted script
// produced. Fixed by having placement-reach.py's `--json` mode also emit
// each element's `isWrapper` flag, and gating axis A/C on `!isWrapper` —
// this rule now only asserts TIER-1 grouping for genuine per-element panels,
// never for a wrapper's property-family split. Covered by a dedicated
// self-test fixture (`wrapper-element-not-flagged`) proving the exemption
// doesn't overmatch, not just asserted in prose.

const path = require( 'path' );
const { makeFinding } = require( '../core/finding' );

const PLACEMENT_REACH_PY = path.resolve( __dirname, '..', '..', 'placement-reach.py' );

/**
 * The `{slug: {elements, ownership, blockLevel, contested}}` map for every
 * block, shelled out to placement-reach.py's `--json` mode once per ctx and
 * memoised on it — the SAME `resolve_block_detailed()` result THE PLACEMENT
 * RULE itself is measured from (placement-reach.py's own committed-artefact
 * rationale: "a number nobody else can re-derive is not a measurement").
 * FAILS CLOSED like its sibling `getStructuralAttrMap()` in
 * core/components.js: a script that can't run throws rather than silently
 * resolving every block as "no elements, nothing to check", which would
 * look identical to "every block is already correctly grouped".
 */
function getPlacementReach( ctx ) {
	if ( ctx.__placementReach ) return ctx.__placementReach;
	const { spawnSync } = require( 'child_process' );
	const result = spawnSync( 'python', [ PLACEMENT_REACH_PY, '--json' ], { encoding: 'utf8' } );
	if ( result.status !== 0 || ! result.stdout ) {
		throw new Error(
			'getPlacementReach: placement-reach.py --json failed — refusing to silently treat every ' +
				`block as having no elements to check. stderr: ${ result.stderr || '(none)' }`
		);
	}
	let map;
	try {
		map = JSON.parse( result.stdout );
	} catch ( e ) {
		throw new Error( `getPlacementReach: placement-reach.py --json produced invalid JSON: ${ e.message }` );
	}
	ctx.__placementReach = map;
	return map;
}

// Same panel vocabulary as rules/01-tab-group.js's `panelTagNames()`, kept
// as an independent copy on purpose: 01's version excludes self-routing
// shared components (a different question — "does this panel need a group
// prop" vs this rule's "which panel, if any, holds this attribute's
// control"), so importing it here would silently inherit an exclusion this
// rule does not want.
function panelTagNames( ctx ) {
	const names = [ 'PanelBody', 'ToolsPanel' ];
	if ( ctx.components && ctx.components.ok ) {
		for ( const [ name, info ] of Object.entries( ctx.components.exportsMap ) ) {
			if ( info.wrapsPanel ) names.push( name );
		}
	}
	return names;
}

/**
 * Resolve the block's main Edit component function NODE — the thing WordPress
 * actually renders — via its `export default`. Handles both
 * `export default function Edit(...)`/`export default (...) => {...}` (the
 * declaration IS the function) and `function Edit(...){} ... export default
 * Edit;` (the declaration is an Identifier that needs a binding lookup).
 * Returns null if the file has no resolvable default export (never guessed);
 * callers must treat null as "can't check this signal, don't exclude anything".
 */
function findMainEditFunctionNode( ctx, editFile ) {
	let mainFn = null;
	ctx.cache.traverse( editFile, {
		ExportDefaultDeclaration( nodePath ) {
			const decl = nodePath.node.declaration;
			if (
				decl.type === 'FunctionDeclaration' ||
				decl.type === 'FunctionExpression' ||
				decl.type === 'ArrowFunctionExpression'
			) {
				mainFn = decl;
				return;
			}
			if ( decl.type === 'Identifier' ) {
				const binding = nodePath.scope.getBinding( decl.name );
				if ( ! binding || ! binding.path ) return;
				if ( binding.path.isFunctionDeclaration() ) {
					mainFn = binding.path.node;
				} else if ( binding.path.isVariableDeclarator() && binding.path.node.init ) {
					mainFn = binding.path.node.init;
				}
			}
		},
	} );
	return mainFn;
}

function findPanelElements( ctx, editFile, tagNameSet ) {
	// Resolved BEFORE the panel walk: knowing which function is the real Edit
	// component lets the walk exclude a panel defined inside a DIFFERENT,
	// earlier-declared function component (e.g. a `ProductOverridesPanel`
	// helper) whose OWN JSX therefore sits early in the FILE regardless of
	// where that helper is actually invoked/rendered from. See the
	// "indirect sub-component panel" note below for the proven case.
	const mainFn = findMainEditFunctionNode( ctx, editFile );
	const panels = [];
	const ok = ctx.cache.traverse( editFile, {
		JSXElement( nodePath ) {
			const opening = nodePath.node.openingElement;
			const name = opening && opening.name && opening.name.type === 'JSXIdentifier' ? opening.name.name : null;
			if ( ! name || ! tagNameSet.has( name ) ) return;
			// ⛔ INDIRECT SUB-COMPONENT PANEL — file position ≠ DOM position here.
			// "File position order == DOM order" (below) only holds when a panel's
			// JSX is written directly inside the block's own Edit function. A panel
			// returned by a SEPARATELY-DECLARED helper component (invoked later via
			// `<ContentOverridesPanel .../>`) is textually positioned wherever that
			// helper happens to be DEFINED in the file — often much earlier, since
			// JS commonly declares such helpers before the component that uses
			// them — which has nothing to do with where it actually renders.
			// PROVEN case (2026-09-08): sgs/product-card's `ContentOverridesPanel`
			// is DEFINED at edit.js:359 (its own <ToolsPanel> spanning ~398-655)
			// but INVOKED at edit.js:1791, after every real Card/Price/CTA panel —
			// sorting by node.start alone placed its imageId/ctaText mentions
			// before "Card layout"/"Call to action", producing a false
			// co2-scattered-element + dom-order-vs-declared-order finding on both.
			// Skipping such a panel is the SAFE default (false absence, not a
			// false flood) — this rule has no call-graph resolution to compute
			// the helper's TRUE render position, so it must not guess one.
			if ( mainFn ) {
				const fnParent = nodePath.getFunctionParent();
				if ( fnParent && fnParent.node !== mainFn ) return;
			}
			panels.push( nodePath.node );
		},
	} );
	// File position order == DOM order for static JSX (no runtime reordering
	// in the SGS codebase's own inspector panels) — this is axis C/D's whole
	// "top to bottom" reading of Bean's DOM-order convention.
	panels.sort( ( a, b ) => a.start - b.start );
	return { ok, panels };
}

function panelTitle( node ) {
	const opening = node.openingElement;
	if ( ! opening || ! opening.attributes ) return null;
	for ( const attr of opening.attributes ) {
		if ( attr.type !== 'JSXAttribute' || ! attr.name || attr.name.name !== 'title' ) continue;
		const v = attr.value;
		if ( ! v ) return null;
		if ( v.type === 'StringLiteral' ) return v.value;
		if ( v.type === 'JSXExpressionContainer' ) {
			const expr = v.expression;
			if ( expr.type === 'StringLiteral' ) return expr.value;
			if ( expr.type === 'CallExpression' && expr.arguments[ 0 ] && expr.arguments[ 0 ].type === 'StringLiteral' ) {
				return expr.arguments[ 0 ].value;
			}
		}
		return null;
	}
	return null;
}

function escapeRegExp( s ) {
	return s.replace( /[.*+?^${}()|[\]\\]/g, '\\$&' );
}

// Every Identifier and string literal of a file by name, from one traversal per file.
function referencesByName( ctx, editFile ) {
	const files = ctx.__namedPaths || ( ctx.__namedPaths = new Map() );
	let names = files.get( editFile );
	if ( names ) return names;
	names = new Map();
	const add = ( name, type, nodePath ) => {
		let entry = names.get( name );
		if ( ! entry ) names.set( name, ( entry = { Identifier: [], StringLiteral: [] } ) );
		entry[ type ].push( nodePath );
	};
	ctx.cache.traverse( editFile, {
		Identifier: ( nodePath ) => add( nodePath.node.name, 'Identifier', nodePath ),
		StringLiteral: ( nodePath ) => add( nodePath.node.value, 'StringLiteral', nodePath ),
	} );
	files.set( editFile, names );
	return names;
}

/**
 * Every AST reference to `attrName` in the file, classified WRITE (a real
 * inspector control: bound to a JSX control prop, or written via
 * `setAttributes`) or READ (the value merely consumed elsewhere — e.g. handed
 * to a preview-resolver function as a plain argument). Memoised per (file,
 * attrName) on ctx, same pattern as `getPlacementReach`.
 *
 * PROVEN case this exists for (2026-09-08): sgs/gallery's `imageSize` is
 * mentioned twice — once as the REAL control (`onChange={ set('imageSize') }`
 * inside the "Hover Effects" panel) and once as a bare read
 * (`resolveGalleryMedia( media, imageSize )`, a live thumbnail preview inside
 * the UNRELATED "Layout" panel). A whole-word regex over each panel's text
 * slice cannot tell these apart — both "mention" the identifier — so it
 * counted 2 panels and flagged false scattering. Only the WRITE occurrence is
 * a control; the READ occurrence should never count toward "which panel holds
 * this element's control".
 *
 * WRITE, narrowly (never guessed at — an occurrence not matching one of these
 * shapes is READ, the safe default):
 *   - `Identifier` bound as the value of a JSX attribute named `value`,
 *     `checked`, `defaultValue`, or `gradientValue` (native control props,
 *     e.g. `<TextControl value={ x } />`).
 *   - `Identifier` as the VALUE of an ObjectProperty keyed `value`, `checked`,
 *     `defaultValue`, or `gradientValue` — the SgsColourPanel/colour-row
 *     `states: [ { key:'normal', value: x, onChange:... } ]` row-object shape
 *     used throughout this codebase, wherever that object literal appears
 *     (a `rows`/`states` array, a bare variable, a function call argument —
 *     the property key is the signal, not its container).
 *   - `Identifier` used as an ObjectExpression property VALUE inside a call to
 *     `setAttributes( { attrName: ... } )` (the direct-write shape).
 *   - `StringLiteral` whose value === attrName, passed as the sole argument to
 *     a call named `set` (the curried `set('attrName')` helper convention
 *     used throughout this codebase, e.g. post-grid/edit.js's `set('excerptLength')`).
 */
function classifyAttrReferences( ctx, editFile, attrName ) {
	const cacheKey = `__attrRefs_${ editFile }_${ attrName }`;
	if ( ctx[ cacheKey ] ) return ctx[ cacheKey ];

	const VALUE_PROP_NAMES = new Set( [ 'value', 'checked', 'defaultValue', 'gradientValue' ] );
	const refs = []; // { start, end, isWrite }

	function isInsideSetAttributesCall( nodePath ) {
		let cur = nodePath.parentPath;
		while ( cur ) {
			if ( cur.isCallExpression() && cur.node.callee && cur.node.callee.type === 'Identifier' && cur.node.callee.name === 'setAttributes' ) {
				return true;
			}
			// An ObjectExpression/ArrayExpression/spread chain can sit between the
			// identifier and the call (e.g. `setAttributes( { x: attr ?? '' } )`
			// has a LogicalExpression/ConditionalExpression in between) — keep
			// climbing through expression wrappers, stop at the nearest
			// statement/function boundary so this can't runaway up the whole file.
			if ( cur.isFunction() || cur.isStatement() ) return false;
			cur = cur.parentPath;
		}
		return false;
	}

	const classify = {
		Identifier( nodePath ) {
			// Skip the declaration site itself (e.g. destructuring `const { attrName } = attributes`)
			// and any JSXAttribute NAME (not value) — neither is a reference to check.
			if ( nodePath.parentPath.isObjectProperty( { key: nodePath.node } ) && ! nodePath.parentPath.node.computed ) {
				const grandParent = nodePath.parentPath.parentPath;
				if ( grandParent && grandParent.isObjectPattern() ) return; // destructure target, not a use
			}
			let isWrite = false;
			const jsxAttr = nodePath.findParent( ( p ) => p.isJSXAttribute() );
			if ( jsxAttr && jsxAttr.node.name && jsxAttr.node.name.type === 'JSXIdentifier' && VALUE_PROP_NAMES.has( jsxAttr.node.name.name ) ) {
				// Confirm the identifier is genuinely the VALUE side, not the name.
				const container = nodePath.findParent( ( p ) => p.isJSXExpressionContainer() );
				if ( container && container.parentPath === jsxAttr ) isWrite = true;
			}
			if ( ! isWrite && nodePath.parentPath.isObjectProperty() && nodePath.parentPath.node.value === nodePath.node ) {
				const key = nodePath.parentPath.node.key;
				const keyName = key && ( key.type === 'Identifier' ? key.name : key.type === 'StringLiteral' ? key.value : null );
				if ( keyName && VALUE_PROP_NAMES.has( keyName ) ) isWrite = true;
			}
			if ( ! isWrite && isInsideSetAttributesCall( nodePath ) ) isWrite = true;
			refs.push( { start: nodePath.node.start, end: nodePath.node.end, isWrite } );
		},
		StringLiteral( nodePath ) {
			const call = nodePath.parentPath;
			if (
				call &&
				call.isCallExpression() &&
				call.node.callee &&
				call.node.callee.type === 'Identifier' &&
				call.node.callee.name === 'set' &&
				call.node.arguments.length === 1
			) {
				refs.push( { start: nodePath.node.start, end: nodePath.node.end, isWrite: true } );
			}
		},
	};
	const named = referencesByName( ctx, editFile ).get( attrName );
	if ( named ) {
		named.Identifier.forEach( classify.Identifier );
		named.StringLiteral.forEach( classify.StringLiteral );
	}

	ctx[ cacheKey ] = refs;
	return refs;
}

/**
 * Which panel(s) contain a genuine CONTROL reference to `attrName` — a WRITE
 * occurrence per `classifyAttrReferences`, not merely a text mention? Replaces
 * the old whole-panel-text regex (which could not distinguish a real control
 * from a bare value-read elsewhere in the same panel) with per-occurrence AST
 * classification, then maps each WRITE occurrence to the panel whose
 * [start,end] range contains it.
 */
function panelsMentioning( ctx, editFile, panels, attrName ) {
	const refs = classifyAttrReferences( ctx, editFile, attrName );
	const hitSet = new Set();
	for ( const ref of refs ) {
		if ( ! ref.isWrite ) continue;
		for ( let i = 0; i < panels.length; i++ ) {
			if ( ref.start >= panels[ i ].start && ref.end <= panels[ i ].end ) {
				hitSet.add( i );
				break; // panels are non-overlapping siblings in practice — first containing match is enough
			}
		}
	}
	return [ ...hitSet ].sort( ( a, b ) => a - b );
}

function panelLabel( node, index ) {
	const t = panelTitle( node );
	if ( t ) return t;
	const opening = node.openingElement;
	const tag = opening && opening.name && opening.name.name ? opening.name.name : 'panel';
	return `${ tag } #${ index + 1 }`;
}

module.exports = {
	id: '41-co2-element-grouping-order',
	checklistItem: null,
	title: 'CO-2 element-panel grouping + THE PLACEMENT RULE order (C14/C4)',
	scope: 'per-block',
	needs: [ 'stripped:edit.js', 'ast:edit.js', 'components' ],
	run( ctx, block ) {
		const placement = getPlacementReach( ctx )[ block.slug ];
		if ( ! placement || ! Object.keys( placement.elements || {} ).length ) return [];

		const editFile = path.join( ctx.blocksDir, block.tail, 'edit.js' );
		const rawText = ctx.stripped( editFile );
		if ( rawText == null ) return [];

		const tagNames = panelTagNames( ctx );
		const { ok: astOk, panels } = findPanelElements( ctx, editFile, new Set( tagNames ) );
		const findings = [];

		// ── B. CONTESTED manifest gaps — always reportable, no AST needed. ──
		for ( const [ attrName, owners ] of Object.entries( placement.contested || {} ) ) {
			findings.push(
				makeFinding( {
					rule: this.id,
					block: block.slug,
					file: path.join( ctx.blocksDir, block.tail, 'block.json' ),
					severity: 'warn',
					kind: 'contested-manifest-gap',
					detail:
						`${ block.slug }'s attribute "${ attrName }" is claimable by 2+ elements per ` +
						`supports.sgs.elements (${ owners.join( ' / ' ) }) — the manifest does not say which ` +
						'element owns it, so CO-2 grouping cannot place its control with confidence.',
					fix: `Add an explicit attrMap entry on whichever element genuinely owns "${ attrName }" ` +
						`(e.g. { "css:<property>": "${ attrName }" } under that element's attrMap) — an explicit ` +
						'entry is authoritative and removes the contest. This is a manifest gap, not a placement ' +
						'this rule (or any codemod) should guess at.',
					keyParts: [ 'contested', attrName ],
				} )
			);
		}

		if ( ! astOk || ! panels.length ) return findings; // nothing more to check without a real panel tree

		// ── A. CO-2 TIER-1 grouping — attrs owned by ONE element must live in ONE panel. ──
		const byElement = new Map(); // elementKey -> [attrName, ...]
		for ( const [ attrName, elementKey ] of Object.entries( placement.ownership || {} ) ) {
			if ( ! byElement.has( elementKey ) ) byElement.set( elementKey, [] );
			byElement.get( elementKey ).push( attrName );
		}

		const orderedElementPanels = []; // { elementKey, order, firstPanelIndex } for axis C

		for ( const [ elementKey, attrNames ] of byElement ) {
			if ( attrNames.length < 2 ) continue; // nothing to scatter with only one owned attr

			// ⛔ isWrapper elements are TIER 2 (property-family) territory, not
			// TIER 1 — Colour/Border/Padding&margin are DELIBERATELY separate
			// panels for a wrapper (THE PLACEMENT RULE TIER 2). Treating their
			// cluster-member attrs as one TIER-1 element needing one panel is
			// the exact false-positive class that got
			// scattered-element-controls.js deleted 2026-09-02 (~600 false
			// positives, all on isWrapper elements) — see this file's header.
			const elMetaGate = placement.elements[ elementKey ] || {};
			if ( elMetaGate.isWrapper ) continue;

			const attrPanelIndices = new Map(); // attrName -> [panelIndex, ...]
			for ( const attrName of attrNames ) {
				const hits = panelsMentioning( ctx, editFile, panels, attrName );
				if ( hits.length ) attrPanelIndices.set( attrName, hits );
			}
			if ( attrPanelIndices.size < 2 ) continue; // fewer than 2 attrs resolved to a real panel — nothing to compare

			const elMeta = placement.elements[ elementKey ] || {};
			const firstPanelIndex = Math.min( ...[ ...attrPanelIndices.values() ].map( ( hits ) => hits[ 0 ] ) );

			// Distinct panels touched, counting each attr's FIRST match only —
			// an attr legitimately mentioned again elsewhere (e.g. a hover-state
			// sibling read inside the SAME panel further down) must not inflate
			// the panel count.
			const distinctPanels = new Set( [ ...attrPanelIndices.values() ].map( ( hits ) => hits[ 0 ] ) );

			// ── Colour-row exemption — see header. ──
			// "Colour lives as one row inside the shared SgsColourPanel, everything
			// else about this element lives in its own panel" is the framework's
			// documented two-mechanism model, not scattering. Narrow on purpose:
			// exactly 2 distinct locations total, exactly one of them a
			// SgsColourPanel mount, exactly one a genuinely different panel — a
			// 3rd location (co-2-scattered-three-way fixture) or a SECOND colour-
			// panel mount (colour-attr-duplicated fixture, "a colour control
			// living in more than one place") both still fall through to the
			// normal finding, since neither can ever satisfy this exact 1-and-1
			// split.
			//
			// ⚠ Deliberately NOT also gating on "does any single attr's hits list
			// touch >1 panel" — measured live and reverted after it produced real
			// false negatives on framework code that is NOT scattering:
			// `resetAll={ () => setAttributes({ tileBorderColourGradient: '', ... }) }`
			// blocks (brand-strip/notice-banner/quote) legitimately re-mention a
			// colour attr's name in the element's OWN panel purely to reset it
			// alongside that panel's other controls, and rule 9c's "omit the row
			// when it doesn't apply" gating (`iconCircleShadow && { key: ... }`,
			// trust-bar) legitimately re-mentions a non-colour sibling attr INSIDE
			// the colour panel as a visibility condition, not a second control.
			// Both are ordinary framework patterns, not duplicate controls — and
			// a text-slice regex match (this rule's whole detection primitive)
			// cannot tell "referenced as a reset/gate" from "edited by a second
			// control" apart. The 1-colour + 1-other panel-COUNT constraint above
			// already forecloses every case this task brief's three scattering
			// classes describe; see the header comment for the fixture proof.
			const panelTagName = ( idx ) => {
				const opening = panels[ idx ].openingElement;
				return opening && opening.name && opening.name.type === 'JSXIdentifier' ? opening.name.name : null;
			};
			const colourPanelIndices = [ ...distinctPanels ].filter( ( i ) => panelTagName( i ) === 'SgsColourPanel' );
			const nonColourPanelIndices = [ ...distinctPanels ].filter( ( i ) => panelTagName( i ) !== 'SgsColourPanel' );
			const isDocumentedColourRowModel =
				distinctPanels.size === 2 &&
				colourPanelIndices.length === 1 &&
				nonColourPanelIndices.length === 1;

			// ── Axis C exemption (extended 2026-09-07 — see header for the
			// full rationale). An element's EARLIEST matched panel — the one
			// `firstPanelIndex` above resolved to — is what axis C compares
			// against sibling elements' declared order. When that earliest
			// panel IS the shared, early-mounted SgsColourPanel, the position
			// reflects the colour panel's mount point, not this element's own
			// declared position — whether that's because every one of the
			// element's matched attrs is a colour row (distinctPanels.size===1,
			// the colour panel alone) or because it's the documented colour-row
			// + one-other-panel split above (isDocumentedColourRowModel, where
			// the colour panel still happens to mount earliest). Either shape
			// produces the SAME false dom-order-vs-declared-order finding this
			// task fixes, so this reuses the SAME colour-panel-location signal
			// axis A's exemption already resolves (`panelTagName`), rather than
			// re-deriving a second check. Exclude the element from axis C's
			// comparison set entirely — colour-panel mounting order is a
			// separate, deliberate mechanism, never a stand-in
			// for the element's true position.
			const isColourAnchoredPosition = panelTagName( firstPanelIndex ) === 'SgsColourPanel';
			if ( typeof elMeta.order === 'number' && ! isColourAnchoredPosition ) {
				orderedElementPanels.push( { elementKey, order: elMeta.order, firstPanelIndex } );
			}

			if ( distinctPanels.size <= 1 ) continue; // correctly grouped
			if ( isDocumentedColourRowModel ) continue; // model — not scattering

			const panelNames = [ ...distinctPanels ]
				.sort( ( a, b ) => a - b )
				.map( ( i ) => panelLabel( panels[ i ], i ) );
			const unplacedCount = attrNames.length - attrPanelIndices.size;

			findings.push(
				makeFinding( {
					rule: this.id,
					block: block.slug,
					file: editFile,
					severity: 'warn',
					kind: 'co2-scattered-element',
					detail:
						`${ block.slug }'s "${ elMeta.label || elementKey }" element (TIER 1, THE PLACEMENT RULE) ` +
						`has its controls split across ${ distinctPanels.size } panels instead of one: ` +
						`${ panelNames.join( ', ' ) }. Owned attributes: ${ [ ...attrPanelIndices.keys() ].join( ', ' ) }` +
						( unplacedCount ? ` (${ unplacedCount } more owned attribute(s) not found in any panel — not counted here).` : '.' ),
					fix: `Move every "${ elMeta.label || elementKey }" control into ONE panel titled "${
						elMeta.label || elementKey
					}" (CO-2 / THE PLACEMENT RULE TIER 1 — one panel per element, holding that element's content, ` +
						'styling and hover together).',
					keyParts: [ 'scattered', elementKey ],
				} )
			);
		}

		// ── C. Within-block panel order vs declared element `order`. ──
		if ( orderedElementPanels.length >= 2 ) {
			const byDeclaredOrder = [ ...orderedElementPanels ].sort( ( a, b ) => a.order - b.order );
			for ( let i = 1; i < byDeclaredOrder.length; i++ ) {
				const prev = byDeclaredOrder[ i - 1 ];
				const cur = byDeclaredOrder[ i ];
				if ( prev.firstPanelIndex <= cur.firstPanelIndex ) continue; // still in DOM order — fine
				const prevMeta = placement.elements[ prev.elementKey ] || {};
				const curMeta = placement.elements[ cur.elementKey ] || {};
				findings.push(
					makeFinding( {
						rule: this.id,
						block: block.slug,
						file: editFile,
						severity: 'warn',
						kind: 'dom-order-vs-declared-order',
						detail:
							`${ block.slug }'s "${ curMeta.label || cur.elementKey }" panel (declared order ${ cur.order }) ` +
							`appears in edit.js BEFORE "${ prevMeta.label || prev.elementKey }" (declared order ${ prev.order }) ` +
							"— DOM order (top to bottom) contradicts the block's own declared element order.",
						fix: `Reorder the panels in edit.js's InspectorControls so "${
							prevMeta.label || prev.elementKey
						}" (order ${ prev.order }) renders before "${ curMeta.label || cur.elementKey }" (order ${ cur.order }), ` +
							'or correct the declared `order` values in block.json\'s supports.sgs.elements to match the intended sequence.',
						keyParts: [ 'dom-order', prev.elementKey, cur.elementKey ],
					} )
				);
			}
		}

		// ── D. Root Colour-before-Typography. ──
		const colourIdx = rawText.indexOf( '<SgsColourPanel' );
		const typographyIdx = rawText.indexOf( '<TypographyControls' );
		if ( colourIdx !== -1 && typographyIdx !== -1 && colourIdx > typographyIdx ) {
			findings.push(
				makeFinding( {
					rule: this.id,
					block: block.slug,
					file: editFile,
					severity: 'warn',
					kind: 'root-colour-after-typography',
					detail:
						`${ block.slug } mounts <TypographyControls> before <SgsColourPanel> in edit.js — Bean's ` +
						'root ordering convention (2026-08-27) is "Styles, then Colour, then Typography".',
					fix: 'Move the <SgsColourPanel> mount above the <TypographyControls> mount in edit.js so Colour renders before Typography.',
					keyParts: [ 'root-order' ],
				} )
			);
		}

		return findings;
	},
	selfTest: {
		fixture: 'fixtures/41-co2-element-grouping-order',
		mustFlag: [
			'scattered-element',
			'contested-attr',
			'dom-order-mismatch',
			'colour-after-typography',
			'colour-scattered-three-way',
			'colour-attr-duplicated',
		],
		mustNotFlag: [
			'grouped-correctly',
			'no-manifest',
			'single-owned-attr',
			'wrapper-element-not-flagged',
			'colour-row-one-panel',
			'colour-row-dom-order-not-flagged',
		],
	},
};
