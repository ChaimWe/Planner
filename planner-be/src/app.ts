import fs from 'node:fs';
import path from 'node:path';
import express from 'express';
import session from 'express-session';
import passport from 'passport';
import swagger from 'swagger-ui-express';
import { apiDocs } from './config/apiDocs';
import { env } from './config/env';
import { MongoSessionStore } from './config/sessionStore';
import { COOKIE } from './controllers/auth.controllers';
import { requirePerson } from './middlewares/auth';
import { compressJson, compressedFiles } from './middlewares/compress';
import { errorHandler } from './middlewares/errors';
import { noStore, rateLimit, sameSiteOnly, securityHeaders } from './middlewares/security';
import { adminRouter } from './routes/admin.routes';
import { assignmentsRouter } from './routes/assignments.routes';
import { authRouter } from './routes/auth.routes';
import { departmentsRouter } from './routes/departments.routes';
import { dutyRouter } from './routes/duty.routes';
import { filesRouter } from './routes/files.routes';
import { joinRequestsRouter } from './routes/joinRequests.routes';
import { managersRouter } from './routes/managers.routes';
import { meRouter } from './routes/me.routes';
import { membersRouter } from './routes/members.routes';
import { notesRouter } from './routes/notes.routes';
import { reportsRouter } from './routes/reports.routes';
import { shiftsRouter } from './routes/shifts.routes';
import { tablesRouter } from './routes/tables.routes';
import { teamsRouter } from './routes/teams.routes';
import { vacationsRouter } from './routes/vacations.routes';
import { notFound } from './utils/errors';

export const sessionMiddleware = session({
  name: COOKIE,
  secret: env.sessionSecret || 'tests-only-secret-tests-only-secret',
  store: new MongoSessionStore(),
  resave: false,
  saveUninitialized: false,
  rolling: true,
  cookie: { httpOnly: true, sameSite: 'lax', secure: !env.local, maxAge: env.idleMinutes * 60_000 },
});

export const createApp = () => {
  const app = express();
  app.disable('x-powered-by');
  app.set('trust proxy', env.trustProxy);
  app.use(securityHeaders);

  const api = express.Router();
  api.use(noStore, compressJson, rateLimit(1200, 60));
  api.get('/hello', (_req, res) => {
    res.json({ ok: true });
  });
  api.use(express.json({ limit: '200kb' }), express.urlencoded({ extended: false, limit: '200kb' }));
  api.use(sessionMiddleware, passport.initialize(), sameSiteOnly);
  api.use('/auth', authRouter);
  api.use('/me', meRouter);
  api.use('/join-requests', joinRequestsRouter);
  api.use(requirePerson);
  api.use('/teams', teamsRouter);
  api.use('/members', membersRouter);
  api.use('/managers', managersRouter);
  api.use('/shifts', shiftsRouter);
  api.use('/assignments', assignmentsRouter);
  api.use('/notes', notesRouter);
  api.use('/reports', reportsRouter);
  api.use('/vacations', vacationsRouter);
  api.use('/departments', departmentsRouter);
  api.use('/tables', tablesRouter);
  api.use('/duty', dutyRouter);
  api.use('/files', filesRouter);
  api.use('/admin', adminRouter);
  if (env.local) api.use('/docs', swagger.serve, swagger.setup(apiDocs));
  api.use((_req, _res, next) => next(notFound()));
  app.use('/api', api);

  const dist = path.resolve('..', 'planner-fe', 'dist');
  if (fs.existsSync(path.join(dist, 'index.html'))) {
    const page = fs.readFileSync(path.join(dist, 'index.html'), 'utf8');
    app.use(
      compressedFiles(dist),
      express.static(dist, {
        index: false,
        setHeaders: (res, file) => {
          res.setHeader(
            'Cache-Control',
            file.includes(`${path.sep}assets${path.sep}`) ? 'public, max-age=31536000, immutable' : 'no-cache',
          );
        },
      }),
    );
    app.use('/assets', (_req, res) => {
      res.sendStatus(404);
    });
    app.get('*', (_req, res) => {
      res.set('Cache-Control', 'no-store').type('html').send(page.replaceAll('__CSP_NONCE__', res.locals.nonce));
    });
  }
  app.use(errorHandler);
  return app;
};
