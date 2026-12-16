import app from '../app.json';

test('o plugin de localização usa a permissão de primeiro plano', () => {
    const plugin = app.expo.plugins.find(
        (item) => Array.isArray(item) && item[0] === 'expo-location'
    ) as [string, Record<string, string>];

    expect(plugin[1].locationWhenInUsePermission).toBe(
        'O Klok usa sua localização apenas para confirmar a batida de ponto.'
    );
    expect(plugin[1].locationAlwaysAndWhenInUsePermission).toBeUndefined();
});

test('o plugin de propriedades de build permite trafego http no android', () => {
    const plugin = (app.expo.plugins as unknown as unknown[]).find(
        (item) => Array.isArray(item) && item[0] === 'expo-build-properties'
    );

    expect(plugin).toBeDefined();
    expect((plugin as unknown[])[1]).toEqual({
        android: { usesCleartextTraffic: true },
    });
});
