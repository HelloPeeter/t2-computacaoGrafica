import * as THREE from 'three';
import { ARButton } from 'three/addons/webxr/ARButton.js';
import {
	mundo, colocadas, NOME_BORDA, gerarCaixa, posicionar, emCima, mirar,
	adicionar, remover, moverCaixa, limpar, criarFantasma, removerObjeto,
	encaixar, bordar, limparBordas
} from './caixas.js';
import * as ui from './interface.js';

let container;
let camera, scene, renderer;
let controller;

let reticle;

let hitTestSource = null;
let hitTestSourceRequested = false;

// palete, colocar, mover, movendo ou excluir
let modo = 'palete';
let atual = null;
let movida = null;
let ativa = null;
let fantasma = null;
let posicao = null;
let alvo = null;

const origem = new THREE.Vector3();
const direcao = new THREE.Vector3();
const orientacao = new THREE.Quaternion();
const semGiro = new THREE.Quaternion();
const escalaMira = new THREE.Vector3( 0.2, 0.2, 0.2 );

init();
animate();

function init() {

	container = document.createElement( 'div' );
	document.body.appendChild( container );

	scene = new THREE.Scene();

	camera = new THREE.PerspectiveCamera( 70, window.innerWidth / window.innerHeight, 0.01, 20 );

	const light = new THREE.HemisphereLight( 0xffffff, 0xbbbbff, 1 );
	light.position.set( 0.5, 1, 0.25 );
	scene.add( light );

	renderer = new THREE.WebGLRenderer( { antialias: true, alpha: true } );
	renderer.setPixelRatio( window.devicePixelRatio );
	renderer.setSize( window.innerWidth, window.innerHeight );
	renderer.xr.enabled = true;
	container.appendChild( renderer.domElement );

	document.body.appendChild( ARButton.createButton( renderer, {
		requiredFeatures: [ 'hit-test' ],
		optionalFeatures: [ 'dom-overlay' ],
		domOverlay: { root: document.getElementById( 'ar' ) }
	} ) );

	renderer.xr.addEventListener( 'sessionend', reiniciar );

	controller = renderer.xr.getController( 0 );
	controller.addEventListener( 'select', onSelect );
	scene.add( controller );

	scene.add( mundo );

	reticle = new THREE.Mesh(
		new THREE.RingGeometry( 0.15, 0.2, 32 ).rotateX( - Math.PI / 2 ),
		new THREE.MeshBasicMaterial()
	);
	reticle.matrixAutoUpdate = false;
	reticle.visible = false;
	scene.add( reticle );

	ui.iniciar( {
		gerar: gerarDaCor,
		girar: girar,
		mover: () => mudarModo( 'mover' ),
		excluir: () => mudarModo( 'excluir' ),
		cancelar: cancelar,
		reiniciar: reiniciar,
		sair: () => renderer.xr.getSession()?.end()
	} );

	reiniciar();

	window.addEventListener( 'resize', onWindowResize );

}

function onWindowResize() {

	camera.aspect = window.innerWidth / window.innerHeight;
	camera.updateProjectionMatrix();

	renderer.setSize( window.innerWidth, window.innerHeight );

}

function animate() {

	renderer.setAnimationLoop( render );

}

function render( timestamp, frame ) {

	if ( frame ) {

		const referenceSpace = renderer.xr.getReferenceSpace();
		const session = renderer.xr.getSession();

		if ( hitTestSourceRequested === false ) {

			session.requestReferenceSpace( 'viewer' ).then( function ( referenceSpace ) {

				session.requestHitTestSource( { space: referenceSpace } ).then( function ( source ) {

					hitTestSource = source;

				} );

			} );

			session.addEventListener( 'end', function () {

				hitTestSourceRequested = false;
				hitTestSource = null;

			} );

			hitTestSourceRequested = true;

		}

		if ( hitTestSource ) {

			const hitTestResults = frame.getHitTestResults( hitTestSource );

			if ( hitTestResults.length ) {

				const hit = hitTestResults[ 0 ];

				reticle.visible = true;
				reticle.matrix.fromArray( hit.getPose( referenceSpace ).transform.matrix );

			} else {

				reticle.visible = false;

			}

		}

		atualizar( frame, referenceSpace );

	}

	renderer.render( scene, camera );

}

// fluxo a cada quadro

function atualizar( frame, referenceSpace ) {

	if ( modo !== 'palete' ) reticle.visible = false;

	// a câmera do three só é atualizada dentro do renderer.render, então o raio sai da pose do quadro
	const pose = frame.getViewerPose( referenceSpace );

	if ( ! pose ) return;

	const t = pose.transform;
	origem.set( t.position.x, t.position.y, t.position.z );
	orientacao.set( t.orientation.x, t.orientation.y, t.orientation.z, t.orientation.w );
	direcao.set( 0, 0, - 1 ).applyQuaternion( orientacao );

	if ( modo === 'palete' ) {

		atualizarPalete();

	} else if ( modo === 'colocar' || modo === 'movendo' ) {

		atualizarFantasma();

	} else {

		atualizarSelecao();

	}

}

function atualizarPalete() {

	mundo.visible = reticle.visible;

	if ( ! reticle.visible ) return;

	mundo.position.setFromMatrixPosition( reticle.matrix );
	mundo.rotation.y = Math.atan2( direcao.x, direcao.z );

}

function mostrarMira( ponto ) {

	const p = mundo.localToWorld( ponto.clone() );
	p.y += 0.001;
	reticle.matrix.compose( p, semGiro, escalaMira );
	reticle.visible = true;

}

