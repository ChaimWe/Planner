import { Router } from 'express';
import * as c from '../controllers/files.controllers';
import { handle } from '../middlewares/auth';
import { validate } from '../middlewares/validate';
import { idParam } from '../utils/schemas';

export const filesRouter = Router();
filesRouter.get('/videos', handle(c.listVideos));
filesRouter.get('/videos/:file', c.sendVideo);
filesRouter.get('/desktop-app', c.sendDesktopApp);
filesRouter.get('/pictures/:id', validate({ params: idParam }), c.sendPicture);
