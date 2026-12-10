<?php
/**
 * SE CTA — the closing call to action, with the address to write to.
 *
 * @package Starter_Flexible
 */

if ( ! defined( 'ABSPATH' ) ) {
	exit;
}

final class Starter_Flexible_Block_Se_Cta extends Starter_Flexible_Abstract_Block {
	protected function defaults(): array {
		return array( 'heading' => '', 'lead' => '', 'primary' => array(), 'secondary' => array(), 'custom_class' => '' );
	}

	protected function base_class(): string {
		return 'se-sec se-cta';
	}

	protected function prepare( array $data ): array {
		$data['primary_html']   = starter_flexible_se_button( $data['primary'], 'solid' );
		$data['secondary_html'] = starter_flexible_se_button( $data['secondary'], 'ghost' );
		$data['email']          = (string) starter_flexible_setting( 'email', '' );
		$data['should_render']  = $this->has_text( $data['heading'] );
		return $data;
	}
}

function starter_flexible_block_data_se_cta( array $block ) {
	return ( new Starter_Flexible_Block_Se_Cta( $block ) )->data();
}
