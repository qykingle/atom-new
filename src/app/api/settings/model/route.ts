import type { NextRequest } from "next/server";
import {
  clearStoredModelSettings,
  getModelSettingsView,
  saveModelSettings,
} from "@/lib/ai/model-settings";
import { errorResponse, json, readJson } from "@/lib/http/api";
import { modelSettingsSchema } from "@/lib/validation/schemas";
import { getFreeModelStatus } from "@/lib/ai/free-models";

async function settingsPayload() {
  return { settings: await getModelSettingsView(), freeModels: getFreeModelStatus() };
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
    await saveModelSettings(input);
    return json(await settingsPayload());
  } catch (error) {
    return errorResponse(error);
  }
}

export async function DELETE() {
  try {
    await clearStoredModelSettings();
    return json(await settingsPayload());
  } catch (error) {
    return errorResponse(error);
  }
}
