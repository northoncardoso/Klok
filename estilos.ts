import React from 'react';
import { Animated, Pressable, ScrollView, TextInput } from 'react-native';
import { createBox, createText, createRestyleComponent, createTheme, createVariant, useTheme } from '@shopify/restyle';
import { Ionicons } from '@expo/vector-icons';
import type { VariantProps } from '@shopify/restyle';


// ---------------------------------------------------------------------------
// Design system: tokens, temas, variantes e componentes (Restyle)
// ---------------------------------------------------------------------------

const coresClaro = {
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
};

const coresEscuro = {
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
};

const estruturaTema = {
    spacing: { xs: 4, s: 8, m: 16, l: 24, xl: 32, xxl: 48 },
    borderRadii: { s: 4, m: 8, l: 12, xl: 16, circulo: 999 },
    textVariants: {
        titulo: { fontSize: 28, fontWeight: 'bold', color: 'texto' },
        subtitulo: { fontSize: 16, color: 'textoSuave' },
        corpo: { fontSize: 15, color: 'texto' },
        legenda: { fontSize: 13, color: 'textoFraco' },
        rotulo: { fontSize: 14, fontWeight: 'bold', color: 'texto' },
        botao: { fontSize: 16, fontWeight: 'bold', color: 'primariaTexto' },
        link: { fontSize: 14, color: 'primaria' },
        relogio: { fontSize: 56, fontWeight: 'bold', color: 'texto', fontVariant: 'tabular-nums' },
        erro: { fontSize: 13, color: 'erroTexto' },
    },
    cardVariants: {
        defaults: { backgroundColor: 'superficie', borderRadius: 'l', padding: 'm' },
        padrao: {},
        elevado: {
            shadowColor: 'sombra',
            shadowOpacity: 0.2,
            shadowOffset: { width: 0, height: 4 },
            shadowRadius: 4,
            elevation: 2,
        },
    },
    buttonVariants: {
        defaults: { borderRadius: 's', padding: 's' },
        primario: { backgroundColor: 'primaria', color: 'primariaTexto' },
        secundario: { backgroundColor: 'superficie', color: 'texto', borderColor: 'borda', borderWidth: 1 },
        perigo: { backgroundColor: 'erro', color: 'superficie' },
        texto: { color: 'primaria' },
        google: { backgroundColor: 'google', color: 'googleTexto' },
    },
    inputVariants: {
        defaults: { backgroundColor: 'superficie', borderColor: 'borda', borderWidth: 1, color: 'texto', padding: 's', borderRadius: 's' },
        padrao: {},
        busca: {},
    },
};

const criarTema = (cores: typeof coresClaro) => createTheme({ colors: cores, ...estruturaTema });

export type Tema = ReturnType<typeof criarTema>;
export const temaClaro: Tema = criarTema(coresClaro);
export const temaEscuro: Tema = criarTema(coresEscuro);

export const Box = createBox<Tema>();
export const Texto = createText<Tema>();

type PropsBox = React.ComponentProps<typeof Box>;

export const Tela: React.ComponentType<PropsBox> = (props: PropsBox) => (
    React.createElement(Box, { flex: 1, backgroundColor: 'fundo', ...props })
);

type PropsTelaRolavel = React.ComponentProps<typeof ScrollView>;

export const TelaRolavel: React.ComponentType<PropsTelaRolavel> = (props: PropsTelaRolavel) => {
    const theme = useTheme();
    const estilosContainer: any[] = [{ flex: 1 }];
    if (props.contentContainerStyle) {
        estilosContainer.push(props.contentContainerStyle);
    }
    return React.createElement(ScrollView, {
        ...props,
        style: [props.style, { backgroundColor: theme.colors.fundo }],
        contentContainerStyle: estilosContainer,
    });
};

export const Linha: React.ComponentType<PropsBox> = (props: PropsBox) => (
    React.createElement(Box, { height: 1, backgroundColor: 'borda', ...props })
);

type PropsIcone = Omit<React.ComponentProps<typeof Ionicons>, 'name' | 'size' | 'color'> & {
    nome: React.ComponentProps<typeof Ionicons>['name'];
    tamanho?: number;
    cor?: string;
};

export const Icone: React.ComponentType<PropsIcone> = (props: PropsIcone) => {
    const { nome, tamanho = 24, cor = 'primariaSuave', ...rest } = props;
    const theme = useTheme();
    const corResolvida = theme.colors[cor as keyof Tema['colors']] ?? theme.colors.primariaSuave;
    return React.createElement(Ionicons, {
        ...rest,
        name: nome,
        size: tamanho,
        color: corResolvida,
    });
};

type PropsBoxAnimado = Omit<React.ComponentProps<typeof Animated.View>, 'backgroundColor'> & {
    backgroundColor?: keyof Tema['colors'];
};

export const BoxAnimado: React.ComponentType<PropsBoxAnimado> = (props: PropsBoxAnimado) => {
    const theme = useTheme();
    const { backgroundColor = 'overlay', style, ...rest } = props;
    const cor = theme.colors[backgroundColor];
    return React.createElement(Animated.View, {
        ...rest,
        style: [{ backgroundColor: cor }, style],
    });
};

const Cartao = createRestyleComponent<
    VariantProps<Tema, 'cardVariants'> & React.ComponentProps<typeof Box>,
    Tema
>([createVariant({ themeKey: 'cardVariants' })], Box);

export { Cartao };

const CampoBase = createRestyleComponent<
    VariantProps<Tema, 'inputVariants'> & React.ComponentProps<typeof TextInput>,
    Tema
>([createVariant({ themeKey: 'inputVariants' })], TextInput);

export const Campo: React.ComponentType<any> = (props: any) => {
    const theme = useTheme();
    const { style, ...rest } = props;
    return React.createElement(CampoBase, {
        ...rest,
        placeholderTextColor: rest.placeholderTextColor ?? theme.colors.placeholder,
        style,
    });
};

const BotaoBase = createRestyleComponent<
    VariantProps<Tema, 'buttonVariants'> & React.ComponentProps<typeof Pressable>,
    Tema
>([createVariant({ themeKey: 'buttonVariants' })], Pressable);

export const Botao: React.ComponentType<any> = (props: any) => {
    const { disabled, style, ...rest } = props;
    return React.createElement(BotaoBase, {
        accessibilityRole: 'button',
        disabled,
        ...rest,
        style: [style, disabled ? { opacity: 0.5 } : null].filter(Boolean),
    });
};

export const BotaoIcone: React.ComponentType<any> = (props: any) => {
    const { nome, tamanho, cor, acessibilidade, style, ...rest } = props;
    const theme = useTheme();
    return React.createElement(
        Pressable,
        {
            ...rest,
            accessibilityLabel: acessibilidade,
            accessibilityRole: 'button',
            style: [{ width: 32, height: 32, borderRadius: 16, alignItems: 'center', justifyContent: 'center' }, style],
        },
        React.createElement(Icone, { nome, tamanho, cor: cor ?? 'primariaSuave' })
    );
};
