/**
 * SGS Account — editor.
 *
 * The account page is per-visitor (logged-in state, order history) — there
 * is nothing meaningful to hand-build in the editor canvas, so it previews
 * via `ServerSideRender`, the same pattern `sgs/product-card`'s bound mode
 * uses. Inspector controls are split across panel components (Menu /
 * Dashboard / Logged out / Colours / Typography / Spacing) to keep this
 * file under the 250-line JS limit.
 */
import { __ } from '@wordpress/i18n';
import { InspectorControls, useBlockProps } from '@wordpress/block-editor';
import { PanelBody } from '@wordpress/components';
import ServerSideRender from '../../components/ServerSideRender';
import BuiltinButtonPanel from '../../components/BuiltinButtonPanel';
import {
	ResponsiveControl,
	SgsBorderControl,
	SgsLengthControl,
	SgsColourPanel,
	SsrPreviewGuard,
	fillRow,
	textRow,
	TypographyControls,
} from '../../components';
import { patchTier } from '../../utils';
import { ALL_BORDER_STYLES } from '../../components/BorderStyleControl';
import {
	borderColourStates,
	borderWidthBox,
} from '../../utils/border-control-props';
import MenuPanel from './MenuPanel';
import DashboardPanel from './DashboardPanel';
import FieldsPanel, { fieldColourRows } from './FieldsPanel';
import LoggedOutPanel from './LoggedOutPanel';
import OrdersPanel, {
	extraColourRows,
	EXTRA_TYPE_TARGETS,
} from './OrdersPanel';
import CellPanels from './CellPanels';
import ButtonIconPanels from './ButtonIconPanels';
import OrderPagePanels from './OrderPagePanels';
import {
	WordingPanel,
	HeaderPanel,
	AddressesPanel,
	AccountDetailsPanel,
	SignInButtonPanel,
	RegisterFormPanel,
} from './ExtraPanels';
import {
	AuthTabsPanel,
	SignedOutCardPanel,
} from './SignedOutPanel';

/**
 * @param {Object}   props               Block props.
 * @param {Object}   props.attributes    Block attributes.
 * @param {Function} props.setAttributes Attribute setter.
 * @return {JSX.Element} Editor markup.
 */
