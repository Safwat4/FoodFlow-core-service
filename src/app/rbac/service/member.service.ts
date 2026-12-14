import { db } from "../../../common/knex/knex.ts";
import { toMs } from "../../../common/utils/time.ts";
import { UserAlreadyExistsError } from "../../auth/errors.ts";
import { createPasswordReset } from "../../auth/repository/password-reset.repo.ts";
import { generateOTP, hashOTP } from "../../auth/utils.ts";
import { BranchNotFoundError } from "../../branch/errors.ts";
import { findBranchesByRestaurant } from "../../branch/repository/branch.repository.ts";
import { SystemRole } from "../../user/enums.ts";
import {
  findUserByEmail,
  createUser,
} from "../../user/repository/users.repo.ts";
import { CreateMemberDTO } from "../dto/member.dto.ts";
import { MemberBranch } from "../entity/member-branch.entity.ts";
import { MemberStatus } from "../enums.ts";
import { CannotCreateOwnerUserError, RoleNotFoundError } from "../errors.ts";
import { setMemberBranches } from "../repository/member-branch.repo.ts";
import { createRestaurantMember } from "../repository/restaurant_member.repo.ts";
import { findRoleByName } from "../repository/role.repo.ts";

export class MemberService {
  async createMember(restaurantId: number, data: CreateMemberDTO) {
    // dont accept owner role creation
    if (data.role == "owner") {
      throw CannotCreateOwnerUserError;
    }
    // check if user alr exists
    const existingUser = await findUserByEmail(data.email);
    if (existingUser) {
      throw UserAlreadyExistsError;
    }

    // find roleId by role name
    const roleId = await findRoleByName(data.role);
    if (!roleId) {
      throw RoleNotFoundError;
    }
    // create user, member, assign branches
    const trx = await db.transaction();
    try {
      const now = new Date();
      const user = await createUser(
        {
          email: data.email,
          name: data.name,
          phone: data.phoneNumber,
          passwordHash: "",
          systemRole: SystemRole.RESTAURANT_USER,
          createdAt: now,
          updatedAt: now,
        },
        trx,
      );

      const member = await createRestaurantMember(
        {
          restaurantId,
          userId: user.id,
          roleId,
          createdAt: now,
          updatedAt: now,
          status: MemberStatus.INACTIVE,
        },
        trx,
      );
      const branchIds = data.branchIds ?? [];
      const restaurantBranches = await findBranchesByRestaurant(restaurantId);
      const restaurantBranchIds = new Set(
        restaurantBranches.map((branch) => branch.id),
      );
      if (
        branchIds.some((branchId) => !restaurantBranchIds.has(branchId))
      ) {
        throw BranchNotFoundError;
      }

      const rows = branchIds.map(
        (branchId) =>
          new MemberBranch({
            branchId: branchId,
            memberId: member.id,
            createdAt: now,
          }),
      );
      await setMemberBranches(member.id, rows, trx);

      // generate otp, create password reset record and send email
      // generate an otp
      const otp = generateOTP();
      // hash the otp
      const hashedOtp = hashOTP(otp);
      // insert the otp
      await createPasswordReset(
        {
          userId: user.id,
          otpHash: hashedOtp,
          expiresAt: new Date(Date.now() + toMs(1, "h")),
          createdAt: new Date(),
        },
        trx,
      );
      // TODO: send email
      console.log(`mocked email sent ${otp}`);

      await trx.commit();
    } catch (err) {
      await trx.rollback();
      throw err;
    }
  }
}

export const memberService = new MemberService();
