import { Router } from 'express';
import { authenticate, authorize } from '../../middleware/auth.js';
import { validate } from '../../middleware/validate.js';
import {
  getAdminHealth,
  getAdminStats,
  listUsers,
  updateUserSuspension,
} from './admin.controller.js';
import { listUsersQuerySchema, suspendUserSchema } from './admin.validators.js';

export const adminRouter = Router();

adminRouter.use(authenticate, authorize('admin'));

adminRouter.get('/stats', getAdminStats);
adminRouter.get('/users', validate(listUsersQuerySchema), listUsers);
adminRouter.patch('/users/:userId/suspend', validate(suspendUserSchema), updateUserSuspension);
adminRouter.get('/health', getAdminHealth);
