import type { Request } from 'express';
import { JoinRequestModel } from '../models';
import { toDto } from '../utils/dto';
import { AppError, forbidden, notFound } from '../utils/errors';
import { can } from '../utils/policy';
import { announce } from '../services/realtime.service';

export const myRequest = async (req: Request) => ({
  request: toDto(await JoinRequestModel.findOne({ username: req.actor.username }).lean()),
});
export const sendRequest = async (req: Request) => {
  if (req.actor.role !== 'visitor') throw new AppError('ALREADY_REGISTERED', 409);
  const existing = await JoinRequestModel.findOne({ username: req.actor.username }).lean();
  if (existing && existing.status !== 'canceled') throw new AppError('REQUEST_EXISTS', 409);
  await JoinRequestModel.findOneAndUpdate(
    { username: req.actor.username },
    { ...req.body, status: 'progress', createdAt: new Date() },
    { upsert: true },
  );
  announce('joinRequests');
};
export const listRequests = async (req: Request) => {
  if (!can.administer(req.actor)) throw forbidden();
  return toDto(await JoinRequestModel.find().sort({ createdAt: -1 }).lean());
};
export const setRequest = async (req: Request) => {
  if (!can.administer(req.actor)) throw forbidden();
  if (!(await JoinRequestModel.findByIdAndUpdate(req.params.id, { status: req.body.status }))) throw notFound();
  announce('joinRequests');
};
export const deleteRequest = async (req: Request) => {
  if (!can.administer(req.actor)) throw forbidden();
  await JoinRequestModel.deleteOne({ _id: req.params.id });
  announce('joinRequests');
};
