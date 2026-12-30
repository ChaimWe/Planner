import fs from 'node:fs';
import path from 'node:path';
import type { NextFunction, Request, Response } from 'express';
import { PersonModel } from '../models';
import { pictureOf } from '../services/integrations.service';
import { notFound } from '../utils/errors';

const media = path.resolve('media');
const desktop = path.resolve('electronApp', 'PlannerTask.exe');

export const listVideos = async () => ({
  videos: fs.existsSync(media)
    ? fs
        .readdirSync(media)
        .filter((f) => f.toLowerCase().endsWith('.mp4'))
        .sort()
        .map((file) => ({
          file,
          title: file
            .replace(/^\d+_/, '')
            .replace(/\.mp4$/i, '')
            .replace(/_/g, ' '),
        }))
    : [],
  desktopApp: fs.existsSync(desktop),
});
export const sendVideo = (req: Request, res: Response, next: NextFunction) => {
  // The name is compared with the folder's own list, so no path can be built from it.
  const file =
    fs.existsSync(media) &&
    fs.readdirSync(media).find((f) => f === req.params.file && f.toLowerCase().endsWith('.mp4'));
  if (!file) return next(notFound());
  res.sendFile(path.join(media, file));
};
export const sendDesktopApp = (_req: Request, res: Response, next: NextFunction) => {
  if (!fs.existsSync(desktop)) return next(notFound());
  res.download(desktop, 'PlannerTask.exe');
};
export const sendPicture = (req: Request, res: Response, next: NextFunction) => {
  PersonModel.findById(req.params.id)
    .select('username')
    .lean()
    .then((p) => (p ? pictureOf(p.username) : null))
    .then((pic) => {
      if (!pic) return next(notFound());
      res.type('image/jpeg').send(pic);
    })
    .catch(next);
};
