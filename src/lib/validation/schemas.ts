import { z } from "zod";

export const createProjectSchema = z.object({
  prompt: z.string().trim().min(4, "请至少输入 4 个字描述你想做的网站").max(4000),
  name: z.string().trim().min(1).max(80).optional(),
  projectType: z.enum(["company_site", "landing_page", "web_app"]).optional(),
  creativeKind: z.enum(["website", "app", "game", "slides", "other"]).optional(),
});

export const sendMessageSchema = z.object({
  content: z.string().trim().min(2, "请输入至少 2 个字").max(4000),
  selectedElement: z
    .object({
      tag: z.string().max(40),
      id: z.string().max(120).nullable(),
      classes: z.array(z.string().max(120)).max(20),
      text: z.string().max(500),
      selector: z.string().max(300),
    })
    .nullable()
    .optional(),
});

export const updateProjectSchema = z.object({
  name: z.string().trim().min(1, "项目名称不能为空").max(80).optional(),
  description: z.string().trim().max(500).optional(),
});

export const modelSettingsSchema = z.object({
  provider: z.enum(["openai", "gateway"]),
  model: z.string().trim().min(1, "请输入模型名称").max(120),
  baseUrl: z.string().trim().max(500).default(""),
  apiKey: z.string().trim().max(2000).optional(),
});

export type ModelSettingsInput = z.infer<typeof modelSettingsSchema>;

export const writeFileSchema = z.object({
  path: z.string().trim().min(1).max(180),
  content: z.string().max(512 * 1024),
});

export const createFileSchema = z.object({
  path: z.string().trim().min(1).max(180),
  content: z.string().max(512 * 1024).default(""),
});

export const renameFileSchema = z.object({
  from: z.string().trim().min(1).max(180),
  to: z.string().trim().min(1).max(180),
});

export const deleteFileSchema = z.object({
  path: z.string().trim().min(1).max(180),
});

export const createVersionSchema = z.object({
  name: z.string().trim().min(1, "版本名称不能为空").max(80).optional(),
});

export const deploymentStatusSchema = z.object({
  deploymentId: z.string().trim().min(1).max(120).optional(),
});

export const restoreVersionSchema = z.object({
  versionId: z.string().trim().min(1).max(80),
});

export const publishSchema = z.object({
  versionId: z.string().trim().min(1).max(80).optional(),
});

export const taskIdSchema = z.string().trim().min(1).max(80);
