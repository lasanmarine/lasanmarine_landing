<?php
/**
 * Shaft Diameter — default appearance.
 *
 * A shell for the Svelte island in assets/island.svelte, which shares the
 * Power Converter's `pc__*` shell so the calculators read as one tool.
 *
 * @var object $data
 */

if ( ! defined( 'ABSPATH' ) ) {
	exit;
}

starter_flexible_island( 'shaft-diameter', $data->props, array( 'placeholder' => starter_flexible_island_noscript() ) );
