import type { NextFunction, Response, Request } from "express";
import { validateBody } from "../../../common/validation/validate.ts";
import { CreateMemberDTO } from "../dto/member.dto.ts";
import { memberService } from "../service/member.service.ts";

export class MemberController {
  createMember = async (req: Request, res: Response, next: NextFunction) => {
    try {
      const data = await validateBody(CreateMemberDTO, req.body);
      const result = await memberService.createMember(
        Number(req.params.restaurantId),
        data,
      );
      res.status(200).send(result);
    } catch (error) {
      next(error);
    }
  };
}

export const memberController = new MemberController();
