import { readdirSync, readFileSync } from 'node:fs';

const arquivos = [
    'App.tsx',
    'CardFuncionario.tsx',
    'InputSenha.tsx',
    ...readdirSync('screens').filter((nome) => nome.endsWith('.tsx')).map((nome) => `screens/${nome}`),
];

const padroes = [
    /#[0-9a-fA-F]{3,8}/,
    /\b(white|black|gray|dodgerblue|red|gainsboro|indianred)\b/,
    /borderRadius:\s*\d+/,
    /fontSize:\s*\d+/,
    /borderWidth:\s*\d+/,
    /fontWeight:/,
    /placeholderTextColor:/,
    /sombra:/,
    /shadowOpacity:/,
    /shadowOffset:/,
    /shadowRadius:/,
    /elevation:/,
];

test('nenhum arquivo migrado tem cores, medidas ou valores fixos de tema', () => {
    arquivos.forEach((caminho) => {
        const conteudo = readFileSync(caminho, 'utf8');
        padroes.forEach((padrao) => {
            expect({ arquivo: caminho, padrao: padrao.source, encontrado: padrao.test(conteudo) }).toEqual({
                arquivo: caminho,
                padrao: padrao.source,
                encontrado: false,
            });
        });
    });
});
