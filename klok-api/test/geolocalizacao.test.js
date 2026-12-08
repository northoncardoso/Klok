import { test } from 'node:test';
import assert from 'node:assert/strict';

import {
    apurarPerimetro,
    distanciaEmMetros,
    lerCoordenada,
    RAIO_MAXIMO,
    RAIO_MINIMO,
    raioValido,
} from '../geolocalizacao.js';

const SAO_PAULO = { latitude: -23.5505, longitude: -46.6333 };
const RIO = { latitude: -22.9068, longitude: -43.1729 };

test('distância entre São Paulo e Rio fica próxima de 360 km', () => {
    const metros = distanciaEmMetros(SAO_PAULO, RIO);
    assert.ok(metros > 350000 && metros < 365000, `recebido ${metros}`);
});

test('distância de um ponto a ele mesmo é zero', () => {
    assert.equal(distanciaEmMetros(SAO_PAULO, SAO_PAULO), 0);
});

test('apuração na borda respeita a margem de precisão', () => {
    const local = { id: 1, ...SAO_PAULO, raioMetros: 150 };
    const deslocado = { latitude: -23.5505 + 0.0013, longitude: -46.6333, precisaoMetros: 20 };

    const resultado = apurarPerimetro([local], deslocado);

    assert.equal(resultado.dentroPerimetro, null, 'a borda deve ficar indeterminada');
    assert.equal(resultado.localId, 1);
    assert.ok(resultado.distanciaMetros > 100 && resultado.distanciaMetros < 200);
    assert.equal(resultado.precisaoMetros, 20);
});

test('apuração escolhe o local com resultado dentro', () => {
    const longe = { id: 1, latitude: -23.6, longitude: -46.7, raioMetros: 100 };
    const perto = { id: 2, ...SAO_PAULO, raioMetros: 150 };

    const resultado = apurarPerimetro([longe, perto], { ...SAO_PAULO, precisaoMetros: 5 });

    assert.equal(resultado.localId, 2);
    assert.equal(resultado.dentroPerimetro, 1);
    assert.equal(resultado.distanciaMetros, 0);
});

test('apuração prefere indeterminado a fora quando não há dentro', () => {
    const fora = { id: 1, latitude: -23.6, longitude: -46.7, raioMetros: 100 };
    const borda = { id: 2, ...SAO_PAULO, raioMetros: 150 };

    const resultado = apurarPerimetro([fora, borda], {
        latitude: -23.5505 + 0.0013,
        longitude: -46.6333,
        precisaoMetros: 20,
    });

    assert.equal(resultado.localId, 2);
    assert.equal(resultado.dentroPerimetro, null);
});

test('apuração devolve fora quando todos os locais ficam distantes', () => {
    const local = { id: 7, ...SAO_PAULO, raioMetros: 150 };

    const resultado = apurarPerimetro([local], { ...RIO, precisaoMetros: 5 });

    assert.equal(resultado.dentroPerimetro, 0);
    assert.equal(resultado.localId, 7);
    assert.ok(resultado.distanciaMetros > 350000);
});

test('precisão negativa não transforma batida distante em dentro', () => {
    const local = { id: 1, ...SAO_PAULO, raioMetros: 150 };

    const resultado = apurarPerimetro([local], {
        latitude: -23.5505 + 0.002,
        longitude: -46.6333,
        precisaoMetros: -500,
    });

    assert.equal(resultado.precisaoMetros, 0, 'precisão negativa vira zero');
    assert.equal(resultado.dentroPerimetro, 0, '222 metros de deslocamento com raio 150 fica fora sem margem');
});

test('apuração sem locais devolve nulo', () => {
    assert.equal(apurarPerimetro([], { ...SAO_PAULO, precisaoMetros: 5 }), null);
});

test('apuração com coordenada inválida devolve nulo', () => {
    const local = { id: 1, ...SAO_PAULO, raioMetros: 150 };
    assert.equal(apurarPerimetro([local], { latitude: null, longitude: -46.6 }), null);
    assert.equal(apurarPerimetro([local], { latitude: 120, longitude: -46.6 }), null);
    assert.equal(apurarPerimetro([local], null), null);
});

