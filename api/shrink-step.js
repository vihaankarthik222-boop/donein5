import { handleShrinkStep } from "./_core.js";

export default async function handler(req, res) {
  await handleShrinkStep(req, res);
}
