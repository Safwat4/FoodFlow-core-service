import type { Request, Response, NextFunction } from "express";
import { permissionCacheService } from "../../app/rbac/service/permission-cache.service.ts";
import { SystemRole } from "../../app/user/enums.ts";
import { NotAuthenticated } from "./errors.ts";

export interface RBACOptions {
  resource: string;
  action: string;
  allowSystemAdmin?: boolean; // by default will be true
}
// check for permissions
// system admin bypass this
// restaurant users must have permissions for their role

// router.post('/products', authenticate, rbac({resource:"product",action:"create"}), productController.create)

export function rbac(options: RBACOptions) {
  return async (req: Request, res: Response, next: NextFunction) => {
    // req.user is there , if not we will bail
    try {
      if (!req.user) {
        throw NotAuthenticated;
      }
      const { resource, action, allowSystemAdmin = true } = options;

      // if he is a system admin -> bypass
      if (!allowSystemAdmin && req.user.role == SystemRole.SYSTEM_ADMIN) {
        return next();
      }
      // if restaurant user
      // 1. fetch permissions
      // 2. check if the permissions has the action for this resource
      if (req.user.role == SystemRole.RESTAURANT_USER) {
        const permissions = await permissionCacheService.getPermissions(
          req.user.restaurantRole!,
        );
        if (
          !permissionCacheService.hasPermission(permissions, resource, action)
        ) {
          return res.status(403).json({
            error: "Permission denied",
          });
        }
        // pass
        return next();
      }
      // if not restaurant ser -> throw err
      return res.status(403).json({
        error: "Permission denied",
      });
    } catch (error) {
      return next(error);
    }
  };
}

export function requireRestaurantMember(paramName: string = "restaurantId") {
  return async (req: Request, res: Response, next: NextFunction) => {
    try {
      const restaurantId = parseInt(req.params[paramName] as string); // req.params.restaurantId
      if (!restaurantId) {
        return res.status(500).json({ message: "something went wrong" });
      }

      const userRestaurantId = (
        req.user as typeof req.user & { restaurantId?: number }
      )?.restaurantId;
      if (Number(userRestaurantId) !== Number(restaurantId)) {
        if (req.user?.role == SystemRole.SYSTEM_ADMIN) {
          next();
        }
        return res.status(403).json({
          error: "Permission denied",
        });
      }
      next();
    } catch (error) {
      return next(error);
    }
  };
}

export async function requireBranchAccess(paramName: string = "branchId") {
  return async (req: Request, res: Response, next: NextFunction) => {
    try {
      if (!req.user) {
        throw NotAuthenticated;
      }

      if (req.user.role === SystemRole.SYSTEM_ADMIN) {
        return next();
      }

      const branchId = Number(req.params[paramName]);
      if (!Number.isInteger(branchId) || branchId <= 0) {
        return res.status(400).json({ message: "Invalid branch ID" });
      }

      if (!req.user.branchIds?.includes(branchId)) {
        return res.status(403).json({
          error: "Permission denied",
        });
      }

      return next();
    } catch (error) {
      return next(error);
    }
  };
}
