import { handleGenerateObjections } from "./_core.js";

export default async function handler(req, res) {
  await handleGenerateObjections(req, res);
}
