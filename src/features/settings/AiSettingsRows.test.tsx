import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { setAiTransportForTests, type AiConfig, type AiTransport } from '../../lib/ai/client';
import { DEFAULT_SETTINGS, useSettings } from '../../stores/settings';
import { AiSettingsRows } from './AiSettingsRows';

function fake(opts: { hasKey?: boolean; models?: string[]; fail?: string } = {}) {
  const keys: { config: AiConfig; key: string }[] = [];
  let stored = opts.hasKey ?? false;
  const transport: AiTransport = {
    run: () => ({ done: Promise.resolve(), cancel: () => undefined }),
    models: async () => { if (opts.fail) throw opts.fail; return opts.models ?? []; },
    setKey: async (config, key) => { keys.push({ config, key }); stored = key !== ''; },
    hasKey: async () => stored,
    writingTools: async () => false,
  };
  setAiTransportForTests(transport);
  return keys;
}

describe('Settings ▸ AI', () => {
  beforeEach(() => useSettings.setState({ ...DEFAULT_SETTINGS }));
  afterEach(() => setAiTransportForTests(null));

  test('off by default, saying nothing is sent', () => {
    fake();
    render(<AiSettingsRows />);
    expect(screen.getByRole('combobox', { name: 'AI service' })).toHaveValue('none');
    expect(screen.getByText(/Nothing leaves this Mac/)).toBeInTheDocument();
    expect(screen.queryByLabelText('API key')).toBeNull();
  });

  test('choosing Anthropic picks its default model; the key goes to the Keychain, never to settings', async () => {
    const keys = fake();
    render(<AiSettingsRows />);
    fireEvent.change(screen.getByRole('combobox', { name: 'AI service' }), { target: { value: 'anthropic' } });
    expect(useSettings.getState()).toMatchObject({ aiProvider: 'anthropic', aiModel: 'claude-opus-5-5' });
    fireEvent.change(screen.getByLabelText('API key'), { target: { value: 'sk-ant-secret' } });
    await act(async () => { fireEvent.click(screen.getByRole('button', { name: 'Save Key' })); });
    expect(keys).toEqual([{ config: { provider: 'anthropic', baseUrl: '', model: 'claude-opus-5-5' }, key: 'sk-ant-secret' }]);
    expect(screen.getByLabelText('API key')).toHaveValue('');
    expect(screen.getByText('Saved in your Keychain')).toBeInTheDocument();
    expect(JSON.stringify(useSettings.getState())).not.toContain('sk-ant-secret');
  });

  test('Load Models lists the service’s models to choose from; errors are shown', async () => {
    fake({ hasKey: true, models: ['gpt-a', 'gpt-b'] });
    useSettings.setState({ aiProvider: 'openai' });
    render(<AiSettingsRows />);
    await act(async () => { fireEvent.click(screen.getByRole('button', { name: 'Load Models' })); });
    expect(screen.getByText('2 models')).toBeInTheDocument();
    const model = screen.getByRole('combobox', { name: 'Model' });
    fireEvent.change(model, { target: { value: 'gpt-b' } });
    fireEvent.blur(model);
    expect(useSettings.getState().aiModel).toBe('gpt-b');
  });

  test('a service on this Mac needs no key; a custom one needs an address', async () => {
    fake({ fail: 'Couldn’t reach the local AI app. Is it running?' });
    useSettings.setState({ aiProvider: 'ollama' });
    const { rerender } = render(<AiSettingsRows />);
    expect(screen.getByText(/No key needed/)).toBeInTheDocument();
    await act(async () => { fireEvent.click(screen.getByRole('button', { name: 'Load Models' })); });
    await waitFor(() => expect(screen.getByRole('alert')).toHaveTextContent('Is it running?'));
    act(() => useSettings.setState({ aiProvider: 'custom' }));
    rerender(<AiSettingsRows />);
    const url = screen.getByRole('textbox', { name: 'Service address' });
    fireEvent.change(url, { target: { value: 'http://evil.example/v1' } });
    fireEvent.blur(url);
    expect(useSettings.getState().aiBaseUrl).toBe('');
    expect(screen.getByRole('alert')).toHaveTextContent(/https/);
    fireEvent.change(url, { target: { value: 'https://llm.example.com/v1' } });
    fireEvent.blur(url);
    expect(useSettings.getState().aiBaseUrl).toBe('https://llm.example.com/v1');
  });
});
