import { handleQuota } from "./_core.js";

export default async function handler(req, res) {
  await handleQuota(req, res);
}
