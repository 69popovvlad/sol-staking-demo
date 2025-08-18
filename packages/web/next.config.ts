import type { NextConfig } from "next";
import type { Configuration } from "webpack";
import path from "node:path";

const nextConfig: NextConfig = {
  output: "standalone",
  // for pnpm monorepo!
  outputFileTracingRoot: path.join(__dirname, "../../"),
  webpack: (config: Configuration, { webpack }: { webpack: any }) => {
    config.plugins = config.plugins || [];
    config.plugins.push(
      new webpack.IgnorePlugin({
        resourceRegExp: /^pg-native$|^cloudflare:sockets$/,
      })
    );
    return config;
  },
};

export default nextConfig;
