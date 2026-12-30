import { Strategy, ValidateInResponseTo, type Profile, type VerifyWithoutRequest } from '@node-saml/passport-saml';
import { env } from './env';

const CLAIM = process.env.SSO_USERNAME_CLAIM ?? 'http://sso.example.org/claims/windowsaccountname';

const verify: VerifyWithoutRequest = (profile: Profile | null, done) => {
  const username = profile?.[CLAIM];
  if (typeof username !== 'string' || !username) return done(new Error('the sign-in answer has no username'));
  done(null, { username });
};
/** Only when it is configured. The signer's certificate is required: without it, anyone could write the answer. */
export const ssoStrategy =
  !env.local && env.sso.cert
    ? new Strategy(
        {
          entryPoint: env.sso.entryPoint,
          issuer: env.sso.issuer,
          callbackUrl: env.sso.callback,
          idpCert: env.sso.cert,
          ...(env.sso.context ? { authnContext: [env.sso.context] } : {}),
          signatureAlgorithm: 'sha256',
          identifierFormat: null,
          validateInResponseTo: ValidateInResponseTo.always,
          acceptedClockSkewMs: 5000,
        },
        verify,
        verify,
      )
    : null;
