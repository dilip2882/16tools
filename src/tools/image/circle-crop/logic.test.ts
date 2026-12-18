import { describe, expect, it } from 'vitest';
import { clampSquare, defaultSquare, planCircle } from './logic';
import { s } from './strings';

const opts = (over: Partial<Parameters<typeof planCircle>[2]> = {}) => ({
  size: 'source' as const,
  outline: 0,
  ...over,
});

describe('defaultSquare', () => {
  it('centres the largest square in landscape and portrait pictures', () => {
    expect(defaultSquare({ width: 400, height: 300 })).toEqual({
      x: 50,
      y: 0,
      width: 300,
      height: 300,
    });
    expect(defaultSquare({ width: 300, height: 500 })).toEqual({
      x: 0,
      y: 100,
      width: 300,
      height: 300,
    });
  });

  it('handles a one-pixel picture and odd dimensions', () => {
    expect(defaultSquare({ width: 1, height: 1 })).toEqual({ x: 0, y: 0, width: 1, height: 1 });
    expect(defaultSquare({ width: 401, height: 300 })).toEqual({
      x: 50,
      y: 0,
      width: 300,
      height: 300,
    });
  });
});

describe('clampSquare', () => {
  it('rounds to whole pixels and keeps the square shape', () => {
    expect(clampSquare({ x: 10.4, y: 20.6, width: 100.2, height: 99.8 }, { width: 400, height: 300 })).toEqual({
      x: 10,
      y: 21,
      width: 100,
      height: 100,
    });
  });

  it('moves a square that hangs over an edge back in', () => {
    expect(clampSquare({ x: 350, y: 0, width: 100, height: 100 }, { width: 400, height: 300 })).toEqual({
      x: 300,
      y: 0,
      width: 100,
      height: 100,
    });
    expect(clampSquare({ x: -30, y: -20, width: 100, height: 100 }, { width: 400, height: 300 })).toEqual({
      x: 0,
      y: 0,
      width: 100,
      height: 100,
    });
  });

  it('never shrinks below one pixel or grows past the shorter side', () => {
    expect(clampSquare({ x: 0, y: 0, width: 0, height: 0 }, { width: 400, height: 300 })).toEqual({
      x: 0,
      y: 0,
      width: 1,
      height: 1,
    });
    expect(clampSquare({ x: 0, y: 0, width: 9999, height: 9999 }, { width: 400, height: 300 })).toEqual({
      x: 0,
      y: 0,
      width: 300,
      height: 300,
    });
  });
});

describe('planCircle', () => {
  it('cuts the square at full resolution by default', () => {
    expect(planCircle({ width: 400, height: 300 }, { x: 50, y: 0, width: 300, height: 300 }, opts())).toEqual({
      sx: 50,
      sy: 0,
      side: 300,
      diameter: 300,
      ring: 0,
    });
  });

  it('cuts where the square sits, keeping it inside the picture', () => {
    expect(
      planCircle(
        { width: 400, height: 300 },
        { x: 120, y: 40, width: 120, height: 120 },
        opts(),
      ),
    ).toEqual({ sx: 120, sy: 40, side: 120, diameter: 120, ring: 0 });
    expect(
      planCircle(
        { width: 400, height: 300 },
        { x: 360, y: 250, width: 120, height: 120 },
        opts({ size: '256' }),
      ),
    ).toEqual({ sx: 280, sy: 180, side: 120, diameter: 256, ring: 0 });
  });

  it('sizes the output to a chosen diameter, up or down', () => {
    const square = { x: 50, y: 0, width: 300, height: 300 };
    expect(planCircle({ width: 400, height: 300 }, square, opts({ size: '1024' })).diameter).toBe(1024);
    expect(planCircle({ width: 400, height: 300 }, square, opts({ size: '128' })).diameter).toBe(128);
  });

  it('sizes the ring as a share of the diameter', () => {
    const square = { x: 0, y: 0, width: 300, height: 300 };
    expect(planCircle({ width: 300, height: 300 }, square, opts({ size: '512', outline: 5 })).ring).toBe(25.6);
    expect(planCircle({ width: 300, height: 300 }, square, opts({ outline: 15 })).ring).toBe(45);
  });

  it('handles a one-pixel picture and a very thin strip', () => {
    expect(planCircle({ width: 1, height: 1 }, defaultSquare({ width: 1, height: 1 }), opts())).toMatchObject({
      diameter: 1,
      side: 1,
    });
    const strip = planCircle(
      { width: 10_000, height: 1 },
      { x: 0, y: 0, width: 5000, height: 5000 },
      opts(),
    );
    expect(strip.diameter).toBe(1);
    expect(strip.side).toBe(1);
  });

  it('refuses ring values outside the control range and empty pictures', () => {
    for (const over of [{ outline: -1 }, { outline: 16 }, { outline: Number.NaN }]) {
      expect(() =>
        planCircle({ width: 10, height: 10 }, defaultSquare({ width: 10, height: 10 }), opts(over)),
      ).toThrow(s.badNumber);
    }
    expect(() =>
      planCircle({ width: 0, height: 10 }, { x: 0, y: 0, width: 1, height: 1 }, opts()),
    ).toThrow(s.badNumber);
  });
});
