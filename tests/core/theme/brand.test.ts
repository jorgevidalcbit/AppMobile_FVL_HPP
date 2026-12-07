/**
 * Tests for the app identity: the brand is the HPP one and the Expo configuration reads it.
 *
 * @author Jorge Vidal Orozco
 * @version 1.0.0
 */

import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import type { ConfigContext } from 'expo/config';

import appConfig from '../../../app.config';
import { brand } from '../../../src/core/theme/brand';

const PREVIOUS_VALUES = ['Control Prenatal App', 'fvl-app', 'co.fvl.app'] as const;
const APP_ROOT = join(__dirname, '..', '..', '..');

describe('brand (identidad de HPP)', () => {
  it('uses the HPP name, title, slug and provisional bundle id', () => {
    expect(brand.appName).toBe('HPP');
    expect(brand.title).toBe('App HPP');
    expect(brand.slug).toBe('fvl-hpp');
    expect(brand.bundleId).toBe('co.fvl.hpp');
  });

  it('feeds the Expo configuration', () => {
    const config = appConfig({ config: {} } as ConfigContext);

    expect(config.name).toBe(brand.appName);
    expect(config.slug).toBe(brand.slug);
    expect(config.scheme).toBe(brand.bundleId);
    expect(config.ios?.bundleIdentifier).toBe(brand.bundleId);
    expect(config.android?.package).toBe(brand.bundleId);
  });

  it('keeps no identifier of the previous app in brand.ts or app.config.ts', () => {
    const sources = ['src/core/theme/brand.ts', 'app.config.ts'].map((file) =>
      readFileSync(join(APP_ROOT, file), 'utf8'),
    );

    for (const source of sources) {
      for (const previous of PREVIOUS_VALUES) {
        expect(source).not.toContain(previous);
      }
    }
  });
});
