/**
 * Guards the official legal texts of the Fundación Valle del Lili: they must stay complete and
 * must never go back to the sample text or lose a clause by accident.
 *
 * @author Jorge Vidal
 * @version 1.0.0
 */

import { DATA_AUTHORIZATION_CONTENT } from '../../../../src/features/authentication/presentation/data-authorization-content';
import { PLATFORM_TERMS_CONTENT } from '../../../../src/features/authentication/presentation/platform-terms-content';
import { TERMS_CONTENT } from '../../../../src/features/authentication/presentation/terms-content';

const numbered = (text: string, count: number): number[] =>
  Array.from({ length: count }, (_value, index) => index + 1).filter((number) =>
    new RegExp(`^${number}\\. `, 'm').test(text),
  );

describe('official legal texts', () => {
  it.each([
    ['terms', TERMS_CONTENT.text],
    ['data authorization', DATA_AUTHORIZATION_CONTENT.text],
    ['platform terms', PLATFORM_TERMS_CONTENT.text],
  ])('%s carries no sample or placeholder marker', (_name, text) => {
    expect(text).not.toMatch(/SAMPLE|TO_REPLACE|PENDIENTE|lorem ipsum|\$\{/i);
    expect(text.trim().length).toBeGreaterThan(3000);
  });

  it('terms of the apps keep their official heading and the 15 clauses', () => {
    expect(TERMS_CONTENT.text).toMatch(/^TÉRMINOS Y CONDICIONES DE USO Y AVISO DE PRIVACIDAD\n/);
    expect(TERMS_CONTENT.text).toContain('Aplicaciones HPP, CPN y AP');
    expect(numbered(TERMS_CONTENT.text, 15)).toEqual(Array.from({ length: 15 }, (_v, i) => i + 1));
    ['Naturaleza de la herramienta', 'Trazabilidad y auditoría', 'Uso de inteligencia artificial']
      .map((title) => TERMS_CONTENT.text.includes(title))
      .forEach((present) => expect(present).toBe(true));
  });

  it('data authorization keeps the law references, the rights and the contact channel', () => {
    const { text } = DATA_AUTHORIZATION_CONTENT;
    expect(text).toContain('Ley 1581 de 2012');
    expect(text).toContain('Decreto 1074 de 2015');
    expect(text).toContain('Superintendencia de Industria y Comercio');
    expect(text).toContain('datospersonales@fvl.org.co');
    expect(text.match(/^- /gm)?.length).toBeGreaterThanOrEqual(40);
  });

  it('platform terms keep their 17 clauses', () => {
    expect(PLATFORM_TERMS_CONTENT.text).toMatch(/^TÉRMINOS Y CONDICIONES DE USO\n/);
    expect(numbered(PLATFORM_TERMS_CONTENT.text, 17)).toEqual(
      Array.from({ length: 17 }, (_v, i) => i + 1),
    );
  });

  it('keeps the consent labels the registration screen relies on', () => {
    expect(TERMS_CONTENT.checkboxLabel).toBe('He leído y acepto los términos y condiciones');
    expect(DATA_AUTHORIZATION_CONTENT.checkboxLabel).toBe(
      'He leído y autorizo el tratamiento de mis datos personales',
    );
  });
});
