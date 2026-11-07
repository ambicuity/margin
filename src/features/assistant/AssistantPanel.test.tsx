import { act, fireEvent, render, screen } from '@testing-library/react';
import { history } from '@codemirror/commands';
import type { EditorView } from '@codemirror/view';
import { authorship, authorSpans } from '../../editor/extensions/authorship';
import { makeView } from '../../editor/testView';
import { setAiTransportForTests, type AiEvent, type AiTransport } from '../../lib/ai/client';
import { DEFAULT_SETTINGS, useSettings } from '../../stores/settings';
import { useView } from '../../stores/view';
import { setEditorHandle } from '../document/editorRef';
import { AssistantPanel } from './AssistantPanel';
import { openAssistantWith } from './assistantIntent';

interface Sent { system: string; prompt: string; model: string }

function fakeTransport(script: AiEvent[]) {
  const sent: Sent[] = [];
  const cancel = vi.fn();
  let emit: (e: AiEvent) => void = () => undefined;
  const transport: AiTransport = {
    run: (config, system, prompt, onEvent) => {
      sent.push({ system, prompt, model: config.model });
      emit = onEvent;
      queueMicrotask(() => script.forEach((e) => onEvent(e)));
      return { done: Promise.resolve(), cancel };
    },
    models: async () => [],
    setKey: async () => undefined,
    hasKey: async () => true,
    writingTools: async () => true,
    thinking: async () => null,
    checkKey: async () => true,
  };
  return { transport, sent, cancel, emit: (e: AiEvent) => emit(e) };
}

