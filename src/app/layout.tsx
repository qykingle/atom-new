import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Atoms · AI 建站工作台",
  description: "用中文对话生成、修改、预览、版本管理并发布真实静态网站。",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="zh-CN" className="h-full antialiased">
      <body className="min-h-full">{children}</body>
    </html>
  );
}