export default function Edit( { attributes, setAttributes } ) {
	const { navWidth, gap, contentMaxWidth } = attributes;
	const blockProps = useBlockProps( { className: 'sgs-account' } );

	const colourRows = [
		textRow( {
			key: 'menuText',
			label: __( 'Menu text', 'sgs-blocks' ),
			attrs: { base: 'menuTextColour', hover: 'menuTextColourHover' },
			attributes,
			setAttributes,
		} ),
		textRow( {
			key: 'menuActiveText',
			label: __( 'Active menu item text', 'sgs-blocks' ),
			attrs: { base: 'menuActiveTextColour' },
			attributes,
			setAttributes,
		} ),
		fillRow( {
			key: 'menuActiveIndicator',
			label: __( 'Active item indicator (sidebar bar)', 'sgs-blocks' ),
			attrs: {
				base: 'menuActiveIndicatorColour',
				gradient: 'menuActiveIndicatorColourGradient',
			},
			attributes,
			setAttributes,
		} ),
		fillRow( {
			key: 'menuActiveBackground',
			label: __( 'Active item background (tabs pill)', 'sgs-blocks' ),
			attrs: {
				base: 'menuActiveBackgroundColour',
				gradient: 'menuActiveBackgroundColourGradient',
			},
			attributes,
			setAttributes,
		} ),
		textRow( {
			key: 'signedOutCopy',
			label: __( 'Signed-out card text', 'sgs-blocks' ),
			attrs: { base: 'signedOutCopyColour' },
			attributes,
			setAttributes,
		} ),
		fillRow( {
			key: 'signedOutCardBackground',
			label: __( 'Sign-in card background', 'sgs-blocks' ),
			attrs: {
				base: 'signedOutCardBackgroundColour',
				gradient: 'signedOutCardBackgroundColourGradient',
			},
			attributes,
			setAttributes,
		} ),
		fillRow( {
			key: 'cardBackground',
			label: __( 'Card background', 'sgs-blocks' ),
			attrs: {
				base: 'cardBackgroundColour',
				gradient: 'cardBackgroundColourGradient',
			},
			attributes,
			setAttributes,
		} ),
		textRow( {
			key: 'contentLink',
			label: __( 'Content links', 'sgs-blocks' ),
			attrs: {
				base: 'contentLinkColour',
				hover: 'contentLinkColourHover',
			},
			attributes,
			setAttributes,
		} ),
		textRow( {
			key: 'heading',
			label: __( 'Headings', 'sgs-blocks' ),
			attrs: { base: 'headingColour', gradient: 'headingColourGradient' },
			attributes,
			setAttributes,
		} ),
		fillRow( {
			key: 'chipBackground',
			label: __( 'Status chip background', 'sgs-blocks' ),
			attrs: {
				base: 'chipBackgroundColour',
				gradient: 'chipBackgroundColourGradient',
			},
			attributes,
			setAttributes,
		} ),
		textRow( {
			key: 'chipText',
			label: __( 'Status chip text', 'sgs-blocks' ),
			attrs: { base: 'chipTextColour' },
			attributes,
			setAttributes,
		} ),
		fillRow( {
			key: 'track',
			label: __( 'Progress track', 'sgs-blocks' ),
			attrs: { base: 'trackColour' },
			attributes,
			setAttributes,
		} ),
		fillRow( {
			key: 'trackDone',
			label: __( 'Progress track (completed)', 'sgs-blocks' ),
			attrs: { base: 'trackDoneColour' },
			attributes,
			setAttributes,
		} ),
		...fieldColourRows( attributes, setAttributes ),
		...extraColourRows( attributes, setAttributes ),
	];

	return (
		<>
			<InspectorControls group="color">
				<SgsColourPanel rows={ colourRows } />
			</InspectorControls>
			<InspectorControls>
				<MenuPanel
					attributes={ attributes }
					setAttributes={ setAttributes }
				/>
				<DashboardPanel
					attributes={ attributes }
					setAttributes={ setAttributes }
				/>
				<LoggedOutPanel
					attributes={ attributes }
					setAttributes={ setAttributes }
				/>
				<SignedOutCardPanel
					attributes={ attributes }
					setAttributes={ setAttributes }
				/>
				<AuthTabsPanel
					attributes={ attributes }
					setAttributes={ setAttributes }
				/>
				<FieldsPanel
					attributes={ attributes }
					setAttributes={ setAttributes }
				/>
				<WordingPanel
					attributes={ attributes }
					setAttributes={ setAttributes }
				/>
				<HeaderPanel
					attributes={ attributes }
					setAttributes={ setAttributes }
				/>
				<SignInButtonPanel
					attributes={ attributes }
					setAttributes={ setAttributes }
				/>
				<ButtonIconPanels
					attributes={ attributes }
					setAttributes={ setAttributes }
				/>
				<RegisterFormPanel
					attributes={ attributes }
					setAttributes={ setAttributes }
				/>
				<OrdersPanel
					attributes={ attributes }
					setAttributes={ setAttributes }
				/>
				<OrderPagePanels
					attributes={ attributes }
					setAttributes={ setAttributes }
				/>
				<AddressesPanel
					attributes={ attributes }
					setAttributes={ setAttributes }
				/>
				<AccountDetailsPanel
					attributes={ attributes }
					setAttributes={ setAttributes }
				/>
				<CellPanels
					attributes={ attributes }
					setAttributes={ setAttributes }
				/>
				<PanelBody
					title={ __( 'Card border', 'sgs-blocks' ) }
					initialOpen={ false }
				>
					<SgsBorderControl
						widthValues={ borderWidthBox( attributes.cardBorderWidth ) }
						onWidthChange={ ( next ) =>
							setAttributes( { cardBorderWidth: next } )
						}
						styleValue={ attributes.cardBorderStyle }
						onStyleChange={ ( val ) =>
							setAttributes( { cardBorderStyle: val ?? '' } )
						}
						styleOptions={ ALL_BORDER_STYLES }
						colourLabel={ __( 'Card border colour', 'sgs-blocks' ) }
						colourStates={ borderColourStates( {
							attributes,
							setAttributes,
							names: {
								colour: 'cardBorderColour',
								hover: 'cardBorderColourHover',
							},
						} ) }
					/>
				</PanelBody>
				<PanelBody
					title={ __( 'Typography', 'sgs-blocks' ) }
					initialOpen={ false }
				>
					<TypographyControls
						attributes={ attributes }
						setAttributes={ setAttributes }
						targets={ [
							{
								key: 'menu',
								label: __( 'Menu', 'sgs-blocks' ),
								prefix: 'menu',
								showFontFamily: true,
								showDecoration: true,
								showTransform: true,
								showTextAlign: true,
							},
							{
								key: 'heading',
								label: __( 'Headings', 'sgs-blocks' ),
								prefix: 'heading',
								showFontFamily: true,
								showDecoration: true,
								showTransform: true,
								showTextAlign: true,
							},
							{
								key: 'cardTitle',
								label: __( 'Card titles', 'sgs-blocks' ),
								prefix: 'cardTitle',
								showFontFamily: true,
								showDecoration: true,
								showTransform: true,
								showTextAlign: true,
							},
							{
								key: 'cardDesc',
								label: __( 'Card descriptions', 'sgs-blocks' ),
								prefix: 'cardDesc',
								showFontFamily: true,
								showDecoration: true,
								showTransform: true,
								showTextAlign: true,
							},
							{
								key: 'chip',
								label: __( 'Status chip', 'sgs-blocks' ),
								prefix: 'chip',
								showFontFamily: true,
								showDecoration: true,
								showTransform: true,
							},
							{
								key: 'progressStep',
								label: __( 'Progress steps', 'sgs-blocks' ),
								prefix: 'progressStep',
								showFontFamily: true,
								showDecoration: true,
								showTransform: true,
								showTextAlign: true,
							},
							{
								key: 'signedOutHeading',
								label: __(
									'Signed-out card heading',
									'sgs-blocks'
								),
								prefix: 'signedOutHeading',
								showFontFamily: true,
								showDecoration: true,
								showTransform: true,
								showTextAlign: true,
							},
							{
								key: 'signedOutCopy',
								label: __(
									'Signed-out card text',
									'sgs-blocks'
								),
								prefix: 'signedOutCopy',
								showFontFamily: true,
								showDecoration: true,
								showTransform: true,
								showTextAlign: true,
							},
							{
								key: 'guestLine',
								label: __(
									'Guest checkout line',
									'sgs-blocks'
								),
								prefix: 'guestLine',
								showFontFamily: true,
								showDecoration: true,
								showTransform: true,
								showTextAlign: true,
							},
							...EXTRA_TYPE_TARGETS,
						] }
					/>
				</PanelBody>
				<PanelBody
					title={ __( 'Spacing', 'sgs-blocks' ) }
					initialOpen={ false }
				>
					<ResponsiveControl
						label={ __( 'Menu width', 'sgs-blocks' ) }
					>
						{ ( breakpoint ) => (
							<SgsLengthControl
								label={ __( 'Menu width', 'sgs-blocks' ) }
								hideLabelFromVision
								value={ navWidth?.[ breakpoint ] ?? '' }
								onChange={ ( value ) =>
									patchTier(
										attributes,
										setAttributes,
										'navWidth',
										breakpoint,
										value
									)
								}
							/>
						) }
					</ResponsiveControl>
					<ResponsiveControl label={ __( 'Gap', 'sgs-blocks' ) }>
						{ ( breakpoint ) => (
							<SgsLengthControl
								presets
								hideLabelFromVision
								label={ __( 'Gap', 'sgs-blocks' ) }
								value={ gap?.[ breakpoint ] ?? '' }
								onChange={ ( value ) =>
									patchTier(
										attributes,
										setAttributes,
										'gap',
										breakpoint,
										value
									)
								}
							/>
						) }
					</ResponsiveControl>
					<ResponsiveControl
						label={ __( 'Content max width', 'sgs-blocks' ) }
					>
						{ ( breakpoint ) => (
							<SgsLengthControl
								label={ __(
									'Content max width',
									'sgs-blocks'
								) }
								hideLabelFromVision
								value={ contentMaxWidth?.[ breakpoint ] ?? '' }
								onChange={ ( value ) =>
									patchTier(
										attributes,
										setAttributes,
										'contentMaxWidth',
										breakpoint,
										value
									)
								}
							/>
						) }
					</ResponsiveControl>
				</PanelBody>
			</InspectorControls>
			{ /* The block's built-in buttons (the built-in button kit's one panel, which mounts its own Styles group): the signed-out
			     card's two buttons and the button in the empty-state card. The canvas is the server render, so no twin is needed. */ }
			<BuiltinButtonPanel
				attributes={ attributes }
				setAttributes={ setAttributes }
				blockName="sgs/account"
				prefix="signedOutSignIn"
			/>
			<BuiltinButtonPanel
				attributes={ attributes }
				setAttributes={ setAttributes }
				blockName="sgs/account"
				prefix="signedOutRegister"
			/>
			<BuiltinButtonPanel
				attributes={ attributes }
				setAttributes={ setAttributes }
				blockName="sgs/account"
				prefix="emptyState"
			/>
			<BuiltinButtonPanel
				attributes={ attributes }
				setAttributes={ setAttributes }
				blockName="sgs/account"
				prefix="loginButton"
			/>
			<BuiltinButtonPanel
				attributes={ attributes }
				setAttributes={ setAttributes }
				blockName="sgs/account"
				prefix="registerButton"
			/>
			<div { ...blockProps }>
				<SsrPreviewGuard>
					<ServerSideRender
						block="sgs/account"
						attributes={ attributes }
					/>
				</SsrPreviewGuard>
			</div>
		</>
	);
}