test('lerCoordenada aceita ausência total e normaliza a precisão', () => {
    assert.deepEqual(lerCoordenada({}), { coordenada: null });
    assert.deepEqual(lerCoordenada({ latitude: null, longitude: null }), { coordenada: null });

    const { coordenada } = lerCoordenada({ latitude: -23.5, longitude: -46.6 });
    assert.equal(coordenada.precisaoMetros, 0);

    const negativa = lerCoordenada({ latitude: -23.5, longitude: -46.6, precisaoMetros: -10 });
    assert.equal(negativa.coordenada.precisaoMetros, 0, 'precisão negativa vira zero');
});

test('lerCoordenada recusa coordenada incompleta, fora da faixa ou textual', () => {
    assert.ok(lerCoordenada({ latitude: -23.5 }).erro);
    assert.ok(lerCoordenada({ longitude: -46.6 }).erro);
    assert.ok(lerCoordenada({ latitude: 200, longitude: -46.6 }).erro);
    assert.ok(lerCoordenada({ latitude: -23.5, longitude: 200 }).erro);
    assert.ok(lerCoordenada({ latitude: 'abc', longitude: -46.6 }).erro);
    assert.ok(lerCoordenada({ latitude: -23.5, longitude: -46.6, precisaoMetros: 'x' }).erro);
});

test('faixa de raio vai de 100 a 150 metros', () => {
    assert.equal(RAIO_MINIMO, 100);
    assert.equal(RAIO_MAXIMO, 150);
});

test('um grau de latitude equivale a cerca de 111 km', () => {
    const metros = distanciaEmMetros({ latitude: 0, longitude: 0 }, { latitude: 1, longitude: 0 });
    assert.ok(metros > 111000 && metros < 111400, `recebido ${metros}`);
});

test('um grau de longitude no equador equivale a cerca de 111 km', () => {
    const metros = distanciaEmMetros({ latitude: 0, longitude: 0 }, { latitude: 0, longitude: 1 });
    assert.ok(metros > 111100 && metros < 111500, `recebido ${metros}`);
});

test('distância atravessa o antimeridiano sem dar a volta ao mundo', () => {
    const metros = distanciaEmMetros(
        { latitude: 0, longitude: 179.9 },
        { latitude: 0, longitude: -179.9 }
    );
    assert.ok(metros > 22000 && metros < 22500, `recebido ${metros}`);
});

test('lerCoordenada aceita os limites exatos de latitude e longitude', () => {
    for (const [latitude, longitude] of [
        [90, 180],
        [-90, -180],
        [0, 0],
    ]) {
        const { coordenada } = lerCoordenada({ latitude, longitude });
        assert.deepEqual(coordenada, { latitude, longitude, precisaoMetros: 0 });
    }
});

test('lerCoordenada recusa número textual e valor infinito', () => {
    assert.ok(lerCoordenada({ latitude: '-23.5', longitude: -46.6 }).erro);
    assert.ok(lerCoordenada({ latitude: -23.5, longitude: '-46.6' }).erro);
    assert.ok(lerCoordenada({ latitude: Infinity, longitude: -46.6 }).erro);
    assert.ok(lerCoordenada({ latitude: NaN, longitude: -46.6 }).erro);
});

test('lerCoordenada converte precisão textual numérica', () => {
    const { coordenada } = lerCoordenada({ latitude: -23.5, longitude: -46.6, precisaoMetros: '50' });
    assert.equal(coordenada.precisaoMetros, 50);
    assert.ok(lerCoordenada({ latitude: -23.5, longitude: -46.6, precisaoMetros: Infinity }).erro);
});

test('raioValido aceita as bordas e recusa fora delas', () => {
    assert.equal(raioValido(100), true);
    assert.equal(raioValido(150), true);
    assert.equal(raioValido(99.9), false);
    assert.equal(raioValido(150.1), false);
    assert.equal(raioValido('120'), true);
    assert.equal(raioValido('x'), false);
});

