import type {NextApiRequest, NextApiResponse} from 'next';
import {dispatchExpressApi} from '../../../src/server/dispatchExpressApi';

export const config = {api: {bodyParser: false}};

export default function handler(req: NextApiRequest, res: NextApiResponse) {
  dispatchExpressApi(req, res, '/api/photon/reverse');
}
