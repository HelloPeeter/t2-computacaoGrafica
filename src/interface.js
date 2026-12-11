import { X, Y, COR_CAIXA, COR_BORDA, dimensoesEmCm } from './caixas.js';

const $ = ( id ) => document.getElementById( id );
const formatar = ( n ) => n.toLocaleString( 'pt-BR' );
const hex = ( n ) => '#' + n.toString( 16 ).padStart( 6, '0' );
const maiuscula = ( s ) => s[ 0 ].toUpperCase() + s.slice( 1 );

const INSTRUCAO = {
	palete: 'Aponte a câmera para o chão ou a mesa e toque para fixar o palete.',
	colocar: 'Mire onde a caixa vai ficar e toque para posicionar. Troque a caixa pelos botões de cor.',
	mover: 'Mire a caixa que quer mover e toque nela.',
	movendo: 'Mire a nova posição e toque para confirmar. Gire ou cancele se precisar.',
	excluir: 'Mire a caixa que quer excluir e toque nela.'
};

const TITULO_DADOS = {
	palete: 'Caixa atual',
	colocar: 'Caixa atual',
	mover: 'Caixa na mira',
	movendo: 'Caixa em movimento',
	excluir: 'Caixa na mira'
};

const botoes = {};

for ( const nome of [ 'vermelha', 'verde', 'azul', 'girar', 'mover', 'excluir', 'cancelar', 'reiniciar', 'sair' ] ) {

	botoes[ nome ] = $( 'b-' + nome );

}

// botões que funcionam em cada modo
const ATIVOS = {
	palete: [ 'sair' ],
	colocar: [ 'vermelha', 'verde', 'azul', 'girar', 'mover', 'excluir', 'reiniciar', 'sair' ],
	mover: [ 'cancelar', 'reiniciar', 'sair' ],
	movendo: [ 'girar', 'cancelar', 'reiniciar', 'sair' ],
	excluir: [ 'cancelar', 'reiniciar', 'sair' ]
};

let ultimoToque = 0;
let temporizador = null;
let motivosAtuais = '';

function texto( elemento, valor ) {

	if ( elemento.textContent !== valor ) elemento.textContent = valor;

}

export function iniciar( acoes ) {

	const raiz = document.documentElement.style;

	for ( const cor in COR_CAIXA ) raiz.setProperty( '--' + cor, hex( COR_CAIXA[ cor ] ) );
	for ( const tipo in COR_BORDA ) raiz.setProperty( '--' + tipo, hex( COR_BORDA[ tipo ] ) );

	texto( $( 'faixa-vermelha' ), 'V > ' + formatar( X ) + ' cm³' );
	texto( $( 'faixa-verde' ), formatar( Y ) + ' a ' + formatar( X ) + ' cm³' );
	texto( $( 'faixa-azul' ), 'V < ' + formatar( Y ) + ' cm³' );

	// sem isso o toque num painel ou botão também dispararia o select e posicionaria uma caixa
	for ( const elemento of document.querySelectorAll( '#ar .painel, #ar button, #ar #confirma' ) ) {

		elemento.addEventListener( 'beforexrselect', ( e ) => {

			e.preventDefault();
			ultimoToque = performance.now();

		} );

	}

	$( 'ar' ).addEventListener( 'pointerdown', ( e ) => {

		if ( e.target !== $( 'ar' ) ) ultimoToque = performance.now();

	} );

	function ligar( botao, funcao ) {

		botao.addEventListener( 'click', () => {

			if ( botao.getAttribute( 'aria-disabled' ) !== 'true' ) funcao();

		} );

	}

	for ( const cor of [ 'vermelha', 'verde', 'azul' ] ) ligar( botoes[ cor ], () => acoes.gerar( cor ) );

	ligar( botoes.girar, acoes.girar );
	ligar( botoes.mover, acoes.mover );
	ligar( botoes.excluir, acoes.excluir );
	ligar( botoes.cancelar, acoes.cancelar );
	ligar( botoes.sair, acoes.sair );
	ligar( botoes.reiniciar, () => {

		$( 'confirma' ).hidden = false;

	} );

	$( 'b-confirma-nao' ).addEventListener( 'click', () => {

		$( 'confirma' ).hidden = true;

	} );

	$( 'b-confirma-sim' ).addEventListener( 'click', () => {

		$( 'confirma' ).hidden = true;
		acoes.reiniciar();

	} );

	$( 'b-legenda' ).addEventListener( 'click', () => {

		const aberta = $( 'legenda' ).hidden;
		$( 'legenda' ).hidden = ! aberta;
		$( 'b-legenda' ).setAttribute( 'aria-expanded', String( aberta ) );

	} );

}

