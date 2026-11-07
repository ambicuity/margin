import { describe, expect, it } from 'vitest';
import { pickModel, pickThinking } from './aiModelChoice';

describe('choosing a model automatically', () => {
  it('keeps the writer’s model when the service still offers it', () => {
    expect(pickModel('ollamacloud', ['kimi-k3', 'glm-5.3'], 'glm-5.3')).toBe('glm-5.3');
  });

  it('otherwise the service’s recommended model, else the newest (the list comes newest first)', () => {
    expect(pickModel('anthropic', ['claude-fable-5-1', 'claude-opus-5-5'], '')).toBe('claude-opus-5-5');
    expect(pickModel('ollamacloud', ['beam', 'kimi-k3'], 'gone-model')).toBe('beam');
    expect(pickModel('openai', [], 'typed-by-hand')).toBe('typed-by-hand');
  });
});

describe('choosing a thinking level automatically', () => {
  const levels = { values: ['off', 'low', 'high', 'max'], default: 'max' };

  it('keeps the writer’s level when the model supports it, else the nearest one (the lighter on a tie)', () => {
    expect(pickThinking(levels, 'low')).toBe('low');
    expect(pickThinking(levels, 'medium')).toBe('low');
    expect(pickThinking(levels, 'xhigh')).toBe('high');
    expect(pickThinking({ values: ['low', 'high'], default: 'high' }, 'max')).toBe('high');
  });

  it('no choice yet, or a choice that doesn’t apply (on/off where effort is asked), takes the model’s default', () => {
    expect(pickThinking(levels, '')).toBe('max');
    expect(pickThinking(levels, 'on')).toBe('max');
    expect(pickThinking({ values: ['low', 'medium', 'high'], default: 'medium' }, 'off')).toBe('medium');
    expect(pickThinking({ values: ['off', 'on'], default: 'on' }, 'low')).toBe('on');
  });

  it('a model that doesn’t report levels thinks as it chooses', () => {
    expect(pickThinking(null, 'high')).toBe('');
  });
});
