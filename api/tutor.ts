import { createTutorHandler, methodNotAllowed } from "../server/tutor.js";

export const POST = createTutorHandler();
export const GET = methodNotAllowed;
export const OPTIONS = methodNotAllowed;
