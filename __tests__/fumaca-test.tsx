import { render, screen } from '@testing-library/react-native';
import { Text } from 'react-native';

test('a suíte renderiza um componente nativo', async () => {
    await render(<Text>Klok</Text>);
    expect(screen.getByText('Klok')).toBeTruthy();
});
