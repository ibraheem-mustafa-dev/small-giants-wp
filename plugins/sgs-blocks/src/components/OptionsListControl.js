/**
 * A list of rows the editor adds to and removes from, each row a few free-text fields.
 */

import { __ } from '@wordpress/i18n';
import { Button } from '@wordpress/components';
import SgsFreeTextField from './SgsFreeTextField';

/**
 * @param {Object}   props          Props.
 * @param {string}   props.label    Label.
 * @param {string}   [props.help]   Help line.
 * @param {Object[]} props.columns  The fields of one row, `{ key, label }` each.
 * @param {Object[]} props.rows     Stored rows.
 * @param {Function} props.onChange Receives the next rows.
 * @return {JSX.Element} The rows.
 */
export default function OptionsListControl( {
	label,
	help,
	columns,
	rows,
	onChange,
} ) {
	const update = ( index, key, next ) =>
		onChange(
			rows.map( ( row, i ) =>
				i === index ? { ...row, [ key ]: next } : row
			)
		);
	return (
		<fieldset className="sgs-shop-options-list">
			<legend>{ label }</legend>
			{ help && (
				<p className="components-base-control__help">{ help }</p>
			) }
			{ rows.map( ( row, index ) => (
				<div key={ index } className="sgs-shop-options-list__row">
					{ columns.map( ( column ) => (
						<SgsFreeTextField
							key={ column.key }
							label={ column.label }
							value={ row[ column.key ] || '' }
							onChange={ ( next ) =>
								update( index, column.key, next )
							}
						/>
					) ) }
					<Button
						variant="tertiary"
						isDestructive
						onClick={ () =>
							onChange( rows.filter( ( r, i ) => i !== index ) )
						}
					>
						{ __( 'Remove row', 'sgs-blocks' ) }
					</Button>
				</div>
			) ) }
			<Button
				variant="secondary"
				onClick={ () =>
					onChange( [
						...rows,
						Object.fromEntries(
							columns.map( ( column ) => [ column.key, '' ] )
						),
					] )
				}
			>
				{ __( 'Add a row', 'sgs-blocks' ) }
			</Button>
		</fieldset>
	);
}