const LOCAL_DO_TESTE = { id: 1, latitude: -23.5505, longitude: -46.6333, raioMetros: 150 };

test('um milímetro dentro da borda conta como dentro', () => {
    const coordenada = { latitude: -23.5505 + 0.0009, longitude: -46.6333 };
    const distancia = distanciaEmMetros(coordenada, LOCAL_DO_TESTE);
    const resultado = apurarPerimetro([LOCAL_DO_TESTE], {
        ...coordenada,
        precisaoMetros: LOCAL_DO_TESTE.raioMetros - distancia - 0.001,
    });

    assert.ok(distancia < LOCAL_DO_TESTE.raioMetros, 'a coordenada precisa começar dentro');
    assert.equal(resultado.dentroPerimetro, 1);
});

test('um milímetro além da borda conta como fora', () => {
    const coordenada = { latitude: -23.5505 + 0.0018, longitude: -46.6333 };
    const distancia = distanciaEmMetros(coordenada, LOCAL_DO_TESTE);
    const resultado = apurarPerimetro([LOCAL_DO_TESTE], {
        ...coordenada,
        precisaoMetros: distancia - LOCAL_DO_TESTE.raioMetros - 0.001,
    });

    assert.ok(distancia > LOCAL_DO_TESTE.raioMetros, 'a coordenada precisa começar fora');
    assert.equal(resultado.dentroPerimetro, 0);
});

test('precisão que cruza a borda deixa o resultado indeterminado', () => {
    const coordenada = { latitude: -23.5505 + 0.0018, longitude: -46.6333 };
    const distancia = distanciaEmMetros(coordenada, LOCAL_DO_TESTE);
    const resultado = apurarPerimetro([LOCAL_DO_TESTE], {
        ...coordenada,
        precisaoMetros: distancia - LOCAL_DO_TESTE.raioMetros + 0.001,
    });

    assert.ok(distancia > LOCAL_DO_TESTE.raioMetros, 'a coordenada precisa começar fora');
    assert.equal(resultado.dentroPerimetro, null);
});

test('entre dois locais dentro vence o mais próximo', () => {
    const perto = { id: 1, latitude: -23.5505, longitude: -46.6333, raioMetros: 150 };
    const umPoucoLonge = { id: 2, latitude: -23.5512, longitude: -46.6333, raioMetros: 150 };
    const resultado = apurarPerimetro([umPoucoLonge, perto], {
        ...perto,
        precisaoMetros: 5,
    });

    assert.equal(resultado.localId, 1);
    assert.equal(resultado.dentroPerimetro, 1);
});

test('entre dois locais fora vence o mais próximo', () => {
    const longe = { id: 1, latitude: -23.6, longitude: -46.7, raioMetros: 150 };
    const perto = { id: 2, latitude: -23.56, longitude: -46.64, raioMetros: 150 };
    const resultado = apurarPerimetro([longe, perto], {
        latitude: -23.5505,
        longitude: -46.6333,
        precisaoMetros: 5,
    });

    assert.equal(resultado.localId, 2);
    assert.equal(resultado.dentroPerimetro, 0);
});

test('local com coordenada ou raio inválido é ignorado', () => {
    const quebrado = { id: 1, latitude: null, longitude: -46.6, raioMetros: 150 };
    const semRaio = { id: 2, latitude: -23.5, longitude: -46.6, raioMetros: 'x' };
    const valido = { id: 3, latitude: -23.5505, longitude: -46.6333, raioMetros: 150 };

    assert.equal(
        apurarPerimetro([quebrado, semRaio, valido], { ...valido, precisaoMetros: 5 }).localId,
        3
    );
    assert.equal(apurarPerimetro([quebrado, semRaio], { ...valido, precisaoMetros: 5 }), null);
});

test('precisão textual numérica é aceita na apuração', () => {
    const local = { id: 1, latitude: -23.5505, longitude: -46.6333, raioMetros: 150 };
    const resultado = apurarPerimetro([local], {
        latitude: -23.5505 + 0.0018,
        longitude: -46.6333,
        precisaoMetros: '100',
    });

    assert.equal(resultado.precisaoMetros, 100);
});
