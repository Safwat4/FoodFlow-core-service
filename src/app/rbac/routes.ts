import { Router } from "express";
import { authenticate } from "../../common/auth/guard.ts";
import { requireRestaurantMember, rbac } from "../../common/auth/rbac.ts";
import { memberController } from "./controller/member.controller.ts";

export const rbacRouter = Router();

rbacRouter.post(
  "/restaurants/:restaurantId/members",
  authenticate,
  requireRestaurantMember("restaurantId"),
  rbac({ resource: "core:member", action: "create" }),
  memberController.createMember,
);
