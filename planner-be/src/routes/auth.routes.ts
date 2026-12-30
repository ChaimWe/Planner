import { Router } from 'express';
import passport from 'passport';
import { ssoStrategy } from '../config/ssoStrategy';
import * as c from '../controllers/auth.controllers';
import { handle } from '../middlewares/auth';
import { rateLimit } from '../middlewares/security';
import { validate } from '../middlewares/validate';
import { Joi, username } from '../utils/schemas';

export const authRouter = Router();
const strict = rateLimit(30, 60);
authRouter.get('/options', strict, handle(c.options));
authRouter.post(
  '/local',
  strict,
  validate({ body: Joi.object({ username: username.required() }) }),
  handle(c.localSignIn),
);
authRouter.post('/logout', handle(c.signOut));
if (ssoStrategy) {
  const strategy = ssoStrategy;
  passport.use('sso', strategy);
  authRouter.get('/sso', strict, passport.authenticate('sso', { session: false }));
  authRouter.post(
    '/sso/callback',
    strict,
    passport.authenticate('sso', { session: false, failureRedirect: '/serverError' }),
    (req, res, next) => {
      c.signIn(req, (req.user as { username: string }).username)
        .then(() => res.redirect('/'))
        .catch(next);
    },
  );
  authRouter.get('/metadata.xml', (_req, res) => {
    res.type('application/xml').send(strategy.generateServiceProviderMetadata(null));
  });
}
