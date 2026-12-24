import type { NextRequest } from "next/server";
import {
  clearStoredModelSettings,
  getModelSettingsView,
  saveModelSettings,
} from "@/lib/ai/model-settings";
import { errorResponse, json, readJson } from "@/lib/http/api";
import { modelSettingsSchema } from "@/lib/validation/schemas";

async function settingsPayload() {
  return { settings: await getModelSettingsView() };
}

export async function GET() {
  try {
    return json(await settingsPayload());
  } catch (error) {
    return errorResponse(error);
  }
}

export async function PUT(request: NextRequest) {
  try {
    const input = modelSettingsSchema.parse(await readJson(request));
    const settings = await saveModelSettings(input);
    return json({ settings });
  } catch (error) {
    return errorResponse(error);
  }
}

export async function DELETE() {
  try {
    const settings = await clearStoredModelSettings();
    return json({ settings });
  } catch (error) {
    return errorResponse(error);
  }
}
