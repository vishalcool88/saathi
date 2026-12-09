import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Amplify sets these for each build. Both are meant for browsers: row level security protects the data.
  env: {
    AMPLIFY_BACKEND_URL: process.env.AMPLIFY_BACKEND_URL ?? "",
    AMPLIFY_BACKEND_PUBLISHABLE_KEY: process.env.AMPLIFY_BACKEND_PUBLISHABLE_KEY ?? "",
  },
};

export default nextConfig;
