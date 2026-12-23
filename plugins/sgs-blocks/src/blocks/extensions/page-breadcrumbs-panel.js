/**
 * "Breadcrumbs" Document sidebar panel: what the page's breadcrumb trail shows.
 *
 * The site decides whether and where trails show (SGS > Breadcrumbs, `SGS\Blocks\Page_Breadcrumbs`). This panel holds
 * the page's own choices, stored in the post meta `_sgs_breadcrumbs` that class registers: hide the trail or some of
 * its layers, name the section before the page, reword the page's own crumb, pick a colour. They apply to the trail the
 * page shows, automatic or placed. Renders null where the meta is not registered (templates, navigation, patterns).
 */
import { registerPlugin } from '@wordpress/plugins';
import { PluginDocumentSettingPanel } from '@wordpress/editor';
import { useSelect } from '@wordpress/data';
import { useEntityProp, store as coreStore } from '@wordpress/core-data';
import {
	BaseControl,
	CheckboxControl,
	TextControl,
	ToggleControl,
} from '@wordpress/components';
import { decodeEntities } from '@wordpress/html-entities';
import { __ } from '@wordpress/i18n';
import { DesignTokenPicker, LinkPopoverField } from '../../components';
import { VStack } from '../../components/primitives';

const META_KEY = '_sgs_breadcrumbs';

const LAYERS = [
	[ 'home', __( 'Home', 'sgs-blocks' ) ],
	[ 'section', __( 'The section or parent page', 'sgs-blocks' ) ],
	[ 'archive', __( 'The shop or blog page', 'sgs-blocks' ) ],
	[ 'term', __( 'The category or brand', 'sgs-blocks' ) ],
	[ 'current', __( 'This page', 'sgs-blocks' ) ],
];

if ( ! window.__sgsPageBreadcrumbsPanelRegistered ) {
	window.__sgsPageBreadcrumbsPanelRegistered = true;

	const SgsPageBreadcrumbsPanel = () => {
		const { postType, title, parent } = useSelect( ( select ) => {
			const editor = select( 'core/editor' );
			const type = editor.getCurrentPostType();
			const parentId = editor.getEditedPostAttribute( 'parent' );
			const page = parentId
				? select( coreStore ).getEntityRecord(
						'postType',
						type,
						parentId
				  )
				: null;
			return {
				postType: type,
				title: editor.getEditedPostAttribute( 'title' ),
				parent: decodeEntities( page?.title?.rendered || '' ),
			};
		}, [] );
		// Hooks run unconditionally; the guard below gates rendering.
		const [ meta, setMeta ] = useEntityProp( 'postType', postType, 'meta' );
		const value = meta?.[ META_KEY ];

		if ( ! value ) {
			return null;
		}

		const set = ( changes ) =>
			setMeta( { ...meta, [ META_KEY ]: { ...value, ...changes } } );
		const hidden = value.hideLayers || [];

		return (
			<PluginDocumentSettingPanel
				name="sgs-page-breadcrumbs-panel"
				title={ __( 'Breadcrumbs', 'sgs-blocks' ) }
			>
				<VStack spacing={ 4 }>
					<ToggleControl
						__nextHasNoMarginBottom
						label={ __( 'Hide on this page', 'sgs-blocks' ) }
						help={ __(
							'Breadcrumbs are switched on for the whole site in SGS > Breadcrumbs.',
							'sgs-blocks'
						) }
						checked={ !! value.hide }
						onChange={ ( hide ) => set( { hide } ) }
					/>
					{ ! value.hide && (
						<>
							<TextControl
								__nextHasNoMarginBottom
								__next40pxDefaultSize
								label={ __( 'Section', 'sgs-blocks' ) }
								help={ __(
									'The part of the site this page belongs to, shown between Home and the page, such as "About". Empty uses the parent page.',
									'sgs-blocks'
								) }
								placeholder={ parent }
								value={ value.sectionLabel || '' }
								onChange={ ( sectionLabel ) =>
									set( { sectionLabel } )
								}
							/>
							{ value.sectionLabel && (
								<LinkPopoverField
									searchOnly
									label={ __( 'Section link', 'sgs-blocks' ) }
									help={ __(
										'Empty shows the section as plain text.',
										'sgs-blocks'
									) }
									value={ value.sectionUrl || '' }
									onChange={ ( url ) =>
										set( { sectionUrl: url || '' } )
									}
								/>
							) }
							<TextControl
								__nextHasNoMarginBottom
								__next40pxDefaultSize
								label={ __(
									'Name for this page',
									'sgs-blocks'
								) }
								help={ __(
									'Empty uses the page title.',
									'sgs-blocks'
								) }
								placeholder={ decodeEntities( title || '' ) }
								value={ value.label || '' }
								onChange={ ( label ) => set( { label } ) }
							/>
							<VStack
								as="fieldset"
								spacing={ 2 }
								className="sgs-page-breadcrumbs__layers"
							>
								<BaseControl.VisualLabel as="legend">
									{ __( 'Leave out', 'sgs-blocks' ) }
								</BaseControl.VisualLabel>
								{ LAYERS.map( ( [ layer, label ] ) => (
									<CheckboxControl
										__nextHasNoMarginBottom
										key={ layer }
										label={ label }
										checked={ hidden.includes( layer ) }
										onChange={ ( off ) =>
											set( {
												hideLayers: off
													? [ ...hidden, layer ]
													: hidden.filter(
															( l ) => l !== layer
													  ),
											} )
										}
									/>
								) ) }
							</VStack>
							<DesignTokenPicker
								label={ __( 'Colour', 'sgs-blocks' ) }
								help={ __(
									'Empty follows the text colour of the section the breadcrumbs sit in.',
									'sgs-blocks'
								) }
								value={ value.colour || '' }
								onChange={ ( colour ) =>
									set( { colour: colour || '' } )
								}
							/>
						</>
					) }
				</VStack>
			</PluginDocumentSettingPanel>
		);
	};

	registerPlugin( 'sgs-page-breadcrumbs-panel', {
		render: SgsPageBreadcrumbsPanel,
	} );
}
