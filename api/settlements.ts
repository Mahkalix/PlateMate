import { settlementQueue, processSettlement } from "../backend/mvp/src/services/settlement-queue.js";
import { pool } from "../backend/mvp/src/pool.js";

export default settlementQueue.handleNodeCallback(async (message) => {
  await processSettlement(pool, message);
});