// o select vem logo depois do toque; este tempo evita tratar o mesmo toque duas vezes
export function tocouNaInterface() {

	return performance.now() - ultimoToque < 350;

}

export function mostrarModo( modo, temCaixas ) {

	texto( $( 'instrucao-texto' ), INSTRUCAO[ modo ] );
	texto( $( 'dados-titulo' ), TITULO_DADOS[ modo ] );
	$( 'validacao' ).hidden = modo !== 'colocar' && modo !== 'movendo';

	for ( const nome in botoes ) {

		let ativo = ATIVOS[ modo ].includes( nome );
		if ( ( nome === 'mover' || nome === 'excluir' ) && ! temCaixas ) ativo = false;
		botoes[ nome ].setAttribute( 'aria-disabled', String( ! ativo ) );

	}

	botoes.mover.classList.toggle( 'ativo', modo === 'mover' || modo === 'movendo' );
	botoes.excluir.classList.toggle( 'ativo', modo === 'excluir' );

}

export function mostrarAviso( mensagem ) {

	const aviso = $( 'aviso' );
	aviso.textContent = mensagem;
	aviso.classList.add( 'visivel' );
	clearTimeout( temporizador );
	temporizador = setTimeout( () => aviso.classList.remove( 'visivel' ), 4000 );

}

export function mostrarCaixa( caixa ) {

	if ( ! caixa ) {

		texto( $( 'dados-cor' ), '-' );
		texto( $( 'dados-dimensoes' ), '-' );
		texto( $( 'dados-volume' ), '-' );
		$( 'dados-chip' ).style.background = 'transparent';
		return;

	}

	const [ l, a, p ] = dimensoesEmCm( caixa );
	texto( $( 'dados-cor' ), maiuscula( caixa.cor ) );
	texto( $( 'dados-dimensoes' ), l + ' x ' + a + ' x ' + p + ' cm' );
	texto( $( 'dados-volume' ), formatar( caixa.volume ) + ' cm³' );
	$( 'dados-chip' ).style.background = hex( COR_CAIXA[ caixa.cor ] );

}

export function mostrarTotal( quantidade, volume ) {

	texto( $( 'total-caixas' ), quantidade + ( quantidade === 1 ? ' caixa' : ' caixas' ) );
	texto( $( 'total-volume' ), formatar( volume ) + ' cm³' );

}

// valida: true, false ou null quando não há ponto mirado
export function mostrarValidacao( valida, motivos = [] ) {

	$( 'validacao' ).dataset.estado = valida === null ? 'neutro' : valida ? 'valida' : 'invalida';
	texto( $( 'validacao-titulo' ), valida === null ? 'Aponte para o palete' : valida ? 'Posição válida' : 'Posição inválida' );

	const chave = motivos.join( '|' );

	if ( chave === motivosAtuais ) return;

	motivosAtuais = chave;
	const lista = $( 'validacao-motivos' );
	lista.replaceChildren();

	for ( const motivo of motivos ) {

		const item = document.createElement( 'li' );
		item.textContent = motivo;
		lista.appendChild( item );

	}

}
