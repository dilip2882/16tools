import { describe, expect, it } from 'vitest';
import {
  isBigInt,
  isBoolean,
  isFiniteNumber,
  isFunction,
  isNumber,
  isObject,
  isRecord,
  isString,
  isSymbol,
} from './guards';

class Box {}

describe('isString', () => {
  it('accepts only primitive strings', () => {
    expect(isString('text')).toBe(true);
    expect(isString('')).toBe(true);
    expect(isString(new String('text'))).toBe(false);
    expect(isString(1)).toBe(false);
    expect(isString(null)).toBe(false);
  });
});

describe('isNumber', () => {
  it('accepts numbers including NaN and infinities', () => {
    expect(isNumber(1)).toBe(true);
    expect(isNumber(Number.NaN)).toBe(true);
    expect(isNumber(Number.POSITIVE_INFINITY)).toBe(true);
    expect(isNumber('1')).toBe(false);
    expect(isNumber(null)).toBe(false);
  });
});

describe('isFiniteNumber', () => {
  it('accepts only finite numbers', () => {
    expect(isFiniteNumber(1.5)).toBe(true);
    expect(isFiniteNumber(Number.NaN)).toBe(false);
    expect(isFiniteNumber(Number.POSITIVE_INFINITY)).toBe(false);
    expect(isFiniteNumber('1')).toBe(false);
  });
});

describe('isBoolean', () => {
  it('accepts only booleans', () => {
    expect(isBoolean(true)).toBe(true);
    expect(isBoolean(false)).toBe(true);
    expect(isBoolean(0)).toBe(false);
    expect(isBoolean('true')).toBe(false);
  });
});

describe('isBigInt', () => {
  it('accepts only bigints', () => {
    expect(isBigInt(1n)).toBe(true);
    expect(isBigInt(1)).toBe(false);
    expect(isBigInt('1')).toBe(false);
  });
});

describe('isSymbol', () => {
  it('accepts only symbols', () => {
    expect(isSymbol(Symbol('x'))).toBe(true);
    expect(isSymbol('x')).toBe(false);
  });
});

describe('isFunction', () => {
  it('accepts functions and classes', () => {
    expect(isFunction(() => undefined)).toBe(true);
    expect(isFunction(Box)).toBe(true);
    expect(isFunction({})).toBe(false);
    expect(isFunction(null)).toBe(false);
  });
});

describe('isObject', () => {
  it('accepts non-null objects and arrays, never functions', () => {
    expect(isObject({})).toBe(true);
    expect(isObject([])).toBe(true);
    expect(isObject(new Box())).toBe(true);
    expect(isObject(null)).toBe(false);
    expect(isObject(() => undefined)).toBe(false);
    expect(isObject('text')).toBe(false);
  });
});

describe('isRecord', () => {
  it('accepts plain and class objects, but not arrays or null', () => {
    expect(isRecord({})).toBe(true);
    expect(isRecord(new Box())).toBe(true);
    expect(isRecord([])).toBe(false);
    expect(isRecord(null)).toBe(false);
    expect(isRecord(() => undefined)).toBe(false);
    expect(isRecord('text')).toBe(false);
  });
});
