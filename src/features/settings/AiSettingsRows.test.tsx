import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { setAiTransportForTests, type AiConfig, type AiTransport } from '../../lib/ai/client';
import { DEFAULT_SETTINGS, useSettings } from '../../stores/settings';
import { AiSettingsRows } from './AiSettingsRows';

function fake(opts: { hasKey?: boolean; models?: string[]; fail?: string; levels?: Record<string, { values: string[]; default: string } | null>; keyCheck?: string } = {}) {
  const keys: { config: AiConfig; key: string }[] = [];
  let stored = opts.hasKey ?? false;
  const transport: AiTransport = {
    run: () => ({ done: Promise.resolve(), cancel: () => undefined }),
    models: async () => { if (opts.fail) throw opts.fail; return opts.models ?? []; },
    setKey: async (config, key) => { keys.push({ config, key }); stored = key !== ''; },
    hasKey: async () => stored,
    writingTools: async () => false,
    thinking: async (config) => opts.levels?.[config.model] ?? null,
    checkKey: async () => { if (opts.keyCheck) throw opts.keyCheck; return true; },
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
    expect(keys).toEqual([{ config: { provider: 'anthropic', baseUrl: '', model: 'claude-opus-5-5', thinking: '' }, key: 'sk-ant-secret' }]);
    expect(screen.getByLabelText('API key')).toHaveValue('');
    expect(await screen.findByText('Saved in your Keychain · Anthropic (Claude) accepted it')).toBeInTheDocument();
    expect(JSON.stringify(useSettings.getState())).not.toContain('sk-ant-secret');
  });

  test('with a key saved, the service’s models load by themselves and a default is chosen', async () => {
    fake({ hasKey: true, models: ['gpt-new', 'gpt-old'] });
    useSettings.setState({ aiProvider: 'openai', aiModel: '' });
    render(<AiSettingsRows />);
    await waitFor(() => expect(screen.getByText('2 models')).toBeInTheDocument());
    expect(useSettings.getState().aiModel).toBe('gpt-new');
    const model = screen.getByRole('combobox', { name: 'Model' });
    expect(model).toHaveValue('gpt-new');
    fireEvent.change(model, { target: { value: 'gpt-old' } });
    expect(useSettings.getState().aiModel).toBe('gpt-old');
  });

  test('thinking: the model’s own levels, its default preselected, the choice saved', async () => {
    fake({ hasKey: true, models: ['kimi-k3', 'clef:27b'], levels: { 'kimi-k3': { values: ['off', 'low', 'high', 'max'], default: 'max' }, 'clef:27b': null } });
    useSettings.setState({ aiProvider: 'ollamacloud', aiModel: '', aiThinking: '' });
    render(<AiSettingsRows />);
    const thinking = await screen.findByRole('radiogroup', { name: 'Thinking' });
    expect([...thinking.querySelectorAll('[role="radio"]')].map((r) => r.textContent)).toEqual(['Off', 'Low', 'High', 'Max']);
    await waitFor(() => expect(useSettings.getState().aiThinking).toBe('max'));
    fireEvent.click(screen.getByRole('radio', { name: 'Low' }));
    expect(useSettings.getState().aiThinking).toBe('low');
    // A model that doesn't report levels thinks as it chooses: no row.
    fireEvent.change(screen.getByRole('combobox', { name: 'Model' }), { target: { value: 'clef:27b' } });
    await waitFor(() => expect(screen.queryByRole('radiogroup', { name: 'Thinking' })).toBeNull());
    expect(useSettings.getState().aiThinking).toBe('');
  });

  test('your thinking choice survives switching models: kept where offered, the nearest level where not', async () => {
    fake({ hasKey: true, models: ['kimi-k3', 'clef:27b', 'gpt-oss:120b'], levels: {
      'kimi-k3': { values: ['off', 'low', 'high', 'max'], default: 'max' },
      'clef:27b': null,
      'gpt-oss:120b': { values: ['low', 'medium', 'high'], default: 'medium' },
    } });
    useSettings.setState({ aiProvider: 'ollamacloud', aiModel: 'kimi-k3', aiThinking: '', aiThinkingChoice: '' });
    render(<AiSettingsRows />);
    await screen.findByRole('radiogroup', { name: 'Thinking' });
    fireEvent.click(screen.getByRole('radio', { name: 'Low' }));
    const model = screen.getByRole('combobox', { name: 'Model' });
    // A model without levels thinks as it chooses…
    fireEvent.change(model, { target: { value: 'clef:27b' } });
    await waitFor(() => expect(useSettings.getState().aiThinking).toBe(''));
    // …and coming back restores Low, not the model's default (Max).
    fireEvent.change(model, { target: { value: 'kimi-k3' } });
    await waitFor(() => expect(useSettings.getState().aiThinking).toBe('low'));
    // Medium on gpt-oss; kimi has no Medium: the nearest lighter level, not Max.
    fireEvent.change(model, { target: { value: 'gpt-oss:120b' } });
    await screen.findByRole('radio', { name: 'Medium' });
    fireEvent.click(screen.getByRole('radio', { name: 'Medium' }));
    fireEvent.change(model, { target: { value: 'kimi-k3' } });
    await waitFor(() => expect(useSettings.getState().aiThinking).toBe('low'));
    fireEvent.change(model, { target: { value: 'gpt-oss:120b' } });
    await waitFor(() => expect(useSettings.getState().aiThinking).toBe('medium'));
  });

  test('a saved key is checked with the service and the answer shown', async () => {
    fake({ hasKey: false, models: ['m1'], keyCheck: 'The API key wasn’t accepted. Check it in Settings ▸ AI.' });
    useSettings.setState({ aiProvider: 'ollamacloud', aiModel: '' });
    render(<AiSettingsRows />);
    fireEvent.change(screen.getByLabelText('API key'), { target: { value: 'wrong.key' } });
    await act(async () => { fireEvent.click(screen.getByRole('button', { name: 'Save Key' })); });
    await waitFor(() => expect(screen.getByRole('alert')).toHaveTextContent('The API key wasn’t accepted'));
  });

  test('a good key is confirmed', async () => {
    fake({ hasKey: false, models: ['m1'] });
    useSettings.setState({ aiProvider: 'ollamacloud', aiModel: '' });
    render(<AiSettingsRows />);
    fireEvent.change(screen.getByLabelText('API key'), { target: { value: 'good.key' } });
    await act(async () => { fireEvent.click(screen.getByRole('button', { name: 'Save Key' })); });
    expect(await screen.findByText('Saved in your Keychain · Ollama Cloud accepted it')).toBeInTheDocument();
  });

  test('a model with a single thinking level has nothing to choose: no row', async () => {
    fake({ hasKey: true, models: ['minimax-m2.7'], levels: { 'minimax-m2.7': { values: ['on'], default: 'on' } } });
    useSettings.setState({ aiProvider: 'ollamacloud', aiModel: '', aiThinking: '' });
    render(<AiSettingsRows />);
    await waitFor(() => expect(useSettings.getState().aiThinking).toBe('on'));
    expect(screen.queryByRole('radiogroup', { name: 'Thinking' })).toBeNull();
  });

  test('switching service clears the previous service’s levels, key status and typed key', async () => {
    fake({ hasKey: true, models: ['kimi-k3'], levels: { 'kimi-k3': { values: ['off', 'max'], default: 'max' } } });
    useSettings.setState({ aiProvider: 'ollamacloud', aiModel: '', aiThinking: '' });
    render(<AiSettingsRows />);
    await screen.findByRole('radiogroup', { name: 'Thinking' });
    fireEvent.change(screen.getByLabelText('API key'), { target: { value: 'typed-but-not-saved' } });
    fake({ hasKey: false, models: [] });
    fireEvent.change(screen.getByRole('combobox', { name: 'AI service' }), { target: { value: 'openai' } });
    await waitFor(() => expect(screen.queryByRole('radiogroup', { name: 'Thinking' })).toBeNull());
    expect(screen.getByLabelText('API key')).toHaveValue('');
  });

  test('no key yet: nothing is fetched until one is saved', async () => {
    fake({ hasKey: false, models: ['m1'] });
    useSettings.setState({ aiProvider: 'ollamacloud', aiModel: '' });
    render(<AiSettingsRows />);
    expect(await screen.findByText('Add your API key to see this service’s models.')).toBeInTheDocument();
    fireEvent.change(screen.getByLabelText('API key'), { target: { value: 'abc.def' } });
    await act(async () => { fireEvent.click(screen.getByRole('button', { name: 'Save Key' })); });
    await waitFor(() => expect(useSettings.getState().aiModel).toBe('m1'));
  });

  test('a failing service says why', async () => {
    fake({ fail: 'Couldn’t reach the local AI app. Is it running?' });
    useSettings.setState({ aiProvider: 'ollama' });
    render(<AiSettingsRows />);
    await waitFor(() => expect(screen.getByRole('alert')).toHaveTextContent('Is it running?'));
  });

  test('a service on this Mac needs no key; a custom one needs an address', async () => {
    fake({ fail: 'Couldn’t reach the local AI app. Is it running?' });
    useSettings.setState({ aiProvider: 'ollama' });
    const { rerender } = render(<AiSettingsRows />);
    expect(screen.getByText(/No key needed/)).toBeInTheDocument();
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
