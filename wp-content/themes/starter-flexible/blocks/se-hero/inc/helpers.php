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
		return array( 'eyebrow' => '', 'headline' => '', 'headline_accent' => '', 'lead' => '', 'primary' => array(), 'secondary' => array(), 'visual' => 'scan', 'ticker' => '', 'custom_class' => '' );
	}

	protected function base_class(): string {
		return 'se-sec se-hero';
	}

	protected function prepare( array $data ): array {
		$data['visual']        = in_array( $data['visual'], array( 'scan', 'none' ), true ) ? $data['visual'] : 'scan';
		$data['ticker']        = starter_flexible_se_lines( $data['ticker'] );
		$data['primary_html']  = starter_flexible_se_button( $data['primary'], 'solid' );
		$data['secondary_html'] = starter_flexible_se_button( $data['secondary'], 'ghost' );
		$data['custom_class'] = trim( $data['custom_class'] . ( 'none' === $data['visual'] ? ' se-hero--compact' : '' ) );
		$data['should_render'] = $this->has_text( $data['headline'] );
		return $data;
	}
}

function starter_flexible_block_data_se_hero( array $block ) {
	return ( new Starter_Flexible_Block_Se_Hero( $block ) )->data();
}
