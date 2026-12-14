/* Công cụ web screen: list (search, filter), a drawer per tool (tabs), the
   upload dialog (drop zone, new / update, slug from the name, progress), a
   file dropped anywhere on the screen, notices. Plain JS, no dependencies. */
( function () {
	var L = window.lsaAdmin || {};
	var root = document.querySelector( '[data-lsa]' );
	if ( ! root ) {
		return;
	}
	var $ = function ( sel, ctx ) {
		return ( ctx || document ).querySelector( sel );
	};
	var $$ = function ( sel, ctx ) {
		return Array.prototype.slice.call( ( ctx || document ).querySelectorAll( sel ) );
	};

	/* Dialogs: drawer and upload. Backdrop click and Esc close, with an exit animation. */
	var closeDialog = function ( d, now ) {
		if ( ! d.open ) {
			return;
		}
		if ( now || window.matchMedia( '(prefers-reduced-motion: reduce)' ).matches ) {
			d.close();
			return;
		}
		d.classList.add( 'is-closing' );
		setTimeout( function () {
			d.classList.remove( 'is-closing' );
			d.close();
		}, 170 );
	};
	$$( 'dialog', root ).forEach( function ( d ) {
		d.addEventListener( 'click', function ( e ) {
			if ( e.target === d ) {
				closeDialog( d );
			}
		} );
		d.addEventListener( 'cancel', function ( e ) {
			e.preventDefault();
			closeDialog( d );
		} );
		$$( '[data-lsa-close]', d ).forEach( function ( b ) {
			b.addEventListener( 'click', function () {
				closeDialog( d );
			} );
		} );
	} );

	/* The address keeps the open drawer, so a reload (or an action's return) reopens it. */
	var setURL = function ( slug, tab ) {
		var u = new URL( window.location.href );
		u.searchParams.delete( 'tool' );
		u.searchParams.delete( 'tab' );
		if ( slug ) {
			u.searchParams.set( 'tool', slug );
			u.searchParams.set( 'tab', tab || 'info' );
		}
		window.history.replaceState( null, '', u );
	};

	/* Drawers */
	var drawer = function ( slug ) {
		return document.getElementById( 'lsa-d-' + slug );
	};
	var setTab = function ( d, tab ) {
		if ( ! $( '[data-lsa-panel="' + tab + '"]', d ) ) {
			tab = 'info';
		}
		$$( '[data-lsa-tab]', d ).forEach( function ( b ) {
			b.setAttribute( 'aria-selected', b.getAttribute( 'data-lsa-tab' ) === tab ? 'true' : 'false' );
		} );
		$$( '[data-lsa-panel]', d ).forEach( function ( p ) {
			p.hidden = p.getAttribute( 'data-lsa-panel' ) !== tab;
		} );
		if ( d.open ) {
			setURL( d.getAttribute( 'data-lsa-drawer' ), tab );
		}
	};
	var openDrawer = function ( slug, tab ) {
		var d = drawer( slug );
		if ( ! d ) {
			return;
		}
		if ( ! d.open ) {
			d.showModal();
		}
		setTab( d, tab || 'info' );
	};
	$$( '[data-lsa-drawer]' ).forEach( function ( d ) {
		d.addEventListener( 'close', function () {
			setURL( null );
		} );
		$$( '[data-lsa-tab]', d ).forEach( function ( b ) {
			b.addEventListener( 'click', function () {
				setTab( d, b.getAttribute( 'data-lsa-tab' ) );
			} );
		} );
		$$( '[data-lsa-tab-go]', d ).forEach( function ( b ) {
			b.addEventListener( 'click', function () {
				setTab( d, b.getAttribute( 'data-lsa-tab-go' ) );
			} );
		} );
	} );
	$$( '[data-lsa-open]' ).forEach( function ( b ) {
		b.addEventListener( 'click', function () {
			openDrawer( b.getAttribute( 'data-lsa-open' ) );
		} );
	} );

	/* Search and filter */
	var rows = $$( '[data-lsa-row]' );
	var none = $( '.lsa-none' );
	var search = $( '[data-lsa-search]' );
	var filter = 'all';
	var fold = function ( s ) {
		return String( s ).toLowerCase().normalize( 'NFD' ).replace( /[̀-ͯ]/g, '' ).replace( /đ/g, 'd' );
	};
	var apply = function () {
		var q = search ? fold( search.value.trim() ) : '';
		var shown = 0;
		rows.forEach( function ( r ) {
			var st = r.getAttribute( 'data-state' );
			var ok =
				filter === 'all' ||
				( filter === 'live' && st === 'live' ) ||
				( filter === 'off' && st !== 'live' ) ||
				( filter === 'warn' && r.getAttribute( 'data-warn' ) === '1' );
			ok = ok && ( ! q || r.getAttribute( 'data-search' ).indexOf( q ) !== -1 );
			r.hidden = ! ok;
			shown += ok ? 1 : 0;
		} );
		if ( none ) {
			none.hidden = shown > 0;
		}
	};
	if ( search ) {
		search.addEventListener( 'input', apply );
	}
	$$( '[data-lsa-filter]' ).forEach( function ( b ) {
		b.addEventListener( 'click', function () {
			filter = b.getAttribute( 'data-lsa-filter' );
			$$( '[data-lsa-filter]' ).forEach( function ( x ) {
				x.setAttribute( 'aria-pressed', x === b ? 'true' : 'false' );
			} );
			apply();
		} );
	} );

	/* Upload dialog */
	var modal = document.getElementById( 'lsa-add' );
	var form = document.getElementById( 'lsa-upload' );
	var input = document.getElementById( 'lsa-zip' );
	var drop = form && $( '.lsa-drop', form );
	var fileName = form && $( '[data-lsa-file]', form );
	var title = document.getElementById( 'lsa-title' );
	var slug = document.getElementById( 'lsa-slug' );
	var target = document.getElementById( 'lsa-target' );
	var version = document.getElementById( 'lsa-version' );
	var progress = form && $( '.lsa-progress', form );
	var label = form && $( '[data-lsa-progress]', form );
	var submit = form && $( 'button[type="submit"]', form );

	var mode = function () {
		var r = form && $( 'input[name="lsa_mode"]:checked', form );
		return r ? r.value : 'new';
	};
	var syncMode = function () {
		var m = mode();
		$$( '[data-lsa-when]', form ).forEach( function ( el ) {
			el.hidden = el.getAttribute( 'data-lsa-when' ) !== m;
		} );
		if ( title ) {
			title.required = m === 'new';
		}
		var opt = target && target.options[ target.selectedIndex ];
		if ( version ) {
			version.placeholder = m === 'update' && opt ? opt.getAttribute( 'data-next' ) || '' : '1.0.0';
		}
	};
	var setMode = function ( m, slugTo ) {
		var r = $( 'input[name="lsa_mode"][value="' + m + '"]', form );
		if ( r ) {
			r.checked = true;
		}
		if ( slugTo && target ) {
			target.value = slugTo;
		}
		syncMode();
	};
	var size = function ( b ) {
		return b > 1048576 ? ( b / 1048576 ).toFixed( 1 ) + ' MB' : Math.max( 1, Math.round( b / 1024 ) ) + ' KB';
	};
	var showFile = function () {
		var f = input.files && input.files[ 0 ];
		if ( f && ! /\.zip$/i.test( f.name ) ) {
			window.alert( L.notZip );
			input.value = '';
			f = null;
		} else if ( f && L.maxBytes && f.size > L.maxBytes ) {
			window.alert( ( L.tooBig || '' ).replace( '%s', L.maxLabel ) );
			input.value = '';
			f = null;
		}
		drop.classList.toggle( 'has-file', !! f );
		$( '.lsa-drop__empty', drop ).hidden = !! f;
		$( '.lsa-drop__file', drop ).hidden = ! f;
		if ( f ) {
			fileName.textContent = f.name + ' · ' + size( f.size );
			if ( mode() === 'new' && title && ! title.value ) {
				title.focus();
			}
		}
	};
	var openUpload = function ( m, slugTo, pick ) {
		if ( ! modal ) {
			return;
		}
		$$( '[data-lsa-drawer]' ).forEach( function ( d ) {
			closeDialog( d, true );
		} );
		setMode( m, slugTo );
		if ( ! modal.open ) {
			modal.showModal();
		}
		if ( pick ) {
			input.click();
		}
	};

	if ( form ) {
		input.addEventListener( 'change', showFile );
		[ 'dragenter', 'dragover' ].forEach( function ( t ) {
			drop.addEventListener( t, function ( e ) {
				e.preventDefault();
				drop.classList.add( 'is-over' );
			} );
		} );
		[ 'dragleave', 'dragend', 'drop' ].forEach( function ( t ) {
			drop.addEventListener( t, function () {
				drop.classList.remove( 'is-over' );
			} );
		} );
		drop.addEventListener( 'drop', function ( e ) {
			e.preventDefault();
			e.stopPropagation();
			if ( e.dataTransfer && e.dataTransfer.files.length ) {
				input.files = e.dataTransfer.files;
				showFile();
			}
		} );
		$$( 'input[name="lsa_mode"]', form ).forEach( function ( r ) {
			r.addEventListener( 'change', syncMode );
		} );
		if ( target ) {
			target.addEventListener( 'change', syncMode );
		}
		syncMode();

		// The address follows the name until it is edited by hand.
		var touched = false;
		if ( slug && title ) {
			slug.addEventListener( 'input', function () {
				touched = slug.value !== '';
			} );
			title.addEventListener( 'input', function () {
				if ( ! touched ) {
					slug.value = fold( title.value ).replace( /[^a-z0-9]+/g, '-' ).replace( /^-|-$/g, '' );
				}
			} );
		}

		// Upload with progress; the server answers JSON with the screen to go to.
		form.addEventListener( 'submit', function ( e ) {
			if ( ! window.FormData || ! window.XMLHttpRequest || ! form.checkValidity() ) {
				return;
			}
			e.preventDefault();
			var xhr = new XMLHttpRequest();
			var set = function ( pct, text ) {
				progress.hidden = false;
				progress.style.setProperty( '--pct', pct + '%' );
				label.textContent = text;
			};
			var fail = function () {
				form.classList.remove( 'is-busy' );
				submit.disabled = false;
				progress.hidden = true;
				window.alert( L.failed );
			};
			form.classList.add( 'is-busy' );
			submit.disabled = true;
			set( 0, ( L.uploading || '' ).replace( '%s', '0' ) );
			xhr.upload.addEventListener( 'progress', function ( ev ) {
				if ( ! ev.lengthComputable ) {
					return;
				}
				var pct = Math.round( ( ev.loaded / ev.total ) * 100 );
				if ( pct < 100 ) {
					set( pct, ( L.uploading || '' ).replace( '%s', pct ) );
				} else {
					set( 100, L.installing );
				}
			} );
			xhr.addEventListener( 'load', function () {
				var res = null;
				try {
					res = JSON.parse( xhr.responseText );
				} catch ( err ) {}
				if ( res && res.url ) {
					window.location.href = res.url;
				} else {
					fail();
				}
			} );
			xhr.addEventListener( 'error', fail );
			// form.action is the hidden <input name="action">, so read the attribute.
			xhr.open( 'POST', form.getAttribute( 'action' ) );
			var data = new FormData( form );
			data.append( 'lsa_xhr', '1' );
			xhr.send( data );
		} );
	}

	$$( '[data-lsa-add]' ).forEach( function ( b ) {
		b.addEventListener( 'click', function () {
			openUpload( 'new' );
		} );
	} );
	$$( '[data-lsa-update]' ).forEach( function ( b ) {
		b.addEventListener( 'click', function () {
			openUpload( 'update', b.getAttribute( 'data-lsa-update' ), true );
		} );
	} );

	/* A .zip dropped anywhere on the screen opens the upload with it. */
	var veil = $( '.lsa-dropveil', root );
	var depth = 0;
	var hasFiles = function ( e ) {
		return e.dataTransfer && Array.prototype.indexOf.call( e.dataTransfer.types || [], 'Files' ) !== -1;
	};
	if ( veil && form ) {
		window.addEventListener( 'dragenter', function ( e ) {
			if ( ! hasFiles( e ) || ( modal && modal.open ) ) {
				return;
			}
			depth++;
			veil.hidden = false;
		} );
		window.addEventListener( 'dragleave', function () {
			depth = Math.max( 0, depth - 1 );
			if ( ! depth ) {
				veil.hidden = true;
			}
		} );
		window.addEventListener( 'dragover', function ( e ) {
			if ( hasFiles( e ) ) {
				e.preventDefault();
			}
		} );
		window.addEventListener( 'drop', function ( e ) {
			if ( ! hasFiles( e ) ) {
				return;
			}
			e.preventDefault();
			depth = 0;
			veil.hidden = true;
			if ( modal && modal.open ) {
				return;
			}
			openUpload( 'new' );
			input.files = e.dataTransfer.files;
			showFile();
		} );
	}

	/* Notices: closeable, and a success one goes on its own. */
	$$( '[data-lsa-toast]' ).forEach( function ( t ) {
		var hide = function () {
			t.classList.add( 'is-gone' );
			setTimeout( function () {
				t.remove();
			}, 250 );
		};
		$( '[data-lsa-toast-close]', t ).addEventListener( 'click', hide );
		if ( t.classList.contains( 'is-ok' ) ) {
			setTimeout( hide, 7000 );
		}
	} );

	/* Back from an action: reopen its drawer, or mark its row. */
	var q = new URL( window.location.href ).searchParams;
	if ( q.get( 'tool' ) ) {
		if ( q.get( 'tab' ) ) {
			openDrawer( q.get( 'tool' ), q.get( 'tab' ) );
		} else {
			var row = document.getElementById( 'lsa-row-' + q.get( 'tool' ) );
			if ( row ) {
				row.classList.add( 'is-flash' );
				row.scrollIntoView( { block: 'center' } );
			}
			setURL( null );
		}
	}

	/* Slug change and deletions ask first. */
	$$( '.lsa-rename' ).forEach( function ( f ) {
		f.addEventListener( 'submit', function ( e ) {
			var old = f.getAttribute( 'data-lsa-slug' );
			var now = f.elements.new_slug.value.trim();
			if ( now !== old && ! window.confirm( ( L.renameConfirm || '' ).replace( '%1$s', old ).replace( '%2$s', now ) ) ) {
				e.preventDefault();
			}
		} );
	} );
	$$( '[data-lsa-confirm]' ).forEach( function ( f ) {
		f.addEventListener( 'submit', function ( e ) {
			if ( ! window.confirm( f.getAttribute( 'data-lsa-confirm' ) ) ) {
				e.preventDefault();
			}
		} );
	} );
} )();
