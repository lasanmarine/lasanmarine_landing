<?php
/**
 * SE Statement — icons travelling on an arc, then one large sentence whose
 * end types itself through a list (se-arc.js, se-type.js). Every ending is
 * also in the markup as text, for readers and search.
 *
 * @package Starter_Flexible
 */

if ( ! defined( 'ABSPATH' ) ) {
	exit;
}

final class Starter_Flexible_Block_Se_Statement extends Starter_Flexible_Abstract_Block {
	protected function defaults(): array {
		return array( 'text' => '', 'words' => '', 'custom_class' => '' );
	}

	protected function base_class(): string {
		return 'se-sec se-statement';
	}

	protected function prepare( array $data ): array {
		$data['words']         = starter_flexible_se_lines( $data['words'] );
		$data['icons']         = array( 'viewfinder-circle', 'cube-transparent', 'code-bracket', 'command-line', 'calculator', 'chart-bar', 'square-3-stack-3d', 'cpu-chip', 'sparkles', 'document-text', 'folder', 'puzzle-piece', 'wrench-screwdriver', 'variable', 'globe-alt', 'beaker', 'cursor-arrow-rays', 'circle-stack', 'chat-bubble-left-right', 'presentation-chart-line' );
		$data['should_render'] = $this->has_text( $data['text'] );
		return $data;
	}
}

function starter_flexible_block_data_se_statement( array $block ) {
	return ( new Starter_Flexible_Block_Se_Statement( $block ) )->data();
}
