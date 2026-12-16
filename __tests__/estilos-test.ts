import { temaClaro, temaEscuro } from '../estilos';
import { contrasteEntre } from './contraste';

test('os tokens dos dois temas atendem o contraste mínimo', () => {
    [temaClaro, temaEscuro].forEach((tema) => {
        expect(contrasteEntre(tema.colors.texto, tema.colors.fundo)).toBeGreaterThanOrEqual(4.5);
        expect(contrasteEntre(tema.colors.texto, tema.colors.superficie)).toBeGreaterThanOrEqual(4.5);
        expect(contrasteEntre(tema.colors.textoSuave, tema.colors.superficie)).toBeGreaterThanOrEqual(4.5);
        expect(contrasteEntre(tema.colors.placeholder, tema.colors.superficie)).toBeGreaterThanOrEqual(4.5);
        expect(contrasteEntre(tema.colors.primariaTexto, tema.colors.primaria)).toBeGreaterThanOrEqual(4.5);
        expect(contrasteEntre(tema.colors.erroTexto, tema.colors.superficie)).toBeGreaterThanOrEqual(4.5);
        expect(contrasteEntre(tema.colors.avisoTexto, tema.colors.avisoFundo)).toBeGreaterThanOrEqual(4.5);
        expect(contrasteEntre(tema.colors.sucessoTexto, tema.colors.sucessoFundo)).toBeGreaterThanOrEqual(4.5);
        expect(contrasteEntre(tema.colors.primariaSuave, tema.colors.superficie)).toBeGreaterThanOrEqual(3);
        expect(contrasteEntre(tema.colors.borda, tema.colors.superficie)).toBeGreaterThanOrEqual(3);
        expect(contrasteEntre(tema.colors.bordaForte, tema.colors.superficie)).toBeGreaterThanOrEqual(3);
    });
});

test('os dois temas expõem as mesmas chaves e os nomes das variantes', () => {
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

test('os tokens dos dois temas seguem a tabela do design', () => {
    const esperados: Record<'claro' | 'escuro', Record<string, string>> = {
        claro: {
            fundo: '#f4f5f7',
            superficie: '#ffffff',
            superficieElevada: '#ffffff',
            texto: '#1f2933',
            textoSuave: '#52606d',
            textoFraco: '#6b7280',
            placeholder: '#6b7280',
            primaria: '#1565c0',
            primariaSuave: '#1e90ff',
            primariaTexto: '#ffffff',
            borda: '#767676',
            bordaForte: '#475569',
            erro: '#b91c1c',
            erroFundo: '#fde8e8',
            erroTexto: '#b91c1c',
            aviso: '#92400e',
            avisoFundo: '#fffbeb',
            avisoTexto: '#92400e',
            sucesso: '#166534',
            sucessoFundo: '#f0fdf4',
            sucessoTexto: '#166534',
            overlay: 'rgba(15, 23, 42, 0.45)',
            sombra: '#0f172a',
            google: '#DB4437',
            googleTexto: '#ffffff',
        },
        escuro: {
            fundo: '#121212',
            superficie: '#1e1e1e',
            superficieElevada: '#2a2a2a',
            texto: '#f5f5f5',
            textoSuave: '#cbd5e1',
            textoFraco: '#9ca3af',
            placeholder: '#9ca3af',
            primaria: '#90caf9',
            primariaSuave: '#64b5f6',
            primariaTexto: '#0b1f33',
            borda: '#64748b',
            bordaForte: '#94a3b8',
            erro: '#fca5a5',
            erroFundo: '#3b1212',
            erroTexto: '#fca5a5',
            aviso: '#fbbf24',
            avisoFundo: '#2a1a00',
            avisoTexto: '#fbbf24',
            sucesso: '#86efac',
            sucessoFundo: '#052e16',
            sucessoTexto: '#86efac',
            overlay: 'rgba(0, 0, 0, 0.6)',
            sombra: '#000000',
            google: '#DB4437',
            googleTexto: '#ffffff',
        },
    };
    (['claro', 'escuro'] as const).forEach((chave) => {
        const tema = chave === 'claro' ? temaClaro : temaEscuro;
        Object.entries(esperados[chave]).forEach(([nome, valor]) => {
            expect(tema.colors[nome as keyof typeof tema.colors]).toBe(valor);
        });
    });
});
