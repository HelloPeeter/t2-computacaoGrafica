import * as THREE from 'three';

// volumes em cm3, dimensões das caixas em cm, tamanho do palete em metros
export const X = 1100;
export const Y = 750;
const DIM_MIN = 6;
const DIM_MAX = 14;
export const PALETE = { largura: 0.40, altura: 0.04, profundidade: 0.30 };

const COR_CAIXA = { vermelha: 0xd32f2f, verde: 0x2e9e4a, azul: 0x1f6fe0 };
export const COR_BORDA = { pode: 0xffe600, problema: 0xff1fd0, causa: 0x00e5ff };
export const NOME_BORDA = { pode: 'amarelas', problema: 'magenta', causa: 'ciano' };
export { COR_CAIXA };

// sobre quais cores cada caixa pode ficar (o palete vale para todas)
export const APOIOS = {
	vermelha: [ 'vermelha' ],
	verde: [ 'verde', 'vermelha' ],
	azul: [ 'azul', 'verde', 'vermelha' ]
};

const EPS = 1e-4;
const ESPESSURA_BORDA = 0.006;

// tudo fica dentro deste grupo, com o eixo x e z alinhados ao palete
export const mundo = new THREE.Group();
mundo.visible = false;
export const colocadas = [];

const palete = new THREE.Mesh(
	new THREE.BoxGeometry( PALETE.largura, PALETE.altura, PALETE.profundidade ),
	new THREE.MeshPhongMaterial( { color: 0xb08a5a } )
);
palete.position.y = PALETE.altura / 2;
mundo.add( palete );

const AREA_PALETE = {
	x0: - PALETE.largura / 2, x1: PALETE.largura / 2,
	z0: - PALETE.profundidade / 2, z1: PALETE.profundidade / 2
};

// geração

export function corDoVolume( v ) {

	if ( v > X ) return 'vermelha';
	if ( v < Y ) return 'azul';
	return 'verde'; // V igual a X ou a Y fica verde

}

function dimensaoAleatoria() {

	return ( DIM_MIN + Math.floor( Math.random() * ( DIM_MAX - DIM_MIN + 1 ) ) ) / 100;

}

// sem cor: sorteio livre. Com cor: sorteia de novo até o volume cair na faixa dela
export function gerarCaixa( cor ) {

	while ( true ) {

		const w = dimensaoAleatoria();
		const h = dimensaoAleatoria();
		const d = dimensaoAleatoria();
		const volume = Math.round( w * h * d * 1e6 );

		if ( cor === undefined || corDoVolume( volume ) === cor ) {

			return { w, h, d, volume, cor: corDoVolume( volume ), giro: false };

		}

	}

}

// largura, altura e profundidade em cm, já considerando o giro
export function dimensoesEmCm( c ) {

	return [ Math.round( ( c.giro ? c.d : c.w ) * 100 ), Math.round( c.h * 100 ), Math.round( ( c.giro ? c.w : c.d ) * 100 ) ];

}

// geometria

function area( c, x, z ) {

	const lx = c.giro ? c.d : c.w;
	const lz = c.giro ? c.w : c.d;
	return { x0: x - lx / 2, x1: x + lx / 2, z0: z - lz / 2, z1: z + lz / 2 };

}

function sobrepoe( a, b ) {

	return a.x0 < b.x1 - EPS && a.x1 > b.x0 + EPS && a.z0 < b.z1 - EPS && a.z1 > b.z0 + EPS;

}

function contem( a, x, z ) {

	return x >= a.x0 - EPS && x <= a.x1 + EPS && z >= a.z0 - EPS && z <= a.z1 + EPS;

}

function areaDe( c ) {

	return area( c, c.x, c.z );

}

// A caixa "cai" até a superfície mais alta que está embaixo da área dela, então
// nunca entra em outra caixa. Estável se o centro da base está sobre algum apoio.
// A regra de cor vale para todas as caixas que tocam a base.
export function posicionar( caixa, cx, cz, ignorar ) {

	const a = area( caixa, cx, cz );
	const outras = colocadas.filter( ( c ) => c !== ignorar );
	const motivos = [];
	const causas = [];

	let y = PALETE.altura;

	for ( const o of outras ) {

		if ( sobrepoe( a, areaDe( o ) ) ) y = Math.max( y, o.y + o.h );

	}

	const dentro = a.x0 >= AREA_PALETE.x0 - EPS && a.x1 <= AREA_PALETE.x1 + EPS &&
		a.z0 >= AREA_PALETE.z0 - EPS && a.z1 <= AREA_PALETE.z1 + EPS;

	if ( ! dentro ) motivos.push( 'fora do palete' );

	const colide = outras.some( ( o ) => sobrepoe( a, areaDe( o ) ) && y < o.y + o.h - EPS && y + caixa.h > o.y + EPS );

	if ( colide ) motivos.push( 'colisão' );

	const noPalete = y < PALETE.altura + EPS;
	const apoios = noPalete ? [] : outras.filter( ( o ) => Math.abs( o.y + o.h - y ) < EPS && sobrepoe( a, areaDe( o ) ) );

	if ( dentro ) {

		const estavel = noPalete ? contem( AREA_PALETE, cx, cz ) : apoios.some( ( o ) => contem( areaDe( o ), cx, cz ) );

		if ( ! estavel ) motivos.push( 'apoio insuficiente' );

	}

	const proibidas = apoios.filter( ( o ) => ! APOIOS[ caixa.cor ].includes( o.cor ) );

	if ( proibidas.length > 0 ) {

		const cores = [ ...new Set( proibidas.map( ( o ) => o.cor ) ) ];
		motivos.push( 'regra de cor (caixa ' + caixa.cor + ' não pode ficar sobre caixa ' + cores.join( ' nem ' ) + ')' );
		causas.push( ...proibidas );

	}

	return { x: cx, y, z: cz, motivos, causas, valida: motivos.length === 0 };

}

