import { createTRPCRouter, createCallerFactory } from "~/server/api/trpc";
import { masterDataRouter } from "~/server/api/routers/master-data";

export const appRouter = createTRPCRouter({
  masterData: masterDataRouter,
});
export type AppRouter = typeof appRouter;
export const createCaller = createCallerFactory(appRouter);
