type Cor = { r: number; g: number; b: number };

/** Converter um hex como #rrggbb em RGB. */
function rgbDaCor(cor: string): Cor {
    let valor = cor.replace('#', '');
    if (valor.length === 3) {
        valor = valor.split('').map((c) => c + c).join('');
    }
    return {
        r: parseInt(valor.slice(0, 2), 16),
        g: parseInt(valor.slice(2, 4), 16),
        b: parseInt(valor.slice(4, 6), 16),
    };
}

/** Luminância relativa de uma cor (fórmula WCAG). */
function luminancia(cor: string): number {
    const { r, g, b } = rgbDaCor(cor);
    const f = (c: number) => {
        const s = c / 255;
        return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
    };
    return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b);
}

/** Razão de contraste entre duas cores. */
export function contrasteEntre(cor1: string, cor2: string): number {
    const l1 = luminancia(cor1);
    const l2 = luminancia(cor2);
    const maior = Math.max(l1, l2);
    const menor = Math.min(l1, l2);
    return (maior + 0.05) / (menor + 0.05);
}
