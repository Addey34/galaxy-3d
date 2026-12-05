import { afterEach, describe, expect, it, vi } from 'vitest';
import { xrTourBridge as bridge } from './xrTourBridge';

const view = { title: 'T', progress: '1 / 2', caption: 'c', canAdvance: true };

afterEach(() => {
  bridge.setPresenting(false);
  bridge.publish(null, null);
});

describe('xrTourBridge', () => {
  it('ne prend une demande de placement que pendant une session qui l écoute', () => {
    const got = vi.fn(() => true);
    expect(bridge.requestFocus('Mars')).toBe(false);
    bridge.setPresenting(true);
    expect(bridge.requestFocus('Mars')).toBe(false);
    bridge.onFocusRequest(got);
    expect(bridge.requestFocus('Mars')).toBe(true);
    expect(got).toHaveBeenCalledWith({
      body: 'Mars',
      radii: undefined,
      epoch: bridge.epoch(),
    });
  });

  it('oublie l écouteur de placement à la fin de la session', () => {
    bridge.setPresenting(true);
    bridge.onFocusRequest(vi.fn(() => true));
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

  it('la distance en rayons voyage avec la demande', () => {
    const got = vi.fn((_r: unknown) => true);
    bridge.setPresenting(true);
    bridge.onFocusRequest(got);
    bridge.requestFocus('Mars', 4);
    expect(got.mock.calls[0]![0]).toMatchObject({ body: 'Mars', radii: 4 });
  });

  it("une visite close ou remplacée change d'identité, pas une simple mise à jour", () => {
    const cmds = { next: vi.fn(), close: vi.fn() };
    bridge.publish(view, cmds);
    const e0 = bridge.epoch();
    bridge.publish({ ...view, caption: 'autre légende, même visite' }, cmds);
    expect(bridge.epoch()).toBe(e0);
    bridge.publish({ ...view, title: 'Une autre visite' }, cmds);
    expect(bridge.epoch()).toBe(e0 + 1);
    bridge.publish(null, null);
    expect(bridge.epoch()).toBe(e0 + 2);
  });

  it('un saut en attente est dit, et la fin de session le lève', () => {
    bridge.setPresenting(true);
    bridge.setSettling(true);
    expect(bridge.isSettling()).toBe(true);
    bridge.setPresenting(false);
    expect(bridge.isSettling()).toBe(false);
  });

  it('compte ses abonnés', () => {
    const base = bridge.listenerCount();
    const off = bridge.subscribe(() => undefined);
    expect(bridge.listenerCount()).toBe(base + 1);
    off();
    expect(bridge.listenerCount()).toBe(base);
  });

  it('une session qui ne trouve pas le corps le dit : la demande est refusée', () => {
    bridge.setPresenting(true);
    bridge.onFocusRequest(() => false);
    expect(bridge.requestFocus('sonde', undefined)).toBe(false);
  });
});
