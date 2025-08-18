import { stakingAdmin } from "./stakingAdmin.test";
import { stakingUser } from "./stakingUser.test";
import { stakingUserMulti } from "./stakingUserMulti.test";
import { stakingBonusRate } from "./stakingBonusRate.test";

describe("Staking", () => {
  stakingAdmin();
  stakingUser();
  stakingUserMulti();
  stakingBonusRate();
});
