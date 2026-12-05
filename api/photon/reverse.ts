import type {Request, Response} from 'express';
import {app} from '../../server';

export default function handler(req: Request, res: Response) {
  const query = new URL(req.url || '/', 'http://localhost').search;
  req.url = `/api/photon/reverse${query}`;
  return app(req, res);
}
