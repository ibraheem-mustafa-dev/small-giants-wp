/**
 * "Current menu item" Document sidebar panel on pages, posts and products.
 *
 * Picks the menu item the page belongs to (a product page belongs to Shop), stored in the `sgs_nav_current_item` post meta
 * registered by includes/nav-current-item.php. A menu that has "Mark the page's own item" on shows that item as the current
 * page when no menu link points at the page itself (src/shared/nav-interactivity/current-page.js::markCurrentLinks). The
 * choices are the top-level items of the site's menus, with the same identifiers render.php gives them (`id:<id>`, or
 * `label:<text>`); clearing the choice stores an empty string.
 */
import { registerPlugin } from '@wordpress/plugins';
import { PluginDocumentSettingPanel } from '@wordpress/editor';
import { useSelect } from '@wordpress/data';
import { useEntityProp, useEntityRecords } from '@wordpress/core-data';
import { SelectControl } from '@wordpress/components';
import { useMemo } from '@wordpress/element';
import { parse } from '@wordpress/blocks';
import { decodeEntities } from '@wordpress/html-entities';
import { __ } from '@wordpress/i18n';
import { flattenMenuItems } from '../../shared/nav-menu-panels/utils';

const POST_TYPES = [ 'page', 'post', 'product' ];
const META_KEY = 'sgs_nav_current_item';

/**
 * The top-level items of every classic and block menu, each with the identifier render.php gives it.
 *
 * @return {Array<{value: string, label: string}>} Select options, de-duplicated by identifier.
 */
function useTopLevelMenuItems() {
	const { records: classic } = useEntityRecords( 'postType', 'nav_menu_item', {
		per_page: -1,
		context: 'view',
	} );
	const { records: blockMenus } = useEntityRecords( 'postType', 'wp_navigation', {
		per_page: -1,
		status: [ 'publish' ],
		context: 'edit',
	} );
	return useMemo( () => {
		const seen = new Map();
		( classic || [] )
			.filter( ( item ) => ! item.parent )
			.slice()
			.sort( ( a, b ) => ( a.menu_order || 0 ) - ( b.menu_order || 0 ) )
			.forEach( ( item ) => {
				const value = `id:${ item.object_id ?? item.id }`;
				seen.has( value ) ||
					seen.set(
						value,
						decodeEntities( item.title?.rendered || '' ) || value
					);
			} );
		( blockMenus || [] ).forEach( ( menu ) => {
			try {
				flattenMenuItems( parse( menu.content?.raw || '' ) )
					.filter( ( item ) => ! item.depth )
					.forEach( ( item ) => {
						seen.has( item.identifier ) ||
							seen.set( item.identifier, item.label );
					} );
			} catch {
				// A menu whose markup cannot be parsed offers no items.
			}
		} );
		return Array.from( seen, ( [ value, label ] ) => ( { value, label } ) );
	}, [ classic, blockMenus ] );
}

if ( ! window.__sgsNavCurrentItemPanelRegistered ) {
	window.__sgsNavCurrentItemPanelRegistered = true;

	const SgsNavCurrentItemPanel = () => {
		const postType = useSelect(
			( select ) => select( 'core/editor' ).getCurrentPostType(),
			[]
		);
		// Hooks run unconditionally; the post-type guard below gates rendering.
		const [ meta, setMeta ] = useEntityProp( 'postType', postType, 'meta' );
		const items = useTopLevelMenuItems();

		if ( ! POST_TYPES.includes( postType ) ) {
			return null;
		}

		const current = String( meta?.[ META_KEY ] || '' );
		const options = [
			{ value: '', label: __( 'None (follow the page address)', 'sgs-blocks' ) },
			...items,
		];
		if ( current && ! options.some( ( o ) => o.value === current ) ) {
			options.push( { value: current, label: current } );
		}

		return (
			<PluginDocumentSettingPanel
				name="sgs-nav-current-item-panel"
				title={ __( 'Current menu item', 'sgs-blocks' ) }
			>
				<SelectControl
					__nextHasNoMarginBottom
					__next40pxDefaultSize
					label={ __( 'Shows as current in the menu', 'sgs-blocks' ) }
					help={ __(
						'The menu item this page belongs to. A menu with “Mark the page’s own item” on shows it as the current page when no menu link points at this page itself.',
						'sgs-blocks'
					) }
					value={ current }
					options={ options }
					onChange={ ( value ) =>
						setMeta( { ...meta, [ META_KEY ]: value } )
					}
				/>
			</PluginDocumentSettingPanel>
		);
	};

	registerPlugin( 'sgs-nav-current-item-panel', {
		render: SgsNavCurrentItemPanel,
	} );
}
