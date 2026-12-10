<?php
/**
 * SE Hero — the Software Engineering section's opening: headline (the page's
 * one H1), lead, two buttons, the scan-to-CAD visual and a ticker.
 *
 * @package Starter_Flexible
 */

if ( ! defined( 'ABSPATH' ) ) {
	exit;
}

final class Starter_Flexible_Block_Se_Hero extends Starter_Flexible_Abstract_Block {
	protected function defaults(): array {
		return array( 'eyebrow' => '', 'headline' => '', 'headline_accent' => '', 'lead' => '', 'primary' => array(), 'secondary' => array(), 'visual' => 'swirl', 'ticker' => '', 'stats' => '', 'custom_class' => '' );
	}

	protected function base_class(): string {
		return 'se-sec se-hero';
	}

	protected function prepare( array $data ): array {
		$data['visual']        = in_array( $data['visual'], array( 'swirl', 'scan', 'none' ), true ) ? $data['visual'] : 'swirl';
		$data['ticker']        = starter_flexible_se_lines( $data['ticker'] );
		$stats                 = array();
		foreach ( starter_flexible_se_lines( $data['stats'] ) as $line ) {
			$parts = array_map( 'trim', explode( '|', $line, 2 ) );
			if ( '' !== $parts[0] ) {
				// The digits count up from zero; what follows them (+, %) stays.
				preg_match( '/^(\D*)(\d+)(.*)$/', $parts[0], $m );
				$stats[] = array(
					'value'  => $parts[0],
					'prefix' => $m[1] ?? '',
					'number' => isset( $m[2] ) ? (int) $m[2] : null,
					'suffix' => $m[3] ?? '',
					'label'  => $parts[1] ?? '',
				);
			}
		}
		$data['stats']         = $stats;
		$data['primary_html']  = starter_flexible_se_button( $data['primary'], 'solid' );
		$data['secondary_html'] = starter_flexible_se_button( $data['secondary'], 'ghost' );
		$data['custom_class'] = trim( $data['custom_class'] . ( 'scan' === $data['visual'] ? ' se-hero--split' : ' se-hero--centred' ) . ( 'none' === $data['visual'] ? ' se-hero--compact' : '' ) );
		$data['should_render'] = $this->has_text( $data['headline'] );
		return $data;
	}
}

function starter_flexible_block_data_se_hero( array $block ) {
	return ( new Starter_Flexible_Block_Se_Hero( $block ) )->data();
}
