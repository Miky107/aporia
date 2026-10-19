/** Variables set by middleware and read by routes. */
export type AppEnv = {
  Variables: {
    userId: string;
    requestId: string;
  };
};
