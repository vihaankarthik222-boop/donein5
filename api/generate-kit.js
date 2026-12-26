import { handleGenerateKit } from "./_core.js";

export default async function handler(req, res) {
  await handleGenerateKit(req, res);
}
