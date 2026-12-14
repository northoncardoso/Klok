import { render } from '@testing-library/react-native';
import { ThemeProvider } from '@shopify/restyle';
import { temaClaro, temaEscuro, Tela, Texto, Campo, Cartao, Botao, Linha } from '../estilos';

type No = {
    type: string;
    props: Record<string, any>;
    children?: any[];
};

/** Percorrer todos os nós do JSON do render, incluindo os filhos. */
function todasAsNoes(json: any, acumulador: No[] = []): No[] {
    if (!json || typeof json !== 'object') return acumulador;
    const no = json as No;
    acumulador.push(no);
    const filhos = Array.isArray(no.children) ? no.children : [];
    filhos.forEach((filho: any) => todasAsNoes(filho, acumulador));
    return acumulador;
}

/** Primeiro nó do tipo informado no JSON. */
function noDeTipo(json: any, tipo: string): No | undefined {
    return todasAsNoes(json).find((no) => no.type === tipo);
}

/** Extrair um objeto de estilo do nó, achatando arrays de estilos. */
function estiloDe(no: No): Record<string, any> {
    const style = no.props ? no.props.style : undefined;
    if (!style) return {};
    const valores = Array.isArray(style) ? style : [style];
    return valores.reduce((acumulador: Record<string, any>, item: any) => {
        if (Array.isArray(item)) {
            const interno = (item[0] || {}) as Record<string, any>;
            return { ...acumulador, ...interno };
        }
        if (item && typeof item === 'object') {
            return { ...acumulador, ...item };
        }
        return acumulador;
    }, {});
}

/** Renderizar dentro do ThemeProvider com o tema claro. */
async function renderizarComTema(elemento: any) {
    return render(<ThemeProvider theme={temaClaro}>{elemento}</ThemeProvider>);
}

test('Tela renderiza com fundo do tema', async () => {
    const resultado = await renderizarComTema(<Tela />);
    const json = resultado.toJSON();
    const view = noDeTipo(json, 'View');
    expect(view).toBeDefined();
    expect(estiloDe(view as No).backgroundColor).toBe(temaClaro.colors.fundo);
});

test('Texto com variante titulo tem fontSize 28, fontWeight bold e color do token texto', async () => {
    const resultado = await renderizarComTema(<Texto variant="titulo">Ola</Texto>);
    const json = resultado.toJSON();
    const text = noDeTipo(json, 'Text');
    expect(text).toBeDefined();
    const estilo = estiloDe(text as No);
    expect(estilo.fontSize).toBe(28);
    expect(estilo.fontWeight).toBe('bold');
    expect(estilo.color).toBe(temaClaro.colors.texto);
});

test('Campo com variante padrao tem placeholderTextColor do token placeholder e borderColor do token borda', async () => {
    const resultado = await renderizarComTema(<Campo variant="padrao" placeholder="Digite aqui" />);
    const json = resultado.toJSON();
    const input = noDeTipo(json, 'TextInput');
    expect(input).toBeDefined();
    expect(input?.props.placeholderTextColor).toBe(temaClaro.colors.placeholder);
    const estilo = estiloDe(input as No);
    expect(estilo.borderColor).toBe(temaClaro.colors.borda);
});

test('Cartao com variante elevado tem a sombra do tema', async () => {
    const resultado = await renderizarComTema(<Cartao variant="elevado" />);
    const json = resultado.toJSON();
    const view = noDeTipo(json, 'View');
    expect(view).toBeDefined();
    const estilo = estiloDe(view as No);
    expect(estilo.shadowColor).toBe(temaClaro.colors.sombra);
    expect(estilo.shadowOpacity).toBeDefined();
    expect(estilo.shadowRadius).toBeDefined();
    expect(estilo.elevation).toBeDefined();
});

test('Botao com variante primario tem backgroundColor primaria e color primariaTexto', async () => {
    const resultado = await renderizarComTema(<Botao variant="primario" />);
    const json = resultado.toJSON();
    const view = noDeTipo(json, 'View');
    expect(view).toBeDefined();
    const estilo = estiloDe(view as No);
    expect(estilo.backgroundColor).toBe(temaClaro.colors.primaria);
    expect(estilo.color).toBe(temaClaro.colors.primariaTexto);
});

test('os dois temas expõem as chaves e os nomes das variantes', () => {
    const chaves = ['colors', 'spacing', 'borderRadii', 'textVariants', 'cardVariants', 'buttonVariants', 'inputVariants'];
    chaves.forEach((chave) => {
        expect((temaClaro as any)[chave]).toBeDefined();
        expect((temaEscuro as any)[chave]).toBeDefined();
    });
    expect(Object.keys(temaClaro.textVariants)).toEqual(['titulo', 'subtitulo', 'corpo', 'legenda', 'rotulo', 'botao', 'link', 'relogio', 'erro']);
    expect(Object.keys(temaClaro.cardVariants)).toEqual(expect.arrayContaining(['padrao', 'elevado']));
    expect(Object.keys(temaClaro.buttonVariants)).toEqual(expect.arrayContaining(['primario', 'secundario', 'perigo', 'texto', 'google']));
    expect(Object.keys(temaClaro.inputVariants)).toEqual(expect.arrayContaining(['padrao', 'busca']));
});

test('Linha tem height 1 e backgroundColor borda', async () => {
    const resultado = await renderizarComTema(<Linha />);
    const json = resultado.toJSON();
    const view = noDeTipo(json, 'View');
    expect(view).toBeDefined();
    const estilo = estiloDe(view as No);
    expect(estilo.height).toBe(1);
    expect(estilo.backgroundColor).toBe(temaClaro.colors.borda);
});
