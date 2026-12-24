import { providerStatus } from "@/lib/ai/provider";
import { getStorageMode } from "@/lib/db";
import { errorResponse, json } from "@/lib/http/api";

export async function GET() {
  try {
    const storageMode = getStorageMode();
    const ai = await providerStatus();
    return json({
      storage: {
        mode: storageMode,
        configured: storageMode === "file" ? true : Boolean(process.env.DATABASE_URL?.trim()),
        onVercel: process.env.VERCEL === "1",
        label: storageMode === "postgres" ? "PostgreSQL / Neon" : "本地 JSON 文件",
      },
      ai,
      publish: {
        configured: Boolean(process.env.VERCEL_TOKEN?.trim()),
        target: process.env.VERCEL_DEPLOY_TARGET === "preview" ? "preview" : "production",
        label: process.env.VERCEL_TOKEN?.trim() ? "Vercel 发布已配置" : "Vercel 发布未配置",
      },
    });
  } catch (error) {
    return errorResponse(error);
  }
}
