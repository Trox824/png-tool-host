import { createTRPCRouter, publicProcedure } from "~/server/api/trpc";
import { RawFilesSchema } from "~/server/tools/master-data/types";
import { runPipeline } from "~/server/tools/master-data/pipeline";

export const masterDataRouter = createTRPCRouter({
  process: publicProcedure
    .input(RawFilesSchema)
    .mutation(({ input }) => runPipeline(input)),
});
