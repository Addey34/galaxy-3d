import { afterEach, describe, expect, it, vi } from 'vitest';
import { xrTourBridge as bridge } from './xrTourBridge';

const view = { title: 'T', progress: '1 / 2', caption: 'c', canAdvance: true };

afterEach(() => {
  bridge.setPresenting(false);
  bridge.publish(null, null);
});

describe('xrTourBridge', () => {
  it('ne prend une demande de placement que pendant une session qui l écoute', () => {
    const got = vi.fn();
    expect(bridge.requestFocus('Mars')).toBe(false);
    bridge.setPresenting(true);
    expect(bridge.requestFocus('Mars')).toBe(false);
    bridge.onFocusRequest(got);
    expect(bridge.requestFocus('Mars')).toBe(true);
    expect(got).toHaveBeenCalledWith('Mars');
  });

  it('oublie l écouteur de placement à la fin de la session', () => {
    bridge.setPresenting(true);
    bridge.onFocusRequest(vi.fn());
    bridge.setPresenting(false);
    bridge.setPresenting(true);
    expect(bridge.requestFocus('Mars')).toBe(false);
  });

  it('n avance que si la visite attend un geste', () => {
    const next = vi.fn();
    bridge.publish({ ...view, canAdvance: false }, { next, close: vi.fn() });
    expect(bridge.next()).toBe(false);
    bridge.publish(view, { next, close: vi.fn() });
    expect(bridge.next()).toBe(true);
    expect(next).toHaveBeenCalledTimes(1);
  });

  it('ferme, puis n a plus de commande', () => {
    const close = vi.fn();
    bridge.publish(view, { next: vi.fn(), close });
    expect(bridge.close()).toBe(true);
    bridge.publish(null, null);
    expect(bridge.close()).toBe(false);
    expect(close).toHaveBeenCalledTimes(1);
  });

  it('rend la vue courante à un abonné tardif et le désabonne', () => {
    bridge.publish(view, { next: vi.fn(), close: vi.fn() });
    const seen: unknown[] = [];
    const off = bridge.subscribe((v) => seen.push(v));
    expect(seen).toEqual([view]);
    off();
    bridge.publish(null, null);
    expect(seen).toHaveLength(1);
  });
});