function atualizarFantasma() {

	limparBordas();

	if ( ! fantasma ) return;

	ui.mostrarCaixa( ativa );

	const { ponto } = mirar( origem, direcao, movida );

	if ( ! ponto ) {

		posicao = null;
		fantasma.visible = false;
		ui.mostrarValidacao( null );
		return;

	}

	posicao = posicionar( ativa, ponto.x, ponto.z, movida );
	encaixar( fantasma, ativa, posicao );
	fantasma.visible = true;

	bordar( fantasma, posicao.valida ? 'pode' : 'problema' );
	for ( const c of posicao.causas ) bordar( c.objeto, 'causa' );

	mostrarMira( ponto );
	ui.mostrarValidacao( posicao.valida, posicao.motivos );

}

function atualizarSelecao() {

	limparBordas();

	if ( fantasma ) fantasma.visible = false;

	const { ponto, caixa } = mirar( origem, direcao, null );

	alvo = caixa;
	ui.mostrarCaixa( caixa );

	if ( ponto ) mostrarMira( ponto );

	if ( ! caixa ) return;

	const em = emCima( caixa );

	if ( em.length === 0 ) {

		bordar( caixa.objeto, 'pode' );

	} else {

		bordar( caixa.objeto, 'problema' );
		for ( const c of em ) bordar( c.objeto, 'causa' );

	}

}

// toque na tela

function onSelect() {

	if ( ui.tocouNaInterface() ) return;

	if ( modo === 'palete' ) {

		if ( ! reticle.visible ) {

			ui.mostrarAviso( 'Superfície não detectada. Mova o celular devagar.' );
			return;

		}

		novaCaixa( gerarCaixa() );
		mudarModo( 'colocar' );

	} else if ( modo === 'colocar' ) {

		if ( ! confirmaPosicao() ) return;

		adicionar( atual, posicao );
		ui.mostrarAviso( 'Caixa posicionada.' );
		atualizarTotal();
		novaCaixa( gerarCaixa() );
		ui.mostrarModo( modo, true );

	} else if ( modo === 'movendo' ) {

		if ( ! confirmaPosicao() ) return;

		moverCaixa( movida, posicao, ativa.giro );
		movida.objeto.visible = true;
		movida = null;
		ui.mostrarAviso( 'Caixa movida.' );
		novaCaixa( atual );
		mudarModo( 'colocar' );

	} else if ( modo === 'mover' ) {

		if ( ! alvo ) return;

		const em = emCima( alvo );

		if ( em.length > 0 ) {

			ui.mostrarAviso( textoBloqueio( 'mover', em ) );
			return;

		}

		movida = alvo;
		movida.objeto.visible = false;
		novaCaixa( { ...movida }, true );
		mudarModo( 'movendo' );

	} else if ( modo === 'excluir' ) {

		if ( ! alvo ) return;

		const em = emCima( alvo );

		if ( em.length > 0 ) {

			ui.mostrarAviso( textoBloqueio( 'excluir', em ) );
			return;

		}

		remover( alvo );
		alvo = null;
		ui.mostrarAviso( 'Caixa excluída.' );
		atualizarTotal();
		mudarModo( colocadas.length > 0 ? 'excluir' : 'colocar' );

	}

}

function confirmaPosicao() {

	if ( ! posicao ) return false;

	if ( ! posicao.valida ) {

		let aviso = 'Posição inválida: ' + posicao.motivos.join( ', ' ) + '.';
		if ( posicao.causas.length > 0 ) aviso += ' Veja as bordas ' + NOME_BORDA.causa + '.';
		ui.mostrarAviso( aviso );
		return false;

	}

	return true;

}

function textoBloqueio( acao, em ) {

	const n = em.length;
	return 'Não é possível ' + acao + ': há ' + n + ( n === 1 ? ' caixa' : ' caixas' ) +
		' em cima (bordas ' + NOME_BORDA.causa + '). Retire primeiro as de cima.';

}

// botões

// ao mover, o fantasma é uma cópia da caixa e a pendente continua guardada em atual
function novaCaixa( caixa, emMovimento ) {

	if ( fantasma ) removerObjeto( fantasma );

	if ( ! emMovimento ) atual = caixa;

	ativa = caixa;
	fantasma = criarFantasma( ativa );
	posicao = null;

}

function gerarDaCor( cor ) {

	novaCaixa( gerarCaixa( cor ) );

}

function girar() {

	ativa.giro = ! ativa.giro;

}

function cancelar() {

	if ( modo === 'movendo' ) {

		movida.objeto.visible = true;
		movida = null;
		novaCaixa( atual );
		ui.mostrarAviso( 'Movimento cancelado. A caixa voltou ao lugar.' );

	}

	mudarModo( 'colocar' );

}

function mudarModo( novoModo ) {

	modo = novoModo;
	alvo = null;
	limparBordas();
	ui.mostrarModo( modo, colocadas.length > 0 );

	if ( modo === 'mover' || modo === 'excluir' ) ui.mostrarCaixa( null );

}

function atualizarTotal() {

	let volume = 0;
	for ( const c of colocadas ) volume += c.volume;
	ui.mostrarTotal( colocadas.length, volume );

}

function reiniciar() {

	limpar();

	if ( fantasma ) removerObjeto( fantasma );

	fantasma = null;
	atual = null;
	ativa = null;
	movida = null;
	posicao = null;
	reticle.visible = false;

	atualizarTotal();
	ui.mostrarCaixa( null );
	ui.mostrarValidacao( null );
	mudarModo( 'palete' );

}
