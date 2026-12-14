import {AppError} from "../../common/error/AppError.ts";

export const ProductNotFoundError = new AppError('Product not found', 404);
