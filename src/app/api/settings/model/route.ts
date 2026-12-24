import type { NextRequest } from "next/server";
import {
  clearStoredModelSettings,
  DEFAULT_MODELS,
  getModelSettingsView,
  saveModelSettings,
} from "@/lib/ai/model-settings";
import { errorResponse, json, readJson } from "@/lib/http/api";
import { modelSettingsSchema } from "@/lib/validation/schemas";

async function settingsPayload() {
  return { settings: await getModelSettingsView(), defaults: DEFAULT_MODELS };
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
    return json({ settings, defaults: DEFAULT_MODELS });
  } catch (error) {
    return errorResponse(error);
  }
}

export async function DELETE() {
  try {
    const settings = await clearStoredModelSettings();
    return json({ settings, defaults: DEFAULT_MODELS });
  } catch (error) {
    return errorResponse(error);
  }
}
