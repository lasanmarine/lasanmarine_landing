<?php
/**
 * SE Feature — one capability or product: text and points beside a live
 * visual (template-parts/se/visual.php).
 *
 * @package Starter_Flexible
 */

if ( ! defined( 'ABSPATH' ) ) {
	exit;
}

final class Starter_Flexible_Block_Se_Feature extends Starter_Flexible_Abstract_Block {
	protected function defaults(): array {
		return array( 'label' => '', 'heading' => '', 'body' => '', 'points' => '', 'visual' => 'cad', 'link' => array(), 'reverse' => false, 'custom_class' => '' );
	}

	protected function base_class(): string {
		return 'se-sec se-feature';
	}

	protected function prepare( array $data ): array {
		$data['paragraphs']    = starter_flexible_se_paragraphs( $data['body'] );
		$data['points']        = starter_flexible_se_lines( $data['points'] );
		$data['link_html']     = starter_flexible_se_button( $data['link'], 'ghost' );
		$data['visual']        = in_array( $data['visual'], array( 'none', 'scan', 'cad', 'sim', 'web', 'ai', 'viz' ), true ) ? $data['visual'] : 'none';
		$data['custom_class'] = trim( $data['custom_class'] . ( ! empty( $data['reverse'] ) ? ' se-feature--reverse' : '' ) );
		$data['custom_class'] = trim( $data['custom_class'] . ( 'none' === $data['visual'] ? ' se-feature--text' : '' ) );
		$data['should_render'] = $this->has_text( $data['heading'] );
		return $data;
	}
}

function starter_flexible_block_data_se_feature( array $block ) {
	return ( new Starter_Flexible_Block_Se_Feature( $block ) )->data();
}
