import { Router } from "express";
import { healthRouter } from "./app/health/health.routes.ts";
import { authRouter } from "./app/auth/routes.ts";
import { userRouter } from "./app/user/routes.ts";
import { customerAddressRouter } from "./app/customer-address/routes.ts";
import { restaurantRouter } from "./app/restaurant/routes.ts";
import { branchRouter } from "./app/branch/routes.ts";
import { productRouter } from "./app/product/routes.ts";
import { rbacRouter } from "./app/rbac/routes.ts";

export const router = Router();

// Define your routes here

router.use("/health", healthRouter);

// auth
router.use("/auth", authRouter);

//user
router.use("/user", userRouter);

// customer addresses
router.use("/customer/addresses", customerAddressRouter);

// restaurant
router.use("/restaurants", restaurantRouter);
router.use("/", branchRouter);

// products
router.use("/", productRouter);

router.use("/", rbacRouter);
