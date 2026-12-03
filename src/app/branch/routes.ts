import {Router} from "express";
import {authenticate} from "../../common/auth/guard.ts";
import {branchController} from "./controller/branch.controller.ts";

export const branchRouter = Router();

branchRouter.get('/branches/nearby', branchController.findNearby);

branchRouter.get('/restaurants/:restaurantId/branches', branchController.findByRestaurant);

branchRouter.post('/restaurants/:restaurantId/branches', authenticate, branchController.create);

branchRouter.patch('/branches/:id', authenticate, branchController.update);

branchRouter.patch('/branches/:id/status', authenticate, branchController.updateStatus);