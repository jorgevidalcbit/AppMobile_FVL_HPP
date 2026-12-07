/**
 * Texts of the open attentions on the home screen, in Spanish.
 *
 * @author Jorge Vidal Orozco
 * @version 1.0.0
 */

export const HOME_TEXTS = {
  openAttentions: 'Atenciones abiertas',
  continueAttention: 'Continuar',
  continueHint: (code: string): string => `Vuelve a la atención ${code}`,
  attentionCode: (code: string): string => `Atención ${code}`,
  openedAt: (value: string): string => `Inicio ${value}`,
} as const;
