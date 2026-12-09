const { randomBytes } = require("node:crypto");

// Set before dotenv or Prisma loads. This suite always uses the dedicated test container.
delete process.env.DOTENV_CONFIG_OVERRIDE;
Object.assign(process.env, {
  DATABASE_URL: "postgresql://pchat_test:pchat_test@127.0.0.1:55432/pchat_test",
  PORT: "3201",
  BETTER_AUTH_URL: "http://localhost:3201",
  BETTER_AUTH_SECRET: randomBytes(32).toString("hex"),
  FRONTEND_URL: "http://localhost:3200",
});
