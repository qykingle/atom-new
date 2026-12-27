import { saveDatabaseDefaultModelSettings } from "../src/lib/ai/database-model-settings";
import type { ProviderName } from "../src/lib/types";

async function main() {
  const provider = (process.env.ATOMS_DEFAULT_MODEL_PROVIDER ?? "openai").trim();
  if (provider !== "openai" && provider !== "gateway") {
    throw new Error("ATOMS_DEFAULT_MODEL_PROVIDER 只能是 openai 或 gateway");
  }
  const model = process.env.ATOMS_DEFAULT_MODEL?.trim() ?? "";
  const baseUrl = process.env.ATOMS_DEFAULT_MODEL_BASE_URL?.trim() ?? "";
  const apiKey = process.env.ATOMS_DEFAULT_MODEL_API_KEY?.trim() ?? "";
  if (!model) throw new Error("请通过 ATOMS_DEFAULT_MODEL 提供默认模型名称");
  if (!apiKey) throw new Error("请通过 ATOMS_DEFAULT_MODEL_API_KEY 提供默认模型 API Key");

  const saved = await saveDatabaseDefaultModelSettings({
    provider: provider as ProviderName,
    model,
    baseUrl,
    apiKey,
  });
  console.log(
    `已写入平台默认模型：provider=${saved.provider} model=${saved.model} baseUrl=${saved.baseUrl || "(default)"}`,
  );
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : String(error));
  process.exit(1);
});