// caixas posicionadas acima de c que ocupam, mesmo em parte, a área dela vista de cima
export function emCima( c ) {

	const a = areaDe( c );
	return colocadas.filter( ( o ) => o !== c && o.y >= c.y + c.h - EPS && sobrepoe( a, areaDe( o ) ) );

}

// objetos 3D

const UNIDADE = new THREE.BoxGeometry( 1, 1, 1 );

// as arestas são barras finas porque linhas do WebGL só têm 1 px
export function criarObjeto( caixa, fantasma ) {

	const { w, h, d } = caixa;
	const t = ESPESSURA_BORDA;
	const objeto = new THREE.Group();

	const corpo = new THREE.Mesh(
		new THREE.BoxGeometry( w, h, d ),
		new THREE.MeshPhongMaterial( {
			color: COR_CAIXA[ caixa.cor ],
			transparent: fantasma,
			opacity: fantasma ? 0.5 : 1,
			depthWrite: ! fantasma
		} )
	);

	const materialBorda = new THREE.MeshBasicMaterial();
	const bordas = new THREE.Group();
	bordas.visible = false;

	const barras = [];

	for ( const a of [ - 1, 1 ] ) {

		for ( const b of [ - 1, 1 ] ) {

			barras.push( [ w + t, t, t, 0, a * h / 2, b * d / 2 ] );
			barras.push( [ t, h + t, t, a * w / 2, 0, b * d / 2 ] );
			barras.push( [ t, t, d + t, a * w / 2, b * h / 2, 0 ] );

		}

	}

	for ( const [ sx, sy, sz, px, py, pz ] of barras ) {

		const barra = new THREE.Mesh( UNIDADE, materialBorda );
		barra.scale.set( sx, sy, sz );
		barra.position.set( px, py, pz );
		bordas.add( barra );

	}

	objeto.add( corpo, bordas );
	objeto.userData = { corpo, bordas, materialBorda };
	return objeto;

}

export function encaixar( objeto, caixa, pos ) {

	objeto.position.set( pos.x, pos.y + caixa.h / 2, pos.z );
	objeto.rotation.y = caixa.giro ? Math.PI / 2 : 0;

}

export function criarFantasma( caixa ) {

	const objeto = criarObjeto( caixa, true );
	objeto.visible = false;
	mundo.add( objeto );
	return objeto;

}

export function removerObjeto( objeto ) {

	mundo.remove( objeto );
	objeto.userData.corpo.geometry.dispose();
	objeto.userData.corpo.material.dispose();
	objeto.userData.materialBorda.dispose();

}

export function bordar( objeto, tipo ) {

	objeto.userData.bordas.visible = true;
	objeto.userData.materialBorda.color.setHex( COR_BORDA[ tipo ] );

}

export function limparBordas() {

	for ( const c of colocadas ) c.objeto.userData.bordas.visible = false;

}

// caixas posicionadas

export function adicionar( caixa, pos ) {

	const c = { ...caixa, x: pos.x, y: pos.y, z: pos.z };
	c.objeto = criarObjeto( c, false );
	encaixar( c.objeto, c, c );
	mundo.add( c.objeto );
	colocadas.push( c );
	return c;

}

export function remover( c ) {

	removerObjeto( c.objeto );
	colocadas.splice( colocadas.indexOf( c ), 1 );

}

export function moverCaixa( c, pos, giro ) {

	c.x = pos.x;
	c.y = pos.y;
	c.z = pos.z;
	c.giro = giro;
	encaixar( c.objeto, c, c );

}

export function limpar() {

	for ( const c of colocadas.slice() ) remover( c );
	mundo.visible = false;

}

// mira

const raio = new THREE.Raycaster();
const plano = new THREE.Plane();

// O hit test só enxerga a superfície real, então o ponto mirado é calculado com
// um raio contra o palete e as caixas. Sem acerto, usa o plano do topo do palete
// para a caixa aparecer fora dele e acusar o erro.
export function mirar( origem, direcao, ignorar ) {

	mundo.updateMatrixWorld( true );
	raio.set( origem, direcao );

	const alvos = [ palete ];

	for ( const c of colocadas ) {

		if ( c !== ignorar ) alvos.push( c.objeto.userData.corpo );

	}

	const acerto = raio.intersectObjects( alvos, false )[ 0 ];

	if ( acerto ) {

		const caixa = colocadas.find( ( c ) => c.objeto.userData.corpo === acerto.object ) || null;
		return { ponto: mundo.worldToLocal( acerto.point.clone() ), caixa };

	}

	plano.set( new THREE.Vector3( 0, 1, 0 ), - ( mundo.position.y + PALETE.altura ) );
	const p = new THREE.Vector3();

	if ( raio.ray.intersectPlane( plano, p ) === null ) return { ponto: null, caixa: null };

	return { ponto: mundo.worldToLocal( p ), caixa: null };

}
