import estilos, { COR_PLACEHOLDER } from '../estilos';

test('campos de texto definem cor legível sobre o fundo branco', () => {
    expect(estilos.input.color).toBe('#222222');
    expect(estilos.inputBusca.color).toBe('#222222');
});

test('o cinza fraco do placeholder é único e legível', () => {
    expect(COR_PLACEHOLDER).toBe('#9e9e9e');
});
