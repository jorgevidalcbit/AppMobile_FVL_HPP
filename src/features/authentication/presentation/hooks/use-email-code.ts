/**
 * Email code screen logic for sign in, registration and confirmation of an existing account:
 * verification, resend (with a local wait) and messages.
 *
 * @author Juan David Romero
 * @version 1.2.0
 */

import { router } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';

import { isAppError } from '../../../../core/errors/app-error';
import { errorMessage } from '../../../../core/errors/error-catalog';
import type { SignInOutcome } from '../../application/sign-in-with-email-code';
import {
  EMAIL_CODE_POLICY,
  isEmailCodeFormatValid,
  normalizeEmailCode,
} from '../../domain/email-code-policy';
import { MS_PER_SECOND, SECONDS_PER_MINUTE } from '../../domain/time-units';
import { getAuthServices } from '../../infrastructure/auth-services';
import { useAuthStore } from '../auth-store';
import { CAPTCHA_CHALLENGE } from '../email-sign-in-config';
import { accessOfflineId, toErrorMessage } from '../error-messages';

const VERIFY_MESSAGE = errorMessage('N-13');
const TOO_MANY_ATTEMPTS_MESSAGE = errorMessage('N-03');

const verifyErrorMessage = (
  cause: unknown,
  mode: EmailCodeMode,
  isInitialInstall: boolean,
): string =>
  mode === 'sign-in' && isAppError(cause) && cause.serverCode === 'RATE_LIMIT_EXCEDIDO'
    ? TOO_MANY_ATTEMPTS_MESSAGE
    : toErrorMessage(
        cause,
        VERIFY_MESSAGE,
        mode === 'sign-in' ? accessOfflineId(isInitialInstall) : 'EX-05',
      );
const RESEND_MESSAGE = errorMessage('N-14');

const RESENT_MESSAGE = errorMessage('N-21');
const REGISTERED_MESSAGE = errorMessage('EX-07');

const COUNTDOWN_SECONDS_DIGITS = 2;

const secondsUntil = (deadline: number): number =>
  Math.max(0, Math.ceil((deadline - Date.now()) / MS_PER_SECOND));

export const formatCountdown = (seconds: number): string =>
  `${Math.floor(seconds / SECONDS_PER_MINUTE)}:${String(seconds % SECONDS_PER_MINUTE).padStart(
    COUNTDOWN_SECONDS_DIGITS,
    '0',
  )}`;

// `register`: recién registrada, el código acaba de salir. `confirm`: cuenta ya creada que aún no
// confirma (código perdido o vencido): puede pedir uno nuevo sin esperar.
export type EmailCodeMode = 'sign-in' | 'register' | 'confirm';

export type EmailCodeController = {
  readonly code: string;
  readonly codeLength: number;
  readonly isNumeric: boolean;
  readonly canSubmit: boolean;
  readonly isSubmitting: boolean;
  readonly isResending: boolean;
  readonly resendInSeconds: number;
  readonly error: string | null;
  readonly notice: string | null;
  readonly setCode: (value: string) => void;
  readonly submit: () => void;
  readonly resend: () => void;
};

export const useEmailCode = (
  email: string,
  mode: EmailCodeMode = 'sign-in',
): EmailCodeController => {
  const policy = EMAIL_CODE_POLICY;
  const finishLogin = useAuthStore((state) => state.finishLogin);
  const isInitialInstall = useAuthStore((state) => state.user === null);
  const [code, setCodeValue] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(
    mode === 'register' ? REGISTERED_MESSAGE : null,
  );
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isResending, setIsResending] = useState(false);
  const [resendAt, setResendAt] = useState(
    () => Date.now() + (mode === 'confirm' ? 0 : policy.resendAfterMs),
  );
  const [resendInSeconds, setResendInSeconds] = useState(() => secondsUntil(resendAt));

  useEffect(() => {
    const timer = setInterval(() => {
      const left = secondsUntil(resendAt);
      setResendInSeconds(left);
      if (left === 0) {
        clearInterval(timer);
      }
    }, MS_PER_SECOND);
    return () => clearInterval(timer);
  }, [resendAt]);

  const canSubmit = !isSubmitting && isEmailCodeFormatValid(code, policy);

  const setCode = useCallback(
    (value: string): void => {
      setCodeValue(normalizeEmailCode(value, policy).slice(0, policy.length));
      setError(null);
      setNotice((current) => (current === REGISTERED_MESSAGE ? current : null));
    },
    [policy],
  );

  const applyOutcome = useCallback(
    (outcome: SignInOutcome): void => {
      setCodeValue('');
      finishLogin('pin-setup', outcome.user);
    },
    [finishLogin],
  );

  const submit = useCallback((): void => {
    if (!canSubmit) {
      return;
    }
    setError(null);
    setNotice(null);
    setIsSubmitting(true);
    const verify =
      mode !== 'sign-in'
        ? () =>
            getAuthServices()
              .confirmEmail(email, code)
              .then(() =>
                router.dismissTo({ pathname: '/email-sign-in', params: { confirmed: '1' } }),
              )
        : () => getAuthServices().signInWithEmailCode({ email, code }).then(applyOutcome);
    CAPTCHA_CHALLENGE('verify-code')
      .then(verify)
      .catch((cause: unknown) => {
        setCodeValue('');
        setError(verifyErrorMessage(cause, mode, isInitialInstall));
      })
      .finally(() => setIsSubmitting(false));
  }, [applyOutcome, canSubmit, code, email, isInitialInstall, mode]);

  const resend = useCallback((): void => {
    if (resendInSeconds > 0 || isResending) {
      return;
    }
    setError(null);
    setNotice(null);
    setIsResending(true);
    CAPTCHA_CHALLENGE('request-code')
      .then(() =>
        mode === 'sign-in'
          ? getAuthServices().requestEmailCode(email)
          : getAuthServices().resendConfirmation(email),
      )
      .then(() => {
        setCodeValue('');
        setNotice(RESENT_MESSAGE);
        const nextResendAt = Date.now() + policy.resendAfterMs;
        setResendAt(nextResendAt);
        setResendInSeconds(secondsUntil(nextResendAt));
      })
      .catch((cause: unknown) => setError(toErrorMessage(cause, RESEND_MESSAGE)))
      .finally(() => setIsResending(false));
  }, [email, isResending, mode, policy, resendInSeconds]);

  return {
    code,
    codeLength: policy.length,
    isNumeric: policy.charset === 'numeric',
    canSubmit,
    isSubmitting,
    isResending,
    resendInSeconds,
    error,
    notice,
    setCode,
    submit,
    resend,
  };
};
