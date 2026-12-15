import type { ConnectorManifest } from "@/connectors/types";

export const wordpressManifest: ConnectorManifest = {
  id: "wordpress",
  name: "WordPress",
  description: "Đăng bài nháp & đọc nội dung site WordPress",
  category: "Website & Store",
  authType: "credentials",
  credentialFields: [
    {
      name: "site_url",
      label: "Site URL",
      type: "url",
      placeholder: "https://mysite.vn",
      required: true,
    },
    {
      name: "username",
      label: "Username",
      type: "text",
      placeholder: "username",
      required: true,
    },
    {
      name: "application_password",
      label: "Application Password",
      type: "password",
      placeholder: "xxxx xxxx xxxx xxxx",
      required: true,
    },
  ],
};