describe('AssistantPanel', () => {
  let view: EditorView;
  beforeEach(() => {
    view = makeView({ doc: 'Teh cat sat.', anchor: 0, head: 12, extensions: [history(), authorship(() => [])] });
    setEditorHandle({ view, focus: () => undefined, getSelection: () => '', placeCaret: () => undefined } as never);
    useSettings.setState({ ...DEFAULT_SETTINGS, aiProvider: 'anthropic' });
    useView.setState({ pop: 'assistant' });
  });
  afterEach(() => {
    setAiTransportForTests(null);
    setEditorHandle(null);
    useView.setState({ pop: null });
  });

  test('Proofread streams the answer; Replace puts it in, marked as AI', async () => {
    const fake = fakeTransport([{ kind: 'text', text: 'The cat ' }, { kind: 'text', text: 'sat.' }, { kind: 'done', refused: false, truncated: false }]);
    setAiTransportForTests(fake.transport);
    render(<AssistantPanel />);
    expect(screen.getByText('The selection · 3 words')).toBeInTheDocument();
    await act(async () => { fireEvent.click(screen.getByRole('button', { name: 'Proofread' })); });
    expect(fake.sent[0]!.prompt).toContain('<text>\nTeh cat sat.\n</text>');
    expect(fake.sent[0]!.model).toBe('claude-opus-5-5');
    expect(screen.getByLabelText('Answer')).toHaveTextContent('The cat sat.');
    fireEvent.click(screen.getByRole('button', { name: 'Replace' }));
    expect(view.state.doc.toString()).toBe('The cat sat.');
    expect(authorSpans(view.state)).toEqual([{ from: 0, to: 12, author: 'ai' }]);
    expect(useView.getState().pop).toBeNull();
  });

  test('counts words the way the status bar does (Markdown symbols are not words)', () => {
    view.dispatch({ changes: { from: 0, to: view.state.doc.length, insert: '## Title\n\n- one two' }, selection: { anchor: 0 } });
    render(<AssistantPanel />);
    expect(screen.getByText('The whole document · 3 words')).toBeInTheDocument();
  });

  test('while the model thinks the panel says so; the footer names the thinking level', async () => {
    useSettings.setState({ aiProvider: 'ollamacloud', aiModel: 'kimi-k3', aiThinking: 'high' });
    const fake = fakeTransport([{ kind: 'thinking' }]);
    setAiTransportForTests(fake.transport);
    render(<AssistantPanel />);
    expect(screen.getByText(/Ollama Cloud · kimi-k3 · thinking: High/)).toBeInTheDocument();
    await act(async () => { fireEvent.click(screen.getByRole('button', { name: 'Proofread' })); });
    expect(screen.getByLabelText('Answer')).toHaveTextContent('Thinking…');
    act(() => fake.emit({ kind: 'text', text: 'Done.' }));
    expect(screen.getByLabelText('Answer')).toHaveTextContent('Done.');
  });

  test('an empty document: nothing to work on, so the actions are off', () => {
    view.dispatch({ changes: { from: 0, to: view.state.doc.length, insert: '  \n' }, selection: { anchor: 0 } });
    render(<AssistantPanel />);
    expect(screen.getByRole('button', { name: 'Proofread' })).toBeDisabled();
    expect(screen.getByText('There’s nothing here yet. Write something, or select some text, first.')).toBeInTheDocument();
  });

  test('a model that answers with nothing (only thinking) says so', async () => {
    const fake = fakeTransport([{ kind: 'thinking' }, { kind: 'done', refused: false, truncated: false }]);
    setAiTransportForTests(fake.transport);
    render(<AssistantPanel />);
    await act(async () => { fireEvent.click(screen.getByRole('button', { name: 'Shorten' })); });
    expect(screen.getByRole('status')).toHaveTextContent('The model didn’t write anything.');
    expect(screen.queryByRole('button', { name: 'Replace' })).toBeNull();
  });

  test('an answer that changes a link or tag is flagged before it replaces anything', async () => {
    view.dispatch({ changes: { from: 0, to: view.state.doc.length, insert: 'See [[Earth]] and #draft.' }, selection: { anchor: 0, head: 25 } });
    const fake = fakeTransport([{ kind: 'text', text: 'Voir [[Terre]] et #brouillon.' }, { kind: 'done', refused: false, truncated: false }]);
    setAiTransportForTests(fake.transport);
    render(<AssistantPanel />);
    await act(async () => { fireEvent.change(screen.getByRole('combobox', { name: 'Translate' }), { target: { value: 'Français' } }); });
    expect(screen.getByRole('status')).toHaveTextContent('Check before replacing: this answer changes [[Earth]], #draft');
    expect(screen.getByRole('button', { name: 'Replace' })).toBeEnabled();
  });

  test('a cut-short answer can be inserted or copied but never replaces the text', async () => {
    const fake = fakeTransport([{ kind: 'text', text: 'The cat' }, { kind: 'done', refused: false, truncated: true }]);
    setAiTransportForTests(fake.transport);
    render(<AssistantPanel />);
    await act(async () => { fireEvent.click(screen.getByRole('button', { name: 'Proofread' })); });
    expect(screen.getByRole('status')).toHaveTextContent('The answer was cut short.');
    expect(screen.queryByRole('button', { name: 'Replace' })).toBeNull();
    expect(screen.getByRole('button', { name: 'Insert After' })).toBeInTheDocument();
  });

  test('a stopped answer can’t replace the text either', async () => {
    const fake = fakeTransport([{ kind: 'text', text: 'Partial' }]);
    setAiTransportForTests(fake.transport);
    render(<AssistantPanel />);
    await act(async () => { fireEvent.click(screen.getByRole('button', { name: 'Proofread' })); });
    fireEvent.click(screen.getByRole('button', { name: 'Stop' }));
    expect(screen.queryByRole('button', { name: 'Replace' })).toBeNull();
    expect(screen.getByRole('button', { name: 'Copy' })).toBeInTheDocument();
  });

  test('without the desktop app the assistant explains instead of getting stuck', async () => {
    setAiTransportForTests({
      run: (_c, _s, _p, onEvent) => { onEvent({ kind: 'error', message: 'The assistant works in the Margin app' }); return { done: Promise.resolve(), cancel: () => undefined }; },
      models: async () => [], setKey: async () => undefined, hasKey: async () => false, writingTools: async () => false,
      thinking: async () => null, checkKey: async () => false,
    });
    render(<AssistantPanel />);
    await act(async () => { fireEvent.click(screen.getByRole('button', { name: 'Proofread' })); });
    expect(screen.getByRole('status')).toHaveTextContent('The assistant works in the Margin app');
    expect(screen.queryByRole('button', { name: 'Stop' })).toBeNull();
  });

  test('Ask sends the writer’s own instruction', async () => {
    const fake = fakeTransport([{ kind: 'done', refused: false, truncated: false }]);
    setAiTransportForTests(fake.transport);
    render(<AssistantPanel />);
    const ask = screen.getByRole('textbox', { name: 'Ask about this text' });
    fireEvent.change(ask, { target: { value: 'Make it rhyme' } });
    await act(async () => { fireEvent.keyDown(ask, { key: 'Enter' }); });
    expect(fake.sent[0]!.prompt).toMatch(/^Make it rhyme/);
  });

  test('a refusal and an error are shown, and nothing changes', async () => {
    const fake = fakeTransport([{ kind: 'done', refused: true, truncated: false }]);
    setAiTransportForTests(fake.transport);
    render(<AssistantPanel />);
    await act(async () => { fireEvent.click(screen.getByRole('button', { name: 'Shorten' })); });
    expect(screen.getByRole('status')).toHaveTextContent('The model declined this request.');
    expect(screen.queryByRole('button', { name: 'Replace' })).toBeNull();
    act(() => fake.emit({ kind: 'error', message: 'nope' }));
    expect(view.state.doc.toString()).toBe('Teh cat sat.');
  });

  test('Stop cancels a running answer; closing cancels too', async () => {
    const fake = fakeTransport([{ kind: 'text', text: 'Partial' }]);
    setAiTransportForTests(fake.transport);
    render(<AssistantPanel />);
    await act(async () => { fireEvent.click(screen.getByRole('button', { name: 'Simplify' })); });
    fireEvent.click(screen.getByRole('button', { name: 'Stop' }));
    expect(fake.cancel).toHaveBeenCalledTimes(1);
    await act(async () => { fireEvent.click(screen.getByRole('button', { name: 'Simplify' })); });
    fireEvent.keyDown(screen.getByRole('dialog', { name: 'Assistant' }), { key: 'Escape' });
    expect(fake.cancel).toHaveBeenCalledTimes(2);
    expect(useView.getState().pop).toBeNull();
  });

  test('without a service: points to Settings ▸ AI and offers what runs on this Mac', () => {
    useSettings.setState({ aiProvider: 'none' });
    render(<AssistantPanel />);
    expect(screen.getByRole('button', { name: 'Settings ▸ AI' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Writing Tools' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Listen' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Proofread' })).toBeNull();
  });

  test('opened from the right-click AI menu, it starts the chosen action on the selection', async () => {
    const fake = fakeTransport([{ kind: 'text', text: 'The cat sat down.' }, { kind: 'done', refused: false, truncated: false }]);
    setAiTransportForTests(fake.transport);
    useView.setState({ pop: null });
    openAssistantWith({ id: 'paraphrase' });
    expect(useView.getState().pop).toBe('assistant');
    await act(async () => { render(<AssistantPanel />); });
    expect(fake.sent).toHaveLength(1);
    expect(fake.sent[0]!.prompt).toMatch(/^Paraphrase/);
    expect(fake.sent[0]!.prompt).toContain('<text>\nTeh cat sat.\n</text>');
    expect(screen.getByLabelText('Answer')).toHaveTextContent('The cat sat down.');
    expect(screen.getByRole('button', { name: 'Replace' })).toBeInTheDocument();
  });

  test('the action waits for an AI service: without one nothing is sent', async () => {
    const fake = fakeTransport([]);
    setAiTransportForTests(fake.transport);
    useSettings.setState({ aiProvider: 'none' });
    useView.setState({ pop: null });
    openAssistantWith({ id: 'rewrite' });
    await act(async () => { render(<AssistantPanel />); });
    expect(fake.sent).toHaveLength(0);
  });
});

